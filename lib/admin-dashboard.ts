/**
 * Chiffres du tableau de bord admin. Chaque requête est isolée : une table
 * absente (migration non appliquée) donne `null` au lieu de casser la page.
 */
import { query } from './db'

async function safe<T>(fn: () => Promise<T>): Promise<T | null> {
  try {
    return await fn()
  } catch {
    return null
  }
}

const count = async (sql: string) => Number((await query<{ n: string }>(sql))[0]?.n ?? 0)

export type SidebarCounts = { trainingPending: number; gardeReports: number; avisNouveaux: number }

export async function getSidebarCounts(): Promise<SidebarCounts> {
  const [trainingPending, gardeReports, avisNouveaux] = await Promise.all([
    safe(() => count(`SELECT COUNT(*) AS n FROM training_users WHERE status = 'pending'`)),
    safe(() => count(`SELECT COUNT(*) AS n FROM garde_reports WHERE status = 'nouveau'`)),
    safe(() => count(`SELECT COUNT(*) AS n FROM avis_messages WHERE statut = 'nouveau'`)),
  ])
  return { trainingPending: trainingPending ?? 0, gardeReports: gardeReports ?? 0, avisNouveaux: avisNouveaux ?? 0 }
}

export type DashboardData = {
  /** n = visiteurs uniques si la migration 45 est appliquée, sinon pages vues. */
  visitsByDay: { day: string; n: number }[] | null
  visitsPrev: number | null
  visitsUnit: 'visiteurs' | 'pages vues'
  today: { visitors: number | null; pageviews: number; active: number | null } | null
  topPages7d: { path: string; title: string | null; n: number }[] | null
  topSearches7d: { q: string; n: number }[] | null
  medicaments: number | null
  version: { label: string; date: string | null; nouveautes: number } | null
  gardeTotal: number | null
  gardeNoGps: number | null
  trainingApproved: number | null
  trainingNew7d: number | null
  todo: { avisNouveaux: number | null; trainingPending: number | null; gardeReports: number | null; socialDrafts: number | null; questionsDraft: number | null }
}

const TZ = 'Africa/Algiers'
const SITE = `page_path NOT LIKE '/app/%' AND page_path NOT LIKE '/admin%'`

export async function getDashboardData(): Promise<DashboardData> {
  const enriched = (await safe(async () =>
    (await query<{ ok: boolean }>(`SELECT EXISTS (SELECT 1 FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'page_visit_events' AND column_name = 'visitor_hash') AS ok`))[0]?.ok ?? false)) ?? false
  const metric = enriched ? 'COUNT(DISTINCT visitor_hash)' : 'COUNT(*)'
  const today = `(NOW() AT TIME ZONE '${TZ}')::date`
  const localDay = `(created_at AT TIME ZONE '${TZ}')::date`

  const [audienceToday, topPages7d, topSearches7d] = await Promise.all([
    safe(async () => {
      const r = (await query<{ visitors: number | null; pageviews: number; active: number | null }>(
        `SELECT ${enriched ? 'COUNT(DISTINCT visitor_hash)::int' : 'NULL'} AS visitors, COUNT(*)::int AS pageviews,
                ${enriched ? `COUNT(DISTINCT visitor_hash) FILTER (WHERE created_at >= NOW() - interval '5 minutes')::int` : 'NULL'} AS active
           FROM page_visit_events WHERE ${localDay} = ${today} AND ${SITE}`,
      ))[0]
      return r ?? null
    }),
    safe(() =>
      query<{ path: string; title: string | null; n: number }>(
        `SELECT page_path AS path,
                (ARRAY_AGG(page_title ORDER BY created_at DESC) FILTER (WHERE COALESCE(page_title, '') <> ''))[1] AS title,
                COUNT(*)::int AS n
           FROM page_visit_events WHERE created_at >= NOW() - interval '7 days' AND ${SITE}
          GROUP BY page_path ORDER BY n DESC LIMIT 6`,
      ),
    ),
    safe(() =>
      query<{ q: string; n: number }>(
        `SELECT LOWER(TRIM(search_query)) AS q, COUNT(*)::int AS n
           FROM search_click_events WHERE created_at >= NOW() - interval '7 days'
          GROUP BY 1 ORDER BY n DESC LIMIT 6`,
      ),
    ),
  ])

  const [visitsByDay, visitsPrev, medicaments, version, gardeTotal, gardeNoGps, trainingApproved, trainingNew7d, trainingPending, gardeReports, socialDrafts, questionsDraft, avisNouveaux] =
    await Promise.all([
      safe(() =>
        query<{ day: string; n: number }>(
          `SELECT to_char(d::date, 'YYYY-MM-DD') AS day, COALESCE(v.n, 0)::int AS n
             FROM generate_series(${today} - 29, ${today}, interval '1 day') d
             LEFT JOIN (SELECT ${localDay} AS day, ${metric} AS n FROM page_visit_events
                         WHERE ${localDay} >= ${today} - 29 AND ${SITE} GROUP BY 1) v ON v.day = d::date
            ORDER BY d`,
        ),
      ),
      // Période précédente : somme des valeurs quotidiennes, comme la courbe.
      safe(() => count(`SELECT COALESCE(SUM(n), 0) AS n FROM (
          SELECT ${metric} AS n FROM page_visit_events
           WHERE ${localDay} BETWEEN ${today} - 59 AND ${today} - 30 AND ${SITE} GROUP BY ${localDay}) x`)),
      safe(() => count(`SELECT COUNT(*) AS n FROM enregistrements`)),
      safe(async () => {
        const r = (await query<{ version_label: string; reference_date: string | null; total_nouveautes: number }>(
          `SELECT version_label, reference_date, total_nouveautes FROM nomenclature_versions ORDER BY created_at DESC LIMIT 1`,
        ))[0]
        return r ? { label: r.version_label, date: r.reference_date, nouveautes: r.total_nouveautes } : null
      }),
      safe(() => count(`SELECT COUNT(*) AS n FROM garde_pharmacies`)),
      safe(() => count(`SELECT COUNT(*) AS n FROM garde_pharmacies WHERE lat IS NULL OR lng IS NULL`)),
      safe(() => count(`SELECT COUNT(*) AS n FROM training_users WHERE status = 'approved'`)),
      safe(() => count(`SELECT COUNT(*) AS n FROM training_users WHERE created_at >= NOW() - interval '7 days'`)),
      safe(() => count(`SELECT COUNT(*) AS n FROM training_users WHERE status = 'pending'`)),
      safe(() => count(`SELECT COUNT(*) AS n FROM garde_reports WHERE status = 'nouveau'`)),
      safe(() => count(`SELECT COUNT(*) AS n FROM social_content_queue WHERE statut = 'draft'`)),
      safe(() => count(`SELECT COUNT(*) AS n FROM training_questions WHERE status = 'draft'`)),
      safe(() => count(`SELECT COUNT(*) AS n FROM avis_messages WHERE statut = 'nouveau'`)),
    ])
  return {
    visitsByDay, visitsPrev, medicaments,
    visitsUnit: enriched ? 'visiteurs' : 'pages vues',
    today: audienceToday,
    topPages7d,
    topSearches7d, version, gardeTotal, gardeNoGps, trainingApproved, trainingNew7d,
    todo: { avisNouveaux, trainingPending, gardeReports, socialDrafts, questionsDraft },
  }
}
