/**
 * DwaDZ — URLs des fiches médicament, optimisées pour la recherche.
 *
 * Les fiches étaient adressées par un identifiant nu
 * (/medicament/enregistrement/1943), qui ne dit rien du contenu ni à un
 * moteur de recherche ni à un visiteur lisant l'URL dans les résultats. On
 * ajoute un segment descriptif dérivé du nom commercial :
 *
 *   /medicament/enregistrement/1943/sulfadiazine-novagenerics-0-01-creme-derm
 *
 * L'identifiant reste la seule source de vérité : le slug est purement
 * décoratif et n'intervient jamais dans la résolution en base. Une fiche
 * atteinte sans slug — ou avec un slug périmé après un changement de nom —
 * est redirigée vers sa forme canonique, ce qui évite d'exposer plusieurs
 * URLs pour un même contenu.
 */

import { slugify } from './slug.ts'
import type { Lang } from './i18n'

/** Longueur maximale du segment descriptif (au-delà, aucun gain de pertinence). */
const MAX_SLUG_LENGTH = 80

type SluggableMedicament = {
  nom_marque: string
  dosage?: string | null
  forme?: string | null
}

/**
 * Construit le segment descriptif d'une fiche : nom commercial, dosage puis
 * forme galénique — l'ordre dans lequel les gens formulent leurs recherches.
 * Retourne une chaîne vide si rien d'exploitable, auquel cas l'URL reste
 * valide sans slug.
 */
export function medicamentSlug(med: SluggableMedicament): string {
  const raw = [med.nom_marque, med.dosage, med.forme].filter(Boolean).join(' ')
  const slug = slugify(raw)
  if (slug.length <= MAX_SLUG_LENGTH) return slug
  // On tronque sur une frontière de mot pour ne pas couper un terme en deux.
  return slug.slice(0, MAX_SLUG_LENGTH).replace(/-[^-]*$/, '')
}

/**
 * Chemin canonique d'une fiche. `lang` choisit la variante linguistique
 * indexable ; le slug est omis s'il n'y a rien de descriptif à ajouter.
 */
export function medicamentPath(
  source: string,
  id: number | string,
  med?: SluggableMedicament | null,
  lang: Lang = 'fr'
): string {
  const prefix = lang === 'ar' ? '/ar' : ''
  const base = `${prefix}/medicament/${source}/${id}`
  const slug = med ? medicamentSlug(med) : ''
  return slug ? `${base}/${slug}` : base
}

/** Entrée de l'index des slugs : une fiche, dans l'une des trois tables. */
export type SlugIndexEntry = { slug: string; source: string; id: number }

/**
 * Retrouve la fiche qu'une URL désignait d'après son segment descriptif.
 *
 * Jusqu'à décembre 2026, chaque import renumérotait les tables : l'URL
 * /medicament/enregistrement/3557/dapaflux-… indexée par Google pointait alors
 * vers un autre médicament. Le slug, lui, n'a pas bougé : c'est donc lui qui
 * dit quelle fiche le lien visait. Ordre de préférence :
 *   1. même source (une fiche passée aux retraits reste trouvable ensuite) ;
 *   2. identifiant le plus proche de celui demandé (une insertion ne décale
 *      les identifiants que de quelques rangs ; à slug égal entre deux
 *      conditionnements, c'est le plus probable).
 * Renvoie null si aucune fiche ne porte ce slug.
 */
export function resolveSlug(
  index: SlugIndexEntry[],
  slug: string,
  source: string,
  id: number
): SlugIndexEntry | null {
  if (!slug) return null
  let best: SlugIndexEntry | null = null
  let bestScore = Infinity
  for (const e of index) {
    if (e.slug !== slug) continue
    const score = (e.source === source ? 0 : 1e9) + Math.abs(e.id - id)
    if (score < bestScore) { best = e; bestScore = score }
  }
  return best
}

/**
 * Parmi d'anciennes URLs de fiches (chemins avec slug, éventuellement /ar),
 * celles qui redirigent aujourd'hui vers une autre fiche : leur identifiant ne
 * correspond plus à leur slug, mais le slug est retrouvé ailleurs. Ce sont
 * elles qu'il faut faire recrawler pour que Google suive la redirection.
 * Les URLs nues prennent le slug de leur identifiant d'août 2026 (`slugAncien`).
 * Les URLs déjà justes ou dont le slug n'existe plus sont écartées.
 */
export function urlsRenumerotees(
  paths: string[],
  index: SlugIndexEntry[],
  /** Slug visé par une URL nue (numérotation d'août 2026), s'il est connu. */
  slugAncien: (source: string, id: number) => string | null = () => null
): string[] {
  const parId = new Map<string, string>()
  for (const e of index) parId.set(`${e.source}/${e.id}`, e.slug)
  const re = /^(?:\/ar)?\/medicament\/(enregistrement|retrait|non_renouvele)\/(\d+)(?:\/([^/?#]+))?\/?$/
  return paths.filter(p => {
    const m = re.exec(p)
    if (!m) return false
    const [, source, id] = m
    const slug = m[3] || slugAncien(source, Number(id))
    if (!slug || parId.get(`${source}/${id}`) === slug) return false
    const cible = resolveSlug(index, slug, source, Number(id))
    return cible !== null && !(cible.source === source && cible.id === Number(id))
  })
}
