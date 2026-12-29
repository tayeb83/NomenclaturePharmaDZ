import { NextRequest, NextResponse } from 'next/server'
import { getClientIp, rateLimit } from '@/lib/rate-limit'
import { suggererMedicaments } from '@/lib/verifier'

export const dynamic = 'force-dynamic'

/** GET ?q=dolip — marques et substances de la nomenclature, chaque marque avec sa substance. */
export async function GET(req: NextRequest) {
  const limite = rateLimit(`verifier-sugg:ip:${getClientIp(req)}`, 600, 10 * 60 * 1000)
  if (limite !== null) return NextResponse.json({ error: 'rate' }, { status: 429, headers: { 'Retry-After': String(limite) } })
  try {
    return NextResponse.json({ suggestions: await suggererMedicaments(req.nextUrl.searchParams.get('q') ?? '') })
  } catch (err) {
    console.error('[api/verifier/suggestions]', (err as Error).message)
    return NextResponse.json({ error: 'serveur' }, { status: 500 })
  }
}
