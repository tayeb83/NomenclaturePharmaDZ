/**
 * RCP de référence (sql/43) : saisie dans l'admin, affichage sur les fiches de la DCI,
 * feux de la carte « RCP en 30 s », pastilles des résultats de recherche.
 *   node --test tests/rcp/
 * Les tests d'accès à la base tournent seulement avec TEST_DATABASE_URL (base de TEST) :
 *   TEST_DATABASE_URL=postgresql://dwa:dwa@localhost:5432/dwa_test node --test tests/rcp/
 */
import { test, before, after, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import pg from 'pg'
import { bilanFrequences, buildMatchIndex, cleLibelle, fetchInteractionsVers, fetchRcpBadges, fetchRcpForFiche, feuDe, feuxDe, isDisplayableRcp, isHostedCopyUrl, isOfficialReferenceUrl, isSafeHttpsUrl, libelleDe, lignesEssentiel, loadMatchIndex, precisionDe, sansDoublons, sortFaits, type QueryFn, type RcpFait } from '../../lib/rcp-core.ts'
import { analyserImportIa, analyserTraductionsAr, cleFaitManuel, indicationsSeules, libelleAr, promptIa, promptIndications, promptTraductionAr, validerFait, validerLiens, validerRattachement, validerReference } from '../../lib/rcp-reference.ts'

const fait = (o: Partial<RcpFait> & Pick<RcpFait, 'type' | 'libelle'>): RcpFait => ({
  id: 1, section: '4.6', page: 3, gravite: null, cible_type: null, cible: null, population: null, ...o,
})

// ─── Sans base ───────────────────────────────────────────────

test('RCP de référence : adresse https sans identifiants seulement', () => {
  assert.equal(isSafeHttpsUrl('https://x.public.blob.vercel-storage.com/rcp/a.pdf'), true)
  for (const bad of ['http://ansm.fr/a.pdf', 'javascript:alert(1)', 'https://u:p@ansm.fr/a.pdf', 'https://localhost/a.pdf', '', null]) {
    assert.equal(isSafeHttpsUrl(bad as string), false, String(bad))
  }
  // un document ANPP reste limité au portail ; un RCP de référence accepte toute adresse https
  assert.equal(isDisplayableRcp({ pdf_url: 'https://ema.europa.eu/a.pdf', origine: 'anpp' }), false)
  assert.equal(isDisplayableRcp({ pdf_url: 'https://ema.europa.eu/a.pdf', origine: 'reference' }), true)
})

test('RCP de référence : jamais de copie hébergée, toujours le lien de l\'éditeur', () => {
  for (const copie of [
    'https://x.public.blob.vercel-storage.com/rcp/a.pdf', 'https://drive.google.com/file/d/1/view',
    'https://www.dropbox.com/s/a/rcp.pdf', 'https://dwadz.vercel.app/rcp.pdf',
  ]) {
    assert.equal(isHostedCopyUrl(copie), true, copie)
    assert.equal(isOfficialReferenceUrl(copie), false, copie)
    assert.equal(isDisplayableRcp({ pdf_url: copie, origine: 'reference' }), false, copie)
    assert.throws(() => validerLiens({ pdf_url: copie }), /Copie hébergée/, copie)
  }
  for (const officiel of [
    'https://base-donnees-publique.medicaments.gouv.fr/affichageDoc.php?specid=60234100&typedoc=R',
    'https://www.ema.europa.eu/fr/documents/product-information/x-epar-product-information_fr.pdf',
    'https://notvercel-storage.com/a.pdf',
  ]) {
    assert.equal(isOfficialReferenceUrl(officiel), true, officiel)
    assert.deepEqual(validerLiens({ pdf_url: officiel }), { pdf_url: officiel, source_url: null })
  }
  assert.throws(() => validerLiens({ pdf_url: 'https://ema.europa.eu/a.pdf', source_url: 'https://drive.google.com/x' }), /Copie hébergée/)
  assert.throws(() => validerLiens({ pdf_url: '' }), /Lien du RCP manquant/)
})

test('validerReference : champs obligatoires, DCI normalisées, fiches dédoublonnées', () => {
  const ok = validerReference({
    nom_commercial: '  GLUCOPHAGE 850 mg ', source_type: 'ansm', pdf_url: 'https://x.fr/rcp.pdf',
    dcis: ['metformine ', 'METFORMINE', 'Metformine chlorhydrate'], depose_par: 'Dr M',
    fiches: [{ n_enreg: '001/A', code: ' C1 ' }, { n_enreg: '001/A', code: 'C1' }],
  })
  assert.equal(ok.nom_commercial, 'GLUCOPHAGE 850 mg')
  assert.deepEqual(ok.dcis, ['METFORMINE', 'METFORMINE CHLORHYDRATE'])
  assert.deepEqual(ok.fiches, [{ n_enreg: '001/A', code: 'C1' }])
  assert.equal(ok.source_url, null)
  const base = { nom_commercial: 'X 1', source_type: 'ema', pdf_url: 'https://x.fr/a.pdf', dcis: ['A'], depose_par: 'Dr M' }
  assert.throws(() => validerReference({ ...base, pdf_url: 'http://x.fr/a.pdf' }), /Lien du RCP manquant/)
  assert.throws(() => validerReference({ ...base, source_type: 'wikipedia' }), /Source invalide/)
  assert.throws(() => validerReference({ ...base, dcis: [] }), /médicament ou à une substance/)
  // rattaché à un médicament : les substances se déduisent de la fiche, aucune DCI n'est exigée
  assert.deepEqual(validerReference({ ...base, dcis: [], fiches: [{ n_enreg: '001/A', code: 'C1' }] }).fiches, [{ n_enreg: '001/A', code: 'C1' }])
  assert.throws(() => validerReference({ ...base, dcis: ['A', 'B', 'C', 'D', 'E', 'F', 'G'] }), /Six substances/)
  assert.throws(() => validerReference({ ...base, depose_par: ' ' }), /votre nom/)
  assert.throws(() => validerReference({ ...base, source_url: 'ftp://x' }), /source invalide/)
})

test('validerFait : champs propres au type, rubrique par défaut, page bornée', () => {
  const f = validerFait({ type: 'rein', page: '2', libelle: 'DFG < 30 : contre-indiquée', feu: 'rouge', gravite: 'precaution', frequence: 'rare' })
  assert.deepEqual([f.section, f.page, f.feu, f.gravite, f.frequence, f.portee], ['4.2', 2, 'rouge', null, null, 'substance'])
  const e = validerFait({ type: 'effet', page: 5, libelle: 'Troubles digestifs', frequence: 'tres_frequent', feu: 'vert', portee: 'produit' })
  assert.deepEqual([e.section, e.frequence, e.feu, e.portee], ['4.8', 'tres_frequent', null, 'produit'])
  const i = validerFait({ type: 'interaction', page: 4, libelle: 'Alcool', cible_type: 'dci', cible: 'éthanol ' })
  assert.equal(i.cible, 'ÉTHANOL')
  assert.throws(() => validerFait({ type: 'dose', page: 0, libelle: 'x' }), /Page/)
  assert.throws(() => validerFait({ type: 'dose', page: 2, libelle: 'x', section: '4,2' }), /Rubrique/)
  assert.throws(() => validerFait({ type: 'conduite', page: 2, libelle: 'x', feu: 'bleu' }), /Feu/)
  assert.throws(() => validerFait({ type: 'nimporte', page: 2, libelle: 'x' }), /Type/)
  assert.throws(() => validerFait({ type: 'interaction', page: 2, libelle: 'x', cible_type: 'dci' }), /Cible/)
  assert.equal(cleFaitManuel(validerFait({ type: 'conseil', page: 1, libelle: 'À prendre au repas' })), 'manuel|conseil|4.2||a prendre au repas')
})

test('feux : un par thème, le plus sévère ; la gravité tient lieu de feu', () => {
  const faits = [
    fait({ id: 1, type: 'grossesse', libelle: 'Grossesse : relais insuline', gravite: 'deconseillee' }),
    fait({ id: 2, type: 'grossesse', libelle: 'Allaitement', gravite: 'non_precisee' }),
    fait({ id: 3, type: 'rein', libelle: 'DFG 30–44 : max 1 g/j', feu: 'orange' }),
    fait({ id: 4, type: 'rein', libelle: 'DFG < 30 : contre-indiquée', feu: 'rouge' }),
    fait({ id: 5, type: 'conduite', libelle: 'Pas d\'effet', feu: 'vert' }),
    fait({ id: 6, type: 'dose', libelle: 'max 3 g/j' }),
  ]
  const feux = feuxDe(faits)
  assert.deepEqual(feux.map(f => [f.cle, f.feu, f.fait.id, f.autres]), [
    ['grossesse', 'orange', 1, 0], ['allaitement', null, 2, 0], ['conduite', 'vert', 5, 0], ['rein', 'rouge', 4, 1],
  ])
  assert.equal(precisionDe(faits[0]), 'relais insuline')
  assert.equal(precisionDe(faits[1]), null)
  assert.equal(feuDe({ feu: null, gravite: 'contre_indiquee' }), 'rouge')
  assert.equal(feuDe({ feu: 'vert', gravite: 'contre_indiquee' }), 'vert')  // le feu saisi l'emporte
})

test('tri : effets par fréquence, nouveaux types après les anciens', () => {
  const out = sortFaits([
    fait({ id: 1, type: 'conseil', libelle: 'Au repas' }),
    fait({ id: 2, type: 'effet', libelle: 'Goût', frequence: 'frequent' }),
    fait({ id: 3, type: 'effet', libelle: 'Digestif', frequence: 'tres_frequent' }),
    fait({ id: 4, type: 'dose', libelle: 'max 3 g/j', population: 'adulte' }),
    fait({ id: 5, type: 'rein', libelle: 'DFG < 30' }),
  ])
  assert.deepEqual(out.map(f => f.id), [4, 5, 3, 2, 1])
})

test('import IA : JSON entouré de texte ou de ```json, faits invalides et doublons écartés', () => {
  const rep = `Voici le JSON :
\`\`\`json
{ "faits": [
  { "type": "dose", "section": "4.2", "page": 1, "libelle": "1,5 mg/kg par prise", "population": "enfant", "citation": "La posologie usuelle…" },
  { "type": "dose", "section": "4.2", "page": 1, "libelle": "1,5 mg/kg par prise", "population": "enfant" },
  { "type": "rein", "page": "2", "libelle": "ClCr < 30 : contre-indiqué", "feu": "rouge" },
  { "type": "posologie", "page": 1, "libelle": "x" },
  { "type": "conduite", "page": 0, "libelle": "Pas d'effet" },
  "texte"
] }
\`\`\`
Bonne relecture.`
  const a = analyserImportIa(rep)
  assert.deepEqual(a.faits.map(f => [f.type, f.section, f.page, f.contexte]), [
    ['dose', '4.2', 1, 'La posologie usuelle…'], ['rein', '4.2', 2, null],
  ])
  assert.deepEqual(a.erreurs.map(e => [e.index, e.message]), [
    [1, 'Doublon dans le JSON.'], [3, 'Type invalide.'], [4, 'Page du PDF invalide (1 à 999).'], [5, 'Élément qui n\'est pas un objet.'],
  ])
  assert.equal(analyserImportIa('[{"type":"conseil","page":3,"libelle":"Au repas"}]').faits.length, 1)
  assert.throws(() => analyserImportIa(''), /Collez/)
  assert.throws(() => analyserImportIa('pas de json'), /Aucun JSON/)
  assert.throws(() => analyserImportIa('{"faits": [1,}'), /illisible/)
  assert.throws(() => analyserImportIa('{"items": []}'), /tableau « faits »/)
})

test('prompt IA : identifie le RCP et donne les valeurs autorisées', () => {
  const p = promptIa({ nom_commercial: 'TIOPAM ENFANT', laboratoire: 'BIOPHARM', version_texte: '06/2025', dcis: ['TIEMONIUM'] })
  assert.match(p, /TIOPAM ENFANT · laboratoire BIOPHARM · version 06\/2025 · substance\(s\) : TIEMONIUM/)
  for (const v of ['contre_indication', 'tres_frequent', 'personne_agee', '"citation"', 'DANS LE FICHIER PDF']) assert.ok(p.includes(v), v)
})

test('prompt « indications seules » : RCP identifié, exemple importable, fr et ar', () => {
  const p = promptIndications({ nom_commercial: 'DOLIPRANE 2,4%', laboratoire: 'PROPHARMAL SPA', version_texte: '21/07/2022', dcis: ['PARACETAMOL'] })
  assert.match(p, /DOLIPRANE 2,4% · laboratoire PROPHARMAL SPA · version 21\/07\/2022 · substance\(s\) : PARACETAMOL/)
  const { faits, erreurs, avertissements } = analyserImportIa(p.slice(p.indexOf('{'), p.indexOf('CHAMPS :')))
  assert.deepEqual([faits.length, erreurs.length, avertissements.length], [1, 0, 0])
  assert.deepEqual([faits[0].type, faits[0].section, faits[0].portee, faits[0].population], ['indication', '4.1', 'produit', 'enfant'])
  assert.ok(faits[0].libelle_ar)
  assert.equal(indicationsSeules(faits), true)
  assert.equal(indicationsSeules([...faits, { type: 'dose' }]), false)
  assert.equal(indicationsSeules([]), false)
})

test('carte : libellé arabe si traduit, sinon français', () => {
  assert.equal(libelleDe({ libelle: 'Hépatite aiguë', libelle_ar: 'التهاب الكبد الحاد' }, 'ar'), 'التهاب الكبد الحاد')
  assert.equal(libelleDe({ libelle: 'Hépatite aiguë', libelle_ar: '  ' }, 'ar'), 'Hépatite aiguë')
  assert.equal(libelleDe({ libelle: 'Hépatite aiguë', libelle_ar: 'التهاب الكبد الحاد' }, 'fr'), 'Hépatite aiguë')
  assert.equal(libelleAr('  ممنوع  '), 'ممنوع')
  assert.equal(libelleAr(''), null)
  assert.throws(() => libelleAr('Hepatite'), /sans lettre arabe/)
  assert.throws(() => libelleAr('ب'.repeat(201)), /invalide/)
})

test('carte : doublons écartés (accents, casse, « formes sévères d\' »), le fait épinglé gardé', () => {
  assert.equal(cleLibelle('Formes sévères d\'insuffisance hépatique'), cleLibelle('Insuffisance hépatique sévère'))
  assert.notEqual(cleLibelle('Insuffisance hépatique sévère'), cleLibelle('Insuffisance hépatique'))
  assert.equal(cleLibelle('Insuffisance rénale grave'), cleLibelle('insuffisance renale severe'))
  const out = sansDoublons([
    fait({ id: 1, type: 'contre_indication', libelle: 'Hépatite aiguë' }),
    fait({ id: 2, type: 'contre_indication', libelle: 'hépatite AIGUË.' }),
    fait({ id: 3, type: 'contre_indication', libelle: 'Insuffisance hépatique' }),
    fait({ id: 4, type: 'contre_indication', libelle: 'Insuffisance hépatique', epingle: true }),
    fait({ id: 5, type: 'conseil', libelle: 'Hépatite aiguë' }),  // autre type : gardé
  ])
  assert.deepEqual(out.map(f => f.id), [1, 4, 5])
})

test('carte : « L\'essentiel » automatique, ou les faits épinglés', () => {
  const faits = [
    fait({ id: 1, type: 'dose', libelle: '10–15 mg/kg par prise', population: 'enfant' }),
    fait({ id: 2, type: 'dose', libelle: 'Max 4 prises/24 h', population: 'enfant' }),
    fait({ id: 3, type: 'dose', libelle: '< 6 ans : max 60 mg/kg/j', population: 'enfant' }),
    fait({ id: 4, type: 'dose', libelle: '26–40 kg : max 2 000 mg/j', population: 'enfant' }),
    fait({ id: 5, type: 'contre_indication', libelle: 'Insuffisance hépatique sévère' }),
    fait({ id: 6, type: 'contre_indication', libelle: 'Hépatite aiguë' }),
    fait({ id: 7, type: 'interaction', libelle: 'Alcool', gravite: 'deconseillee' }),
    fait({ id: 8, type: 'interaction', libelle: 'Lamotrigine', gravite: 'a_prendre_en_compte' }),
    fait({ id: 9, type: 'conseil', libelle: 'Agiter le flacon' }),
    fait({ id: 10, type: 'conseil', libelle: 'Conserver < 25 °C' }),
  ]
  assert.deepEqual(lignesEssentiel(faits).map(l => [l.type, l.faits.map(f => f.id)]), [
    ['dose', [2]], ['dose', [3]], ['contre_indication', [5, 6]], ['interaction', [7]], ['conseil', [9]],
  ])
  const epingles = faits.map(f => (f.id === 1 || f.id === 10 ? { ...f, epingle: true } : f))
  assert.deepEqual(lignesEssentiel(epingles).map(l => [l.type, l.faits.map(f => f.id)]), [['dose', [1]], ['conseil', [10]]])
  assert.deepEqual(lignesEssentiel([]), [])
})

test('essentiel : première dose de chaque population, suite annoncée, aucun épinglé perdu', () => {
  const dose = (id: number, population: any, epingle = false) => fait({ id, type: 'dose', libelle: `dose ${id}`, population, epingle })
  const ci = (id: number, epingle = false) => fait({ id, type: 'contre_indication', libelle: `CI ${id}`, epingle })
  const vue = (f: RcpFait[]) => lignesEssentiel(f).map(l => [l.type, l.faits.map(x => x.id), l.reste])
  assert.deepEqual(vue([dose(1, 'adulte'), dose(2, 'adulte'), dose(3, 'enfant'), dose(4, 'personne_agee')]), [
    ['dose', [1], 0], ['dose', [3], 0], ['dose', [4], 1],
  ])
  assert.deepEqual(vue([1, 2, 3, 4, 5].map(i => ci(i))), [['contre_indication', [1, 2, 3], 2]])
  assert.deepEqual(vue([
    fait({ id: 1, type: 'interaction', libelle: 'A', gravite: 'deconseillee' }), fait({ id: 2, type: 'interaction', libelle: 'B', gravite: 'precaution' }),
  ]), [['interaction', [1], 0]])
  const epingles = lignesEssentiel([...[1, 2, 3, 4, 5, 6, 7].map(i => dose(i, 'adulte', true)), ci(8, true), ci(9)])
  assert.equal(epingles.length, 8)
  assert.deepEqual([epingles[7].faits[0].id, epingles[7].reste], [8, 1])
})

test('indication : rubrique 4.1, portée produit par défaut, population, jamais dans « L\'essentiel »', () => {
  const i = validerFait({ type: 'indication', page: 1, libelle: 'Migraine, traitement de la crise', population: 'adulte', feu: 'vert', gravite: 'deconseillee' })
  assert.deepEqual([i.section, i.portee, i.population, i.feu, i.gravite], ['4.1', 'produit', 'adulte', null, null])
  assert.equal(validerFait({ type: 'indication', page: 1, libelle: 'x', portee: 'substance' }).portee, 'substance')
  assert.equal(validerFait({ type: 'contre_indication', page: 1, libelle: 'x' }).portee, 'substance')
  const ind = fait({ id: 1, type: 'indication', libelle: 'Migraine', epingle: true })
  const ci = fait({ id: 2, type: 'contre_indication', libelle: 'Lupus' })
  assert.deepEqual(sortFaits([ci, ind]).map(f => f.id), [1, 2])
  // une indication épinglée ne vide pas l'encadré de son choix automatique
  assert.deepEqual(lignesEssentiel([ind, ci]).map(l => l.type), ['contre_indication'])
  assert.match(promptIa({ nom_commercial: 'X' }), /indication \(4\.1\)/)
})

test('feux : les autres faits du thème suivent le plus sévère', () => {
  const [g] = feuxDe([
    fait({ id: 1, type: 'grossesse', libelle: 'Grossesse : 1er trimestre', gravite: 'deconseillee' }),
    fait({ id: 2, type: 'grossesse', libelle: 'Grossesse : 3e trimestre', gravite: 'contre_indiquee' }),
  ])
  assert.deepEqual([g.feu, g.fait.id, g.suite.map(f => f.id)], ['rouge', 2, [1]])
})

test('effets : « peu fréquents » seulement si toutes les fréquences sont connues', () => {
  assert.equal(bilanFrequences([{ frequence: 'rare' }, { frequence: 'peu_frequent' }]), 'peu_frequents')
  assert.equal(bilanFrequences([{ frequence: 'indeterminee' }]), 'non_precisee')
  assert.equal(bilanFrequences([{ frequence: 'rare' }, { frequence: null }]), 'non_precisee')
  assert.equal(bilanFrequences([{ frequence: null }, { frequence: 'frequent' }]), 'frequents')
})

test('panne de base : l\'erreur remonte (rien de vide en cache) ; table absente : liste vide', async () => {
  const echec = (code: string): QueryFn => async () => { throw Object.assign(new Error('x'), { code }) }
  await assert.rejects(loadMatchIndex(echec('57P01')))
  assert.ok(await loadMatchIndex(echec('42P01')))
  // la panne survient sur la seule lecture des codes ATC
  const run: QueryFn = async <T>(sql: string) => {
    if (sql.includes('to_regclass')) return [{ ok: true, ref: true, carte: true }] as T[]
    if (sql.includes('dci_atc_mapping')) throw Object.assign(new Error('x'), { code: '08006' })
    return []
  }
  await assert.rejects(fetchInteractionsVers(run, 'METFORMINE', buildMatchIndex({ dcis: [], atc: [] })))
})

test('import IA : traduction arabe et « essentiel » ; arabe invalide ignoré sans perdre le fait', () => {
  const a = analyserImportIa(JSON.stringify({ faits: [
    { type: 'contre_indication', page: 3, libelle: 'Hépatite aiguë', libelle_ar: 'التهاب الكبد الحاد', essentiel: true },
    { type: 'conseil', page: 2, libelle: 'Agiter le flacon', libelle_ar: 'Agiter' },
  ] }))
  assert.deepEqual(a.faits.map(f => [f.libelle_ar, f.epingle]), [['التهاب الكبد الحاد', true], [null, false]])
  assert.deepEqual(a.erreurs, [])
  assert.deepEqual(a.avertissements.map(e => e.index), [1])
  assert.match(promptIa({ nom_commercial: 'X' }), /"libelle_ar"/)
  assert.match(promptIa({ nom_commercial: 'X' }), /"essentiel" : true pour 3 à 6 faits/)
})

test('rattachement : un ou des médicaments, ou une substance', () => {
  assert.deepEqual(validerRattachement({ mode: 'medicament', fiches: [{ n_enreg: '1', code: '' }, { n_enreg: '1', code: '' }] }), { mode: 'medicament', fiches: [{ n_enreg: '1', code: '' }] })
  assert.deepEqual(validerRattachement({ mode: 'substance', dcis: ['paracetamol'] }), { mode: 'substance', dcis: ['PARACETAMOL'] })
  assert.throws(() => validerRattachement({ mode: 'medicament', fiches: [] }), /au moins un médicament/)
  assert.throws(() => validerRattachement({ mode: 'substance', dcis: [] }), /au moins une substance/)
  assert.throws(() => validerRattachement({ mode: 'dci' }), /Rattachement invalide/)
})

test('traduction IA : prompt avec les identifiants, réponse contrôlée', () => {
  const p = promptTraductionAr({ nom_commercial: 'DOLIPRANE 1000MG', dcis: ['PARACETAMOL'] }, [
    { id: '12', type: 'dose', libelle: 'Max 3 g/j (3 cp)' }, { id: 13, type: 'grossesse', libelle: 'Grossesse : possible' },
  ])
  assert.match(p, /\{"id":12,"type":"dose","libelle":"Max 3 g\/j \(3 cp\)"\}/)
  assert.match(p, /« الحمل »/)
  const a = analyserTraductionsAr('```json\n' + JSON.stringify({ traductions: [
    { id: 12, libelle_ar: '3 غ يوميًا كحد أقصى (3 أقراص)' },
    { id: '13', libelle_ar: 'الحمل: ممكن' },
    { id: 12, libelle_ar: 'مكرر' },
    { id: 99, libelle_ar: 'غير معروف' },
    { id: 14, libelle_ar: 'Max 3 g' },
    { libelle_ar: 'بدون معرف' },
  ] }) + '\n```', [12, 13, 14])
  assert.deepEqual(a.traductions, [{ id: 12, libelle_ar: '3 غ يوميًا كحد أقصى (3 أقراص)' }, { id: 13, libelle_ar: 'الحمل: ممكن' }])
  assert.deepEqual(a.erreurs.map(e => [e.index, e.message]), [
    [2, 'Repère 12 traduit deux fois.'], [3, 'Repère 99 inconnu pour ce RCP.'], [4, 'Libellé arabe sans lettre arabe.'], [5, 'Identifiant manquant ou invalide.'],
  ])
  assert.throws(() => analyserTraductionsAr('{"faits": []}'), /tableau « traductions »/)
})

// ─── Avec la base ────────────────────────────────────────────

const URL_DB = process.env.TEST_DATABASE_URL
const skip = URL_DB ? false : 'TEST_DATABASE_URL non défini'
let pool: pg.Pool
const run: QueryFn = async <T>(sql: string, params?: unknown[]) => (await pool.query(sql, params as any[])).rows as T[]
const ID = (n: number) => `00000000-0000-4000-8000-0000000000${String(n).padStart(2, '0')}`
const PORTAL = (n: number) => `https://rcp.anpp.dz/storage/rcp-pdfs/x/${ID(n)}.pdf`
const ids: Record<string, number> = {}

before(async () => {
  if (!URL_DB) return
  process.env.DATABASE_URL = URL_DB
  pool = new pg.Pool({ connectionString: URL_DB })
  for (const f of ['26_rcp_anpp.sql', '27_rcp_faits.sql', '43_rcp_reference.sql', '44_rcp_carte.sql', '49_rcp_indications.sql', '50_cim11.sql']) {
    await pool.query(readFileSync(new URL(`../../sql/${f}`, import.meta.url), 'utf8'))
  }
  // sous-ensemble compatible de sql/01 si la base de test ne l'a pas
  await pool.query(`CREATE TABLE IF NOT EXISTS enregistrements (id SERIAL PRIMARY KEY, n_enreg TEXT NOT NULL, code TEXT, dci TEXT NOT NULL, nom_marque TEXT NOT NULL)`)
  for (const col of ['forme', 'dosage', 'labo']) await pool.query(`ALTER TABLE enregistrements ADD COLUMN IF NOT EXISTS ${col} TEXT`)
})
after(async () => {
  if (pool) await pool.query(`DELETE FROM enregistrements WHERE n_enreg LIKE 'TST/%'`).catch(() => {})
  await pool?.end()
})

beforeEach(async () => {
  if (!URL_DB) return
  await pool.query('TRUNCATE rcp_documents, rcp_fiches, rcp_dci, rcp_faits CASCADE')
  await pool.query(`UPDATE rcp_reglages SET actif = TRUE`)
  await pool.query(`DELETE FROM enregistrements WHERE n_enreg LIKE 'TST/%'`)
  for (const [k, n, code, dci, nom] of [
    ['anpp', 'TST/1', 'C1', 'METFORMINE', 'GLUMET'],
    ['sans', 'TST/2', '', ' metformine ', 'DIABEFORM'],
    ['autre', 'TST/3', 'C3', 'PARACETAMOL', 'DOLI'],
  ]) {
    ids[k] = (await pool.query(`INSERT INTO enregistrements (n_enreg, code, dci, nom_marque) VALUES ($1, $2, $3, $4) RETURNING id`, [n, code, dci, nom])).rows[0].id
  }
  // RCP ANPP rattaché à GLUMET
  await pool.query(`INSERT INTO rcp_documents (rcp_id, nom_commercial, pdf_url) VALUES ($1, 'GLUMET', $2)`, [ID(1), PORTAL(1)])
  await pool.query(`INSERT INTO rcp_fiches (rcp_id, n_enreg, code, statut) VALUES ($1, 'TST/1', 'C1', 'auto')`, [ID(1)])
  await pool.query(`INSERT INTO rcp_dci (rcp_id, dci) VALUES ($1, 'METFORMINE')`, [ID(1)])
})

async function addFait(n: number, o: { type: string; libelle: string; status?: string; feu?: string; gravite?: string; portee?: string }) {
  await pool.query(
    `INSERT INTO rcp_faits (rcp_id, type, section, page, libelle, gravite, feu, portee, cle, status, reviewed_by, reviewed_at)
     VALUES ($1, $2, '4.6', 2, $3, $4, $5, $6, $3, $7, $8, '2026-11-14')`,
    [ID(n), o.type, o.libelle, o.gravite ?? null, o.feu ?? null, o.portee ?? 'substance', o.status ?? 'publie', (o.status ?? 'publie') === 'publie' ? 'Dr X' : null],
  )
}

test('admin : un RCP de référence se crée avec ses substances, et ses faits entrent en brouillon', { skip }, async () => {
  const admin = await import('../../lib/rcp-admin.ts')
  const id = await admin.createReference({
    nom_commercial: 'GLUCOPHAGE 850 mg', source_type: 'ansm', pdf_url: 'https://base-donnees-publique.medicaments.gouv.fr/affichageDoc.php?specid=60234100&typedoc=R',
    source_url: 'https://base-donnees-publique.medicaments.gouv.fr/x', version_texte: '03/2025', dcis: ['metformine'], depose_par: 'Dr M',
  })
  const [doc] = (await pool.query('SELECT origine, source_type, depose_par FROM rcp_documents WHERE rcp_id = $1', [id])).rows
  assert.deepEqual(doc, { origine: 'reference', source_type: 'ansm', depose_par: 'Dr M' })
  assert.deepEqual((await pool.query('SELECT dci FROM rcp_dci WHERE rcp_id = $1', [id])).rows, [{ dci: 'METFORMINE' }])
  await assert.rejects(admin.createReference({ nom_commercial: 'Y', source_type: 'ansm', pdf_url: 'https://base-donnees-publique.medicaments.gouv.fr/affichageDoc.php?specid=60234100&typedoc=R', dcis: ['A'], depose_par: 'M' }), /Produit|déjà/)

  const fid = await admin.addFait(id, { type: 'conduite', page: 4, libelle: 'Pas d\'effet', feu: 'vert' })
  const [f] = (await pool.query('SELECT status, section, feu, portee FROM rcp_faits WHERE id = $1', [fid])).rows
  assert.deepEqual(f, { status: 'brouillon', section: '4.7', feu: 'vert', portee: 'substance' })
  await assert.rejects(admin.addFait(id, { type: 'conduite', page: 4, libelle: 'Pas d’effet', feu: 'vert' }), /existe déjà/)
  await assert.rejects(admin.addFait(id, { type: 'conduite', page: 0, libelle: 'x' }), /Page/)
  await admin.updateFait(fid, { feu: 'orange' })
  await assert.rejects(admin.updateFait(fid, { feu: 'bleu' }), /Feu invalide/)
  assert.equal((await pool.query('SELECT feu FROM rcp_faits WHERE id = $1', [fid])).rows[0].feu, 'orange')
  const docs = await admin.listDocuments(true, true)
  assert.deepEqual(docs.map(d => [d.origine, d.dcis]), [['reference', ['METFORMINE']], ['anpp', ['METFORMINE']]])
})

test('fiche : le RCP ANPP passe d\'abord ; à défaut, le RCP de référence de la substance', { skip }, async () => {
  await pool.query(
    `INSERT INTO rcp_documents (rcp_id, nom_commercial, pdf_url, origine, source_type) VALUES ($1, 'GLUCOPHAGE', 'https://x.fr/g.pdf', 'reference', 'ansm')`, [ID(2)])
  await pool.query(`INSERT INTO rcp_dci (rcp_id, dci) VALUES ($1, 'METFORMINE')`, [ID(2)])
  await addFait(2, { type: 'grossesse', libelle: 'Grossesse', gravite: 'deconseillee' })
  await addFait(2, { type: 'effet', libelle: 'Excipient lactose', portee: 'produit' })
  await addFait(2, { type: 'conseil', libelle: 'Brouillon', status: 'brouillon' })

  const anpp = await fetchRcpForFiche(run, 'TST/1', 'C1', 'METFORMINE')
  assert.deepEqual(anpp.map(r => [r.nom_commercial, r.origine, r.rattachement]), [['GLUMET', 'anpp', 'fiche']])

  const ref = await fetchRcpForFiche(run, 'TST/2', '', ' metformine')
  assert.deepEqual(ref.map(r => [r.nom_commercial, r.origine, r.rattachement, r.source_type]), [['GLUCOPHAGE', 'reference', 'dci', 'ansm']])
  // portée « produit » écartée hors des fiches rattachées ; brouillon jamais affiché
  assert.deepEqual(ref[0].faits.map(f => f.libelle), ['Grossesse'])
  assert.deepEqual(ref[0].relecture, { par: 'Dr X', le: '2026-11-14' })

  assert.deepEqual(await fetchRcpForFiche(run, 'TST/2', '', null), [])           // sans DCI, pas de repli
  assert.deepEqual(await fetchRcpForFiche(run, 'TST/3', 'C3', 'PARACETAMOL'), []) // autre substance

  // retiré : plus rien ; interrupteur « liens » : plus rien non plus
  await pool.query('UPDATE rcp_documents SET retire = TRUE WHERE rcp_id = $1', [ID(2)])
  assert.deepEqual(await fetchRcpForFiche(run, 'TST/2', '', 'METFORMINE'), [])
})

test('portée restreinte : le RCP de référence ne vaut que pour ses fiches, faits « produit » compris', { skip }, async () => {
  await pool.query(
    `INSERT INTO rcp_documents (rcp_id, nom_commercial, pdf_url, origine, source_type) VALUES ($1, 'GLUCOPHAGE XR', 'https://x.fr/xr.pdf', 'reference', 'ema')`, [ID(3)])
  await pool.query(`INSERT INTO rcp_dci (rcp_id, dci) VALUES ($1, 'METFORMINE')`, [ID(3)])
  await pool.query(`INSERT INTO rcp_fiches (rcp_id, n_enreg, code, statut) VALUES ($1, 'TST/2', '', 'confirme')`, [ID(3)])
  await addFait(3, { type: 'conseil', libelle: 'Ne pas écraser', portee: 'produit' })
  const out = await fetchRcpForFiche(run, 'TST/2', '', 'METFORMINE')
  assert.deepEqual(out.map(r => [r.nom_commercial, r.rattachement]), [['GLUCOPHAGE XR', 'fiche']])
  assert.deepEqual(out[0].faits.map(f => f.libelle), ['Ne pas écraser'])
})

test('pastilles de recherche : RCP de la fiche, sinon de la substance, avec les feux publiés', { skip }, async () => {
  await addFait(1, { type: 'grossesse', libelle: 'Grossesse', gravite: 'contre_indiquee' })
  await pool.query(
    `INSERT INTO rcp_documents (rcp_id, nom_commercial, pdf_url, origine, source_type) VALUES ($1, 'GLUCOPHAGE', 'https://x.fr/g.pdf', 'reference', 'ansm')`, [ID(2)])
  await pool.query(`INSERT INTO rcp_dci (rcp_id, dci) VALUES ($1, 'METFORMINE')`, [ID(2)])
  await addFait(2, { type: 'rein', libelle: 'DFG < 30 : CI', feu: 'rouge' })
  await addFait(2, { type: 'conduite', libelle: 'Pas d\'effet', feu: 'vert' })

  const b = await fetchRcpBadges(run, [ids.anpp, ids.sans, ids.autre, -1])
  assert.deepEqual(b[ids.anpp], { origine: 'anpp', feux: [{ cle: 'grossesse', feu: 'rouge' }] })
  assert.deepEqual(b[ids.sans], { origine: 'reference', feux: [{ cle: 'conduite', feu: 'vert' }, { cle: 'rein', feu: 'rouge' }] })
  assert.equal(b[ids.autre], undefined)

  await pool.query(`UPDATE rcp_reglages SET actif = FALSE WHERE cle = 'faits'`)
  assert.deepEqual((await fetchRcpBadges(run, [ids.sans]))[ids.sans], { origine: 'reference', feux: [] })
  await pool.query(`UPDATE rcp_reglages SET actif = FALSE WHERE cle = 'liens'`)
  assert.deepEqual(await fetchRcpBadges(run, [ids.anpp, ids.sans]), {})
})

test('admin : import IA en brouillon, sans doublon au ré-import', { skip }, async () => {
  const admin = await import('../../lib/rcp-admin.ts')
  const json = JSON.stringify({ faits: [
    { type: 'dose', page: 1, libelle: '1,5 mg/kg par prise', population: 'enfant', citation: 'phrase' },
    { type: 'conduite', page: 3, libelle: 'Pas d\'effet', feu: 'vert' },
    { type: 'inconnu', page: 1, libelle: 'x' },
  ] })
  assert.deepEqual(await admin.importFaitsIa(ID(1), json), { ajoutes: 2, doublons: 0, erreurs: [{ index: 2, libelle: 'x', message: 'Type invalide.' }], avertissements: [], rejetes_auto: 0 })
  const r2 = await admin.importFaitsIa(ID(1), json)
  assert.deepEqual([r2.ajoutes, r2.doublons], [0, 2])
  const rows = (await pool.query(`SELECT type, status, contexte, feu FROM rcp_faits ORDER BY id`)).rows
  assert.deepEqual(rows, [
    { type: 'dose', status: 'brouillon', contexte: 'phrase', feu: null },
    { type: 'conduite', status: 'brouillon', contexte: null, feu: 'vert' },
  ])
  await assert.rejects(admin.importFaitsIa(ID(9), json), /introuvable/)
  await assert.rejects(admin.importFaitsIa(ID(1), '{"faits":[{"type":"x"}]}'), /Aucun fait valide/)
})

test('admin : identifiant en texte (BIGSERIAL renvoyé par pg) et actions groupées sur un seul RCP', { skip }, async () => {
  const admin = await import('../../lib/rcp-admin.ts')
  assert.equal(admin.idFait('42'), 42)
  assert.equal(admin.idFait(42), 42)
  for (const bad of ['4.2', '-1', '0', 'abc', '', null, 1.5]) assert.equal(admin.idFait(bad), null, String(bad))

  await pool.query(`INSERT INTO rcp_documents (rcp_id, nom_commercial, pdf_url) VALUES ($1, 'AUTRE', $2)`, [ID(5), PORTAL(5)])
  for (const [n, lib] of [[1, 'A'], [1, 'B'], [1, 'C'], [5, 'D']] as const) await addFait(n, { type: 'conseil', libelle: lib, status: 'brouillon' })
  const ids = (await pool.query(`SELECT id, libelle FROM rcp_faits ORDER BY libelle`)).rows
  const [a, b, , d] = ids.map(r => r.id)  // texte, comme dans l'admin
  assert.equal(typeof a, 'string')

  await assert.rejects(admin.updateFaitsMasse(ID(1), [a, b], 'publie', ' '), /relecteur/)
  await assert.rejects(admin.updateFaitsMasse(ID(1), [], 'publie', 'Dr X'), /Sélection invalide/)
  await assert.rejects(admin.updateFaitsMasse(ID(1), ['x'], 'publie', 'Dr X'), /Sélection invalide/)
  await assert.rejects(admin.updateFaitsMasse(ID(1), [a], 'nimporte', 'Dr X'), /Statut invalide/)
  // le fait D appartient à un autre RCP : il n'est pas touché
  assert.equal(await admin.updateFaitsMasse(ID(1), [a, b, d], 'publie', 'Dr X'), 2)
  assert.equal(await admin.updateFaitsMasse(ID(1), [b], 'brouillon', ''), 1)
  assert.deepEqual((await pool.query(`SELECT libelle, status, reviewed_by FROM rcp_faits ORDER BY libelle`)).rows.map(r => `${r.libelle}:${r.status}:${r.reviewed_by}`),
    ['A:publie:Dr X', 'B:brouillon:null', 'C:brouillon:null', 'D:brouillon:null'])
  // publication d'un fait seul avec l'identifiant en texte, comme le bouton « Publier »
  await admin.updateFait(admin.idFait(ids[2].id)!, { status: 'publie', reviewed_by: 'Dr X' })
  assert.equal((await pool.query(`SELECT status FROM rcp_faits WHERE libelle = 'C'`)).rows[0].status, 'publie')
})

test('admin : import IA avec arabe et épinglage, anciens faits automatiques rejetés', { skip }, async () => {
  const admin = await import('../../lib/rcp-admin.ts')
  await addFait(1, { type: 'dose', libelle: '0 mg par jour' })                       // fait d'un script (clé sans « manuel| »)
  await addFait(1, { type: 'dose', libelle: '3 ml par jour', status: 'brouillon' })
  // indications seules : les doses des scripts restent, même si le rejet est demandé
  const seules = await admin.importFaitsIa(ID(1), JSON.stringify({ faits: [{ type: 'indication', page: 1, libelle: 'Fièvre' }] }), { carte: true, rejeterAuto: true })
  assert.deepEqual([seules.ajoutes, seules.rejetes_auto], [1, 0])
  await pool.query(`DELETE FROM rcp_faits WHERE type = 'indication'`)
  const json = JSON.stringify({ faits: [{ type: 'contre_indication', page: 3, libelle: 'Hépatite aiguë', libelle_ar: 'التهاب الكبد الحاد', essentiel: true }] })
  const r = await admin.importFaitsIa(ID(1), json, { carte: true, rejeterAuto: true })
  assert.deepEqual([r.ajoutes, r.rejetes_auto], [1, 2])
  assert.deepEqual((await pool.query(`SELECT libelle, status, epingle, libelle_ar FROM rcp_faits ORDER BY id`)).rows.map(x => [x.libelle, x.status, x.epingle, x.libelle_ar]), [
    ['0 mg par jour', 'rejete', false, null], ['3 ml par jour', 'rejete', false, null], ['Hépatite aiguë', 'brouillon', true, 'التهاب الكبد الحاد'],
  ])
  const faits = await admin.listFaits(ID(1), true, true)
  assert.deepEqual(faits.map(f => f.auto), [true, true, false])
  const id = admin.idFait(faits[2].id)!
  await admin.updateFait(id, { epingle: false, libelle_ar: 'التهاب كبد حاد' })
  await assert.rejects(admin.updateFait(id, { libelle_ar: 'texte' }), /sans lettre arabe/)
  await assert.rejects(admin.updateFait(id, { epingle: 'oui' }), /Épinglage invalide/)
  await admin.updateFait(id, { status: 'publie', reviewed_by: 'Dr X' })
  const [doc] = await fetchRcpForFiche(run, 'TST/1', 'C1', 'METFORMINE')
  assert.deepEqual(doc.faits.map(f => [f.libelle, f.libelle_ar, f.epingle]), [['Hépatite aiguë', 'التهاب كبد حاد', false]])
})

test('admin : RCP créé sur un médicament (DCI déduite), puis basculé sur la substance et retour', { skip }, async () => {
  const admin = await import('../../lib/rcp-admin.ts')
  // recherche d'un médicament : nom commercial, DCI ou numéro d'enregistrement
  assert.deepEqual((await admin.searchMedicaments('diabe')).map(m => [m.nom_marque, m.n_enreg, m.dci]), [['DIABEFORM', 'TST/2', 'METFORMINE']])
  assert.ok((await admin.searchMedicaments('TST/')).length >= 3)
  assert.deepEqual(await admin.searchMedicaments('d'), [])

  const id = await admin.createReference({
    nom_commercial: 'DIABEFORM 1000', source_type: 'ansm', pdf_url: 'https://x.fr/d.pdf', depose_par: 'Dr M',
    fiches: [{ n_enreg: 'TST/2', code: '' }],
  })
  let r = await admin.getRattachement(id, true)
  assert.deepEqual([r.origine, r.mode, r.fiches.map(f => f.nom_marque), r.dcis], ['reference', 'medicament', ['DIABEFORM'], ['METFORMINE']])
  assert.deepEqual((await fetchRcpForFiche(run, 'TST/2', '', 'METFORMINE')).map(d => d.rattachement), ['fiche'])

  // vers la substance : la fiche passe en « rejeté », le RCP vaut pour toute la DCI
  r = await admin.setRattachement(id, { mode: 'substance', dcis: ['paracetamol'] }, true)
  assert.deepEqual([r.mode, r.fiches.length, r.dcis], ['substance', 0, ['PARACETAMOL']])
  assert.deepEqual((await pool.query(`SELECT statut FROM rcp_fiches WHERE rcp_id = $1`, [id])).rows, [{ statut: 'rejete' }])
  assert.deepEqual((await fetchRcpForFiche(run, 'TST/3', 'C3', 'PARACETAMOL')).map(d => [d.nom_commercial, d.rattachement]), [['DIABEFORM 1000', 'dci']])

  // retour sur deux médicaments : la fiche rejetée est reconfirmée, les substances suivent
  r = await admin.setRattachement(id, { mode: 'medicament', fiches: [{ n_enreg: 'TST/2', code: '' }, { n_enreg: 'TST/3', code: 'C3' }] }, true)
  assert.deepEqual([r.mode, r.fiches.map(f => f.nom_marque).sort(), r.dcis], ['medicament', ['DIABEFORM', 'DOLI'], ['METFORMINE', 'PARACETAMOL']])
  r = await admin.setRattachement(id, { mode: 'medicament', fiches: [{ n_enreg: 'TST/3', code: 'C3' }] }, true)
  assert.deepEqual([r.fiches.map(f => f.nom_marque), r.dcis], [['DOLI'], ['PARACETAMOL']])

  // un RCP de l'ANPP ne peut pas valoir pour toute une substance
  await assert.rejects(admin.setRattachement(ID(1), { mode: 'substance', dcis: ['METFORMINE'] }, true), /RCP de l'ANPP/)
  r = await admin.setRattachement(ID(1), { mode: 'medicament', fiches: [{ n_enreg: 'TST/1', code: 'C1' }, { n_enreg: 'TST/2', code: '' }] }, true)
  assert.deepEqual([r.origine, r.fiches.length, r.dcis], ['anpp', 2, ['METFORMINE']])
  await assert.rejects(admin.getRattachement(ID(9), true), /introuvable/)
})

test('admin : traductions arabes appliquées aux seuls faits du RCP, statut inchangé', { skip }, async () => {
  const admin = await import('../../lib/rcp-admin.ts')
  await pool.query(`INSERT INTO rcp_documents (rcp_id, nom_commercial, pdf_url) VALUES ($1, 'AUTRE', $2)`, [ID(6), PORTAL(6)])
  await addFait(1, { type: 'conseil', libelle: 'Au repas' })
  await addFait(1, { type: 'conseil', libelle: 'Pas d\'alcool', status: 'brouillon' })
  await addFait(6, { type: 'conseil', libelle: 'Autre RCP' })
  const ids = (await pool.query(`SELECT id, libelle FROM rcp_faits ORDER BY id`)).rows.map(r => Number(r.id))
  const json = JSON.stringify({ traductions: [
    { id: ids[0], libelle_ar: 'مع الأكل' }, { id: ids[1], libelle_ar: 'بدون كحول' }, { id: ids[2], libelle_ar: 'نشرة أخرى' },
  ] })
  const r = await admin.appliquerTraductionsAr(ID(1), json)
  assert.equal(r.traduits, 2)
  assert.deepEqual(r.erreurs.map(e => e.message), [`Repère ${ids[2]} inconnu pour ce RCP.`])
  assert.deepEqual((await pool.query(`SELECT libelle_ar, status FROM rcp_faits ORDER BY id`)).rows, [
    { libelle_ar: 'مع الأكل', status: 'publie' }, { libelle_ar: 'بدون كحول', status: 'brouillon' }, { libelle_ar: null, status: 'publie' },
  ])
  await assert.rejects(admin.appliquerTraductionsAr(ID(1), '{"traductions":[{"id":1,"libelle_ar":"x"}]}'), /Aucune traduction valide/)
  await assert.rejects(admin.appliquerTraductionsAr(ID(9), json), /Aucun fait/)
})

test('sql/27 rejoué après sql/43 ne restreint pas les types de faits', { skip }, async () => {
  await addFait(1, { type: 'conseil', libelle: 'Au repas' })
  await pool.query(readFileSync(new URL('../../sql/27_rcp_faits.sql', import.meta.url), 'utf8'))
  await pool.query(readFileSync(new URL('../../sql/43_rcp_reference.sql', import.meta.url), 'utf8'))
  await addFait(1, { type: 'effet', libelle: 'Nausées' })
  assert.equal((await pool.query('SELECT count(*)::int AS n FROM rcp_faits')).rows[0].n, 2)
})

test('indications en base : affichées sur les fiches rattachées, pas sur toute la substance', { skip }, async () => {
  const admin = await import('../../lib/rcp-admin.ts')
  const base = { nom_commercial: 'REF', source_type: 'ansm', depose_par: 'TM' }
  const parFiche = await admin.createReference({ ...base, pdf_url: 'https://example.fr/a.pdf', fiches: [{ n_enreg: 'TST/2', code: '' }] })
  const parDci = await admin.createReference({ ...base, pdf_url: 'https://example.fr/b.pdf', dcis: ['PARACETAMOL'] })
  for (const id of [parFiche, parDci]) {
    await admin.addFait(id, { type: 'indication', page: 1, libelle: 'Diabète de type 2', population: 'adulte' }, true)
    await admin.addFait(id, { type: 'contre_indication', page: 2, libelle: 'Acidose' }, true)
  }
  assert.equal((await fetchRcpForFiche(run, 'TST/2', '', 'METFORMINE'))[0].faits.length, 0) // brouillons
  await pool.query(`UPDATE rcp_faits SET status = 'publie', reviewed_by = 'TM'`)
  const types = async (n: string, c: string, d: string) => (await fetchRcpForFiche(run, n, c, d))[0].faits.map(f => f.type)
  assert.deepEqual(await types('TST/2', '', 'METFORMINE'), ['indication', 'contre_indication'])
  assert.deepEqual(await types('TST/3', 'C3', 'PARACETAMOL'), ['contre_indication'])
})

test('sans sql/49 : l\'import garde le reste ; rejouer sql/43 après sql/49 ne retire rien', { skip }, async () => {
  const admin = await import('../../lib/rcp-admin.ts')
  const sql = (f: string) => readFileSync(new URL(`../../sql/${f}`, import.meta.url), 'utf8')
  const id = await admin.createReference({ nom_commercial: 'REF', source_type: 'ansm', depose_par: 'TM', pdf_url: 'https://example.fr/c.pdf', dcis: ['PARACETAMOL'] })
  const ind = { type: 'indication', page: 1, libelle: 'Fièvre' }
  const json = JSON.stringify({ faits: [ind, { type: 'conseil', page: 1, libelle: 'Au repas' }] })
  await pool.query('ALTER TABLE rcp_faits DROP CONSTRAINT rcp_faits_type_check')
  await pool.query(sql('43_rcp_reference.sql'))
  try {
    assert.equal((await admin.tablesState()).indications, false)
    const r = await admin.importFaitsIa(id, json, { carte: true })
    assert.equal(r.ajoutes, 1)
    assert.match(r.erreurs[0].message, /sql\/49/)
    await assert.rejects(admin.addFait(id, ind, true), /sql\/49/)
  } finally {
    await pool.query(sql('49_rcp_indications.sql'))
  }
  await pool.query(sql('43_rcp_reference.sql'))
  assert.equal((await admin.tablesState()).indications, true)
  assert.equal((await admin.importFaitsIa(id, json, { carte: true })).ajoutes, 1)
})
