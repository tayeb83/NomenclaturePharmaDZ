/**
 * Recherches témoins : ce que chaque saisie doit donner. À rejouer après tout changement du moteur, d'un synonyme
 * ou du dictionnaire arabe : `npm run test:search`. Une recherche décevante signalée par un visiteur s'ajoute ici.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { construireIndexRecherche, rechercher, type OptionsMoteur } from '../../lib/moteur-recherche.ts'
import { NOMENCLATURE_TEMOIN, SYNONYMES_TEMOINS } from './nomenclature-temoin.ts'

const idx = construireIndexRecherche(NOMENCLATURE_TEMOIN, SYNONYMES_TEMOINS)
const cherche = (q: string, o: OptionsMoteur = {}) => rechercher(idx, q, o)
const noms = (q: string, o: OptionsMoteur = {}) => cherche(q, o).lignes.map(l => `${l.nom_marque} ${l.dosage}`)
const marques = (q: string, o: OptionsMoteur = {}) => [...new Set(cherche(q, o).lignes.map(l => l.nom_marque))]

let n = 0
/** premier résultat attendu ; `exact` : la réponse ne doit pas être présentée comme approchée (ou au contraire doit l'être) */
function premier(cas: [q: string, attendu: string, exact?: boolean][]) {
  for (const [q, attendu, exact] of cas) {
    n++
    const r = cherche(q)
    const l = r.lignes[0]
    assert.ok(l && `${l.nom_marque} ${l.dosage}`.startsWith(attendu), `« ${q} » → ${l ? `${l.nom_marque} ${l.dosage}` : `rien (introuvable : ${r.introuvable})`}, attendu ${attendu}`)
    if (exact !== undefined) assert.equal(r.exact, exact, `« ${q} » : exact = ${r.exact}`)
  }
}

test('chaque présentation se retrouve par son nom complet, son numéro et ses mots mélangés', () => {
  for (const l of NOMENCLATURE_TEMOIN) {
    for (const q of [`${l.nom_marque} ${l.dosage}, ${l.forme}`, `${l.forme} ${l.nom_marque} ${l.dosage}`.toLowerCase(), l.n_enreg!]) {
      n++
      const r = cherche(q)
      assert.ok(r.lignes.some(x => x === l), `« ${q} » ne retrouve pas ${l.nom_marque} ${l.dosage}`)
      assert.ok(r.exact, `« ${q} » devrait être exact`)
      assert.ok(r.lignes.every(x => x.nom_marque === l.nom_marque || q === l.n_enreg), `« ${q} » ramène aussi ${r.lignes.map(x => x.nom_marque)}`)
    }
  }
})

test('nom de marque : entier, début, casse, accents', () => {
  premier([
    ['tahor', 'TAHOR', true], ['TAHOR', 'TAHOR', true], ['taho', 'TAHOR'], ['dolip', 'DOLIPRANE'], ['doliprane', 'DOLIPRANE', true], ['ventoline', 'VENTOLINE', true],
    ['Voltarène', 'VOLTARENE', true], ['vitamine c', 'VITAMINE C UPSA', true], ['novomix', 'NOVOMIX 30'], ['novomix 30', 'NOVOMIX 30', true], ['levothyrox 100', 'LEVOTHYROX 100', true], ['phenyl free', 'PHENYL-FREE'],
  ])
  assert.deepEqual(marques('doliprane'), ['DOLIPRANE', 'CODOLIPRANE'])
})

test('nom, dosage, forme', () => {
  premier([
    ['TAHOR 20 mg, comprimé pelliculé', 'TAHOR 20MG', true], ['tahor 20mg', 'TAHOR 20MG', true], ['tahor20mg', 'TAHOR 20MG', true], ['20 mg tahor', 'TAHOR 20MG', true],
    ['doliprane 1000', 'DOLIPRANE 1G', true], ['doliprane 1000 mg', 'DOLIPRANE 1G', true], ['doliprane 1g', 'DOLIPRANE 1G', true], ['doliprane sirop', 'DOLIPRANE 2,4%', true],
    ['amoxicilline 500 gélule', 'CLAMOXYL 500MG', true], ['metformine 850', 'GLUCOPHAGE 850MG', true], ['augmentin 1 g', 'AUGMENTIN 1G/125MG', true], ['augmentin 1g/125mg', 'AUGMENTIN 1G/125MG', true],
    ['tahor 80 mg', 'TAHOR 10MG', false], ['atorvastatine 20 mg', 'LIPONORM 20 MG', true],
  ])
  assert.deepEqual(noms('sirop'), ['DOLIPRANE 2,4%'])
  assert.deepEqual(marques('collyre'), ['DEXAMETYD', 'GANFORT', 'TOBREX'])
  assert.deepEqual(noms('gélule 500 mg'), ['CLAMOXYL 500MG', 'RHINOFEBRAL 500MG/30MG'])
  n += 3
})

