import crypto from 'crypto'
import { NextRequest, NextResponse } from 'next/server'
import { searchConsoleConfiguree } from '@/lib/search-console'
import { analyserSearchConsole, redigerEnAttente } from '@/lib/seo-weekly'

export const dynamic = 'force-dynamic'
export const maxDuration = 300

function isValidBearerToken(header: string | null, expected: string | undefined): boolean {
  if (!header || !expected) return false
  const a = Buffer.from(header)
  const b = Buffer.from(`Bearer ${expected}`)
  return a.length === b.length && crypto.timingSafeEqual(a, b)
}

// Chaque mardi (voir vercel.json) : relevé Search Console, choix des pages, propositions. Ne met rien en ligne.
export async function GET(req: NextRequest) {
  if (!isValidBearerToken(req.headers.get('authorization'), process.env.CRON_SECRET)) {
    return NextResponse.json({ error: 'Non autorisé' }, { status: 401 })
  }
  if (!searchConsoleConfiguree()) return NextResponse.json({ ok: true, ignore: 'Search Console non configurée' })
  try {
    const analyse = await analyserSearchConsole()
    // Les actions sont déjà enregistrées : une panne de Claude ne les perd pas, l'admin peut relancer la rédaction.
    const redigees = await redigerEnAttente().catch((err: Error) => { console.error('[seo rédaction]', err.message); return null })
    return NextResponse.json({ ok: true, ...analyse, redigees })
  } catch (err) {
    console.error('[api/cron/seo-weekly]', (err as Error).message)
    return NextResponse.json({ error: 'Erreur interne du serveur' }, { status: 500 })
  }
}
