import { NextRequest, NextResponse } from 'next/server'
import { checkAdminAuth } from '@/lib/admin-auth'
import { publishPostToFacebook } from '@/lib/social-publish'
import {
  getPost,
  updatePost,
  markPublished,
  markError,
  regenererBrouillon,
  type PostEdits,
  type PostVisual,
  type SocialPost,
} from '@/lib/facebook-content'
import { visualOf } from '@/lib/social-visual'

/** Champs du visuel modifiables depuis l'admin (le reste — chiffres, icône — vient de la base). */
function visuelEdite(post: SocialPost, input: any): PostVisual | undefined {
  if (!input || typeof input !== 'object') return undefined
  const txt = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : undefined)
  const base = visualOf(post)
  const next: PostVisual = { ...base }
  const headline = txt(input.headline, 80)
  if (headline) next.headline = headline
  if (typeof input.subtitle === 'string') next.subtitle = txt(input.subtitle, 80) || undefined
  const cta = txt(input.cta, 40)
  if (cta) next.cta = cta
  if (Array.isArray(input.tags)) {
    next.tags = input.tags
      .filter((t: unknown): t is string => typeof t === 'string')
      .map((t: string) => t.trim().slice(0, 30))
      .filter(Boolean)
      .slice(0, 4)
  }
  return next
}

export const dynamic = 'force-dynamic'

/**
 * PATCH — modifie / valide un post.
 *   body: {
 *     action?: 'approve' | 'ignore' | 'publish' | 'regenerate',
 *     corps?, titre?, lien?, scheduled_for?,        // édition de contenu
 *     statut?: 'draft',                              // remise en brouillon
 *     lien_commentaire?: boolean,                    // lien en premier commentaire
 *     visuel?: { headline?, subtitle?, cta?, tags? } // textes de l'image
 *   }
 * action:'publish' publie immédiatement sur Facebook ; action:'regenerate'
 * remplace le sujet d'un brouillon par un autre de la même rubrique.
 */
export async function PATCH(request: NextRequest, { params }: { params: { id: string } }) {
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

    const body = await request.json().catch(() => ({}))

    // 1. Édition de contenu éventuelle (corps / titre / lien / date)
    const edits: PostEdits = {}
    for (const key of ['corps', 'titre', 'lien', 'scheduled_for'] as const) {
      if (typeof body[key] === 'string') edits[key] = body[key]
    }
    if (body.statut === 'draft') edits.statut = 'draft'
    if (typeof body.lien_commentaire === 'boolean') edits.lien_commentaire = body.lien_commentaire
    const visuel = visuelEdite(post, body.visuel)
    if (visuel) edits.visuel = visuel

    if (body.action === 'regenerate') {
      if (post.statut !== 'draft') {
        return NextResponse.json({ error: 'Seul un brouillon peut être régénéré' }, { status: 400 })
      }
      const updated = await regenererBrouillon(post)
      if (!updated) {
        return NextResponse.json({ error: 'Plus de nouveau sujet à proposer dans cette rubrique pour le moment' }, { status: 409 })
      }
      return NextResponse.json({ post: updated })
    }

    // 2. Actions d'état
    if (body.action === 'approve') edits.statut = 'approuve'
    else if (body.action === 'ignore') edits.statut = 'ignore'

    if (body.action === 'publish') {
      // Applique d'abord les éventuelles éditions, puis publie.
      const merged = { ...post, ...edits }
      const res = await publishPostToFacebook(merged)
      if (!res.success) {
        await markError(id, res.error || 'Échec de publication')
        return NextResponse.json({ error: res.error || 'Échec de publication' }, { status: 502 })
      }
      // Sauvegarde des éditions + marque comme publié
      if (Object.keys(edits).length) await updatePost(id, edits)
      await markPublished(id, res.postId || '')
      return NextResponse.json({ post: await getPost(id), warning: res.warning })
    }

    const updated = Object.keys(edits).length ? await updatePost(id, edits) : post
    return NextResponse.json({ post: updated })
  } catch (err: any) {
    if (err?.code === '42703') {
      return NextResponse.json({ error: 'Colonne manquante : appliquez sql/48_social_qualite.sql' }, { status: 500 })
    }
    console.error('[api/admin/social/:id] PATCH error:', err)
    return NextResponse.json({ error: 'Erreur serveur' }, { status: 500 })
  }
}
