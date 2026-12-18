/**
 * Dashboard d'audience de l'administration (/admin/analytics).
 *
 * Toutes les dates sont exprimées en heure algérienne (Africa/Algiers) : un
 * « jour » va de minuit à minuit à Alger, pas en UTC.
 *
 * Vocabulaire (aligné sur Plausible / GA4) :
 *   - page vue  : un événement page_visit_events
 *   - visiteur  : une empreinte anonyme (visitor_hash) sur une journée
 *   - visite    : une session = suite de pages vues d'un même visiteur sans
 *                 pause de plus de 30 minutes
 *   - rebond    : visite d'une seule page
 *
 * Les métriques visiteurs/visites exigent sql/45_analytics_visiteurs.sql ;
 * sans elle, seules les pages vues sont disponibles (`enriched: false`).
 */
import { query } from './db'

const TZ = 'Africa/Algiers'
const SESSION_GAP = `interval '30 minutes'`

/** Début de la période courante / précédente ($1 = nombre de jours). */
const CUR_START = `((date_trunc('day', NOW() AT TIME ZONE '${TZ}') - ($1::int - 1) * interval '1 day') AT TIME ZONE '${TZ}')`
const PREV_START = `((date_trunc('day', NOW() AT TIME ZONE '${TZ}') - (2 * $1::int - 1) * interval '1 day') AT TIME ZONE '${TZ}')`
/**
 * La période courante s'arrête « maintenant » : la précédente est coupée à la
 * même durée (hier jusqu'à la même heure, etc.) pour comparer à périmètre égal.
 */
const SAME_ELAPSED = (col: string) => `(${col} >= ${CUR_START} OR ${col} < NOW() - $1::int * interval '1 day')`
/** Audience du site : ni l'appli (/app/*), ni l'administration. */
const SITE = `page_path NOT LIKE '/app/%' AND page_path NOT LIKE '/admin%'`

async function safe<T>(fn: () => Promise<T>, fallback: T): Promise<T> {
  try {
    return await fn()
  } catch (err) {
    console.error('[admin-analytics]', err instanceof Error ? err.message : err)
    return fallback
  }
}

export type Totals = {
  pageviews: number
  visitors: number
  sessions: number
  bounceRate: number | null
  avgDuration: number | null
  pagesPerSession: number | null
}

export type DailyRow = {
  day: string
  pageviews: number
  visitors: number
  sessions: number
  bounceRate: number | null
  searchClicks: number
}

export type Breakdown = { label: string; value: number; visitors?: number }

export type AnalyticsDashboard = {
  days: number
  enriched: boolean
  /**
   * Première page vue portant une empreinte visiteur (null : aucune encore).
   * Les visites antérieures n'ont que la page vue : elles ne comptent ni dans
   * les visiteurs ni dans les visites.
   */
  trackingSince: string | null
  /** Début de la période affichée (minuit, heure d'Alger). */
  periodStart: string
  /** Répartition heure par heure, seulement pour « Aujourd'hui » (days = 1). */
  hourly: Array<{ hour: number; pageviews: number; visitors: number }> | null
  generatedAt: string
  totals: Totals
  previous: Totals
  daily: DailyRow[]
  heatmap: Array<{ dow: number; hour: number; n: number }>
  topPages: Array<{ path: string; title: string | null; pageviews: number; visitors: number }>
  entryPages: Breakdown[]
  sections: Breakdown[]
  languages: Breakdown[]
  sources: Breakdown[]
  devices: Breakdown[]
  browsers: Breakdown[]
  os: Breakdown[]
  countries: Breakdown[]
  /** Visiteurs d'Algérie par wilaya (code 01-58 ; « Inconnu » : non déterminée). Vide sans la migration 46. */
  wilayas: Breakdown[]
  realtime: {
    activeVisitors: number | null
    pageviews30m: number
    recent: Array<{ at: string; path: string; title: string | null; device: string | null; country: string | null; source: string | null }>
  }
  search: {
    total: number
    previous: number
    topQueries: Array<{ search_query: string; clicks: number }>
    topResults: Array<{ result_source: string; result_id: number; result_name: string; result_dci: string; clicks: number }>
  }
  /**
   * Contrôle croisé avec les « Pages vues » d'AdSense, qui compte chaque page
   * chargée avec le code d'annonces, y compris l'appli /app ouverte dans un
   * navigateur (PWA). Les versions Android natives n'affichent pas AdSense.
   */
  adsenseComparable: {
    site: number
    /** Ouvertures de l'appli /app dans un navigateur (PWA), seules à afficher AdSense. */
    appWeb: number
    total: number
  }
  app: {
    daily: Array<{ day: string; events: number; users: number }>
    actions: Array<{ page_path: string; n: number }>
    origins: Array<{ origin: string; n: number }>
    topFiches: Array<{ name: string; n: number }>
  }
  topApis: Array<{ api_path: string; method: string; calls: number }>
}

