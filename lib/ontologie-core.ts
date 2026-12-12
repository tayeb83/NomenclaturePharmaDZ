/**
 * DwaDZ — Ontologie « produit » de la nomenclature : calcul pur, sans base de données.
 *
 * Range chaque spécialité dans une hiérarchie de concepts de médicament « virtuels », sur le modèle
 * des PhPID d'ISO IDMP (ISO 11616) et des niveaux équivalents de RxNorm, dm+d et SNOMED CT :
 *
 *   Niveau                         IDMP (PhPID)   RxNorm   dm+d   SNOMED CT
 *   ─────────────────────────────  ─────────────  ───────  ─────  ──────────────────────────────
 *   C  contient la substance X     —              IN       —      Product containing X
 *   N1 substance(s)                PhPID_SUB_L1   IN/MIN   VTM    Product containing only X
 *   N2 substance(s) + dosage       PhPID_SUB_L2   SCDC     —      (pas de niveau propre)
 *   N3 substance(s) + forme        PhPID_SUB_L3   SCDF     —      X-containing product in <forme>
 *   N4 substance(s)+dosage+forme   PhPID_SUB_L4   SCD      VMP    Clinical drug
 *   S  spécialité (marque, labo)   MPID           SBD      AMP    (extension nationale)
 *
 * Hiérarchie (rdfs:subClassOf) :  C ← N1 ← N2 ← N4 → N3 → N1 ;  une spécialité est une instance de son N4.
 * Une association A + B a un seul N1 « A + B », rangé sous C(A) et sous C(B).
 *
 * Normalisation : celle du site (lib/guide-core.ts) — DCI, dosage en UCUM, forme EDQM. Choix propres :
 *   - le dosage d'une concentration est ramené à 1 unité de dénominateur (« 250 mg/5 ml » = « 50 mg/ml »),
 *     comme la force « concentration » d'IDMP ; « 1000 mg » et « 1 g » ont la même clé ;
 *   - la forme est la forme normalisée du site (son code EDQM quand le lien est exact), et non la forme
 *     administrable : IDMP distingue les deux, la nomenclature non ;
 *   - un dosage ou une forme non reconnus forment quand même un nœud, marqué `aRelire` ;
 *   - les identifiants sont des empreintes SHA-1 courtes de la clé canonique : stables d'un import à l'autre
 *     tant que la composition ne change pas, mais PROVISOIRES — ce ne sont pas des PhPID officiels.
 *
 * Utilisé par lib/ontologie.ts (page /lab/ontologie) et scripts/ontologie_produit.mts (exports).
 */

import { createHash } from 'node:crypto'
import { normaliserDci, normaliserDosage, normaliserForme, type LigneNomenclature } from './guide-core.ts'

export const BASE = 'https://www.dzair-pharma.net/onto/'

// ─── Types ──────────────────────────────────────────────────────────────────

export type Force = { substance: string; valeur: number; unite: string; ucum: string | null; denom: { valeur: number; unite: string; ucum: string | null } | null }

export type Noeud = {
  id: string            // identifiant provisoire (empreinte)
  niveau: 'C' | 'N1' | 'N2' | 'N3' | 'N4'
  cle: string           // clé canonique dont l'identifiant est l'empreinte
  label: string
  parents: Set<string>
  substances: string[]
  forces?: Force[]
  forme?: { id: string; fr: string; edqm: string | null; edqmRelation: string | null; reconnu: boolean }
  aRelire: boolean
  specialites: Specialite[]
}

export type Specialite = {
  id: number; n_enreg: string | null; nom: string; labo: string | null; pays: string | null
  dosageBrut: string | null; formeBrute: string | null; statut: string | null
}

// ─── Utilitaires ────────────────────────────────────────────────────────────

