/**
 * Toutes les requêtes DB centralisées ici
 * Les pages importent depuis ce fichier, pas depuis lib/db.ts directement
 */

import { query, queryOne } from './db'
import type { Enregistrement, Retrait, NonRenouvele, SearchResult, Stats, MedicamentDetail, AtcCode, CriticalMedicament } from './db'

const schemaFeatureCache = new Map<string, boolean>()

async function hasTable(tableName: string): Promise<boolean> {
  const cacheKey = `table.${tableName}`
  if (schemaFeatureCache.has(cacheKey)) return schemaFeatureCache.get(cacheKey) ?? false

  const row = await queryOne<{ exists: boolean }>(`
    SELECT EXISTS (
      SELECT 1
      FROM information_schema.tables
      WHERE table_schema = 'public'
        AND table_name = $1
    ) AS "exists"
  `, [tableName])

  const exists = row?.exists ?? false
  schemaFeatureCache.set(cacheKey, exists)
  return exists
}

/** Libellé arabe ATC (sql/31_atc_label_ar.sql) : `a.label_ar` si la colonne existe, sinon NULL
 *  (la fiche et les classes continuent de s'afficher avant l'application de la migration). */
let atcArChecked: { ok: boolean; at: number } | null = null

async function atcLabelAr(alias: string): Promise<string> {
  // « colonne présente » est définitif ; « absente » est revérifié toutes les 60 s, pour que la
  // migration soit prise en compte sans redémarrer le serveur.
  if (!atcArChecked || (!atcArChecked.ok && Date.now() - atcArChecked.at > 60_000)) {
    let ok = false
    try {
      const row = await queryOne<{ exists: boolean }>(`
        SELECT EXISTS (
          SELECT 1 FROM information_schema.columns
          WHERE table_schema = 'public' AND table_name = 'atc_codes' AND column_name = 'label_ar'
        ) AS "exists"`)
      ok = row?.exists ?? false
    } catch { /* base indisponible : on réessaiera */ }
    atcArChecked = { ok, at: Date.now() }
  }
  return atcArChecked.ok ? `${alias}.label_ar` : 'NULL::TEXT'
}

async function hasColumn(tableName: string, columnName: string): Promise<boolean> {
  const cacheKey = `${tableName}.${columnName}`
  if (schemaFeatureCache.has(cacheKey)) return schemaFeatureCache.get(cacheKey) ?? false

  const row = await queryOne<{ exists: boolean }>(`
    SELECT EXISTS (
      SELECT 1
      FROM information_schema.columns
      WHERE table_schema = 'public'
        AND table_name = $1
        AND column_name = $2
    ) AS "exists"
  `, [tableName, columnName])

  const exists = row?.exists ?? false
  schemaFeatureCache.set(cacheKey, exists)
  return exists
}

function normalizedSql(columnExpr: string): string {
  return `UPPER(REGEXP_REPLACE(UNACCENT(COALESCE(${columnExpr}, '')), '[^A-Z0-9]+', '', 'g'))`
}

/** DCI normalization with French↔INN pharmaceutical name variant substitutions */
function normalizedDciSql(columnExpr: string): string {
  const base = `UPPER(UNACCENT(COALESCE(${columnExpr}, '')))`
  // Known French pharmaceutical spellings → INN standard form
  const variants: [string, string][] = [
    ['\\mBARYUM\\M',   'BARIUM'],    // Baryum (French) = Barium (INN)
    ['\\mKALIUM\\M',   'POTASSIUM'], // Kalium = Potassium
    ['\\mNATRIUM\\M',  'SODIUM'],    // Natrium = Sodium
    ['\\mFERREUX\\M',  'FER'],       // Ferreux = Fer
    ['\\mFERRIQUE\\M', 'FER'],       // Ferrique = Fer
  ]
  let sql = base
  for (const [pattern, replacement] of variants) {
    sql = `REGEXP_REPLACE(${sql}, '${pattern}', '${replacement}', 'g')`
  }
  return `REGEXP_REPLACE(${sql}, '[^A-Z0-9]+', '', 'g')`
}

function normalizedFormeSql(columnExpr: string): string {
  const base = `UPPER(UNACCENT(COALESCE(${columnExpr}, '')))`
  // Each entry: [pattern, replacement] — applied as whole-word substitutions before stripping non-alphanum.
  // Long pharmaceutical form names → canonical short codes, so both "SOLUTION INJECTABLE" and "SOL.INJ." normalize identically.
  const replacements: [string, string][] = [
    ['\\mSOLUTIONS?\\M',        'SOL'],
    ['\\mBUVABLE\\M',           'BUV'],
    ['\\mCOMPRIMES?\\M',        'COMP'],
    ['\\mGELULES?\\M',          'GLES'],
    ['\\mCAPSULES?\\M',         'CAPS'],
    ['\\mINJECTABLE\\M',        'INJ'],
    ['\\mINJECTION\\M',         'INJ'],
    ['\\mSUSPENSION\\M',        'SUSP'],
    ['\\mSIROPS?\\M',           'SIR'],
    ['\\mSACHETS?\\M',          'SACH'],
    ['\\mAMPOULES?\\M',         'AMP'],
    ['\\mSUPPOSITOIRES?\\M',    'SUPP'],
    ['\\mPOMMADES?\\M',         'POMM'],
    ['\\mCOLLYRES?\\M',         'COLL'],
    ['\\mLYOPHILISATS?\\M',     'LYOPH'],
    ['\\mPOUDRES?\\M',          'POUDR'],
    ['\\mPERFUSION\\M',         'PERF'],
    ['\\mAEROSOLS?\\M',         'AERO'],
    ['\\mGRANULES?\\M',         'GRAN'],
    ['\\mOVULES?\\M',           'OVUL'],
    ['\\mCREMES?\\M',           'CRM'],
    ['\\mEMULSION\\M',          'EMUL'],
    ['\\mSUBLINGUAL\\M',        'SUBL'],
    ['\\mGOUTTES?\\M',          'GOUTT'],
    ['\\mPATCH(ES)?\\M',        'PATCH'],
    ['\\mTRANSDERMIQUE\\M',     'TRANSD'],
    ['\\mINTRAVEINEU[XSE]?\\M', 'IV'],
    ['\\mINTRAMUSCULAIRE\\M',   'IM'],
    // Remove French coordinating words used in dual-route form names (e.g. "BUV. OU RECT." → "BUV.RECT.")
    ['\\mOU\\M',                 ''],
    ['\\mET\\M',                 ''],
  ]
  // Build nested REGEXP_REPLACE chain from innermost to outermost
  let sql = base
  for (const [pattern, replacement] of replacements) {
    sql = `REGEXP_REPLACE(${sql}, '${pattern}', '${replacement}', 'g')`
  }
  // Final pass: strip all non-alphanumeric characters
  return `REGEXP_REPLACE(${sql}, '[^A-Z0-9]+', '', 'g')`
}

function dciMatchCondition(criticalDciExpr: string, medDciExpr: string): string {
  const criticalNorm = normalizedDciSql(criticalDciExpr)
  const medNorm = normalizedDciSql(medDciExpr)
  return `(
    ${medNorm} = ${criticalNorm}
    OR (LENGTH(${medNorm}) >= 4 AND POSITION(${medNorm} IN ${criticalNorm}) > 0)
    OR (LENGTH(${criticalNorm}) >= 4 AND POSITION(${criticalNorm} IN ${medNorm}) > 0)
  )`
}

function formeMatchCondition(criticalFormeExpr: string, medFormeExpr: string): string {
  const criticalFormeNorm = normalizedFormeSql(criticalFormeExpr)
  const medFormeNorm = normalizedFormeSql(medFormeExpr)
  return `(
    ${medFormeNorm} = ${criticalFormeNorm}
    OR (
      LEAST(LENGTH(${medFormeNorm}), LENGTH(${criticalFormeNorm})) >= 3
      AND (
        POSITION(${medFormeNorm} IN ${criticalFormeNorm}) > 0
        OR POSITION(${criticalFormeNorm} IN ${medFormeNorm}) > 0
      )
    )
  )`
}

function normalizedDosageSql(columnExpr: string): string {
  const base = `UPPER(UNACCENT(COALESCE(${columnExpr}, '')))`
  return `REGEXP_REPLACE(
    REGEXP_REPLACE(
      ${base},
      ',',
      '.',
      'g'
    ),
    '[^A-Z0-9./]+',
    '',
    'g'
  )`
}

function dosageCoreSql(columnExpr: string): string {
  const dosageNorm = normalizedDosageSql(columnExpr)
  return `REGEXP_REPLACE(
    REGEXP_REPLACE(
      ${dosageNorm},
      '/[0-9.]+(ML|L)$',
      '',
      'g'
    ),
    '/[0-9.]+(ML|L)(/|$)',
    '/',
    'g'
  )`
}

function dosageMatchCondition(criticalDosageExpr: string, medDosageExpr: string): string {
  const criticalNorm = normalizedDosageSql(criticalDosageExpr)
  const medNorm = normalizedDosageSql(medDosageExpr)
  const criticalCore = dosageCoreSql(criticalDosageExpr)
  const medCore = dosageCoreSql(medDosageExpr)

  return `(
    ${medNorm} = ${criticalNorm}
    OR (
      LEAST(LENGTH(${medNorm}), LENGTH(${criticalNorm})) >= 4
      AND (
        POSITION(${medNorm} IN ${criticalNorm}) > 0
        OR POSITION(${criticalNorm} IN ${medNorm}) > 0
      )
    )
    OR (
      ${medCore} <> ''
      AND ${criticalCore} <> ''
      AND (
        ${medCore} = ${criticalCore}
        OR POSITION(${medCore} IN ${criticalCore}) > 0
        OR POSITION(${criticalCore} IN ${medCore}) > 0
      )
    )
  )`
}

export type SearchClickEventInput = {
  search_query: string
  scope: string
  result_source: SearchResult['source']
  result_id: number
  result_name: string
  result_dci: string
  result_labo?: string | null
}

export type SearchClickStat = {
  day: string
  total_clicks: number
  unique_queries: number
}

export type TopSearchClick = {
  search_query: string
  clicks: number
}

export type TopResultClick = {
  result_source: SearchResult['source']
  result_id: number
  result_name: string
  result_dci: string
  clicks: number
}

