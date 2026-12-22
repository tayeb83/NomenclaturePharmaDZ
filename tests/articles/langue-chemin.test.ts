/** Langue imposée par l'adresse d'une page. npm run test:articles */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { langueDuChemin } from '../../lib/i18n.ts'

test('un article français ne passe pas en arabe parce que /articles commence par /ar', () => {
  assert.equal(langueDuChemin('/articles'), null)
  assert.equal(langueDuChemin('/articles/indications-medicament-codes-cim-11-algerie'), null)
})

test('pages /ar et articles en arabe : arabe', () => {
  for (const p of ['/ar', '/ar/pharmacie-de-garde', '/articles/indications-medicament-codes-cim-11-algerie-ar'])
    assert.equal(langueDuChemin(p), 'ar')
})
