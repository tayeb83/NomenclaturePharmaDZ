/** Agent SEO (sql/53). Partie base : TEST_DATABASE_URL (base de test : les tables seo_* sont vidées). */
import { test, before, after, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import { readFileSync } from 'node:fs'
import pg from 'pg'
import { appliquerTexte, cheminDuSite, choisirPages, controlerTexte, estModifiable, langueChemin, lireFeuillePages, lireMeta, masquerPrix, normaliserChemin, reperesCtr, type PageGoogle } from '../../lib/seo-core.ts'
import { lireContenu, sansProposition } from '../../lib/seo-core.ts'
import { propositionModele } from '../../lib/seo-modele.ts'
import { buildMedicamentDescription, buildMedicamentTitle } from '../../lib/medicament-seo.ts'
import { analyser, annulerAction, appliquerAction, classerAction, dernierReleve, enregistrerReleve, lirePage, listerActions, type EtatPage } from '../../lib/seo-agent.ts'
import { redigerPropositions } from '../../lib/seo-redaction.ts'
import { ouvrirSearchConsole, periodeApi } from '../../lib/search-console.ts'

const BASE = 'https://www.dzair-pharma.net'
const page = (chemin: string, impressions: number, clics: number, position: number): PageGoogle => ({ chemin, impressions, clics, position })
const FICHE = '/medicament/enregistrement/12/doliprane-1000-mg-comprime'
const ACTUEL = { titre: 'DOLIPRANE 1000 mg : paracétamol, prix en Algérie', description: 'DOLIPRANE 1000 mg : paracétamol. Prix public (PPA) : {prix}. Équivalents et statut en Algérie.' }

test('chemins : une seule écriture par page, autres sites écartés', () => {
  assert.equal(cheminDuSite('http://dzair-pharma.net/dci/acide%20folique/?utm=1#x', BASE), '/dci/acide%20folique')
  assert.equal(cheminDuSite('https://autre.dz/dci/x', BASE), null)
  assert.equal(normaliserChemin('/dci/a%2fb'), '/dci/a%2Fb')
  assert.equal(normaliserChemin('/forme/comprimé'), '/forme/comprim%C3%A9')
  assert.equal(normaliserChemin('/'), '/')
  assert.equal(normaliserChemin('/x/%E0%A4'), '/x/%E0%A4')
  assert.deepEqual([FICHE, `/ar${FICHE}`, '/dci/x', '/articles/x', '/', '/pharmacie-de-garde/oran'].map(estModifiable), [true, true, true, false, false, false])
  assert.deepEqual([`/ar${FICHE}`, '/articles/x-ar', '/articles/x'].map(langueChemin), ['ar', 'ar', 'fr'])
})

test('choix des pages : peu cliquées, proches du haut, bruit écarté', () => {
  const r = choisirPages([
    page('/dci/peu-cliquee', 2000, 10, 4), page('/dci/bien', 1000, 90, 4), page('/dci/proche', 3000, 20, 12),
    page('/dci/trop-peu', 49, 0, 2), page('/dci/loin', 5000, 0, 45), page('/admin/x', 9000, 0, 3), page('/dci/exclue', 9000, 0, 3),
  ], new Set(['/dci/exclue']))
  assert.deepEqual(r.map(x => [x.chemin, x.type, x.gain]), [['/dci/peu-cliquee', 'ctr', 130], ['/dci/proche', 'position', 32]])
})

test('repère de clics : celui du site dès qu’il y a assez de pages', () => {
  assert.equal(reperesCtr([page('/a', 5000, 5000, 1)])[0], 0.15)
  assert.equal(reperesCtr(Array.from({ length: 20 }, (_, i) => page(`/${i}`, 100, 30, 2)))[0], 0.3)
})

test('export Search Console : français, anglais, nombres localisés, doublons', () => {
  const fr = lireFeuillePages([
    ['Pages les plus populaires', 'Clics', 'Impressions', 'CTR', 'Position'],
    [`${BASE}/dci/a`, '10', '1 000', '1 %', '8,5'], ['http://dzair-pharma.net/dci/a/', 10, 1000, 0.01, 10.5], ['https://autre.dz/', 1, 2, 1, 1], [],
  ], BASE)
  assert.deepEqual(fr, { pages: [page('/dci/a', 2000, 20, 9.5)], ignorees: 1 })
  assert.equal(lireFeuillePages([['Top pages', 'Clicks', 'Impressions', 'CTR', 'Position'], [`${BASE}/`, 1, 2, 0.5, 1]], BASE)?.pages.length, 1)
  assert.equal(lireFeuillePages([['Requêtes les plus fréquentes', 'Clics', 'Impressions', 'CTR', 'Position']], BASE), null)
  assert.equal(lireFeuillePages([], BASE), null)
})

test('lecture d’une page : entités, suffixe du site, robots, prix masqué', async () => {
  const html = `<html><head><title>L&#x27;X &amp; Y | DwaDZ</title><meta name="description" content="Prix : 1 250,50 DA."/><link rel="canonical" href="${BASE}/dci/x"/></head>`
  assert.deepEqual(lireMeta(html), { titre: "L'X & Y", description: 'Prix : 1 250,50 DA.', noindex: false, canonical: `${BASE}/dci/x` })
  const f = (corps: string, status = 200) => (async () => new Response(corps, { status })) as unknown as typeof fetch
  assert.deepEqual(await lirePage('/dci/x', BASE, f(html)), { etat: 'ok', titre: "L'X & Y", description: 'Prix : {prix}.', contenu: [] })
  assert.equal((await lirePage('/dci/z', BASE, f(html))).etat, 'redirigee')
  assert.equal((await lirePage('/dci/x', BASE, f('<meta name="robots" content="noindex, follow"/>'))).etat, 'noindex')
  assert.equal((await lirePage('/dci/x', BASE, f('', 404))).etat, 'absente')
  assert.equal((await lirePage('/dci/x', BASE, f('', 500))).etat, 'inaccessible')
})

test('prix : jamais écrit en dur', () => {
  assert.equal(masquerPrix('Prix : 250 DA. السعر: 1 250,50 دج، 500 mg'), 'Prix : {prix}. السعر: {prix}، 500 mg')
  const c = (t: string, chemin = FICHE, actuel = ACTUEL) => controlerTexte('description', t.padEnd(60, ' .'), chemin, actuel)
  assert.match(c('Prix public de DOLIPRANE : 250 DA').bloquants[0], /montant/)
  assert.deepEqual(c('Prix public de DOLIPRANE : {prix}').bloquants, [])
  assert.equal(c('Prix public de DOLIPRANE : {prix}', '/dci/paracetamol').bloquants.length, 1)
  assert.equal(c('Prix public de DOLIPRANE : {prix}', FICHE, { titre: 'x', description: 'sans prix' }).bloquants.length, 1)
})

test('contrôle : chiffres et promesses absents de la page', () => {
  const c = (t: string, actuel = ACTUEL) => controlerTexte('titre', t, FICHE, actuel)
  assert.deepEqual(c('DOLIPRANE 1 000 mg : prix en Algérie'), { bloquants: [], inexacts: [], alertes: [] })
  assert.match(c('DOLIPRANE 500 mg : prix').inexacts[0], /500/)
  assert.match(c('DOLIPRANE 1000 mg : notice et prix').inexacts[0], /notice/)
  assert.match(c('DOLIPRANE 12 mg : prix').inexacts[0], /12/, 'l’identifiant de la fiche n’est pas un fait')
  assert.equal(c('x'.repeat(61)).bloquants.length, 1)
  assert.match(c('DOLIPRANE {nom} prix').bloquants[0], /accolades/)
})

test('texte appliqué : métadonnées et partage ; {prix} sans prix laisse le texte automatique', () => {
  const m = { title: 'T', description: 'D', openGraph: { title: 'T', url: 'u' }, twitter: { title: 'T' }, robots: 'r' }
  assert.equal(appliquerTexte(m, undefined), m)
  assert.deepEqual(appliquerTexte(m, { titre: 'N', description: 'Prix {prix}' }, '250 DA'), {
    title: 'N', description: 'Prix 250 DA', openGraph: { title: 'N', description: 'Prix 250 DA', url: 'u' }, twitter: { title: 'N', description: 'Prix 250 DA' }, robots: 'r' })
  assert.deepEqual(appliquerTexte(m, { titre: null, description: 'Prix {prix}' }, null), m)
})

test('contenu de la page : sections et tableaux, prix masqué, questions écartées', () => {
  assert.deepEqual(lireContenu('<h2>Menu</h2><main><h1>X&amp;Y</h1><h2><span>📋</span> Interactions</h2><h2>Où trouver la posologie ?</h2><table><tr><th scope="row">PPA</th><td><b>250 DA</b></td></tr><tr><th scope="row">Vide</th><td></td></tr></table></main>'),
    ['X&Y', '📋 Interactions', 'PPA : {prix}'])
  assert.deepEqual(lireContenu('<h1>x</h1>'), [])
})

test('modèle : une proposition valable pour chaque genre de page', () => {
  const med = (source: string, m: object) => ({ source, nom_marque: 'CO-DOLYC', dci: 'PARACETAMOL/CODEINE PHOSPHATE HEMIHYDRATE', dosage: '500MG/30MG', forme: 'COMPRIME', labo: 'LYC', code_atc: null, ...m }) as any
  const long = { nom_marque: 'TRAUSAN', dci: 'CITICOLINE', dosage: '100MG/ML OU 10G/100ML', forme: 'SOL. BUV. GTTES' }
  const trausan = { ...long, dosage: '100MG/ML' }
  const cas: [string, any, any][] = [['enregistrement', {}, {}], ['enregistrement', {}, { ppa: 250, hasRcp: true, classe: 'ANALGESIQUES' }], ['enregistrement', { nom_marque: 'TAHOR', dci: 'ATORVASTATINE', dosage: '20MG' }, { hasRcp: true }], ['retrait', long, {}], ['retrait', trausan, {}],
    ['enregistrement', { nom_marque: 'OTRIVINE', dci: 'XYLOMETAZOLINE', dosage: '0,1%', forme: 'SOL. NAS. GTTES' }, { ppa: 90 }]]
  for (const lang of ['fr', 'ar'] as const) for (const [source, m, x] of cas) {
    const actuel = { titre: buildMedicamentTitle(med(source, m), lang, x), description: masquerPrix(buildMedicamentDescription(med(source, m), lang, x)) }
    const chemin = `${lang === 'ar' ? '/ar' : ''}/medicament/${source}/225/x`
    const p = propositionModele(chemin, actuel)
    if (process.env.VOIR) console.log(actuel, p)
    assert.ok(p?.titre && p.description, JSON.stringify([lang, source, actuel, p]))
    assert.equal(p.description.includes('{prix}'), !!x.ppa)
    // Une dénomination très longue ne laisse pas la place de la substance.
    if (m !== long) assert.ok(p.description.toUpperCase().includes(med(source, m).dci), JSON.stringify([actuel, p]))
  }
  const autres: [string, string, string][] = [
    ['/dci/paracetamol', 'PARACETAMOL en Algérie : prix', 'PARACETAMOL en Algérie : 3 médicaments enregistrés. Noms commerciaux : DOLIPRANE. Prix (PPA).'],
    ['/marque/doliprane', 'DOLIPRANE : dosages, formes et génériques en Algérie', 'DOLIPRANE en Algérie : 3 présentations.'],
    ['/substitution/paracetamol', 'Substitution PARACETAMOL — génériques enregistrés en Algérie', 'Tous les génériques.'],
    ['/laboratoire/sanofi', 'SANOFI — Portefeuille pharmaceutique Algérie', 'SANOFI : 3 produits.'],
    ['/classes-therapeutiques/N02', 'N02 — Analgésiques : médicaments en Algérie', 'Classe N02.'], ['/forme/sirop', 'sirop — médicaments enregistrés en Algérie', 'Tous.'],
  ]
  for (const [c, titre, description] of autres) {
    const p = propositionModele(c, { titre, description })
    if (process.env.VOIR) console.log(p)
    assert.ok(p?.titre && p.description, c)
  }
  assert.equal(propositionModele('/articles/x', { titre: 'a', description: 'b' }), null)
  assert.equal(propositionModele('/dci/x', { titre: null, description: null }), null)
  assert.ok(sansProposition({ redigee_le: '2026-12-28', titre: null, description: null }))
})

const action = { id: 7, chemin: FICHE, type: 'ctr' as const, clics: 1, impressions: 100, position: 3, requetes: ['doliprane prix'], titre_actuel: ACTUEL.titre, description_actuelle: ACTUEL.description }
const claude = (pages: unknown, stop_reason = 'end_turn') => {
  const appels: any[] = []
  return { appels, client: { beta: { messages: { create: async (p: any) => { appels.push(p); return { stop_reason, content: [{ type: 'thinking', thinking: '' }, { type: 'text', text: JSON.stringify({ pages }) }] } } } } } as any }
}

test('rédaction : un champ inexact est écarté et signalé, le reste gardé', async () => {
  const bonne = 'Prix de DOLIPRANE 1000 mg en Algérie : {prix}. Substance paracétamol, équivalents et statut.'
  const { client, appels } = claude([{ id: 7, titre: 'DOLIPRANE 1000 mg : notice', description: bonne, raison: ' r ', conseil: '' }, { id: 99, titre: 'x' }])
  const p = (await redigerPropositions([action], client)).get(7)!
  assert.equal(p.titre, null)
  assert.equal(p.description, bonne)
  assert.match(p.alertes[0], /Titre écarté.*notice/)
  assert.equal(p.raison, 'r')
  assert.ok(p.conseil)
  assert.match(appels[0].messages[0].content, /doliprane prix/)
  const notice = await redigerPropositions([{ ...action, contenu: ['Notice officielle (RCP)'] }], claude([{ id: 7, titre: 'DOLIPRANE 1000 mg : notice', description: bonne }]).client)
  assert.equal(notice.get(7)!.titre, 'DOLIPRANE 1000 mg : notice', 'le contenu de la page vaut preuve')
  await assert.rejects(redigerPropositions([action], claude([], 'refusal').client), /refusal/)
  await assert.rejects(redigerPropositions([action], claude([]).client), /rien proposé/)
  assert.equal((await redigerPropositions([], claude([]).client)).size, 0)
})

test('Search Console : jeton signé, période, requêtes d’une page', async () => {
  assert.deepEqual(periodeApi(new Date('2026-12-28T04:00:00Z')), { debut: '2026-11-28', fin: '2026-12-25' })
  const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 })
  process.env.GSC_SERVICE_ACCOUNT_JSON = JSON.stringify({ client_email: 'a@b', private_key: privateKey.export({ type: 'pkcs8', format: 'pem' }) })
  process.env.GSC_SITE_URL = 'sc-domain:dzair-pharma.net'
  const corps: any[] = []
  const f = (async (url: string, init: any) => {
    if (url.includes('/token')) {
      const [h, c, s] = init.body.get('assertion').split('.')
      assert.ok(crypto.verify('RSA-SHA256', Buffer.from(`${h}.${c}`), publicKey, Buffer.from(s, 'base64url')))
      return Response.json({ access_token: 'jeton' })
    }
    assert.ok(url.includes('/sites/sc-domain%3Adzair-pharma.net/searchAnalytics/query'))
    assert.equal(init.headers.Authorization, 'Bearer jeton')
    const b = JSON.parse(init.body); corps.push(b)
    return Response.json(b.dimensions[0] === 'page'
      ? { rows: [{ keys: [`${BASE}/dci/a`], clicks: 1, impressions: 10, position: 4 }, { keys: ['http://dzair-pharma.net/dci/a'], clicks: 1, impressions: 30, position: 8 }] }
      : { rows: [{ keys: ['rare'], clicks: 1, impressions: 2, position: 1 }, { keys: ['forte'], clicks: 0, impressions: 9, position: 1 }] })
  }) as unknown as typeof fetch
  const g = await ouvrirSearchConsole(BASE, f)
  const p = { debut: '2026-11-28', fin: '2026-12-25' }
  assert.deepEqual(await g.pages(p), [page('/dci/a', 40, 2, 7)])
  assert.deepEqual(await g.requetes('/dci/a', p), ['forte', 'rare'])
  assert.equal(corps[1].dimensionFilterGroups[0].filters[0].expression, 'http://dzair-pharma.net/dci/a')
  const refuse = (async (url: string) => url.includes('/token') ? Response.json({ access_token: 'j' }) : Response.json({ error: { message: 'non' } }, { status: 403 })) as unknown as typeof fetch
  await assert.rejects((await ouvrirSearchConsole(BASE, refuse)).pages(p), /Accès refusé/)
  process.env.GSC_SERVICE_ACCOUNT_JSON = 'pas du json'
  await assert.rejects(ouvrirSearchConsole(BASE, f), /illisible/)
})

