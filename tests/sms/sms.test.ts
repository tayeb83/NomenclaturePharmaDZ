/**
 * Substances EMA (SMS) : découpage des DCI (partagé avec scripts/import_sms_substances.py) et mise en forme.
 * Sans base de données.
 *   node --test tests/sms/
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dedoublonner, masseLisible, morceauxFormule, substancesDeDci, urlStructure, type LienSms } from '../../lib/sms-core.ts'

const rendu = (f: string) => morceauxFormule(f).map(m => (m.indice ? `_${m.texte}_` : m.texte)).join('')

test('découpage des DCI : identique au script Python (tests/sms/decoupage.json)', () => {
  const cas = JSON.parse(readFileSync(new URL('./decoupage.json', import.meta.url), 'utf8')) as { dci: string; substances: string[] }[]
  for (const c of cas) assert.deepEqual(substancesDeDci(c.dci), c.substances, c.dci)
})

test('formule : indices après un élément ou une parenthèse, coefficients en ligne', () => {
  assert.equal(rendu('C14H10Cl2NO2.K'), 'C_14_H_10_Cl_2_NO_2_·K')
  assert.equal(rendu('C33H34FN2O5.1/2Ca.3/2H2O'), 'C_33_H_34_FN_2_O_5_·1/2Ca·3/2H_2_O')
  assert.equal(rendu('FeO(OH).H2O'), 'FeO(OH)·H_2_O')
  assert.equal(rendu('(C8H14O2)n'), '(C_8_H_14_O_2_)_n_')
  assert.equal(rendu('2C14H10Cl2NO2.Ca'), '2C_14_H_10_Cl_2_NO_2_·Ca')
  assert.deepEqual(morceauxFormule(''), [])
  assert.deepEqual(morceauxFormule(null), [])
})

test('masse molaire et URL de structure', () => {
  assert.equal(masseLisible(334.2408, 'fr'), '334,24 g/mol')
  assert.equal(masseLisible(null, 'fr'), null)
  assert.equal(
    urlStructure('KXZOIWWTXOCYKR-UHFFFAOYSA-M'),
    'https://pubchem.ncbi.nlm.nih.gov/rest/pug/compound/inchikey/KXZOIWWTXOCYKR-UHFFFAOYSA-M/PNG?image_size=300x300',
  )
  assert.equal(urlStructure('pas-une-cle'), null)
  assert.equal(urlStructure(null), null)
})

test('une même substance SMS citée deux fois n’est affichée qu’une fois', () => {
  const s = { sms_id: '1', nom: 'X', nom_fr: null, formule: null, masse_molaire: null, inchikey: null, ev_code: null, unii: null }
  const l = (substance: string): LienSms => ({ substance, relation: 'exact', sms: s, fraction: null })
  assert.equal(dedoublonner([l('A'), l('B')]).length, 1)
})
