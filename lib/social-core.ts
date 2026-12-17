/**
 * DwaDZ — Fonctions pures des publications Facebook (sans base, sans réseau),
 * partagées par le générateur (lib/facebook-content.ts), la publication
 * (lib/social-publish.ts), la rédaction assistée (lib/social-redaction.ts) et
 * l'admin. Testées par tests/social/*.test.ts.
 */

export type RubriqueSociale = 'classe' | 'algerie' | 'retrait' | 'nouveaute' | 'demande'

export const DEFAULT_APP_URL = 'https://www.dzair-pharma.net'

export function appUrl(): string {
  return (process.env.NEXT_PUBLIC_APP_URL || process.env.NEXT_PUBLIC_BASE_URL || DEFAULT_APP_URL).replace(/\/$/, '')
}

/**
 * Reconstruit un lien absolu à partir du domaine courant, quel que soit le
 * domaine — éventuellement obsolète — stocké en base. On ne garde que le
 * chemin (+ query) du lien enregistré.
 */
export function normalizeLien(lien: string | null | undefined, base = appUrl()): string | null {
  if (!lien) return null
  try {
    const u = new URL(lien)
    return `${base}${u.pathname}${u.search}`
  } catch {
    const path = lien.startsWith('/') ? lien : `/${lien}`
    return `${base}${path}`
  }
}

/**
 * Ajoute les paramètres UTM au lien publié : le trafic venu de chaque post
 * devient mesurable (source facebook, campagne = rubrique, contenu = n° du post).
 * Les UTM déjà présents ne sont pas écrasés.
 */
export function lienTrace(
  lien: string | null | undefined,
  opts: { rubrique?: string; postId?: number | null } = {},
  base = appUrl()
): string | null {
  const abs = normalizeLien(lien, base)
  if (!abs) return null
  try {
    const u = new URL(abs)
    const set = (k: string, v: string | undefined) => { if (v && !u.searchParams.has(k)) u.searchParams.set(k, v) }
    set('utm_source', 'facebook')
    set('utm_medium', 'social')
    set('utm_campaign', opts.rubrique ? `fb_${opts.rubrique}` : 'fb_page')
    if (opts.postId != null) set('utm_content', `post_${opts.postId}`)
    return u.toString()
  } catch {
    return abs
  }
}

// ─── Hashtags ────────────────────────────────────────────────────────────────

/**
 * Hashtags fixes par rubrique : 3 à 4 tags courts et réellement suivis,
 * plutôt que des libellés ATC collés en un seul mot.
 */
export const HASHTAGS_RUBRIQUE: Record<RubriqueSociale, string[]> = {
  classe: ['Médicaments', 'Pharmacie', 'Algérie', 'DwaDZ'],
  algerie: ['MadeInAlgeria', 'Pharmacie', 'Algérie', 'DwaDZ'],
  retrait: ['Pharmacovigilance', 'Pharmacie', 'Algérie', 'DwaDZ'],
  nouveaute: ['Nouveautés', 'Médicaments', 'Algérie', 'DwaDZ'],
  demande: ['Pharmacie', 'Algérie', 'DwaDZ'],
}

/**
 * Un hashtag thématique facultatif tiré d'un libellé, seulement s'il reste
 * lisible : un ou deux mots, 20 caractères au plus (« #Antidiabétiques »,
 * « #Antibiotiques »). Sinon rien.
 */
export function hashtagTheme(label: string | null | undefined): string | null {
  if (!label) return null
  const mots = label.split(/[^\p{L}\p{N}]+/u).filter(Boolean)
  if (!mots.length || mots.length > 2) return null
  const tag = mots.map((m) => m.charAt(0).toUpperCase() + m.slice(1).toLowerCase()).join('')
  return tag.length >= 4 && tag.length <= 20 ? tag : null
}

export function hashtagsPour(rubrique: RubriqueSociale, theme?: string | null): string {
  const base = HASHTAGS_RUBRIQUE[rubrique] ?? HASHTAGS_RUBRIQUE.classe
  const tags = theme ? [base[0], theme, ...base.slice(1)] : base
  return [...new Set(tags)].slice(0, 5).map((t) => `#${t}`).join(' ')
}

// ─── Composition du message ──────────────────────────────────────────────────

