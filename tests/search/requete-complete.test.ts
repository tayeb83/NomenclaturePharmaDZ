/** Requête complète (nom + dosage + forme) : `npm run test:search`. */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { decouperRequete, preciser } from '../../lib/recherche-mots.ts'

const l = (nom_marque: string, forme: string, dosage: string, dci = 'ATORVASTATINE') => ({ nom_marque, forme, dosage, dci })

test('nom, dosage et forme sont séparés quel que soit l\'ordre', () => {
  const r = decouperRequete('TAHOR 20 mg, comprimé pelliculé')!
  assert.deepEqual(r, { mots: ['TAHOR'], dosage: '20 mg', forme: 'comprimé pelliculé' })
  assert.deepEqual(decouperRequete('comprimé tahor 20mg'), { mots: ['tahor'], dosage: '20mg', forme: 'comprimé' })
  assert.deepEqual(decouperRequete('AUGMENTIN 1 g/125 mg, poudre pour suspension buvable en sachet')!.mots, ['AUGMENTIN'])
  assert.equal(decouperRequete('AUGMENTIN 1 g/125 mg, poudre')!.dosage, '1 g/125 mg')
  assert.equal(decouperRequete('doliprane 1000')!.dosage, '1000')
  assert.deepEqual(decouperRequete('vitamine B12')!.mots, ['vitamine', 'B12'])
})

test('rien à séparer : la recherche habituelle garde la main', () => {
  for (const q of ['tahor', 'comprimé 20 mg', '20 mg', '595/06 M 225/07/25', '']) assert.equal(decouperRequete(q), null, q)
})

test('le dosage et la forme précisent la liste malgré les graphies', () => {
  const lignes = [l('TAHOR', 'COMPRIME PELLICULE', '10MG'), l('TAHOR', 'COMPRIME PELLICULE', '20MG'), l('TAHOR', 'COMP. PELL.', '20 MG'), l('TAHOR', 'GELULE', '20MG')]
  const p = preciser(lignes, decouperRequete('TAHOR 20 mg, comprimé pelliculé')!)
  assert.deepEqual([p.lignes, p.exact], [[lignes[1], lignes[2]], true])
  assert.equal(preciser(lignes, decouperRequete('tahor comprimé')!).lignes.length, 3)
  const g = [l('DOLIPRANE', 'COMPRIME', '1G', 'PARACETAMOL'), l('DOLIPRANE', 'COMPRIME', '500MG', 'PARACETAMOL')]
  assert.deepEqual(preciser(g, decouperRequete('doliprane 1000 mg')!).lignes, [g[0]])
  assert.deepEqual(preciser(g, decouperRequete('doliprane 1000')!).lignes, [g[0]])
  const a = [l('AUGMENTIN', 'PDRE. P. SUSP. BUV.', '1G/125MG', 'AMOXICILLINE/ACIDE CLAVULANIQUE'), l('AUGMENTIN', 'COMP. PELL.', '500MG/62,5MG', 'AMOXICILLINE/ACIDE CLAVULANIQUE')]
  assert.deepEqual(preciser(a, decouperRequete('augmentin 1 g')!).lignes, [a[0]])
  assert.deepEqual(preciser(a, decouperRequete('augmentin 1 g/125 mg')!).lignes, [a[0]])
})

test('un dosage absent n\'efface pas le médicament, mais le résultat n\'est plus exact', () => {
  const lignes = [l('TAHOR', 'COMPRIME PELLICULE', '10MG')]
  assert.deepEqual(preciser(lignes, decouperRequete('TAHOR 30 mg')!), { lignes, exact: false })
})
