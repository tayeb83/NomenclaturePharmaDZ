/** Lecture d'un tableau CSV ou Excel, y compris un CSV ré-enregistré par Excel en français (« ; », Windows-1252). */
import { readFileSync } from 'node:fs'
import * as XLSXNs from 'xlsx'

const XLSX = ((XLSXNs as unknown as { default?: typeof XLSXNs }).default ?? XLSXNs) as typeof XLSXNs

/** Première feuille, une ligne par objet : noms de colonnes en minuscules, valeurs en texte (« 0,05 », « 5/160 » intacts). */
export function lireTableur(fichier: string): Record<string, string>[] {
  const octets = readFileSync(fichier)
  let classeur
  if (/\.xlsx?$/i.test(fichier)) classeur = XLSX.read(octets, { type: 'buffer' })
  else {
    let texte: string
    try { texte = new TextDecoder('utf-8', { fatal: true }).decode(octets) } catch { texte = new TextDecoder('windows-1252').decode(octets) }
    texte = texte.replace(/^\uFEFF/, '')
    const entete = texte.split(/\r?\n/, 1)[0]
    const FS = [';', '\t', ','].map(s => [s, entete.split(s).length] as const).sort((a, b) => b[1] - a[1])[0][0]
    classeur = XLSX.read(texte, { type: 'string', raw: true, FS })
  }
  return XLSX.utils.sheet_to_json<Record<string, unknown>>(classeur.Sheets[classeur.SheetNames[0]], { defval: '', raw: false })
    .map(l => Object.fromEntries(Object.entries(l).map(([k, v]) => [k.trim().toLowerCase(), String(v ?? '').trim()])))
}
