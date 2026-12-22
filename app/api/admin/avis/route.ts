import { NextRequest, NextResponse } from 'next/server'
import { checkAdminAuth } from '@/lib/admin-auth'
import { query } from '@/lib/db'
import { isAvisStatut } from '@/lib/avis-core'
import { changerStatut, listerAvis, supprimerAvis } from '@/lib/avis'

export const dynamic = 'force-dynamic'

const erreur = (err: any) => {
  console.error('[api/admin/avis]', err?.message)
  return NextResponse.json({
    error: err?.code === '42P01' ? "La table avis_messages n'existe pas : appliquez sql/51_avis.sql." : 'Erreur serveur',
  }, { status: 500 })
}

export async function GET(req: NextRequest) {
  if (!checkAdminAuth(req)) return NextResponse.json({ error: 'Non autorisé' }, { status: 401 })
  try {
    return NextResponse.json({ avis: await listerAvis(query) })
  } catch (err) { return erreur(err) }
}

/** POST { id, statut } change le statut ; { id, supprimer: true } efface définitivement. */
export async function POST(req: NextRequest) {
  if (!checkAdminAuth(req)) return NextResponse.json({ error: 'Non autorisé' }, { status: 401 })
  const body = await req.json().catch(() => ({}))
  const id = Number(body?.id)
  if (!Number.isInteger(id) || id < 1) return NextResponse.json({ error: 'Message inconnu' }, { status: 400 })
  if (body.supprimer !== true && !isAvisStatut(body.statut)) return NextResponse.json({ error: 'Statut inconnu' }, { status: 400 })
  try {
    const ok = body.supprimer === true ? await supprimerAvis(query, id) : await changerStatut(query, id, body.statut)
    return ok ? NextResponse.json({ ok }) : NextResponse.json({ error: 'Message introuvable' }, { status: 404 })
  } catch (err) { return erreur(err) }
}
