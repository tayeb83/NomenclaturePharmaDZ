import { NextRequest, NextResponse } from 'next/server'
import { getClientIp, rateLimit } from '@/lib/rate-limit'
import { chercherSubstances } from '@/lib/comparateur-medicaments'

export const dynamic = 'force-dynamic'

/** Recherche d'une substance (nomenclature et thésaurus) pour choisir un côté de la vérification : ?q=amio */
export async function GET(req: NextRequest) {
  const limited = rateLimit(`interactions-pub-subst:ip:${getClientIp(req)}`, 240, 10 * 60 * 1000)
  if (limited !== null) {
    return NextResponse.json({ error: 'rate' }, { status: 429, headers: { 'Retry-After': String(limited) } })
  }
  try {
    const results = await chercherSubstances(req.nextUrl.searchParams.get('q') ?? '')
    return NextResponse.json({ results }, { headers: { 'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=600' } })
  } catch (err) {
    console.error('[api/interactions/substances]', (err as Error).message)
    return NextResponse.json({ error: 'Erreur serveur' }, { status: 500 })
  }
}
