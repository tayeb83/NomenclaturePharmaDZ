#!/usr/bin/env python3
"""
DwaDZ — Substances EMA (SMS) : rapprochement avec les DCI de la nomenclature
============================================================================

Lit l'export SMS de l'EMA (ema_sms_substance.csv, une ligne par nom de substance),
découpe chaque DCI de la nomenclature en substances (comme lib/guide-core.ts → normaliserDci)
et cherche la substance SMS correspondante : formule brute, masse molaire, InChIKey,
codes EV et UNII, substance parente (fraction active d'un sel).

Usage :
    # Rapport seul (aucune écriture) :
    DATABASE_URL=... python scripts/import_sms_substances.py --csv ema_sms_substance.csv

    # Écrit sms_substances et dci_sms (sql/47_sms_substances.sql appliqué au préalable) :
    DATABASE_URL=... python scripts/import_sms_substances.py --csv ema_sms_substance.csv --apply

    # Sans base : DCI lues dans un fichier texte (une par ligne)
    python scripts/import_sms_substances.py --csv ema_sms_substance.csv --dci-file dcis.txt

    # Liste des substances à relire (non trouvées, approchées) :
    ... --report rapport_sms.csv

    # Vérifie le découpage des DCI contre tests/sms/decoupage.json (le même que le test TypeScript) :
    python scripts/import_sms_substances.py --self-test

Le rapprochement, du plus sûr au moins sûr :
    exact            même nom (français ou anglais) à l'écriture près : accents, ponctuation,
                     ordre des mots, « de », accord (« TRIHYDRATÉE » = « TRIHYDRATE »)
    approche         même nom une fois le français rapproché de l'anglais
                     (CALCIQUE → CALCIUM, CHLORHYDRATE → HYDROCHLORIDE, -IQUE → -IC, -INE → -IN)
    fraction-active  le sel ou l'hydrate n'existe pas dans SMS : on rattache la fraction active
                     (partie « EXPRIME EN … », ou le nom sans sel ni hydrate)
Les lignes corrigées à la main (dci_sms.source = 'manual') ne sont jamais écrasées.
"""

from __future__ import annotations

import argparse
import csv
import json
import os
import re
import sys
import unicodedata
from collections import Counter, defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent

# ─── Découpage des DCI : portage de normaliserDci (lib/guide-core.ts) ─────────
# Doit rester identique au TypeScript : c'est la clé de dci_sms que la fiche relit.
# tests/sms/decoupage.json est vérifié des deux côtés.

_MAJ = 'A-ZÀ-Ü'


def substances_de_dci(raw: str | None) -> list[str]:
    s = (raw or '').upper()
    s = re.sub(r'\*+', '', s)
    s = re.sub(r'\s+', ' ', s)
    s = re.sub(r'\s*\+\s*', ' + ', s)
    s = re.sub(rf'([{_MAJ})]{{2,}})\s*/\s*(?=[{_MAJ}(]{{2,}})', r'\1 + ', s)
    s = re.sub(r'\s+ET\s+', ' + ', s)
    s = re.sub(rf',\s+(?=[{_MAJ}]{{2,}})', ' + ', s)
    s = s.strip()
    if not s:
        return []
    return [p.strip() for p in s.split(' + ') if p.strip()]


# ─── Clés de comparaison ──────────────────────────────────────────────────────

def fold(s: str) -> str:
    s = unicodedata.normalize('NFD', s).encode('ascii', 'ignore').decode().upper()
    return re.sub(r'[^A-Z0-9]+', ' ', s).strip()


MOTS_VIDES = {'DE', 'D', 'DU', 'DES', 'LA', 'LE', 'L'}


def _jetons(s: str) -> list[str]:
    out = []
    for t in fold(s).split():
        if t in MOTS_VIDES:
            continue
        if t.endswith('EE'):          # accord : TRIHYDRATEE → TRIHYDRATE
            t = t[:-1]
        out.append(t)
    return out


def cle_exacte(s: str) -> str:
    return ' '.join(sorted(_jetons(s)))


