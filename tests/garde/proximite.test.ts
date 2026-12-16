/**
 * Calculs des pages de garde : dates à Alger, distances, classement « autour de moi ».
 *   node --test tests/garde/proximite.test.ts
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  addDaysStr, algiersDateStr, coarsen, formatDistance, haversineKm, isFriday, isInAlgeria,
  mapsHref, nextFridayAfter, rankAroundMe,
} from '../../lib/garde-proximite.ts'

test('date à Alger : 23h30 UTC le 15 est déjà le 16 à Alger (UTC+1)', () => {
  assert.equal(algiersDateStr(new Date('2026-12-15T23:30:00Z')), '2026-12-16')
  assert.equal(algiersDateStr(new Date('2026-12-15T22:30:00Z')), '2026-12-15')
})

test('vendredi à venir, et le suivant quand on est vendredi', () => {
  assert.equal(nextFridayAfter('2026-12-16'), '2026-12-18') // mercredi
  assert.equal(nextFridayAfter('2026-12-18'), '2026-12-25') // vendredi
  assert.equal(nextFridayAfter('2026-12-19'), '2026-12-25') // samedi
  assert.equal(nextFridayAfter('2026-12-31'), '2027-01-01') // passage d'année
  assert.ok(isFriday('2026-12-18'))
  assert.ok(!isFriday('2026-12-17'))
  assert.equal(addDaysStr('2026-03-01', -1), '2026-02-28')
})

test('distances : Alger centre → Oran ≈ 350 km, affichage FR et AR', () => {
  const km = haversineKm({ lat: 36.7538, lng: 3.0588 }, { lat: 35.6971, lng: -0.6308 })
  assert.ok(km > 340 && km < 360, String(km))
  assert.equal(formatDistance(0.85, 'fr'), '850 m')
  assert.equal(formatDistance(2.84, 'fr'), '2,8 km')
  assert.equal(formatDistance(2.84, 'ar'), '2.8 كم')
  assert.equal(formatDistance(23.4, 'fr'), '23 km')
})

test('position : contrôle Algérie et arrondi à ~100 m', () => {
  assert.ok(isInAlgeria({ lat: 36.75, lng: 3.06 }))
  assert.ok(!isInAlgeria({ lat: 48.85, lng: 2.35 })) // Paris
  assert.ok(!isInAlgeria({ lat: NaN, lng: 3 }))
  assert.deepEqual(coarsen({ lat: 36.753812, lng: 3.058821 }), { lat: 36.754, lng: 3.059 })
})

const home = { lat: 36.72, lng: 3.18 }
const shift = (id: string, lat: number | null, lng: number | null, starts: string, ends: string, day = '2026-12-16', pharmacy_id = id) =>
  ({ id, pharmacy_id, lat, lng, starts_at: starts, ends_at: ends, duty_day: day })

test('autour de moi : gardes ouvertes d’abord, triées par distance, sans doublon de pharmacie', () => {
  const now = new Date('2026-12-16T21:00:00Z') // 22:00 à Alger
  const night = ['2026-12-16T19:00:00Z', '2026-12-17T07:00:00Z'] as const
  const rows = [
    shift('loin', 36.80, 3.30, ...night),
    shift('proche', 36.721, 3.181, ...night),
    shift('sans-gps', null, null, ...night),
    shift('fermee', 36.7201, 3.1801, '2026-12-16T07:00:00Z', '2026-12-16T18:00:00Z'),
    shift('proche-bis', 36.721, 3.181, ...night, '2026-12-16', 'proche'),
  ]
  const r = rankAroundMe(rows, home, now)
  assert.equal(r.status, 'open')
  assert.deepEqual(r.items.map(i => i.shift.id), ['proche', 'loin'])
})

test('autour de moi : rien d’ouvert → prochaines gardes du jour ; trop loin → aucune', () => {
  const now = new Date('2026-12-16T10:00:00Z')
  const rows = [shift('soir', 36.721, 3.181, '2026-12-16T19:00:00Z', '2026-12-17T07:00:00Z')]
  assert.equal(rankAroundMe(rows, home, now).status, 'upcoming')
  assert.equal(rankAroundMe(rows, { lat: 35.69, lng: -0.63 }, now, { maxKm: 60 }).status, 'none')
})

test('itinéraire : coordonnées si connues, sinon nom et adresse', () => {
  assert.equal(mapsHref({ lat: 36.7, lng: 3.1 }), 'https://www.google.com/maps/dir/?api=1&destination=36.7,3.1')
  assert.match(mapsHref({ lat: null, lng: null, name_fr: 'Pharmacie Ennour', address_fr: 'Bab Ezzouar' }), /query=Pharmacie%20Ennour%2C%20Bab%20Ezzouar$/)
})
