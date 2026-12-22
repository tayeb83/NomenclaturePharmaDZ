/**
 * DwaDZ — codes CIM-11 des faits de RCP (sql/50). Sans dépendance serveur : testable seul.
 *
 * Les titres viennent de l'OMS et s'affichent tels quels ; seule l'association entre un
 * fait et un code est faite, puis validée, par DwaDZ.
 */

import type { FaitType } from './rcp-core.ts'

/** exact : même notion ; large : le code couvre plus que le texte ; proche : voisin, sans équivalence. */
export type Relation = 'exact' | 'large' | 'proche'
export const RELATIONS: Relation[] = ['exact', 'large', 'proche']
export const RELATION_SIGNE: Record<Relation, string> = { exact: '≡', large: '⊃', proche: '≈' }

export type CodeCim11 = { code: string; titre_fr: string; titre_ar: string | null; uri: string; relation: Relation; version: string }

/** Types de faits qui décrivent une affection, donc codables. */
export const TYPES_CODABLES: FaitType[] = ['indication', 'contre_indication']

/** Page du navigateur de l'OMS pour un code (l'URI identifie le code, mais ne s'ouvre pas dans un navigateur). */
export function lienCim11(uri: string, version: string): string | null {
  const m = uri.match(/^https?:\/\/id\.who\.int\/icd\/release\/11\/(?:[\d-]+\/)?mms\/(\d+(?:\/(?:other|unspecified))?)$/)
  if (!m) return null
  const v = /^\d{4}-\d{2}$/.test(version) ? version : 'latestrelease'
  return `https://icd.who.int/browse/${v}/mms/fr#${m[1]}`
}

/** Même règle que `normaliser` dans scripts/import_cim11.py (tests/rcp/cim11.json vérifie les deux). */
export function normaliserCim11(s: string): string {
  return s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
    .replace(/œ/g, 'oe').replace(/æ/g, 'ae').replace(/\u0640/g, '').replace(/ى/g, 'ي').replace(/ة/g, 'ه')
    .replace(/[^\p{L}\p{N}]+/gu, ' ').trim()
}

const MOTS_VIDES = new Set(('de du des la le les un une et ou en au aux par pour avec sans dans sur dont non chez '
  + 'traitement prevention adulte enfant dose severe legere moderee particulier mois ans des autre autres '
  + 'من في على مع او الى').split(' '))

/** Mots utiles d'une recherche : normalisés, sans mots vides, pluriel français et article arabe retirés. */
export function motsRecherche(texte: string): string[] {
  const mots = normaliserCim11(texte).split(' ')
    .filter(m => m.length > 2 && !/^\d+$/.test(m))
    .map(m => (/^[a-z]{5,}[sx]$/.test(m) ? m.slice(0, -1) : m.startsWith('ال') && m.length > 4 ? m.slice(2) : m))
    .filter(m => !MOTS_VIDES.has(m)) // après le pluriel : « légères » → « legere »
  return [...new Set(mots)].slice(0, 12)
}

/** Début de code saisi à la main (« mg3 », « 8A80. ») : majuscules, sans espaces ; null si ce n'en est pas un. */
export function debutDeCode(texte: string): string | null {
  const t = texte.replace(/\s+/g, '').toUpperCase()
  return /^[0-9A-Z][0-9A-Z.]{1,9}$/.test(t) ? t : null
}

/** Le texte est-il un code CIM-11 (« MG26 », « 8a80.0 ») ? Renvoyé en majuscules. */
export function commeCode(texte: string): string | null {
  const t = texte.trim().toUpperCase()
  return /^[0-9A-HJ-NP-Z][A-HJ-NP-Z][0-9][0-9A-HJ-NP-Z](\.[0-9A-Z]{1,3})?$/.test(t) ? t : null
}
