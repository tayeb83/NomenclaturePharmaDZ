import { NextRequest, NextResponse } from 'next/server'
import { revalidateTag } from 'next/cache'
import { checkAdminAuth } from '@/lib/admin-auth'
import { query } from '@/lib/db'
import { searchConsoleConfiguree } from '@/lib/search-console'
import { annulerAction, appliquerAction, classerAction, dernierReleve, listerActions } from '@/lib/seo-agent'
import { controlerTexte, estModifiable } from '@/lib/seo-core'
import { erreurSeo } from '@/lib/seo-erreur'
import { SEO_TEXTES_TAG } from '@/lib/seo-textes'
import { analyserSearchConsole, redigerEnAttente } from '@/lib/seo-weekly'
import { redactionDisponible } from '@/lib/social-redaction'

export const dynamic = 'force-dynamic'
export const maxDuration = 300

const refus = (error: string, status = 400) => NextResponse.json({ error }, { status })

export async function GET(req: NextRequest) {
  if (!checkAdminAuth(req)) return refus('Non autorisé', 401)
  try {
    const [releve, actions] = await Promise.all([dernierReleve(query), listerActions(query)])
    return NextResponse.json({ gsc: searchConsoleConfiguree(), claude: redactionDisponible(), releve, actions })
  } catch (err) { return erreurSeo(err) }
}

/**
 * POST { action: 'analyser' }                            relevé Search Console et choix des pages
 *      { action: 'rediger' }                             textes des actions sans proposition
 *      { action: 'appliquer', id, titre, description }   met en ligne (champ vide : texte inchangé)
 *      { action: 'faite' | 'refuser' | 'annuler', id }
 */
export async function POST(req: NextRequest) {
  if (!checkAdminAuth(req)) return refus('Non autorisé', 401)
  const b = await req.json().catch(() => ({}))
  try {
    if (b?.action === 'analyser') return NextResponse.json(await analyserSearchConsole())
    if (b?.action === 'rediger') return NextResponse.json({ redigees: await redigerEnAttente() })
    if (!Number.isInteger(b?.id)) return refus('Action inconnue')
    let ok = false
    if (b.action === 'faite') ok = await classerAction(query, b.id, 'faite')
    else if (b.action === 'refuser') ok = await classerAction(query, b.id, 'refusee')
    else if (b.action === 'annuler') { ok = await annulerAction(query, b.id); revalidateTag(SEO_TEXTES_TAG) }
    else if (b.action === 'appliquer') {
      const a = (await listerActions(query)).find(x => x.id === b.id)
      if (!a) return refus('Action introuvable')
      if (!estModifiable(a.chemin)) return refus('Le titre de cette page se corrige à la main.')
      const lire = (v: unknown) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim() : '')
      const textes = { titre: lire(b.titre) || null, description: lire(b.description) || null }
      if (!textes.titre && !textes.description) return refus('Indiquez un titre ou une description.')
      for (const champ of ['titre', 'description'] as const) {
        const t = textes[champ]
        const c = t && controlerTexte(champ, t, a.chemin, { titre: a.titre_actuel, description: a.description_actuelle })
        if (c && c.bloquants.length) return refus(`${champ === 'titre' ? 'Titre' : 'Description'} : ${c.bloquants.join(' ; ')}.`)
      }
      ok = await appliquerAction(query, b.id, textes)
      revalidateTag(SEO_TEXTES_TAG)
    } else return refus('Action inconnue')
    return ok ? NextResponse.json({ ok: true }) : refus('Cette action a déjà été traitée : rechargez la page.', 409)
  } catch (err) { return erreurSeo(err) }
}