// ─── STATS ────────────────────────────────────────────────────
export async function getStats(): Promise<Stats> {
  // 1. Essayer la vue v_stats en premier (chemin rapide)
  let row: Stats | null = null
  try {
    row = await queryOne<Stats>(`SELECT * FROM v_stats`)
  } catch {
    // Bases legacy sans la vue ou avec un schéma incompatible
    row = null
  }

  if (row && row.total_enregistrements > 0) return row

  // 2. v_stats absente ou vide → requête de secours avec détection de schéma
  const [hasIsNewFlag, hasVersionsTable] = await Promise.all([
    hasColumn('enregistrements', 'is_new_vs_previous'),
    hasTable('nomenclature_versions'),
  ])
  const nouveautesCountExpr = hasIsNewFlag
    ? `(SELECT COUNT(*) FROM enregistrements WHERE is_new_vs_previous = TRUE)::INT`
    : `0::INT`
  const lastVersionExpr = hasVersionsTable
    ? `(
        SELECT version_label
        FROM nomenclature_versions
        ORDER BY reference_date DESC NULLS LAST, created_at DESC
        LIMIT 1
      )`
    : `NULL::TEXT`

  let fallback: Stats | null = null
  try {
    fallback = await queryOne<Stats>(`
      SELECT
        (SELECT COUNT(*) FROM enregistrements)::INT AS total_enregistrements,
        ${nouveautesCountExpr} AS total_nouveautes,
        (SELECT COUNT(*) FROM retraits)::INT AS total_retraits,
        (SELECT COUNT(*) FROM non_renouveles)::INT AS total_non_renouveles,
        (SELECT COUNT(*) FROM enregistrements WHERE statut = 'F')::INT AS fabriques_algerie,
        (SELECT COUNT(DISTINCT dci) FROM enregistrements)::INT AS dci_uniques,
        (SELECT COUNT(*) FROM newsletter_subscribers WHERE confirmed = TRUE)::INT AS abonnes_newsletter,
        ${lastVersionExpr} AS last_version
    `)
  } catch {
    fallback = null
  }

  if (fallback && fallback.total_enregistrements > 0) return fallback

  return row ?? fallback ?? {
    total_enregistrements: 0, total_nouveautes: 0,
    total_retraits: 0, total_non_renouveles: 0,
    fabriques_algerie: 0, dci_uniques: 0, abonnes_newsletter: 0,
    last_version: null,
  }
}

// ─── ANALYTICS CLICS RECHERCHE ───────────────────────────────
export async function recordSearchClick(event: SearchClickEventInput) {
  if (!await hasTable('search_click_events')) return

  await query(`
    INSERT INTO search_click_events (
      search_query, scope, result_source, result_id, result_name, result_dci, result_labo
    ) VALUES ($1, $2, $3, $4, $5, $6, $7)
  `, [
    event.search_query,
    event.scope,
    event.result_source,
    event.result_id,
    event.result_name,
    event.result_dci,
    event.result_labo ?? null,
  ])
}

export async function getSearchClickStats(days: number = 30): Promise<{
  daily: SearchClickStat[]
  topQueries: TopSearchClick[]
  topResults: TopResultClick[]
}> {
  if (!await hasTable('search_click_events')) {
    return { daily: [], topQueries: [], topResults: [] }
  }

  const clampedDays = Math.min(Math.max(days, 1), 365)
  const intervalExpr = `${clampedDays} days`

  const [daily, topQueries, topResults] = await Promise.all([
    query<SearchClickStat>(`
      SELECT
        DATE_TRUNC('day', created_at)::DATE::TEXT AS day,
        COUNT(*)::INT AS total_clicks,
        COUNT(DISTINCT search_query)::INT AS unique_queries
      FROM search_click_events
      WHERE created_at >= NOW() - $1::INTERVAL
      GROUP BY DATE_TRUNC('day', created_at)
      ORDER BY day DESC
    `, [intervalExpr]),
    query<TopSearchClick>(`
      SELECT search_query, COUNT(*)::INT AS clicks
      FROM search_click_events
      WHERE created_at >= NOW() - $1::INTERVAL
      GROUP BY search_query
      ORDER BY clicks DESC, search_query ASC
      LIMIT 20
    `, [intervalExpr]),
    query<TopResultClick>(`
      SELECT
        result_source,
        result_id,
        result_name,
        result_dci,
        COUNT(*)::INT AS clicks
      FROM search_click_events
      WHERE created_at >= NOW() - $1::INTERVAL
      GROUP BY result_source, result_id, result_name, result_dci
      ORDER BY clicks DESC, result_name ASC
      LIMIT 20
    `, [intervalExpr]),
  ])

  return { daily, topQueries, topResults }
}


export type PageVisitEventInput = {
  page_path: string
  page_title?: string | null
  referrer?: string | null
  /** Colonnes ajoutées par sql/45_analytics_visiteurs.sql (ignorées si absentes). */
  visitor_hash?: string | null
  device?: string | null
  browser?: string | null
  os?: string | null
  country?: string | null
  source?: string | null
  /** Code wilaya 01-58 (sql/46_analytics_wilaya.sql, ignoré si absent). */
  wilaya?: string | null
}

export type ApiExecEventInput = {
  api_path: string
  method: string
  status_code?: number | null
}

export type TopPageVisit = {
  page_path: string
  visits: number
}

export type TopApiExec = {
  api_path: string
  method: string
  calls: number
}

export async function recordPageVisit(event: PageVisitEventInput) {
  if (!await hasTable('page_visit_events')) {
    console.error('[page-visit] table page_visit_events absente : page vue ignorée')
    return
  }

  if (await hasColumn('page_visit_events', 'visitor_hash')) {
    const withWilaya = await hasColumn('page_visit_events', 'wilaya')
    await query(`
      INSERT INTO page_visit_events (page_path, page_title, referrer, visitor_hash, device, browser, os, country, source${withWilaya ? ', wilaya' : ''})
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9${withWilaya ? ', $10' : ''})
    `, [
      event.page_path,
      event.page_title ?? null,
      event.referrer ?? null,
      event.visitor_hash ?? null,
      event.device ?? null,
      event.browser ?? null,
      event.os ?? null,
      event.country ?? null,
      event.source ?? null,
      ...(withWilaya ? [event.wilaya ?? null] : []),
    ])
    return
  }

  await query(`
    INSERT INTO page_visit_events (page_path, page_title, referrer)
    VALUES ($1, $2, $3)
  `, [
    event.page_path,
    event.page_title ?? null,
    event.referrer ?? null,
  ])
}

export async function recordApiExec(event: ApiExecEventInput) {
  if (!await hasTable('api_exec_events')) return

  await query(`
    INSERT INTO api_exec_events (api_path, method, status_code)
    VALUES ($1, $2, $3)
  `, [
    event.api_path,
    event.method.toUpperCase(),
    event.status_code ?? null,
  ])
}

export async function getAdminAnalyticsStats(days: number = 30): Promise<{
  topQueries: TopSearchClick[]
  topResults: TopResultClick[]
  topPages: TopPageVisit[]
  topApis: TopApiExec[]
  app: AdminAppStats
}> {
  const clampedDays = Math.min(Math.max(days, 1), 365)
  const intervalExpr = `${clampedDays} days`

  const [searchStats, topPages, topApis, app] = await Promise.all([
    getSearchClickStats(clampedDays),
    hasTable('page_visit_events').then(exists => exists
      ? query<TopPageVisit>(`
          SELECT page_path, COUNT(*)::INT AS visits
          FROM page_visit_events
          WHERE created_at >= NOW() - $1::INTERVAL
            AND page_path NOT LIKE '/app/%'
          GROUP BY page_path
          ORDER BY visits DESC, page_path ASC
          LIMIT 20
        `, [intervalExpr])
      : Promise.resolve([] as TopPageVisit[])),
    hasTable('api_exec_events').then(exists => exists
      ? query<TopApiExec>(`
          SELECT api_path, method, COUNT(*)::INT AS calls
          FROM api_exec_events
          WHERE created_at >= NOW() - $1::INTERVAL
          GROUP BY api_path, method
          ORDER BY calls DESC, api_path ASC
          LIMIT 20
        `, [intervalExpr])
      : Promise.resolve([] as TopApiExec[])),
    getAdminAppStats(intervalExpr),
  ])

  return {
    topQueries: searchStats.topQueries,
    topResults: searchStats.topResults,
    topPages,
    topApis,
    app,
  }
}

export interface AdminAppStats {
  /** Nombre d'événements par chemin /app/* (ouverture, recherche, fiche…). */
  actions: Array<{ page_path: string; n: number }>
  /** Origine des ouvertures : pwa-installee, pwa-navigateur, app-android-apk. */
  origins: Array<{ origin: string; n: number }>
  /** Médicaments les plus consultés dans l'appli (titre de /app/fiche). */
  topFiches: Array<{ name: string; n: number }>
}

/** Usage de l'appli web/mobile, alimenté par trackAppEvent (préfixe /app/). */
async function getAdminAppStats(intervalExpr: string): Promise<AdminAppStats> {
  const empty: AdminAppStats = { actions: [], origins: [], topFiches: [] }
  if (!await hasTable('page_visit_events')) return empty
  const [actions, origins, topFiches] = await Promise.all([
    query<{ page_path: string; n: number }>(`
      SELECT page_path, COUNT(*)::INT AS n
      FROM page_visit_events
      WHERE created_at >= NOW() - $1::INTERVAL AND page_path LIKE '/app/%'
      GROUP BY page_path
      ORDER BY n DESC, page_path ASC
    `, [intervalExpr]),
    query<{ origin: string; n: number }>(`
      SELECT COALESCE(NULLIF(referrer, ''), 'inconnu') AS origin, COUNT(*)::INT AS n
      FROM page_visit_events
      WHERE created_at >= NOW() - $1::INTERVAL AND page_path = '/app/ouverture'
      GROUP BY 1
      ORDER BY n DESC
    `, [intervalExpr]),
    query<{ name: string; n: number }>(`
      SELECT page_title AS name, COUNT(*)::INT AS n
      FROM page_visit_events
      WHERE created_at >= NOW() - $1::INTERVAL AND page_path = '/app/fiche'
        AND COALESCE(page_title, '') <> ''
      GROUP BY page_title
      ORDER BY n DESC, page_title ASC
      LIMIT 10
    `, [intervalExpr]),
  ])
  return { actions, origins, topFiches }
}

// ─── PAGES & RECHERCHES POPULAIRES (index public) ───────────
/**
 * Le classement affiché sur l'accueil est dérivé du trafic réel
 * (page_visit_events) et des clics de recherche (search_click_events). Il sert
 * à la fois de raccourci pour les visiteurs et de maillage interne : les pages
 * les plus demandées reçoivent un lien depuis la page la plus visitée du site.
 */

export type PopularPage = {
  path: string
  label: string
  visits: number
}

export type PopularSearch = {
  query: string
  clicks: number
}

/** Les chemins sans intérêt dans un index public (accueil, back-office, API). */
const POPULAR_PAGES_EXCLUDED_PATHS = ['/', '/ar', '/admin', '/ar/admin']
const POPULAR_PAGES_EXCLUDED_PREFIXES = ['/admin/', '/ar/admin/', '/api/', '/pro/leads', '/app/']

/** Le titre stocké vient de document.title : il porte le suffixe du site. */
const PAGE_TITLE_SITE_SUFFIX = /\s*[|–—-]\s*(dwadz|pharma\s*dz|pharmaveille[\s-]*dz)\s*$/i
const MAX_POPULAR_LABEL_LENGTH = 80

function cleanPageTitle(raw: string): string {
  const collapsed = raw.replace(/\s+/g, ' ').trim()
  const withoutSuffix = collapsed.replace(PAGE_TITLE_SITE_SUFFIX, '').trim()
  const label = withoutSuffix || collapsed
  if (label.length <= MAX_POPULAR_LABEL_LENGTH) return label
  return `${label.slice(0, MAX_POPULAR_LABEL_LENGTH).replace(/\s+\S*$/, '')}…`
}

/**
 * Repli quand aucune visite n'a enregistré de titre : on reconstruit un libellé
 * lisible à partir du dernier segment parlant de l'URL
 * (/medicament/enregistrement/1943/doliprane-500-mg → « Doliprane 500 mg »).
 */
