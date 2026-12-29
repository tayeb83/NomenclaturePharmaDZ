import { NextRequest, NextResponse } from 'next/server'
import { getClientIp, rateLimit } from '@/lib/rate-limit'
import { verifierAllergie } from '@/lib/verifier'
import { lireMedicaments } from '@/lib/verifier-params'

export const dynamic = 'force-dynamic'

/** GET ?a=0060520&m=AMOXICILLINE — verdict par médicament ; sans `m`, seulement les substances visées. Rien n'est enregistré. */
export async function GET(req: NextRequest) {
  const limite = rateLimit(`verifier-all:ip:${getClientIp(req)}`, 200, 10 * 60 * 1000)
  if (limite !== null) return NextResponse.json({ error: 'rate' }, { status: 429, headers: { 'Retry-After': String(limite) } })
  const p = req.nextUrl.searchParams
  try {
    const res = await verifierAllergie(p.get('a') ?? '', lireMedicaments(p.getAll('m')))
    if (!res) return NextResponse.json({ error: 'allergie' }, { status: 404 })
    return NextResponse.json(res, { headers: { 'Cache-Control': 'private, no-store' } })
  } catch (err) {
    console.error('[api/verifier/allergie]', (err as Error).message)
    return NextResponse.json({ error: 'serveur' }, { status: 500 })
  }
}