# Écritures françaises des sels → écriture anglaise de SMS
SELS_FR_EN = {
    'CALCIQUE': 'CALCIUM', 'HEMICALCIQUE': 'HEMICALCIUM', 'SODIQUE': 'SODIUM', 'DISODIQUE': 'DISODIUM',
    'POTASSIQUE': 'POTASSIUM', 'DIPOTASSIQUE': 'DIPOTASSIUM', 'MAGNESIQUE': 'MAGNESIUM', 'ZINCIQUE': 'ZINC',
    'FERREUX': 'FERROUS', 'FERRIQUE': 'FERRIC', 'LITHIQUE': 'LITHIUM',
    'CHLORHYDRATE': 'HYDROCHLORIDE', 'DICHLORHYDRATE': 'DIHYDROCHLORIDE', 'HYDROCHLORURE': 'HYDROCHLORIDE',
    'BROMHYDRATE': 'HYDROBROMIDE', 'SULPHATE': 'SULFATE', 'BESYLATE': 'BESILATE', 'MESYLATE': 'MESILATE',
    'TOSYLATE': 'TOSILATE', 'CHLORURE': 'CHLORIDE', 'BROMURE': 'BROMIDE', 'IODURE': 'IODIDE',
    'HYDROXYDE': 'HYDROXIDE', 'OXYDE': 'OXIDE', 'ANHYDRE': 'ANHYDROUS', 'ACIDE': 'ACID',
}


def _en(t: str) -> str:
    t = SELS_FR_EN.get(t, t)
    if t.endswith('IQUE'):            # ACETYLSALICYLIQUE → ACETYLSALICYLIC
        t = t[:-4] + 'IC'
    if t.endswith('E') and len(t) > 4:  # ATORVASTATINE → ATORVASTATIN
        t = t[:-1]
    return t


def cle_approchee(s: str) -> str:
    return ' '.join(sorted(_en(t) for t in _jetons(s)))


# Sels, hydrates et contre-ions retirés pour retrouver la fraction active
SELS = set((
    'CHLORHYDRATE DICHLORHYDRATE HYDROCHLORURE HYDROCHLORIDE DIHYDROCHLORIDE BROMHYDRATE HYDROBROMIDE '
    'SULFATE SULPHATE HEMISULFATE PHOSPHATE DIPHOSPHATE SODIQUE DISODIQUE SODIUM DISODIUM CALCIQUE CALCIUM '
    'HEMICALCIQUE HEMICALCIUM POTASSIQUE POTASSIUM MAGNESIQUE MAGNESIUM MONOHYDRATE DIHYDRATE TRIHYDRATE '
    'SESQUIHYDRATE HEMIHYDRATE PENTAHYDRATE HEPTAHYDRATE HYDRATE ANHYDRE ANHYDROUS MALEATE FUMARATE TARTRATE '
    'BITARTRATE SUCCINATE MESILATE MESYLATE BESILATE BESYLATE TOSILATE CITRATE ACETATE DIACETATE BENZOATE '
    'LACTATE GLUCONATE OXALATE VALERATE PROPIONATE DIPROPIONATE NITRATE BROMURE CHLORURE IODURE TROMETAMOL '
    'DIETHYLAMINE ARGININE LYSINE MEGLUMINE ERBUMINE OLAMINE MONOSODIQUE TRISODIQUE MONOPOTASSIQUE '
    'TRISESQUIHYDRATE HEMIPENTAHYDRATE TETRAHYDRATE HEXAHYDRATE SEL'
).split())


def que_des_sels(s: str) -> bool:
    """« CHLORHYDRATE », « SODIQUE MONOHYDRATEE », « SEL DE SODIUM » : rien d'autre qu'un sel ou un hydrate."""
    t = _jetons(s)
    return bool(t) and all(x in SELS or x.endswith('HYDRATE') for x in t)


def dessale(s: str) -> str:
    return ' '.join(t for t in _jetons(s) if t not in SELS)


