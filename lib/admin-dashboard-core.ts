/** Tableau de bord admin : calculs purs (sans base ni réseau). Tests : npm run test:admin. */

/** Une valeur par jour, du plus ancien au plus récent ; null = pas encore mesuré ce jour-là. */
export type Serie = (number | null)[]

export type EtatWilaya = 'ok' | 'attention' | 'expire' | 'absent'
export type WilayaGarde = { code: string; nom: string; etat: EtatWilaya; detail: string }

type Planning = { commune_name_fr: string; period_to: string }

const jourFr = (d: string) => new Date(`${d.slice(0, 10)}T00:00:00Z`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', timeZone: 'UTC' }).replace(/^1 /, '1er ')

/** « 2026-12-26 » + n jours. */
export function ajouterJours(jour: string, n: number): string {
  const d = new Date(`${jour}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}

/**
 * État d'une wilaya d'après le dernier planning de chacune de ses communes.
 * « attention » : un planning au moins est expiré ou finit d'ici 3 jours, les autres courent encore.
 */
export function etatWilaya(plannings: Planning[], aujourdhui: string): { etat: EtatWilaya; detail: string } {
  if (!plannings.length) return { etat: 'absent', detail: 'aucun planning importé' }
  const fins = plannings.map(p => p.period_to.slice(0, 10)).sort()
  const derniere = fins[fins.length - 1]
  if (derniere < aujourdhui) return { etat: 'expire', detail: `planning expiré le ${jourFr(derniere)}` }

  const expires = plannings.filter(p => p.period_to.slice(0, 10) < aujourdhui).map(p => p.commune_name_fr)
  if (expires.length) {
    const noms = expires.length > 2 ? `${expires.slice(0, 2).join(', ')} et ${expires.length - 2} de plus` : expires.join(', ')
    return { etat: 'attention', detail: `planning expiré pour ${noms}` }
  }
  if (fins[0] <= ajouterJours(aujourdhui, 3)) return { etat: 'attention', detail: `planning à renouveler, fin le ${jourFr(fins[0])}` }
  return { etat: 'ok', detail: `planning à jour jusqu’au ${jourFr(fins[0])}` }
}

const mesures = (s: Serie) => s.filter((v): v is number => v !== null)

export function somme(s: Serie): number | null {
  const m = mesures(s)
  return m.length ? m.reduce((a, b) => a + b, 0) : null
}

/** Évolution en % ; null si la période précédente n'est pas entièrement mesurée ou vaut zéro. */
export function evolution(now: Serie, prev: Serie): number | null {
  const a = somme(now), b = somme(prev)
  if (a === null || !b || prev.includes(null)) return null
  return ((a - b) / b) * 100
}

/** Part des recherches abouties en %, pondérée par le nombre de recherches. */
export function tauxAboutie(abouties: Serie, total: Serie): number | null {
  const a = somme(abouties), t = somme(total)
  return a === null || !t ? null : (100 * a) / t
}

/** Haut d'échelle lisible (4 graduations entières) au-dessus du maximum. */
export function hautEchelle(max: number): number {
  if (max <= 4) return 4
  const brut = max / 4
  const p = 10 ** Math.floor(Math.log10(brut))
  const pas = [1, 1.5, 2, 2.5, 3, 4, 5, 7.5, 10].map(k => k * p).find(v => v >= brut && Number.isInteger(v)) ?? 10 * p
  return pas * 4
}

/** « depuis 6 jours » pour une date ISO ; vide si absente. */
export function anciennete(iso: string | null, maintenant: number = Date.now()): string {
  if (!iso) return ''
  const h = Math.max(0, (maintenant - new Date(iso).getTime()) / 3_600_000)
  if (h < 24) return 'reçu depuis moins de 24 h'
  const j = Math.floor(h / 24)
  return `le plus ancien attend depuis ${j} jour${j > 1 ? 's' : ''}`
}

const plat = (s: string) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()

/** Tous les mots de la saisie doivent figurer dans le texte, sans tenir compte des accents. */
export function correspond(texte: string, saisie: string): boolean {
  const t = plat(texte)
  return plat(saisie).split(/\s+/).filter(Boolean).every(m => t.includes(m))
}