const URL_DB = process.env.TEST_DATABASE_URL
const skip = URL_DB ? false : 'TEST_DATABASE_URL non défini'
let pool: pg.Pool
const run = async <T>(sql: string, params?: unknown[]) => (await pool.query(sql, params as any[])).rows as T[]
before(async () => {
  if (!URL_DB) return
  pool = new pg.Pool({ connectionString: URL_DB })
  const sql = readFileSync(new URL('../../sql/53_seo_agent.sql', import.meta.url), 'utf8')
  await pool.query(sql); await pool.query(sql) // relançable
})
beforeEach(async () => { if (URL_DB) await pool.query('TRUNCATE seo_releves, seo_pages, seo_actions, seo_textes') })
after(async () => { await pool?.end() })

const jour = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10)
const AVANT = { debut: jour(-30), fin: jour(-3) }
const ok = async (): Promise<EtatPage> => ({ etat: 'ok', titre: 'T', description: 'D' })
const pages = Array.from({ length: 14 }, (_, i) => page(`/dci/p${i}`, 2000 - i, 0, 4))

test('base : dix actions au plus, page écartée remplacée, pas de doublon', { skip }, async () => {
  const r = await analyser(run, AVANT, pages, { lire: async c => c === '/dci/p0' ? { etat: 'absente', titre: null, description: null } : ok(), requetes: async () => ['q'] })
  assert.deepEqual([r.creees, r.ecartees], [10, [{ chemin: '/dci/p0', etat: 'absente' }]])
  const actions = await listerActions(run)
  assert.deepEqual([actions.length, actions[0].chemin, actions[0].requetes, actions[0].debut], [10, '/dci/p1', ['q'], AVANT.debut])
  assert.equal((await analyser(run, AVANT, pages, { lire: ok })).pleine, true)
  await classerAction(run, actions[0].id, 'refusee')
  assert.equal((await analyser(run, AVANT, pages, { lire: ok })).creees, 1)
  assert.equal((await listerActions(run)).filter(a => a.chemin === '/dci/p1').length, 1, 'une page refusée n’est pas reproposée')
})