const EMPTY_TOTALS: Totals = { pageviews: 0, visitors: 0, sessions: 0, bounceRate: null, avgDuration: null, pagesPerSession: null }

async function tableColumns(): Promise<{ visits: boolean; enriched: boolean; clicks: boolean; apis: boolean; wilaya: boolean }> {
  const rows = await query<{ visits: boolean; enriched: boolean; clicks: boolean; apis: boolean; wilaya: boolean }>(`
    SELECT
      to_regclass('public.page_visit_events') IS NOT NULL AS visits,
      EXISTS (SELECT 1 FROM information_schema.columns
               WHERE table_schema = 'public' AND table_name = 'page_visit_events' AND column_name = 'visitor_hash') AS enriched,
      to_regclass('public.search_click_events') IS NOT NULL AS clicks,
      to_regclass('public.api_exec_events') IS NOT NULL AS apis,
      EXISTS (SELECT 1 FROM information_schema.columns
               WHERE table_schema = 'public' AND table_name = 'page_visit_events' AND column_name = 'wilaya') AS wilaya
  `)
  return rows[0] ?? { visits: false, enriched: false, clicks: false, apis: false, wilaya: false }
}

/**
 * Sessions reconstituées sur la période courante ET la précédente
 * (colonne `cur` pour les distinguer). Le hash change chaque jour : une
 * visite à cheval sur minuit compte pour deux, comme chez Plausible.
 */
const SESSIONS_CTE = `
  ev AS (
    SELECT created_at, page_path, visitor_hash, device, source,
           LAG(created_at) OVER (PARTITION BY visitor_hash ORDER BY created_at) AS prev_at
    FROM page_visit_events
    WHERE created_at >= ${PREV_START} AND visitor_hash IS NOT NULL AND ${SITE}
  ),
  numbered AS (
    SELECT *, SUM(CASE WHEN prev_at IS NULL OR created_at - prev_at > ${SESSION_GAP} THEN 1 ELSE 0 END)
                OVER (PARTITION BY visitor_hash ORDER BY created_at) AS sn
    FROM ev
  ),
  sess AS (
    SELECT visitor_hash, sn,
           MIN(created_at) AS started_at,
           EXTRACT(EPOCH FROM MAX(created_at) - MIN(created_at)) AS duration,
           COUNT(*)::int AS pv,
           (ARRAY_AGG(page_path ORDER BY created_at))[1] AS entry_page,
           (ARRAY_AGG(source ORDER BY created_at))[1] AS source,
           (ARRAY_AGG(device ORDER BY created_at))[1] AS device
    FROM numbered
    GROUP BY visitor_hash, sn
  )`

function toTotals(r: Record<string, unknown> | undefined): Totals {
  if (!r) return { ...EMPTY_TOTALS }
  const num = (v: unknown) => (v === null || v === undefined ? null : Number(v))
  return {
    pageviews: Number(r.pageviews ?? 0),
    visitors: Number(r.visitors ?? 0),
    sessions: Number(r.sessions ?? 0),
    bounceRate: num(r.bounce_rate),
    avgDuration: num(r.avg_duration),
    pagesPerSession: num(r.pages_per_session),
  }
}