# « EXPRIME EN », et ses fautes fréquentes dans la nomenclature : EXPIRIME, EXPERIME, EXRIME
EXPRIME = re.compile(r'^(.*?)\s+EX[A-Z]{0,3}RIM[A-Z]*\s+(?:EN|SOUS FORME DE)\s+(.+)$')
# « X SOUS FORME DE Y », « X (SOUS FORME D'Y) », « X S/F Y »
SOUS_FORME = re.compile(r"^(.*?)\s*\bSOUS FORME\b\s*(?:(?:DE|D)\b\s*'?\s*)?(.*)$")
ALIAS = re.compile(r"^(?:OU|SOIT|VIT\b\.?|VITAMINE)\s*")

# « ACIDE CLAVULANIQUE POTASSIQUE » → « CLAVULANATE DE POTASSIUM » (écriture de SMS)
METAUX = {'POTASSIQUE': 'POTASSIUM', 'POTASSIUM': 'POTASSIUM', 'MONOPOTASSIQUE': 'POTASSIUM',
          'SODIQUE': 'SODIUM', 'SODIUM': 'SODIUM', 'MONOSODIQUE': 'SODIUM', 'DISODIQUE': 'DISODIUM',
          'CALCIQUE': 'CALCIUM', 'CALCIUM': 'CALCIUM', 'MAGNESIQUE': 'MAGNESIUM', 'MAGNESIUM': 'MAGNESIUM'}


def sel_d_acide(texte: str) -> str | None:
    t = _jetons(texte)
    acide = next((x for x in t if x.endswith('IQUE') and x not in METAUX), None)
    metal = next((METAUX[x] for x in t if x in METAUX), None)
    if 'ACIDE' in t and acide and metal:
        reste = [x for x in t if x not in ('ACIDE', acide, 'SEL') and x not in METAUX]
        return ' '.join([acide[:-4] + 'ATE', 'DE', metal, *reste])
    return None


def _propre(s: str) -> str:
    s = unicodedata.normalize('NFD', s).encode('ascii', 'ignore').decode().upper()
    s = s.replace('\u2019', "'")
    s = re.sub(r'\bS\s*/\s*F\b\.?', ' SOUS FORME DE ', s)
    s = re.sub(r'\bDCI\b|\bD\.C\.I\.?', ' ', s)
    return re.sub(r'\s+', ' ', s).strip()


