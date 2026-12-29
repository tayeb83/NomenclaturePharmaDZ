/**
 * Publications Facebook : liens tracés, hashtags, composition, aperçu mobile,
 * garde-fous de la rédaction assistée.
 *   npm run test:social
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  accrocheDe, apercuFacebook, contientLien, composeMessageAvecLien, controlerVariante, engagement,
  hashtagTheme, hashtagsPour, lienTrace, nombresDe, nombresNonSources, normalizeLien,
} from '../../lib/social-core.ts'
import { PROMO_OUTILS, datesPromo } from '../../lib/social-promo-outils.ts'

const BASE = 'https://www.dzair-pharma.net'

test('lien : domaine courant, chemin et query conservés', () => {
  assert.equal(normalizeLien('https://ancien-domaine.com/retraits?x=1', BASE), `${BASE}/retraits?x=1`)
  assert.equal(normalizeLien('classes-therapeutiques/N06A', BASE), `${BASE}/classes-therapeutiques/N06A`)
  assert.equal(normalizeLien(null, BASE), null)
})

test('lien tracé : UTM ajoutés, existants respectés', () => {
  const u = new URL(lienTrace('/classes-therapeutiques/A10B', { rubrique: 'classe', postId: 42 }, BASE)!)
  assert.equal(u.pathname, '/classes-therapeutiques/A10B')
  assert.equal(u.searchParams.get('utm_source'), 'facebook')
  assert.equal(u.searchParams.get('utm_medium'), 'social')
  assert.equal(u.searchParams.get('utm_campaign'), 'fb_classe')
  assert.equal(u.searchParams.get('utm_content'), 'post_42')
  const v = new URL(lienTrace(`${BASE}/?utm_source=newsletter`, {}, BASE)!)
  assert.equal(v.searchParams.get('utm_source'), 'newsletter')
  assert.equal(v.searchParams.get('utm_content'), null)
})

test('hashtags : courts et lisibles, thème seulement s’il est simple', () => {
  assert.equal(hashtagTheme('Antidiabétiques'), 'Antidiabétiques')
  assert.equal(hashtagTheme('antibactériens systémiques'), null) // 25 caractères : trop long
  assert.equal(hashtagTheme('Antibiotiques'), 'Antibiotiques')
  assert.equal(hashtagTheme('Médicaments agissant sur le système rénine-angiotensine'), null)
  assert.equal(hashtagsPour('retrait'), '#Pharmacovigilance #Pharmacie #Algérie #DwaDZ')
  const tags = hashtagsPour('classe', 'Antidiabétiques').split(' ')
  assert.ok(tags.length <= 5)
  assert.equal(tags[1], '#Antidiabétiques')
})

test('composition : lien avant le paragraphe de hashtags', () => {
  const corps = 'Accroche\n\nLa suite :\n\n#Pharmacie #DwaDZ'
  assert.equal(composeMessageAvecLien(corps, 'L'), 'Accroche\n\nLa suite :\nL\n\n#Pharmacie #DwaDZ')
  assert.equal(composeMessageAvecLien('Sans hashtags', 'L'), 'Sans hashtags\nL')
  assert.equal(composeMessageAvecLien(corps, null), corps)
})

test('aperçu mobile : coupe à ~125 caractères ou 3 lignes', () => {
  const court = 'Une ligne courte'
  assert.deepEqual(apercuFacebook(court), { visible: court, tronque: false })
  const long = 'mot '.repeat(60)
  const a = apercuFacebook(long)
  assert.ok(a.tronque && a.visible.length <= 125)
  assert.ok(apercuFacebook('a\nb\nc\nd').tronque)
  assert.equal(accrocheDe('\n\n  Première ligne  \nseconde'), 'Première ligne')
})

test('nombres : séparateurs de milliers et décimales normalisés', () => {
  assert.deepEqual(nombresDe('1\u00a0234 médicaments, 45 %, 3,5 mg'), ['1234', '45', '3.5'])
  assert.deepEqual(nombresDe('12 345 et 12.345'), ['12345'])
})

test('garde-fou : chiffres inventés, lien en dur, accroche longue', () => {
  const faits = JSON.stringify({ stats: [{ value: '1\u00a0234' }, { value: '37%' }], code: 'N06A' })
  assert.deepEqual(nombresNonSources('Plus de 1 234 médicaments, soit 37 % (N06A)', faits), [])
  assert.deepEqual(nombresNonSources('Près de 1 500 médicaments, 3 conseils', faits), ['1500'])
  const alertes = controlerVariante('Voir www.dzair-pharma.net\n\n#DwaDZ', faits)
  assert.ok(alertes.some((a) => /lien/.test(a)))
  assert.ok(controlerVariante('x'.repeat(140), faits).some((a) => /Accroche/.test(a)))
  assert.deepEqual(controlerVariante('Une accroche claire\n\n#DwaDZ', faits), [])
})

test('engagement : commentaires et partages pèsent plus', () => {
  assert.equal(engagement({ reactions: 10, commentaires: 2, partages: 1 }), 17)
  assert.equal(engagement(null), 0)
})

test('campagne des outils : accroche lisible sur mobile, sans lien en dur, sujets distincts, lien tracé', () => {
  assert.equal(new Set(PROMO_OUTILS.map(p => p.dedupKey)).size, PROMO_OUTILS.length)
  for (const p of PROMO_OUTILS) {
    assert.ok(accrocheDe(p.corps).length <= 125, p.titre)
    assert.equal(contientLien(p.corps), false, p.titre)
    assert.match(composeMessageAvecLien(p.corps, 'LIEN'), /LIEN\n\n#/, p.titre)
  }
  const quiz = new URL(lienTrace(PROMO_OUTILS[1].lien, { rubrique: 'nouveaute', postId: 3 }, BASE)!)
  assert.deepEqual(quiz.searchParams.getAll('m'), ['CLARITHROMYCINE', 'SIMVASTATINE'])
  assert.equal(quiz.searchParams.get('utm_source'), 'facebook')
})

test('campagne des outils : un post tous les deux jours dès demain, avant le cron de 8 h UTC', () => {
  assert.deepEqual(datesPromo(2, new Date('2026-12-30T22:00:00Z')).map(d => d.toISOString()), ['2026-12-31T07:00:00.000Z', '2027-01-02T07:00:00.000Z'])
})
