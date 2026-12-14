/**
 * Slugs des fiches dans la numérotation d'août 2026 (import du 30/09/2026,
 * en vigueur jusqu'à celui du 9/12/2026). Reconstitués à partir du fichier
 * MIPH d'août : l'import insérait les lignes dans l'ordre du fichier après
 * RESTART IDENTITY, donc identifiant = rang + 1. Vérifié sur les URLs de la
 * Search Console : 468 URLs indexées sur 468 en numérotation d'août concordent.
 *
 * Sert aux URLs SANS slug (/medicament/enregistrement/1943) indexées avant le
 * 12/11/2026 : seul l'identifiant d'août dit quelle fiche elles visaient.
 * Chargé à la demande (~360 Ko) : seule une URL nue en a besoin.
 */
type Table = Record<string, string[]>
let table: Promise<Table> | null = null

function charger(): Promise<Table> {
  table ??= import('./slugs-aout-2026.json').then(m => (m.default ?? m) as unknown as Table)
  return table
}

export async function slugAout2026(source: string, id: number): Promise<string | null> {
  const t = await charger()
  return t[source]?.[id - 1] || null
}

/** Version synchrone, une fois la table chargée (sitemap de migration). */
export async function lecteurSlugsAout2026(): Promise<(source: string, id: number) => string | null> {
  const t = await charger()
  return (source, id) => t[source]?.[id - 1] || null
}
