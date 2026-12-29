/** DwaDZ — vérification rapide : accès aux données (règles dans lib/verifier-core.ts). */
import { allergieParCode, getDcisAllergie, nomAgent } from './allergies'
import { query } from './db'
import type { Lang } from './i18n'
import { getComposants, getInteractionsEntre, hasTables, substancesDeDci, type Composant } from './interactions'
import { searchMedicamentsTolerant } from './recherche-index'
import { evaluerPaire, nonRepertoriees, trierPaires, verdictAllergie, type AtcMedicament, type Paire, type VerdictAllergie } from './verifier-core'

const DCI = `UPPER(REGEXP_REPLACE(TRIM(dci), '\\s+', ' ', 'g'))`

export type SuggestionMedicament = { /** marque, ou substance quand `marque` est faux */ nom: string; dci: string; marque: boolean }

const escapeLike = (s: string) => s.replace(/[\\%_]/g, m => `\\${m}`)

/**
 * Marques et substances de la nomenclature, dans une seule liste. Une marque est toujours donnée avec SA substance :
 * une même marque qui couvre deux DCI fait deux lignes, le visiteur choisit la bonne.
 */
export async function suggererMedicaments(saisie: string): Promise<SuggestionMedicament[]> {
  const q = saisie.replace(/\s+/g, ' ').trim().slice(0, 60)
  if (q.length < 2) return []
  const plie = escapeLike(q.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase())
  const [substances, marques] = await Promise.all([
    query<{ dci: string }>(
      `SELECT ${DCI} AS dci FROM enregistrements
        WHERE dci IS NOT NULL AND unaccent(lower(dci)) LIKE '%' || $1 || '%'
        GROUP BY 1 ORDER BY (unaccent(lower(MIN(dci))) LIKE $1 || '%') DESC, COUNT(*) DESC, 1 LIMIT 5`, [plie]),
    query<{ nom: string; dci: string }>(
      `SELECT UPPER(TRIM(nom_marque)) AS nom, ${DCI} AS dci FROM enregistrements
        WHERE dci IS NOT NULL AND nom_marque IS NOT NULL AND unaccent(lower(nom_marque)) LIKE '%' || $1 || '%'
        GROUP BY 1, 2 ORDER BY (unaccent(lower(MIN(nom_marque))) LIKE $1 || '%') DESC, COUNT(*) DESC, 1, 2 LIMIT 6`, [plie]),
  ])
  const out: SuggestionMedicament[] = [
    ...substances.map(s => ({ nom: s.dci, dci: s.dci, marque: false })),
    ...marques.filter(m => m.nom !== m.dci).map(m => ({ ...m, marque: true })),
  ]
  if (out.length > 0 || q.length < 3) return out
  // faute de frappe, arabe, arabizi : la recherche tolérante du site
  const { results } = await searchMedicamentsTolerant(q, 'enregistrement')
  const vus = new Set<string>()
  for (const r of results) {
    const dci = r.dci?.replace(/\s+/g, ' ').trim().toUpperCase()
    const nom = r.nom_marque?.trim().toUpperCase()
    if (!dci) continue
    if (!vus.has(dci)) { vus.add(dci); out.push({ nom: dci, dci, marque: false }) }
    if (nom && nom !== dci && !vus.has(`${nom}|${dci}`)) { vus.add(`${nom}|${dci}`); out.push({ nom, dci, marque: true }) }
    if (out.length >= 8) break
  }
  return out.slice(0, 8)
}

async function dansNomenclature(dcis: string[]): Promise<Set<string>> {
  return new Set((await query<{ dci: string }>(`SELECT DISTINCT ${DCI} AS dci FROM enregistrements WHERE ${DCI} = ANY($1::text[])`, [dcis])).map(r => r.dci))
}

export type VerificationInteractions = {
  medicaments: { dci: string; /** ni dans la nomenclature ni dans le thésaurus */ inconnu: boolean; absentes: string[] }[]
  paires: Paire[]
}

/** null : le thésaurus n'est pas disponible. Une erreur de lecture remonte : elle ne doit jamais s'afficher « rien de signalé ». */
export async function verifierInteractions(dcis: string[], lang: Lang): Promise<VerificationInteractions | null> {
  if (!(await hasTables())) return null
  const [connus, composants] = await Promise.all([dansNomenclature(dcis), Promise.all(dcis.map(d => getComposants(d)))])
  const inconnu = dcis.map((d, i) => !connus.has(d) && nonRepertoriees(composants[i]).length === composants[i].length)
  const couples: [number, number][] = []
  for (let i = 0; i < dcis.length; i++) for (let j = i + 1; j < dcis.length; j++) if (!inconnu[i] && !inconnu[j]) couples.push([i, j])
  const paires = await Promise.all(couples.map(async ([i, j]) => {
    const f = await getInteractionsEntre(dcis[i], dcis[j], lang)
    return evaluerPaire(i, j, composants[i], composants[j] as Composant[], f?.items ?? [])
  }))
  return {
    medicaments: dcis.map((dci, i) => ({ dci, inconnu: inconnu[i], absentes: inconnu[i] ? [] : nonRepertoriees(composants[i]) })),
    paires: trierPaires(paires),
  }
}

export type VerificationAllergie = {
  code: string
  agent: string
  /** substances de la nomenclature visées par l'allergie */
  visees: { dci: string; n: number }[]
  medicaments: { dci: string; inconnu: boolean; verdict: VerdictAllergie; classes: string[] }[]
}

async function atcDe(dcis: string[]): Promise<Map<string, AtcMedicament>> {
  const parties = new Map(dcis.map(d => [d, substancesDeDci(d).map(s => s.toUpperCase())]))
  const noms = [...new Set([...dcis, ...[...parties.values()].flat()])]
  const table = (await query<{ ok: boolean }>(`SELECT to_regclass('public.dci_atc_mapping') IS NOT NULL AS ok`))[0]?.ok
  const rows = table
    ? await query<{ dci: string; code_atc: string }>(
      `SELECT ${DCI} AS dci, code_atc FROM dci_atc_mapping WHERE ${DCI} = ANY($1::text[])`, [noms])
    : []
  const code = new Map(rows.map(r => [r.dci, r.code_atc]))
  return new Map(dcis.map(d => {
    const p = parties.get(d)!
    const codes = [...new Set([d, ...p].map(x => code.get(x)).filter((x): x is string => !!x))]
    // « R03AK06 » ne dit pas qu'il contient un corticoïde : une association n'est jugée que si chaque substance a son code
    return [d, { codes, complet: p.length > 1 ? p.every(x => code.has(x)) : codes.length > 0 }]
  }))
}

/** null : allergie inconnue, ou qui ne vise pas une substance (excipient, latex). */
export async function verifierAllergie(code: string, dcis: string[]): Promise<VerificationAllergie | null> {
  const a = allergieParCode(code)
  if (!a || a.perimetre !== 'fiche') return null
  const [visees, connus, atc] = await Promise.all([
    getDcisAllergie(a), dcis.length ? dansNomenclature(dcis) : new Set<string>(), dcis.length ? atcDe(dcis) : new Map<string, AtcMedicament>(),
  ])
  return {
    code: a.code,
    agent: nomAgent(a),
    visees: visees.map(v => ({ dci: v.dci, n: v.n })),
    medicaments: dcis.map(dci => {
      const verdict = verdictAllergie(a.code, dci, atc.get(dci)!)!
      return { dci, inconnu: !connus.has(dci), verdict, classes: verdict.classes.map(c => nomAgent(allergieParCode(c)!)) }
    }),
  }
}