function labelFromPath(path: string): string {
  const segments = path.split('/').filter(Boolean).filter(seg => seg !== 'ar')
  const meaningful = segments.filter(seg => !/^\d+$/.test(seg))
  const last = meaningful[meaningful.length - 1] ?? segments[segments.length - 1]
  if (!last) return path

  let decoded = last
  try {
    decoded = decodeURIComponent(last)
  } catch {
    // segment mal encodé : on garde la forme brute
  }

  const words = decoded.replace(/[-_]+/g, ' ').replace(/\s+/g, ' ').trim()
  if (!words) return path
  return words.charAt(0).toUpperCase() + words.slice(1)
}

/** Top des pages réellement consultées sur la période, hors accueil et admin. */
export async function getPopularPages(limit: number = 10, days: number = 30): Promise<PopularPage[]> {
  try {
    if (!await hasTable('page_visit_events')) return []

    const clampedLimit = Math.min(Math.max(limit, 1), 50)
    const clampedDays = Math.min(Math.max(days, 1), 365)

    const rows = await query<{ page_path: string; page_title: string | null; visits: number }>(`
      WITH ranked AS (
        SELECT page_path, COUNT(*)::INT AS visits
        FROM page_visit_events
        WHERE created_at >= NOW() - $1::INTERVAL
          AND page_path <> ALL($2::TEXT[])
          AND page_path NOT LIKE ALL($3::TEXT[])
        GROUP BY page_path
        ORDER BY visits DESC, page_path ASC
        LIMIT $4
      )
      SELECT
        ranked.page_path,
        ranked.visits,
        (
          SELECT event.page_title
          FROM page_visit_events event
          WHERE event.page_path = ranked.page_path
            AND COALESCE(event.page_title, '') <> ''
          ORDER BY event.created_at DESC
          LIMIT 1
        ) AS page_title
      FROM ranked
      ORDER BY ranked.visits DESC, ranked.page_path ASC
    `, [
      `${clampedDays} days`,
      POPULAR_PAGES_EXCLUDED_PATHS,
      POPULAR_PAGES_EXCLUDED_PREFIXES.map(prefix => `${prefix}%`),
      clampedLimit,
    ])

    return rows.map(row => ({
      path: row.page_path,
      label: row.page_title ? cleanPageTitle(row.page_title) : labelFromPath(row.page_path),
      visits: row.visits,
    }))
  } catch {
    // L'accueil ne doit jamais tomber à cause d'un bloc secondaire
    return []
  }
}

/** Top des termes tapés dans le moteur de recherche (clic sur un résultat). */
export async function getPopularSearches(limit: number = 10, days: number = 30): Promise<PopularSearch[]> {
  try {
    if (!await hasTable('search_click_events')) return []

    const clampedLimit = Math.min(Math.max(limit, 1), 50)
    const clampedDays = Math.min(Math.max(days, 1), 365)

    const rows = await query<{ query: string; clicks: number }>(`
      SELECT LOWER(TRIM(search_query)) AS query, COUNT(*)::INT AS clicks
      FROM search_click_events
      WHERE created_at >= NOW() - $1::INTERVAL
        AND LENGTH(TRIM(search_query)) >= 2
      GROUP BY LOWER(TRIM(search_query))
      ORDER BY clicks DESC, query ASC
      LIMIT $2
    `, [`${clampedDays} days`, clampedLimit])

    return rows
  } catch {
    return []
  }
}

// ─── ENREGISTREMENTS ──────────────────────────────────────────


export async function getLatestNouveautes(limit = 20): Promise<Enregistrement[]> {
  const hasIsNewFlag = await hasColumn('enregistrements', 'is_new_vs_previous')
  const hasSourceVersion = await hasColumn('enregistrements', 'source_version')

  if (!hasIsNewFlag || !hasSourceVersion) {
    return query<Enregistrement>(`
      SELECT * FROM enregistrements
      ORDER BY date_init DESC NULLS LAST, id DESC
      LIMIT $1
    `, [limit])
  }

  if (!await hasTable('nomenclature_versions')) {
    return query<Enregistrement>(`
      SELECT * FROM enregistrements
      ORDER BY date_init DESC NULLS LAST, id DESC
      LIMIT $1
    `, [limit])
  }

  const latestFromVersion = await query<Enregistrement>(`
    SELECT * FROM enregistrements
    WHERE is_new_vs_previous = TRUE
      AND source_version = (
        SELECT version_label
        FROM nomenclature_versions
        ORDER BY reference_date DESC NULLS LAST, created_at DESC
        LIMIT 1
      )
    ORDER BY date_init DESC NULLS LAST, id DESC
    LIMIT $1
  `, [limit])

  if (latestFromVersion.length > 0) return latestFromVersion

  // Fallback: certaines bases legacy contiennent des enregistrements sans source_version.
  return query<Enregistrement>(`
    SELECT * FROM enregistrements
    ORDER BY date_init DESC NULLS LAST, id DESC
    LIMIT $1
  `, [limit])
}

export async function getRecentEnregistrements(annee: number, limit = 6): Promise<Enregistrement[]> {
  return query<Enregistrement>(`
    SELECT * FROM enregistrements
    WHERE annee = $1
    ORDER BY date_init DESC NULLS LAST, id DESC
    LIMIT $2
  `, [annee, limit])
}

export async function getAllEnregistrements(annee: number, limit = 50): Promise<Enregistrement[]> {
  return query<Enregistrement>(`
    SELECT * FROM enregistrements
    WHERE annee = $1
    ORDER BY date_init DESC NULLS LAST
    LIMIT $2
  `, [annee, limit])
}

export async function getAvailableAnnees(limit = 6): Promise<number[]> {
  const years = await query<{ annee: number | null }>(`
    SELECT DISTINCT annee
    FROM enregistrements
    WHERE annee IS NOT NULL
    ORDER BY annee DESC
    LIMIT $1
  `, [limit])

  return years
    .map((row) => row.annee)
    .filter((annee): annee is number => typeof annee === 'number')
}

export async function getStatsByYear(annee: number) {
  const types = await query<{ type_prod: string; n: string }>(`
    SELECT type_prod, COUNT(*) as n
    FROM enregistrements WHERE annee = $1
    GROUP BY type_prod ORDER BY n DESC
  `, [annee])

  const statuts = await query<{ statut: string; n: string }>(`
    SELECT statut, COUNT(*) as n
    FROM enregistrements WHERE annee = $1
    GROUP BY statut ORDER BY n DESC
  `, [annee])

  const topPays = await query<{ pays: string; n: string }>(`
    SELECT pays, COUNT(*) as n
    FROM enregistrements WHERE annee = $1 AND pays IS NOT NULL
    GROUP BY pays ORDER BY n DESC LIMIT 5
  `, [annee])

  return {
    types:   Object.fromEntries(types.map(r => [r.type_prod, parseInt(r.n)])),
    statuts: Object.fromEntries(statuts.map(r => [r.statut, parseInt(r.n)])),
    topPays: topPays.map(r => [r.pays, parseInt(r.n)] as [string, number]),
  }
}

// ─── GÉNÉRIQUES (substitution) ────────────────────────────────
export async function getGeneriques() {
  const rows = await query<{
    dci: string; nom_marque: string; forme: string; dosage: string;
    labo: string; pays: string; type_prod: string; statut: string; annee: number; cnt: string
  }>(`
    WITH top AS (
      -- Seules les 80 DCI ayant le plus de génériques sont affichées : on ne
      -- transfère que leurs lignes (≈ 10× moins de données que la table entière).
      SELECT dci, COUNT(*) AS cnt
      FROM enregistrements
      WHERE type_prod IN ('GE', 'Gé')
      GROUP BY dci
      HAVING COUNT(*) > 1
      ORDER BY cnt DESC, dci ASC NULLS LAST
      LIMIT 80
    )
    SELECT e.dci, e.nom_marque, e.forme, e.dosage, e.labo, e.pays, e.type_prod, e.statut, e.annee,
           top.cnt
    FROM enregistrements e
    JOIN top ON e.dci IS NOT DISTINCT FROM top.dci
    WHERE e.type_prod IN ('GE', 'Gé')
    ORDER BY e.dci, e.nom_marque
  `)

  // Grouper par DCI côté JS
  const grouped: Record<string, { dci: string; marques: typeof rows; count: number }> = {}
  for (const row of rows) {
    if (!grouped[row.dci]) grouped[row.dci] = { dci: row.dci, marques: [], count: parseInt(row.cnt) }
    grouped[row.dci].marques.push(row)
  }

  return Object.values(grouped)
    .filter(g => g.count > 1)
    .sort((a, b) => b.count - a.count)
    .slice(0, 80)
}

// ─── RETRAITS ─────────────────────────────────────────────────
export async function getRetraits(limit = 100): Promise<Retrait[]> {
  return query<Retrait>(`
    SELECT * FROM retraits
    ORDER BY date_retrait DESC NULLS LAST, id DESC
    LIMIT $1
  `, [limit])
}

/** Échappe % _ \\ pour un ILIKE « contient » */
function likeContains(q: string): string {
  return `%${q.trim().replace(/[\\%_]/g, m => `\\${m}`)}%`
}

/** Clause WHERE commune des retraits : année, motifs (plusieurs), recherche sur nom de marque / DCI. */
const RETRAITS_WHERE = `
  ($1::INT IS NULL OR EXTRACT(YEAR FROM r.date_retrait) = $1)
  AND (cardinality($2::TEXT[]) = 0 OR COALESCE(r.motif_retrait, 'Non précisé') = ANY($2::TEXT[]))
  AND ($3 = '' OR UNACCENT(CONCAT_WS(' ', r.dci, r.nom_marque)) ILIKE UNACCENT($4))
`

/** Retraits paginés ; filtres optionnels : année, motifs (liste), recherche médicament / DCI (accents ignorés). */
export async function getRetraitsPaged(annee: number | null, limit: number, offset: number, q = '', motifs: string[] = []): Promise<Retrait[]> {
  return query<Retrait>(`
    SELECT * FROM retraits r
    WHERE ${RETRAITS_WHERE}
    ORDER BY r.date_retrait DESC NULLS LAST, r.id DESC
    LIMIT $5 OFFSET $6
  `, [annee, motifs, q.trim(), likeContains(q), limit, offset])
}

export async function getRetraitsCount(annee: number | null, q = '', motifs: string[] = []): Promise<number> {
  const row = await queryOne<{ n: string }>(`
    SELECT COUNT(*)::TEXT AS n FROM retraits r WHERE ${RETRAITS_WHERE}
  `, [annee, motifs, q.trim(), likeContains(q)])
  return row ? parseInt(row.n) : 0
}

/** Tous les motifs de retrait distincts, avec leur effectif (pour le filtre à choix multiples). */
export async function getAllMotifs(): Promise<{ motif: string; n: number }[]> {
  const rows = await query<{ motif: string; n: string }>(`
    SELECT COALESCE(motif_retrait, 'Non précisé') AS motif, COUNT(*)::TEXT AS n
    FROM retraits GROUP BY 1 ORDER BY COUNT(*) DESC, 1
  `)
  return rows.map(r => ({ motif: r.motif, n: parseInt(r.n) }))
}

export async function getLastRetraits(limit = 3): Promise<Retrait[]> {
  return query<Retrait>(`
    SELECT * FROM retraits
    WHERE date_retrait IS NOT NULL
    ORDER BY date_retrait DESC
    LIMIT $1
  `, [limit])
}

