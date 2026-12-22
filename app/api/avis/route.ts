import { NextRequest, NextResponse } from 'next/server'
import { query } from '@/lib/db'
import { getClientIp, rateLimit } from '@/lib/rate-limit'
import { allowedHostsFor, isSameOrigin } from '@/lib/training/security.ts'
import { validerAvis } from '@/lib/avis-core'
import { enregistrerAvis } from '@/lib/avis'

export const dynamic = 'force-dynamic'

const TAILLE_MAX = 16_384 // 2 000 caractères arabes ≈ 4 Ko, plus l'échappement JSON

/** POST — message d'un visiteur (idée, erreur, critique, autre). L'adresse IP sert à la limite d'envois, jamais enregistrée. */
export async function POST(req: NextRequest) {
  if (!isSameOrigin(req.headers, allowedHostsFor(req.headers.get('host'), process.env.NEXT_PUBLIC_APP_URL))) {
    return NextResponse.json({ error: 'origine' }, { status: 403 })
  }
  let body: any
  try {
    const texte = await req.text()
    if (texte.length > TAILLE_MAX) return NextResponse.json({ error: 'message' }, { status: 413 })
    body = JSON.parse(texte)
  } catch {
    return NextResponse.json({ error: 'message' }, { status: 400 })
  }
  // Champ piège, invisible pour les humains : le robot reçoit un faux succès.
  if (typeof body?.website === 'string' && body.website.trim()) return NextResponse.json({ ok: true })

  const avis = validerAvis(body)
  if (!avis.ok) return NextResponse.json({ error: avis.error }, { status: 400 })

  // Après la validation : une faute de saisie ne consomme pas d'envoi. Large, car une IP mobile est souvent partagée.
  const attente = rateLimit(`avis:${getClientIp(req)}`, 10, 60 * 60 * 1000)
  if (attente !== null) return NextResponse.json({ error: 'rate' }, { status: 429, headers: { 'Retry-After': String(attente) } })

  try {
    await enregistrerAvis(query, avis.value)
    return NextResponse.json({ ok: true })
  } catch (err: any) {
    console.error('[api/avis]', err?.code === '42P01' ? 'table absente : appliquer sql/51_avis.sql' : err?.message)
    return NextResponse.json({ error: 'serveur' }, { status: 500 })
  }
}
