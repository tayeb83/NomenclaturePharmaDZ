/**
 * Chiffres mis en avant sur l'accueil (« La nomenclature en chiffres » et « Comparer »).
 * Tout vient de sources déjà publiées sur le site, rien n'est estimé :
 *  - OBSERVATOIRE (lib/observatoire-data.ts, généré depuis l'Excel de la nomenclature) ;
 *  - le bilan de l'année, repris de l'article d'octobre 2026 (lib/articles-octobre-2026.ts).
 * À la prochaine version : régénérer l'observatoire et mettre à jour BILAN_ANNEE.
 */
import { OBSERVATOIRE } from './observatoire-data'
import { CLASSES_AR } from '@/app/observatoire/observatoire-ar'
import { ARTICLE_OCTOBRE_2026_SLUG } from './articles-octobre-2026'

/** Nouvelles présentations par version de l'année (article « Nomenclature d'octobre 2026 »). */
export const BILAN_ANNEE = {
  annee: 2026,
  total: 162,
  local: 99,
  versions: [
    { fr: 'avr.', ar: 'أفريل', n: 46 },
    { fr: 'juin', ar: 'جوان', n: 45 },
    { fr: 'août', ar: 'أوت', n: 44 },
    { fr: 'oct.', ar: 'أكتوبر', n: 27 },
  ],
  /** présentations mises en suspension temporaire dans la dernière version */
  suspensions: 87,
  articleSlug: ARTICLE_OCTOBRE_2026_SLUG,
} as const

export type HomeChiffres = {
  version: string
  presentations: number
  dci: number
  labos: number
  pays: number
  localPct: number
  generiquesPct: number
  bilan: typeof BILAN_ANNEE
  /** classes les plus fournies, de la moins à la plus produite localement */
  classes: { code: string; fr: string; ar: string; n: number; localPct: number }[]
  /** substances qui ont le plus de génériques (titulaires différents) */
  dciTop: { dci: string; titulaires: number; presentations: number }[]
  /** DCI vendues par un seul titulaire (aucune alternative) */
  dciSansAlternative: number
}

export function getHomeChiffres(): HomeChiffres {
  const k = OBSERVATOIRE.kpi
  const types = OBSERVATOIRE.types
  const totalTypes = Object.values(types).reduce((a, b) => a + b, 0)
  const classes = [...OBSERVATOIRE.classes]
    .sort((a, b) => b.n - a.n)
    .slice(0, 6)
    .sort((a, b) => a.local_pct - b.local_pct)
    .map(c => ({ code: c.code, fr: c.label, ar: CLASSES_AR[c.code] ?? c.label, n: c.n, localPct: c.local_pct }))
  return {
    version: OBSERVATOIRE.version,
    presentations: k.presentations,
    dci: k.dci,
    labos: k.labos,
    pays: k.pays,
    localPct: k.local_pct,
    generiquesPct: Math.round((types.GE / totalTypes) * 1000) / 10,
    bilan: BILAN_ANNEE,
    classes,
    dciTop: OBSERVATOIRE.dci_top.slice(0, 5).map(d => ({ ...d })),
    dciSansAlternative: OBSERVATOIRE.risque.mono,
  }
}
