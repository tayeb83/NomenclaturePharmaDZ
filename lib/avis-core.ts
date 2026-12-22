/** DwaDZ — messages des visiteurs (bouton « Votre avis », page /contact) : validation, sans base ni réseau. */
import { normalizeEmail } from './training/validation.ts'

export const AVIS_TYPES = ['idee', 'erreur', 'critique', 'autre'] as const
export type AvisType = (typeof AVIS_TYPES)[number]
export const AVIS_STATUTS = ['nouveau', 'en_cours', 'traite', 'indesirable'] as const
export type AvisStatut = (typeof AVIS_STATUTS)[number]

export const MESSAGE_MIN = 5
export const MESSAGE_MAX = 2000

export type AvisInput = {
  type: AvisType
  message: string
  email: string | null
  page: string | null
  sujet: string | null
  lang: 'fr' | 'ar'
}
export type AvisRow = AvisInput & { id: number; statut: AvisStatut; created_at: string }

export const isAvisType = (v: unknown): v is AvisType => (AVIS_TYPES as readonly unknown[]).includes(v)
export const isAvisStatut = (v: unknown): v is AvisStatut => (AVIS_STATUTS as readonly unknown[]).includes(v)

/** Chemin interne seul : ni autre site, ni paramètres (une recherche peut révéler un problème de santé). */
export function cheminPage(v: unknown): string | null {
  if (typeof v !== 'string') return null
  const p = v.split(/[?#]/)[0]
  return p.length <= 300 && /^\/(?![/\\])[^\s\\]*$/.test(p) ? p : null
}

// caractères de contrôle, sauf retour à la ligne et tabulation
const sansControle = (s: string) => s.replace(/\r\n?/g, '\n').replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, '')

export function validerAvis(body: unknown): { ok: true; value: AvisInput } | { ok: false; error: 'type' | 'message' | 'email' } {
  const b = (body && typeof body === 'object' ? body : {}) as Record<string, unknown>
  if (!isAvisType(b.type)) return { ok: false, error: 'type' }
  const message = typeof b.message === 'string' ? sansControle(b.message).trim() : ''
  const n = Array.from(message).length // comme char_length de Postgres
  if (n < MESSAGE_MIN || n > MESSAGE_MAX) return { ok: false, error: 'message' }
  const saisi = typeof b.email === 'string' ? b.email.trim() : ''
  const email = saisi ? normalizeEmail(saisi) : null
  if (saisi && !email) return { ok: false, error: 'email' }
  const sujet = typeof b.sujet === 'string' ? sansControle(b.sujet).replace(/\s+/g, ' ').trim().slice(0, 160) : ''
  return { ok: true, value: { type: b.type, message, email, page: cheminPage(b.page), sujet: sujet || null, lang: b.lang === 'ar' ? 'ar' : 'fr' } }
}

/** Réponse par e-mail : ouvre la messagerie, avec le message cité. */
export function lienReponse(a: Pick<AvisRow, 'email' | 'message' | 'lang'>): string | null {
  if (!a.email) return null
  const sujet = a.lang === 'ar' ? 'رسالتكم إلى DwaDZ' : 'Votre message à DwaDZ'
  const cite = a.message.slice(0, 600).split('\n').map(l => `> ${l}`).join('\n')
  return `mailto:${encodeURIComponent(a.email)}?subject=${encodeURIComponent(sujet)}&body=${encodeURIComponent(`\n\n${cite}`)}`
}
