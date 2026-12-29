import { NextRequest, NextResponse } from 'next/server'
import { getAdminSessionInfo } from '@/lib/admin-auth'
import { parseUserAgent } from '@/lib/analytics-enrich'
import { query } from '@/lib/db'
import { lireEvenement } from '@/lib/outils-suivi-core'
import { getClientIp, rateLimit } from '@/lib/rate-limit'
import { allowedHostsFor, isSameOrigin } from '@/lib/training/security.ts'

export const dynamic = 'force-dynamic'

const RIEN = () => new NextResponse(null, { status: 204 })

/** POST { outil, action, emplacement } — un compteur du jour augmente. Ni robots, ni administrateurs connectés. */
export async function POST(req: NextRequest) {
  if (!isSameOrigin(req.headers, allowedHostsFor(req.headers.get('host'), process.env.NEXT_PUBLIC_APP_URL))) return RIEN()
  if (parseUserAgent(req.headers.get('user-agent') || '').bot) return RIEN()
  if (getAdminSessionInfo(req.cookies.get('admin_session')?.value)) return RIEN()
  const e = lireEvenement(await req.json().catch(() => null))
  // L'adresse sert à cette limite, jamais enregistrée.
  if (!e || rateLimit(`outil:${getClientIp(req)}`, 300, 10 * 60 * 1000) !== null) return RIEN()
  try {
    await query(
      `INSERT INTO outils_suivi (jour, outil, action, emplacement) VALUES ((NOW() AT TIME ZONE 'Africa/Algiers')::date, $1, $2, $3)
       ON CONFLICT (jour, outil, action, emplacement) DO UPDATE SET n = outils_suivi.n + 1`, [e.outil, e.action, e.emplacement])
  } catch (err: any) {
    console.error('[api/analytics/outil]', err?.code === '42P01' ? 'table absente : appliquer sql/54_outils_suivi.sql' : err?.message)
  }
  return RIEN()
}