def lectures(substance: str) -> tuple[list[tuple[str, bool]], list[str]]:
    """
    Façons de lire une substance de la nomenclature, de la plus précise à la plus large.
    Rend (candidats, fractions). Candidats : les écritures à chercher telles quelles dans SMS (le sel ou la
    forme réellement contenus), chacune marquée « partielle » si elle laisse de côté une information
    (le sel, la forme, l'ester) : trouvée seule, elle ne vaut que comme fraction active. Fractions : celles
    de la fraction active (« EXPRIME EN … », la base
    d'une forme « SOUS FORME DE … », un nom entre parenthèses).
    """
    s = _propre(substance)
    m = EXPRIME.match(s)
    x, y = (m.group(1), m.group(2)) if m else (s, None)
    fractions = [y] if y else []
    interieurs = re.findall(r'\(([^()]*)\)', x)
    a = re.sub(r'\([^()]*\)', ' ', x).replace('(', ' ').replace(')', ' ')
    forme, alias = None, []
    for i in (i.strip() for i in interieurs):
        if not i:
            continue
        if (sf := SOUS_FORME.match(i)) and not sf.group(1).strip():
            forme = sf.group(2)
        elif que_des_sels(i):
            forme = i
        elif ALIAS.match(i):
            alias.append(ALIAS.sub('', i))
        else:
            fractions.append(i)
    if forme is None and (sf := SOUS_FORME.match(a)) and sf.group(1).strip():
        a, forme = sf.group(1), sf.group(2)
    a = re.sub(r'\s+', ' ', a).strip()
    a = re.sub(r'\s+', ' ', a).strip()
    # Un nom entre parenthèses qui n'est ni un alias ni contenu dans le nom (« TESTOSTERONE (HEPTYLATE) ») :
    # on l'essaie accolé au nom ; si seul le nom est trouvé, l'information perdue fait de lui une fraction active.
    ajouts = [i for i in fractions[1 if y else 0:] if not set(_jetons(i)) <= set(_jetons(a))]
    candidats: list[tuple[str, bool]] = []
    if forme:
        forme = forme.strip()
        if que_des_sels(forme):
            candidats.append((f'{a} {forme}', False))
        else:
            if not set(_jetons(a)) <= set(_jetons(forme)):
                candidats.append((f'{a} {forme}', False))     # HALOPERIDOL + DECANOATE
            candidats.append((forme, False))                   # PROPACETAMOL CHLORHYDRATE, CEFAZOLINE SODIQUE
        fractions.insert(0, a)
    candidats += [(f'{a} {i}', False) for i in ajouts]
    candidats.append((a, bool(forme or ajouts)))
    candidats += [(x, False) for x in alias]
    # chaque écriture « ACIDE …IQUE + métal » suivie de son écriture en sel (CLAVULANATE DE POTASSIUM)
    avec_sels: list[tuple[str, bool]] = []
    for t, p in candidats:
        avec_sels.append((t, p))
        if v := sel_d_acide(t):
            avec_sels.append((v, p))
    candidats = avec_sels
    vus: set[str] = set()
    uniques = []
    for t, p in candidats:
        if t and cle_exacte(t) not in vus:
            vus.add(cle_exacte(t))
            uniques.append((t, p))
    vus_f: set[str] = set()
    fr = [f for f in fractions if f and not (cle_exacte(f) in vus_f or vus_f.add(cle_exacte(f)))]
    return uniques, fr

# ─── Référentiel SMS ──────────────────────────────────────────────────────────

LANGUES = {'English', 'French'}
RANG_TYPE = {'Chemical': 0, 'Specified Substance Group 1': 1}


