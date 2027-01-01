/**
 * DwaDZ — Requête complète (« TAHOR 20 mg, comprimé pelliculé ») : nom, dosage et forme séparés.
 *
 * La nomenclature range ces éléments dans des colonnes distinctes, dans un autre ordre et avec d'autres graphies
 * (« TAHOR », « COMP. PELL. », « 20MG ») : la phrase entière n'y figure jamais. Le nom sert à chercher ; le dosage et
 * la forme, normalisés comme les facettes, ne font que préciser la liste. Sans dépendance serveur : testable seul.
 */

import { axesDeLigne, type LigneRecherche } from './facettes.ts'
import { normaliserDosage, normaliserForme } from './guide-core.ts'

const plier = (s: string) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()

const UNITE = '(?:mg|mcg|µg|μg|ug|g|kg|ml|cl|l|ui|iu|u|mui|meq|mmol|%|microgrammes?|milligrammes?|grammes?)'
const NOMBRE = '\\d+(?:[.,]\\d+)?'
/** « 20 mg », « 1 g/125 mg », « 250mg/5 ml », « 100 UI/ml », « 5/10 mg » ; un nombre seul en fin de requête (« doliprane 1000 »). */
const DOSE = new RegExp(`(?<![\\p{L}\\d])${NOMBRE}(?:\\s*[/+]\\s*${NOMBRE})*\\s*${UNITE}(?![\\p{L}\\d])(?:\\s*[/+]\\s*(?:${NOMBRE}\\s*)?${UNITE}(?![\\p{L}\\d]))*`, 'giu')
const NOMBRE_FINAL = new RegExp(`\\s(${NOMBRE}(?:\\s*/\\s*${NOMBRE})*)$`)

/** Mots qui décrivent une forme, jamais un nom de médicament. */
const MOTS_FORME = new RegExp(`^(?:${[
  'comprimes?', 'comp', 'cp', 'cpr', 'cprs?', 'pell?i?c?u?l?e?s?', 'enrobes?', 'secables?', 'quadrisecables?', 'effervescente?s?', 'dispersibles?',
  'orodispersibles?', 'sublingua(?:l|ux)', 'gelules?', 'capsules?', 'molles?', 'sirops?', 'solutions?', 'sol', 'suspensions?', 'susp', 'poudres?', 'pdre',
  'injectables?', 'inj', 'buvables?', 'buv', 'perfusions?', 'perf', 'cremes?', 'pommades?', 'gels?', 'collyres?', 'suppositoires?', 'ovules?', 'sachets?',
  'gouttes?', 'granules?', 'lyophilisats?', 'emulsions?', 'lotions?', 'patchs?', 'dispositifs?', 'transdermiques?', 'inhalations?', 'nasale?s?',
  'ophtalmiques?', 'ampoules?', 'flacons?', 'seringues?', 'preremplie?s?', 'liberation', 'prolongee', 'modifiee', 'gastro', 'resistante?s?',
  'gastroresist(?:ante?s?)?', 'croquer', 'sucer', 'efferv', 'orodisp', 'inhal', 'grle?s?', 'suppos?', 'oral',
].join('|')})$`)
const LIAISON = new Set(['a', 'au', 'de', 'd', 'du', 'des', 'en', 'et', 'pour', 'la', 'le', 'les', 'l', 'ou'])

export type RequeteDecoupee = { mots: string[]; dosage: string | null; forme: string | null }

/**
 * Sépare nom, dosage et forme ; null si la requête n'a qu'un mot (rien à séparer) ou aucun nom exploitable.
 * `sansNom` accepte aussi « sirop 250 mg », où la forme et le dosage sont toute la demande.
 */
