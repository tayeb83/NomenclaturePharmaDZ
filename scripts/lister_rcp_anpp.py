#!/usr/bin/env python3
"""
Relève la liste des RCP publiés sur le portail de l'ANPP (https://rcp.anpp.dz/) et, avec --pdfs, télécharge
les PDF manquants. Première étape de la chaîne RCP : la suite est match_rcp_anpp.py puis import_rcp_links.py
(rattacher aux fiches), extract_rcp_faits.py puis import_rcp_faits.py (proposer des faits).

Le portail n'a pas de liste complète : on interroge sa recherche publique lettre par lettre et on réunit les
réponses. Une requête à la fois, avec une pause, et un PDF déjà présent n'est jamais retéléchargé.
Les PDF restent sur votre ordinateur pour l'extraction : ils ne se republient pas (rcp_rapprochement/ est ignoré par git).

Sorties dans --out (défaut : rcp_rapprochement/) :
    resultats.json     une entrée par PDF : nomCommercial, dci, laboratoire, pdf
    pdfs/<rcp_id>.pdf  avec --pdfs

Usage :
    python scripts/lister_rcp_anpp.py                       # la liste seule
    python scripts/lister_rcp_anpp.py --pdfs                # la liste et tous les PDF (reprend où il s'est arrêté)
    python scripts/lister_rcp_anpp.py -q DOLIPRANE --pdfs   # une seule marque, substance ou laboratoire

Aucune dépendance : Python 3.9 ou plus.
"""

from __future__ import annotations

import argparse
import html
import http.cookiejar
import json
import re
import sys
import time
import urllib.error
import urllib.request
from html.parser import HTMLParser
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from match_rcp_anpp import fetch_pdf, rcp_id  # noqa: E402

PORTAIL = "https://rcp.anpp.dz"
PDF_PREFIXE = f"{PORTAIL}/storage/"
UA = "DwaDZ-rapprochement-RCP/1.0"
# Décembre 2026 : « a » et « e » trouvent les 235 RCP du portail ; les autres lettres servent de contrôle.
LETTRES = list("aeiouyrhm")


class Fiches(HTMLParser):
    """Résultats de recherche → [{champs: {libellé: valeur}, titre, pdf}] : libellés dans <dt>, valeurs dans <dd>."""

    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
        self.fiches: list[dict] = []
        self.champs: dict[str, str] = {}
        self.titre = ""
        self.label = ""
        self.zone = ""
        self.texte: list[str] = []

    def handle_starttag(self, tag, attrs):
        if tag in ("dt", "dd", "h3"):
            self.zone, self.texte = tag, []
        elif tag == "a":
            href = dict(attrs).get("href") or ""
            if href.startswith(PDF_PREFIXE) and href.lower().endswith(".pdf"):
                self.fiches.append({"titre": self.titre, "champs": self.champs, "pdf": href})
                self.champs, self.titre = {}, ""

    def handle_endtag(self, tag):
        if tag != self.zone:
            return
        t = re.sub(r"\s+", " ", " ".join(self.texte)).strip()
        if tag == "h3":
            self.titre = t
        elif tag == "dt":
            self.label = t
        elif self.label:
            self.champs[self.label] = t
            self.label = ""
        self.zone = ""

    def handle_data(self, data):
        if self.zone and data.strip():
            self.texte.append(data.strip())


def lire_fiches(page: str) -> list[dict]:
    p = Fiches()
    p.feed(page)
    return p.fiches


def vers_entree(f: dict) -> dict:
    """Champs du portail → format attendu par match_rcp_anpp.py."""
    def champ(*mots: str) -> str:
        return next((v for k, v in f["champs"].items() if any(m in k.lower() for m in mots)), "")
    return {
        "nomCommercial": champ("nom", "marque", "commercial") or f["titre"],
        "dci": champ("dci"),
        "laboratoire": champ("etablissement", "établissement", "labo", "titulaire", "exploitant", "détenteur"),
        "pdf": f["pdf"],
    }