test('base : mise en ligne, mesure après, annulation', { skip }, async () => {
  await enregistrerReleve(run, 'api', AVANT, pages); await enregistrerReleve(run, 'api', AVANT, pages) // même période : remplacé
  assert.deepEqual([(await run(`SELECT 1 FROM seo_releves`)).length, (await dernierReleve(run))?.pages], [1, 14])
  await analyser(run, AVANT, pages.slice(0, 1), { lire: ok })
  const { id } = (await listerActions(run))[0]
  assert.equal(await appliquerAction(run, id, { titre: 'Nouveau', description: null }), true)
  assert.equal(await appliquerAction(run, id, { titre: 'Bis', description: null }), false, 'déjà traitée')
  assert.deepEqual(await run('SELECT chemin, titre, description FROM seo_textes'), [{ chemin: '/dci/p0', titre: 'Nouveau', description: null }])
  await enregistrerReleve(run, 'api', { debut: jour(0), fin: jour(27) }, [page('/dci/p0', 100, 9, 3)])
  assert.equal((await listerActions(run))[0].apres, null, 'un relevé qui commence le jour même mélange avant et après')
  await enregistrerReleve(run, 'api', { debut: jour(1), fin: jour(28) }, [page('/dci/p0', 100, 9, 3)])
  assert.equal((await listerActions(run))[0].apres?.clics, 9)
  assert.equal(await annulerAction(run, id), true)
  assert.equal(await annulerAction(run, id), false)
  assert.equal((await run('SELECT 1 FROM seo_textes')).length, 0)
  assert.equal((await listerActions(run))[0].statut, 'annulee')
})