export async function getMotifStats() {
  return query<{ motif: string; n: string }>(`
    SELECT
      COALESCE(motif_retrait, 'Non précisé') AS motif,
      COUNT(*) AS n
    FROM retraits
    GROUP BY motif_retrait
    ORDER BY n DESC
    LIMIT 8
  `)
}

// ─── NON RENOUVELÉS ───────────────────────────────────────────
export async function getNonRenouveles(limit = 50, offset = 0, q = ''): Promise<NonRenouvele[]> {
  return query<NonRenouvele>(`
    SELECT * FROM non_renouveles n
    WHERE ($1 = '' OR UNACCENT(CONCAT_WS(' ', n.dci, n.nom_marque)) ILIKE UNACCENT($2))
    ORDER BY n.date_final DESC NULLS LAST, n.id DESC
    LIMIT $3 OFFSET $4
  `, [q.trim(), likeContains(q), limit, offset])
}

export async function getNonRenouvelesCount(q = ''): Promise<number> {
  const row = await queryOne<{ n: string }>(`
    SELECT COUNT(*)::TEXT AS n FROM non_renouveles n
    WHERE ($1 = '' OR UNACCENT(CONCAT_WS(' ', n.dci, n.nom_marque)) ILIKE UNACCENT($2))
  `, [q.trim(), likeContains(q)])
  return row ? parseInt(row.n) : 0
}

// ─── NEWSLETTER ───────────────────────────────────────────────
export async function getSubscriberByEmail(email: string): Promise<{ email: string; confirmed: boolean; confirm_token: string } | null> {
  return queryOne<{ email: string; confirmed: boolean; confirm_token: string }>(`
    SELECT email, confirmed, confirm_token FROM newsletter_subscribers WHERE email = $1
  `, [email])
}

export async function addSubscriber(email: string, nom: string | null, confirmToken: string, unsubToken: string) {
  return queryOne(`
    INSERT INTO newsletter_subscribers (email, nom, confirm_token, unsubscribe_token, confirmed)
    VALUES ($1, $2, $3, $4, false)
    ON CONFLICT (email) DO UPDATE SET
      nom = EXCLUDED.nom,
      confirm_token = EXCLUDED.confirm_token,
      unsubscribe_token = EXCLUDED.unsubscribe_token
    RETURNING *
  `, [email, nom, confirmToken, unsubToken])
}

export async function confirmSubscriber(token: string) {
  return queryOne(`
    UPDATE newsletter_subscribers SET confirmed = true
    WHERE confirm_token = $1
    RETURNING email
  `, [token])
}

export async function unsubscribeByToken(token: string) {
  return queryOne(`
    DELETE FROM newsletter_subscribers
    WHERE unsubscribe_token = $1
    RETURNING email
  `, [token])
}

export async function getConfirmedSubscribers() {
  return query<{ email: string; nom: string | null; unsubscribe_token: string }>(`
    SELECT email, nom, unsubscribe_token
    FROM newsletter_subscribers
    WHERE confirmed = true
  `)
}

// ─── FICHE DÉTAIL ──────────────────────────────────────────
export async function getMedicamentById(
  source: string,
  id: number
): Promise<MedicamentDetail | null> {
  if (!['enregistrement', 'retrait', 'non_renouvele'].includes(source)) return null
  const hasCriticalTable = await hasTable('critical_medicaments')

  const getCriticalInfo = async (
    dci: string | null,
    forme: string | null,
    dosage: string | null
  ): Promise<{ isCritical: boolean; classe: string | null }> => {
    if (!hasCriticalTable || !dci || !forme || !dosage) return { isCritical: false, classe: null }
    const row = await queryOne<{ classe_therapeutique: string | null }>(`
      SELECT classe_therapeutique
      FROM critical_medicaments
      WHERE ${dciMatchCondition('dci', '$1')}
        AND dosage_norm = ${normalizedSql('$3')}
        AND ${formeMatchCondition('forme', '$2')}
      LIMIT 1
    `, [dci, forme, dosage])
    return { isCritical: Boolean(row), classe: row?.classe_therapeutique ?? null }
  }

  if (source === 'enregistrement') {
    const row = await queryOne<any>(`SELECT * FROM enregistrements WHERE id = $1`, [id])
    if (!row) return null
    const atc = await getAtcByDci(row.dci)
    const critical = await getCriticalInfo(row.dci ?? null, row.forme ?? null, row.dosage ?? null)
    return {
      source: 'enregistrement',
      id: row.id, n_enreg: row.n_enreg, code: row.code ?? null,
      dci: row.dci, nom_marque: row.nom_marque,
      forme: row.forme ?? null, dosage: row.dosage ?? null,
      conditionnement: row.conditionnement ?? null,
      liste: row.liste ?? null, prescription: row.prescription ?? null,
      obs: row.obs ?? null, labo: row.labo ?? null, pays: row.pays ?? null,
      date_init: row.date_init ?? null, date_final: row.date_final ?? null,
      type_prod: row.type_prod ?? null, statut: row.statut ?? null,
      stabilite: row.stabilite ?? null, annee: row.annee ?? null,
      source_version: row.source_version ?? null,
      is_new_vs_previous: row.is_new_vs_previous ?? null,
      date_retrait: null, motif_retrait: null,
      code_atc: atc?.code_atc ?? null,
      atc_label_fr: atc?.atc_label_fr ?? null,
      atc_label_en: atc?.atc_label_en ?? null,
      atc_label_ar: atc?.atc_label_ar ?? null,
      is_critical: critical.isCritical,
      critical_class_therapeutique: critical.classe,
    }
  }

  if (source === 'retrait') {
    const row = await queryOne<any>(`SELECT * FROM retraits WHERE id = $1`, [id])
    if (!row) return null
    const atc = await getAtcByDci(row.dci)
    const critical = await getCriticalInfo(row.dci ?? null, row.forme ?? null, row.dosage ?? null)
    return {
      source: 'retrait',
      id: row.id, n_enreg: row.n_enreg ?? null, code: row.code ?? null,
      dci: row.dci, nom_marque: row.nom_marque,
      forme: row.forme ?? null, dosage: row.dosage ?? null,
      conditionnement: row.conditionnement ?? null,
      liste: row.liste ?? null, prescription: row.prescription ?? null,
      obs: null, labo: row.labo ?? null, pays: row.pays ?? null,
      date_init: row.date_init ?? null, date_final: null,
      type_prod: row.type_prod ?? null, statut: row.statut ?? null,
      stabilite: null, annee: null, source_version: null, is_new_vs_previous: null,
      date_retrait: row.date_retrait ?? null, motif_retrait: row.motif_retrait ?? null,
      code_atc: atc?.code_atc ?? null,
      atc_label_fr: atc?.atc_label_fr ?? null,
      atc_label_en: atc?.atc_label_en ?? null,
      atc_label_ar: atc?.atc_label_ar ?? null,
      is_critical: critical.isCritical,
      critical_class_therapeutique: critical.classe,
    }
  }

  // non_renouvele
  const row = await queryOne<any>(`SELECT * FROM non_renouveles WHERE id = $1`, [id])
  if (!row) return null
  const atc = await getAtcByDci(row.dci)
  const critical = await getCriticalInfo(row.dci ?? null, row.forme ?? null, row.dosage ?? null)
  return {
    source: 'non_renouvele',
    id: row.id, n_enreg: row.n_enreg ?? null, code: row.code ?? null,
    dci: row.dci, nom_marque: row.nom_marque,
    forme: row.forme ?? null, dosage: row.dosage ?? null,
    conditionnement: row.conditionnement ?? null,
    liste: row.liste ?? null, prescription: row.prescription ?? null,
    obs: row.obs ?? null, labo: row.labo ?? null, pays: row.pays ?? null,
    date_init: row.date_init ?? null, date_final: row.date_final ?? null,
    type_prod: row.type_prod ?? null, statut: row.statut ?? null,
    stabilite: null, annee: null, source_version: null, is_new_vs_previous: null,
    date_retrait: null, motif_retrait: null,
    code_atc: atc?.code_atc ?? null,
    atc_label_fr: atc?.atc_label_fr ?? null,
    atc_label_en: atc?.atc_label_en ?? null,
    atc_label_ar: atc?.atc_label_ar ?? null,
    is_critical: critical.isCritical,
    critical_class_therapeutique: critical.classe,
  }
}

export async function getCriticalMedicaments(
  search: string = '',
  limit: number = 500
): Promise<CriticalMedicament[]> {
  if (!await hasTable('critical_medicaments')) return []
  const q = search.trim()
  return query<CriticalMedicament>(`
    SELECT id, dci, forme, dosage, classe_therapeutique, source_label, created_at
    FROM critical_medicaments
    WHERE (
      $1 = ''
      OR CONCAT_WS(' ', dci, forme, dosage, classe_therapeutique) ILIKE $2
    )
    ORDER BY dci ASC, forme ASC, dosage ASC
    LIMIT $3
  `, [q, `%${q}%`, limit])
}

// ─── MÉDICAMENTS CRITIQUES AVEC CORRESPONDANCES ───────────────

export type CriticalWithMed = {
  critical_id: number
  dci: string
  forme: string
  dosage: string
  classe_therapeutique: string | null
  med_id: number | null
  med_source: 'enregistrement' | 'retrait' | null
  nom_marque: string | null
  n_enreg: string | null
  labo: string | null
  pays: string | null
  statut: string | null
  source_version: string | null
  date_retrait: string | null
  motif_retrait: string | null
  med_forme: string | null
  med_dosage: string | null
  forme_approx: boolean
  /** 'full' = DCI + forme + dosage matched; 'dci_partial' = DCI + (forme OR dosage) matched; 'dci_only' = DCI only; null = no match */
  match_quality: 'full' | 'dci_partial' | 'dci_only' | null
}

export async function getCriticalWithMeds(search: string = ''): Promise<CriticalWithMed[]> {
  if (!await hasTable('critical_medicaments')) return []
  const q = search.trim()

  // LATERAL subquery: match on DCI first (broad), then classify as 'full' or 'dci_only'.
  // This surfaces DCI-only matches so the UI can flag "same DCI, different form/dosage".
  return query<CriticalWithMed>(`
    SELECT
      cm.id                     AS critical_id,
      cm.dci,
      cm.forme,
      cm.dosage,
      cm.classe_therapeutique,
      m.med_id,
      m.med_source,
      m.nom_marque,
      m.n_enreg,
      m.labo,
      m.pays,
      m.statut,
      m.source_version,
      m.date_retrait,
      m.motif_retrait,
      m.med_forme,
      CASE
        WHEN m.med_id IS NULL THEN false
        WHEN UPPER(REGEXP_REPLACE(UNACCENT(COALESCE(m.med_forme, '')), '[^A-Z0-9]+', '', 'g')) = cm.forme_norm THEN false
        ELSE true
      END                       AS forme_approx
    FROM critical_medicaments cm
    LEFT JOIN (
      SELECT
        e.id AS med_id,
        'enregistrement'::TEXT AS med_source,
        e.dci,
        e.forme AS med_forme,
        e.dosage,
        e.nom_marque,
        e.n_enreg,
        e.labo,
        e.pays,
        e.statut,
        e.source_version,
        NULL::DATE AS date_retrait,
        NULL::TEXT AS motif_retrait
      FROM enregistrements e

      UNION ALL

      SELECT
        r.id AS med_id,
        'retrait'::TEXT AS med_source,
        r.dci,
        r.forme AS med_forme,
        r.dosage,
        r.nom_marque,
        r.n_enreg,
        r.labo,
        r.pays,
        r.statut,
        NULL::TEXT AS source_version,
        r.date_retrait,
        r.motif_retrait
      FROM retraits r
    ) m ON (
      UPPER(REGEXP_REPLACE(UNACCENT(COALESCE(m.dci,    '')), '[^A-Z0-9]+', '', 'g')) = cm.dci_norm
      AND UPPER(REGEXP_REPLACE(UNACCENT(COALESCE(m.dosage,  '')), '[^A-Z0-9]+', '', 'g')) = cm.dosage_norm
      AND (
        UPPER(REGEXP_REPLACE(UNACCENT(COALESCE(m.med_forme, '')), '[^A-Z0-9]+', '', 'g')) = cm.forme_norm
        OR (
          LENGTH(cm.forme_norm) >= 4
          AND LEFT(UPPER(REGEXP_REPLACE(UNACCENT(COALESCE(m.med_forme, '')), '[^A-Z0-9]+', '', 'g')), 4)
              = LEFT(cm.forme_norm, 4)
        )
      )
    )
    WHERE (
      $1 = ''
      OR CONCAT_WS(' ', cm.dci, cm.forme, cm.dosage, cm.classe_therapeutique) ILIKE $2
    )
    ORDER BY
      cm.dci ASC,
      cm.forme ASC,
      cm.dosage ASC,
      CASE m.med_source WHEN 'enregistrement' THEN 1 WHEN 'retrait' THEN 2 ELSE 3 END,
      m.nom_marque ASC
  `, [q, `%${q}%`])
}

