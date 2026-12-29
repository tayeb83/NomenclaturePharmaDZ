/** DwaDZ — vérification rapide : paramètres d'URL. À part de verifier-core.ts, qui charge les données d'allergies : ce fichier part au navigateur. */
export const MAX_MEDICAMENTS = 6

/** Substances reçues dans l'URL (?m=…&m=…) : majuscules, sans doublon, 6 au plus. Une valeur illisible est ignorée. */
export function lireMedicaments(bruts: string[]): string[] {
  const noms = bruts
    .map(b => b.replace(/\s+/g, ' ').trim().toUpperCase())
    .filter(b => b.length >= 2 && b.length <= 300 && !/[\u0000-\u001f\u007f<>]/.test(b))
  return [...new Set(noms)].slice(0, MAX_MEDICAMENTS)
}
