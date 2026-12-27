/**
 * DwaDZ — accès aux RCP rattachés à une fiche (voir lib/rcp-core.ts).
 * Table absente (sql/26 non appliqué) ou sans rattachement : la fiche
 * n'affiche simplement pas le bloc.
 */

import { unstable_cache } from 'next/cache'
import { query, queryOne } from './db'
import { cleDci, fetchInteractionsVers, fetchRcpBadges, fetchRcpForDci, fetchRcpForFiche, loadMatchIndex, resolveDciLiens, type InteractionEntrante, type MatchIndex, type RcpBadge, type RcpDci, type RcpLink } from './rcp-core'

export * from './rcp-core'

export const RCP_TAG = 'rcp'

let tableExists: boolean | undefined
async function hasRcpTables(): Promise<boolean> {
  if (tableExists) return true
  const row = await queryOne<{ exists: boolean }>(
    `SELECT to_regclass('public.rcp_documents') IS NOT NULL AND to_regclass('public.rcp_fiches') IS NOT NULL AS "exists"`
  )
  tableExists = row?.exists ?? false
  return tableExists
}

// Index de rapprochement : une lecture des DCI et des classes ATC par instance et par heure.
let indexMemo: { at: number; index: MatchIndex } | undefined
async function getMatchIndex(): Promise<MatchIndex> {
  if (indexMemo && Date.now() - indexMemo.at < 3_600_000) return indexMemo.index
  const index = await loadMatchIndex(query)
  indexMemo = { at: Date.now(), index }
  return index
}

/**
 * RCP d'une fiche ; sans RCP rattaché, ceux de référence de sa substance (sql/43) quand la DCI est donnée.
 */
export function getRcpForFiche(nEnreg: string | null, code: string | null, dci?: string | null): Promise<RcpLink[]> {
  if (!nEnreg) return Promise.resolve([])
  const key = (code ?? '').trim()
  const substance = cleDci(dci)
  const lire = async () => ((await hasRcpTables()) ? fetchRcpForFiche(query, nEnreg, key, substance || null) : [])
  return unstable_cache(
    // une erreur remonte : le cache ne garde que des lectures complètes
    async () => {
      const rcps = await lire()
      return rcps.length ? resolveDciLiens(rcps, await getMatchIndex()) : rcps
    },
    ['rcp', 'v7', nEnreg, key, substance], // v7 : codes CIM-11
    { revalidate: 86_400, tags: [RCP_TAG] }
  )()
    // rapprochement en échec : le RCP s'affiche quand même, sans les liens vers les DCI, et hors cache
    .catch(lire)
}

/** RCP de la page d'une substance : cartes des RCP de référence, liens vers ceux de l'ANPP. */
export function getRcpForDci(dci: string): Promise<RcpDci> {
  const key = cleDci(dci)
  if (!key) return Promise.resolve({ reference: [], anpp: [] })
  return unstable_cache(
    async () => {
      if (!(await hasRcpTables())) return { reference: [], anpp: [] }
      const r = await fetchRcpForDci(query, key)
      return r.reference.length ? { ...r, reference: resolveDciLiens(r.reference, await getMatchIndex()) } : r
    },
    ['rcp-dci', 'v1', key],
    { revalidate: 86_400, tags: [RCP_TAG, 'nomenclature'] }
  )()
}

/** Pastilles RCP des résultats de recherche (ids de la table enregistrements). Jamais bloquant. */
export async function getRcpBadges(ids: number[]): Promise<Record<number, RcpBadge>> {
  if (!ids.length || !(await hasRcpTables().catch(() => false))) return {}
  return fetchRcpBadges(query, ids).catch(() => ({}))
}

/**
 * Interactions citées par les RCP d'autres substances, pour la page d'une DCI ou d'une fiche.
 * Rejette en cas d'erreur (à l'appelant de s'en passer) : « aucune interaction » n'est mis en
 * cache que si la base l'a vraiment répondu.
 */
export function getInteractionsVers(dci: string | null): Promise<InteractionEntrante[]> {
  const key = (dci ?? '').trim().toUpperCase()
  if (!key) return Promise.resolve([])
  return unstable_cache(
    async () => {
      if (!(await hasRcpTables())) return []
      return fetchInteractionsVers(query, key, await getMatchIndex())
    },
    ['rcp-vers', 'v3', key],
    { revalidate: 86_400, tags: [RCP_TAG] }
  )()
}

/** Ajoute aux résultats de recherche (fiches en vigueur) leur pastille RCP. Ne lève jamais. */
export async function avecPastillesRcp<T extends { source: string; id: number }>(results: T[]): Promise<(T & { rcp?: RcpBadge })[]> {
  const rcp = await getRcpBadges(results.filter(r => r.source === 'enregistrement').map(r => r.id))
  return results.map(r => (r.source === 'enregistrement' && rcp[r.id] ? { ...r, rcp: rcp[r.id] } : r))
}
