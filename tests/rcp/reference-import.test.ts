/**
 * Import des RCP de référence relus (lib/rcp-reference-import.ts).
 *   node --test tests/rcp/reference-import.test.ts
 * La partie base tourne seulement avec TEST_DATABASE_URL (base de TEST) ; tout y est annulé en fin de test.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import pg from 'pg'
import { importerReferences, lireDecisions } from '../../lib/rcp-reference-import.ts'
import { fetchRcpForFiche, type QueryFn } from '../../lib/rcp-core.ts'

const lien = (cis: string) => `https://base-donnees-publique.medicaments.gouv.fr/medicament/${cis}/extrait#tab-rcp`
const rangee = (o: Record<string, string> = {}) => ({
  decision: 'oui', source_type: 'ansm', nom_commercial: 'GLUCOPHAGE 850 mg, comprimé pelliculé', laboratoire: 'MERCK', pdf_url: lien('67547090'),
  fiches_auto: 'IMP/1|C1', fiches_probables: 'IMP/2|', ...o,
})
const lire = (...rs: Record<string, string>[]) => lireDecisions(rs.map(rangee))

test('décisions : oui = fiches auto, tout = aussi les probables, vide et non = rien', () => {
  assert.deepEqual(lire({}).lignes[0].fiches, [{ n_enreg: 'IMP/1', code: 'C1' }])
  assert.deepEqual(lire({ decision: 'TOUT' }).lignes[0].fiches, [{ n_enreg: 'IMP/1', code: 'C1' }, { n_enreg: 'IMP/2', code: '' }])
  const l = lire({ decision: '' }, { decision: 'non' })
  assert.deepEqual([l.lignes.length, l.sansDecision, l.refusees, l.erreurs.length], [0, 1, 1, 0])
})

test('erreurs signalées avec leur ligne', () => {
  const e = (o: Record<string, string>) => lire(o).erreurs[0]
  assert.match(e({ decision: 'ok' }), /^Ligne 2 .*inconnue/)
  assert.match(e({ fiches_auto: '' }), /« tout »/)
  assert.match(e({ pdf_url: 'https://exemple.com/rcp.pdf' }), /ne vient pas/)
  assert.match(e({ source_type: 'ema' }), /ne vient pas/)
  assert.match(e({ pdf_url: 'http://base-donnees-publique.medicaments.gouv.fr/x' }), /https/)
  assert.match(lire({}, {}).erreurs[0], /double/)
  assert.match(lireDecisions([{ pdf_url: 'x' }]).erreurs[0], /Colonnes absentes : decision/)
})

test('nom trop long raccourci', () => {
  assert.equal(lire({ nom_commercial: 'A'.repeat(300) }).lignes[0].nom.length, 140)
})

const URL_DB = process.env.TEST_DATABASE_URL
/** Transaction annulée : trois fiches IMP/… de metformine et une de paracétamol. */
async function avecBase(fn: (db: pg.Client, voir: (n: string, code: string, dci: string) => Promise<string[]>) => Promise<void>) {
  const db = new pg.Client({ connectionString: URL_DB })
  await db.connect()
  try {
    await db.query('BEGIN')
    for (const f of ['26_rcp_anpp.sql', '27_rcp_faits.sql', '43_rcp_reference.sql']) await db.query(readFileSync(new URL(`../../sql/${f}`, import.meta.url), 'utf8'))
    await db.query(`CREATE TABLE IF NOT EXISTS enregistrements (id SERIAL PRIMARY KEY, n_enreg TEXT NOT NULL, code TEXT, dci TEXT NOT NULL, nom_marque TEXT NOT NULL)`)
    await db.query(`TRUNCATE rcp_documents CASCADE`)
    await db.query(`INSERT INTO enregistrements (n_enreg, code, dci, nom_marque) VALUES
      ('IMP/1', 'C1', ' metformine ', 'A'), ('IMP/2', NULL, 'METFORMINE', 'B'), ('IMP/3', 'C3', 'METFORMINE', 'C'), ('IMP/4', 'C4', 'PARACETAMOL', 'D')`)
    const run: QueryFn = async (sql, p) => (await db.query(sql, p as unknown[])).rows
    await fn(db, async (n, code, dci) => (await fetchRcpForFiche(run, n, code, dci)).map(r => r.nom_commercial))
  } finally { await db.query('ROLLBACK').catch(() => {}); await db.end() }
}
const doc = (db: pg.Client, id: number, nom: string, url: string, o = 'reference') =>
  db.query(`INSERT INTO rcp_documents (rcp_id, nom_commercial, pdf_url, origine, source_type) VALUES ($1, $2, $3, $4, 'ansm')`, [ID(id), nom, url, o])
