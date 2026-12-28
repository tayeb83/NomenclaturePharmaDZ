/** DwaDZ — Titres et descriptions acceptés dans /admin/seo, appliqués aux métadonnées des pages. */
import type { Metadata } from 'next'
import { unstable_cache } from 'next/cache'
import { query } from './db'
import { appliquerTexte, normaliserChemin, type TextePage } from './seo-core'

/** `revalidateTag(SEO_TEXTES_TAG)` après chaque décision. */
export const SEO_TEXTES_TAG = 'seo-textes'

const charger = unstable_cache(
  () => query<TextePage & { chemin: string }>('SELECT chemin, titre, description FROM seo_textes').catch(err => {
    if (err?.code === '42P01') return [] // sql/53 pas encore appliqué
    throw err
  }),
  ['seo-textes'],
  { revalidate: 3600, tags: [SEO_TEXTES_TAG] }
)

/** À appeler en fin de generateMetadata. Jamais bloquant : au moindre problème, le texte automatique est servi. */
export async function avecTexteSeo(meta: Metadata, canonical: string, prix?: string | null): Promise<Metadata> {
  try {
    const chemin = normaliserChemin(new URL(canonical).pathname)
    return appliquerTexte(meta, (await charger()).find(t => t.chemin === chemin), prix)
  } catch { return meta }
}
