"""Relevé du portail ANPP : lecture des résultats et réunion des recherches, sans réseau.
    python3 -m unittest scripts/tests/test_lister_rcp_anpp.py
"""
import contextlib
import io
import os
import sys
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

import lister_rcp_anpp as l  # noqa: E402

A = "https://rcp.anpp.dz/storage/rcp-pdfs/propharmal-spa/40ae6726-c6c3-46b1-a9b9-79ca7fa473a5.pdf"
B = "https://rcp.anpp.dz/storage/rcp-pdfs/ldm/2488f505-04a5-481e-aeeb-cd45606d2d55.pdf"


def carte(labo, nom, dci, pdf):
    return f"""<section><h3>Infos sur le RCP</h3><dl>
      <dt><span>Etablissement Pharmaceutique</span></dt><dd><!--[if BLOCK]--><div>{labo}</div></dd>
      <dt><span>Nom de Marque</span></dt><dd><div>{nom}</div></dd>
      <dt><span>DCI</span></dt><dd><span> {dci} </span></dd></dl>
      <a href="{pdf}" target="_blank"><svg></svg> Voir le RCP</a></section>"""


class Lecture(unittest.TestCase):
    def test_champs_de_chaque_carte(self):
        page = carte("PROPHARMAL SPA", "DOLIPRANE", "PARACÉTAMOL", A) + carte("LDM", "X &amp; Y", "D", B)
        e = [l.vers_entree(f) for f in l.lire_fiches(page)]
        self.assertEqual(e[0], {"nomCommercial": "DOLIPRANE", "dci": "PARACÉTAMOL", "laboratoire": "PROPHARMAL SPA", "pdf": A})
        self.assertEqual((e[1]["nomCommercial"], e[1]["laboratoire"]), ("X & Y", "LDM"))

    def test_lien_hors_portail_ignore(self):
        self.assertEqual(l.lire_fiches(carte("L", "N", "D", "https://evil.example/storage/a.pdf")), [])


class FauxPortail:
    def chercher(self, q):
        if q == "x":
            raise OSError("coupure")
        return [{"nomCommercial": n, "pdf": p} for n, p in {"a": [("Z", A)], "e": [("Z", A), ("B", B)]}[q]]

    def ouvrir(self):
        pass


class Releve(unittest.TestCase):
    def test_sans_doublon_et_echecs_signales(self):
        with contextlib.redirect_stdout(io.StringIO()), contextlib.redirect_stderr(io.StringIO()):
            entrees, echecs = l.relever(FauxPortail(), ["a", "x", "e"], pause=0)
        self.assertEqual([e["pdf"] for e in entrees], [B, A])
        self.assertEqual(echecs, ["x"])


if __name__ == "__main__":
    unittest.main()