// ─── MAPPING PRÉ-CALCULÉ (critical_mapping) ──────────────────

export type CriticalMappingRow = {
  id: number
  n_critique: number | null
  classe_therapeutique: string | null
  dci_critique: string
  forme_critique: string | null
  dosage_critique: string | null
  statut_match: 'OUI' | 'A_REVOIR' | null
  score_global: number | null
  score_dci: number | null
  score_forme: number | null
  score_dosage: number | null
  source_base: 'ACTIVE' | 'RETRAIT' | 'NON_RENOUVELE' | null
  n_base: number | null
  code_base: string | null
  n_enregistrement: string | null
  dci_base: string | null
  marque: string | null
  forme_base: string | null
  dosage_base: string | null
  conditionnement: string | null
}

export async function getCriticalMapping(search = ''): Promise<CriticalMappingRow[]> {
  if (!await hasTable('critical_mapping')) return []
  const q = search.trim()
  return query<CriticalMappingRow>(`
    SELECT *
    FROM critical_mapping
    WHERE (
      $1 = ''
      OR CONCAT_WS(' ', dci_critique, forme_critique, dosage_critique,
                        classe_therapeutique, marque, dci_base) ILIKE $2
    )
    ORDER BY
      classe_therapeutique ASC NULLS LAST,
      n_critique ASC NULLS LAST,
      dci_critique ASC,
      score_global DESC NULLS LAST
  `, [q, `%${q}%`])
}

/** Petit échantillon de la liste critique (aperçu espace Outils) */
export async function getCriticalSample(limit = 4): Promise<CriticalMappingRow[]> {
  if (!await hasTable('critical_mapping')) return []
  return query<CriticalMappingRow>(`
    SELECT * FROM critical_mapping
    WHERE dci_critique IS NOT NULL
    ORDER BY classe_therapeutique ASC NULLS LAST, n_critique ASC NULLS LAST, score_global DESC NULLS LAST
    LIMIT $1
  `, [limit])
}

export async function getCriticalCount(): Promise<number> {
  if (!await hasTable('critical_mapping')) return 0
  const row = await queryOne<{ n: string }>(`
    SELECT COUNT(DISTINCT COALESCE(n_critique::TEXT, dci_critique || COALESCE(forme_critique, '') || COALESCE(dosage_critique, '')))::TEXT AS n
    FROM critical_mapping
  `)
  return row ? parseInt(row.n) : 0
}

// ─── SEO : PAGES CIBLÉES ──────────────────────────────────────

export type DciSlug = { dci: string; count: number }
export type FormeSlug = { forme: string; count: number }

/** Tous les médicaments actifs pour une DCI donnée */
export async function getMedicamentsByDci(dci: string, limit = 200): Promise<Enregistrement[]> {
  return query<Enregistrement>(`
    SELECT * FROM enregistrements
    WHERE LOWER(dci) = LOWER($1)
    ORDER BY nom_marque ASC
    LIMIT $2
  `, [dci, limit])
}

/** Toutes les DCI uniques avec leur nombre de médicaments (pour sitemap + pages index) */
export async function getAllDciList(limit = 2000): Promise<DciSlug[]> {
  const rows = await query<{ dci: string; count: string }>(`
    SELECT dci, COUNT(*)::INT AS count
    FROM enregistrements
    WHERE dci IS NOT NULL AND dci <> ''
    GROUP BY dci
    ORDER BY count DESC, dci ASC
    LIMIT $1
  `, [limit])
  return rows.map(r => ({ dci: r.dci, count: parseInt(r.count as unknown as string) }))
}

/** Tous les médicaments actifs pour une forme pharmaceutique */
export async function getMedicamentsByForme(forme: string, limit = 200): Promise<Enregistrement[]> {
  return query<Enregistrement>(`
    SELECT * FROM enregistrements
    WHERE LOWER(forme) = LOWER($1)
    ORDER BY dci ASC, nom_marque ASC
    LIMIT $2
  `, [forme, limit])
}

/** Toutes les formes uniques avec leur nombre de médicaments */
export async function getAllFormeList(limit = 500): Promise<FormeSlug[]> {
  const rows = await query<{ forme: string; count: string }>(`
    SELECT forme, COUNT(*)::INT AS count
    FROM enregistrements
    WHERE forme IS NOT NULL AND forme <> ''
    GROUP BY forme
    ORDER BY count DESC, forme ASC
    LIMIT $1
  `, [limit])
  return rows.map(r => ({ forme: r.forme, count: parseInt(r.count as unknown as string) }))
}

/** Retraits pour une année donnée */
export async function getRetraitsByAnnee(annee: number): Promise<Retrait[]> {
  return query<Retrait>(`
    SELECT * FROM retraits
    WHERE EXTRACT(YEAR FROM date_retrait) = $1
    ORDER BY date_retrait DESC NULLS LAST, id DESC
  `, [annee])
}

/** Toutes les années disponibles dans la table retraits */
export async function getAllRetraitAnnees(): Promise<number[]> {
  const rows = await query<{ annee: number }>(`
    SELECT DISTINCT EXTRACT(YEAR FROM date_retrait)::INT AS annee
    FROM retraits
    WHERE date_retrait IS NOT NULL
    ORDER BY annee DESC
  `)
  return rows.map(r => r.annee)
}

/** Nouveautés pour un mois/année donné (is_new_vs_previous ou date_init) */
export async function getNouveautesByAnneeMois(annee: number, mois: number, limit = 300): Promise<Enregistrement[]> {
  const hasIsNew = await hasColumn('enregistrements', 'is_new_vs_previous')
  if (hasIsNew) {
    return query<Enregistrement>(`
      SELECT * FROM enregistrements
      WHERE is_new_vs_previous = TRUE
        AND EXTRACT(YEAR FROM date_init) = $1
        AND EXTRACT(MONTH FROM date_init) = $2
      ORDER BY nom_marque ASC
      LIMIT $3
    `, [annee, mois, limit])
  }
  return query<Enregistrement>(`
    SELECT * FROM enregistrements
    WHERE EXTRACT(YEAR FROM date_init) = $1
      AND EXTRACT(MONTH FROM date_init) = $2
    ORDER BY nom_marque ASC
    LIMIT $3
  `, [annee, mois, limit])
}

/** Toutes les paires année/mois avec des nouveautés */
export async function getAllNouveauteAnneeMois(): Promise<{ annee: number; mois: number; count: number }[]> {
  const hasIsNew = await hasColumn('enregistrements', 'is_new_vs_previous')
  const whereExtra = hasIsNew ? 'AND is_new_vs_previous = TRUE' : ''
  const rows = await query<{ annee: string; mois: string; count: string }>(`
    SELECT
      EXTRACT(YEAR FROM date_init)::INT AS annee,
      EXTRACT(MONTH FROM date_init)::INT AS mois,
      COUNT(*)::INT AS count
    FROM enregistrements
    WHERE date_init IS NOT NULL ${whereExtra}
    GROUP BY annee, mois
    HAVING COUNT(*) >= 3
    ORDER BY annee DESC, mois DESC
    LIMIT 60
  `)
  return rows.map(r => ({
    annee: parseInt(r.annee as unknown as string),
    mois: parseInt(r.mois as unknown as string),
    count: parseInt(r.count as unknown as string),
  }))
}

/** Substitution : médicaments (actifs + génériques) pour une DCI */
export async function getMedicamentsDciSubstitution(dci: string): Promise<{
  reference: Enregistrement[]
  generiques: Enregistrement[]
}> {
  const all = await query<Enregistrement>(`
    SELECT * FROM enregistrements
    WHERE LOWER(BTRIM(dci)) = LOWER(BTRIM($1))
    ORDER BY type_prod ASC, nom_marque ASC
  `, [dci])
  const reference = all.filter(m => !['GE', 'Gé'].includes(m.type_prod ?? ''))
  const generiques = all.filter(m => ['GE', 'Gé'].includes(m.type_prod ?? ''))
  return { reference, generiques }
}

/**
 * DCI de la nomenclature qui correspondent à un nom « court » saisi dans l'URL
 * de substitution. La nomenclature écrit la DCI avec son sel (« DICLOFENAC
 * SODIQUE », « ATORVASTATINE CALCIQUE TRIHYDRATE EXPRIME EN ATORVASTATINE ») :
 * /substitution/diclofenac ne trouve donc rien en égalité stricte.
 * On retient les DCI qui commencent par le terme (mot entier) ou dont la forme
 * « exprimé en » le cite. Accents et casse ignorés.
 */
export async function getDciCandidatsSubstitution(terme: string): Promise<{ dci: string; n: number }[]> {
  const t = terme.replace(/\s+/g, ' ').trim()
  if (t.length < 3) return []
  const like = t.replace(/[\\%_]/g, m => `\\${m}`)
  return query<{ dci: string; n: number }>(`
    WITH d AS (
      SELECT BTRIM(dci) AS dci, UPPER(UNACCENT(BTRIM(dci))) AS k
      FROM enregistrements
      WHERE dci IS NOT NULL
    ), t AS (SELECT UPPER(UNACCENT($1)) AS v)
    SELECT d.dci, COUNT(*)::INT AS n
    FROM d, t
    WHERE d.k = t.v
       OR d.k LIKE t.v || ' %'
       OR d.k LIKE '% EXPRIM% EN ' || t.v
       OR d.k LIKE '% EXPRIM% EN ' || t.v || ' %'
    GROUP BY d.dci
    ORDER BY n DESC, d.dci
    LIMIT 30
  `, [like])
}

// ─── DIFF ENTRE VERSIONS ──────────────────────────────────────
export type RemovedDrug = {
  id: number
  version_label: string
  n_enreg: string | null
  code: string | null
  dci: string | null
  nom_marque: string | null
  forme: string | null
  dosage: string | null
  labo: string | null
  pays: string | null
  type_prod: string | null
  statut: string | null
}

