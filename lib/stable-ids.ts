/**
 * DwaDZ — Identifiants stables d'une nomenclature à l'autre.
 *
 * L'identifiant d'une fiche fait partie de son URL
 * (/medicament/enregistrement/3557/dapaflux-…). Tant que l'import vidait les
 * tables avec RESTART IDENTITY, la moindre ligne ajoutée ou retirée décalait
 * tous les identifiants suivants : les URLs indexées par Google affichaient
 * alors un autre médicament (Dapaflux → Biomyxe 30 après l'import d'octobre
 * 2026), et la fiche redirigeait définitivement vers ce mauvais produit.
 *
 * `assignStableIds` rattache chaque ligne du nouveau fichier à l'identifiant
 * qu'elle avait dans la version précédente. Les lignes sans correspondance
 * reçoivent `null` : la base leur attribue un identifiant neuf via la
 * séquence, qui n'est plus remise à zéro et ne réutilise donc jamais
 * l'identifiant d'une fiche disparue.
 */

import { identityKey } from './excel-parser.ts'

export type StableIdRow = {
  n_enreg: string | null
  code: string | null
  dci: string | null
  nom_marque: string | null
  dosage: string | null
  forme?: string | null
  conditionnement?: string | null
  labo?: string | null
}

const norm = (v: string | null | undefined) => (v ?? '').trim().toUpperCase().replace(/\s+/g, ' ')

/**
 * Clés du plus précis au plus lâche. Chaque passe ne voit que les lignes
 * encore sans correspondance :
 *   1. n° d'enregistrement + conditionnement + forme (plusieurs
 *      présentations partagent parfois un même n°) ;
 *   2. n° d'enregistrement seul (clé d'identité de l'import) ;
 *   3. produit décrit (marque, dosage, forme, conditionnement, labo), pour
 *      un renouvellement qui change le n° d'enregistrement.
 */
const PASSES: ((r: StableIdRow) => string | null)[] = [
  r => `${identityKey(r)}|${norm(r.conditionnement)}|${norm(r.forme)}`,
  r => identityKey(r),
  r => (r.nom_marque ? [r.nom_marque, r.dosage, r.forme, r.conditionnement, r.labo].map(norm).join('|') : null),
]

export function assignStableIds(
  previous: (StableIdRow & { id: number })[],
  next: StableIdRow[]
): (number | null)[] {
  const result: (number | null)[] = next.map(() => null)
  const used = new Set<number>()
  const sortedPrev = [...previous].sort((a, b) => a.id - b.id)

  for (const key of PASSES) {
    // File d'identifiants par clé, dans l'ordre croissant : à clé égale
    // (doublons du fichier), la n-ième ligne reprend le n-ième identifiant.
    const queues = new Map<string, number[]>()
    for (const p of sortedPrev) {
      if (used.has(p.id)) continue
      const k = key(p)
      if (k === null) continue
      const q = queues.get(k)
      if (q) q.push(p.id)
      else queues.set(k, [p.id])
    }
    next.forEach((r, i) => {
      if (result[i] !== null) return
      const k = key(r)
      if (k === null) return
      const id = queues.get(k)?.shift()
      if (id !== undefined) {
        result[i] = id
        used.add(id)
      }
    })
  }
  return result
}
