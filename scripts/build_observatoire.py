#!/usr/bin/env python3
"""
Génère lib/observatoire-data.ts (page /observatoire) à partir du fichier Excel de la
nomenclature nationale. À relancer à chaque nouvelle version :

    python3 scripts/build_observatoire.py "NOMENCLATURE-VERSION-OCTOBRE-2026.xlsx" "Octobre 2026"

Le premier onglet doit être la nomenclature, avec une ligne d'en-tête contenant
« N°ENREGISTREMENT ». Un onglet « SUSPENSION TEMPORAIRE » est utilisé s'il existe.
"""
import json, re, sys, unicodedata
from pathlib import Path
import pandas as pd

COLS=['n','n_enreg','code','dci','marque','forme','dosage','cond','liste','p1','p2','obs','labo','pays','date_init','date_final','type','statut','stab']
def norm(v):
    if pd.isna(v): return ''
    return re.sub(r'\s+',' ',str(v)).strip().upper()
def load(path, sheet=0):
    raw=pd.read_excel(path, sheet_name=sheet, header=None)
    hdr=None
    for i in range(min(30,len(raw))):
        if any('ENREGISTREMENT' in str(x) and 'N°' in str(x) for x in raw.iloc[i]): hdr=i;break
    df=raw.iloc[hdr+1:, :19].copy(); df.columns=COLS[:df.shape[1]]
    df=df[df['marque'].notna() | df['dci'].notna()]
    for c in ['n_enreg','code','dci','marque','forme','dosage','labo','pays','type','statut','liste','cond']:
        if c in df: df[c]=df[c].map(norm)
    df['date_init']=pd.to_datetime(df['date_init'], errors='coerce')
    df['date_final']=pd.to_datetime(df['date_final'], errors='coerce')
    df['pid']=df['marque']+'|'+df['dosage']+'|'+df['labo']
    df['key']=df['marque']+'|'+df['dci']+'|'+df['dosage']+'|'+df['forme']+'|'+df['labo']
    return df

SALTS = r"CHLORHYDRATE|DICHLORHYDRATE|HYDROCHLORIDE|DIHYDROCHLORIDE|CHLORIDRATE|HYDROCHLORURE|SODIQUE|DISODIQUE|MONOSODIQUE|SODIUM|CALCIQUE|CALCIUM|POTASSIQUE|POTASSIUM|MAGNESIEN|MAGNESIUM|TRIHYDRATE|TRIHYDRATEE|DIHYDRATE|MONOHYDRATE|MONOHYDRATEE|HEMIHYDRATE|SESQUIHYDRATE|PENTAHYDRATE|TETRAHYDRATE|HEPTAHYDRATE|HYDRATE|HYDRATEE|ANHYDRE|MALEATE|HYDROGENOMALEATE|FUMARATE|HEMIFUMARATE|BESILATE|BESYLATE|MESILATE|MESYLATE|DIMESILATE|TARTRATE|BITARTRATE|HEMITARTRATE|SUCCINATE|CITRATE|SULFATE|HEMISULFATE|PHOSPHATE|DIPHOSPHATE|BROMURE|BROMHYDRATE|HYDROBROMIDE|BROMIDE|NITRATE|LACTATE|GLUCONATE|MALATE|ESILATE|TOSILATE|TOSYLATE|OXALATE|HYCLATE|ARGININE|LYSINE|TROMETAMOL|SEL|BASE|ACETATE|DE|D|DU|EN|ET"
def norm_one(x):
    x = re.sub(r"\(.*?\)", " ", x)
    m = re.search(r"EXPRIM\w*\s+EN\s+(.*)$", x)
    if m: x = m.group(1)
    x = re.split(r"\bSOUS (?:LA )?FORME\b", x)[0]
    x = re.sub(r"\b(?:%s)\b" % SALTS, " ", x)
    x = re.sub(r"[^A-Z0-9 \-]", " ", x)
    return re.sub(r"\s+", " ", x).strip()
def substance(dci):
    s = unicodedata.normalize('NFKD', str(dci)).encode('ascii','ignore').decode().upper().replace("'", " ")
    parts = [norm_one(p) for p in re.split(r"\s*/\s*|\s+\+\s+", s) if p.strip()]
    parts = sorted(set(p for p in parts if p))
    return " / ".join(parts) or s.strip()

# Intitulés des classes (2 premiers chiffres du code de la nomenclature), donnés par DwaDZ.
CL={'01':'Allergologie','02':'Anesthésie','03':'Antalgiques','04':'Anti-inflammatoires','05':'Cancérologie','06':'Cardiologie','07':'Dermatologie','08':'Produits de contraste','09':'Endocrinologie & hormones','10':'Gastro-entérologie','11':'Gynécologie-obstétrique','12':'Hématologie','13':'Infectiologie','14':'Métabolisme, nutrition, diabète','15':'Neurologie','16':'Psychiatrie','17':'Ophtalmologie','18':'ORL','19':'Antiparasitaires','20':'Pneumologie','21':'Rhumatologie','22':'ORL / voies aériennes','23':'Stomatologie','24':'Toxicologie / antidotes','25':'Urologie-néphrologie','26':'Antiseptiques & solutés','27':'Immunologie / greffe','28':'Maladies rares'}

