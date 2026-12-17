import { NextRequest, NextResponse } from 'next/server'
import { checkAdminAuth } from '@/lib/admin-auth'
import { refreshPostStats } from '@/lib/social-publish'

export const dynamic = 'force-dynamic'
export const maxDuration = 60

/** POST — relève maintenant les statistiques Facebook des posts des 30 derniers jours. */
export async function POST(request: NextRequest) {
  if (!checkAdminAuth(request)) {
    return NextResponse.json({ error: 'Non autorisé' }, { status: 401 })
  }
  try {
    return NextResponse.json(await refreshPostStats(30))
  } catch (err: any) {
    console.error('[api/admin/social/stats] error:', err)
    return NextResponse.json({ error: 'Erreur serveur' }, { status: 500 })
  }
}
