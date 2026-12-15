/**
 * DwaDZ — Substances EMA (SMS) d'une fiche : types et mise en forme. Sans dépendance serveur : testable seul.
 * Les données viennent de sql/47_sms_substances.sql, alimenté par scripts/import_sms_substances.py.
 */

import { normaliserDci } from './guide-core.ts'

export type SubstanceSms = {
  sms_id: string
  nom: string
  nom_fr: string | null
  formule: string | null
  masse_molaire: number | null
  inchikey: string | null
  ev_code: string | null
  unii: string | null
}

export type RelationSms = 'exact' | 'approche' | 'fraction-active'

export type LienSms = {
  /** substance telle que la nomenclature l'écrit (clé de dci_sms) */
  substance: string
  relation: RelationSms
  sms: SubstanceSms
  /** fraction active (substance parente SMS) quand la substance est un sel ou un hydrate */
  fraction: SubstanceSms | null
}

/**
 * Substances d'une DCI, écrites comme les clés de dci_sms. Même découpage que la recherche guidée ;
 * scripts/import_sms_substances.py en porte une copie, vérifiée contre tests/sms/decoupage.json.
 */
export function substancesDeDci(dci: string | null | undefined): string[] {
  return normaliserDci(dci).substances
}

export type MorceauFormule = { texte: string; indice?: true }

/**
 * Formule brute SMS → morceaux à afficher, chiffres en indice : « C14H10Cl2NO2.K » → C₁₄H₁₀Cl₂NO₂·K.
 * Un nombre est un indice quand il suit un élément ou une parenthèse fermante ; en tête de formule ou
 * après le point d'un sel ou d'un hydrate, c'est un coefficient (« .3H2O », « 2C14… ») et il reste en ligne.
 * Les indices de polymère (n, m) suivent la même règle.
 */
export function morceauxFormule(formule: string | null | undefined): MorceauFormule[] {
  const f = (formule ?? '').trim()
  if (!f) return []
  const out: MorceauFormule[] = []
  const pousser = (texte: string, indice: boolean) => {
    const dernier = out[out.length - 1]
    if (dernier && !!dernier.indice === indice) dernier.texte += texte
    else out.push(indice ? { texte, indice: true } : { texte })
  }
  const re = /([A-Z][a-z]?)|(\d+(?:\/\d+)?|[nm](?![a-z]))|([.·])|(.)/g
  let precedent: 'element' | 'ferme' | 'autre' = 'autre'
  for (const m of f.matchAll(re)) {
    const [tout, element, nombre, point] = m
    if (element) {
      pousser(element, false)
      precedent = 'element'
    } else if (nombre) {
      const indice: boolean = precedent === 'element' || precedent === 'ferme'
      pousser(nombre, indice)
      precedent = indice ? precedent : 'autre'
    } else if (point) {
      pousser('·', false)
      precedent = 'autre'
    } else {
      pousser(tout, false)
      precedent = /[)\]]/.test(tout) ? 'ferme' : 'autre'
    }
  }
  return out
}

/** Masse molaire lisible : 334.24 → « 334,24 g/mol » (français) ou « 334.24 g/mol ». */
export function masseLisible(masse: number | null | undefined, lang: 'fr' | 'ar'): string | null {
  if (masse == null || !Number.isFinite(masse)) return null
  const n = masse.toLocaleString(lang === 'fr' ? 'fr-FR' : 'en-US', { maximumFractionDigits: 2 })
  return `${n} g/mol`
}

const INCHIKEY = /^[A-Z]{14}-[A-Z]{10}-[A-Z]$/

/** Structure 2D servie par PubChem à partir de l'InChIKey (image chargée par le navigateur, sans passer par le site). */
export function urlStructure(inchikey: string | null | undefined): string | null {
  return inchikey && INCHIKEY.test(inchikey)
    ? `https://pubchem.ncbi.nlm.nih.gov/rest/pug/compound/inchikey/${inchikey}/PNG?image_size=300x300`
    : null
}

/** Recherche PubChem de l'InChIKey. */
export function urlPubchem(inchikey: string): string {
  return `https://pubchem.ncbi.nlm.nih.gov/#query=${encodeURIComponent(inchikey)}`
}

/** Une même fraction active citée par plusieurs substances (association) n'est montrée qu'une fois. */
export function dedoublonner(liens: LienSms[]): LienSms[] {
  const vus = new Set<string>()
  return liens.filter(l => {
    if (vus.has(l.sms.sms_id)) return false
    vus.add(l.sms.sms_id)
    return true
  })
}
