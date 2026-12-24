/** DwaDZ — suivi des recherches : accès à la base (sql/52_recherches_suivi.sql, search_synonyms de sql/11). */
import type { Echec, Motif } from './recherche-suivi-core.ts'
import { foldPhonetic, hasArabic } from './search-normalize.ts'

type Run = <T>(sql: string, params?: unknown[]) => Promise<T[]>
const JOUR = `(NOW() AT TIME ZONE 'Africa/Algiers')::date`

/** `echec` null : la recherche a abouti, seul le total du jour augmente. */
export async function enregistrerRecherche(run: Run, echec: Echec | null): Promise<void> {
  await run(
    `INSERT INTO recherches_suivi (jour, motif, terme, exemple) VALUES (${JOUR}, $1, $2, $3)
     ON CONFLICT (jour, motif, terme) DO UPDATE SET n = recherches_suivi.n + 1, exemple = EXCLUDED.exemple`,
    [echec?.motif ?? 'trouvee', echec?.terme ?? '', echec?.exemple ?? null])
}

export type TermeSuivi = { motif: Motif; terme: string; exemple: string; n: number; jours: number; dernier: string; ignore: boolean }
export type TotauxSuivi = { total: number; introuvable: number; corrigee: number; presentation: number }

/** Les termes les plus fréquents des `jours` derniers jours ; les termes ignorés ne prennent la place de personne. */
export async function listerTermes(run: Run, jours: number, limite = 150): Promise<TermeSuivi[]> {
  return run<TermeSuivi>(
    `SELECT * FROM (
       SELECT s.motif, s.terme, (ARRAY_AGG(s.exemple ORDER BY s.jour DESC))[1] AS exemple, SUM(s.n)::int AS n, COUNT(*)::int AS jours,
              to_char(MAX(s.jour), 'YYYY-MM-DD') AS dernier, (i.terme IS NOT NULL) AS ignore
         FROM recherches_suivi s LEFT JOIN recherches_ignorees i ON i.terme = s.terme
        WHERE s.motif <> 'trouvee' AND s.jour > ${JOUR} - $1::int
        GROUP BY s.motif, s.terme, i.terme) t
      ORDER BY ignore, n DESC, dernier DESC, terme LIMIT $2`, [jours, limite])
}

export async function totaux(run: Run, jours: number): Promise<TotauxSuivi> {
  const t: TotauxSuivi = { total: 0, introuvable: 0, corrigee: 0, presentation: 0 }
  for (const r of await run<{ motif: Motif | 'trouvee'; n: number }>(
    `SELECT motif, SUM(n)::int AS n FROM recherches_suivi WHERE jour > ${JOUR} - $1::int GROUP BY motif`, [jours])) {
    t.total += r.n
    if (r.motif !== 'trouvee') t[r.motif] = r.n
  }
  return t
}

export async function ignorerTerme(run: Run, terme: string, ignorer: boolean): Promise<void> {
  await run(ignorer ? 'INSERT INTO recherches_ignorees (terme) VALUES ($1) ON CONFLICT DO NOTHING' : 'DELETE FROM recherches_ignorees WHERE terme = $1', [terme])
}

/** null si ce synonyme existe déjà. */
export async function ajouterSynonyme(run: Run, terme: string, cible: string): Promise<number | null> {
  const r = await run<{ id: number }>(
    `INSERT INTO search_synonyms (term, term_norm, target, kind) VALUES ($1, $2, $3, $4) ON CONFLICT (term, target) DO NOTHING RETURNING id`,
    [terme, foldPhonetic(terme), cible, hasArabic(terme) ? 'ar' : 'populaire'])
  return r[0]?.id ?? null
}

export async function retirerSynonyme(run: Run, id: number): Promise<boolean> {
  return (await run('DELETE FROM search_synonyms WHERE id = $1 RETURNING id', [id])).length > 0
}

/** 12 mois ; 30 jours pour un terme saisi une seule fois (faute isolée, ou texte qui n'avait rien à faire là). */
export async function purgerRecherches(run: Run): Promise<number> {
  return (await run(
    `DELETE FROM recherches_suivi s WHERE s.jour < ${JOUR} - interval '12 months'
        OR (s.motif <> 'trouvee' AND s.jour < ${JOUR} - 30
            AND (SELECT SUM(x.n) FROM recherches_suivi x WHERE x.terme = s.terme AND x.motif <> 'trouvee') = 1)
     RETURNING s.jour`)).length
}
