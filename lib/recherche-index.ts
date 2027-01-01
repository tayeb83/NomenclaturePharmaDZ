/**
 * DwaDZ — Recherche libre : charge la nomenclature en mémoire et interroge lib/moteur-recherche.ts.
 *
 * Enregistrés, retirés et non renouvelés sont lus une fois par instance, avec le code ATC, la criticité et les
 * synonymes. Pas de table dérivée à maintenir : l'index se relit seul au plus tard INDEX_TTL_MS après un changement
 * (import, synonyme ajouté) ; pendant la relecture, l'ancien continue de servir.
 */

import { query } from './db'
import type { SearchResult } from './db-types'
import { conditionsAvancees, type AdvancedSearchCondition } from './conditions-avancees'
import { construireIndexRecherche, lignesDeCible, rechercher, type IndexRecherche, type OptionsMoteur, type ReponseMoteur, type Synonyme } from './moteur-recherche'

const INDEX_TTL_MS = 10 * 60 * 1000

type Index = IndexRecherche<SearchResult>
const g = globalThis as unknown as { _rechercheCache?: { index: Index; at: number } | null; _rechercheLoading?: Promise<Index> | null }

const LISTES = [
  ['enregistrements', 'enregistrement', 'ACTIVE', 't.annee', 'NULL::DATE', 'NULL::TEXT', 't.date_final'],
  ['retraits', 'retrait', 'RETRAIT', 'NULL::SMALLINT', 't.date_retrait', 't.motif_retrait', 'NULL::DATE'],
  ['non_renouveles', 'non_renouvele', 'NON_RENOUVELE', 'NULL::SMALLINT', 'NULL::DATE', 'NULL::TEXT', 't.date_final'],
] as const

async function charger(): Promise<Index> {
  // Tables ajoutées par des migrations facultatives : sans elles, la recherche marche sans ATC, criticité ou synonymes.
  const [t] = await query<{ atc: boolean; crit: boolean; syn: boolean; codes: boolean }>(`
    SELECT to_regclass('public.dci_atc_mapping') IS NOT NULL AS atc,
           to_regclass('public.critical_mapping') IS NOT NULL AS crit,
           to_regclass('public.search_synonyms') IS NOT NULL AS syn,
           to_regclass('public.atc_codes') IS NOT NULL AS codes`)
  const [lignes, synonymes, substances] = await Promise.all([
    query<SearchResult>(`
      ${t.crit ? `WITH crit AS (
        SELECT DISTINCT ON (source_base, n_enregistrement) source_base, n_enregistrement, classe_therapeutique
        FROM critical_mapping
        ORDER BY source_base, n_enregistrement, (statut_match = 'OUI') DESC, score_global DESC NULLS LAST
      )` : ''}
      ${LISTES.map(([table, source, base, annee, retrait, motif, final]) => `
        SELECT '${source}' AS source, t.id, t.n_enreg, t.dci, t.nom_marque, t.forme, t.dosage, t.labo, t.pays, t.type_prod, t.statut,
               ${annee} AS annee, ${retrait} AS date_retrait, ${motif} AS motif_retrait, ${final} AS date_final,
               ${t.atc ? 'a.code_atc' : 'NULL::TEXT'} AS code_atc,
               ${t.crit ? 'c.classe_therapeutique IS NOT NULL' : 'FALSE'} AS is_critical,
               ${t.crit ? 'c.classe_therapeutique' : 'NULL::TEXT'} AS critical_class_therapeutique
        FROM ${table} t
        ${t.atc ? 'LEFT JOIN dci_atc_mapping a ON a.dci = UPPER(TRIM(t.dci))' : ''}
        ${t.crit ? `LEFT JOIN crit c ON c.source_base = '${base}' AND c.n_enregistrement = t.n_enreg` : ''}`).join(' UNION ALL ')}`),
    t.syn ? query<Synonyme>('SELECT term, target FROM search_synonyms ORDER BY id DESC') : [],
    t.codes ? query<{ nom: string }>('SELECT DISTINCT label_fr AS nom FROM atc_codes WHERE niveau = 5 AND label_fr IS NOT NULL') : [],
  ])
  return construireIndexRecherche(lignes, synonymes, substances.map(s => s.nom))
}

async function getIndex(): Promise<Index> {
  const c = g._rechercheCache
  if (c && Date.now() - c.at < INDEX_TTL_MS) return c.index
  // une seule lecture à la fois, même sous des requêtes simultanées
  g._rechercheLoading ??= charger()
    .then(index => { g._rechercheCache = { index, at: Date.now() }; return index })
    .finally(() => { g._rechercheLoading = null })
  if (!c) return g._rechercheLoading
  g._rechercheLoading.catch(e => console.error('[recherche] relecture de l\'index impossible, l\'ancien reste servi', e))
  return c.index
}

/** À appeler après un import de nomenclature : l'index est reconstruit à la prochaine recherche de cette instance. */
export function invaliderRechercheIndex(): void {
  g._rechercheCache = null
}

/** Réponse brute du moteur, pour le suivi des recherches (lib/recherche-suivi.ts). */
export async function interroger(q: string, options: OptionsMoteur = {}): Promise<ReponseMoteur<SearchResult>> {
  return rechercher(await getIndex(), q, options)
}

export async function viser(cible: string): Promise<SearchResult[]> {
  return lignesDeCible(await getIndex(), cible)
}

export type FiltresRecherche = {
  labo?: string
  substance?: string
  activeOnly?: boolean
  advanced?: AdvancedSearchCondition[]
  /** `q` est un nom de substance choisi dans les suggestions : ni dosage ni forme à y lire. */
  dciMode?: boolean
}

/** Ce que le moteur a compris, corrigé ou n'a pas trouvé : à dire au visiteur. */
export type LectureRecherche = Pick<ReponseMoteur<SearchResult>, 'compris' | 'corrections' | 'introuvable' | 'proches'>
export type TolerantSearchResponse = {
  /** la liste est approchée : mot corrigé, synonyme, ou dosage / forme demandés absents */
  fuzzy: boolean
  /** Substance recherchée à la place d'un synonyme (doliprane étranger, nom courant…) */
  matchedTerm: string | null
  synonymTerm: string | null
  lecture: LectureRecherche
  /** toutes les lignes trouvées, classées */
  results: SearchResult[]
}

export async function searchMedicamentsTolerant(q: string, scope = 'all', filtres: FiltresRecherche = {}): Promise<TolerantSearchResponse> {
  const garder = conditionsAvancees(filtres.advanced)
  const vide = !q.trim() && !filtres.labo?.trim() && !filtres.substance?.trim() && !garder
  const r = vide
    ? { lignes: [], exact: true, synonyme: null, corrections: [], introuvable: [], proches: [], compris: { mots: [], dosage: null, forme: null, sans: [], sansIgnore: [] } } as ReponseMoteur<SearchResult>
    : rechercher(await getIndex(), q.slice(0, 200), { scope, labo: filtres.labo, substance: filtres.substance, actifs: filtres.activeOnly, nomSeul: filtres.dciMode, garder: garder ?? undefined })
  const syn = r.exact ? null : r.synonyme
  return {
    results: r.lignes, fuzzy: r.lignes.length > 0 && !r.exact, matchedTerm: syn?.target ?? null, synonymTerm: syn?.term ?? null,
    lecture: { compris: r.compris, corrections: r.corrections, introuvable: r.introuvable, proches: r.proches },
  }
}
