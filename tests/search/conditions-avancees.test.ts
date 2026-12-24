import { test } from 'node:test'
import assert from 'node:assert/strict'
import { conditionsAvancees } from '../../lib/conditions-avancees.ts'

const L = { labo: 'Médipharm', dosage: '1,5 G', annee: 2021, forme: null }
const ok = (...c: [string, string, string, ('AND' | 'OR')?][]) => conditionsAvancees(c.map(([field, operator, value, bool]) => ({ field, operator, value, bool })))?.(L)

test('opérateurs texte et nombre', () => {
  assert.equal(ok(['labo', 'contains', 'medi']), true)
  assert.equal(ok(['labo', 'equals', 'MEDIPHARM']), true)
  assert.equal(ok(['labo', 'not_contains', 'pharm']), false)
  assert.equal(ok(['labo', 'ends_with', 'medi']), false)
  assert.equal(ok(['forme', 'is_empty', '']), true)
  assert.equal(ok(['dosage_num', 'gte', '1,5']), true)
  assert.equal(ok(['annee', 'lt', '2021']), false)
})
test('ET avant OU ; condition vide ou inconnue ignorée', () => {
  assert.equal(ok(['labo', 'contains', 'medi'], ['annee', 'gt', '2000', 'OR'], ['annee', 'gt', '2030', 'AND']), true)
  assert.equal(ok(['annee', 'gt', 'x'], ['inconnu', 'equals', '1'], ['labo', 'contains', '']), undefined)
})