class Sms:
    def __init__(self, chemin: str):
        self.subs: dict[str, dict] = {}
        self.index = {'exact': defaultdict(set), 'approche': defaultdict(set)}
        with open(chemin, encoding='utf-8-sig', newline='') as f:
            for r in csv.DictReader(f):
                sid = (r.get('#SMS_ID') or r.get('SMS_ID') or '').strip()
                if not sid:
                    continue
                s = self.subs.get(sid)
                if s is None:
                    s = self.subs[sid] = {
                        'sms_id': sid, 'nom': None, 'nom_fr': None,
                        'type_substance': r['Substance_Type'] or None,
                        'formule': (r['Molecular_Formula'] or '').strip() or None,
                        'masse_molaire': _nombre(r['Molecular_Weight']),
                        'inchikey': (r['Inchikey'] or '').strip() or None,
                        'ev_code': r['EV_Code'] or None, 'unii': r['UNII'] or None,
                        'parent_sms_id': (r['Parent_Substance'] or '').strip() or None,
                    }
                nom = r['Substance_Name'].strip()
                if r['Is_Preferred_Name'] == 'True' and not s['nom']:
                    s['nom'] = nom
                if r['Language'] == 'French' and not s['nom_fr']:
                    s['nom_fr'] = nom
                if r['Language'] in LANGUES and nom:
                    self.index['exact'][cle_exacte(nom)].add(sid)
                    self.index['approche'][cle_approchee(nom)].add(sid)
        for s in self.subs.values():
            s['nom'] = s['nom'] or s['nom_fr'] or s['sms_id']

    def _choisir(self, ids: set[str], texte: str) -> str:
        """
        Une clé peut mener à plusieurs substances, parfois à cause d'un synonyme erroné dans SMS
        (« fumarate de kétotifène » rangé sous Quetiapine fumarate). On préfère la substance dont le
        nom préféré est celui cherché, puis celle dont le nom préféré contient la molécule cherchée.
        """
        voulu = set(cle_approchee(dessale(texte) or texte).split())
        def rang(i: str):
            nom = self.subs[i]['nom']
            return (
                cle_approchee(nom) != cle_approchee(texte),
                not voulu <= set(cle_approchee(nom).split()),
                self.subs[i]['inchikey'] is None,
                RANG_TYPE.get(self.subs[i]['type_substance'] or '', 2),
                i,
            )
        return min(ids, key=rang)

    def chercher(self, texte: str) -> tuple[str, str] | None:
        for niveau, cle in (('exact', cle_exacte), ('approche', cle_approchee)):
            k = cle(texte)
            if k and (ids := self.index[niveau].get(k)):
                return self._choisir(ids, texte), niveau
        return None

    def rapprocher(self, substance: str) -> dict | None:
        candidats, fractions = lectures(substance)
        fraction_id = next((r[0] for t in fractions if (r := self.chercher(t))), None)
        for texte, partiel in candidats:
            if trouve := self.chercher(texte):
                sid, relation = trouve
                if partiel:
                    return {'sms_id': sid, 'relation': 'fraction-active',
                            'fraction_sms_id': p if (p := self.subs[sid]['parent_sms_id']) in self.subs else None}
                fraction = self.subs[sid]['parent_sms_id'] or (fraction_id if fraction_id != sid else None)
                if fraction and fraction not in self.subs:
                    fraction = None
                return {'sms_id': sid, 'relation': relation, 'fraction_sms_id': fraction}
        # ni le sel ni la forme dans SMS : la fraction active. Sans retirer de « sel » dans une
        # association écrite avec « / » : on y perdrait une substance (VITAMINE C/GLUCONATE DE CALCIUM).
        sans_sel = [] if '/' in substance else [dessale(c) for c, _ in candidats]
        for texte in (t for t in (*fractions, *sans_sel) if t and len(t.replace(' ', '')) >= 5):
            if r := self.chercher(texte):
                sid = r[0]
                parent = self.subs[sid]['parent_sms_id']
                return {'sms_id': sid, 'relation': 'fraction-active',
                        'fraction_sms_id': parent if parent in self.subs else None}
        return None


def _nombre(v: str) -> float | None:
    try:
        return float(v) if v and v.strip() else None
    except ValueError:
        return None

# ─── Base de données ──────────────────────────────────────────────────────────

def connexion():
    try:
        import psycopg2
    except ImportError:
        sys.exit('❌  psycopg2 non installé. Lancez : pip install psycopg2-binary')
    url = (os.environ.get('DATABASE_URL') or os.environ.get('POSTGRES_URL')
           or os.environ.get('POSTGRES_PRISMA_URL') or os.environ.get('SUPABASE_DB_URL'))
    if url:
        return psycopg2.connect(url, sslmode='require' if os.environ.get('DATABASE_SSL') == 'true' else 'prefer')
    return psycopg2.connect(
        host=os.environ.get('PGHOST', 'localhost'), port=int(os.environ.get('PGPORT', 5432)),
        dbname=os.environ.get('PGDATABASE', 'pharmaveille'), user=os.environ.get('PGUSER', 'postgres'),
        password=os.environ.get('PGPASSWORD', ''))


def dci_de_la_base(conn) -> Counter:
    """Nombre de présentations par DCI, toutes sources confondues."""
    n: Counter = Counter()
    with conn.cursor() as cur:
        for table in ('enregistrements', 'retraits', 'non_renouveles'):
            cur.execute(f"SELECT to_regclass('public.{table}') IS NOT NULL")
            if not cur.fetchone()[0]:
                continue
            cur.execute(f'SELECT dci, COUNT(*) FROM {table} WHERE dci IS NOT NULL GROUP BY dci')
            for dci, c in cur.fetchall():
                n[dci] += c
    return n


COLONNES = ['sms_id', 'nom', 'nom_fr', 'type_substance', 'formule', 'masse_molaire', 'inchikey', 'ev_code', 'unii', 'parent_sms_id']


