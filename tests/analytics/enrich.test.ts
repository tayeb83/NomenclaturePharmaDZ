/**
 * Enrichissement anonyme des pages vues (lib/analytics-enrich.ts).
 *   node --test tests/analytics/enrich.test.ts
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { algiersDay, clientIp, normalizeCountry, normalizeSource, normalizeWilaya, parseUserAgent, visitorHash } from '../../lib/analytics-enrich.ts'

const ANDROID_CHROME = 'Mozilla/5.0 (Linux; Android 14; SM-A546B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36'
const IPHONE_SAFARI = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1'
const WIN_EDGE = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36 Edg/126.0.0.0'
const ANDROID_TABLET = 'Mozilla/5.0 (Linux; Android 13; SM-X200) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36'
const FB_IAB = 'Mozilla/5.0 (Linux; Android 14; RMX3710) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0 Mobile Safari/537.36 [FB_IAB/FB4A;FBAV/470.0.0.40.80;]'

test('user-agent : appareil, navigateur et système', () => {
  assert.deepEqual(parseUserAgent(ANDROID_CHROME), { device: 'mobile', browser: 'Chrome', os: 'Android', bot: false })
  assert.deepEqual(parseUserAgent(IPHONE_SAFARI), { device: 'mobile', browser: 'Safari', os: 'iOS', bot: false })
  assert.deepEqual(parseUserAgent(WIN_EDGE), { device: 'ordinateur', browser: 'Edge', os: 'Windows', bot: false })
  assert.equal(parseUserAgent(ANDROID_TABLET).device, 'tablette')
  assert.equal(parseUserAgent(FB_IAB).browser, 'Facebook (in-app)')
})

test('user-agent : robots et UA vide exclus', () => {
  for (const ua of ['', 'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)',
    'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/120.0 Safari/537.36',
    'facebookexternalhit/1.1', 'Chrome-Lighthouse']) {
    assert.equal(parseUserAgent(ua).bot, true, ua)
  }
})

test('source : moteurs et réseaux regroupés, navigation interne ignorée', () => {
  assert.equal(normalizeSource('https://www.google.com/', 'www.dzair-pharma.net'), 'Google')
  assert.equal(normalizeSource('https://www.google.dz/', 'www.dzair-pharma.net'), 'Google')
  assert.equal(normalizeSource('https://l.facebook.com/l.php?u=x', 'www.dzair-pharma.net'), 'Facebook')
  assert.equal(normalizeSource('https://m.facebook.com/', null), 'Facebook')
  assert.equal(normalizeSource('android-app://com.google.android.googlequicksearchbox/', null), 'Google')
  assert.equal(normalizeSource('https://chatgpt.com/', null), 'ChatGPT')
  assert.equal(normalizeSource('https://www.dzair-pharma.net/recherche', 'www.dzair-pharma.net'), null)
  assert.equal(normalizeSource('https://dzair-pharma.net/', 'www.dzair-pharma.net'), null)
  assert.equal(normalizeSource('', null), 'Direct')
  assert.equal(normalizeSource(null, null), 'Direct')
  assert.equal(normalizeSource('https://www.vidal.fr/x', null), 'vidal.fr')
  // Ouvertures de l'appli : libellé d'origine, pas une URL
  assert.equal(normalizeSource('pwa-installee', null), null)
})

test('empreinte : stable dans la journée, différente le lendemain, sans IP en clair', () => {
  const a = visitorHash('41.100.1.2', ANDROID_CHROME, 's3cret', '2026-12-11')
  assert.equal(a, visitorHash('41.100.1.2', ANDROID_CHROME, 's3cret', '2026-12-11'))
  assert.notEqual(a, visitorHash('41.100.1.2', ANDROID_CHROME, 's3cret', '2026-12-12'))
  assert.notEqual(a, visitorHash('41.100.1.3', ANDROID_CHROME, 's3cret', '2026-12-11'))
  assert.equal(a.length, 22)
  assert.doesNotMatch(a, /41\.100/)
})

test('jour algérien : bascule à minuit heure d’Alger (UTC+1)', () => {
  assert.equal(algiersDay(new Date('2026-12-11T22:59:00Z')), '2026-12-11')
  assert.equal(algiersDay(new Date('2026-12-11T23:00:00Z')), '2026-12-12')
})

test('IP client et pays', () => {
  assert.equal(clientIp('41.1.1.1, 10.0.0.1', null), '41.1.1.1')
  assert.equal(clientIp(null, '41.2.2.2'), '41.2.2.2')
  assert.equal(normalizeCountry('dz'), 'DZ')
  assert.equal(normalizeCountry('XX'), null)
  assert.equal(normalizeCountry(undefined), null)
})

test('wilaya : code 01-58 pour l’Algérie seulement, rien d’autre', () => {
  assert.equal(normalizeWilaya('DZ', '16'), '16')
  assert.equal(normalizeWilaya('DZ', 'DZ-31'), '31')
  assert.equal(normalizeWilaya('DZ', '9'), '09')
  assert.equal(normalizeWilaya('DZ', '58'), '58')
  assert.equal(normalizeWilaya('DZ', '99'), null)
  assert.equal(normalizeWilaya('DZ', ''), null)
  assert.equal(normalizeWilaya('DZ', null), null)
  assert.equal(normalizeWilaya('FR', '75'), null)
  assert.equal(normalizeWilaya(null, '16'), null)
})
