import { NextRequest, NextResponse } from 'next/server'
import { put } from '@vercel/blob'
import { checkAdminAuth } from '@/lib/admin-auth'

export const maxDuration = 30
export const runtime = 'nodejs'

/** Les fonctions Vercel refusent les corps de plus de 4,5 Mo : au-delà, l'admin colle l'adresse officielle du PDF. */
const MAX_BYTES = 4 * 1024 * 1024

/**
 * PDF d'un RCP de référence : navigateur → ce site → Vercel Blob. Admin seulement ;
 * type, signature %PDF et taille contrôlés. Renvoie l'adresse publique du fichier.
 */
export async function POST(request: NextRequest) {
  if (!checkAdminAuth(request)) return NextResponse.json({ error: 'Non autorisé' }, { status: 401 })
  if (!process.env.BLOB_READ_WRITE_TOKEN) {
    return NextResponse.json({ error: 'Stockage non configuré (BLOB_READ_WRITE_TOKEN) : collez l’adresse https du PDF officiel.' }, { status: 503 })
  }
  let form: FormData
  try { form = await request.formData() } catch { return NextResponse.json({ error: 'Envoi illisible' }, { status: 400 }) }
  const file = form.get('file')
  if (!(file instanceof File) || file.size === 0) return NextResponse.json({ error: 'Fichier manquant' }, { status: 400 })
  if (file.size > MAX_BYTES) return NextResponse.json({ error: 'PDF trop lourd (4 Mo maximum) : collez plutôt son adresse officielle.' }, { status: 413 })
  const head = new Uint8Array(await file.slice(0, 5).arrayBuffer())
  if (String.fromCharCode(...head) !== '%PDF-') return NextResponse.json({ error: 'Ce fichier n’est pas un PDF.' }, { status: 400 })
  const base = String(form.get('name') ?? 'rcp').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'rcp'
  try {
    const blob = await put(`rcp/${base}.pdf`, file, { access: 'public', addRandomSuffix: true, contentType: 'application/pdf' })
    return NextResponse.json({ url: blob.url })
  } catch (err: any) {
    return NextResponse.json({ error: `Vercel Blob a refusé le fichier : ${err?.message || err}` }, { status: 502 })
  }
}