export async function getDiffData(): Promise<{
  latestVersion: string | null
  previousVersion: string | null
  addedDrugs: Enregistrement[]
  removedDrugs: RemovedDrug[]
  addedCount: number
  removedCount: number
}> {
  const empty = { latestVersion: null, previousVersion: null, addedDrugs: [], removedDrugs: [], addedCount: 0, removedCount: 0 }

  try {
    if (!await hasTable('nomenclature_versions')) return empty

    const versions = await query<{ version_label: string; previous_label: string | null; total_nouveautes: number | null; removed_count: number | null }>(`
      SELECT version_label, previous_label, total_nouveautes, removed_count
      FROM nomenclature_versions
      ORDER BY reference_date DESC NULLS LAST, created_at DESC
      LIMIT 2
    `)
    if (!versions.length) return empty

    const latest = versions[0]
    const latestVersion = latest.version_label
    const previousVersion = latest.previous_label ?? (versions[1]?.version_label ?? null)

    // Médicaments ajoutés dans la version courante
    const hasIsNewFlag = await hasColumn('enregistrements', 'is_new_vs_previous')
    const hasSourceVersion = await hasColumn('enregistrements', 'source_version')

    let addedDrugs: Enregistrement[] = []
    if (hasIsNewFlag && hasSourceVersion) {
      addedDrugs = await query<Enregistrement>(`
        SELECT * FROM enregistrements
        WHERE is_new_vs_previous = TRUE
          AND source_version = $1
        ORDER BY nom_marque
      `, [latestVersion])
    } else if (hasIsNewFlag) {
      addedDrugs = await query<Enregistrement>(`
        SELECT * FROM enregistrements
        WHERE is_new_vs_previous = TRUE
        ORDER BY nom_marque
      `)
    }

    // Médicaments supprimés (table version_removed_drugs)
    let removedDrugs: RemovedDrug[] = []
    if (await hasTable('version_removed_drugs')) {
      removedDrugs = await query<RemovedDrug>(`
        SELECT * FROM version_removed_drugs
        WHERE version_label = $1
        ORDER BY nom_marque
      `, [latestVersion])
    }

    return {
      latestVersion,
      previousVersion,
      addedDrugs,
      removedDrugs,
      addedCount: addedDrugs.length,
      removedCount: removedDrugs.length,
    }
  } catch {
    return empty
  }
}

export async function getLastVersionDate(): Promise<string | null> {
  try {
    if (!await hasTable('nomenclature_versions')) return null
    const row = await queryOne<{ reference_date: string | null }>(`
      SELECT reference_date
      FROM nomenclature_versions
      ORDER BY reference_date DESC NULLS LAST, created_at DESC
      LIMIT 1
    `)
    return row?.reference_date ?? null
  } catch {
    return null
  }
}

// ─── SITEMAP ───────────────────────────────────────────────────
/**
 * Identité minimale de chaque fiche pour le sitemap. On remonte aussi le nom
 * commercial, le dosage et la forme : ils composent le segment descriptif de
 * l'URL canonique, qui doit être celle déclarée aux moteurs.
 */
type MedicamentSitemapRow = {
  source: string
  id: number
  updated_at: string | null
  nom_marque: string
  dosage: string | null
  forme: string | null
}

export async function getAllMedicamentIds(): Promise<MedicamentSitemapRow[]> {
  const cols = `id, nom_marque, dosage, forme, NULL::TEXT AS updated_at`
  type Row = Omit<MedicamentSitemapRow, 'source'>
  const [enregistrements, retraits, nonRenouveles] = await Promise.all([
    query<Row>(`SELECT ${cols} FROM enregistrements ORDER BY id`),
    query<Row>(`SELECT ${cols} FROM retraits ORDER BY id`),
    query<Row>(`SELECT ${cols} FROM non_renouveles ORDER BY id`),
  ])
  return [
    ...enregistrements.map(r => ({ ...r, source: 'enregistrement' })),
    ...retraits.map(r => ({ ...r, source: 'retrait' })),
    ...nonRenouveles.map(r => ({ ...r, source: 'non_renouvele' })),
  ]
}

/**
 * Lettre d'index d'une fiche : initiale du nom commercial, sans accent ;
 * tout ce qui n'est pas A–Z (chiffres, symboles) tombe dans « 0-9 ».
 */
const LETTRE_EXPR = `(
  CASE WHEN translate(UPPER(LEFT(BTRIM(nom_marque), 1)), 'ÀÂÄÉÈÊËÎÏÔÖÙÛÜÇ', 'AAAEEEEIIOOUUUC') ~ '^[A-Z]$'
       THEN LOWER(translate(UPPER(LEFT(BTRIM(nom_marque), 1)), 'ÀÂÄÉÈÊËÎÏÔÖÙÛÜÇ', 'AAAEEEEIIOOUUUC'))
       ELSE '0-9' END
)`

/** Nombre de fiches actives par lettre d'index (clé = slug : « a » … « z », « 0-9 »). */
export async function getLettreCounts(): Promise<Record<string, number>> {
  const rows = await query<{ lettre: string; count: number }>(`
    SELECT ${LETTRE_EXPR} AS lettre, COUNT(*)::INT AS count
    FROM enregistrements
    WHERE nom_marque IS NOT NULL AND BTRIM(nom_marque) <> ''
    GROUP BY 1
  `)
  return Object.fromEntries(rows.map(r => [r.lettre, Number(r.count)]))
}

/** Une page d'index alphabétique : fiches actives dont le nom commence par la lettre. */
export async function getMedicamentsByLettre(
  lettre: string,
  limit: number,
  offset: number
): Promise<Enregistrement[]> {
  return query<Enregistrement>(`
    SELECT * FROM enregistrements
    WHERE nom_marque IS NOT NULL AND BTRIM(nom_marque) <> ''
      AND ${LETTRE_EXPR} = $1
    ORDER BY nom_marque ASC, dosage ASC NULLS LAST, id ASC
    LIMIT $2 OFFSET $3
  `, [lettre, limit, offset])
}

export async function getAlternatifsDCI(dci: string, limit = 8): Promise<Enregistrement[]> {
  return query<Enregistrement>(`
    SELECT * FROM enregistrements
    WHERE UPPER(dci) = UPPER($1)
    ORDER BY nom_marque
    LIMIT $2
  `, [dci, limit])
}

// ─── CODES ATC ────────────────────────────────────────────────

/**
 * Retourne le code ATC et ses ancêtres (hiérarchie complète) pour une DCI donnée.
 * Retourne un tableau vide si la table n'existe pas ou si la DCI n'est pas mappée.
 */
export async function getAtcHierarchyByDci(dci: string): Promise<AtcCode[]> {
  const hasMappingTable = await hasTable('dci_atc_mapping')
  const hasAtcTable = await hasTable('atc_codes')
  if (!hasMappingTable || !hasAtcTable) return []

  try {
    const [arA, arP] = await Promise.all([atcLabelAr('a'), atcLabelAr('p')])
    return await query<AtcCode>(`
      WITH RECURSIVE atc_tree AS (
        -- Nœud de départ : le code ATC niveau 5 de la DCI
        SELECT a.code, a.parent_code, a.niveau, a.label_en, a.label_fr, ${arA} AS label_ar
        FROM dci_atc_mapping m
        JOIN atc_codes a ON a.code = m.code_atc
        WHERE m.dci = UPPER(TRIM($1))

        UNION ALL

        -- Remonter la hiérarchie jusqu'au niveau 1
        SELECT p.code, p.parent_code, p.niveau, p.label_en, p.label_fr, ${arP} AS label_ar
        FROM atc_codes p
        JOIN atc_tree c ON p.code = c.parent_code
      )
      SELECT * FROM atc_tree
      ORDER BY niveau ASC
    `, [dci])
  } catch {
    return []
  }
}

/**
 * Retourne uniquement le code ATC niveau 5 (et son libellé) pour une DCI.
 * Utilisé pour les listes/cartes où on n'a pas besoin de la hiérarchie complète.
 */
export async function getAtcByDci(dci: string): Promise<{ code_atc: string; atc_label_fr: string | null; atc_label_en: string | null; atc_label_ar: string | null } | null> {
  const hasMappingTable = await hasTable('dci_atc_mapping')
  const hasAtcTable = await hasTable('atc_codes')
  if (!hasMappingTable || !hasAtcTable) return null

  try {
    const ar = await atcLabelAr('a')
    return await queryOne<{ code_atc: string; atc_label_fr: string | null; atc_label_en: string | null; atc_label_ar: string | null }>(`
      SELECT m.code_atc, a.label_fr AS atc_label_fr, a.label_en AS atc_label_en, ${ar} AS atc_label_ar
      FROM dci_atc_mapping m
      JOIN atc_codes a ON a.code = m.code_atc
      WHERE m.dci = UPPER(TRIM($1))
    `, [dci])
  } catch {
    return null
  }
}

// ─── NAVIGATION PAR CLASSE THÉRAPEUTIQUE (ATC) ───────────────

export type AtcNavNode = {
  code: string
  parent_code: string | null
  niveau: number
  label_fr: string | null
  label_en: string | null
  label_ar?: string | null
  /** Nombre de DCI de la nomenclature mappées sous ce code (descendants inclus) */
  dci_count: number
}

export type AtcDciEntry = {
  dci: string
  code_atc: string
  atc_label_fr: string | null
  atc_label_en: string | null
  atc_label_ar?: string | null
  nb_produits: number
}

async function hasAtcTables(): Promise<boolean> {
  const [codes, mapping] = await Promise.all([hasTable('atc_codes'), hasTable('dci_atc_mapping')])
  return codes && mapping
}

export type AtcReferentielLigne = {
  code: string
  parent_code: string | null
  niveau: number
  label_fr: string | null
  label_en: string | null
  label_ar: string | null
  /** DCI de la nomenclature mappées sous ce code */
  dci_count: number
  /** fiches de la nomenclature dont la DCI est mappée sous ce code */
  medicaments: number
}

/**
 * Page « Terminologies » : liste des codes ATC (tous niveaux), filtrable et paginée.
 * `utilises` ne garde que les codes qui ont au moins une DCI de la nomenclature en dessous (le code lui-même ou un
 * descendant) ; ces codes sont obtenus en prenant les préfixes de chaque code niveau 5 (longueurs 1, 3, 4, 5, 7),
 * ce qui évite un LIKE par ligne de atc_codes.
 */