test('substance : toutes les présentations, la substance seule avant les associations', () => {
  assert.deepEqual(marques('paracetamol'), ['DOLIPRANE', 'PARALGAN', 'CODOLIPRANE', 'RHINOFEBRAL'])
  assert.deepEqual(marques('paracetamol codeine'), ['CODOLIPRANE'])
  assert.deepEqual(marques('codeine paracetamol'), ['CODOLIPRANE'])
  assert.deepEqual(marques('amlodipine'), ['AMLOR', 'COVERAM'])
  assert.deepEqual(marques('loratadine'), ['CLARITYNE'], 'la loratadine n\'est pas la desloratadine')
  assert.deepEqual(marques('omeprazole'), ['MAXIPLAZ', 'OMEPRAL'], 'l\'oméprazole n\'est pas l\'ésoméprazole')
  n += 6
})

test('« sans » exclut une substance, sauf si la nomenclature l\'écrit', () => {
  assert.deepEqual(marques('paracetamol sans codeine'), ['DOLIPRANE', 'PARALGAN', 'RHINOFEBRAL'])
  assert.deepEqual(marques('paracétamol sans pseudoéphédrine'), ['DOLIPRANE', 'PARALGAN', 'CODOLIPRANE'])
  assert.deepEqual(marques('lait sans phenylalanine'), ['PHENYL-FREE'])
  const r = cherche('doliprane sans lactose')
  assert.deepEqual([r.lignes[0].nom_marque, r.exact, r.compris.sansIgnore], ['DOLIPRANE', false, ['lactose']], 'un excipient ne se vérifie pas ici : le dire')
  n += 4
})

test('fautes de frappe : corrigées et présentées comme approchées', () => {
  premier([
    ['amoxiciline', 'AMOXYPEN', false], ['dolipranne', 'DOLIPRANE', false], ['dolirpane', 'DOLIPRANE', false], ['voltaren', 'VOLTARENE'], ['ventolline', 'VENTOLINE', false],
    ['levotirox', 'LEVOTHYROX', false], ['metformin', 'GLUCOPHAGE'], ['paracetamole', 'DOLIPRANE', false], ['parasetamol', 'DOLIPRANE', false], ['atorvastatin 20 mg', 'LIPONORM'],
    ['TAHORE 20 mg comprimé', 'TAHOR 20MG', false], ['omeprasole', 'MAXIPLAZ', false], ['glucofage', 'GLUCOPHAGE', false], ['azitromicine', 'ZITHROMAX', false], ['doli prane', 'DOLIPRANE'],
  ])
})

test('recherches réelles des visiteurs (décembre 2026) : clavier inversé, nom commencé', () => {
  premier([
    ['simexqne', 'SIMEXANE', false], ['simixqne', 'SIMEXANE', false], ['sie,xqne', 'SIMEXANE', false], ['pqrqcetqmol', 'DOLIPRANE', false], ['wyrtec', 'ZYRTEC', false],
    ['dexaamethasone', 'DEXAMED', false], ['dexaametha', 'DEXAMED', false],
  ])
  assert.deepEqual(cherche('dexaametha').corrections[0].vers, ['dexamethasone'])
  const r = cherche('glutamate de calcium')
  assert.equal(r.lignes.length, 0, 'le glutamate n\'est pas le gluconate')
  assert.equal(r.proches[0], 'GLUCONATE DE CALCIUM')
  n += 1
})

test('une substance réelle absente de la nomenclature n\'est pas une faute de frappe', () => {
  const avec = construireIndexRecherche(NOMENCLATURE_TEMOIN, SYNONYMES_TEMOINS, ['rabéprazole', 'lévofloxacine', 'oméprasol', 'dexaméthazole', 'piracétam', 'acide fusidique'])
  const lus = (q: string) => { const r = rechercher(avec, q); return [r.lignes.length, r.introuvable] }
  assert.ok(cherche('dexamethazole').lignes.length, 'sans la liste ATC, le mot est rapproché de la dexaméthasone')
  assert.deepEqual(lus('dexamethazole'), [0, ['dexamethazole']])
  assert.deepEqual(lus('dexamethazol 4 mg'), [0, ['dexamethazol']], 'même écrite à l\'oreille')
  assert.deepEqual(lus('euphon'), [0, ['euphon']])
  assert.ok(rechercher(avec, 'amoxiciline').lignes.length, 'une vraie faute reste corrigée')
  assert.ok(rechercher(avec, 'omeprazole').exact)
  n += 6
})