def ecrire(conn, sms: Sms, liens: dict[str, dict]) -> None:
    import psycopg2.extras
    with conn.cursor() as cur:
        cur.execute("SELECT substance FROM dci_sms WHERE source = 'manual'")
        manuels = {r[0] for r in cur.fetchall()}
        cur.execute("SELECT sms_id, fraction_sms_id FROM dci_sms WHERE source = 'manual'")
        utiles = {i for row in cur.fetchall() for i in row if i}
        for l in liens.values():
            utiles.update(i for i in (l['sms_id'], l['fraction_sms_id']) if i)
        utiles.update(p for i in list(utiles) if (p := sms.subs.get(i, {}).get('parent_sms_id')))
        lignes = [tuple(sms.subs[i][c] for c in COLONNES) for i in sorted(utiles) if i in sms.subs]
        psycopg2.extras.execute_values(cur, f"""
            INSERT INTO sms_substances ({', '.join(COLONNES)}) VALUES %s
            ON CONFLICT (sms_id) DO UPDATE SET {', '.join(f'{c} = EXCLUDED.{c}' for c in COLONNES[1:])}, updated_at = NOW()
        """, lignes)
        cur.execute("DELETE FROM dci_sms WHERE source = 'auto'")
        psycopg2.extras.execute_values(cur, """
            INSERT INTO dci_sms (substance, sms_id, relation, fraction_sms_id) VALUES %s
            ON CONFLICT (substance) DO NOTHING
        """, [(s, l['sms_id'], l['relation'], l['fraction_sms_id']) for s, l in liens.items() if s not in manuels])
    conn.commit()
    print(f'✅  {len(lignes)} substances SMS, {len([s for s in liens if s not in manuels])} liens écrits '
          f'({len(manuels)} corrections manuelles conservées)')

# ─── Programme ────────────────────────────────────────────────────────────────

# Lectures attendues : (substance, premier candidat cherché, partiel, fractions)
LECTURES = [
    ('PARACETAMOL', 'PARACETAMOL', False, []),
    ('SILDENAFIL SOUS FORME DE CITRATE', 'SILDENAFIL CITRATE', False, ['SILDENAFIL']),
    ('LOPERAMIDE (SOUS FORME DE CHLORHYDRATE)', 'LOPERAMIDE CHLORHYDRATE', False, ['LOPERAMIDE']),
    ('RUPATADINE S/F FUMARATE', 'RUPATADINE FUMARATE', False, ['RUPATADINE']),
    ('ROSUVASTATINE SOUS FORME DE ROSUVASTATINE CALCIQUE', 'ROSUVASTATINE CALCIQUE', False, ['ROSUVASTATINE']),
    ('PARACETAMOL (SOUS FORME DE PROPACETAMOL CHLORHYDRATE)', 'PARACETAMOL PROPACETAMOL CHLORHYDRATE', False, ['PARACETAMOL']),
    ('ACIDE CLAVULANIQUE (SOUS FORME POTASSIQUE)', 'ACIDE CLAVULANIQUE POTASSIQUE', False, ['ACIDE CLAVULANIQUE']),
    ('SALBUTAMOL SULFATE EXPIRIME EN SALBUTAMOL', 'SALBUTAMOL SULFATE', False, ['SALBUTAMOL']),
    ('PERINDOPRIL ARGININE (PERINDOPRIL)', 'PERINDOPRIL ARGININE', False, ['PERINDOPRIL']),
    ('THIAMINE (CHLORHYDRATE) (OU VITAMINE B1)', 'THIAMINE CHLORHYDRATE', False, ['THIAMINE']),
    ('TESTOSTERONE (HEPTYLATE)', 'TESTOSTERONE HEPTYLATE', False, ['HEPTYLATE']),
]


