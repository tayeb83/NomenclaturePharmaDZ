#!/usr/bin/env python3
"""
DwaDZ — Import de la CIM-11 (MMS) de l'OMS, en français et en arabe (sql/50_cim11.sql).

Télécharge les fichiers publics de l'OMS (ou lit ceux de --dossier), puis remplit cim11_codes.
Les titres sont copiés sans modification (licence CC BY-ND 3.0 IGO).

Usage :
    psql "$DATABASE_URL" -f sql/50_cim11.sql                          # une seule fois
    DATABASE_URL=... python scripts/import_cim11.py                   # contrôle, sans écrire
    DATABASE_URL=... python scripts/import_cim11.py --apply
    ... --version 2026-01      # version de l'OMS
    ... --dossier chemin/      # zip déjà téléchargés, mêmes noms que sur le site de l'OMS
    python scripts/import_cim11.py --self-test

Règles :
  - Chapitres laissés de côté : X (extensions), V (fonctionnement), 26 (médecine traditionnelle).
  - Un code absent de la nouvelle version est marqué « retire », jamais supprimé.
  - Un code dont l'URI ou le titre français change repasse ses associations en « propose » :
    elles sont à valider de nouveau.

Prérequis : pip install psycopg2-binary
"""

from __future__ import annotations

import argparse
import csv
import io
import json
import os
import re
import sys
import unicodedata
import urllib.request
import zipfile
from pathlib import Path

BASE = "https://icdcdn.who.int/static/releasefiles"
FICHIERS = {"fr": "SimpleTabulation-ICD-11-MMS-fr.zip", "ar": "SimpleTabulation-ICD-11-MMS-ar.zip", "map": "mapping.zip"}
CHAPITRES_EXCLUS = {"X", "V", "26"}
MINIMUM = 10_000  # en dessous, fichier incomplet : on n'écrit rien


def normaliser(s: str) -> str:
    """Même règle que normaliserCim11 (lib/cim11.ts)."""
    s = "".join(c for c in unicodedata.normalize("NFD", s) if not unicodedata.category(c).startswith("M")).lower()
    for a, b in (("œ", "oe"), ("æ", "ae"), ("\u0640", ""), ("ى", "ي"), ("ة", "ه")):
        s = s.replace(a, b)
    return " ".join("".join(c if unicodedata.category(c)[0] in "LN" else " " for c in s).split())


def lire_zip(contenu: bytes, suffixe: str) -> list[dict]:
    with zipfile.ZipFile(io.BytesIO(contenu)) as z:
        noms = [n for n in z.namelist() if n.split("/")[-1] == suffixe]
        if len(noms) != 1:
            raise SystemExit(f"{suffixe} introuvable dans le zip de l'OMS.")
        texte = z.read(noms[0]).decode("utf-8-sig")
    csv.field_size_limit(10**8)
    return list(csv.DictReader(io.StringIO(texte, newline=""), delimiter="\t"))


def titre(brut: str) -> str:
    """Retire les « - - » de hiérarchie du fichier tabulaire ; le titre reste intact."""
    return re.sub(r"^(?:- )+", "", (brut or "").strip()).strip()


def construire(fr: list[dict], ar: list[dict], passage: list[dict]) -> list[tuple]:
    titres_ar = {r["Linearization URI"]: titre(r["Title"]) for r in ar}
    # la table de passage donne parfois un bloc (« R25-R29 ») ou « No Mapping » : seul un vrai code est gardé
    cim10 = {r["icd11Code"]: (r["icd10Code"], r["icd10Title"]) for r in passage
             if r["icd11Code"] and re.fullmatch(r"[A-Z]\d\d(\.\d+)?", r["icd10Code"] or "")}
    lignes = []
    for r in fr:
        if not r["Code"] or r["ClassKind"] != "category" or r["ChapterNo"] in CHAPITRES_EXCLUS:
            continue
        t, a = titre(r["Title"]), titres_ar.get(r["Linearization URI"]) or None
        c10 = cim10.get(r["Code"], (None, None))
        lignes.append((r["Code"], r["Linearization URI"], t, a, r["ChapterNo"], r["IsResidual"].lower() == "true",
                       c10[0], c10[1], f" {normaliser(t)} | {normaliser(a or '')} "))
    return lignes