export function decouperRequete(q: string, sansNom = false): RequeteDecoupee | null {
  let reste = q.replace(/[®™]/g, ' ').replace(/\s+/g, ' ').trim()
  const doses = reste.match(DOSE)
  reste = reste.replace(DOSE, ' , ')
  let dosage = doses?.[0].trim() ?? null
  if (!dosage) {
    const fin = reste.match(NOMBRE_FINAL)
    if (fin) { dosage = fin[1]; reste = reste.slice(0, fin.index) }
  }
  const mots: string[] = []
  const forme: string[] = []
  for (const mot of reste.split(/[\s,;:/+()."«»-]+/).filter(Boolean)) {
    const m = plier(mot)
    if (MOTS_FORME.test(m)) forme.push(mot)
    else if (LIAISON.has(m)) { if (forme.length) forme.push(mot) } else mots.push(mot)
  }
  if (sansNom && !mots.length && (forme.length || (dosage && /\p{L}|%/u.test(dosage)))) return { mots, dosage, forme: forme.join(' ') || null }
  if (!mots.some(m => (m.match(/\p{L}/gu) ?? []).length >= 3)) return null
  if (mots.length === 1 && !dosage && !forme.length) return null
  return { mots, dosage, forme: forme.length ? forme.join(' ') : null }
}

const nombres = (s: string) => (s.match(/\d+(?:[.,]\d+)?/g) ?? []).map(n => String(parseFloat(n.replace(',', '.'))))

function memeDosage(l: LigneRecherche, demande: string): boolean {
  const cherche = normaliserDosage(demande)
  // nombre sans unité : comparé tel quel aux nombres du dosage
  if (!/\p{L}|%/u.test(demande) || !cherche.reconnu) {
    // « clovirax 5 » : la crème à 5 % est écrite « 0,05 » (pourcentage changé en fraction par l'export Excel)
    if (/^[\d.,]+$/.test(demande) && /^0?[.,]\d+$/.test((l.dosage ?? '').trim()) && memeDosage(l, `${demande} %`)) return true
    const n = nombres(l.dosage ?? '')
    // … ou lu en mg : « doliprane 1000 » pour « 1G »
    return nombres(demande).every(x => n.includes(x)) || (/^[\d.,]+$/.test(demande) && memeDosage(l, `${demande} mg`))
  }
  const id = axesDeLigne(l).dosage.id
  if (axesDeLigne({ ...l, dosage: demande }).dosage.id === id) return true
  // « AUGMENTIN 1 g » pour « 1G/125MG » : une des teneurs de l'association
  return (l.dosage ?? '').split(/[/+]/).some(t => { const x = normaliserDosage(t); return x.reconnu && x.id === cherche.id })
}

// Une même forme revient sur des milliers de lignes : le découpage est gardé.
const FORMES = new Map<string, string[]>()
function motsForme(raw: string | null | undefined): string[] {
  const cle = raw ?? ''
  let mots = FORMES.get(cle)
  if (!mots) {
    mots = plier(normaliserForme(raw).fr).split(/[^a-z0-9]+/).filter(m => m && !LIAISON.has(m))
    if (FORMES.size >= 10000) FORMES.clear()
    FORMES.set(cle, mots)
  }
  return mots
}

/** Abréviations d'une saisie que normaliserForme ne lit pas quand elles sont seules (« metronidazole inj »). */
const ABREGES: Record<string, string> = { inj: 'injectable', perf: 'perfusion', efferv: 'effervescent', orodisp: 'orodispersible' }

/** « comprimé » accepte « comprimé pelliculé » ; « comprimé pelliculé » n'accepte pas « comprimé ». */
function memeForme(l: LigneRecherche, demande: string): boolean {
  const ligne = motsForme(l.forme)
  return motsForme(demande.split(' ').map(m => ABREGES[plier(m)] ?? m).join(' ')).every(m => ligne.includes(m))
}

/** Précise la liste par le dosage puis par la forme ; un critère que rien ne respecte est ignoré, et `exact` est faux. */
export function preciser<T extends LigneRecherche>(lignes: T[], r: RequeteDecoupee): { lignes: T[]; exact: boolean } {
  let exact = true
  for (const garde of [
    r.dosage ? (l: T) => memeDosage(l, r.dosage!) : null,
    r.forme ? (l: T) => memeForme(l, r.forme!) : null,
  ]) {
    if (!garde) continue
    const ok = lignes.filter(garde)
    if (ok.length) lignes = ok
    else exact = false
  }
  return { lignes, exact }
}
