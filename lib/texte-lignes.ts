/** DwaDZ — découpe de texte en lignes (visuels de partage). Aucune dépendance : testable seul. */

/**
 * Découpe un texte en lignes d'au plus `max` caractères, coupées entre deux mots. Sert à l'arabe : satori écarte
 * trop les mots d'un texte qui passe à la ligne tout seul, alors qu'une ligne en un seul segment (espaces
 * insécables) reste bien serrée.
 */
export function lignes(texte: string, max: number, maxLignes = 4): string[] {
  const out: string[] = []
  let cur = ''
  for (const mot of texte.split(/\s+/).filter(Boolean)) {
    if (cur && (cur + ' ' + mot).length > max) { out.push(cur); cur = mot } else cur = cur ? `${cur} ${mot}` : mot
  }
  if (cur) out.push(cur)
  if (out.length > maxLignes) { const r = out.slice(0, maxLignes); r[maxLignes - 1] = `${r[maxLignes - 1]}…`; return r }
  return out
}

/**
 * Découpe une ligne arabe en morceaux d'une seule écriture (« ورموز », « ICD-11 », « على »). satori n'applique pas
 * l'algorithme bidirectionnel : un mot latin ou un nombre au milieu de l'arabe chevauche ses voisins. Chaque morceau
 * se pose donc à part, de droite à gauche, avec des espaces insécables à l'intérieur.
 */
export function morceaux(ligne: string): string[] {
  const out: { latin: boolean; mots: string[] }[] = []
  for (const mot of ligne.split(/\s+/).filter(Boolean)) {
    const latin = !/\p{Script=Arabic}/u.test(mot) && /[\p{L}\p{N}]/u.test(mot)
    const dernier = out[out.length - 1]
    if (dernier && dernier.latin === latin) dernier.mots.push(mot)
    else out.push({ latin, mots: [mot] })
  }
  return out.map(m => m.mots.join('\u00a0'))
}
