import { NextRequest, NextResponse } from 'next/server'
import { query } from '@/lib/db'
import { medicamentPath } from '@/lib/medicament-url'

export const dynamic = 'force-dynamic'

type Fiche = { id: number; nom_marque: string; dosage: string | null; forme: string | null }

/**
 * Lien stable vers l'exemple de la carte « RCP en 30 secondes » (DOLIPRANE 1000 mg comprimé),
 * utilisé par l'annonce de l'accueil, l'article et les publications Facebook.
 *
 * Les id de la table enregistrements changent à chaque import de la nomenclature : on
 * retrouve la fiche par son nom, de préférence celle qui a un RCP rattaché, puis on
 * redirige vers sa section RCP. Introuvable : la recherche « doliprane 1000 ».
 * ?lang=ar : la fiche en arabe.
 */
export async function GET(request: NextRequest) {
  const lang = request.nextUrl.searchParams.get('lang') === 'ar' ? 'ar' : 'fr'
  const filtre = `UPPER(btrim(e.nom_marque)) = 'DOLIPRANE' AND e.dosage ILIKE '1000%'
    AND e.forme ILIKE 'COM%' AND e.forme NOT ILIKE '%EFFERV%'`
  let fiche: Fiche | undefined
  try {
    fiche = (await query<Fiche>(
      `SELECT e.id, e.nom_marque, e.dosage, e.forme FROM enregistrements e
       WHERE ${filtre}
       ORDER BY EXISTS (
         SELECT 1 FROM rcp_fiches f
         WHERE f.n_enreg = e.n_enreg AND f.code = COALESCE(btrim(e.code), '') AND f.statut IN ('auto', 'confirme')
       ) DESC, e.id
       LIMIT 1`
    ))[0]
  } catch {
    // tables RCP absentes : la fiche seule
    fiche = (await query<Fiche>(`SELECT e.id, e.nom_marque, e.dosage, e.forme FROM enregistrements e WHERE ${filtre} ORDER BY e.id LIMIT 1`).catch(() => []))[0]
  }
  const cible = fiche
    ? `${medicamentPath('enregistrement', fiche.id, fiche, lang)}#rcp`
    : '/recherche?q=doliprane%201000'
  const res = NextResponse.redirect(new URL(cible, request.url), 307)
  res.headers.set('Cache-Control', 'public, s-maxage=3600, stale-while-revalidate=86400')
  return res
}
