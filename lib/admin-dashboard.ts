/**
 * Chiffres du tableau de bord admin. Chaque requête est isolée : une table
 * absente (migration non appliquée) donne `null` au lieu de casser la page.
 */
import { query } from './db'
import { buildWilayaHub, getGardeCoverageFresh } from './garde'
import { etatWilaya, type Serie, type WilayaGarde } from './admin-dashboard-core'

async function safe<T>(fn: () => Promise<T>): Promise<T | null> {
  try {
    return await fn()
  } catch {
    return null
  }
}

const count = async (sql: string) => Number((await query<{ n: string }>(sql))[0]?.n ?? 0)

const TZ = 'Africa/Algiers'
const SITE = `page_path NOT LIKE '/app/%' AND page_path NOT LIKE '/admin%'`
const TODAY = `(NOW() AT TIME ZONE '${TZ}')::date`
/** Un terme n'est « à traiter » que s'il revient : une faute isolée n'appelle pas de synonyme. */
export const SEUIL_TERME = 3
const TERMES_SANS_RESULTAT = `
  SELECT s.terme, SUM(s.n)::int AS n FROM recherches_suivi s
   WHERE s.motif = 'introuvable' AND s.jour > ${TODAY} - 30
     AND NOT EXISTS (SELECT 1 FROM recherches_ignorees i WHERE i.terme = s.terme)
     AND NOT EXISTS (SELECT 1 FROM search_synonyms y WHERE LOWER(y.term) = s.terme)
   GROUP BY s.terme HAVING SUM(s.n) >= ${SEUIL_TERME}`

export type SidebarCounts = { trainingPending: number; gardeReports: number; avisNouveaux: number; recherches: number }

export async function getSidebarCounts(): Promise<SidebarCounts> {
  const [trainingPending, gardeReports, avisNouveaux, recherches] = await Promise.all([
    safe(() => count(`SELECT COUNT(*) AS n FROM training_users WHERE status = 'pending'`)),
    safe(() => count(`SELECT COUNT(*) AS n FROM garde_reports WHERE status = 'nouveau'`)),
    safe(() => count(`SELECT COUNT(*) AS n FROM avis_messages WHERE statut = 'nouveau'`)),
    safe(() => count(`SELECT COUNT(*) AS n FROM (${TERMES_SANS_RESULTAT}) t`)),
  ])
  return { trainingPending: trainingPending ?? 0, gardeReports: gardeReports ?? 0, avisNouveaux: avisNouveaux ?? 0, recherches: recherches ?? 0 }
}

/** 60 jours par série : les 30 premiers sont la période de comparaison. */
export type Audience = { jours: string[]; visiteurs: Serie | null; pages: Serie; recherches: Serie | null; abouties: Serie | null }
export type File = { n: number; plusAncien: string | null } | null
export type Taux = { fait: number; total: number } | null

export type DashboardData = {
  audience: Audience | null
  today: { visitors: number | null; pageviews: number; active: number | null } | null
  topPages7d: { path: string; title: string | null; n: number }[] | null
  topSearches7d: { q: string; n: number }[] | null
  medicaments: number | null
  version: { label: string; nouveautes: number } | null
  wilayas: WilayaGarde[] | null
  todo: { garde: File; training: File; avis: File; questions: File; social: File; termes: { n: number; recherches: number; top: { terme: string; n: number }[] } | null }
  completude: { monographies: Taux; interactionsAr: Taux; ppa: Taux; gps: Taux }
}

const file = (table: string, where: string) =>
  safe(async () => {
    const r = (await query<{ n: number; plus_ancien: string | null }>(
      `SELECT COUNT(*)::int AS n, to_char(MIN(created_at) AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') AS plus_ancien FROM ${table} WHERE ${where}`))[0]
    return { n: r.n, plusAncien: r.plus_ancien }
  })

const taux = (sql: string) => safe(async () => (await query<{ fait: number; total: number }>(sql))[0])

async function getAudience(enriched: boolean): Promise<Audience | null> {
  const [visites, recherches] = await Promise.all([
    safe(() => query<{ jour: string; pages: number | null; visiteurs: number | null }>(
      `WITH v AS (SELECT (created_at AT TIME ZONE '${TZ}')::date AS jour, COUNT(*)::int AS pages,
                         ${enriched ? 'COUNT(DISTINCT visitor_hash)::int' : 'NULL::int'} AS visiteurs
                    FROM page_visit_events
                   WHERE created_at >= (${TODAY} - 59)::timestamp AT TIME ZONE '${TZ}' AND ${SITE} GROUP BY 1),
            -- premier jour mesuré : avant lui, « pas de donnée » et non zéro
            debut AS (SELECT (MIN(created_at) AT TIME ZONE '${TZ}')::date AS pages,
                             ${enriched ? `(MIN(created_at) FILTER (WHERE visitor_hash IS NOT NULL) AT TIME ZONE '${TZ}')::date` : 'NULL::date'} AS visiteurs
                        FROM page_visit_events)
       SELECT to_char(d::date, 'YYYY-MM-DD') AS jour,
              CASE WHEN d::date >= debut.pages THEN COALESCE(v.pages, 0) END AS pages,
              CASE WHEN d::date >= debut.visiteurs THEN COALESCE(v.visiteurs, 0) END AS visiteurs
         FROM generate_series(${TODAY} - 59, ${TODAY}, interval '1 day') d
        CROSS JOIN debut LEFT JOIN v ON v.jour = d::date ORDER BY d`)),
    safe(() => query<{ total: number | null; abouties: number | null }>(
      `WITH r AS (SELECT jour, SUM(n)::int AS total, COALESCE(SUM(n) FILTER (WHERE motif = 'trouvee'), 0)::int AS abouties
                    FROM recherches_suivi WHERE jour >= ${TODAY} - 59 GROUP BY 1),
            debut AS (SELECT MIN(jour) AS jour FROM recherches_suivi)
       SELECT CASE WHEN d::date >= debut.jour THEN COALESCE(r.total, 0) END AS total,
              CASE WHEN d::date >= debut.jour THEN COALESCE(r.abouties, 0) END AS abouties
         FROM generate_series(${TODAY} - 59, ${TODAY}, interval '1 day') d
        CROSS JOIN debut LEFT JOIN r ON r.jour = d::date ORDER BY d`)),
  ])
  if (!visites) return null
  return {
    jours: visites.map(v => v.jour),
    pages: visites.map(v => v.pages),
    visiteurs: enriched ? visites.map(v => v.visiteurs) : null,
    recherches: recherches?.map(r => r.total) ?? null,
    abouties: recherches?.map(r => r.abouties) ?? null,
  }
}