const ID = (n: number) => `00000000-0000-0000-0000-0000000000${String(n).padStart(2, '0')}`
const opts = { skip: !URL_DB }

test('import : visible sur les fiches acceptées seulement, et rejouable', opts, () => avecBase(async (db, voir) => {
  const n = await importerReferences(db, lire({ decision: 'tout' }).lignes, 'Dr X')
  assert.deepEqual([n.documents_ajoutes, n.fiches_rattachees], [1, 2])
  assert.equal((await voir('IMP/1', 'C1', 'METFORMINE')).length, 1)
  assert.equal((await voir('IMP/2', '', 'METFORMINE')).length, 1)
  assert.equal((await voir('IMP/3', 'C3', 'METFORMINE')).length, 0)
  const { rows: [d] } = await db.query('SELECT depose_par, source_url, origine FROM rcp_documents')
  assert.deepEqual(d, { depose_par: 'Dr X', source_url: null, origine: 'reference' })
  const bis = await importerReferences(db, lire({ decision: 'tout' }).lignes, 'Dr X')
  assert.deepEqual([bis.documents_ajoutes, bis.fiches_rattachees, bis.fiches_deja_rattachees], [0, 0, 2])
}))

test('aucune fiche à rattacher : aucun document, donc rien sur la substance', opts, () => avecBase(async (db, voir) => {
  const n = await importerReferences(db, lire({ fiches_auto: 'IMP/99|Z' }).lignes, 'Dr X')
  assert.deepEqual([n.fiches_introuvables, n.documents_sans_fiche_a_rattacher], [1, 1])
  assert.equal((await db.query('SELECT 1 FROM rcp_documents')).rowCount, 0)
  assert.equal((await voir('IMP/3', 'C3', 'METFORMINE')).length, 0)
}))

test('RCP de l\'ANPP et référence déjà choisie : fiches laissées', opts, () => avecBase(async (db, voir) => {
  await doc(db, 1, 'ANPP', 'https://rcp.anpp.dz/storage/a.pdf', 'anpp')
  await doc(db, 2, 'CHOISI', lien('11111111'))
  await db.query(`INSERT INTO rcp_fiches (rcp_id, n_enreg, code, statut) VALUES ($1, 'IMP/1', 'C1', 'auto'), ($2, 'IMP/2', '', 'confirme')`, [ID(1), ID(2)])
  const n = await importerReferences(db, lire({ decision: 'tout' }).lignes, 'Dr X')
  assert.deepEqual([n.fiches_avec_rcp_anpp, n.fiches_avec_autre_reference, n.documents_ajoutes], [1, 1, 0])
  assert.deepEqual(await voir('IMP/2', '', 'METFORMINE'), ['CHOISI'])
}))

test('référence posée pour la substance : ni masquée, ni restreinte', opts, () => avecBase(async (db, voir) => {
  await doc(db, 1, 'SUBSTANCE', 'https://base-donnees-publique.medicaments.gouv.fr/affichageDoc.php?specid=67547090&typedoc=R')
  await db.query(`INSERT INTO rcp_dci (rcp_id, dci) VALUES ($1, 'METFORMINE')`, [ID(1)])
  const n = await importerReferences(db, lire({}, { pdf_url: lien('22222222') }).lignes, 'Dr X')
  assert.deepEqual([n.documents_deja_poses_pour_la_substance, n.fiches_dont_la_substance_a_une_reference, n.documents_ajoutes], [1, 1, 0])
  for (const [e, c] of [['IMP/1', 'C1'], ['IMP/3', 'C3']]) assert.deepEqual(await voir(e, c, 'METFORMINE'), ['SUBSTANCE'])
}))

test('fiche rejetée ou document retiré dans l\'admin : jamais rétablis', opts, () => avecBase(async db => {
  await importerReferences(db, lire({ decision: 'tout' }).lignes, 'Dr X')
  await db.query(`UPDATE rcp_fiches SET statut = 'rejete' WHERE n_enreg = 'IMP/2'`)
  assert.equal((await importerReferences(db, lire({ decision: 'tout' }).lignes, 'Dr X')).fiches_rejetees_dans_l_admin, 1)
  await db.query('UPDATE rcp_documents SET retire = TRUE')
  assert.equal((await importerReferences(db, lire({}).lignes, 'Dr X')).documents_retires, 1)
}))
