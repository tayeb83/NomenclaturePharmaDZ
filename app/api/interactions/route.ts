import { NextRequest, NextResponse } from 'next/server'
import { getClientIp, rateLimit } from '@/lib/rate-limit'
import { comparer, parseCote } from '@/lib/comparateur-medicaments'
import { interactionsMobile, parseLang, API_MOBILE_VERSION } from '@/lib/api-mobile-core'

export const dynamic = 'force-dynamic'

/**
 * Vérification publique des interactions entre deux médicaments (application mobile).
 * Chaque côté est une présentation ou une substance, au format du comparateur :
 *   /api/interactions?a=enregistrement:12&b=dci:AMIODARONE&lang=ar
 * Même calcul que /api/outils/comparateur-medicaments (Thesaurus ANSM, dans les deux sens),
 * sans compte : seules les interactions sont renvoyées, pas la comparaison des fiches.
 */
export async function GET(req: NextRequest) {
  const limited = rateLimit(`interactions-pub:ip:${getClientIp(req)}`, 120, 10 * 60 * 1000)
  if (limited !== null) {
    return NextResponse.json({ error: 'rate' }, { status: 429, headers: { 'Retry-After': String(limited) } })
  }
  const p = req.nextUrl.searchParams
  const a = parseCote(p.get('a'))
  const b = parseCote(p.get('b'))
  if (!a || !b) return NextResponse.json({ error: 'Deux médicaments ou substances sont nécessaires.' }, { status: 400 })
  const lang = parseLang(p.get('lang'))

  try {
    const res = await comparer(a, b, lang)
    if (!res) return NextResponse.json({ error: 'Médicament introuvable.' }, { status: 404 })
    const cote = (c: typeof res.a) => ({ type: c.type, libelle: c.libelle, dci: c.dci, composants: c.composants })
    return NextResponse.json({
      api_version: API_MOBILE_VERSION,
      lang,
      a: cote(res.a),
      b: cote(res.b),
      /** même substance des deux côtés : pas d'interaction à chercher */
      meme_dci: res.meme_dci,
      /** l'un des deux est retiré du marché : pas de recherche d'interaction */
      retrait: res.retrait,
      /** null : le thésaurus ne connaît aucune des deux substances (on ne peut pas conclure) */
      thesaurus_connu: res.interactions !== null,
      interactions: interactionsMobile(res.interactions),
    }, { headers: { 'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=600' } })
  } catch (err) {
    console.error('[api/interactions]', (err as Error).message)
    return NextResponse.json({ error: 'Erreur serveur' }, { status: 500 })
  }
}
