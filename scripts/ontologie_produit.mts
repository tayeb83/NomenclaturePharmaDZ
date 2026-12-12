#!/usr/bin/env node
/**
 * DwaDZ — Ontologie « produit » de la nomenclature (prototype exploratoire)
 * =========================================================================
 *
 * Range chaque spécialité de la nomenclature dans une hiérarchie de concepts de médicament
 * « virtuels », sur le modèle des PhPID d'ISO IDMP (ISO 11616) et des niveaux équivalents de
 * dm+d, RxNorm et du modèle médicament de SNOMED CT :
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
 * Normalisation : celle du site (lib/guide-core.ts) — DCI, dosage en UCUM, forme EDQM.
 * Choix propres à ce prototype :
 *   - le dosage d'une concentration est ramené à 1 unité de dénominateur (« 250 mg/5 ml » = « 50 mg/ml »),
 *     comme la force « concentration » d'IDMP ; l'écriture d'origine reste en libellé ;
 *   - la forme est la forme normalisée du site (son code EDQM quand il existe), et non la forme
 *     administrable : IDMP distingue les deux, la nomenclature non ;
 *   - un dosage ou une forme non reconnus forment quand même un nœud, marqué `dwo:aRelire true`.
 *   - les identifiants sont des empreintes SHA-1 courtes de la clé canonique : PROVISOIRES, ce ne sont
 *     pas des PhPID officiels (l'algorithme et les dictionnaires de référence ne sont pas ceux d'IDMP).
 *
 * Sorties (dans --out) : ontologie_produit.ttl (OWL/Turtle), arbre_produit.json, arbre_produit.html, stats.json
 *
 * Usage :
 *   node scripts/ontologie_produit.mts --json scripts/fixtures/nomenclature_synthetique.json --out /tmp/onto
 *   DATABASE_URL=... node scripts/ontologie_produit.mts --db --out data/ontologie
 *
 * ⚠️  Avec la fixture synthétique, marques et laboratoires sont FICTIFS.
 */

import { createHash } from 'node:crypto'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { normaliserDci, normaliserDosage, normaliserForme, type LigneNomenclature } from '../lib/guide-core.ts'

const BASE = 'https://www.dzair-pharma.net/onto/'

// ─── Types ──────────────────────────────────────────────────────────────────

type Force = { substance: string; valeur: number; unite: string; ucum: string | null; denom: { valeur: number; unite: string; ucum: string | null } | null }