export const fold = (s: string) => s.normalize('NFD').replace(/\p{Mn}/gu, '').replace(/\s+/g, ' ').trim().toUpperCase()
const empreinte = (niveau: string, cle: string) => `${niveau}-${createHash('sha1').update(`${niveau}|${cle}`).digest('hex').slice(0, 10)}`
const nombre = (n: number) => String(Number(n.toPrecision(6)))
const nombreFr = (n: number) => nombre(n).replace('.', ',')

/** Unité de base par dimension : la clé compare « 1 g » et « 1000 mg ». */
const BASE_UCUM: Record<string, [string, number]> = {
  mg: ['mg', 1], g: ['mg', 1000], ug: ['mg', 0.001], ng: ['mg', 1e-6], kg: ['mg', 1e6],
  mL: ['mL', 1], L: ['mL', 1000], cL: ['mL', 10], uL: ['mL', 0.001],
  '[iU]': ['[iU]', 1], 'M[iU]': ['[iU]', 1e6], 'k[iU]': ['[iU]', 1000],
}
const baseUcum = (ucum: string, v: number): [number, string] => {
  const b = BASE_UCUM[ucum]
  return b ? [v * b[1], b[0]] : [v, ucum]
}

/** Symbole affiché d'une unité de base. */
const SYMBOLE: Record<string, string> = { mg: 'mg', mL: 'ml', '[iU]': 'UI' }
/** Écriture lisible d'une quantité en unité de base : 1000 mg → « 1 g », 0,05 mg → « 50 µg », 1e6 UI → « 1 M UI ». */
function lisible(v: number, u: string): string {
  if (u === 'mg' && v >= 1000) return `${nombreFr(v / 1000)} g`
  if (u === 'mg' && v <= 0.1) return `${nombreFr(v * 1000)} µg`
  if (u === '[iU]' && v >= 1e6) return `${nombreFr(v / 1e6)} M UI`
  return `${nombreFr(v)} ${SYMBOLE[u] ?? u}`
}

/** « 250 mg/5 mL » → 50 mg/ml ; « 1 g » et « 1000 mg » → 1000mg (clé) et « 1 g » (libellé). */
export function cleForce(f: Force): { cle: string; label: string } {
  let [v, u] = baseUcum(f.ucum ?? f.unite, f.valeur)
  if (!f.denom) return { cle: `${nombre(v)}${u}`, label: lisible(v, u) }
  const [dv, du] = baseUcum(f.denom.ucum ?? f.denom.unite, f.denom.valeur)
  v = v / dv
  // dénominateur sans UCUM (flacon, dose…) : on garde son écriture
  return { cle: `${nombre(v)}${u}/${du}`, label: `${lisible(v, u)}/${SYMBOLE[du] ?? f.denom.unite}` }
}

// ─── Construction ───────────────────────────────────────────────────────────

export type LigneOntologie = LigneNomenclature & { n_enreg?: string | null }
export type Ontologie = ReturnType<typeof construire>

