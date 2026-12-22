/** DwaDZ — messages des visiteurs : accès à la base (table avis_messages, sql/51_avis.sql). */
import type { AvisInput, AvisRow, AvisStatut } from './avis-core.ts'

type Run = <T>(sql: string, params?: unknown[]) => Promise<T[]>

export const CONSERVATION_MOIS = 12

export async function enregistrerAvis(run: Run, a: AvisInput): Promise<void> {
  await run(`INSERT INTO avis_messages (type, message, email, page, sujet, lang) VALUES ($1, $2, $3, $4, $5, $6)`,
    [a.type, a.message, a.email, a.page, a.sujet, a.lang])
}

/** Les nouveaux d'abord, puis les plus récents. */
export async function listerAvis(run: Run, limite = 500): Promise<AvisRow[]> {
  return run<AvisRow>(
    `SELECT id, type, message, email, page, sujet, lang, statut, created_at FROM avis_messages
      ORDER BY (statut = 'nouveau') DESC, created_at DESC, id DESC LIMIT $1`, [limite])
}

export async function changerStatut(run: Run, id: number, statut: AvisStatut): Promise<boolean> {
  return (await run(`UPDATE avis_messages SET statut = $2, updated_at = NOW() WHERE id = $1 RETURNING id`, [id, statut])).length > 0
}

export async function supprimerAvis(run: Run, id: number): Promise<boolean> {
  return (await run(`DELETE FROM avis_messages WHERE id = $1 RETURNING id`, [id])).length > 0
}

export async function purgerAvis(run: Run): Promise<number> {
  return (await run(`DELETE FROM avis_messages WHERE updated_at < NOW() - make_interval(months => $1) RETURNING id`, [CONSERVATION_MOIS])).length
}
