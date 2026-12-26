import { NextRequest, NextResponse } from 'next/server'
import { checkAdminAuth } from '@/lib/admin-auth'
import { query } from '@/lib/db'
import { medicamentPath } from '@/lib/medicament-url'

export type ResultatRapide = {
  dci: { dci: string; n: number }[]
  marques: { href: string; nom: string; detail: string }[]
  pharmacies: { nom: string; lieu: string }[]
}

/** Recherche rapide de l'admin (Ctrl K) : DCI, noms de marque et pharmacies de garde. */
export async function GET(request: NextRequest) {
  if (!checkAdminAuth(request)) return NextResponse.json({ error: 'Non autorisé' }, { status: 401 })
  const q = (new URL(request.url).searchParams.get('q') ?? '').trim().slice(0, 80)
  if (q.length < 2) return NextResponse.json({ dci: [], marques: [], pharmacies: [] } satisfies ResultatRapide)

  const like = (s: string) => s.replace(/[\\%_]/g, '\\$&')
  // La nomenclature est en majuscules sans accents ; les noms de pharmacies gardent les leurs.
  const med = like(q.normalize('NFD').replace(/\p{Diacritic}/gu, ''))
  try {
    const [dci, marques, pharmacies] = await Promise.all([
      query<{ dci: string; n: number }>(
        `SELECT UPPER(btrim(dci)) AS dci, COUNT(*)::int AS n FROM enregistrements WHERE dci ILIKE $1
          GROUP BY 1 ORDER BY (UPPER(btrim(dci)) LIKE UPPER($2)) DESC, n DESC, 1 LIMIT 4`, [`%${med}%`, `${med}%`]),
      query<{ id: number; nom_marque: string; dci: string; forme: string | null; dosage: string | null }>(
        `SELECT id, nom_marque, dci, forme, dosage FROM enregistrements WHERE nom_marque ILIKE $1
          ORDER BY (nom_marque ILIKE $2) DESC, nom_marque, dosage LIMIT 5`, [`%${med}%`, `${med}%`]),
      query<{ nom: string; lieu: string }>(
        `SELECT COALESCE(name_fr, name_ar) AS nom, COALESCE(commune_name_fr, commune_name_ar, '') AS lieu FROM garde_pharmacies
          WHERE name_fr ILIKE $1 OR name_ar ILIKE $1 ORDER BY 1 LIMIT 4`, [`%${like(q)}%`]).catch(() => []),
    ])
    return NextResponse.json({
      dci,
      marques: marques.map(m => ({
        href: medicamentPath('enregistrement', m.id, m),
        nom: m.nom_marque,
        detail: [m.dosage, m.forme].filter(Boolean).join(', '),
      })),
      pharmacies,
    } satisfies ResultatRapide)
  } catch (err) {
    console.error('Admin recherche rapide:', err)
    return NextResponse.json({ error: 'Erreur serveur' }, { status: 500 })
  }
}
