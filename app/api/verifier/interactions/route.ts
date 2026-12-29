import { NextRequest, NextResponse } from 'next/server'
import { getClientIp, rateLimit } from '@/lib/rate-limit'
import { verifierInteractions } from '@/lib/verifier'
import { lireMedicaments } from '@/lib/verifier-params'

export const dynamic = 'force-dynamic'

/** GET ?m=IBUPROFENE&m=RAMIPRIL&lang=fr — toutes les paires, sans compte. Aucune saisie n'est enregistrée. */
export async function GET(req: NextRequest) {
  // large : une IP mobile est souvent partagée
  const limite = rateLimit(`verifier-inter:ip:${getClientIp(req)}`, 200, 10 * 60 * 1000)
  if (limite !== null) return NextResponse.json({ error: 'rate' }, { status: 429, headers: { 'Retry-After': String(limite) } })
  const p = req.nextUrl.searchParams
  const dcis = lireMedicaments(p.getAll('m'))
  if (dcis.length < 2) return NextResponse.json({ error: 'deux' }, { status: 400 })
  try {
    const res = await verifierInteractions(dcis, p.get('lang') === 'ar' ? 'ar' : 'fr')
    if (!res) return NextResponse.json({ error: 'indisponible' }, { status: 503 })
    return NextResponse.json(res, { headers: { 'Cache-Control': 'private, no-store' } })
  } catch (err) {
    console.error('[api/verifier/interactions]', (err as Error).message)
    return NextResponse.json({ error: 'serveur' }, { status: 500 })
  }
}
