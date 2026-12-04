import { NextRequest, NextResponse } from 'next/server'
import { getClientIp, rateLimit } from '@/lib/rate-limit'
import { parseCote, partenaires } from '@/lib/comparateur-medicaments'
import { parseLang } from '@/lib/api-mobile-core'

export const dynamic = 'force-dynamic'

/**
 * Partenaires d'interaction d'un médicament ou d'une substance, regroupés et triés par gravité (application mobile) :
 *   /api/interactions/partenaires?a=enregistrement:12&lang=ar
 */
export async function GET(req: NextRequest) {
  const limited = rateLimit(`interactions-pub-part:ip:${getClientIp(req)}`, 120, 10 * 60 * 1000)
  if (limited !== null) {
    return NextResponse.json({ error: 'rate' }, { status: 429, headers: { 'Retry-After': String(limited) } })
  }
  const a = parseCote(req.nextUrl.searchParams.get('a'))
  if (!a) return NextResponse.json({ error: 'Un médicament ou une substance est nécessaire.' }, { status: 400 })

  try {
    const res = await partenaires(a, parseLang(req.nextUrl.searchParams.get('lang')))
    if (!res) return NextResponse.json({ error: 'Médicament introuvable.' }, { status: 404 })
    return NextResponse.json(res, { headers: { 'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=600' } })
  } catch (err) {
    console.error('[api/interactions/partenaires]', (err as Error).message)
    return NextResponse.json({ error: 'Erreur serveur' }, { status: 500 })
  }
}
