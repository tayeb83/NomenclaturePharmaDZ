/**
 * Lecture d'ordonnance : repérage des lignes et classement des candidats.
 *   npm run test:ordonnance
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { classer, correspondanceNom, dosagesNormalises, extraireLignes, texteSansEntete, familleForme, requetePourLigne, type Candidat } from '../../lib/ordonnance-core.ts'

const ORDO = `Dr BENALI Karim
Médecin généraliste — Tél 0555 12 34 56
Alger, le 12/12/2026
Nom : Mme X   Âge : 45 ans

1) DOLIPRANE 1000 mg comprimé
   1 cp 3 fois par jour pendant 5 jours
2) AUGMENTIN 1 g sachet 1 sachet matin et soir
- Omeprazole 20mg gélule
1 gél le matin
AMLOR
5 mg 1 cp le soir
Signature et cachet`

test('extraireLignes : médicaments repérés, en-tête ignoré', () => {
  const l = extraireLignes(ORDO)
  assert.deepEqual(l.map((x) => x.nom), ['DOLIPRANE', 'AUGMENTIN', 'Omeprazole', 'AMLOR'])
  assert.equal(l[0].dosage, '1000 mg')
  assert.equal(l[0].forme, 'comprimé')
  assert.match(l[0].posologie ?? '', /3 fois par jour/)
  assert.equal(l[1].dosage, '1 g')
  assert.match(l[1].posologie ?? '', /matin et soir/)
  assert.equal(l[2].forme, 'gélule')
  assert.match(l[2].posologie ?? '', /matin/)
  assert.equal(l[3].dosage, '5 mg')
  // aucune donnée de l'en-tête ne passe
  assert.ok(!l.some((x) => /BENALI|Mme|Alger/.test(x.texte)))
})

test('extraireLignes : texte vide ou sans médicament', () => {
  assert.deepEqual(extraireLignes(''), [])
  assert.deepEqual(extraireLignes('Dr Untel\nLe 01/01/2026\nSignature'), [])
})

test('dosagesNormalises : unités ramenées en mg', () => {
  assert.deepEqual(dosagesNormalises('1 g'), ['1000mg'])
  assert.deepEqual(dosagesNormalises('0,5g'), ['500mg'])
  assert.deepEqual(dosagesNormalises('1000MG'), ['1000mg'])
  assert.deepEqual(dosagesNormalises('250 mg/5 ml'), ['250mg/5ml'])
})

test('familleForme : abréviations d’ordonnance et libellés de la nomenclature', () => {
  assert.equal(familleForme('cp'), 'comprime')
  assert.equal(familleForme('COMPRIME PELLICULE'), 'comprime')
  assert.equal(familleForme('gélule'), 'gelule')
  assert.equal(familleForme('POUDRE POUR SUSPENSION BUVABLE EN SACHET'), 'suspension')
})

const cand = (o: Partial<Candidat>): Candidat => ({
  source: 'enregistrement', id: 1, nom_marque: 'DOLIPRANE', dci: 'PARACETAMOL', dosage: '1000MG',
  forme: 'COMPRIME', labo: 'SANOFI', pays: 'ALGERIE', statut: 'F', ...o,
})

test('classer : le bon dosage passe devant, verdict « identifié »', () => {
  const [ligne] = extraireLignes('DOLIPRANE 1000 mg comprimé')
  const r = classer(ligne, [
    cand({ id: 2, dosage: '500MG' }),
    cand({ id: 3, dosage: '1000MG' }),
    cand({ id: 4, dosage: '1000MG', source: 'retrait' }),
  ])
  assert.equal(r.verdict, 'identifie')
  assert.equal(r.candidats[0].id, 3)
  assert.equal(r.candidats[0].url, '/medicament/enregistrement/3/doliprane-1000mg-comprime')
  assert.equal(r.candidats.at(-1)?.dosage_ok, false)
})

test('classer : seul un médicament retiré → « proche », pas « identifié »', () => {
  const [ligne] = extraireLignes('DOLIPRANE 1000 mg')
  assert.equal(classer(ligne, [cand({ source: 'retrait' })]).verdict, 'proche')
})

test('classer : aucun candidat → introuvable ; nom différent → à vérifier', () => {
  const [ligne] = extraireLignes('XYZOLINE 10 mg')
  assert.equal(classer(ligne, []).verdict, 'introuvable')
  assert.equal(classer(ligne, [cand({})]).verdict, 'a_verifier')
})

test('requetePourLigne : on cherche le nom sans dosage ni forme', () => {
  assert.equal(requetePourLigne({ nom: 'Doliprane cp', dosage: null, forme: null, posologie: null, texte: '' }), 'Doliprane')
})

test('« 1 cp » dans la posologie n’est pas la forme', () => {
  const [l] = extraireLignes('AMLOR\n5 mg 1 cp le soir')
  assert.equal(l.nom, 'AMLOR')
  assert.equal(l.forme, null)
  assert.match(l.posologie ?? '', /le soir/)
})

test('faute de lecture OCR (« Augmantin ») → proche, avec la bonne forme', () => {
  const [ligne] = extraireLignes('Augmantin 1g sachet')
  const r = classer(ligne, [
    cand({ id: 5, nom_marque: 'AUGMENTIN', dci: 'AMOXICILLINE/ACIDE CLAVULANIQUE', dosage: '1G/125MG', forme: 'COMPRIME PELLICULE' }),
    cand({ id: 4, nom_marque: 'AUGMENTIN', dci: 'AMOXICILLINE/ACIDE CLAVULANIQUE', dosage: '1G/125MG', forme: 'POUDRE POUR SUSPENSION BUVABLE EN SACHET' }),
  ])
  assert.equal(r.verdict, 'proche')
  assert.equal(r.candidats[0].id, 4)
  assert.equal(r.candidats[0].nom_approche, true)
})

test('correspondanceNom : DCI mal orthographiée, nom sans rapport', () => {
  assert.equal(correspondanceNom('omeprazol', { nom_marque: 'MOPRAL', dci: 'OMEPRAZOLE' }), 'exact')
  assert.equal(correspondanceNom('amoxiciline', { nom_marque: 'CLAMOXYL', dci: 'AMOXICILLINE' }), 'approche')
  assert.equal(correspondanceNom('doliprane', { nom_marque: 'AMLOR', dci: 'AMLODIPINE' }), null)
})

test('OCR « 1 g » lu « 19 » : la ligne reste un médicament', () => {
  const l = extraireLignes('DOLIPRANE 1000 mg comprimé\n1 cp 3 fois par jour\nAUGMENTIN 19 sachet\n1 sachet matin et soir')
  assert.deepEqual(l.map((x) => x.nom), ['DOLIPRANE', 'AUGMENTIN'])
  assert.equal(l[1].forme, 'sachet')
  assert.match(l[1].posologie ?? '', /matin et soir/)
})

test('texteSansEntete : médecin, patient et date ne partent pas au serveur', () => {
  const t = texteSansEntete('Dr EXEMPLE\nNom : Patient Test Âge : 40 ans\nAlger, le 15/12/2026\nLe 15/12/2026\n1) DOLIPRANE 1000 mg\nSignature et cachet')
  assert.ok(!/EXEMPLE|Patient|Signature|Le 15/.test(t))
  assert.match(t, /DOLIPRANE/)
})

test('« N° d’ordre » et numéro d’ordonnance ne sont pas des médicaments', () => {
  assert.deepEqual(extraireLignes("N° d'ordre :28/05954 N° 3 M'sila 15 mg\nNo 1001943\nNEUROVIT 200 mg"), [
    { nom: 'NEUROVIT', dosage: '200 mg', forme: null, posologie: null, texte: 'NEUROVIT 200 mg' },
  ])
})
