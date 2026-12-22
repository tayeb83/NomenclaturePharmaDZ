/** Messages des visiteurs (sql/51). Partie base : TEST_DATABASE_URL (base de test : la table est vidée). */
import { test, before, after, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import pg from 'pg'
import { cheminPage, lienReponse, validerAvis } from '../../lib/avis-core.ts'
import { changerStatut, enregistrerAvis, listerAvis, purgerAvis, supprimerAvis } from '../../lib/avis.ts'

const base = { type: 'idee', message: 'Afficher le prix sur la fiche' }

test('validation : type, longueur, e-mail facultatif mais correct', () => {
  assert.deepEqual(validerAvis({ ...base, email: ' A@Exemple.DZ ', lang: 'ar', page: '/recherche?q=diabete', sujet: ' DOLIPRANE \n 1000 ' }),
    { ok: true, value: { type: 'idee', message: base.message, email: 'a@exemple.dz', page: '/recherche', sujet: 'DOLIPRANE 1000', lang: 'ar' } })
  const v = validerAvis(base)
  assert.ok(v.ok && v.value.email === null && v.value.page === null && v.value.lang === 'fr')
  assert.deepEqual(validerAvis({ ...base, type: 'pub' }), { ok: false, error: 'type' })
  for (const message of ['', '   ok ', 'x'.repeat(2001), 12]) assert.deepEqual(validerAvis({ ...base, message }), { ok: false, error: 'message' })
  assert.deepEqual(validerAvis({ ...base, email: 'pas-une-adresse' }), { ok: false, error: 'email' })
  assert.deepEqual(validerAvis(null), { ok: false, error: 'type' })
})

test('page : chemin interne seulement', () => {
  assert.equal(cheminPage('/ar/medicament/x/9#rcp'), '/ar/medicament/x/9')
  for (const p of ['https://evil.example', '//evil.example', '/\\evil.example', 'javascript:alert(1)', '', null]) assert.equal(cheminPage(p), null)
})

test('réponse : adresse et message encodés', () => {
  assert.equal(lienReponse({ email: null, message: 'x', lang: 'fr' }), null)
  const l = lienReponse({ email: 'a?bcc=b@x.dz', message: 'un & deux\ntrois', lang: 'fr' })!
  assert.ok(l.startsWith('mailto:a%3Fbcc%3Db%40x.dz?subject='))
  assert.ok(l.endsWith(encodeURIComponent('> un & deux\n> trois')))
})

const URL_DB = process.env.TEST_DATABASE_URL
const skip = URL_DB ? false : 'TEST_DATABASE_URL non défini'
let pool: pg.Pool
const run = async <T>(sql: string, params?: unknown[]) => (await pool.query(sql, params as any[])).rows as T[]
before(async () => {
  if (!URL_DB) return
  pool = new pg.Pool({ connectionString: URL_DB })
  const sql = readFileSync(new URL('../../sql/51_avis.sql', import.meta.url), 'utf8')
  await pool.query(sql); await pool.query(sql) // relançable
})
beforeEach(async () => { if (URL_DB) await pool.query('TRUNCATE avis_messages RESTART IDENTITY') })
after(async () => { await pool?.end() })

const ajouter = async (o: object) => { const v = validerAvis({ ...base, ...o }); assert.ok(v.ok); await enregistrerAvis(run, v.value) }

test('base : nouveaux en tête, statut, suppression', { skip }, async () => {
  await ajouter({ message: 'premier message' }); await ajouter({ message: '💡'.repeat(2000), type: 'critique' })
  assert.equal(await changerStatut(run, 2, 'traite'), true)
  assert.deepEqual((await listerAvis(run)).map(r => [r.id, r.statut]), [[1, 'nouveau'], [2, 'traite']])
  assert.equal(await changerStatut(run, 99, 'traite'), false)
  assert.equal(await supprimerAvis(run, 1), true)
  assert.equal(await supprimerAvis(run, 1), false)
})

test('base : purge 12 mois après le dernier changement', { skip }, async () => {
  await ajouter({ message: 'vieux message' }); await ajouter({ message: 'vieux mais suivi' })
  await pool.query(`UPDATE avis_messages SET created_at = NOW() - interval '13 months', updated_at = NOW() - interval '13 months'`)
  await changerStatut(run, 2, 'en_cours')
  assert.equal(await purgerAvis(run), 1)
  assert.deepEqual((await listerAvis(run)).map(r => r.id), [2])
})
