/**
 * API JSON de l'application mobile : paramètres, liens, assemblage de la fiche.
 *   npm run test:api-mobile
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { allergiesMobile, ficheMobile, interactionsMobile, lienHttps, parseFicheParams, parseLang, rcpMobile } from '../../lib/api-mobile-core.ts'

const PDF = 'https://rcp.anpp.dz/storage/rcp-pdfs/lab/abc.pdf'

const med = {
  source: 'enregistrement', id: 7, n_enreg: '01/23 A 001/123', code: '1', dci: 'AMIODARONE', nom_marque: 'CORDARONE',
  forme: 'COMPRIME', dosage: '200MG', conditionnement: 'B/30', liste: 'I', prescription: null, obs: null, labo: 'SANOFI',
  pays: 'FRANCE', date_init: null, date_final: null, type_prod: 'RE', statut: 'I', stabilite: null, annee: 2025,
  source_version: null, is_new_vs_previous: null, date_retrait: null, motif_retrait: null, code_atc: 'C01BD01',
  atc_label_fr: 'amiodarone', atc_label_en: 'amiodarone', atc_label_ar: 'أميودارون',
} as any

const rcp = {
  rcp_id: 'r1', nom_commercial: 'CORDARONE', pdf_url: PDF, laboratoire_anpp: 'SANOFI', version_texte: '2024', statut: 'confirme',
  dosage: '200MG', origine: 'anpp', rattachement: 'fiche', source_url: null,
  faits: [{ id: 1, type: 'grossesse', section: '4.6', page: 3, libelle: 'Déconseillé', libelle_ar: 'غير مستحسن', gravite: 'deconseillee', cible_type: null, cible: null, population: null, feu: 'rouge', epingle: true }],
} as any

const fiche = {
  items: [{
    id: 11, niveau: 'contre_indication', niveaux: ['contre_indication'], partenaire: 'SIMVASTATINE', partenaire_origine: null,
    partenaire_est_classe: false, risque: 'Rhabdomyolyse', conduite: 'CI', langue: 'fr', relue: null, mecanisme: null,
    mecanisme_langue: 'fr', source: null, page: 12, substance: 'AMIODARONE', via_classe: null,
  }],
  partenaires: { 11: { dci: 'SIMVASTATINE', en_nomenclature: true, membres: [], membres_total: 0 } },
  substances: ['AMIODARONE'], classes: [], version: '2023-09', repli_fr: false, noms_ar: {},
} as any

test('langue : arabe ou français par défaut', () => {
  assert.equal(parseLang('ar'), 'ar')
  for (const v of ['fr', 'en', '', null, undefined, 'AR']) assert.equal(parseLang(v as any), 'fr')
})

test('paramètres de fiche validés', () => {
  assert.deepEqual(parseFicheParams('enregistrement', '12'), { source: 'enregistrement', id: 12 })
  assert.deepEqual(parseFicheParams('retrait', '1'), { source: 'retrait', id: 1 })
  for (const [s, i] of [['enregistrement', '0'], ['enregistrement', '-1'], ['enregistrement', '1.5'], ['autre', '3'],
    ['enregistrement', '1234567890'], ['enregistrement', ''], [null, '3'], ['__proto__', '3']]) {
    assert.equal(parseFicheParams(s as any, i as any), null, `${s}/${i}`)
  }
})

test('seuls les liens https sans identifiants passent', () => {
  assert.equal(lienHttps(PDF), PDF)
  for (const bad of ['http://rcp.anpp.dz/x.pdf', 'javascript:alert(1)', 'data:application/pdf;base64,AA', 'https://u:p@x.dz/a.pdf', '/x.pdf', '', null, undefined]) {
    assert.equal(lienHttps(bad as any), null, String(bad))
  }
})

test('RCP : lien vers la page du fait, libellé arabe si disponible', () => {
  const fr = rcpMobile(rcp, 'fr')!
  assert.equal(fr.confirme, true)
  assert.equal(fr.faits[0].libelle, 'Déconseillé')
  assert.equal(fr.faits[0].pdf_page_url, `${PDF}#page=3`)
  assert.equal(rcpMobile(rcp, 'ar')!.faits[0].libelle, 'غير مستحسن')
  assert.equal(rcpMobile({ ...rcp, pdf_url: 'http://evil.example/x.pdf' }, 'fr'), null)
})

test('interactions à plat avec la DCI du partenaire', () => {
  const r = interactionsMobile(fiche)
  assert.equal(r.version, '2023-09')
  assert.equal(r.items[0].partenaire_dci, 'SIMVASTATINE')
  assert.equal(r.items[0].source, 'ANSM')
  assert.deepEqual(interactionsMobile(null), { items: [], version: null, repli_fr: false })
})

test('fiche complète : alternatives sans la fiche elle-même, PPA, libellé ATC arabe', () => {
  const alt = (id: number) => ({ id, n_enreg: 'x', code: null, dci: 'AMIODARONE', nom_marque: `ALT${id}`, forme: null, dosage: null } as any)
  const out = ficheMobile({
    med, lang: 'ar', ppa: 412.5, rcps: [rcp, { ...rcp, pdf_url: 'ftp://x' }], interactions: fiche,
    entrantes: [{ id: 1, rcp_id: 'r2', section: '4.5', page: 4, gravite: 'precaution', nom_commercial: 'X', laboratoire_anpp: null, pdf_url: PDF, source_dci: 'DIGOXINE' }] as any,
    alternatifs: [alt(7), alt(8)], siteUrl: 'https://www.dzair-pharma.net',
  })
  assert.equal(out.api_version, 1)
  assert.equal(out.medicament.ppa, 412.5)
  assert.equal(out.medicament.atc_label, 'أميودارون')
  assert.deepEqual(out.alternatifs.map(a => a.id), [8])
  assert.equal(out.rcps.length, 1)
  assert.equal(out.interactions.items.length, 1)
  assert.equal(out.interactions_entrantes[0].substance, 'DIGOXINE')
  assert.equal(out.url, 'https://www.dzair-pharma.net/medicament/enregistrement/7?lang=ar')
  assert.doesNotThrow(() => JSON.stringify(out))
})

test('RCP : un seul lien, la page de l\'éditeur si elle est connue, sinon le document', () => {
  assert.equal(rcpMobile(rcp, 'fr')!.lien_source, PDF)
  const ref = { ...rcp, origine: 'reference', pdf_url: 'https://ema.europa.eu/doc.pdf', source_url: 'https://ema.europa.eu/epar' }
  assert.equal(rcpMobile(ref, 'fr')!.lien_source, 'https://ema.europa.eu/epar')
  assert.equal(rcpMobile({ ...ref, source_url: 'http://pas-https.example' }, 'fr')!.lien_source, 'https://ema.europa.eu/doc.pdf')
})

test('allergies de la fiche : substance puis classe, libellé français, brouillon signalé', () => {
  const a = (code: string, fr: string | null, statut: string) => ({ code, en: 'x allergy', fr, fr_statut: statut } as any)
  const out = allergiesMobile({
    substance: [{ allergie: a('0040001', 'allergie à l\'amoxicilline', 'relu'), relation: 'exact', niveau: 'substance', via: 'amoxicilline' }],
    classes: [{ allergie: a('0060520', null, 'absent'), relation: 'classe', niveau: 'classe', via: 'J01CA' }],
    excipients: [],
  } as any)
  assert.deepEqual(out.map(x => [x.code, x.relation, x.via, x.brouillon]), [['0040001', 'exact', 'amoxicilline', false], ['0060520', 'classe', 'J01CA', true]])
  assert.equal(out[1].libelle, 'x allergy')
  assert.deepEqual(allergiesMobile(null), [])
})

test('voies EDQM de la fiche et liste vide par défaut', () => {
  const base = { med, lang: 'fr' as const, ppa: null, rcps: [], interactions: null, entrantes: [], alternatifs: [], siteUrl: 'https://x' }
  assert.deepEqual(ficheMobile(base).medicament.voies_edqm, [])
  assert.deepEqual(ficheMobile(base).allergies, [])
  const v = ficheMobile({ ...base, lang: 'ar', voies: [{ code: '20053000', fr: 'Voie orale', en: 'Oral use', ar: 'عن طريق الفم', ar_relu: true } as any] })
  assert.deepEqual(v.medicament.voies_edqm, [{ code: '20053000', libelle: 'عن طريق الفم' }])
})

test('RCP sans épinglage : l\'app reçoit toutes les contre-indications, pas seulement les premières doses', () => {
  const f = (id: number, type: string, x = {}) => ({ id, type, section: '4', page: 1, libelle: `${type} ${id}`, gravite: null, cible_type: null, cible: null, population: null, ...x })
  const faits = [...[1, 2, 3, 4, 5, 6, 7].map(i => f(i, 'dose', { population: 'adulte' })), ...[8, 9, 10, 11].map(i => f(i, 'contre_indication')),
    f(12, 'grossesse', { gravite: 'contre_indiquee' }), f(13, 'interaction', { gravite: 'precaution' })]
  const vus = (x: any[]) => rcpMobile({ ...rcp, faits: x } as any, 'fr')!.faits.filter(y => y.epingle).map(y => y.libelle)
  assert.deepEqual(vus(faits), ['dose 1', 'contre_indication 8', 'contre_indication 9', 'contre_indication 10', 'contre_indication 11', 'grossesse 12'])
  // choix de l'admin : respecté tel quel
  assert.deepEqual(vus(faits.map(x => (x.id === 9 ? { ...x, epingle: true } : x))), ['contre_indication 9'])
})

test('RCP : une indication est annoncée en toutes lettres, même si d\'autres faits sont épinglés', () => {
  const f = (x: object) => ({ section: '4.1', page: 1, gravite: null, cible_type: null, cible: null, population: null, ...x })
  const r = { ...rcp, faits: [f({ id: 1, type: 'indication', libelle: 'Migraine', population: 'adulte' }), f({ id: 2, type: 'indication', libelle: 'Fièvre' }), f({ id: 3, type: 'dose', libelle: '1 cp', epingle: true })] } as any
  const vus = (lang: 'fr' | 'ar') => rcpMobile(r, lang)!.faits.filter(y => y.epingle).map(y => y.libelle)
  assert.deepEqual(vus('fr'), ['Indiqué (adulte) : Migraine', 'Indiqué : Fièvre', '1 cp'])
  assert.match(vus('ar')[0], /^دواعي الاستعمال/)
})
