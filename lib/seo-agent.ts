/** DwaDZ — Agent SEO : relevés, choix des pages, décisions (sql/53_seo_agent.sql). */
import {
  MAX_EN_ATTENTE, REPOS_JOURS, cheminDuSite, choisirPages, lireContenu, lireMeta, masquerPrix,
  type PageGoogle, type TextePage, type TypeAction,
} from './seo-core.ts'
import type { PropositionSeo } from './seo-redaction.ts'

type Run = <T>(sql: string, params?: unknown[]) => Promise<T[]>
export type Periode = { debut: string; fin: string }

export const URL_SITE = (process.env.NEXT_PUBLIC_APP_URL || process.env.NEXT_PUBLIC_BASE_URL || 'https://www.dzair-pharma.net').replace(/\/$/, '')

export type ActionSeo = TextePage & Periode & PageGoogle & {
  id: number; type: TypeAction; gain: number; requetes: string[]
  titre_actuel: string | null; description_actuelle: string | null
  raison: string | null; conseil: string | null; alertes: string[]
  redigee_le: string | null; statut: 'proposee' | 'appliquee' | 'faite' | 'refusee' | 'annulee'; traitee_le: string | null
  /** Même page, sur le dernier relevé commencé après la décision. */
  apres: (Periode & Omit<PageGoogle, 'chemin'>) | null
}

/** Remplace le relevé de même source et même période. Les relevés de plus de 16 mois sont effacés. */
export async function enregistrerReleve(run: Run, source: 'api' | 'fichier', p: Periode, pages: PageGoogle[]): Promise<void> {
  await run(`DELETE FROM seo_releves WHERE (source = $1 AND debut = $2 AND fin = $3) OR fin < CURRENT_DATE - INTERVAL '16 months'`, [source, p.debut, p.fin])
  await run(
    `WITH r AS (INSERT INTO seo_releves (source, debut, fin) VALUES ($1, $2, $3) RETURNING id)
     INSERT INTO seo_pages (releve_id, chemin, clics, impressions, position)
     SELECT r.id, x.chemin, x.clics, x.impressions, x.position
       FROM r, jsonb_to_recordset($4::jsonb) AS x(chemin text, clics int, impressions int, position float8)`,
    [source, p.debut, p.fin, JSON.stringify(pages)])
}

export type EtatPage = TextePage & { contenu?: string[]; etat: 'ok' | 'inaccessible' | 'redirigee' | 'noindex' | 'absente' }

/** Le titre et la description servis aujourd'hui. Seules les pages indexables à leur adresse canonique sont « ok ». */
export async function lirePage(chemin: string, base = URL_SITE, f: typeof fetch = fetch): Promise<EtatPage> {
  const vide = { titre: null, description: null }
  try {
    const res = await f(base + chemin, { redirect: 'manual', cache: 'no-store', headers: { 'User-Agent': 'DwaDZ-SEO/1.0' }, signal: AbortSignal.timeout(15_000) })
    if (res.status >= 300 && res.status < 400) return { ...vide, etat: 'redirigee' }
    if (res.status === 404 || res.status === 410) return { ...vide, etat: 'absente' }
    if (!res.ok) return { ...vide, etat: 'inaccessible' }
    const html = await res.text()
    const m = lireMeta(html)
    const etat = m.noindex ? 'noindex' : m.canonical && cheminDuSite(m.canonical, base) !== chemin ? 'redirigee' : 'ok'
    return { etat, titre: m.titre && masquerPrix(m.titre), description: m.description && masquerPrix(m.description), contenu: lireContenu(html) }
  } catch { return { ...vide, etat: 'inaccessible' } }
}

export type Analyse = { creees: number; pages: number; pleine: boolean; ecartees: { chemin: string; etat: EtatPage['etat'] }[] }

/** Complète la liste jusqu'à MAX_EN_ATTENTE actions. Une page illisible, redirigée ou hors index laisse sa place à la suivante. */
export async function analyser(run: Run, p: Periode, pages: PageGoogle[], outils: {
  lire?: (chemin: string) => Promise<EtatPage>
  requetes?: (chemin: string) => Promise<string[]>
} = {}): Promise<Analyse> {
  const lire = outils.lire ?? lirePage
  const suivies = await run<{ chemin: string; statut: string }>(
    `SELECT chemin, statut FROM seo_actions WHERE statut = 'proposee' OR traitee_le > NOW() - make_interval(days => $1)`, [REPOS_JOURS])
  const bilan: Analyse = { creees: 0, pages: pages.length, pleine: false, ecartees: [] }
  let places = MAX_EN_ATTENTE - suivies.filter(s => s.statut === 'proposee').length
  if (places <= 0) return { ...bilan, pleine: true }

  // Au plus 40 pages lues : au-delà, le problème n'est plus dans les titres.
  const candidats = choisirPages(pages, new Set(suivies.map(s => s.chemin))).slice(0, 40)
  while (places > 0 && candidats.length) {
    const lot = candidats.splice(0, places)
    const lus = await Promise.all(lot.map(async c => {
      const page = await lire(c.chemin)
      return { c, page, requetes: page.etat === 'ok' ? await outils.requetes?.(c.chemin).catch(() => []) ?? [] : [] }
    }))
    for (const { c, page, requetes } of lus) {
      if (page.etat !== 'ok') { bilan.ecartees.push({ chemin: c.chemin, etat: page.etat }); continue }
      const cree = await run(
        `INSERT INTO seo_actions (chemin, type, gain, debut, fin, clics, impressions, position, requetes, titre_actuel, description_actuelle)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9::jsonb,$10,$11) ON CONFLICT DO NOTHING RETURNING id`,
        [c.chemin, c.type, c.gain, p.debut, p.fin, c.clics, c.impressions, c.position, JSON.stringify(requetes), page.titre, page.description])
      bilan.creees += cree.length
      places--
    }
  }
  return bilan
}

