/**
 * DwaDZ — Cache de données des fiches médicament.
 *
 * Le layout racine lit les cookies (session admin, langue) et les en-têtes :
 * toutes les pages sont donc rendues dynamiquement, à chaque requête. Une
 * fiche coûtait ainsi une demi-douzaine d'allers-retours PostgreSQL par
 * affichage — y compris pour les ~11 000 URLs de fiches que Googlebot doit
 * explorer. Un temps de réponse élevé sur un catalogue de cette taille se
 * traduit directement par un budget d'exploration réduit : Google découvre
 * les URLs, les met en file, puis n'y revient pas — le fameux « Détectée,
 * actuellement non indexée ».
 *
 * Les fiches ne changent qu'à l'ingestion d'une nouvelle nomenclature MIPH,
 * soit quelques fois par an. On les sert donc depuis le cache de données, et
 * on l'invalide explicitement à l'ingestion via le tag `NOMENCLATURE_TAG`.
 */

import { unstable_cache } from 'next/cache'
import { getMedicamentById, getAlternatifsDCI, getGeneriques, getAllMedicamentIds, getMedicamentsDciSubstitution, getDciCandidatsSubstitution, getAtcHierarchyByDci, getMedicamentsByDci, getMedicamentsByMarque, getStats, getMedicamentInsightsData, getDcisByAtcPrefix, type AtcDciEntry, type MedicamentInsightsData } from './queries'
import type { MedicamentDetail, AtcCode, Enregistrement, Stats } from './db-types'
import { query } from './db'
import { composantsDci, dciLiees, normDci, type DciLiees, type DciListe } from './dci-core'
import { medicamentSlug, type SlugIndexEntry } from './medicament-url'

/** Tag d'invalidation : `revalidateTag(NOMENCLATURE_TAG)` après un import. */
export const NOMENCLATURE_TAG = 'nomenclature'

/** Repli temporel si le tag n'est jamais déclenché (24 h). */
const REVALIDATE_SECONDS = 86_400

export function getCachedMedicamentById(
  source: string,
  id: number
): Promise<MedicamentDetail | null> {
  return unstable_cache(
    () => getMedicamentById(source, id),
    ['medicament-v2', source, String(id)],
    { revalidate: REVALIDATE_SECONDS, tags: [NOMENCLATURE_TAG] }
  )()
}

export function getCachedAlternatifsDCI(dci: string, limit: number): Promise<Enregistrement[]> {
  return unstable_cache(
    () => getAlternatifsDCI(dci, limit),
    ['alternatifs-dci', dci, String(limit)],
    { revalidate: REVALIDATE_SECONDS, tags: [NOMENCLATURE_TAG] }
  )()
}

export function getCachedAtcHierarchyByDci(dci: string): Promise<AtcCode[]> {
  return unstable_cache(
    () => getAtcHierarchyByDci(dci),
    ['atc-hierarchy-v2', dci],
    { revalidate: REVALIDATE_SECONDS, tags: [NOMENCLATURE_TAG] }
  )()
}

/** Page /dci : substances enregistrées sous un code ATC (les voisines de classe). */
export function getCachedDcisByAtc(code: string): Promise<AtcDciEntry[]> {
  return unstable_cache(
    async () => (await getDcisByAtcPrefix(code)).filter(d => d.nb_produits > 0),
    ['dcis-atc', code],
    { revalidate: REVALIDATE_SECONDS, tags: [NOMENCLATURE_TAG] }
  )()
}

/** Pages /dci/[slug] : parmi les plus visitées depuis Google. */
export function getCachedMedicamentsByDci(dci: string, limit: number): Promise<Enregistrement[]> {
  return unstable_cache(
    () => getMedicamentsByDci(dci, limit),
    ['medicaments-by-dci', dci.toLowerCase(), String(limit)],
    { revalidate: REVALIDATE_SECONDS, tags: [NOMENCLATURE_TAG] }
  )()
}

/** Page /dci : substances d'une association, ou associations qui contiennent la substance. */
export function getCachedDciLiees(dci: string): Promise<DciLiees> {
  const cle = normDci(dci)
  return unstable_cache(
    async () => dciLiees(cle, await query<DciListe>(
      `SELECT MIN(dci) AS dci, COUNT(*)::INT AS n FROM enregistrements
        WHERE UPPER(TRIM(dci)) = ANY($1::text[]) OR STRPOS(UPPER(dci), $2) > 0
        GROUP BY UPPER(TRIM(dci))`,
      [composantsDci(cle), cle]
    )),
    ['dci-liees', cle],
    { revalidate: REVALIDATE_SECONDS, tags: [NOMENCLATURE_TAG] }
  )()
}