test('dosage en fraction Excel, abréviation « inj », mention « gé »', () => {
  const ligne = (id: number, nom_marque: string, dci: string, forme: string, dosage: string) => ({ source: 'enregistrement' as const, id, n_enreg: null, dci, nom_marque, forme, dosage, labo: null })
  const petit = construireIndexRecherche([
    ligne(1, 'CLOVIRAX', 'ACICLOVIR', 'CREME DERMIQUE', '0,05'), ligne(2, 'CLOVIRAX', 'ACICLOVIR', 'COMPRIME', '200MG'),
    ligne(3, 'BIODAZOLE', 'METRONIDAZOLE', 'SOLUTION INJECTABLE', '5MG/ML'), ligne(4, 'FLAGYL', 'METRONIDAZOLE', 'COMPRIME', '250MG'),
  ])
  for (const [q, id] of [['clovirax 5', 1], ['clovirax 5%', 1], ['clovirax 200', 2], ['metronidazole inj', 3], ['flagyl gé 250 mg', 4]] as const) {
    const r = rechercher(petit, q)
    assert.deepEqual([r.lignes.map(l => l.id), r.exact], [[id], true], q)
    n++
  }
})

test('virgule entre deux noms : pas une touche M', () => {
  assert.deepEqual(marques('paracetamol,codeine'), ['CODOLIPRANE'])
  n++
})

test('arabe : le dictionnaire passe avant la ressemblance', () => {
  premier([
    ['باراسيتامول', 'DOLIPRANE', true], ['أموكسيسيلين', 'AMOXYPEN', true], ['اموكسيسيلين', 'AMOXYPEN', true], ['ميتفورمين', 'GLUCOPHAGE', true], ['ماكسيبلاز', 'MAXIPLAZ'], ['بنادول', 'DOLIPRANE'],
    ['فولتارين', 'VOLTARENE'], ['تاهور', 'TAHOR'], ['باراسيتامول شراب', 'DOLIPRANE 2,4%', true], ['باراسيتامول 1غ', 'DOLIPRANE 1G', true], ['باراسيتامول ٥٠٠ ملغ', 'DOLIPRANE 500MG', true],
    ['دوليبران', 'DOLIPRANE', true], ['دوليبران 1غ', 'DOLIPRANE 1G', true], ['دواء ميتفورمين', 'GLUCOPHAGE', true], ['باراسيتامول بدون كوديين', 'DOLIPRANE', true], ['أوميبرازول', 'MAXIPLAZ', true],
  ])
  assert.deepEqual(marques('دوليبران')[0], 'DOLIPRANE')
  assert.ok(!marques('باراسيتامول').includes('GANFORT'), 'jamais de collyre au bimatoprost pour le paracétamol')
})

test('synonymes, mots de conversation, laboratoire, codes', () => {
  premier([
    ['dafalgan', 'DOLIPRANE', false], ['dafalgan 1g', 'DOLIPRANE 1G', false], ['aspegic', 'KARDEGIC', false], ['prix doliprane', 'DOLIPRANE', true], ['notice tahor', 'TAHOR', true],
    ['atorvastatine générique', 'LIPONORM', true], ['doliprane enfant sirop', 'DOLIPRANE 2,4%', true], ['amoxicilline saidal', 'AMOXYPEN', true], ['saidal amoxicilline', 'AMOXYPEN', true],
    ['C10AA05', 'LIPONORM', true], ['c10aa', 'LIPONORM', true], ['A10AB', 'HUMALOG', true], ['500/01 M 200/07/25', 'TAHOR 10MG', true], ['500/01', 'TAHOR 10MG', true],
  ])
  assert.deepEqual(marques('saidal').sort(), ['AMOXYPEN', 'CIPROLON', 'PARALGAN'])
  assert.equal(cherche('doliprane').synonyme, null, 'une marque présente n\'est pas remplacée par son synonyme')
  n += 2
})

test('prudence : un mot introuvable ne ramène jamais une autre substance', () => {
  for (const [q, mot] of [['insuline glargine', 'glargine'], ['insuline degludec 100 UI/ml', 'degludec'], ['zzzz', 'zzzz'], ['paracetamol xyzabc', 'xyzabc'], ['ززززز', 'ززززز']]) {
    n++
    const r = cherche(q)
    assert.deepEqual([r.lignes.length, r.introuvable], [0, [mot]], q)
  }
  assert.ok(cherche('insuline glargine').proches.includes('INSULINE LISPRO'))
  const r = cherche('doliprane pfizer')
  assert.deepEqual([r.lignes.length, r.introuvable.length], [0, 0], 'les deux mots existent, aucune fiche ne les réunit')
  n += 2
})

test('filtres : portée, actifs, laboratoire, substance', () => {
  assert.equal(cherche('zantac').lignes[0].source, 'retrait')
  assert.equal(cherche('zantac', { actifs: true }).lignes.length, 0)
  assert.equal(cherche('vastarel', { scope: 'non_renouvele' }).lignes.length, 1)
  assert.deepEqual(marques('paracetamol', { labo: 'saidal' }), ['PARALGAN'])
  assert.deepEqual(marques('', { substance: 'amoxicilline', labo: 'gsk' }), ['AUGMENTIN', 'CLAMOXYL'])
  assert.ok(cherche('paracetamol', { garder: l => l.statut === 'F' }).lignes.every(l => l.statut === 'F'))
  n += 6
})

test('au moins 200 recherches témoins', () => { assert.ok(n >= 200, String(n)); console.log(`# ${n} recherches témoins`) })