type Noeud = {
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

type Specialite = {
  id: number; n_enreg: string | null; nom: string; labo: string | null; pays: string | null
  dosageBrut: string | null; formeBrute: string | null; statut: string | null
}

// ─── Utilitaires ────────────────────────────────────────────────────────────

const fold = (s: string) => s.normalize('NFD').replace(/\p{Mn}/gu, '').replace(/\s+/g, ' ').trim().toUpperCase()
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

/** « 250 mg/5 mL » → 50 mg/mL ; « 1 g » → 1000 mg. Renvoie la clé et le libellé normalisés d'une force. */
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
function cleForce(f: Force): { cle: string; label: string } {
  let [v, u] = baseUcum(f.ucum ?? f.unite, f.valeur)
  if (!f.denom) return { cle: `${nombre(v)}${u}`, label: lisible(v, u) }
  const [dv, du] = baseUcum(f.denom.ucum ?? f.denom.unite, f.denom.valeur)
  v = v / dv
  // dénominateur sans UCUM (flacon, dose…) : on garde son écriture
  return { cle: `${nombre(v)}${u}/${du}`, label: `${lisible(v, u)}/${SYMBOLE[du] ?? f.denom.unite}` }
}

// ─── Construction ───────────────────────────────────────────────────────────

export function construire(lignes: (LigneNomenclature & { n_enreg?: string | null })[]) {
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

// ─── Explorateur HTML autonome ──────────────────────────────────────────────

export function versHtml(arbre: ReturnType<typeof versArbre>, stats: unknown, version: string): string {
  const data = JSON.stringify(arbre).replace(/</g, '\\u003c')
  return `<!DOCTYPE html>
<html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Ontologie produit — explorateur</title>
<style>
:root{--fg:#1d2330;--mut:#667085;--bd:#e4e7ec;--bg:#fff;--acc:#0b6e4f;--warn:#b54708}
@media (prefers-color-scheme:dark){:root{--fg:#e6e8ec;--mut:#98a2b3;--bd:#344054;--bg:#101418;--acc:#4fd1a5;--warn:#f79009}}
body{font:14px/1.45 system-ui,sans-serif;color:var(--fg);background:var(--bg);margin:0;padding:20px;max-width:1100px}
h1{font-size:20px;margin:0 0 4px} .mut{color:var(--mut)} .bar{display:flex;gap:12px;flex-wrap:wrap;align-items:center;margin:14px 0}
#q{padding:7px 10px;border:1px solid var(--bd);border-radius:6px;background:var(--bg);color:var(--fg);min-width:260px}
label{cursor:pointer} ul{list-style:none;margin:0;padding-left:18px} #arbre>ul{padding-left:0}
li{margin:2px 0} .n{cursor:pointer;user-select:none} .n:hover .lb{text-decoration:underline}
.tag{display:inline-block;font:600 10px/1 ui-monospace,monospace;padding:3px 5px;border-radius:4px;margin-right:6px;border:1px solid var(--bd);color:var(--mut);min-width:20px;text-align:center}
.C .tag{color:var(--acc);border-color:var(--acc)} .rel{color:var(--warn);font-size:12px;margin-left:6px}
.cnt{color:var(--mut);font-size:12px;margin-left:6px} .spe{color:var(--mut);font-size:13px} .spe b{color:var(--fg);font-weight:600}
.edqm{font:11px ui-monospace,monospace;color:var(--mut);margin-left:6px} .car{display:inline-block;width:12px;color:var(--mut)}
table{border-collapse:collapse;font-size:12px;margin-top:6px} td,th{border:1px solid var(--bd);padding:3px 8px;text-align:left}
</style></head><body>
<h1>Ontologie produit de la nomenclature — prototype</h1>
<div class="mut">Hiérarchie inspirée des PhPID d'ISO IDMP. Source : ${version.replace(/</g, '')}. Identifiants provisoires (empreintes), non officiels.</div>
<table><tr><th>C</th><td>contient la substance</td><th>N1</th><td>substance(s)</td><th>N2</th><td>+ dosage</td><th>N3</th><td>+ forme</td><th>N4</th><td>+ dosage + forme</td><th>●</th><td>spécialité</td></tr></table>
<div class="bar">
 <input id="q" placeholder="Filtrer : substance, marque, dosage…" autofocus>
 <label><input type="radio" name="v" value="dosage" checked> Substance → dosage → forme</label>
 <label><input type="radio" name="v" value="forme"> Substance → forme → dosage</label>
</div>
<div id="stats" class="mut"></div>
<div id="arbre"></div>
<script>
const A = ${data};
const S = ${JSON.stringify(stats)};
const N = A.noeuds;
document.getElementById('stats').textContent =
  'Nœuds : ' + Object.entries(S.noeuds).map(([k, v]) => k + ' ' + v).join(' · ') + ' — spécialités : ' + S.lignes +
  ' — dosages à relire : ' + (S.dosageNonReconnu + S.dosageIncoherent) + ' — formes non reconnues : ' + S.formeNonReconnue;
const fold = s => (s || '').normalize('NFD').replace(/[\\u0300-\\u036f]/g, '').toUpperCase();
// vue : C → N1 → (N2 → N4) ou (N3 → N4)
function enfantsVue(n, vue) {
  const e = n.enfants.map(id => N[id]);
  if (n.niveau === 'C') return e.filter(x => x.niveau === 'N1');
  if (n.niveau === 'N1') return e.filter(x => x.niveau === (vue === 'dosage' ? 'N2' : 'N3'));
  return e.filter(x => x.niveau === 'N4');
}
function nbSpe(n, vue) { return n.niveau === 'N4' ? n.specialites.length : enfantsVue(n, vue).reduce((a, x) => a + nbSpe(x, vue), 0); }
function texte(n, vue) {
  if (n._t && n._t[vue]) return n._t[vue];
  const t = fold(n.label) + ' ' + n.specialites.map(s => fold(s.nom + ' ' + s.labo + ' ' + s.dosage)).join(' ') + ' ' + enfantsVue(n, vue).map(x => texte(x, vue)).join(' ');
  (n._t = n._t || {})[vue] = t; return t;
}
function libelleN4(n, vue) {
  // sous N2 on montre la forme, sous N3 le dosage
  if (vue === 'dosage') return n.forme ? n.forme.fr : n.label;
  return n.label.split(', ').slice(0, -1).join(', ') || n.label;
}
function rendre(n, vue, q, ouvert) {
  const li = document.createElement('li'); li.className = n.niveau;
  const enf = enfantsVue(n, vue).filter(x => !q || texte(x, vue).includes(q)).sort((a, b) => a.label.localeCompare(b.label, 'fr', { numeric: true }));
  const head = document.createElement('div'); head.className = 'n';
  const lb = n.niveau === 'N4' ? libelleN4(n, vue) : n.label;
  head.innerHTML = '<span class="car"></span><span class="tag"></span><span class="lb"></span><span class="cnt"></span>';
  head.querySelector('.tag').textContent = n.niveau;
  head.querySelector('.lb').textContent = n.niveau === 'C' ? n.label.replace(/^Médicament contenant /, '') : lb;
  head.querySelector('.cnt').textContent = nbSpe(n, vue) + ' spéc.';
  if (n.forme && n.forme.edqm && n.niveau !== 'N2') { const e = document.createElement('span'); e.className = 'edqm'; e.textContent = 'EDQM ' + n.forme.edqm; head.appendChild(e); }
  if (n.aRelire) { const r = document.createElement('span'); r.className = 'rel'; r.textContent = 'à relire'; head.appendChild(r); }
  li.appendChild(head);
  const ul = document.createElement('ul'); li.appendChild(ul);
  const car = head.querySelector('.car');
  let rempli = false;
  const remplir = () => {
    if (rempli) return; rempli = true;
    for (const x of enf) ul.appendChild(rendre(x, vue, q, !!q));
    if (n.niveau === 'N4') for (const s of n.specialites) {
      const l = document.createElement('li'); l.className = 'spe';
      l.innerHTML = '● <b></b> <span></span>';
      l.querySelector('b').textContent = s.nom;
      l.querySelector('span').textContent = '— ' + [s.labo, s.pays, s.n_enreg, '« ' + (s.dosage || '') + ' / ' + (s.forme || '') + ' »'].filter(Boolean).join(' · ');
      ul.appendChild(l);
    }
  };
  const basculer = o => { if (o) remplir(); ul.style.display = o ? '' : 'none'; car.textContent = o ? '▾' : '▸'; };
  head.onclick = () => basculer(ul.style.display === 'none');
  basculer(ouvert);
  return li;
}
function dessiner() {
  const q = fold(document.getElementById('q').value.trim());
  const vue = document.querySelector('input[name=v]:checked').value;
  const racine = document.getElementById('arbre'); racine.innerHTML = '';
  const ul = document.createElement('ul');
  const rs = A.racines.map(id => N[id]).filter(n => !q || texte(n, vue).includes(q));
  for (const n of rs.slice(0, 300)) ul.appendChild(rendre(n, vue, q, q.length > 2 && rs.length < 15));
  racine.appendChild(ul);
}
let t; document.getElementById('q').oninput = () => { clearTimeout(t); t = setTimeout(dessiner, 150); };
document.querySelectorAll('input[name=v]').forEach(r => r.onchange = dessiner);
dessiner();
</script></body></html>
`
}

// ─── Lecture des données et point d'entrée ─────────────────────────────────

async function lire(args: string[]): Promise<{ lignes: (LigneNomenclature & { n_enreg?: string | null })[]; version: string }> {
  const i = args.indexOf('--json')
  if (i >= 0) {
    const d = JSON.parse(readFileSync(args[i + 1], 'utf-8'))
    return { lignes: d.enregistrements ?? d, version: d.version ?? args[i + 1] }
  }
  if (args.includes('--db')) {
    const { getPool } = await import('../lib/db.ts')
    const pool = getPool()
    const { rows } = await pool.query('SELECT id, n_enreg, dci, nom_marque, forme, dosage, labo, pays, statut FROM enregistrements')
    const v = await pool.query('SELECT version_label FROM nomenclature_versions ORDER BY id DESC LIMIT 1')
    await pool.end?.()
    return { lignes: rows, version: v.rows[0]?.version_label ?? 'inconnue' }
  }
  throw new Error('Préciser --json <fichier> ou --db')
}

async function main() {
  const args = process.argv.slice(2)
  const iOut = args.indexOf('--out')
  const out = iOut >= 0 ? args[iOut + 1] : 'data/ontologie'
  const { lignes, version } = await lire(args)
  const { noeuds, stats } = construire(lignes)
  const arbre = versArbre(noeuds)
  mkdirSync(out, { recursive: true })
  writeFileSync(join(out, 'ontologie_produit.ttl'), versTurtle(noeuds, version))
  writeFileSync(join(out, 'arbre_produit.json'), JSON.stringify(arbre))
  writeFileSync(join(out, 'arbre_produit.html'), versHtml(arbre, stats, version))
  writeFileSync(join(out, 'stats.json'), JSON.stringify(stats, null, 2))
  console.log(JSON.stringify(stats, null, 2))
  console.log(`→ ${out}/ontologie_produit.ttl, arbre_produit.json, arbre_produit.html`)
}

if (import.meta.url === `file://${process.argv[1]}`) main().catch(e => { console.error(e); process.exit(1) })
