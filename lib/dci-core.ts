/**
 * Page d'une substance (/dci/[slug]) : calculs sans base ni React, testés par `npm run test:dci`.
 */

import type { Lang } from './i18n'

// ─── Associations de substances ───────────────────────────────

const EXPRIME_EN = /\s+EXPRIM[ÉE]E?S?\s+(?:EN|SOUS FORME DE)\s.*$/i
/** Clé de comparaison : majuscules, espaces normalisés (comme UPPER(TRIM(dci)) en base). */
export const normDci = (s: string) => s.replace(/\s+/g, ' ').trim().toUpperCase()

/** Substances d'une association (« A / B », « A + B », « A ET B »), sans la mention « exprimé en ». Une seule entrée : substance simple. */
export function composantsDci(dci: string): string[] {
  const noms = dci.split(/\s*[+/]\s*|\s+ET\s+/i).map(p => normDci(p.replace(EXPRIME_EN, ''))).filter(Boolean)
  return [...new Set(noms)]
}

export type DciListe = { dci: string; n: number }
export type DciLiees = { composants: DciListe[]; associations: DciListe[] }

/** Pages liées : les substances d'une association, ou les associations qui contiennent la substance. Noms exacts seulement. */
export function dciLiees(dci: string, candidates: DciListe[]): DciLiees {
  const cle = normDci(dci)
  const composants = composantsDci(dci)
  const autres = candidates.filter(c => normDci(c.dci) !== cle)
  if (composants.length > 1) {
    return { composants: autres.filter(c => composants.includes(normDci(c.dci))), associations: [] }
  }
  return {
    composants: [],
    associations: autres
      .filter(c => { const p = composantsDci(c.dci); return p.length > 1 && p.includes(cle) })
      .sort((a, b) => b.n - a.n || a.dci.localeCompare(b.dci, 'fr')),
  }
}

// ─── Classe ATC ───────────────────────────────────────────────

/** Une substance peut avoir plusieurs codes ATC : une chaîne (niveau 1 → 5) par code le plus précis. */
export function chainesAtc<T extends { code: string; niveau: number }>(niveaux: T[]): T[][] {
  const uniques = [...new Map(niveaux.map(n => [n.code, n])).values()].sort((a, b) => a.niveau - b.niveau)
  return uniques
    .filter(n => !uniques.some(m => m.code !== n.code && m.code.startsWith(n.code)))
    .sort((a, b) => a.code.localeCompare(b.code))
    .map(f => uniques.filter(n => f.code.startsWith(n.code)))
}

// ─── Prix ─────────────────────────────────────────────────────

export type PpaParFiche = Record<string, number>
export const clePpa = (nEnreg: string, code: string | null | undefined) => `${nEnreg}|${(code ?? '').trim()}`

/** Plus petit et plus grand PPA saisis pour ces présentations ; null si aucun ne l'est. */
export function fourchettePpa(meds: { n_enreg: string; code: string | null }[], ppa: PpaParFiche): { min: number; max: number } | null {
  const v = meds.map(m => ppa[clePpa(m.n_enreg, m.code)]).filter((x): x is number => typeof x === 'number')
  return v.length ? { min: Math.min(...v), max: Math.max(...v) } : null
}

/** Valeurs distinctes non vides, dans l'ordre d'apparition. */
export function distincts(valeurs: (string | null | undefined)[]): string[] {
  return [...new Set(valeurs.map(v => (v ?? '').replace(/\s+/g, ' ').trim()).filter(Boolean))]
}

// ─── Title et meta description ────────────────────────────────

export type DciSeo = {
  dci: string
  nbMeds: number
  nbGeneriques: number
  marques: string[]
  aPrix: boolean
  aIndications: boolean
  nbInteractions: number
}

const TITLE_MAX = 52
const DESCRIPTION_MAX = 158
const pl = (n: number) => (n > 1 ? 's' : '')

/** N'annonce que ce que la page contient : prix seulement si un PPA est saisi, indications seulement si un texte relu existe. */
export function buildDciTitle(s: DciSeo): string {
  const promesses = [
    s.aIndications && 'indications', s.aPrix && 'prix', s.nbGeneriques > 0 && 'génériques', s.nbInteractions > 0 && 'interactions',
  ].filter((x): x is string => !!x)
  for (let k = Math.min(3, promesses.length); k > 0; k--) {
    const t = `${s.dci} en Algérie : ${promesses.slice(0, k).join(', ')}`
    if (t.length <= TITLE_MAX) return t
  }
  return `${s.dci} en Algérie`
}

export function buildDciDescription(s: DciSeo): string {
  const base = `${s.dci} en Algérie : ${s.nbMeds} médicament${pl(s.nbMeds)} enregistré${pl(s.nbMeds)}${s.nbGeneriques ? `, dont ${s.nbGeneriques} générique${pl(s.nbGeneriques)}` : ''}.`
  const contenu = [
    s.aIndications && 'indications', s.nbInteractions > 0 && `${s.nbInteractions} interaction${pl(s.nbInteractions)}`, s.aPrix && 'prix (PPA)',
  ].filter((x): x is string => !!x).join(', ')
  const fin = contenu ? ` ${contenu[0].toUpperCase()}${contenu.slice(1)}.` : ''
  // Les noms commerciaux, que l'internaute reconnaît : autant que la place le permet.
  for (let k = Math.min(4, s.marques.length); k > 0; k--) {
    const d = `${base} Noms commerciaux : ${s.marques.slice(0, k).join(', ')}.${fin}`
    if (d.length <= DESCRIPTION_MAX) return d
  }
  return (base + fin).length <= DESCRIPTION_MAX ? base + fin : base
}

/** Phrase d'introduction de la page, tirée de la nomenclature. */
export function introDci(o: { nbMeds: number; nbGeneriques: number; nbLocaux: number; nbMarques: number }, lang: Lang): string {
  const { nbMeds: m, nbGeneriques: g, nbLocaux: l, nbMarques: q } = o
  if (lang === 'ar') return `${m} تقديم مسجل في الجزائر تحت ${q} اسم تجاري، منها ${g} جنيس و${l} مصنّع في الجزائر.`
  return `${m} présentation${pl(m)} enregistrée${pl(m)} en Algérie sous ${q} nom${pl(q)} commercia${q > 1 ? 'ux' : 'l'}, dont ${g} générique${pl(g)} et ${l} fabriquée${pl(l)} en Algérie.`
}
