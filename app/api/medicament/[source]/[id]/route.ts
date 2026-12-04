import { NextRequest, NextResponse } from 'next/server'
import { getClientIp, rateLimit } from '@/lib/rate-limit'
import { getCachedAlternatifsDCI, getCachedAtcHierarchyByDci, getCachedMedicamentById } from '@/lib/medicament-cache'
import { getCachedTerminologieFiche } from '@/lib/terminologie-cache'
import { allergiesDeDci } from '@/lib/allergies-core'
import { getPpa } from '@/lib/ppa'
import { getInteractionsVers, getRcpForFiche } from '@/lib/rcp'
import { getInteractionsAnsm } from '@/lib/interactions'
import { ficheMobile, parseFicheParams, parseLang } from '@/lib/api-mobile-core'

const SITE_URL = process.env.NEXT_PUBLIC_APP_URL || process.env.NEXT_PUBLIC_BASE_URL || 'https://www.dzair-pharma.net'

/**
 * Fiche médicament complète en JSON, pour l'application mobile :
 *   /api/medicament/enregistrement/123?lang=ar
 * Mêmes lectures (en cache) que la page /medicament/… : RCP (ANPP ou de référence),
 * interactions du Thesaurus ANSM, interactions citées par d'autres RCP, alternatives de même DCI.
 * Chaque bloc secondaire est non bloquant : en cas d'erreur il revient vide.
 */
export async function GET(req: NextRequest, { params }: { params: { source: string; id: string } }) {
  const limited = rateLimit(`medicament-json:ip:${getClientIp(req)}`, 300, 10 * 60 * 1000)
  if (limited !== null) {
    return NextResponse.json({ error: 'rate' }, { status: 429, headers: { 'Retry-After': String(limited) } })
  }
  const ref = parseFicheParams(params.source, params.id)
  if (!ref) return NextResponse.json({ error: 'Paramètres invalides' }, { status: 400 })
  const lang = parseLang(req.nextUrl.searchParams.get('lang'))

  try {
    const med = await getCachedMedicamentById(ref.source, ref.id)
    if (!med) return NextResponse.json({ error: 'Médicament introuvable' }, { status: 404 })

    const [ppa, rcps, entrantes, interactions, alternatifs, atc, termino] = await Promise.all([
      getPpa(med.n_enreg, med.code).catch(() => null),
      med.source === 'enregistrement' ? getRcpForFiche(med.n_enreg, med.code, med.dci).catch(() => []) : Promise.resolve([]),
      getInteractionsVers(med.dci).catch(() => []),
      // jamais pour un médicament retiré, comme sur la fiche web
      med.source === 'retrait' ? Promise.resolve(null) : getInteractionsAnsm(med.dci, lang).catch(() => null),
      med.dci ? getCachedAlternatifsDCI(med.dci, 11).catch(() => []) : Promise.resolve([]),
      med.dci ? getCachedAtcHierarchyByDci(med.dci).catch(() => []) : Promise.resolve([]),
      // voies EDQM pour l'icône de forme : jamais bloquant
      getCachedTerminologieFiche(med.forme, med.dosage, med.dci).catch(() => null),
    ])
    // Allergies HDO de la substance et de sa classe ATC : calcul local, comme la fiche web (jamais pour un retrait)
    const atc5 = atc.find(a => a.niveau === 5)?.code ?? null
    const allergies = med.source === 'retrait' ? null : (() => { try { return allergiesDeDci(med.dci, atc5) } catch { return null } })()

    return NextResponse.json(
      ficheMobile({ med, lang, ppa, rcps, interactions, entrantes, alternatifs, allergies, voies: termino?.voies ?? [], siteUrl: SITE_URL }),
      { headers: { 'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=600' } }
    )
  } catch (err) {
    console.error('[api/medicament]', (err as Error).message)
    return NextResponse.json({ error: 'Erreur serveur' }, { status: 500 })
  }
}