export function construire(lignes: LigneOntologie[]) {
  const noeuds = new Map<string, Noeud>()
  const obtenir = (niveau: Noeud['niveau'], cle: string, init: () => Omit<Noeud, 'id' | 'niveau' | 'cle' | 'parents' | 'specialites'>) => {
    const id = empreinte(niveau, cle)
    let n = noeuds.get(id)
    if (!n) noeuds.set(id, (n = { id, niveau, cle, parents: new Set(), specialites: [], ...init() }))
    return n
  }
  const stats = { lignes: 0, ignorees: 0, dosageNonReconnu: 0, formeNonReconnue: 0, dosageIncoherent: 0 }

  for (const l of lignes) {
    if (!l.nom_marque?.trim() || !l.dci?.trim()) { stats.ignorees++; continue }
    stats.lignes++
    const dci = normaliserDci(l.dci)
    const subs = dci.substances.map(fold)
    const subsTriees = [...subs].sort()
    const dos = normaliserDosage(l.dosage, Math.max(1, subs.length))
    const forme = normaliserForme(l.forme)

    // C : « contient X », un par substance
    const cs = subsTriees.map(s => obtenir('C', s, () => ({ label: `Médicament contenant ${s}`, substances: [s], aRelire: false })))

    // N1 : exactement ces substances
    const cleN1 = subsTriees.join(' + ')
    const labelN1 = subs.join(' + ')   // ordre d'écriture usuel (AMOXICILLINE + ACIDE CLAVULANIQUE)
    const n1 = obtenir('N1', cleN1, () => ({ label: labelN1, substances: subsTriees, aRelire: false }))
    cs.forEach(c => n1.parents.add(c.id))

    // N2 : substances + force de chacune
    let forces: Force[] | undefined
    let cleN2: string
    let labelN2: string
    const dosageOk = dos.reconnu && dos.quantites.length === subs.length && dos.quantites.length > 0
    if (dosageOk) {
      // quantités dans l'ordre d'écriture de la DCI, puis rangées par substance
      forces = subs.map((s, i) => ({ substance: s, ...dos.quantites[i], denom: dos.denominateur })).sort((a, b) => a.substance.localeCompare(b.substance))
      const ks = forces.map(f => ({ s: f.substance, ...cleForce(f) }))
      cleN2 = `${cleN1}|${ks.map(k => `${k.s} ${k.cle}`).join(' + ')}`
      labelN2 = subs.map(s => ks.find(k => k.s === s)!).map(k => `${k.s} ${k.label}`).join(' + ')
    } else {
      if (!dos.reconnu) stats.dosageNonReconnu++
      else stats.dosageIncoherent++
      cleN2 = `${cleN1}|?${fold(l.dosage ?? '')}`
      labelN2 = `${labelN1} ${l.dosage ?? '(dosage non précisé)'}`
    }
    const n2 = obtenir('N2', cleN2, () => ({ label: labelN2, substances: subsTriees, forces, aRelire: !dosageOk }))
    n2.parents.add(n1.id)

    // N3 : substances + forme
    if (!forme.reconnu) stats.formeNonReconnue++
    const f = { id: forme.id, fr: forme.fr, edqm: forme.edqm?.code ?? null, edqmRelation: forme.edqm?.relation ?? null, reconnu: forme.reconnu }
    const cleForme = f.edqm && f.edqmRelation === 'exact' ? `edqm:${f.edqm}` : `dz:${f.id}`
    const n3 = obtenir('N3', `${cleN1}|${cleForme}`, () => ({ label: `${labelN1}, ${f.fr.toLowerCase()}`, substances: subsTriees, forme: f, aRelire: !f.reconnu }))
    n3.parents.add(n1.id)

    // N4 : substances + force + forme
    const n4 = obtenir('N4', `${cleN2}|${cleForme}`, () => ({
      label: `${labelN2}, ${f.fr.toLowerCase()}`, substances: subsTriees, forces, forme: f, aRelire: !dosageOk || !f.reconnu,
    }))
    n4.parents.add(n2.id)
    n4.parents.add(n3.id)
    n4.specialites.push({
      id: l.id, n_enreg: l.n_enreg ?? null, nom: l.nom_marque.trim(), labo: l.labo ?? null, pays: l.pays ?? null,
      dosageBrut: l.dosage ?? null, formeBrute: l.forme ?? null, statut: l.statut ?? null,
    })
  }
  const parNiveau = Object.fromEntries((['C', 'N1', 'N2', 'N3', 'N4'] as const).map(n => [n, [...noeuds.values()].filter(x => x.niveau === n).length]))
  return { noeuds, stats: { ...stats, noeuds: parNiveau } }
}

// ─── Turtle (OWL) ───────────────────────────────────────────────────────────