PAYS = {'INDIA': 'INDE', 'HOLLAND': 'PAYS BAS', 'PAYS-BAS': 'PAYS BAS', 'JAPAN': 'JAPON', 'UAE': 'EMIRATS ARABES UNIS'}
PAYS_FR = {'FRANCE': 'France', 'INDE': 'Inde', 'ALLEMAGNE': 'Allemagne', 'JORDANIE': 'Jordanie', 'ROYAUME-UNI': 'Royaume-Uni',
           'SUISSE': 'Suisse', 'PAYS BAS': 'Pays-Bas', 'ITALIE': 'Italie', 'ALGERIE': 'Algérie (titulaire algérien)', 'TURQUIE': 'Turquie',
           'BELGIQUE': 'Belgique', 'ESPAGNE': 'Espagne', 'DANEMARK': 'Danemark', 'AUTRICHE': 'Autriche', 'SUEDE': 'Suède', 'USA': 'États-Unis',
           'ARABIE SAOUDITE': 'Arabie saoudite', 'IRLANDE': 'Irlande', 'TUNISIE': 'Tunisie', 'EGYPTE': 'Égypte'}


def build(path, version):
    d = load(path).copy()
    d['pays'] = d.pays.replace(PAYS)
    d['cls'] = d.code.str[:2]
    d['dci'] = d.dci.map(substance)
    d['loc'] = d.statut == 'F'
    d['an'] = d.date_init.dt.year
    o = {'version': version}
    o['kpi'] = {'presentations': len(d), 'local_pct': round(float(d['loc'].mean()) * 100, 1), 'dci': int(d.dci.nunique()),
                'labos': int(d.labo.nunique()), 'pays': int(d.pays.nunique()), 'marques': int(d.marque.nunique())}
    cl = []
    for c, g in d.groupby('cls'):
        if c not in CL:
            continue
        dg = g.groupby('dci')['loc'].any()
        cl.append({'code': c, 'label': CL[c], 'n': len(g), 'local': int(g['loc'].sum()), 'local_pct': round(float(g['loc'].mean()) * 100, 1),
                   'dci': int(g.dci.nunique()), 'dci_import_only': int((~dg).sum())})
    o['classes'] = sorted(cl, key=lambda x: x['local_pct'])
    lb = d.groupby('labo').agg(n=('n_enreg', 'size'), local=('loc', 'sum'), pays=('pays', lambda s: s.mode()[0])).sort_values('n', ascending=False).head(15).reset_index()
    o['labos'] = [{'labo': r.labo, 'n': int(r.n), 'local': int(r.local), 'pays': r.pays} for r in lb.itertuples()]
    im = d[~d['loc']]
    pc = im.pays.value_counts()
    o['pays_import'] = [{'pays': PAYS_FR.get(k, k.title()), 'n': int(v)} for k, v in pc.head(10).items()]
    o['pays_import'].append({'pays': f'Autres pays ({max(len(pc) - 10, 0)})', 'n': int(pc.iloc[10:].sum())})
    o['import_total'] = int(len(im))
    y = d[(d.an >= 1996) & (d.an <= d.an.max())]
    yy = y.groupby(['an', 'loc']).size().unstack(fill_value=0)
    o['annees'] = [{'an': int(a), 'local': int(r.get(True, 0)), 'import': int(r.get(False, 0))} for a, r in yy.iterrows()]
    t = d.type.replace({'': 'Non précisé'}).value_counts()
    o['types'] = {k: int(t.get(k, 0)) for k in ['GE', 'RE', 'BIO', 'Non précisé']}
    tit = d.groupby('dci').labo.nunique()
    o['concurrence'] = [{'k': k, 'n': int(v)} for k, v in [('1 seul titulaire', (tit == 1).sum()), ('2 à 3', ((tit >= 2) & (tit <= 3)).sum()),
                                                          ('4 à 9', ((tit >= 4) & (tit <= 9)).sum()), ('10 et plus', (tit >= 10).sum())]]
    o['dci_top'] = [{'dci': k, 'titulaires': int(v), 'presentations': int((d.dci == k).sum())} for k, v in tit.sort_values(ascending=False).head(10).items()]
    g = d.groupby('dci').agg(t=('labo', 'nunique'), loc=('loc', 'any'))
    o['risque'] = {'dci_total': int(len(g)), 'mono': int((g.t == 1).sum()), 'mono_import': int(((g.t == 1) & (~g['loc'])).sum()), 'import_only': int((~g['loc']).sum())}
    o['source'] = f'Nomenclature nationale des produits pharmaceutiques à usage humain, version {version.lower()}'
    return o


if __name__ == '__main__':
    if len(sys.argv) != 3:
        sys.exit(__doc__)
    o = build(sys.argv[1], sys.argv[2])
    out = Path(__file__).resolve().parent.parent / 'lib' / 'observatoire-data.ts'
    out.write_text(
        "/**\n * Données de l'Observatoire du médicament (page /observatoire).\n"
        " * FICHIER GÉNÉRÉ par scripts/build_observatoire.py à partir du fichier Excel de la\n"
        " * nomenclature : ne pas modifier à la main, relancer le script à chaque nouvelle version.\n */\n"
        f"export const OBSERVATOIRE = {json.dumps(o, ensure_ascii=False, indent=2)} as const\n\n"
        "export type Observatoire = typeof OBSERVATOIRE\n", encoding='utf-8')
    print(f'{out} : {o["kpi"]["presentations"]} présentations, {o["kpi"]["dci"]} substances')
