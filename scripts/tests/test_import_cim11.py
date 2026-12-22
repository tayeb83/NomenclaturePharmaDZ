"""Import CIM-11 : construction des lignes et mise à jour d'une version à l'autre (base : TEST_DATABASE_URL)."""

import os
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "scripts"))
import import_cim11 as m  # noqa: E402


def ligne(code, uri, titre, chapitre="21", residuel="False"):
    return {"Code": code, "Linearization URI": uri, "Title": titre, "ClassKind": "category", "ChapterNo": chapitre, "IsResidual": residuel}


class Construction(unittest.TestCase):
    def test_self_test(self):
        m.self_test()

    def test_lignes(self):
        fr = [ligne("MG26", "u1", "- - Fièvre"), ligne("XA1", "u2", "- Extension", "X"), ligne("MB4D", "u3", "Céphalée")]
        passage = [{"icd11Code": "MG26", "icd10Code": "R50", "icd10Title": "Fever"}, {"icd11Code": "MB4D", "icd10Code": "R25-R29", "icd10Title": "Bloc"}]
        r = m.construire(fr, [{"Linearization URI": "u1", "Title": "- - حمى"}], passage)
        self.assertEqual([(x[0], x[2], x[3], x[6]) for x in r], [("MG26", "Fièvre", "حمى", "R50"), ("MB4D", "Céphalée", None, None)])


@unittest.skipUnless(os.environ.get("TEST_DATABASE_URL"), "TEST_DATABASE_URL non défini")
class MiseAJour(unittest.TestCase):
    def test_nouvelle_version(self):
        import psycopg2
        conn = psycopg2.connect(os.environ["TEST_DATABASE_URL"])
        self.addCleanup(conn.close)  # jamais de commit : tout est annulé
        cur = conn.cursor()
        cur.execute("DELETE FROM rcp_fait_codes; DELETE FROM cim11_codes")
        cur.execute("INSERT INTO rcp_documents (rcp_id, nom_commercial, pdf_url) VALUES (gen_random_uuid(), 'X', 'https://rcp.anpp.dz/py.pdf') RETURNING rcp_id")
        cur.execute("INSERT INTO rcp_faits (rcp_id, type, section, page, libelle, cle) VALUES (%s, 'contre_indication', '4.3', 1, 'x', 'x') RETURNING id", cur.fetchone())
        fait = cur.fetchone()[0]
        m.importer(cur, m.construire([ligne("AA00", "a", "A"), ligne("AA01", "b", "B"), ligne("AA02", "c", "C")], [], []), "2025-01")
        for c in ("AA00", "AA01", "AA02"):
            cur.execute("INSERT INTO rcp_fait_codes VALUES (%s, %s, 'exact', 'valide', 'TM', NOW())", (fait, c))
        cur.execute("DROP TABLE cim11_neuf")
        bilan = m.importer(cur, m.construire([ligne("AA00", "a", "A"), ligne("AA01", "b", "B modifié")], [], []), "2026-01")
        self.assertEqual(bilan, {"codes": 2, "retires": 1, "associations_a_revalider": 1})
        cur.execute("SELECT c.code, fc.statut, c.retire FROM cim11_codes c JOIN rcp_fait_codes fc USING (code) ORDER BY 1")
        self.assertEqual(cur.fetchall(), [("AA00", "valide", False), ("AA01", "propose", False), ("AA02", "valide", True)])


if __name__ == "__main__":
    unittest.main()