def importer(cur, lignes: list[tuple], version: str) -> dict[str, int]:
    from psycopg2.extras import execute_values
    cur.execute("CREATE TEMP TABLE cim11_neuf (LIKE cim11_codes INCLUDING DEFAULTS) ON COMMIT DROP")
    execute_values(cur, """INSERT INTO cim11_neuf (code, uri, titre_fr, titre_ar, chapitre, residuel, cim10_code, cim10_titre, recherche, version)
                           VALUES %s""", [(*l, version) for l in lignes], page_size=2000)
    cur.execute("""UPDATE rcp_fait_codes fc SET statut = 'propose', valide_par = NULL, valide_le = NULL
                   FROM cim11_codes c JOIN cim11_neuf n USING (code)
                   WHERE fc.code = c.code AND fc.statut = 'valide' AND (c.uri, c.titre_fr) IS DISTINCT FROM (n.uri, n.titre_fr)""")
    a_revoir = cur.rowcount
    cur.execute("UPDATE cim11_codes c SET retire = TRUE WHERE NOT retire AND NOT EXISTS (SELECT 1 FROM cim11_neuf n WHERE n.code = c.code)")
    retires = cur.rowcount
    cur.execute("""INSERT INTO cim11_codes SELECT * FROM cim11_neuf
                   ON CONFLICT (code) DO UPDATE SET uri = EXCLUDED.uri, titre_fr = EXCLUDED.titre_fr, titre_ar = EXCLUDED.titre_ar,
                     chapitre = EXCLUDED.chapitre, residuel = EXCLUDED.residuel, cim10_code = EXCLUDED.cim10_code,
                     cim10_titre = EXCLUDED.cim10_titre, version = EXCLUDED.version, retire = FALSE, recherche = EXCLUDED.recherche""")
    return {"codes": len(lignes), "retires": retires, "associations_a_revalider": a_revoir}


def charger(version: str, dossier: str | None) -> dict[str, bytes]:
    out = {}
    for cle, nom in FICHIERS.items():
        if dossier:
            out[cle] = (Path(dossier) / nom).read_bytes()
        else:
            url = f"{BASE}/{version}/{nom}"
            print(f"Téléchargement : {url}")
            with urllib.request.urlopen(url, timeout=120) as r:
                out[cle] = r.read()
    return out


def self_test() -> None:
    cas = json.loads((Path(__file__).resolve().parent.parent / "tests/rcp/cim11.json").read_text(encoding="utf-8"))
    for brut, attendu in cas:
        assert normaliser(brut) == attendu, (brut, normaliser(brut), attendu)
    assert titre("- - - Choléra") == "Choléra"
    assert normaliser("…") == ""
    print(f"{len(cas)} normalisations OK")


def main() -> None:
    p = argparse.ArgumentParser(description="Importe la CIM-11 de l'OMS (fr, ar).")
    p.add_argument("--version", default="2026-01")
    p.add_argument("--dossier")
    p.add_argument("--apply", action="store_true")
    p.add_argument("--self-test", action="store_true")
    a = p.parse_args()
    if a.self_test:
        return self_test()
    if not re.fullmatch(r"\d{4}-\d{2}", a.version):
        sys.exit("Version invalide (ex. 2026-01).")
    dsn = os.environ.get("DATABASE_URL")
    if not dsn:
        sys.exit("DATABASE_URL manquant.")
    import psycopg2
    z = charger(a.version, a.dossier)
    lignes = construire(lire_zip(z["fr"], "SimpleTabulation-ICD-11-MMS-fr.txt"), lire_zip(z["ar"], "SimpleTabulation-ICD-11-MMS-ar.txt"),
                        lire_zip(z["map"], "11To10MapToOneCategory.txt"))
    if len(lignes) < MINIMUM:
        sys.exit(f"{len(lignes)} codes seulement : fichier incomplet, rien n'est écrit.")
    conn = psycopg2.connect(dsn)
    try:
        with conn.cursor() as cur:
            bilan = importer(cur, lignes, a.version)
        conn.commit() if a.apply else conn.rollback()
    finally:
        conn.close()
    print(", ".join(f"{k} : {v}" for k, v in bilan.items()))
    print("Écrit en base. Cliquez sur « Actualiser le site » dans /admin/rcp." if a.apply else "Contrôle seulement : ajoutez --apply pour écrire.")


if __name__ == "__main__":
    main()