class Portail:
    def __init__(self) -> None:
        self.http = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar()))
        self.http.addheaders = [("User-Agent", UA)]
        self.ouvrir()

    def ouvrir(self) -> None:
        with self.http.open(PORTAIL + "/", timeout=40) as r:
            page = r.read().decode("utf-8")
        jeton = re.search(r'name="csrf-token" content="([^"]+)"', page)
        etats = [html.unescape(s) for s in re.findall(r'wire:snapshot="([^"]*)"', page)]
        self.etat = next((s for s in etats if "browse-rcp" in s), None)
        if not jeton or not self.etat:
            raise SystemExit("Le portail a changé : formulaire de recherche introuvable.")
        self.jeton = jeton[1]

    def chercher(self, q: str) -> list[dict]:
        corps = {"_token": self.jeton, "components": [
            {"snapshot": self.etat, "updates": {"query": q}, "calls": [{"path": "", "method": "search", "params": []}]}]}
        req = urllib.request.Request(PORTAIL + "/livewire/update", json.dumps(corps).encode(),
                                     {"Content-Type": "application/json", "X-Livewire": "", "Referer": PORTAIL + "/"})
        with self.http.open(req, timeout=90) as r:
            rep = json.loads(r.read())
        return [vers_entree(f) for f in lire_fiches(rep["components"][0]["effects"].get("html") or "")]


def relever(portail, requetes: list[str], pause: float = 1.0) -> tuple[list[dict], list[str]]:
    """Réunit les réponses, sans doublon de PDF. Renvoie aussi les requêtes en échec."""
    vus: dict[str, dict] = {}
    echecs: list[str] = []
    for i, q in enumerate(requetes):
        if i:
            time.sleep(pause)
        for essai in (1, 2):
            try:
                trouves = portail.chercher(q)
                break
            except (urllib.error.URLError, TimeoutError, OSError, ValueError, KeyError) as exc:
                if essai == 2:
                    print(f"  ! « {q} » : {exc}", file=sys.stderr)
                    echecs.append(q)
                    trouves = []
                else:
                    time.sleep(pause * 5)
                    try:
                        portail.ouvrir()  # session expirée
                    except (urllib.error.URLError, TimeoutError, OSError):
                        pass
        avant = len(vus)
        for e in trouves:
            vus.setdefault(e["pdf"], e)
        print(f"  « {q} » : {len(trouves)} RCP, {len(vus) - avant} nouveaux", flush=True)
    return sorted(vus.values(), key=lambda e: (e["nomCommercial"], e["pdf"])), echecs


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("-q", "--query", action="append", help="ne cherche que ce texte (répétable) au lieu de tout le portail")
    ap.add_argument("--out", type=Path, default=Path("rcp_rapprochement"))
    ap.add_argument("--pdfs", action="store_true", help="télécharge aussi les PDF manquants dans <out>/pdfs")
    args = ap.parse_args(argv)

    entrees, echecs = relever(Portail(), args.query or LETTRES)
    if not entrees:
        print("Aucun RCP trouvé : rien n'est écrit.", file=sys.stderr)
        return 1
    args.out.mkdir(parents=True, exist_ok=True)
    # une recherche partielle n'écrase pas la liste complète
    liste = args.out / ("resultats_partiels.json" if args.query or echecs else "resultats.json")
    liste.write_text(json.dumps(entrees, ensure_ascii=False, indent=1), encoding="utf-8")
    print(f"{len(entrees)} RCP dans {liste}" + (f" (INCOMPLET : {len(echecs)} recherches en échec)" if echecs else ""))

    erreurs = 0
    if args.pdfs:
        dossier = args.out / "pdfs"
        dossier.mkdir(exist_ok=True)
        for i, e in enumerate(entrees, 1):
            ident = rcp_id(e)
            err = fetch_pdf(e["pdf"], dossier / f"{ident}.pdf") if ident else "adresse de PDF sans identifiant"
            if err:
                erreurs += 1
                print(f"  ! {e['nomCommercial']} : {err}", file=sys.stderr)
            if i % 25 == 0:
                print(f"  {i}/{len(entrees)} PDF", flush=True)
        print(f"{len(entrees) - erreurs} PDF présents dans {dossier}, {erreurs} en erreur"
              + (" (relancez la commande pour les reprendre)" if erreurs else ""))
    return 1 if echecs or erreurs else 0


if __name__ == "__main__":
    sys.exit(main())
