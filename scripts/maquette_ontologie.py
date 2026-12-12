#!/usr/bin/env python3
"""Injecte un arbre produit (sortie de scripts/ontologie_produit.mts) dans la maquette docs/maquettes/ontologie-produit.html.

Usage :
    node scripts/ontologie_produit.mts --json scripts/fixtures/ontologie_exemple.json --out /tmp/onto
    python3 scripts/maquette_ontologie.py /tmp/onto/arbre_produit.json [docs/maquettes/ontologie-produit.html]

La ligne « const A = /*DATA*/… ; » de la maquette est remplacée ; le reste du fichier est inchangé.
"""
import json
import sys
from pathlib import Path

arbre = json.loads(Path(sys.argv[1]).read_text(encoding="utf-8"))
cible = Path(sys.argv[2] if len(sys.argv) > 2 else "docs/maquettes/ontologie-produit.html")
donnees = json.dumps(arbre, ensure_ascii=False, separators=(",", ":")).replace("</", "<\\/")
lignes = cible.read_text(encoding="utf-8").split("\n")
idx = [i for i, l in enumerate(lignes) if l.startswith("const A = /*DATA*/")]
if len(idx) != 1:
    sys.exit("marqueur « const A = /*DATA*/ » introuvable ou multiple")
lignes[idx[0]] = f"const A = /*DATA*/{donnees};"
cible.write_text("\n".join(lignes), encoding="utf-8")
print(f"{cible} : {len(arbre['noeuds'])} nœuds injectés")
