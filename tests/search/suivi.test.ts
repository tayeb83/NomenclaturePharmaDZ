/** Suivi des recherches (sql/52). Partie base : TEST_DATABASE_URL (base de test : les tables sont vidées). */
import { test, before, after, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import pg from 'pg'
import { construireIndexRecherche, lignesDeCible, rechercher } from '../../lib/moteur-recherche.ts'
import { classer, nettoyerSaisie } from '../../lib/recherche-suivi-core.ts'
import { ajouterSynonyme, enregistrerRecherche, ignorerTerme, listerTermes, purgerRecherches, retirerSynonyme, totaux } from '../../lib/recherche-suivi.ts'
import { NOMENCLATURE_TEMOIN, SYNONYMES_TEMOINS } from './nomenclature-temoin.ts'

const idx = construireIndexRecherche(NOMENCLATURE_TEMOIN, SYNONYMES_TEMOINS)
const juger = (q: string) => { const e = classer(rechercher(idx, q), q); return e && [e.motif, e.terme] }

test('saisies à ne pas enregistrer : contact, téléphone, texte long', () => {
  assert.equal(nettoyerSaisie('  Insuline   GLARGINE '), 'insuline glargine')
  assert.equal(nettoyerSaisie('AUGMENTIN 1 g/125 mg, poudre'), 'augmentin 1 g/125 mg, poudre')
  for (const q of ['ab', 'nom@exemple.dz', 'https://x.dz', '0550 12 34 56', '٠٥٥٠١٢٣٤٥٦', 'x'.repeat(81), 'a b c d e f g h i j k', null, 12]) assert.equal(nettoyerSaisie(q), null, String(q))
})

test('une recherche qui aboutit n\'est pas un échec', () => {
  for (const q of ['tahor', 'tahor 20 mg', 'باراسيتامول', 'dafalgan', 'paracetamol sans codeine', 'doliprane sans lactose', 'prix doliprane']) assert.equal(juger(q), null, q)
})

test('échec : le motif et le mot en cause', () => {
  assert.deepEqual(juger('insuline glargine'), ['introuvable', 'glargine'])
  assert.deepEqual(juger('doliprane pfizer'), ['introuvable', 'doliprane pfizer'])
  assert.deepEqual(juger('amoxiciline 500'), ['corrigee', 'amoxiciline'])
  assert.deepEqual(juger('tahor 80 mg'), ['presentation', 'tahor 80 mg'])
})

test('cible d\'un synonyme : mots entiers de la nomenclature', () => {
  assert.equal(lignesDeCible(idx, 'INSULINE LISPRO').length, 1)
  assert.equal(lignesDeCible(idx, 'PARACETAMOL / CODEINE').length, 1)
  for (const c of ['INSULINE LISPR', 'GLARGINE', '', '---']) assert.equal(lignesDeCible(idx, c).length, 0, c)
})

const URL_DB = process.env.TEST_DATABASE_URL
const skip = URL_DB ? false : 'TEST_DATABASE_URL non défini'
let pool: pg.Pool
const run = async <T>(sql: string, params?: unknown[]) => (await pool.query(sql, params as any[])).rows as T[]
before(async () => {
  if (!URL_DB) return
  pool = new pg.Pool({ connectionString: URL_DB })
  const sql = readFileSync(new URL('../../sql/52_recherches_suivi.sql', import.meta.url), 'utf8')
  await pool.query(sql); await pool.query(sql) // relançable
})
beforeEach(async () => { if (URL_DB) await pool.query('TRUNCATE recherches_suivi, recherches_ignorees') })
after(async () => { await pool?.end() })
const noter = (q: string) => enregistrerRecherche(run, classer(rechercher(idx, q), q))

test('base : compteurs, regroupement par mot, texte des recherches abouties non gardé, ignorés', { skip }, async () => {
  for (const q of ['tahor', 'doliprane', 'insuline glargine', 'glargine 100 ui', 'zzzz']) await noter(q)
  assert.deepEqual(await totaux(run, 30), { total: 5, introuvable: 3, corrigee: 0, presentation: 0 })
  assert.deepEqual((await listerTermes(run, 30)).map(t => [t.terme, t.n, t.exemple]), [['glargine', 2, 'glargine 100 ui'], ['zzzz', 1, 'zzzz']])
  assert.deepEqual(await run(`SELECT terme, exemple, n FROM recherches_suivi WHERE motif = 'trouvee'`), [{ terme: '', exemple: null, n: 2 }])
  await ignorerTerme(run, 'glargine', true)
  assert.deepEqual((await listerTermes(run, 30)).map(t => [t.terme, t.ignore]), [['zzzz', false], ['glargine', true]])
  await ignorerTerme(run, 'glargine', false)
  assert.equal((await listerTermes(run, 30))[0].ignore, false)
})

test('base : purge à 12 mois, à 30 jours pour un terme unique', { skip }, async () => {
  await pool.query(`INSERT INTO recherches_suivi (jour, motif, terme, n) VALUES
    (CURRENT_DATE - 400, 'trouvee', '', 9), (CURRENT_DATE - 60, 'trouvee', '', 1), (CURRENT_DATE - 60, 'introuvable', 'unique', 1),
    (CURRENT_DATE - 60, 'introuvable', 'revient', 1), (CURRENT_DATE - 2, 'introuvable', 'revient', 1), (CURRENT_DATE - 5, 'introuvable', 'recent', 1)`)
  assert.equal(await purgerRecherches(run), 2)
  assert.deepEqual((await run<{ terme: string }>(`SELECT DISTINCT terme FROM recherches_suivi ORDER BY 1`)).map(r => r.terme), ['', 'recent', 'revient'])
})

test('base : synonyme ajouté puis retiré', { skip }, async () => {
  await pool.query(`DELETE FROM search_synonyms WHERE term = 'essai-suivi'`)
  const id = await ajouterSynonyme(run, 'essai-suivi', 'PARACETAMOL')
  assert.ok(id)
  assert.equal(await ajouterSynonyme(run, 'essai-suivi', 'PARACETAMOL'), null)
  assert.equal(await retirerSynonyme(run, id!), true)
  assert.equal(await retirerSynonyme(run, id!), false)
})
