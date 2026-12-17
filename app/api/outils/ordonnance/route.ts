import { NextRequest, NextResponse } from 'next/server'
import { getClientIp, rateLimit } from '@/lib/rate-limit'
import { analyserTexte } from '@/lib/ordonnance'
import { MAX_TEXTE } from '@/lib/ordonnance-core'

export const dynamic = 'force-dynamic'

/**
 * Ordonnance → médicaments de la nomenclature.
 *   POST JSON { texte: "DOLIPRANE 1000 mg cp\n1 cp 3 fois par jour\n…" }
 *
 * Le texte vient de la lecture faite sur l'appareil (Tesseract.js dans le
 * navigateur ou l'application mobile) ou d'une saisie à la main. Aucune image
 * ni aucun service payant : le coût est celui d'une recherche par ligne.
 * Le texte n'est ni stocké ni journalisé.
 */
export async function POST(req: NextRequest) {
  const limited = rateLimit(`ordonnance:ip:${getClientIp(req)}`, 40, 10 * 60 * 1000)
  if (limited !== null) {
    return NextResponse.json(
      { error: 'rate', message: 'Trop de demandes, réessayez dans quelques minutes.' },
      { status: 429, headers: { 'Retry-After': String(limited) } }
    )
  }

  let texte: unknown
  try {
    texte = (await req.json())?.texte
  } catch {
    return NextResponse.json({ error: 'format', message: 'Requête invalide.' }, { status: 400 })
  }
  if (typeof texte !== 'string' || !texte.trim()) {
    return NextResponse.json({ error: 'format', message: 'Aucun texte reçu.' }, { status: 400 })
  }

  try {
    const analyse = await analyserTexte(texte.slice(0, MAX_TEXTE))
    return NextResponse.json(analyse, { headers: { 'Cache-Control': 'private, no-store' } })
  } catch (err) {
    console.error('[api/outils/ordonnance]', (err as Error).message)
    return NextResponse.json({ error: 'serveur', message: 'Erreur serveur.' }, { status: 500 })
  }
}