const lit = (s: string, lang?: string) => `"${s.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\n/g, ' ')}"${lang ? `@${lang}` : ''}`
const slug = (s: string) => fold(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'x'

export function versTurtle(noeuds: Map<string, Noeud>, version: string): string {
  const o: string[] = []
  o.push(`@prefix dwo:  <${BASE}> .
@prefix sub:  <${BASE}substance/> .
@prefix prd:  <${BASE}produit/> .
@prefix spe:  <${BASE}specialite/> .
@prefix edqm: <https://standardterms.edqm.eu/#> .   # espace de noms local : l'EDQM ne publie pas d'IRI par concept
@prefix owl:  <http://www.w3.org/2002/07/owl#> .
@prefix rdfs: <http://www.w3.org/2000/01/rdf-schema#> .
@prefix skos: <http://www.w3.org/2004/02/skos/core#> .
@prefix xsd:  <http://www.w3.org/2001/XMLSchema#> .
@prefix dct:  <http://purl.org/dc/terms/> .

<${BASE}> a owl:Ontology ;
    rdfs:label ${lit('Ontologie produit de la nomenclature algérienne (prototype DwaDZ, inspiré d\'IDMP)', 'fr')} ;
    dct:source ${lit(version)} ;
    owl:versionInfo "0.1-exploratoire" .

# ── Schéma ──
dwo:Medicament a owl:Class ; rdfs:label "Médicament"@fr .
dwo:Substance a owl:Class ; rdfs:label "Substance"@fr .
dwo:Force a owl:Class ; rdfs:label "Force (quantité d'une substance)"@fr .
dwo:NiveauC  a owl:Class ; rdfs:subClassOf dwo:Medicament ; rdfs:label "Médicament contenant une substance"@fr .
dwo:NiveauN1 a owl:Class ; rdfs:subClassOf dwo:Medicament ; rdfs:label "Substance(s) — PhPID L1"@fr .
dwo:NiveauN2 a owl:Class ; rdfs:subClassOf dwo:Medicament ; rdfs:label "Substance(s) + dosage — PhPID L2"@fr .
dwo:NiveauN3 a owl:Class ; rdfs:subClassOf dwo:Medicament ; rdfs:label "Substance(s) + forme — PhPID L3"@fr .
dwo:NiveauN4 a owl:Class ; rdfs:subClassOf dwo:Medicament ; rdfs:label "Substance(s) + dosage + forme — PhPID L4"@fr .
dwo:Specialite a owl:Class ; rdfs:label "Spécialité enregistrée (MPID)"@fr .
dwo:aPourSubstance a owl:ObjectProperty ; rdfs:range dwo:Substance .
dwo:aPourForce a owl:ObjectProperty ; rdfs:range dwo:Force .
dwo:formeEDQM a owl:ObjectProperty .
dwo:forme a owl:AnnotationProperty .
dwo:niveau a owl:AnnotationProperty .
dwo:cleCanonique a owl:AnnotationProperty .
dwo:aRelire a owl:AnnotationProperty .
dwo:valeur a owl:DatatypeProperty . dwo:uniteUCUM a owl:DatatypeProperty .
dwo:denominateurValeur a owl:DatatypeProperty . dwo:denominateurUCUM a owl:DatatypeProperty .
dwo:numeroEnregistrement a owl:DatatypeProperty . dwo:laboratoire a owl:DatatypeProperty . dwo:pays a owl:DatatypeProperty .
`)
  const subs = new Set<string>()
  for (const n of noeuds.values()) n.substances.forEach(s => subs.add(s))
  o.push('# ── Substances ──')
  for (const s of [...subs].sort()) o.push(`sub:${slug(s)} a dwo:Substance ; rdfs:label ${lit(s)} .`)

  o.push('\n# ── Concepts produit ──')
  let iForce = 0
  for (const n of [...noeuds.values()].sort((a, b) => a.niveau.localeCompare(b.niveau) || a.label.localeCompare(b.label))) {
    const t = [`prd:${n.id} a owl:Class`, `rdfs:label ${lit(n.label, 'fr')}`, `dwo:niveau ${lit(n.niveau)}`, `dwo:cleCanonique ${lit(n.cle)}`]
    const parents = n.niveau === 'C' ? ['dwo:NiveauC'] : [`dwo:Niveau${n.niveau}`, ...[...n.parents].map(p => `prd:${p}`)]
    t.push(`rdfs:subClassOf ${parents.join(', ')}`)
    t.push(`dwo:aPourSubstance ${n.substances.map(s => `sub:${slug(s)}`).join(', ')}`)
    if (n.forme) {
      t.push(`dwo:forme ${lit(n.forme.fr, 'fr')}`)
      if (n.forme.edqm) t.push(`dwo:formeEDQM edqm:${n.forme.edqm}`)
    }
    if (n.aRelire) t.push('dwo:aRelire true')
    const blocs: string[] = []
    if (n.forces && (n.niveau === 'N2' || n.niveau === 'N4')) {
      const ids = n.forces.map(f => {
        const id = `_:f${iForce++}`
        const fb = [`${id} a dwo:Force`, `dwo:aPourSubstance sub:${slug(f.substance)}`, `dwo:valeur "${f.valeur}"^^xsd:decimal`, `dwo:uniteUCUM ${lit(f.ucum ?? f.unite)}`]
        if (f.denom) fb.push(`dwo:denominateurValeur "${f.denom.valeur}"^^xsd:decimal`, `dwo:denominateurUCUM ${lit(f.denom.ucum ?? f.denom.unite)}`)
        blocs.push(fb.join(' ; ') + ' .')
        return id
      })
      t.push(`dwo:aPourForce ${ids.join(', ')}`)
    }
    o.push(t.join(' ;\n    ') + ' .')
    o.push(...blocs)
    for (const s of n.specialites) {
      const st = [`spe:${s.id} a dwo:Specialite, prd:${n.id}`, `rdfs:label ${lit(s.nom)}`]
      if (s.n_enreg) st.push(`dwo:numeroEnregistrement ${lit(s.n_enreg)}`)
      if (s.labo) st.push(`dwo:laboratoire ${lit(s.labo)}`)
      if (s.pays) st.push(`dwo:pays ${lit(s.pays)}`)
      o.push(st.join(' ; ') + ' .')
    }
  }
  return o.join('\n') + '\n'
}

// ─── Arbre JSON (pour l'explorateur) ────────────────────────────────────────

export function versArbre(noeuds: Map<string, Noeud>) {
  const enfants = new Map<string, string[]>()
  for (const n of noeuds.values()) for (const p of n.parents) {
    if (!enfants.has(p)) enfants.set(p, [])
    enfants.get(p)!.push(n.id)
  }
  const compact = (n: Noeud) => ({
    id: n.id, niveau: n.niveau, label: n.label, cle: n.cle, aRelire: n.aRelire, substances: n.substances, parents: [...n.parents].sort(),
    forces: n.forces?.map(f => ({ substance: f.substance, ...cleForce(f) })),
    forme: n.forme ? { fr: n.forme.fr, edqm: n.forme.edqm, relation: n.forme.edqmRelation } : undefined,
    enfants: (enfants.get(n.id) ?? []).sort(),
    specialites: n.specialites.map(s => ({ id: s.id, nom: s.nom, statut: s.statut, labo: s.labo, pays: s.pays, n_enreg: s.n_enreg, dosage: s.dosageBrut, forme: s.formeBrute })),
  })
  return {
    racines: [...noeuds.values()].filter(n => n.niveau === 'C').sort((a, b) => a.label.localeCompare(b.label)).map(n => n.id),
    noeuds: Object.fromEntries([...noeuds.values()].map(n => [n.id, compact(n)])),
  }
}

// ─── Navigation : index, recherche, détail ─────────────────────────────────

export type Niveau = Noeud['niveau']

/** Ce qu'une liste affiche d'un nœud. */
export type ResumeNoeud = {
  id: string
  niveau: Niveau
  label: string
  nb: number                 // spécialités rangées sous le nœud
  aRelire: boolean
  forme: { fr: string; edqm: string | null; relation: string | null } | null
  forces: { substance: string; cle: string; label: string }[] | null
}

export type DetailNoeud = ResumeNoeud & {
  cle: string
  substances: string[]
  parents: ResumeNoeud[]
  enfants: ResumeNoeud[]
  specialites: Specialite[]
  correspondances: { idmp: string; rxnorm: string; dmd: string; snomed: string }
}

export type IndexOntologie = {
  noeuds: Map<string, Noeud>
  enfants: Map<string, string[]>
  nb: Map<string, number>
  racines: string[]            // nœuds C, du plus fourni au moins fourni
  texte: Map<string, string>   // C → substance et marques pliées, pour la recherche
  stats: Ontologie['stats']
}

export const CORRESPONDANCES: Record<Niveau, DetailNoeud['correspondances']> = {
  C: { idmp: '—', rxnorm: 'IN', dmd: '—', snomed: 'Product containing X' },
  N1: { idmp: 'PhPID_SUB_L1', rxnorm: 'IN / MIN', dmd: 'VTM', snomed: 'Product containing only X' },
  N2: { idmp: 'PhPID_SUB_L2', rxnorm: 'SCDC', dmd: '—', snomed: '—' },
  N3: { idmp: 'PhPID_SUB_L3', rxnorm: 'SCDF', dmd: '—', snomed: 'X-containing product in <forme>' },
  N4: { idmp: 'PhPID_SUB_L4', rxnorm: 'SCD', dmd: 'VMP', snomed: 'Clinical drug' },
}

/** Pour le décompte et l'arbre, chaque niveau descend par un seul chemin : C → N1 → N2 → N4 (N3 → N4 en parallèle). */
const DESCEND: Record<Niveau, Niveau | null> = { C: 'N1', N1: 'N2', N2: 'N4', N3: 'N4', N4: null }

export function indexer(onto: Ontologie): IndexOntologie {
  const { noeuds } = onto
  const enfants = new Map<string, string[]>()
  for (const n of noeuds.values()) for (const p of n.parents) {
    const l = enfants.get(p)
    if (l) l.push(n.id)
    else enfants.set(p, [n.id])
  }
  const nb = new Map<string, number>()
  const compter = (n: Noeud): number => {
    const deja = nb.get(n.id)
    if (deja !== undefined) return deja
    const bas = DESCEND[n.niveau]
    const v = bas === null ? n.specialites.length
      : (enfants.get(n.id) ?? []).map(id => noeuds.get(id)!).filter(x => x.niveau === bas).reduce((a, x) => a + compter(x), 0)
    nb.set(n.id, v)
    return v
  }
  for (const n of noeuds.values()) compter(n)

  // recherche : substance + marques de toutes les spécialités qui la contiennent
  const marques = new Map<string, Set<string>>()
  for (const n of noeuds.values()) {
    if (n.niveau !== 'N4') continue
    for (const s of n.substances) {
      let m = marques.get(s)
      if (!m) marques.set(s, (m = new Set()))
      for (const sp of n.specialites) m.add(fold(sp.nom))
    }
  }
  const texte = new Map<string, string>()
  const racines: string[] = []
  for (const n of noeuds.values()) {
    if (n.niveau !== 'C') continue
    racines.push(n.id)
    texte.set(n.id, [n.substances[0], ...(marques.get(n.substances[0]) ?? [])].join('\n'))
  }
  racines.sort((a, b) => nb.get(b)! - nb.get(a)! || noeuds.get(a)!.label.localeCompare(noeuds.get(b)!.label))
  return { noeuds, enfants, nb, racines, texte, stats: onto.stats }
}

export function resumer(idx: IndexOntologie, n: Noeud): ResumeNoeud {
  return {
    id: n.id, niveau: n.niveau, label: n.label, nb: idx.nb.get(n.id) ?? 0, aRelire: n.aRelire,
    forme: n.forme ? { fr: n.forme.fr, edqm: n.forme.edqm, relation: n.forme.edqmRelation } : null,
    forces: n.forces ? n.forces.map(f => ({ substance: f.substance, ...cleForce(f) })) : null,
  }
}

const ordreNiveau: Record<Niveau, number> = { C: 0, N1: 1, N2: 2, N3: 3, N4: 4 }
/** Clé de tri d'un dosage : [unité, valeur en unité de base] de la première force (« 1000mg » → ['mg', 1000]). */
function triForce(r: ResumeNoeud): [string, number] | null {
  const m = r.forces?.[0]?.cle.match(/^([\d.e+-]+)(.*)$/)
  return m ? [m[2], parseFloat(m[1])] : null
}
/** Par niveau ; puis dosages groupés par unité et croissants (500 mg < 1 g < 25 mg/ml) ; puis libellé. */
const triResume = (a: ResumeNoeud, b: ResumeNoeud) => {
  const n = ordreNiveau[a.niveau] - ordreNiveau[b.niveau]
  if (n) return n
  const [fa, fb] = [triForce(a), triForce(b)]
  if (fa && fb) {
    if (fa[0] !== fb[0]) return fa[0].localeCompare(fb[0])
    if (fa[1] !== fb[1]) return fa[1] - fb[1]
  } else if (fa || fb) return fa ? -1 : 1    // dosage non reconnu : en fin de liste
  return a.label.localeCompare(b.label, 'fr', { numeric: true })
}

export function detailler(idx: IndexOntologie, id: string): DetailNoeud | null {
  const n = idx.noeuds.get(id)
  if (!n) return null
  return {
    ...resumer(idx, n),
    cle: n.cle,
    substances: n.substances,
    parents: [...n.parents].map(p => resumer(idx, idx.noeuds.get(p)!)).sort(triResume),
    enfants: (idx.enfants.get(id) ?? []).map(e => resumer(idx, idx.noeuds.get(e)!)).sort(triResume),
    specialites: [...n.specialites].sort((a, b) => a.nom.localeCompare(b.nom) || a.id - b.id),
    correspondances: CORRESPONDANCES[n.niveau],
  }
}

export type ResultatRecherche = ResumeNoeud & { marques: string[] }

/**
 * Substances (nœuds C) dont le nom ou une marque contient la saisie. Ordre : nom qui commence par la saisie,
 * nom qui la contient, puis marque ; à rang égal, la substance la plus fournie d'abord.
 */
export function chercher(idx: IndexOntologie, q: string, limite = 30): ResultatRecherche[] {
  const f = fold(q)
  if (!f) return idx.racines.slice(0, limite).map(id => ({ ...resumer(idx, idx.noeuds.get(id)!), marques: [] }))
  const res: { r: number; id: string; marques: string[] }[] = []
  for (const id of idx.racines) {
    const [nom, ...marques] = idx.texte.get(id)!.split('\n')
    const r = nom.startsWith(f) ? 0 : nom.includes(f) ? 1 : -1
    const m = marques.filter(x => x.includes(f))
    if (r >= 0) res.push({ r, id, marques: [] })
    else if (m.length) res.push({ r: 2, id, marques: m.sort().slice(0, 5) })
  }
  return res
    .sort((a, b) => a.r - b.r || idx.nb.get(b.id)! - idx.nb.get(a.id)!)
    .slice(0, limite)
    .map(x => ({ ...resumer(idx, idx.noeuds.get(x.id)!), marques: x.marques }))
}

/** Nœuds marqués à relire (dosage ou forme non reconnus), aux niveaux où le problème apparaît (N2, N3). */
export function aRelire(idx: IndexOntologie, limite = 200): ResumeNoeud[] {
  return [...idx.noeuds.values()]
    .filter(n => n.aRelire && (n.niveau === 'N2' || n.niveau === 'N3'))
    .map(n => resumer(idx, n))
    .sort((a, b) => b.nb - a.nb || a.label.localeCompare(b.label))
    .slice(0, limite)
}