export async function getAnalyticsDashboard(daysParam: number): Promise<AnalyticsDashboard> {
  const days = Math.min(Math.max(Math.round(Number(daysParam) || 30), 1), 365)
  const p = [days]
  const has = await safe(tableColumns, { visits: false, enriched: false, clicks: false, apis: false, wilaya: false })
  const E = has.enriched

  const visits = <T>(fn: () => Promise<T>, fallback: T) => (has.visits ? safe(fn, fallback) : Promise.resolve(fallback))
  const enriched = <T>(fn: () => Promise<T>, fallback: T) => (has.visits && E ? safe(fn, fallback) : Promise.resolve(fallback))
  const clicks = <T>(fn: () => Promise<T>, fallback: T) => (has.clicks ? safe(fn, fallback) : Promise.resolve(fallback))

  const breakdown = (column: string, metric: 'visitors' | 'sessions' = 'visitors', limit = 10) =>
    enriched(() => metric === 'sessions'
      ? query<Breakdown>(`
          WITH ${SESSIONS_CTE}
          SELECT COALESCE(${column}, 'Direct') AS label, COUNT(*)::int AS value
          FROM sess WHERE started_at >= ${CUR_START}
          GROUP BY 1 ORDER BY value DESC, label LIMIT ${limit}`, p)
      : query<Breakdown>(`
          SELECT COALESCE(${column}, 'Inconnu') AS label, COUNT(DISTINCT visitor_hash)::int AS value
          FROM page_visit_events
          WHERE created_at >= ${CUR_START} AND visitor_hash IS NOT NULL AND ${SITE}
          GROUP BY 1 ORDER BY value DESC, label LIMIT ${limit}`, p), [] as Breakdown[])

  const [
    pvTotals, sessTotals, daily, heatmap, topPages, entryPages, sections, languages,
    sources, devices, browsers, os, countries, wilayas, realtime, recent, searchTotals,
    topQueries, topResults, appDaily, appActions, appOrigins, appFiches, topApis, appWebOpens,
  ] = await Promise.all([
    // Pages vues + visiteurs (somme des visiteurs uniques de chaque jour)
    visits(() => query<{ cur: boolean; pageviews: number; visitors: number }>(`
      SELECT created_at >= ${CUR_START} AS cur,
             COUNT(*)::int AS pageviews,
             ${E ? `COUNT(DISTINCT (visitor_hash, (created_at AT TIME ZONE '${TZ}')::date))
                      FILTER (WHERE visitor_hash IS NOT NULL)::int` : '0'} AS visitors
      FROM page_visit_events
      WHERE created_at >= ${PREV_START} AND ${SAME_ELAPSED('created_at')} AND ${SITE}
      GROUP BY 1`, p), []),
    enriched(() => query<Record<string, unknown> & { cur: boolean }>(`
      WITH ${SESSIONS_CTE}
      SELECT started_at >= ${CUR_START} AS cur,
             COUNT(*)::int AS sessions,
             ROUND(100.0 * COUNT(*) FILTER (WHERE pv = 1) / NULLIF(COUNT(*), 0), 1) AS bounce_rate,
             ROUND(AVG(duration))::int AS avg_duration,
             ROUND(AVG(pv)::numeric, 2) AS pages_per_session
      FROM sess WHERE ${SAME_ELAPSED('started_at')} GROUP BY 1`, p), []),

    // Série quotidienne complète (jours sans visite inclus)
    visits(() => query<DailyRow>(`
      WITH days AS (
        SELECT d::date AS day
        FROM generate_series((NOW() AT TIME ZONE '${TZ}')::date - ($1::int - 1), (NOW() AT TIME ZONE '${TZ}')::date, interval '1 day') d
      ),
      pv AS (
        SELECT (created_at AT TIME ZONE '${TZ}')::date AS day, COUNT(*)::int AS pageviews,
               ${E ? 'COUNT(DISTINCT visitor_hash)::int' : '0'} AS visitors
        FROM page_visit_events WHERE created_at >= ${CUR_START} AND ${SITE} GROUP BY 1
      )
      ${E ? `, ${SESSIONS_CTE},
      sd AS (
        SELECT (started_at AT TIME ZONE '${TZ}')::date AS day, COUNT(*)::int AS sessions,
               ROUND(100.0 * COUNT(*) FILTER (WHERE pv = 1) / NULLIF(COUNT(*), 0), 1) AS bounce_rate
        FROM sess WHERE started_at >= ${CUR_START} GROUP BY 1
      )` : ''}
      ${has.clicks ? `, sc AS (
        SELECT (created_at AT TIME ZONE '${TZ}')::date AS day, COUNT(*)::int AS n
        FROM search_click_events WHERE created_at >= ${CUR_START} GROUP BY 1
      )` : ''}
      SELECT to_char(days.day, 'YYYY-MM-DD') AS day,
             COALESCE(pv.pageviews, 0) AS pageviews,
             COALESCE(pv.visitors, 0) AS visitors,
             ${E ? 'COALESCE(sd.sessions, 0)' : '0'} AS sessions,
             ${E ? 'sd.bounce_rate' : 'NULL'} AS "bounceRate",
             ${has.clicks ? 'COALESCE(sc.n, 0)' : '0'} AS "searchClicks"
      FROM days
      LEFT JOIN pv ON pv.day = days.day
      ${E ? 'LEFT JOIN sd ON sd.day = days.day' : ''}
      ${has.clicks ? 'LEFT JOIN sc ON sc.day = days.day' : ''}
      ORDER BY days.day`, p), [] as DailyRow[]),

    // Jour de la semaine (1 = lundi) × heure, en heure d'Alger
    visits(() => query<{ dow: number; hour: number; n: number }>(`
      SELECT EXTRACT(ISODOW FROM created_at AT TIME ZONE '${TZ}')::int AS dow,
             EXTRACT(HOUR FROM created_at AT TIME ZONE '${TZ}')::int AS hour,
             COUNT(*)::int AS n
      FROM page_visit_events WHERE created_at >= ${CUR_START} AND ${SITE}
      GROUP BY 1, 2`, p), []),

    visits(() => query<{ path: string; title: string | null; pageviews: number; visitors: number }>(`
      SELECT page_path AS path,
             (ARRAY_AGG(page_title ORDER BY created_at DESC) FILTER (WHERE COALESCE(page_title, '') <> ''))[1] AS title,
             COUNT(*)::int AS pageviews,
             ${E ? 'COUNT(DISTINCT visitor_hash)::int' : '0'} AS visitors
      FROM page_visit_events WHERE created_at >= ${CUR_START} AND ${SITE}
      GROUP BY page_path ORDER BY pageviews DESC, path LIMIT 25`, p), []),

    enriched(() => query<Breakdown>(`
      WITH ${SESSIONS_CTE}
      SELECT entry_page AS label, COUNT(*)::int AS value
      FROM sess WHERE started_at >= ${CUR_START}
      GROUP BY 1 ORDER BY value DESC, label LIMIT 10`, p), [] as Breakdown[]),

    // Rubriques : premier segment d'URL, /ar/... ramené à sa rubrique
    visits(() => query<Breakdown>(`
      SELECT CASE
               WHEN seg = '' THEN 'Accueil'
               ELSE '/' || seg
             END AS label,
             COUNT(*)::int AS value
             ${E ? ', COUNT(DISTINCT visitor_hash)::int AS visitors' : ''}
      FROM (
        SELECT ${E ? 'visitor_hash' : 'NULL::text AS visitor_hash'},
               split_part(regexp_replace(page_path, '^/ar(?=/|$)', ''), '/', 2) AS seg
        FROM page_visit_events WHERE created_at >= ${CUR_START} AND ${SITE}
      ) x
      GROUP BY 1 ORDER BY value DESC LIMIT 12`, p), [] as Breakdown[]),

    visits(() => query<Breakdown>(`
      SELECT CASE WHEN page_path ~ '^/ar(/|$)' THEN 'Arabe' ELSE 'Français' END AS label,
             COUNT(*)::int AS value
      FROM page_visit_events WHERE created_at >= ${CUR_START} AND ${SITE}
      GROUP BY 1 ORDER BY value DESC`, p), [] as Breakdown[]),

    breakdown('source', 'sessions', 12),
    breakdown('device'),
    breakdown('browser'),
    breakdown('os'),
    breakdown('country', 'visitors', 12),

    has.wilaya ? enriched(() => query<Breakdown>(`
      SELECT COALESCE(wilaya, 'Inconnu') AS label, COUNT(DISTINCT visitor_hash)::int AS value
      FROM page_visit_events
      WHERE created_at >= ${CUR_START} AND visitor_hash IS NOT NULL AND country = 'DZ' AND ${SITE}
      GROUP BY 1 ORDER BY value DESC, label LIMIT 60`, p), [] as Breakdown[]) : Promise.resolve([] as Breakdown[]),

    visits(() => query<{ active: number | null; pv30: number }>(`
      SELECT ${E ? `COUNT(DISTINCT visitor_hash) FILTER (WHERE created_at >= NOW() - interval '5 minutes')::int` : 'NULL'} AS active,
             COUNT(*)::int AS pv30
      FROM page_visit_events WHERE created_at >= NOW() - interval '30 minutes' AND ${SITE}`), []),
    visits(() => query<{ at: string; path: string; title: string | null; device: string | null; country: string | null; source: string | null }>(`
      SELECT created_at AS at, page_path AS path, page_title AS title,
             ${E ? 'device, country, source' : 'NULL AS device, NULL AS country, NULL AS source'}
      FROM page_visit_events WHERE created_at >= NOW() - interval '24 hours' AND ${SITE}
      ORDER BY created_at DESC LIMIT 15`), []),

    clicks(() => query<{ cur: boolean; n: number }>(`
      SELECT created_at >= ${CUR_START} AS cur, COUNT(*)::int AS n
      FROM search_click_events WHERE created_at >= ${PREV_START} AND ${SAME_ELAPSED('created_at')} GROUP BY 1`, p), []),
    clicks(() => query<{ search_query: string; clicks: number }>(`
      SELECT LOWER(TRIM(search_query)) AS search_query, COUNT(*)::int AS clicks
      FROM search_click_events WHERE created_at >= ${CUR_START}
      GROUP BY 1 ORDER BY clicks DESC, search_query LIMIT 20`, p), []),
    clicks(() => query<{ result_source: string; result_id: number; result_name: string; result_dci: string; clicks: number }>(`
      SELECT result_source, result_id, result_name, result_dci, COUNT(*)::int AS clicks
      FROM search_click_events WHERE created_at >= ${CUR_START}
      GROUP BY result_source, result_id, result_name, result_dci
      ORDER BY clicks DESC, result_name LIMIT 20`, p), []),

    // Application mobile / PWA (événements /app/*)
    visits(() => query<{ day: string; events: number; users: number }>(`
      SELECT to_char(d::date, 'YYYY-MM-DD') AS day, COALESCE(a.events, 0) AS events, COALESCE(a.users, 0) AS users
      FROM generate_series((NOW() AT TIME ZONE '${TZ}')::date - ($1::int - 1), (NOW() AT TIME ZONE '${TZ}')::date, interval '1 day') d
      LEFT JOIN (
        SELECT (created_at AT TIME ZONE '${TZ}')::date AS day, COUNT(*)::int AS events,
               ${E ? 'COUNT(DISTINCT visitor_hash)::int' : '0'} AS users
        FROM page_visit_events WHERE created_at >= ${CUR_START} AND page_path LIKE '/app/%' GROUP BY 1
      ) a ON a.day = d::date
      ORDER BY d`, p), []),
    visits(() => query<{ page_path: string; n: number }>(`
      SELECT page_path, COUNT(*)::int AS n FROM page_visit_events
      WHERE created_at >= ${CUR_START} AND page_path LIKE '/app/%'
      GROUP BY page_path ORDER BY n DESC, page_path`, p), []),
    visits(() => query<{ origin: string; n: number }>(`
      SELECT COALESCE(NULLIF(referrer, ''), 'inconnu') AS origin, COUNT(*)::int AS n FROM page_visit_events
      WHERE created_at >= ${CUR_START} AND page_path = '/app/ouverture'
      GROUP BY 1 ORDER BY n DESC`, p), []),
    visits(() => query<{ name: string; n: number }>(`
      SELECT page_title AS name, COUNT(*)::int AS n FROM page_visit_events
      WHERE created_at >= ${CUR_START} AND page_path = '/app/fiche' AND COALESCE(page_title, '') <> ''
      GROUP BY page_title ORDER BY n DESC, page_title LIMIT 10`, p), []),

    has.apis ? safe(() => query<{ api_path: string; method: string; calls: number }>(`
      SELECT api_path, method, COUNT(*)::int AS calls FROM api_exec_events
      WHERE created_at >= ${CUR_START}
      GROUP BY api_path, method ORDER BY calls DESC, api_path LIMIT 20`, p), []) : Promise.resolve([]),

    // Ouvertures de l'appli /app dans un navigateur : AdSense y est affiché.
    visits(() => query<{ n: number }>(`
      SELECT COUNT(*)::int AS n FROM page_visit_events
      WHERE created_at >= ${CUR_START} AND page_path = '/app/ouverture' AND referrer LIKE 'pwa-%'`, p), []),
  ])

  const [meta, hourly] = await Promise.all([
    visits(() => query<{ period_start: string; tracking_since: string | null }>(`
      SELECT ${CUR_START} AS period_start,
             ${E ? `(SELECT MIN(created_at) FROM page_visit_events WHERE visitor_hash IS NOT NULL)` : 'NULL'} AS tracking_since`, p), []),
    days === 1
      ? visits(() => query<{ hour: number; pageviews: number; visitors: number }>(`
          SELECT h AS hour, COALESCE(x.pageviews, 0) AS pageviews, COALESCE(x.visitors, 0) AS visitors
          FROM generate_series(0, 23) h
          LEFT JOIN (
            SELECT EXTRACT(HOUR FROM created_at AT TIME ZONE '${TZ}')::int AS hour, COUNT(*)::int AS pageviews,
                   ${E ? 'COUNT(DISTINCT visitor_hash)::int' : '0'} AS visitors
            FROM page_visit_events WHERE created_at >= ${CUR_START} AND ${SITE} GROUP BY 1
          ) x ON x.hour = h
          WHERE h <= EXTRACT(HOUR FROM NOW() AT TIME ZONE '${TZ}')
          ORDER BY h`, p), [])
      : Promise.resolve(null),
  ])
  const iso = (v: string | null | undefined) => (v ? new Date(v).toISOString() : null)

  const pick = <T extends { cur: boolean }>(rows: T[], cur: boolean) => rows.find(r => r.cur === cur)
  const totalsFor = (cur: boolean): Totals => {
    const a = pick(pvTotals, cur)
    const b = pick(sessTotals, cur)
    return toTotals({ ...(b ?? {}), pageviews: a?.pageviews ?? 0, visitors: a?.visitors ?? 0 })
  }

  const totals = totalsFor(true)
  const appWeb = appWebOpens[0]?.n ?? 0

  return {
    days,
    enriched: E,
    trackingSince: iso(meta[0]?.tracking_since),
    periodStart: iso(meta[0]?.period_start) ?? new Date().toISOString(),
    hourly,
    generatedAt: new Date().toISOString(),
    totals,
    previous: totalsFor(false),
    daily: daily.map(r => ({ ...r, bounceRate: r.bounceRate === null ? null : Number(r.bounceRate) })),
    heatmap,
    topPages,
    entryPages,
    sections,
    languages,
    sources,
    devices,
    browsers,
    os,
    countries,
    wilayas,
    realtime: {
      activeVisitors: realtime[0]?.active ?? (E ? 0 : null),
      pageviews30m: realtime[0]?.pv30 ?? 0,
      recent: recent.map(r => ({ ...r, at: new Date(r.at).toISOString() })),
    },
    search: {
      total: pick(searchTotals, true)?.n ?? 0,
      previous: pick(searchTotals, false)?.n ?? 0,
      topQueries,
      topResults,
    },
    adsenseComparable: { site: totals.pageviews, appWeb, total: totals.pageviews + appWeb },
    app: { daily: appDaily, actions: appActions, origins: appOrigins, topFiches: appFiches },
    topApis,
  }
}
