import { NextRequest, NextResponse } from 'next/server'
import { getGardeAroundBase } from '@/lib/garde'
import { algiersDateStr, coarsen, isInAlgeria, rankAroundMe } from '@/lib/garde-proximite'

/**
 * GET /api/garde/autour?lat=&lng=
 *
 * Pharmacies de garde les plus proches d'une position : d'abord celles de
 * garde en ce moment, sinon les prochaines de la journée. La position est
 * arrondie (~100 m), n'est ni enregistrée ni journalisée, et n'entre pas dans
 * la requête SQL : la base du jour est commune à tous et mise en cache.
 */
export const dynamic = 'force-dynamic'

/** Au-delà, on ne propose pas une garde « proche » : DwaDZ ne couvre pas encore la zone. */
const MAX_KM = 60

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url)
  const lat = Number(searchParams.get('lat'))
  const lng = Number(searchParams.get('lng'))
  if (!isInAlgeria({ lat, lng })) {
    return NextResponse.json({ error: 'Position hors d’Algérie ou invalide' }, { status: 400 })
  }

  try {
    const now = new Date()
    const pos = coarsen({ lat, lng })
    const base = await getGardeAroundBase(algiersDateStr(now))
    const result = rankAroundMe(base, pos, now, { limit: 6, maxKm: MAX_KM })
    return NextResponse.json({
      at: now.toISOString(),
      maxKm: MAX_KM,
      status: result.status,
      items: result.items.map(({ shift, distanceKm }) => ({
        distanceKm: Math.round(distanceKm * 100) / 100,
        id: shift.id,
        pharmacy_id: shift.pharmacy_id,
        name_fr: shift.name_fr,
        name_ar: shift.name_ar,
        address_fr: shift.address_fr,
        address_ar: shift.address_ar,
        phone_e164: shift.phone_e164,
        lat: shift.lat,
        lng: shift.lng,
        starts_at: shift.starts_at,
        ends_at: shift.ends_at,
        wilaya_code: shift.wilaya_code,
        commune_code: shift.commune_code,
      })),
    }, {
      // La réponse dépend de la position : aucun cache partagé.
      headers: { 'Cache-Control': 'private, no-store' },
    })
  } catch (err) {
    console.error('Garde autour API error:', err instanceof Error ? err.message : err)
    return NextResponse.json({ error: 'Erreur serveur' }, { status: 500 })
  }
}
