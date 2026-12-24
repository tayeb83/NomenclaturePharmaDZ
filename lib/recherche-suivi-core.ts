/** DwaDZ — suivi des recherches : ce qu'on enregistre d'une saisie, sans base ni réseau. */
import type { LigneIndex, ReponseMoteur } from './moteur-recherche.ts'

export const MOTIFS = ['introuvable', 'corrigee', 'presentation'] as const
export type Motif = (typeof MOTIFS)[number]
export type Echec = { motif: Motif; terme: string; exemple: string }

/** Saisie en minuscules, ou null si elle ne doit pas être enregistrée : trop courte, trop longue, e-mail, lien, numéro de téléphone. */
export function nettoyerSaisie(v: unknown): string | null {
  if (typeof v !== 'string' || v.length > 300) return null
  const q = v.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().toLowerCase()
  if (q.length < 3 || Array.from(q).length > 80 || q.split(' ').length > 10) return null
  if (/@|https?:|www\./.test(q) || (q.match(/\p{Nd}/gu) ?? []).length >= 9) return null
  return q
}

/** null : la recherche a abouti (nom, synonyme…). Sinon ce qui a manqué, réduit au mot en cause quand il est connu. */
export function classer(r: Pick<ReponseMoteur<LigneIndex>, 'lignes' | 'exact' | 'corrections' | 'introuvable' | 'compris' | 'synonyme'>, saisie: string): Echec | null {
  if (r.introuvable.length) return { motif: 'introuvable', terme: r.introuvable.join(' ').slice(0, 80), exemple: saisie }
  if (!r.lignes.length) return { motif: 'introuvable', terme: saisie, exemple: saisie }
  const fautes = r.corrections.filter(c => c.par === 'orthographe')
  if (fautes.length) return { motif: 'corrigee', terme: fautes.map(c => c.de).join(' ').slice(0, 80), exemple: saisie }
  // approchée sans correction : le dosage ou la forme demandés n'existent pas (un « sans … » non vérifiable n'est pas un échec)
  if (!r.exact && !r.synonyme && !r.compris.sansIgnore.length) return { motif: 'presentation', terme: saisie, exemple: saisie }
  return null
}
