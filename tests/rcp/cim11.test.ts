/** Codes CIM-11 des RCP (sql/50). Base : TEST_DATABASE_URL, comme reference.test.ts. */
import { test, before, after, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import pg from 'pg'
import { commeCode, debutDeCode, lienCim11, motsRecherche, normaliserCim11 } from '../../lib/cim11.ts'
import { fetchRcpForFiche, type QueryFn } from '../../lib/rcp-core.ts'

const lire = (f: string) => readFileSync(new URL(f, import.meta.url), 'utf8')

test('normalisation : même résultat que scripts/import_cim11.py', () => {
  for (const [brut, attendu] of JSON.parse(lire('./cim11.json'))) assert.equal(normaliserCim11(brut), attendu)
})

test('recherche : mots utiles, codes, liens OMS', () => {
  assert.deepEqual(motsRecherche('Douleurs dentaires, enfant dès 3 mois'), ['douleur', 'dentaire'])
  assert.deepEqual(motsRecherche('Douleurs légères à modérées'), ['douleur'])
  assert.deepEqual(motsRecherche('الصداع'), ['صداع'])
  assert.equal(debutDeCode(' mg3 '), 'MG3')
  assert.equal(debutDeCode('MG%'), null)
  assert.equal(commeCode(' 8a80.0 '), '8A80.0')
  assert.equal(commeCode('fievre'), null)
  assert.equal(lienCim11('http://id.who.int/icd/release/11/mms/669367341/unspecified', '2026-01'), 'https://icd.who.int/browse/2026-01/mms/fr#669367341/unspecified')
  assert.equal(lienCim11('javascript:alert(1)', '2026-01'), null)
})

const URL_DB = process.env.TEST_DATABASE_URL
const skip = URL_DB ? false : 'TEST_DATABASE_URL non défini'
let pool: pg.Pool
const run: QueryFn = async <T>(sql: string, params?: unknown[]) => (await pool.query(sql, params as any[])).rows as T[]
const RCP = '00000000-0000-4000-8000-0000000000c1'
let ind: number, dose: number

before(async () => {
  if (!URL_DB) return
  process.env.DATABASE_URL = URL_DB
  pool = new pg.Pool({ connectionString: URL_DB })
  for (const f of ['26_rcp_anpp.sql', '27_rcp_faits.sql', '43_rcp_reference.sql', '44_rcp_carte.sql', '49_rcp_indications.sql', '50_cim11.sql']) await pool.query(lire(`../../sql/${f}`))
})
after(async () => {
  if (pool) await pool.query('TRUNCATE rcp_documents CASCADE')
  await pool?.end()
})
beforeEach(async () => {
  if (!URL_DB) return
  await pool.query('TRUNCATE rcp_documents, rcp_fiches, rcp_dci, rcp_faits, rcp_fait_codes, cim11_codes CASCADE')
  await pool.query('UPDATE rcp_reglages SET actif = TRUE')
  for (const [code, id, fr, ar, residuel] of [
    ['MG26', '1', "Fièvre d'origine autre ou inconnue", 'حمى مصدرها غير معروف', false],
    ['8A80.0', '2', 'Migraine sans aura', 'شقيقة غير مصحوبة بأورة', false],
    ['8A80.Z', '3/unspecified', 'Migraine, sans précision', 'شقيقة، لم يتم تعيينها', true],
    ['MB4D', '4', 'Céphalée, non classé ailleurs', 'صُداع', false],
  ] as const) {
    await pool.query(`INSERT INTO cim11_codes (code, uri, titre_fr, titre_ar, chapitre, residuel, version, recherche) VALUES ($1, $2, $3, $4, '21', $5, '2026-01', $6)`,
      [code, `http://id.who.int/icd/release/11/mms/${id}`, fr, ar, residuel, ` ${normaliserCim11(fr)} | ${normaliserCim11(ar)} `])
  }
  await pool.query(`INSERT INTO rcp_documents (rcp_id, nom_commercial, pdf_url) VALUES ($1, 'X', 'https://rcp.anpp.dz/x.pdf')`, [RCP])
  await pool.query(`INSERT INTO rcp_fiches (rcp_id, n_enreg, code, statut) VALUES ($1, 'CIM/1', '', 'confirme')`, [RCP])
  const fait = async (type: string) => Number((await pool.query(
    `INSERT INTO rcp_faits (rcp_id, type, section, page, libelle, cle, status, reviewed_by, reviewed_at) VALUES ($1, $2::varchar, '4.1', 1, 'Fièvre', $2::text, 'publie', 'Dr X', NOW()) RETURNING id`, [RCP, type])).rows[0].id)
  ind = await fait('indication'); dose = await fait('dose')
})

const codesPublics = async () => (await fetchRcpForFiche(run, 'CIM/1', '', null))[0].faits.find(f => f.type === 'indication')!.codes?.map(c => [c.code, c.relation])

test('recherche en base : code, français, arabe ; résiduels après les autres', { skip }, async () => {
  const { chercherCim11 } = await import('../../lib/cim11-admin.ts')
  const codes = async (t: string) => (await chercherCim11(t)).map(r => r.code)
  assert.deepEqual(await codes('8a80'), ['8A80.0', '8A80.Z'])
  assert.deepEqual(await codes('migraines'), ['8A80.0', '8A80.Z'])
  assert.deepEqual(await codes('الصداع'), ['MB4D'])
  assert.deepEqual(await codes('Fièvre, enfant dès 3 mois'), ['MG26'])
  assert.deepEqual(await codes("%_'"), [])
  const { chercherParCode } = await import('../../lib/cim11-admin.ts')
  const parCode = async (t: string) => (await chercherParCode(t)).map(r => r.code)
  assert.deepEqual(await parCode('mb4d'), ['MB4D'])
  assert.deepEqual(await parCode('8A80.'), ['8A80.0', '8A80.Z'])
  assert.deepEqual(await parCode('8A8_'), [])
  assert.deepEqual(await parCode('ZZ99'), [])
})

test('un code n\'est public qu\'une fois validé ; relation ou libellé modifié : à revalider', { skip }, async () => {
  const c = await import('../../lib/cim11-admin.ts')
  const { updateFait, tablesState } = await import('../../lib/rcp-admin.ts')
  assert.equal((await tablesState()).cim11, true)
  await c.ajouterCode(ind, 'MG26', 'proche')
  assert.equal(await codesPublics(), undefined)
  await assert.rejects(c.validerCode(ind, 'MG26', true, ' '), /sans relecteur/)
  await c.validerCode(ind, 'MG26', true, 'TM')
  assert.deepEqual(await codesPublics(), [['MG26', 'proche']])
  await c.changerRelation(ind, 'MG26', 'large')
  assert.equal(await codesPublics(), undefined)
  await c.validerCode(ind, 'MG26', true, 'TM')
  await updateFait(ind, { libelle: 'Fièvre' }) // inchangé
  assert.deepEqual(await codesPublics(), [['MG26', 'large']])
  await updateFait(ind, { libelle: 'Douleur' })
  assert.equal(await codesPublics(), undefined)
  assert.equal((await c.listCodes(RCP))[0].statut, 'propose')
  await c.validerCode(ind, 'MG26', true, 'TM')
  await pool.query(`UPDATE cim11_codes SET retire = TRUE WHERE code = 'MG26'`)
  assert.equal(await codesPublics(), undefined)
  await c.retirerCode(ind, 'MG26')
  assert.equal((await c.listCodes(RCP)).length, 0)
})

test('refus : type non codable, code inconnu, relation invalide, doublon', { skip }, async () => {
  const c = await import('../../lib/cim11-admin.ts')
  await assert.rejects(c.ajouterCode(dose, 'MG26', 'exact'), /Seules les indications/)
  await assert.rejects(c.ajouterCode(ind, 'ZZ99', 'exact'), /absent/)
  await assert.rejects(c.ajouterCode(ind, 'MG26', 'autre'), /Relation invalide/)
  await c.ajouterCode(ind, 'MG26', 'exact')
  await assert.rejects(c.ajouterCode(ind, 'MG26', 'large'), /déjà associé/)
})

test('sans sql/50 : la fiche et la correction d\'un fait marchent comme avant', { skip }, async () => {
  const { updateFait, tablesState } = await import('../../lib/rcp-admin.ts')
  await pool.query('DROP TABLE rcp_fait_codes, cim11_codes')
  try {
    assert.equal((await tablesState()).cim11, false)
    assert.equal(await codesPublics(), undefined)
    await updateFait(ind, { libelle: 'Autre' })
  } finally {
    await pool.query(lire('../../sql/50_cim11.sql'))
  }
})
