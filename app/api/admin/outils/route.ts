import { NextRequest, NextResponse } from 'next/server'
import { checkAdminAuth } from '@/lib/admin-auth'
import { query } from '@/lib/db'
import type { LigneSuivi } from '@/lib/outils-suivi-core'

export const dynamic = 'force-dynamic'

/** GET ?jours=30 — les compteurs bruts ; la page fait les totaux et les taux. */
export async function GET(req: NextRequest) {
  if (!checkAdminAuth(req)) return NextResponse.json({ error: 'Non autorisé' }, { status: 401 })
  const jours = Math.min(Math.max(Math.trunc(Number(req.nextUrl.searchParams.get('jours'))) || 30, 1), 365)
  try {
    const lignes = await query<LigneSuivi>(
      `SELECT to_char(jour, 'YYYY-MM-DD') AS jour, outil, action, emplacement, n FROM outils_suivi
        WHERE jour > (NOW() AT TIME ZONE 'Africa/Algiers')::date - $1::int ORDER BY jour DESC`, [jours])
    return NextResponse.json({ lignes }, { headers: { 'Cache-Control': 'private, no-store' } })
  } catch (err: any) {
    console.error('[api/admin/outils]', err?.message)
    return NextResponse.json({ error: err?.code === '42P01' ? "La table outils_suivi n'existe pas : appliquez sql/54_outils_suivi.sql." : 'Erreur serveur' }, { status: 500 })
  }
}