def self_test() -> int:
    cas = json.loads((ROOT / 'tests/sms/decoupage.json').read_text(encoding='utf-8'))
    erreurs = [(c['dci'], c['substances'], substances_de_dci(c['dci']))
               for c in cas if substances_de_dci(c['dci']) != c['substances']]
    for dci, attendu, obtenu in erreurs:
        print(f'❌  {dci!r} : attendu {attendu}, obtenu {obtenu}')
    print(f'{len(cas) - len(erreurs)}/{len(cas)} découpages identiques au TypeScript')
    mauvaises = 0
    for substance, premier, partiel, fractions in LECTURES:
        c, f = lectures(substance)
        if (c[0][0], c[0][1], f) != (premier, partiel, fractions):
            mauvaises += 1
            print(f'❌  {substance!r} : {c[:3]} / {f}')
    # TESTOSTERONE seul ne vaut que comme fraction active : l'ester est perdu
    if lectures('TESTOSTERONE (HEPTYLATE)')[0][-1] != ('TESTOSTERONE', True):
        mauvaises += 1
        print('❌  TESTOSTERONE (HEPTYLATE) : le nom seul doit être marqué partiel')
    print(f'{len(LECTURES) + 1 - mauvaises}/{len(LECTURES) + 1} lectures conformes')
    return 1 if erreurs or mauvaises else 0


def main() -> int:
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument('--csv', help='export SMS (ema_sms_substance.csv)')
    p.add_argument('--dci-file', help='DCI à rapprocher, une par ligne (sans base de données)')
    p.add_argument('--apply', action='store_true', help='écrire dans sms_substances et dci_sms')
    p.add_argument('--report', help='CSV des substances non trouvées ou approchées, à relire')
    p.add_argument('--self-test', action='store_true')
    a = p.parse_args()
    if a.self_test:
        return self_test()
    if not a.csv:
        p.error('--csv est requis')

    print('→ lecture de SMS…')
    sms = Sms(a.csv)
    print(f'  {len(sms.subs)} substances')

    conn = None
    if a.dci_file:
        dcis = Counter(l.strip() for l in open(a.dci_file, encoding='utf-8') if l.strip())
    else:
        conn = connexion()
        dcis = dci_de_la_base(conn)
    poids: Counter = Counter()
    for dci, n in dcis.items():
        for s in substances_de_dci(dci):
            poids[s] += n
    print(f'  {len(dcis)} DCI, {len(poids)} substances distinctes dans la nomenclature')

    liens = {s: l for s in poids if (l := sms.rapprocher(s))}
    par_relation = Counter(l['relation'] for l in liens.values())
    total = sum(poids.values())
    couvert = sum(poids[s] for s in liens)
    print(f'  rapprochées : {len(liens)}/{len(poids)} substances '
          f'({100 * couvert / max(total, 1):.1f} % des présentations) — '
          + ', '.join(f'{k} {v}' for k, v in par_relation.most_common()))
    avec_cle = sum(1 for l in liens.values() if sms.subs[l['sms_id']]['inchikey'])
    print(f'  dont {avec_cle} avec InChIKey')
    manquantes = [s for s, _ in poids.most_common() if s not in liens]
    if manquantes:
        print('  non trouvées les plus fréquentes : ' + ' | '.join(manquantes[:15]))

    if a.report:
        with open(a.report, 'w', encoding='utf-8', newline='') as f:
            w = csv.writer(f)
            w.writerow(['substance', 'presentations', 'relation', 'sms_id', 'nom_sms', 'inchikey', 'fraction_active'])
            for s, n in poids.most_common():
                l = liens.get(s)
                if l and l['relation'] == 'exact':
                    continue
                sub = sms.subs[l['sms_id']] if l else {}
                frac = sms.subs.get(l['fraction_sms_id'] or '', {}).get('nom') if l else None
                w.writerow([s, n, l['relation'] if l else 'non trouvée', sub.get('sms_id'), sub.get('nom'), sub.get('inchikey'), frac])
        print(f'  rapport : {a.report}')

    if a.apply:
        if conn is None:
            sys.exit('❌  --apply demande la base (pas de --dci-file)')
        ecrire(conn, sms, liens)
    else:
        print('ℹ️   rapport seul : ajoutez --apply pour écrire en base')
    return 0


if __name__ == '__main__':
    sys.exit(main())
