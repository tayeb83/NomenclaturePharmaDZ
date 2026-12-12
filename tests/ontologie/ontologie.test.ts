/**
 * Ontologie produit (lib/ontologie-core.ts) : regroupements, hiérarchie, navigation. Sans base de données.
 *   node --test tests/ontologie/
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { aRelire, chercher, construire, detailler, indexer, versTurtle, type LigneOntologie } from '../../lib/ontologie-core.ts'

let n = 0
const l = (dci: string, nom: string, forme: string, dosage: string, extra: Partial<LigneOntologie> = {}): LigneOntologie =>
  ({ id: ++n, dci, nom_marque: nom, forme, dosage, labo: 'LABO', pays: 'ALGERIE', statut: 'F', n_enreg: `${n}/X`, ...extra })

const LIGNES: LigneOntologie[] = [
  l('AMOXICILLINE', 'A1', 'GELULE', '500 MG'),
  l('AMOXICILLINE', 'A2', 'GELULE', '500MG'),
  l('AMOXICILLINE', 'A3', 'COMPRIME DISPERSIBLE', '1 G'),
  l('AMOXICILLINE', 'A4', 'COMP. DISPERSIBLE', '1000 MG'),
  l('AMOXICILLINE', 'A5', 'POUDRE POUR SUSPENSION BUVABLE', '250 MG/5 ML'),
  l('AMOXICILLINE', 'A6', 'PDRE POUR SUSP. BUVABLE', '50MG/ML'),
  l('AMOXICILLINE + ACIDE CLAVULANIQUE', 'AC1', 'COMPRIME PELLICULE', '1 G/125 MG'),
  l('AMOXICILLINE/ACIDE CLAVULANIQUE', 'AC2', 'COMP. PELLICULE', '1000MG/125MG'),
  l('PARACETAMOL', 'P1', 'COMPRIME', 'DOSAGE ILLISIBLE'),
]
const onto = construire(LIGNES)
const idx = indexer(onto)
const tous = [...onto.noeuds.values()]
const n4De = (nom: string) => tous.find(x => x.niveau === 'N4' && x.specialites.some(s => s.nom === nom))!

test('mêmes substance, dosage et forme : un seul N4, quelle que soit l’écriture', () => {
  assert.equal(n4De('A1'), n4De('A2'))
  assert.equal(n4De('A3'), n4De('A4'), '1 G = 1000 MG')
  assert.equal(n4De('A5'), n4De('A6'), '250 MG/5 ML = 50 MG/ML')
  assert.equal(n4De('AC1'), n4De('AC2'), '« A/B » = « A + B »')
  assert.equal(n4De('A3').label, 'AMOXICILLINE 1 g, comprimé dispersible')
  assert.equal(n4De('A5').label, 'AMOXICILLINE 50 mg/ml, poudre pour suspension buvable')
})

test('association : un N1 « A + B » rangé sous « contient A » et « contient B », libellé dans l’ordre d’écriture', () => {
  const n1 = tous.find(x => x.niveau === 'N1' && x.substances.length === 2)!
  assert.equal(n1.label, 'AMOXICILLINE + ACIDE CLAVULANIQUE')
  const parents = [...n1.parents].map(p => onto.noeuds.get(p)!.label).sort()
  assert.deepEqual(parents, ['Médicament contenant ACIDE CLAVULANIQUE', 'Médicament contenant AMOXICILLINE'])
  assert.equal(n4De('AC1').label, 'AMOXICILLINE 1 g + ACIDE CLAVULANIQUE 125 mg, comprimé pelliculé')
})

test('un N4 a deux parents : son N2 (dosage) et son N3 (forme)', () => {
  const niveaux = [...n4De('A1').parents].map(p => onto.noeuds.get(p)!.niveau).sort()
  assert.deepEqual(niveaux, ['N2', 'N3'])
})

test('identifiants stables : même clé, même identifiant, quel que soit l’ordre des lignes', () => {
  const autre = construire([...LIGNES].reverse())
  assert.deepEqual([...autre.noeuds.keys()].sort(), [...onto.noeuds.keys()].sort())
  for (const x of tous) assert.match(x.id, /^(C|N[1-4])-[0-9a-f]{10}$/)
})

test('décomptes : chaque spécialité comptée une fois par chemin C → N1 → N2 → N4', () => {
  const amox = chercher(idx, 'amoxicilline')[0]
  assert.equal(amox.nb, 8)                 // 6 mono + 2 associations
  const d = detailler(idx, amox.id)!
  assert.deepEqual(d.enfants.map(e => [e.label, e.nb]), [['AMOXICILLINE', 6], ['AMOXICILLINE + ACIDE CLAVULANIQUE', 2]])
  assert.equal(d.correspondances.rxnorm, 'IN')
})

test('recherche : par nom de substance d’abord, puis par marque', () => {
  assert.deepEqual(chercher(idx, 'clav').map(r => r.label), ['Médicament contenant ACIDE CLAVULANIQUE'])
  const parMarque = chercher(idx, 'ac2')
  assert.ok(parMarque.some(r => r.marques.includes('AC2')))
  assert.equal(chercher(idx, '').length, 3)
})

test('dosage non reconnu : nœud gardé et signalé à relire', () => {
  assert.equal(onto.stats.dosageNonReconnu, 1)
  const r = aRelire(idx)
  assert.equal(r.length, 1)
  assert.equal(r[0].niveau, 'N2')
  assert.ok(n4De('P1').aRelire)
})

test('Turtle : chaque spécialité est une instance de son N4', () => {
  const ttl = versTurtle(onto.noeuds, 'TEST')
  assert.match(ttl, /a owl:Ontology/)
  assert.ok(ttl.includes(`spe:1 a dwo:Specialite, prd:${n4De('A1').id}`))
})

test('enfants triés par dosage croissant, pas par ordre alphabétique', () => {
  const lignes = [l('METFORMINE', 'M1', 'COMPRIME', '1 G'), l('METFORMINE', 'M2', 'COMPRIME', '500 MG'), l('METFORMINE', 'M3', 'COMPRIME', '850 MG')]
  const i = indexer(construire(lignes))
  const n1 = detailler(i, chercher(i, 'metformine')[0].id)!.enfants[0]
  assert.deepEqual(detailler(i, n1.id)!.enfants.filter(e => e.niveau === 'N2').map(e => e.forces![0].label), ['500 mg', '850 mg', '1 g'])
})
