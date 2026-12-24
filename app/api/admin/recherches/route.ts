import { NextRequest, NextResponse } from 'next/server'
import { checkAdminAuth } from '@/lib/admin-auth'
import { query } from '@/lib/db'
import { interroger, invaliderRechercheIndex, viser } from '@/lib/recherche-index'
import { ajouterSynonyme, ignorerTerme, listerTermes, retirerSynonyme, totaux } from '@/lib/recherche-suivi'
import { classer } from '@/lib/recherche-suivi-core'

export const dynamic = 'force-dynamic'

const erreur = (err: any) => {
  console.error('[api/admin/recherches]', err?.message)
  const absente = err?.code === '42P01'
  return NextResponse.json({
    error: !absente ? 'Erreur serveur' : /search_synonyms/.test(err.message)
      ? "La table search_synonyms n'existe pas : appliquez sql/11_search_synonyms.sql."
      : "La table recherches_suivi n'existe pas : appliquez sql/52_recherches_suivi.sql.",
  }, { status: 500 })
}
const refus = (error: string) => NextResponse.json({ error }, { status: 400 })
const marques = (lignes: { nom_marque: string }[]) => [...new Set(lignes.map(l => l.nom_marque))].slice(0, 4)

/** GET ?jours=30 — les termes, avec ce que le moteur en fait AUJOURD'HUI (un synonyme a pu régler le problème). */
export async function GET(req: NextRequest) {
  if (!checkAdminAuth(req)) return NextResponse.json({ error: 'Non autorisé' }, { status: 401 })
  const jours = Math.min(Math.max(Math.trunc(Number(req.nextUrl.searchParams.get('jours'))) || 30, 1), 365)
  try {
    const [t, termes] = await Promise.all([totaux(query, jours), listerTermes(query, jours)])
    const lignes = []
    for (const x of termes) {
      const r = await interroger(x.terme)
      lignes.push({
        ...x, regle: classer(r, x.terme) === null, trouve: r.lignes.length, marques: marques(r.lignes), proches: r.proches,
        corrige: r.corrections.filter(c => c.par === 'orthographe').flatMap(c => c.vers).slice(0, 4),
      })
    }
    return NextResponse.json({ totaux: t, termes: lignes })
  } catch (err) { return erreur(err) }
}

/**
 * POST { action: 'essai', cible }             ce que la cible ramène, avant d'enregistrer
 *      { action: 'synonyme', terme, cible }   terme → cible dans search_synonyms
 *      { action: 'retirer', id }              annule un synonyme
 *      { action: 'ignorer', terme, ignorer }  écarte le terme de la liste, ou l'y remet
 */
export async function POST(req: NextRequest) {
  if (!checkAdminAuth(req)) return NextResponse.json({ error: 'Non autorisé' }, { status: 401 })
  const b = await req.json().catch(() => ({}))
  const terme = typeof b?.terme === 'string' ? b.terme.trim().slice(0, 80) : ''
  const cible = typeof b?.cible === 'string' ? b.cible.replace(/\s+/g, ' ').trim().toUpperCase().slice(0, 200) : ''
  try {
    if (b?.action === 'ignorer') {
      if (!terme) return refus('Terme absent')
      await ignorerTerme(query, terme, b.ignorer !== false)
      return NextResponse.json({ ok: true })
    }
    if (b?.action === 'retirer') {
      if (!Number.isInteger(b.id) || !(await retirerSynonyme(query, b.id))) return refus('Synonyme introuvable')
      invaliderRechercheIndex()
      return NextResponse.json({ ok: true })
    }
    if (b?.action !== 'essai' && b?.action !== 'synonyme') return refus('Action inconnue')
    if (!cible) return refus('Indiquez la substance ou la marque visée.')
    // Chaque mot de la cible doit exister en entier dans la nomenclature : un nom tronqué ou fautif ne trouverait rien.
    const vise = await viser(cible)
    if (!vise.length) return refus(`« ${cible} » n'est pas dans la nomenclature sous cette écriture.`)
    if (b.action === 'essai') return NextResponse.json({ ok: true, cible, trouve: vise.length, marques: marques(vise) })
    if (!terme) return refus('Terme absent')
    const id = await ajouterSynonyme(query, terme, cible)
    if (id === null) return refus('Ce synonyme existe déjà.')
    invaliderRechercheIndex()
    return NextResponse.json({ ok: true, id, cible, trouve: (await interroger(terme)).lignes.length })
  } catch (err) { return erreur(err) }
}
