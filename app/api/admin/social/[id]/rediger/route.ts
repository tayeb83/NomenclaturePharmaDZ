import { NextRequest, NextResponse } from 'next/server'
import { checkAdminAuth } from '@/lib/admin-auth'
import { getPost, updatePost } from '@/lib/facebook-content'
import { RedactionError, redigerVariantes } from '@/lib/social-redaction'

export const dynamic = 'force-dynamic'
// Un appel à Claude prend en général 10 à 30 secondes.
export const maxDuration = 60

/**
 * POST — propose trois légendes rédigées par Claude à partir des faits du post.
 *   body: { consigne?: string }   // ex. « plus court », « insister sur les génériques »
 * Les variantes sont enregistrées avec le post (colonne `variantes`) ; le
 * corps n'est PAS modifié : l'admin choisit, puis enregistre.
 */
export async function POST(request: NextRequest, { params }: { params: { id: string } }) {
  if (!checkAdminAuth(request)) {
    return NextResponse.json({ error: 'Non autorisé' }, { status: 401 })
  }
  const id = Number(params.id)
  if (!Number.isInteger(id)) {
    return NextResponse.json({ error: 'Identifiant invalide' }, { status: 400 })
  }

  try {
    const post = await getPost(id)
    if (!post) return NextResponse.json({ error: 'Introuvable' }, { status: 404 })
    if (post.statut === 'publie') {
      return NextResponse.json({ error: 'Ce post est déjà publié' }, { status: 400 })
    }

    const body = await request.json().catch(() => ({}))
    const consigne = typeof body.consigne === 'string' ? body.consigne : undefined
    const variantes = await redigerVariantes(post, { consigne })

    try {
      await updatePost(id, { variantes })
    } catch (err: any) {
      // Colonne absente (sql/48 pas appliqué) : on renvoie quand même les variantes.
      if (err?.code !== '42703') throw err
    }
    return NextResponse.json({ variantes })
  } catch (err: any) {
    if (err instanceof RedactionError) {
      return NextResponse.json({ error: err.message }, { status: 502 })
    }
    console.error('[api/admin/social/:id/rediger] error:', err)
    return NextResponse.json({ error: 'Erreur serveur' }, { status: 500 })
  }
}