export async function listAtcPourReferentiel(opts: {
  niveau?: number
  q?: string
  code?: string
  utilises?: boolean
  offset?: number
  limit?: number
}): Promise<{ rows: AtcReferentielLigne[]; total: number; disponible: boolean }> {
  if (!await hasAtcTables()) return { rows: [], total: 0, disponible: false }
  try {
    const ar = await atcLabelAr('a')
    const limit = Math.min(Math.max(opts.limit ?? 100, 1), 200)
    const offset = Math.max(opts.offset ?? 0, 0)
    const params: any[] = []
    const where: string[] = []
    if (opts.niveau && opts.niveau >= 1 && opts.niveau <= 5) { params.push(opts.niveau); where.push(`a.niveau = $${params.length}`) }
    if (opts.code) { params.push(opts.code.toUpperCase().trim()); where.push(`a.code = $${params.length}`) }
    const q = opts.q?.trim()
    if (q) {
      params.push(`%${q}%`)
      const n = params.length
      where.push(`(a.code ILIKE $${n} OR UNACCENT(COALESCE(a.label_fr, '')) ILIKE UNACCENT($${n}) OR UNACCENT(COALESCE(a.label_en, '')) ILIKE UNACCENT($${n}) OR COALESCE(${ar}, '') ILIKE $${n})`)
    }
    const cte = opts.utilises
      ? `WITH used AS (
           SELECT DISTINCT unnest(ARRAY[left(code_atc, 1), left(code_atc, 3), left(code_atc, 4), left(code_atc, 5), left(code_atc, 7)]) AS code
           FROM dci_atc_mapping
         )`
      : ''
    if (opts.utilises) where.push(`a.code IN (SELECT code FROM used)`)
    const clause = where.length ? `WHERE ${where.join(' AND ')}` : ''
    const total = await queryOne<{ n: number }>(`${cte} SELECT COUNT(*)::INT AS n FROM atc_codes a ${clause}`, params)
    const rows = await query<AtcReferentielLigne>(`
      ${cte}
      SELECT
        a.code, a.parent_code, a.niveau, a.label_fr, a.label_en, ${ar} AS label_ar,
        (SELECT COUNT(DISTINCT m.dci) FROM dci_atc_mapping m WHERE m.code_atc LIKE a.code || '%')::INT AS dci_count,
        (SELECT COUNT(*) FROM enregistrements e JOIN dci_atc_mapping m ON m.dci = e.dci WHERE m.code_atc LIKE a.code || '%')::INT AS medicaments
      FROM atc_codes a
      ${clause}
      ORDER BY a.code
      LIMIT ${limit} OFFSET ${offset}
    `, params)
    return { rows, total: total?.n ?? rows.length, disponible: true }
  } catch {
    return { rows: [], total: 0, disponible: false }
  }
}

/** Les 14 groupes anatomiques (niveau 1), avec le nombre de DCI mappées */
export async function getAtcRootsWithCounts(): Promise<AtcNavNode[]> {
  if (!await hasAtcTables()) return []
  try {
    const ar = await atcLabelAr('a')
    return await query<AtcNavNode>(`
      SELECT
        a.code, a.parent_code, a.niveau, a.label_fr, a.label_en, ${ar} AS label_ar,
        (SELECT COUNT(DISTINCT m.dci) FROM dci_atc_mapping m WHERE m.code_atc LIKE a.code || '%')::INT AS dci_count
      FROM atc_codes a
      WHERE a.niveau = 1
      ORDER BY a.code
    `)
  } catch {
    return []
  }
}

export async function getAtcNode(code: string): Promise<AtcCode | null> {
  if (!await hasAtcTables()) return null
  try {
    const ar = await atcLabelAr('atc_codes')
    return await queryOne<AtcCode>(`
      SELECT code, parent_code, niveau, label_fr, label_en, ${ar} AS label_ar
      FROM atc_codes
      WHERE code = UPPER(TRIM($1))
    `, [code])
  } catch {
    return null
  }
}

/** Sous-classes directes d'un code ATC, avec le nombre de DCI mappées sous chacune */
export async function getAtcChildrenWithCounts(code: string): Promise<AtcNavNode[]> {
  if (!await hasAtcTables()) return []
  try {
    const ar = await atcLabelAr('a')
    return await query<AtcNavNode>(`
      SELECT
        a.code, a.parent_code, a.niveau, a.label_fr, a.label_en, ${ar} AS label_ar,
        (SELECT COUNT(DISTINCT m.dci) FROM dci_atc_mapping m WHERE m.code_atc LIKE a.code || '%')::INT AS dci_count
      FROM atc_codes a
      WHERE a.parent_code = UPPER(TRIM($1))
      ORDER BY a.code
    `, [code])
  } catch {
    return []
  }
}

/** Ancêtres d'un code ATC (niveau 1 → parent direct), pour le fil d'Ariane */
export async function getAtcAncestors(code: string): Promise<AtcCode[]> {
  if (!await hasAtcTables()) return []
  try {
    const ar = await atcLabelAr('p')
    const rows = await query<AtcCode>(`
      WITH RECURSIVE atc_up AS (
        SELECT p.code, p.parent_code, p.niveau, p.label_en, p.label_fr, ${ar} AS label_ar
        FROM atc_codes c
        JOIN atc_codes p ON p.code = c.parent_code
        WHERE c.code = UPPER(TRIM($1))

        UNION ALL

        SELECT p.code, p.parent_code, p.niveau, p.label_en, p.label_fr, ${ar} AS label_ar
        FROM atc_codes p
        JOIN atc_up c ON p.code = c.parent_code
      )
      SELECT * FROM atc_up
      ORDER BY niveau ASC
    `, [code])
    return rows
  } catch {
    return []
  }
}

/** DCI de la nomenclature mappées sous un préfixe ATC, avec le nombre de spécialités enregistrées */
export async function getDcisByAtcPrefix(code: string, limit = 300): Promise<AtcDciEntry[]> {
  if (!await hasAtcTables()) return []
  try {
    const ar = await atcLabelAr('a')
    return await query<AtcDciEntry>(`
      SELECT
        m.dci,
        m.code_atc,
        a.label_fr AS atc_label_fr,
        a.label_en AS atc_label_en,
        ${ar} AS atc_label_ar,
        COALESCE(e.nb, 0)::INT AS nb_produits
      FROM dci_atc_mapping m
      JOIN atc_codes a ON a.code = m.code_atc
      LEFT JOIN (
        SELECT UPPER(TRIM(dci)) AS dci_norm, COUNT(*) AS nb
        FROM enregistrements
        GROUP BY UPPER(TRIM(dci))
      ) e ON e.dci_norm = m.dci
      WHERE m.code_atc LIKE UPPER(TRIM($1)) || '%'
      ORDER BY m.code_atc, m.dci
      LIMIT $2
    `, [code, limit])
  } catch {
    return []
  }
}

// ─── LABORATOIRES ─────────────────────────────────────────────

export type LaboSummary = {
  labo: string
  slug: string
  total_enregistres: number
  total_retraits: number
  total_non_renouveles: number
  pays_origine: string | null
}

export type LaboStats = {
  labo: string
  slug: string
  total_enregistres: number
  total_actifs: number
  total_retraits: number
  total_non_renouveles: number
  pays_origine: string | null
}

export type LaboNouveauteParAnnee = {
  annee: number
  nb: number
}

export type LaboDciItem = {
  dci: string
  nb: number
}

export type LaboLocalImporte = {
  local: number
  importe: number
  inconnu: number
}