const HASHTAG_TAIL = /^([\s\S]*?)\n\n((?:#\S+\s*)+)$/

/**
 * Message final : corps + lien. Si le corps finit par un paragraphe de
 * hashtags, le lien se place juste avant (appel à l'action → lien → hashtags).
 * `lien` est inséré tel quel (déjà normalisé / tracé par l'appelant).
 * Sans lien, le corps est renvoyé tel quel.
 */
export function composeMessageAvecLien(corps: string, lien: string | null): string {
  if (!lien) return corps
  const m = corps.match(HASHTAG_TAIL)
  return m ? `${m[1]}\n${lien}\n\n${m[2].trim()}` : `${corps}\n${lien}`
}

/** Corps sans le lien, pour le mode « lien en premier commentaire ». */
export function texteCommentaireLien(lien: string, rubrique?: string): string {
  const intro = rubrique === 'retrait' ? '👉 Tous les retraits recensés' : '👉 Le détail sur DwaDZ'
  return `${intro} : ${lien}`
}

// ─── Aperçu Facebook ─────────────────────────────────────────────────────────

/**
 * Sur mobile, Facebook coupe la légende après ~125 caractères (ou 3 lignes)
 * par « … Voir plus ». C'est tout ce que la plupart des gens liront.
 */
export const FB_APERCU_CHARS = 125
export const FB_APERCU_LIGNES = 3

export function apercuFacebook(corps: string): { visible: string; tronque: boolean } {
  const lignes = corps.split('\n')
  let visible = lignes.slice(0, FB_APERCU_LIGNES).join('\n')
  let tronque = lignes.length > FB_APERCU_LIGNES
  if (visible.length > FB_APERCU_CHARS) {
    const coupe = visible.slice(0, FB_APERCU_CHARS)
    const espace = coupe.lastIndexOf(' ')
    visible = (espace > 80 ? coupe.slice(0, espace) : coupe).trimEnd()
    tronque = true
  }
  return { visible, tronque }
}

/** Première ligne non vide : l'accroche. */
export function accrocheDe(corps: string): string {
  return corps.split('\n').map((l) => l.trim()).find(Boolean) ?? ''
}

// ─── Garde-fou des textes rédigés par Claude ─────────────────────────────────

/** Nombres d'un texte, normalisés (espaces fines / insécables et séparateurs retirés). */
export function nombresDe(texte: string): string[] {
  const out = new Set<string>()
  const re = /\d[\d\s\u00a0\u202f.,]*\d|\d/g
  for (const m of texte.match(re) ?? []) {
    // « 12 345 » → 12345 ; « 3,5 » → 3.5 ; on ignore la ponctuation finale.
    const brut = m.replace(/[\s\u00a0\u202f]/g, '')
    const norm = brut.replace(/,/g, '.').replace(/\.(?=\d{3}(\D|$))/g, '')
    out.add(norm.replace(/\.$/, ''))
  }
  return [...out]
}

/**
 * Nombres présents dans `texte` mais absents des faits fournis : une valeur
 * qui n'existe pas dans la base est une erreur à corriger avant publication.
 * Les petits entiers (≤ 10) sont tolérés (« 3 conseils », « 1 sur 2 »).
 */
export function nombresNonSources(texte: string, faits: string): string[] {
  const connus = new Set(nombresDe(faits))
  return nombresDe(texte).filter((n) => {
    if (connus.has(n)) return false
    const v = Number(n)
    return !(Number.isInteger(v) && v >= 0 && v <= 10)
  })
}

/** Liens présents dans un texte (Claude ne doit pas en écrire : le lien est ajouté à la publication). */
export function contientLien(texte: string): boolean {
  return /https?:\/\/|www\.|\b[\w-]+\.(?:net|com|dz|org)\b/i.test(texte)
}

export type VarianteRedaction = {
  ton: string
  corps: string
  langue: 'fr' | 'ar'
  alertes: string[]
}

/**
 * Contrôle une variante proposée : chiffres inventés, lien écrit en dur,
 * accroche trop longue pour l'aperçu mobile.
 */
export function controlerVariante(corps: string, faits: string): string[] {
  const alertes: string[] = []
  const inventes = nombresNonSources(corps, faits)
  if (inventes.length) alertes.push(`Chiffres absents des données : ${inventes.join(', ')} — à vérifier`)
  if (contientLien(corps)) alertes.push('Contient un lien : il sera ajouté automatiquement, retirez-le')
  if (accrocheDe(corps).length > FB_APERCU_CHARS) alertes.push(`Accroche de plus de ${FB_APERCU_CHARS} caractères : coupée par « Voir plus » sur mobile`)
  return alertes
}

// ─── Statistiques ────────────────────────────────────────────────────────────

export type FbStats = {
  reactions?: number
  commentaires?: number
  partages?: number
  /** Personnes atteintes (si l'API d'insights répond) */
  portee?: number
  /** Clics sur le post (si l'API d'insights répond) */
  clics?: number
}

/** Score d'engagement simple pour comparer les posts entre eux. */
export function engagement(s: FbStats | null | undefined): number {
  if (!s) return 0
  return (s.reactions ?? 0) + 2 * (s.commentaires ?? 0) + 3 * (s.partages ?? 0) + (s.clics ?? 0)
}