/** Pages /marque/[slug] et lien « toutes les présentations » des fiches. */
export function getCachedMedicamentsByMarque(slug: string, limit = 300): Promise<Enregistrement[]> {
  return unstable_cache(
    () => getMedicamentsByMarque(slug, limit),
    ['medicaments-by-marque', slug, String(limit)],
    { revalidate: REVALIDATE_SECONDS, tags: [NOMENCLATURE_TAG] }
  )()
}

/**
 * Statistiques globales : lues par le layout racine à CHAQUE page (version
 * affichée dans la nav). Sans cache, chaque affichage payait une requête
 * PostgreSQL de plus avant le moindre octet envoyé.
 */
export function getCachedStats(): Promise<Stats> {
  return unstable_cache(
    () => getStats(),
    ['stats'],
    { revalidate: 3600, tags: [NOMENCLATURE_TAG] }
  )()
}

/** Équivalents exacts et volumes du laboratoire, pour le bloc « analyse » des fiches. */
export function getCachedMedicamentInsights(med: {
  id: number
  dci: string | null
  dosage: string | null
  forme: string | null
  labo: string | null
}): Promise<MedicamentInsightsData> {
  return unstable_cache(
    () => getMedicamentInsightsData(med),
    ['medicament-insights', String(med.id)],
    { revalidate: REVALIDATE_SECONDS, tags: [NOMENCLATURE_TAG] }
  )()
}

/**
 * Index slug → fiche des trois tables, pour rattraper les URLs dont
 * l'identifiant a changé (voir `resolveSlug`). ~11 000 lignes : stocké en
 * tuples compacts pour rester loin de la limite de 2 Mo du cache de données.
 */
export async function getCachedSlugIndex(): Promise<SlugIndexEntry[]> {
  const tuples = await unstable_cache(
    async () => {
      const tables: [string, string][] = [
        ['enregistrement', 'enregistrements'],
        ['retrait', 'retraits'],
        ['non_renouvele', 'non_renouveles'],
      ]
      const out: [string, number, number][] = []
      for (let t = 0; t < tables.length; t++) {
        const rows = await query<{ id: number; nom_marque: string; dosage: string | null; forme: string | null }>(
          `SELECT id, nom_marque, dosage, forme FROM ${tables[t][1]}`
        ).catch(() => [])
        for (const r of rows) {
          const slug = medicamentSlug(r)
          if (slug) out.push([slug, t, Number(r.id)])
        }
      }
      return out
    },
    ['medicament-slug-index-v1'],
    { revalidate: REVALIDATE_SECONDS, tags: [NOMENCLATURE_TAG] }
  )()
  const sources = ['enregistrement', 'retrait', 'non_renouvele']
  return tuples.map(([slug, t, id]) => ({ slug, source: sources[t], id }))
}

/**
 * Page /substitution : la liste des génériques ne change qu'à l'ingestion.
 * Sans ce cache, chaque affichage relisait les génériques en base — c'était
 * la première source d'egress Supabase (quota du plan gratuit dépassé).
 */
export const getCachedGeneriques: typeof getGeneriques = unstable_cache(
  () => getGeneriques(),
  ['generiques-v2'],
  { revalidate: REVALIDATE_SECONDS, tags: [NOMENCLATURE_TAG] }
)

/** Sitemap : identité de toutes les fiches, relue une fois par jour au plus. */
export const getCachedAllMedicamentIds: typeof getAllMedicamentIds = unstable_cache(
  () => getAllMedicamentIds(),
  ['all-medicament-ids-v1'],
  { revalidate: REVALIDATE_SECONDS, tags: [NOMENCLATURE_TAG] }
)

/** Pages /substitution/[dci] : une DCI exacte (fiches de référence + génériques). */
export const getCachedMedicamentsDciSubstitution: typeof getMedicamentsDciSubstitution = unstable_cache(
  (dci: string) => getMedicamentsDciSubstitution(dci),
  ['substitution-dci-v1'],
  { revalidate: REVALIDATE_SECONDS, tags: [NOMENCLATURE_TAG] }
)

/** Pages /substitution/[dci] : DCI candidates quand le nom saisi omet le sel. */
export const getCachedDciCandidatsSubstitution: typeof getDciCandidatsSubstitution = unstable_cache(
  (terme: string) => getDciCandidatsSubstitution(terme),
  ['substitution-candidats-v1'],
  { revalidate: REVALIDATE_SECONDS, tags: [NOMENCLATURE_TAG] }
)