export async function listerActions(run: Run): Promise<ActionSeo[]> {
  return run<ActionSeo>(
    `SELECT a.id, a.chemin, a.type, a.gain, a.debut::text, a.fin::text, a.clics, a.impressions, a.position, a.requetes, a.titre_actuel,
            a.description_actuelle, a.titre, a.description, a.raison, a.conseil, a.alertes, a.redigee_le::text, a.statut, a.traitee_le::text, m.apres
       FROM seo_actions a
       LEFT JOIN LATERAL (
         SELECT json_build_object('debut', r.debut::text, 'fin', r.fin::text, 'clics', g.clics, 'impressions', g.impressions, 'position', g.position) AS apres
           FROM seo_releves r JOIN seo_pages g ON g.releve_id = r.id AND g.chemin = a.chemin
          WHERE a.statut IN ('appliquee', 'faite') AND r.debut > a.traitee_le::date
          ORDER BY r.fin DESC, r.id DESC LIMIT 1) m ON TRUE
      ORDER BY (a.statut = 'proposee') DESC, a.traitee_le DESC NULLS FIRST, a.gain DESC, a.id LIMIT 100`)
}

export async function dernierReleve(run: Run): Promise<(Periode & { source: string; pages: number; clics: number; impressions: number }) | null> {
  return (await run<any>(
    `SELECT r.source, r.debut::text, r.fin::text, COUNT(g.*)::int AS pages, COALESCE(SUM(g.clics), 0)::int AS clics, COALESCE(SUM(g.impressions), 0)::int AS impressions
       FROM (SELECT * FROM seo_releves ORDER BY created_at DESC, id DESC LIMIT 1) r LEFT JOIN seo_pages g ON g.releve_id = r.id
      GROUP BY r.source, r.debut, r.fin`))[0] ?? null
}

export async function enregistrerProposition(run: Run, id: number, p: PropositionSeo): Promise<void> {
  await run(
    `UPDATE seo_actions SET titre = $2, description = $3, raison = $4, conseil = $5, alertes = $6::jsonb, redigee_le = NOW() WHERE id = $1 AND statut = 'proposee'`,
    [id, p.titre, p.description, p.raison, p.conseil, JSON.stringify(p.alertes)])
}

/** Met le texte en ligne. false si l'action n'est plus en attente. Un champ vide garde le texte en place. */
export async function appliquerAction(run: Run, id: number, t: TextePage): Promise<boolean> {
  return (await run(
    `WITH a AS (UPDATE seo_actions SET statut = 'appliquee', titre = $2, description = $3, traitee_le = NOW()
                 WHERE id = $1 AND statut = 'proposee' RETURNING id, chemin)
     INSERT INTO seo_textes (chemin, titre, description, action_id) SELECT chemin, $2, $3, id FROM a
     ON CONFLICT (chemin) DO UPDATE SET titre = COALESCE(EXCLUDED.titre, seo_textes.titre),
       description = COALESCE(EXCLUDED.description, seo_textes.description), action_id = EXCLUDED.action_id, updated_at = NOW()
     RETURNING chemin`, [id, t.titre, t.description])).length > 0
}

export async function classerAction(run: Run, id: number, statut: 'faite' | 'refusee'): Promise<boolean> {
  return (await run(`UPDATE seo_actions SET statut = $2, traitee_le = NOW() WHERE id = $1 AND statut = 'proposee' RETURNING id`, [id, statut])).length > 0
}

/** Retire le texte : la page reprend son titre et sa description automatiques. */
export async function annulerAction(run: Run, id: number): Promise<boolean> {
  return (await run(
    `WITH a AS (UPDATE seo_actions SET statut = 'annulee', traitee_le = NOW() WHERE id = $1 AND statut = 'appliquee' RETURNING id),
          d AS (DELETE FROM seo_textes WHERE action_id IN (SELECT id FROM a))
     SELECT id FROM a`, [id])).length > 0
}
