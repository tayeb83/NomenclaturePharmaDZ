/** Conditions avancées de la recherche (champ, opérateur, valeur), évaluées sur les lignes en mémoire. */

export type AdvancedSearchCondition = { field: string; operator: string; value: string; bool?: 'AND' | 'OR' }
type Ligne = Record<string, unknown>

const TEXTE = new Set(['n_enreg', 'dci', 'nom_marque', 'forme', 'dosage', 'labo', 'pays', 'type_prod', 'statut'])
const plier = (v: unknown) => String(v ?? '').normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()
const nombre = (s: string) => Number(s.replace(',', '.'))

const NOMBRE: Record<string, (l: Ligne) => number | null> = {
  annee: l => (l.annee == null ? null : Number(l.annee)),
  dosage_num: l => { const m = /\d+(?:[.,]\d+)?/.exec(String(l.dosage ?? '')); return m ? nombre(m[0]) : null },
}
const COMPARER: Record<string, (a: number, b: number) => boolean> = {
  equals: (a, b) => a === b, gt: (a, b) => a > b, gte: (a, b) => a >= b, lt: (a, b) => a < b, lte: (a, b) => a <= b,
}

function test(c: AdvancedSearchCondition): ((l: Ligne) => boolean) | null {
  const valeur = String(c.value ?? '').trim()
  if (TEXTE.has(c.field)) {
    if (c.operator === 'is_empty') return l => !l[c.field]
    if (c.operator === 'is_not_empty') return l => Boolean(l[c.field])
    if (!valeur) return null
    const v = plier(valeur)
    const lire = (l: Ligne) => plier(l[c.field])
    if (c.operator === 'equals') return l => lire(l) === v
    if (c.operator === 'starts_with') return l => lire(l).startsWith(v)
    if (c.operator === 'ends_with') return l => lire(l).endsWith(v)
    if (c.operator === 'not_contains') return l => !lire(l).includes(v)
    return l => lire(l).includes(v)
  }
  const champ = NOMBRE[c.field]
  const op = COMPARER[c.operator]
  const n = nombre(valeur)
  if (!champ || !op || !valeur || !Number.isFinite(n)) return null
  return l => { const x = champ(l); return x !== null && op(x, n) }
}

/** null sans condition exploitable. ET passe avant OU : « a OU b ET c » se lit « a OU (b ET c) ». */
export function conditionsAvancees(conditions: AdvancedSearchCondition[] = []): ((l: object) => boolean) | null {
  const groupes: ((l: Ligne) => boolean)[][] = []
  for (const c of conditions) {
    const t = test(c)
    if (!t) continue
    if (!groupes.length || c.bool === 'OR') groupes.push([t])
    else groupes[groupes.length - 1].push(t)
  }
  return groupes.length ? l => groupes.some(g => g.every(t => t(l as Ligne))) : null
}
