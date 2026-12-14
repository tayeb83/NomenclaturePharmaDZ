import { getCachedSlugIndex } from '@/lib/medicament-cache'
import { urlsRenumerotees } from '@/lib/medicament-url'
import anciennes from '@/lib/urls-fiches-gsc.json'
import { lecteurSlugsAout2026 } from '@/lib/slugs-aout-2026'

const APP_URL = process.env.NEXT_PUBLIC_APP_URL || process.env.NEXT_PUBLIC_BASE_URL || 'https://www.dzair-pharma.net'

export const revalidate = 86400
export const maxDuration = 60

/**
 * Sitemap TEMPORAIRE de migration (décembre 2026).
 *
 * L'import du 9 décembre a renuméroté les fiches : les URLs que Google
 * connaissait redirigent désormais vers la bonne fiche (voir resolveSlug),
 * mais Google ne le découvre qu'en les recrawlant. On lui liste donc les
 * anciennes URLs qui apportaient des clics (export Search Console), filtrées à
 * la volée : seules celles qui redirigent encore réellement sont déclarées.
 * La date est celle du correctif, pas « maintenant » : un <lastmod> qui bouge
 * à chaque lecture finit ignoré par Google.
 *
 * À retirer de l'index des sitemaps vers février 2027, quand la Search
 * Console ne montrera plus ces URLs dans « Page avec redirection ».
 */
const DATE_CORRECTIF = '2026-12-14'

export async function GET() {
  const paths = urlsRenumerotees(anciennes.paths, await getCachedSlugIndex(), await lecteurSlugsAout2026())
  const urls = paths
    .map(p => `  <url><loc>${APP_URL}${p}</loc><lastmod>${DATE_CORRECTIF}</lastmod></url>`)
    .join('\n')
  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`
  return new Response(xml, { headers: { 'Content-Type': 'application/xml; charset=utf-8' } })
}
