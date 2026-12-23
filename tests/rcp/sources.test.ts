/**
 * Rapprochement nomenclature ↔ RCP de la BDPM et de l'EMA (lib/rcp-sources-core.ts).
 *   node --test tests/rcp/sources.test.ts
 * Lignes recopiées des fichiers officiels (décembre 2026), sans réseau ni base.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { comparerDoses, doseFiche, indexer, lireBdpm, lireDci, lireEma, lireForme, lireSubstance, rapprocher, selsCompatibles, type FicheNom } from '../../lib/rcp-sources-core.ts'
import { pdfPageUrl } from '../../lib/rcp-core.ts'
import { validerLiens } from '../../lib/rcp-reference.ts'

const cis = (id: string, nom: string, forme: string, voie: string, o: { proc?: string; statut?: string; com?: string } = {}) =>
  [id, nom, forme, voie, o.statut ?? 'Autorisation active', o.proc ?? 'Procédure nationale', o.com ?? 'Commercialisée', '01/01/2000', '', '', ' LABO', 'Non'].join('\t')
const compo = (id: string, nom: string, dosage: string, ref: string, nature: string, liaison: string) => [id, 'x', '0', nom, dosage, ref, nature, liaison].join('\t')

const SPECIALITES = [
  cis('10000001', 'GLUCOPHAGE 850 mg, comprimé pelliculé', 'comprimé pelliculé', 'orale'),
  cis('10000002', 'METFORMINE ABC 850 mg, comprimé pelliculé', 'comprimé pelliculé', 'orale'),
  cis('10000003', 'DIPROSONE 0,05 %, crème', 'crème', 'cutanée'),
  cis('10000004', 'PREDNISOLONE ARROW 5 mg, comprimé', 'comprimé', 'orale'),
  cis('10000005', 'VOLTARENE L.P. 75 mg, comprimé enrobé à libération prolongée', 'comprimé enrobé à libération prolongée', 'orale'),
  cis('10000006', 'CHLORURE DE SODIUM X 0,9 %, solution pour perfusion', 'solution pour perfusion', 'intraveineuse'),
  cis('10000007', 'JANUVIA 100 mg, comprimé pelliculé', 'comprimé pelliculé', 'orale', { proc: 'Procédure centralisée' }),
  cis('10000008', 'LOVENOX 2 000 UI (20 mg)/0,2 ml, solution injectable en seringue préremplie', 'solution injectable', 'sous-cutanée'),
  cis('10000009', 'LOVENOX 4 000 UI (40 mg)/0,4 ml, solution injectable en seringue préremplie', 'solution injectable', 'sous-cutanée'),
  cis('10000010', 'ARNICA BOIRON 5 CH, granules', 'granules', 'orale', { proc: 'Enreg homéo (Proc. Nat.)' }),
  cis('10000011', 'IBUPROFENE RETIRE 400 mg, comprimé', 'comprimé', 'orale', { statut: 'Autorisation abrogée' }),
  cis('10000012', 'CALCIDOSE VITAMINE D3 500 mg/400 UI, poudre pour solution buvable en sachet', 'poudre pour solution buvable', 'orale'),
].join('\r\n')
const COMPOSITIONS = [
  ...['10000001', '10000002'].flatMap(id => [compo(id, 'CHLORHYDRATE DE METFORMINE', '850 mg', 'un comprimé', 'SA', '1'), compo(id, 'METFORMINE', '662,90 mg', 'un comprimé', 'FT', '1')]),
  compo('10000003', 'BÉTAMÉTHASONE', '0,05 g', '100 g de crème', 'FT', '1'), compo('10000003', 'DIPROPIONATE DE BÉTAMÉTHASONE', '0,064 g', '100 g de crème', 'SA', '1'),
  compo('10000004', 'PREDNISOLONE', '5 mg', 'un comprimé', 'SA', '1'),
  compo('10000005', 'DICLOFÉNAC SODIQUE', '75 mg', 'un comprimé', 'SA', '1'),
  compo('10000006', 'CHLORURE DE SODIUM', '0,9 g', '100 ml', 'SA', '1'),
  compo('10000007', 'PHOSPHATE DE SITAGLIPTINE MONOHYDRATÉ', '', '', 'SA', '1'), compo('10000007', 'SITAGLIPTINE', '100 mg', 'un comprimé', 'FT', '1'),
  compo('10000008', 'ÉNOXAPARINE SODIQUE', '20 mg', 'une seringue pré-remplie de 0,2 ml', 'SA', '1'),
  compo('10000009', 'ÉNOXAPARINE SODIQUE', '40 mg', 'une seringue pré-remplie de 0,4 ml', 'SA', '1'),
  compo('10000010', 'ARNICA MONTANA', '5 CH', 'un granule', 'SA', '1'),
  compo('10000011', 'IBUPROFÈNE', '400 mg', 'un comprimé', 'SA', '1'),
  compo('10000012', 'CARBONATE DE CALCIUM', '1250 mg', 'un sachet', 'SA', '2'), compo('10000012', 'CALCIUM ÉLÉMENT', '500 mg', 'un sachet', 'FT', '2'),
  compo('10000012', 'CHOLÉCALCIFÉROL', '400 UI', 'un sachet', 'FT', '1'), compo('10000012', 'CONCENTRAT DE CHOLÉCALCIFÉROL, FORME PULVÉRULENTE', '4 mg', 'un sachet', 'SA', '1'),
].join('\r\n')
const pdf = (n: string) => `https://www.ema.europa.eu/fr/documents/product-information/${n}-epar-product-information_fr.pdf`
const medicament = (nom: string, num: string, atc: string, statut = 'Authorised') => ({ category: 'Human', name_of_medicine: nom, ema_product_number: num, medicine_status: statut, atc_code_human: atc })
const ema = lireEma(
  [medicament('Januvia', 'E1', 'A10BH01'), medicament('Tivicay (previously X)', 'E2', 'J05AX12'), medicament('Ancien', 'E3', 'L01AA01', 'Withdrawn'), medicament('SansFrancais', 'E4', 'L01AA02')],
  [{ type: 'product-information', ema_product_number: 'E1', translations: { fr: pdf('januvia') } }, { type: 'product-information', ema_product_number: 'E2', translations: { fr: pdf('tivicay') } },
    { type: 'product-information', ema_product_number: 'E3', translations: { fr: pdf('ancien') } }, { type: 'product-information', ema_product_number: 'E4', translations: {} }, { type: 'overview', ema_product_number: 'E4', translations: { fr: pdf('resume') } }],
)
const { produits } = lireBdpm(SPECIALITES, COMPOSITIONS, '1\tMETFORMINE\t10000001\t0\t1', ema)
const idx = indexer(produits, ema)
const chercher = (dci: string, forme: string, dosage: string, o: Partial<FicheNom> = {}) =>
  rapprocher({ id: '1', n_enreg: '1', code: '', dci, forme, dosage, nom_marque: 'MARQUE', labo: '', code_atc: null, anpp: false, ...o }, idx)

test('substance : sel, ordre des mots, « exprimé en » et « sous forme »', () => {
  const cle = (s: string) => lireSubstance(s)!.cle
  for (const s of ["BÉSILATE D'AMLODIPINE", 'AMLODIPINE BESILATE EXPRIME EN AMLODIPINE', 'AMLODIPINE SOUS FORME BESYLATE', 'AMLODIPINE (BÉSILATE D\')']) assert.equal(cle(s), 'amlodipine', s)
  assert.equal(cle('CLAVULANATE DE POTASSIUM'), cle('ACIDE CLAVULANIQUE'))
  assert.deepEqual([...lireSubstance('AMLODIPINE SOUS FORME BESYLATE')!.sels], ['besilate'])
})

test('substance : les sels minéraux ne se confondent jamais', () => {
  assert.notEqual(lireSubstance('CHLORURE DE SODIUM')!.cle, lireSubstance('CHLORURE DE POTASSIUM')!.cle)
  assert.equal(lireSubstance('CHLORURE DE SODIUM')!.cle, lireSubstance('SODIUM CHLORURE')!.cle)
  assert.equal(chercher('CHLORURE DE POTASSIUM', 'SOL. P. PERF.', '0,9%').produit, null)
  assert.equal(chercher('SODIUM CHLORURE', 'SOL. P. PERF.', '0,9%').statut, 'auto')
})

test('associations : ordre et séparateur indifférents', () => {
  const c = (s: string) => lireDci(s).map(x => x.cle).join('+')
  assert.equal(c('VALSARTAN / AMLODIPINE'), c('AMLODIPINE BESILATE + VALSARTAN'))
  assert.equal(c('CHOLECALCIFEROL (VITAMINE D3)'), 'colecalciferol')
})

test('ester précisé d\'un seul côté : à valider', () => {
  assert.equal(selsCompatibles(new Set(), new Set(['chlorhydrate'])), true)
  assert.equal(selsCompatibles(new Set(), new Set(['dipropionate'])), false)
  assert.equal(chercher('BETAMETHASONE', 'CREME', '0,05%').statut, 'probable')
  assert.equal(chercher('BETAMETHASONE DIPROPIONATE', 'CREME', '0,05%').statut, 'auto')
  assert.equal(chercher('BETAMETHASONE VALERATE', 'CREME', '0,05%').statut, 'probable')
})

test('dosages : pourcentage, concentration, unités', () => {
  const egal = (a: string, b: string) => comparerDoses(doseFiche(a, 1), [doseFiche(b, 1)!])
  assert.equal(egal('1G', '1000 MG'), 'egal')
  assert.equal(egal('0,9%', '9 MG/ML'), 'egal')
  assert.equal(egal('250MG/5ML', '50 MG/ML'), 'egal')
  assert.equal(egal('500MG', '250MG'), 'different')
  assert.equal(egal('500MG', '100 MG/ML'), 'inconnu')
})

test('dosage exprimé en sel ou en base, et marque préférée au générique', () => {
  const r = chercher('METFORMINE CHLORHYDRATE', 'COMP. PELL.', '850MG', { nom_marque: 'GLUCOPHAGE' })
  assert.equal(r.statut, 'auto')
  assert.equal(r.produit!.id, '10000001')
  assert.equal(r.produit!.url, 'https://base-donnees-publique.medicaments.gouv.fr/medicament/10000001/extrait#tab-rcp')
  assert.equal(chercher('METFORMINE', 'COMP. PELL.', '1000MG').statut, 'probable')
})

test('voie ou libération différente : aucun lien', () => {
  assert.equal(chercher('DICLOFENAC SODIQUE', 'COMP. LP', '75MG').statut, 'auto')
  assert.equal(chercher('DICLOFENAC SODIQUE', 'COMP.', '75MG').statut, 'substance_seule')
  assert.equal(chercher('DICLOFENAC SODIQUE', 'SOL. INJ.', '75MG/3ML').produit, null)
  assert.equal(lireForme('gélule gastro-résistant(e)').liberation, 'gr')
})

test('une DCI proche mais réelle n\'est pas une faute de frappe', () => {
  assert.equal(chercher('PREDNISONE', 'COMP', '5MG').statut, 'aucune')
  const r = chercher('PREDNISOLON', 'COMP', '5MG')
  assert.equal(r.statut, 'probable')
  assert.match(r.remarques[0], /graphie proche/)
})

test('seringues : le bon volume, sinon à valider', () => {
  const r = chercher('ENOXAPARINE SODIQUE', 'SOL. INJ. SC EN SER. PREREMPLIE', '4000UI/0,4ML')
  assert.deepEqual([r.statut, r.produit!.id], ['auto', '10000009'])
  const autre = chercher('ENOXAPARINE SODIQUE', 'SOL. INJ. SC EN SER. PREREMPLIE', '6000UI/0,6ML')
  assert.equal(autre.statut, 'probable')
  assert.ok(autre.remarques.includes('volume différent'))
})

test('AMM européenne : PDF français de l\'EMA', () => {
  const r = chercher('SITAGLIPTINE', 'COMP. PELL.', '100MG')
  assert.deepEqual([r.statut, r.produit!.source, r.produit!.url], ['auto', 'ema', pdf('januvia')])
})

test('EMA hors BDPM : par le code ATC, toujours à valider', () => {
  const r = chercher('DOLUTEGRAVIR', 'COMP. PELL.', '50MG', { code_atc: 'J05AX12' })
  assert.deepEqual([r.statut, r.produit!.nom], ['probable', 'Tivicay'])
  assert.equal(chercher('DOLUTEGRAVIR', 'COMP. PELL.', '50MG').statut, 'aucune')
  assert.deepEqual(ema.map(e => e.numero), ['E1', 'E2'])
})

test('homéopathie et autorisations abrogées écartées', () => {
  assert.equal(chercher('ARNICA MONTANA', 'GRANULES', '').statut, 'aucune')
  assert.equal(chercher('IBUPROFENE', 'COMP', '400MG').statut, 'aucune')
})

test('calcium élément : la substance est le sel', () => {
  assert.equal(chercher('CALCIUM CARBONATE/CHOLECALCIFEROL (VITAMINE D3)', 'PDRE. P. SOL. BUV. EN SACHET', '500MG/400UI').statut, 'auto')
})

test('liens acceptés par l\'admin, sans double ancre', () => {
  for (const p of produits) assert.equal(validerLiens({ pdf_url: p.url }).pdf_url, p.url)
  assert.equal(pdfPageUrl(produits[0].url, 3), produits[0].url)
  assert.equal(pdfPageUrl(pdf('januvia'), 3), `${pdf('januvia')}#page=3`)
})

const clesDe = (dci: string) => lireDci(dci).map(s => s.cle).join('+')

test('DCI algériennes : parenthèses, « exprimé en » et noms inversés', () => {
  assert.equal(clesDe('AMLODIPINE BESILATE (AMLODIPINE)'), 'amlodipine')
  assert.equal(clesDe('SALBUTAMOL SULFATE EXPIRIME EN SALBUTAMOL'), 'salbutamol')
  assert.equal(clesDe('EPOETINE ALPHA (OU ERYTHROPOÏETINE HUMAINE RECOMBINANTE)'), 'epoetinealfa')
  assert.equal(clesDe('PERINDOPRIL TER-BUTYLAMINE/INDAPAMIDE'), 'indapamide+perindopril')
  assert.equal(clesDe('CARBONATE DE CALCIUM EXPRIME EN CALCIUM ELEMENT'), clesDe('CALCIUM (CARBONATE DE)'))
  assert.equal(clesDe('SODIUM (VALPROATE DE)'), clesDe('VALPROATE DE SODIUM'))
  assert.equal(clesDe('FUSIDIQUE (ACIDE)'), clesDe('ACIDE FUSIDIQUE'))
  assert.equal(clesDe("ACÉPONATE D'HYDROCORTISONE"), clesDe('HYDROCORTISONE ACEPONATE'))
})

test('DCI algériennes : une information laissée de côté est signalée', () => {
  assert.ok(lireDci('TUROCTOCOG ALFA ( FACTEUR VIII DE COAGULATION HUMAIN ADN R)')[0].note)
  assert.ok(lireDci('OXYGENE MEDICINAL GAZEUX')[0].note)
  assert.ok(lireDci('BETAMETHASONE DIPROPIONATE/BETAMETHASONE PHOSPHATE')[0].note)
  assert.equal(lireDci('AMLODIPINE BESILATE (AMLODIPINE)')[0].note, undefined)
})
