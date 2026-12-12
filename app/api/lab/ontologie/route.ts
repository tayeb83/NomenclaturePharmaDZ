/**
 * GET /api/lab/ontologie — ontologie produit de la nomenclature (Lab, sessions admin seulement).
 *
 *   /api/lab/ontologie                    → chiffres et substances les plus fournies
 *   /api/lab/ontologie?q=amox             → substances dont le nom ou une marque contient la saisie
 *   /api/lab/ontologie?id=N2-91ce840af9   → un nœud : parents, enfants, spécialités, correspondances
 *   /api/lab/ontologie?relire=1           → nœuds dont le dosage ou la forme n'est pas reconnu
 *   /api/lab/ontologie?export=ttl|json    → téléchargement de toute l'ontologie
 *
 * Calcul en mémoire (lib/ontologie.ts), lecture seule de la table enregistrements.
 */

import { NextRequest, NextResponse } from 'next/server'
import { refuserSiPasLab } from '@/lib/lab-access'
import { medicamentPath } from '@/lib/medicament-url'
import { getOntologie } from '@/lib/ontologie'
import { aRelire, chercher, detailler, versArbre, versTurtle } from '@/lib/ontologie-core'
import { getClientIp, rateLimit } from '@/lib/rate-limit'

export const dynamic = 'force-dynamic'

const ID_VALIDE = /^(C|N[1-4])-[0-9a-f]{10}$/
const PRIVE = { 'Cache-Control': 'private, no-store' }

export async function GET(req: NextRequest) {
  const refus = refuserSiPasLab(req)
  if (refus) return refus
  const retry = rateLimit(`lab-ontologie:${getClientIp(req)}`, 240, 60_000)
  if (retry !== null) {
    return NextResponse.json({ error: 'Trop de requêtes. Réessayez dans un instant.' }, { status: 429, headers: { 'Retry-After': String(retry) } })
  }

  let onto
  try {
    onto = await getOntologie()
  } catch (e) {
    console.error('[lab/ontologie] calcul impossible', e)
    return NextResponse.json({ error: 'Nomenclature indisponible pour le moment.' }, { status: 503, headers: PRIVE })
  }
  const { index, version, calculeLe } = onto
  const sp = req.nextUrl.searchParams
  const lang = sp.get('lang') === 'ar' ? 'ar' : 'fr'

  const exp = sp.get('export')
  if (exp === 'ttl' || exp === 'json') {
    const corps = exp === 'ttl' ? versTurtle(index.noeuds, version) : JSON.stringify({ version, calculeLe, ...versArbre(index.noeuds) })
    const nom = `dwadz-ontologie-produit-${version.replace(/[^\w.-]+/g, '_')}.${exp}`
    return new NextResponse(corps, {
      headers: {
        ...PRIVE,
        'Content-Type': exp === 'ttl' ? 'text/turtle; charset=utf-8' : 'application/json; charset=utf-8',
        'Content-Disposition': `attachment; filename="${nom}"`,
      },
    })
  }

  const id = sp.get('id')
  if (id) {
    if (!ID_VALIDE.test(id)) return NextResponse.json({ error: 'Identifiant invalide.' }, { status: 400, headers: PRIVE })
    const d = detailler(index, id)
    if (!d) return NextResponse.json({ error: 'Nœud introuvable : la nomenclature a peut-être changé.' }, { status: 404, headers: PRIVE })
    const specialites = d.specialites.map(s => ({
      ...s, url: medicamentPath('enregistrement', s.id, { nom_marque: s.nom, dosage: s.dosageBrut, forme: s.formeBrute }, lang),
    }))
    return NextResponse.json({ version, noeud: { ...d, specialites } }, { headers: PRIVE })
  }

  if (sp.get('relire') === '1') {
    return NextResponse.json({ version, noeuds: aRelire(index) }, { headers: PRIVE })
  }

  const q = (sp.get('q') ?? '').slice(0, 80)
  return NextResponse.json({ version, calculeLe, stats: index.stats, resultats: chercher(index, q, q ? 50 : 40) }, { headers: PRIVE })
}
