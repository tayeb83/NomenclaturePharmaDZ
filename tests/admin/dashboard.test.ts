/** Tableau de bord admin (lib/admin-dashboard-core.ts) : node --test tests/admin/dashboard.test.ts */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { ajouterJours, anciennete, correspond, etatWilaya, evolution, hautEchelle, somme, tauxAboutie } from '../../lib/admin-dashboard-core.ts'

const J = '2026-12-30'
const p = (commune_name_fr: string, period_to: string) => ({ commune_name_fr, period_to })

test('état d’une wilaya', () => {
  assert.equal(etatWilaya([], J).etat, 'absent')
  assert.equal(etatWilaya([p('Oran', '2026-12-29')], J).etat, 'expire')
  assert.equal(etatWilaya([p('Oran', '2026-12-01')], J).detail, 'planning expiré le 1er décembre')
  assert.equal(etatWilaya([p('Oran', '2026-12-30')], J).etat, 'attention', 'dernier jour : encore valable')
  assert.equal(etatWilaya([p('Oran', '2027-01-02')], J).etat, 'attention')
  assert.equal(etatWilaya([p('Oran', '2027-01-03')], J).etat, 'ok')
  assert.deepEqual(etatWilaya([p('Oran', '2027-01-31'), p('Arzew', '2026-12-01')], J), { etat: 'attention', detail: 'planning expiré pour Arzew' })
})

test('jours : passage de mois et d’année', () => assert.equal(ajouterJours('2026-12-30', 3), '2027-01-02'))

test('évolution : seulement sur une période précédente complète', () => {
  assert.equal(evolution([60, 60], [50, 50]), 20)
  assert.equal(evolution([60, 60], [null, 50]), null)
  assert.equal(evolution([60], [0]), null)
  assert.equal(somme([null, null]), null)
})

test('taux de recherches abouties pondéré', () => {
  assert.equal(tauxAboutie([90, 0], [100, 0]), 90)
  assert.equal(tauxAboutie([0], [0]), null)
})

test('échelle : au-dessus du maximum, graduations entières', () => {
  for (const m of [0, 1, 5, 7, 13, 99, 101, 511, 1999, 45_321]) {
    const h = hautEchelle(m)
    assert.ok(h >= m && h % 4 === 0, `${m} → ${h}`)
    if (m > 40) assert.ok(h <= m * 2, `${m} → ${h}`)
  }
})

test('ancienneté', () => {
  const now = Date.parse('2026-12-26T12:00:00Z')
  assert.equal(anciennete(null, now), '')
  assert.equal(anciennete('2026-12-26T09:00:00Z', now), 'reçu depuis moins de 24 h')
  assert.equal(anciennete('2026-12-25T09:00:00Z', now), 'le plus ancien attend depuis 1 jour')
  assert.equal(anciennete('2026-12-20T09:00:00Z', now), 'le plus ancien attend depuis 6 jours')
})

test('recherche de page sans accents, mots dans le désordre', () => {
  assert.ok(correspond('Demandes de médicaments', 'medic dem'))
  assert.ok(!correspond('Vidéos', 'medic'))
})
