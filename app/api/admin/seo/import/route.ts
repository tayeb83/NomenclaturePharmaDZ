import { NextRequest, NextResponse } from 'next/server'
import * as XLSX from 'xlsx'
import { checkAdminAuth } from '@/lib/admin-auth'
import { query } from '@/lib/db'
import { URL_SITE, analyser, enregistrerReleve } from '@/lib/seo-agent'
import { lireFeuillePages } from '@/lib/seo-core'
import { erreurSeo } from '@/lib/seo-erreur'

export const dynamic = 'force-dynamic'
export const maxDuration = 300

const JOUR = /^\d{4}-\d{2}-\d{2}$/
const refus = (error: string, status = 400) => NextResponse.json({ error }, { status })

/** Export « Performances » de la Search Console : classeur Excel, ou Pages.csv tiré de l'archive CSV. */
export async function POST(req: NextRequest) {
  if (!checkAdminAuth(req)) return refus('Non autorisé', 401)
  const form = await req.formData().catch(() => null)
  const fichier = form?.get('fichier')
  const [debut, fin] = [String(form?.get('debut') ?? ''), String(form?.get('fin') ?? '')]
  if (!(fichier instanceof File) || !fichier.size) return refus('Choisissez un fichier.')
  if (fichier.size > 4_000_000) return refus('Fichier trop lourd (4 Mo au maximum).')
  if (![debut, fin].every(j => JOUR.test(j) && !Number.isNaN(Date.parse(j))) || fin < debut) return refus('Indiquez la période de l’export.')

  let lu: ReturnType<typeof lireFeuillePages> = null
  try {
    const octets = Buffer.from(await fichier.arrayBuffer())
    // CSV décodé ici (UTF-8) et cellules laissées en texte : « 1.2 » n'est pas une date.
    const classeur = /\.csv$/i.test(fichier.name)
      ? XLSX.read(octets.toString('utf8').replace(/^\ufeff/, ''), { type: 'string', raw: true })
      : XLSX.read(octets, { type: 'buffer' })
    for (const nom of classeur.SheetNames) {
      lu = lireFeuillePages(XLSX.utils.sheet_to_json<unknown[]>(classeur.Sheets[nom], { header: 1, raw: true }), URL_SITE)
      if (lu) break
    }
  } catch { return refus('Fichier illisible : déposez le classeur Excel (.xlsx) ou Pages.csv.') }
  if (!lu) return refus('Aucune liste de pages dans ce fichier. Dans l’archive CSV, prenez Pages.csv.')
  if (!lu.pages.length) return refus(`Aucune page de ${new URL(URL_SITE).hostname} dans ce fichier.`)
  try {
    await enregistrerReleve(query, 'fichier', { debut, fin }, lu.pages)
    return NextResponse.json({ ...(await analyser(query, { debut, fin }, lu.pages)), ignorees: lu.ignorees })
  } catch (err) { return erreurSeo(err) }
}