export async function getDashboardData(): Promise<DashboardData> {
  const enriched = (await safe(async () =>
    (await query<{ ok: boolean }>(`SELECT EXISTS (SELECT 1 FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'page_visit_events' AND column_name = 'visitor_hash') AS ok`))[0]?.ok ?? false)) ?? false

  const [audience, today, topPages7d, topSearches7d, medicaments, version, wilayas, garde, training, avis, questions, social, termes, monographies, interactionsAr, ppa, gps] = await Promise.all([
    getAudience(enriched),
    safe(async () =>
      (await query<{ visitors: number | null; pageviews: number; active: number | null }>(
        `SELECT ${enriched ? 'COUNT(DISTINCT visitor_hash)::int' : 'NULL'} AS visitors, COUNT(*)::int AS pageviews,
                ${enriched ? `COUNT(DISTINCT visitor_hash) FILTER (WHERE created_at >= NOW() - interval '5 minutes')::int` : 'NULL'} AS active
           FROM page_visit_events WHERE created_at >= ${TODAY}::timestamp AT TIME ZONE '${TZ}' AND ${SITE}`))[0] ?? null),
    safe(() => query<{ path: string; title: string | null; n: number }>(
      `SELECT page_path AS path,
              (ARRAY_AGG(page_title ORDER BY created_at DESC) FILTER (WHERE COALESCE(page_title, '') <> ''))[1] AS title,
              COUNT(*)::int AS n
         FROM page_visit_events WHERE created_at >= NOW() - interval '7 days' AND ${SITE}
        GROUP BY page_path ORDER BY n DESC LIMIT 6`)),
    safe(() => query<{ q: string; n: number }>(
      `SELECT LOWER(TRIM(search_query)) AS q, COUNT(*)::int AS n
         FROM search_click_events WHERE created_at >= NOW() - interval '7 days'
        GROUP BY 1 ORDER BY n DESC LIMIT 6`)),
    safe(() => count(`SELECT COUNT(*) AS n FROM enregistrements`)),
    safe(async () => {
      const r = (await query<{ version_label: string; total_nouveautes: number }>(
        `SELECT version_label, total_nouveautes FROM nomenclature_versions ORDER BY created_at DESC LIMIT 1`))[0]
      return r ? { label: r.version_label, nouveautes: r.total_nouveautes } : null
    }),
    safe(async () => {
      const [coverage, jour] = await Promise.all([
        getGardeCoverageFresh(),
        query<{ j: string }>(`SELECT to_char(${TODAY}, 'YYYY-MM-DD') AS j`),
      ])
      return buildWilayaHub(coverage).map(w => ({ code: w.code, nom: w.name_fr, ...etatWilaya(w.communes, jour[0].j) }))
    }),
    file('garde_reports', `status = 'nouveau'`),
    file('training_users', `status = 'pending'`),
    file('avis_messages', `statut = 'nouveau'`),
    file('training_questions', `status = 'draft'`),
    file('social_content_queue', `statut = 'draft'`),
    safe(async () => {
      const r = await query<{ terme: string; n: number }>(`${TERMES_SANS_RESULTAT} ORDER BY n DESC, terme`)
      return { n: r.length, recherches: r.reduce((s, t) => s + t.n, 0), top: r.slice(0, 6) }
    }),
    taux(`SELECT COUNT(*)::int AS total, COUNT(m.dci)::int AS fait
            FROM (SELECT DISTINCT UPPER(btrim(dci)) AS dci FROM enregistrements WHERE btrim(dci) <> '') e
            LEFT JOIN dci_monographies m ON m.dci = e.dci AND m.lang = 'fr' AND m.status = 'publie'`),
    taux(`SELECT COUNT(*)::int AS total, COUNT(*) FILTER (WHERE ar_statut = 'relu')::int AS fait FROM interactions_ansm`),
    taux(`SELECT COUNT(*)::int AS total, COUNT(p.ppa_dzd)::int AS fait
            FROM enregistrements e LEFT JOIN medicament_ppa p ON p.n_enreg = e.n_enreg AND p.code = COALESCE(btrim(e.code), '')`),
    taux(`SELECT COUNT(*)::int AS total, COUNT(*) FILTER (WHERE lat IS NOT NULL AND lng IS NOT NULL)::int AS fait FROM garde_pharmacies`),
  ])
  return {
    audience, today, topPages7d, topSearches7d, medicaments, version, wilayas,
    todo: { garde, training, avis, questions, social, termes },
    completude: { monographies, interactionsAr, ppa, gps },
  }
}