/** Convertit un nom de labo en slug URL-safe */
export function laboToSlug(name: string): string {
  return name
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

/** Expression SQL pour normaliser un nom de labo en slug */
const LABO_SLUG_EXPR = `LOWER(REGEXP_REPLACE(COALESCE(labo, ''), '[^a-zA-Z0-9]+', '-', 'g'))`

/**
 * Liste tous les laboratoires distincts avec leurs compteurs.
 * Triés par nombre de produits enregistrés décroissant.
 */
export async function getAllLaboratoires(): Promise<LaboSummary[]> {
  const rows = await query<{
    labo: string
    total_enregistres: string
    total_retraits: string
    total_non_renouveles: string
    pays_origine: string | null
  }>(`
    SELECT
      e.labo,
      COUNT(*)::INT AS total_enregistres,
      COALESCE(r.nb, 0)::INT AS total_retraits,
      COALESCE(n.nb, 0)::INT AS total_non_renouveles,
      (SELECT pays FROM enregistrements WHERE labo = e.labo AND pays IS NOT NULL LIMIT 1) AS pays_origine
    FROM enregistrements e
    LEFT JOIN (
      SELECT labo, COUNT(*) AS nb FROM retraits WHERE labo IS NOT NULL GROUP BY labo
    ) r ON r.labo = e.labo
    LEFT JOIN (
      SELECT labo, COUNT(*) AS nb FROM non_renouveles WHERE labo IS NOT NULL GROUP BY labo
    ) n ON n.labo = e.labo
    WHERE e.labo IS NOT NULL AND e.labo != ''
    GROUP BY e.labo, r.nb, n.nb
    ORDER BY COUNT(*) DESC
  `)

  return rows.map(r => ({
    labo: r.labo,
    slug: laboToSlug(r.labo),
    total_enregistres: parseInt(String(r.total_enregistres)),
    total_retraits: parseInt(String(r.total_retraits)),
    total_non_renouveles: parseInt(String(r.total_non_renouveles)),
    pays_origine: r.pays_origine,
  }))
}

/**
 * Trouve le nom exact du labo correspondant à un slug.
 */
export async function getLaboNameBySlug(slug: string): Promise<string | null> {
  const row = await queryOne<{ labo: string }>(`
    SELECT labo FROM enregistrements
    WHERE ${LABO_SLUG_EXPR} = $1 AND labo IS NOT NULL
    LIMIT 1
  `, [slug])
  return row?.labo ?? null
}

/**
 * Statistiques globales d'un laboratoire.
 */
export async function getLaboStats(laboName: string): Promise<LaboStats | null> {
  const slug = laboToSlug(laboName)
  const row = await queryOne<{
    labo: string
    total_enregistres: string
    total_actifs: string
    total_retraits: string
    total_non_renouveles: string
    pays_origine: string | null
  }>(`
    SELECT
      $1::TEXT AS labo,
      (SELECT COUNT(*) FROM enregistrements WHERE labo = $1)::INT AS total_enregistres,
      (SELECT COUNT(*) FROM enregistrements WHERE labo = $1 AND statut = 'A')::INT AS total_actifs,
      (SELECT COUNT(*) FROM retraits WHERE labo = $1)::INT AS total_retraits,
      (SELECT COUNT(*) FROM non_renouveles WHERE labo = $1)::INT AS total_non_renouveles,
      (SELECT pays FROM enregistrements WHERE labo = $1 AND pays IS NOT NULL LIMIT 1) AS pays_origine
  `, [laboName])

  if (!row) return null

  return {
    labo: row.labo,
    slug,
    total_enregistres: parseInt(String(row.total_enregistres)),
    total_actifs: parseInt(String(row.total_actifs)),
    total_retraits: parseInt(String(row.total_retraits)),
    total_non_renouveles: parseInt(String(row.total_non_renouveles)),
    pays_origine: row.pays_origine,
  }
}

/**
 * Répartition des nouveaux enregistrements par année pour un labo.
 */
export async function getLaboNouveautesByYear(laboName: string): Promise<LaboNouveauteParAnnee[]> {
  const rows = await query<{ annee: string; nb: string }>(`
    SELECT annee::TEXT, COUNT(*)::TEXT AS nb
    FROM enregistrements
    WHERE labo = $1 AND annee IS NOT NULL
    GROUP BY annee
    ORDER BY annee ASC
  `, [laboName])
  return rows.map(r => ({ annee: parseInt(r.annee), nb: parseInt(r.nb) }))
}

/**
 * Portefeuille par DCI (top substances actives du labo).
 */
export async function getLaboPortfolioDCI(laboName: string, limit = 30): Promise<LaboDciItem[]> {
  const rows = await query<{ dci: string; nb: string }>(`
    SELECT dci, COUNT(*)::TEXT AS nb
    FROM enregistrements
    WHERE labo = $1 AND dci IS NOT NULL AND dci != ''
    GROUP BY dci
    ORDER BY COUNT(*) DESC
    LIMIT $2
  `, [laboName, limit])
  return rows.map(r => ({ dci: r.dci, nb: parseInt(r.nb) }))
}

/**
 * Répartition local / importé pour un labo.
 * Local = pays contient 'algérie' ou 'algerie' (insensible casse/accents)
 */
export async function getLaboLocalImporte(laboName: string): Promise<LaboLocalImporte> {
  const row = await queryOne<{ local: string; importe: string; inconnu: string }>(`
    SELECT
      SUM(CASE WHEN LOWER(unaccent(COALESCE(pays,''))) LIKE '%algerie%' THEN 1 ELSE 0 END)::TEXT AS local,
      SUM(CASE WHEN pays IS NOT NULL AND LOWER(unaccent(pays)) NOT LIKE '%algerie%' THEN 1 ELSE 0 END)::TEXT AS importe,
      SUM(CASE WHEN pays IS NULL OR pays = '' THEN 1 ELSE 0 END)::TEXT AS inconnu
    FROM enregistrements
    WHERE labo = $1
  `, [laboName])

  return {
    local: parseInt(row?.local ?? '0'),
    importe: parseInt(row?.importe ?? '0'),
    inconnu: parseInt(row?.inconnu ?? '0'),
  }
}

/**
 * Liste des enregistrements d'un labo (paginés).
 */
export async function getLaboProducts(laboName: string, limit = 200, offset = 0) {
  return query<{
    id: number; source: string; n_enreg: string | null; dci: string; nom_marque: string;
    forme: string | null; dosage: string | null; statut: string | null; annee: number | null;
  }>(`
    SELECT
      id,
      'enregistrement' AS source,
      n_enreg,
      dci,
      nom_marque,
      forme,
      dosage,
      statut,
      annee
    FROM enregistrements
    WHERE labo = $1
    ORDER BY nom_marque ASC
    LIMIT $2 OFFSET $3
  `, [laboName, limit, offset])
}

// ─── COMPARATEUR MARCHÉ ────────────────────────────────────────

export type MarketLocalImporte = {
  local: number
  importe: number
  inconnu: number
}

export type MarketTypeBreakdown = {
  type_prod: string
  nb: number
}

export type MarketTopLabo = {
  labo: string
  nb: number
  algerie: number
  etranger: number
  inconnu: number
}

export type MarketTopDci = {
  dci: string
  nb_marques: number
  nb_enreg: number
}

export type MarketEvolutionAnnee = {
  annee: number
  nb: number
  local: number
  importe: number
}

export type MarketComparatorData = {
  localImporte: MarketLocalImporte
  typeBreakdown: MarketTypeBreakdown[]
  topLabos: MarketTopLabo[]
  topDciConcurrence: MarketTopDci[]
  evolutionAnnuelle: MarketEvolutionAnnee[]
}

export async function getMarketComparatorData(): Promise<MarketComparatorData> {
  const [localImporteRow, typeRows, laboRows, dciRows, evolutionRows] = await Promise.all([
    queryOne<{ local: string; importe: string; inconnu: string }>(`
      SELECT
        SUM(CASE WHEN statut = 'F' THEN 1 ELSE 0 END)::TEXT AS local,
        SUM(CASE WHEN statut IS NOT NULL AND statut != 'F' THEN 1 ELSE 0 END)::TEXT AS importe,
        SUM(CASE WHEN statut IS NULL OR statut = '' THEN 1 ELSE 0 END)::TEXT AS inconnu
      FROM enregistrements
    `),
    query<{ type_prod: string; nb: string }>(`
      SELECT type_prod, COUNT(*)::TEXT AS nb
      FROM enregistrements
      WHERE type_prod IS NOT NULL AND type_prod != ''
      GROUP BY type_prod
      ORDER BY COUNT(*) DESC
    `),
    query<{ labo: string; nb: string; algerie: string; etranger: string; inconnu: string }>(`
      SELECT
        labo,
        COUNT(*)::TEXT AS nb,
        SUM(
          CASE
            WHEN pays IS NOT NULL
             AND (
               LOWER(pays) LIKE '%alg%'
               OR LOWER(pays) LIKE '%dz%'
               OR pays LIKE '%الجزائر%'
             )
            THEN 1
            ELSE 0
          END
        )::TEXT AS algerie,
        SUM(
          CASE
            WHEN pays IS NOT NULL
             AND pays != ''
             AND NOT (
               LOWER(pays) LIKE '%alg%'
               OR LOWER(pays) LIKE '%dz%'
               OR pays LIKE '%الجزائر%'
             )
            THEN 1
            ELSE 0
          END
        )::TEXT AS etranger,
        SUM(CASE WHEN pays IS NULL OR pays = '' THEN 1 ELSE 0 END)::TEXT AS inconnu
      FROM enregistrements
      WHERE labo IS NOT NULL AND labo != ''
      GROUP BY labo
      ORDER BY COUNT(*) DESC
      LIMIT 200
    `),
    query<{ dci: string; nb_marques: string; nb_enreg: string }>(`
      SELECT
        dci,
        COUNT(DISTINCT nom_marque)::TEXT AS nb_marques,
        COUNT(*)::TEXT AS nb_enreg
      FROM enregistrements
      WHERE dci IS NOT NULL AND dci != ''
      GROUP BY dci
      HAVING COUNT(DISTINCT nom_marque) > 1
      ORDER BY COUNT(DISTINCT nom_marque) DESC
      LIMIT 20
    `),
    query<{ annee: string; nb: string; local: string; importe: string }>(`
      SELECT
        annee::TEXT,
        COUNT(*)::TEXT AS nb,
        SUM(CASE WHEN statut = 'F' THEN 1 ELSE 0 END)::TEXT AS local,
        SUM(CASE WHEN statut IS NOT NULL AND statut != 'F' THEN 1 ELSE 0 END)::TEXT AS importe
      FROM enregistrements
      WHERE annee IS NOT NULL
      GROUP BY annee
      ORDER BY annee ASC
    `),
  ])

  return {
    localImporte: {
      local: parseInt(localImporteRow?.local ?? '0'),
      importe: parseInt(localImporteRow?.importe ?? '0'),
      inconnu: parseInt(localImporteRow?.inconnu ?? '0'),
    },
    typeBreakdown: typeRows.map(r => ({ type_prod: r.type_prod, nb: parseInt(r.nb) })),
    topLabos: laboRows.map(r => ({
      labo: r.labo,
      nb: parseInt(r.nb),
      algerie: parseInt(r.algerie),
      etranger: parseInt(r.etranger),
      inconnu: parseInt(r.inconnu),
    })),
    topDciConcurrence: dciRows.map(r => ({
      dci: r.dci,
      nb_marques: parseInt(r.nb_marques),
      nb_enreg: parseInt(r.nb_enreg),
    })),
    evolutionAnnuelle: evolutionRows.map(r => ({
      annee: parseInt(r.annee),
      nb: parseInt(r.nb),
      local: parseInt(r.local),
      importe: parseInt(r.importe),
    })),
  }
}

/**
 * Slugs de tous les labos (pour sitemap et génération statique).
 */
export async function getAllLaboSlugs(): Promise<{ slug: string; labo: string }[]> {
  const rows = await query<{ labo: string }>(`
    SELECT DISTINCT labo FROM enregistrements
    WHERE labo IS NOT NULL AND labo != ''
    ORDER BY labo
  `)
  return rows.map(r => ({ labo: r.labo, slug: laboToSlug(r.labo) }))
}

// Clé de famille de marque — doit rester identique à marqueSlug() (lib/marque.ts).
const MARQUE_SLUG_SQL = `btrim(regexp_replace(lower(split_part(btrim(nom_marque), ' ', 1)), '[^a-z0-9]+', '-', 'g'), '-')`

/** Présentations actives dont le premier mot du nom commercial correspond au slug. */
export async function getMedicamentsByMarque(slug: string, limit = 300): Promise<Enregistrement[]> {
  return query<Enregistrement>(`
    SELECT * FROM enregistrements
    WHERE ${MARQUE_SLUG_SQL} = $1
    ORDER BY nom_marque ASC, dosage ASC, forme ASC
    LIMIT $2
  `, [slug, limit])
}

/** Familles de marque comptant au moins `minCount` présentations (sitemap). */
export async function getAllMarqueFamilies(minCount = 2): Promise<{ slug: string; count: number }[]> {
  const rows = await query<{ slug: string; count: string }>(`
    SELECT slug, COUNT(*)::INT AS count
    FROM (
      SELECT ${MARQUE_SLUG_SQL} AS slug
      FROM enregistrements
      WHERE nom_marque IS NOT NULL AND btrim(nom_marque) <> ''
    ) f
    WHERE slug <> ''
    GROUP BY slug
    HAVING COUNT(*) >= $1
    ORDER BY count DESC, slug ASC
  `, [minCount])
  return rows.map(r => ({ slug: r.slug, count: parseInt(r.count as unknown as string) }))
}


// ─── ANALYSE D'UNE FICHE (équivalents exacts, laboratoire) ────

export type MedicamentInsightsData = {
  /** Autres présentations de même DCI, même dosage et même forme. */
  equivalents: { id: number; nom_marque: string; dosage: string | null; forme: string | null; labo: string | null; statut: string | null }[]
  equivalents_total: number
  equivalents_labos: number
  equivalents_locaux: number
  /** Toutes les présentations actives de la DCI (hors la fiche). */
  dci_total: number
  /** Autres produits actifs du même laboratoire (hors la fiche). */
  labo_total: number
}

const norm = (col: string) => `lower(regexp_replace(coalesce(${col}, ''), '\\s+', '', 'g'))`

export async function getMedicamentInsightsData(med: {
  id: number
  dci: string | null
  dosage: string | null
  forme: string | null
  labo: string | null
}): Promise<MedicamentInsightsData> {
  const dci = (med.dci ?? '').trim()
  const eq = dci
    ? await query<{ id: number; nom_marque: string; dosage: string | null; forme: string | null; labo: string | null; statut: string | null }>(`
        SELECT id, nom_marque, dosage, forme, labo, statut FROM enregistrements
        WHERE UPPER(btrim(dci)) = UPPER($1) AND id <> $2
          AND ${norm('dosage')} = ${norm('$3')}
          AND ${norm('forme')} = ${norm('$4')}
        ORDER BY nom_marque, id
        LIMIT 300
      `, [dci, med.id, med.dosage, med.forme])
    : []
  const [dciRow, laboRow] = await Promise.all([
    dci
      ? queryOne<{ n: number }>(`SELECT COUNT(*)::INT AS n FROM enregistrements WHERE UPPER(btrim(dci)) = UPPER($1) AND id <> $2`, [dci, med.id])
      : Promise.resolve(null),
    med.labo
      ? queryOne<{ n: number }>(`SELECT COUNT(*)::INT AS n FROM enregistrements WHERE labo = $1 AND id <> $2`, [med.labo, med.id])
      : Promise.resolve(null),
  ])
  const labos = new Set(eq.map(e => (e.labo ?? '').trim().toUpperCase()).filter(Boolean))
  return {
    equivalents: eq.slice(0, 8),
    equivalents_total: eq.length,
    equivalents_labos: labos.size,
    equivalents_locaux: eq.filter(e => e.statut === 'F').length,
    dci_total: dciRow?.n ?? 0,
    labo_total: laboRow?.n ?? 0,
  }
}
