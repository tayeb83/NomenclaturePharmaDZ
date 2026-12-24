import { NextRequest, NextResponse } from 'next/server'
import { parseUserAgent } from '@/lib/analytics-enrich'
import { query } from '@/lib/db'
import { getClientIp, rateLimit } from '@/lib/rate-limit'
import { interroger } from '@/lib/recherche-index'
import { enregistrerRecherche } from '@/lib/recherche-suivi'
import { classer, nettoyerSaisie } from '@/lib/recherche-suivi-core'
import { allowedHostsFor, isSameOrigin } from '@/lib/training/security.ts'

export const dynamic = 'force-dynamic'

const RIEN = () => new NextResponse(null, { status: 204 })

/**
 * POST { q } — une recherche terminée (le visiteur a cessé de taper). Le moteur est rejoué ici, sans filtre : le
 * navigateur ne décide pas de ce qui est un échec, et un filtre trop étroit n'en est pas un.
 */
export async function POST(req: NextRequest) {
  if (!isSameOrigin(req.headers, allowedHostsFor(req.headers.get('host'), process.env.NEXT_PUBLIC_APP_URL))) return RIEN()
  if (parseUserAgent(req.headers.get('user-agent') || '').bot) return RIEN()
  const texte = await req.text().catch(() => '')
  let q: string | null = null
  try { q = texte.length <= 2000 ? nettoyerSaisie(JSON.parse(texte)?.q) : null } catch { /* corps illisible */ }
  // Large, car une IP mobile est souvent partagée. L'adresse sert à cette limite, jamais enregistrée.
  if (!q || rateLimit(`recherche:${getClientIp(req)}`, 120, 10 * 60 * 1000) !== null) return RIEN()
  try {
    await enregistrerRecherche(query, classer(await interroger(q), q))
  } catch (err: any) {
    console.error('[api/analytics/recherche]', err?.code === '42P01' ? 'table absente : appliquer sql/52_recherches_suivi.sql' : err?.message)
  }
  return RIEN()
}
