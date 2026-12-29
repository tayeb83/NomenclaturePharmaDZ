/**
 * DwaDZ — vérification rapide, sans compte : interactions entre plusieurs médicaments (/verifier-ordonnance) et
 * allergie connue (/verifier-allergie). Sans dépendance serveur : testable seul (tests/verifier).
 *
 * Règle commune : ne jamais laisser croire qu'une absence de donnée est une absence de risque. « Rien de signalé »,
 * « non évalué » et « même classe » sont donc trois réponses différentes.
 */
import { ALLERGIES_HDO } from './allergies-data.ts'
import { allergieParCode, filtreAllergie, type AllergieHdo } from './allergies-core.ts'
import { NIVEAU_RANG, type Composant, type InteractionItem, type Niveau } from './interactions-core.ts'
import { compact } from './rcp-match.ts'

// ── Interactions ─────────────────────────────────────────────────────────────

/** Substances du médicament que le thésaurus ne cite pas, ni par leur nom ni par une classe. */
export const nonRepertoriees = (composants: Composant[]): string[] =>
  composants.filter(c => !c.titre && c.classes.length === 0).map(c => c.nom)

/** Substances présentes dans les deux médicaments (paracétamol dans deux marques, par exemple). */
export function substancesCommunes(a: Composant[], b: Composant[]): string[] {
  const cles = (c: Composant) => [compact(c.nom), ...(c.titre ? [compact(c.titre)] : [])]
  const chezB = new Set(b.flatMap(cles))
  return a.filter(c => cles(c).some(k => chezB.has(k))).map(c => c.nom)
}

export type EtatPaire = 'interaction' | 'doublon' | 'non_evalue' | 'rien'
export type Paire = {
  /** positions des deux médicaments dans la liste */
  a: number
  b: number
  etat: EtatPaire
  niveau: Niveau | null
  communes: string[]
  /** substances absentes du thésaurus : la paire n'est pas entièrement évaluée */
  absentes: string[]
  items: InteractionItem[]
}

export function evaluerPaire(a: number, b: number, ca: Composant[], cb: Composant[], items: InteractionItem[]): Paire {
  const communes = substancesCommunes(ca, cb)
  const absentes = [...new Set([...nonRepertoriees(ca), ...nonRepertoriees(cb)])]
  const etat: EtatPaire = items.length > 0 ? 'interaction' : communes.length > 0 ? 'doublon' : absentes.length > 0 ? 'non_evalue' : 'rien'
  const niveau = items.reduce<Niveau | null>((n, i) => (!n || NIVEAU_RANG[i.niveau] < NIVEAU_RANG[n] ? i.niveau : n), null)
  return { a, b, etat, niveau, communes, absentes, items }
}

const RANG_ETAT: Record<EtatPaire, number> = { interaction: 0, doublon: 4, non_evalue: 5, rien: 6 }
const rang = (p: Paire) => (p.niveau ? NIVEAU_RANG[p.niveau] : RANG_ETAT[p.etat])

/** La paire la plus grave d'abord. */
export const trierPaires = (paires: Paire[]): Paire[] => [...paires].sort((x, y) => rang(x) - rang(y) || x.a - y.a || x.b - y.b)

// ── Allergie ─────────────────────────────────────────────────────────────────

/** Codes ATC d'un médicament : celui de sa DCI, et ceux de chacune de ses substances quand il en associe plusieurs. */
export type AtcMedicament = { codes: string[]; /** faux si le code d'au moins une substance manque */ complet: boolean }

export type EtatAllergie = 'concerne' | 'meme_classe' | 'non_evalue' | 'rien'
export type VerdictAllergie = {
  etat: EtatAllergie
  /** concerne : la substance même, une substance proche, ou la classe visée par l'allergie */
  relation: 'exact' | 'proche' | 'classe' | null
  /** meme_classe : codes des allergies de classe qui réunissent l'allergie choisie et le médicament */
  classes: string[]
}

const CLASSES = ALLERGIES_HDO.filter(a => a.perimetre === 'fiche' && a.relation === 'classe')
const sous = (code: string, c: AllergieHdo) => c.atc.some(p => code.toUpperCase().startsWith(p))

/** Classes documentées dont relève l'allergie choisie (amoxicilline → pénicillines, bêta-lactamines), elle-même exclue. */
const classesDe = (a: AllergieHdo) => CLASSES.filter(c => c !== a && a.atc.some(x => sous(x, c)))

/**
 * Ce médicament est-il visé par cette allergie ? null si l'allergie n'existe pas ou ne vise pas une substance.
 * « meme_classe » constate une appartenance commune, sans conclure à une allergie croisée : la source n'en décrit pas,
 * mais répondre « rien » à « allergie à l'amoxicilline » pour l'ampicilline serait trompeur.
 */
export function verdictAllergie(code: string, dci: string, atc: AtcMedicament): VerdictAllergie | null {
  const a = allergieParCode(code)
  const vise = filtreAllergie(code)
  if (!a || !vise) return null
  for (const c of [null, ...atc.codes]) {
    const m = vise(dci, c)
    if (m) return { etat: 'concerne', relation: m.relation, classes: [] }
  }
  const parentes = classesDe(a)
  const partagees = parentes.filter(c => atc.codes.some(x => sous(x, c)))
    .sort((x, y) => x.atc.length - y.atc.length || y.code.localeCompare(x.code))
  if (partagees.length > 0) return { etat: 'meme_classe', relation: null, classes: partagees.map(c => c.code) }
  // sans code ATC, l'appartenance à une classe ne peut pas être jugée
  const etat = (a.relation === 'classe' || parentes.length > 0) && !atc.complet ? 'non_evalue' : 'rien'
  return { etat, relation: null, classes: [] }
}
