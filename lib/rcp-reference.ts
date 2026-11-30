/**
 * DwaDZ — RCP de référence déposés dans l'admin (sql/43) : contrôle des saisies.
 * Sans dépendance serveur : testable seul.
 *
 * Un RCP de référence vient d'une autre source que le portail de l'ANPP (ANSM,
 * EMA, laboratoire…). Il est rattaché à une ou plusieurs substances, ou à des
 * fiches précises ; ses faits sont saisis (ou importés) en brouillon, puis relus
 * et publiés comme ceux de l'ANPP.
 */

import {
  FAIT_TYPES, FREQUENCES, SOURCE_TYPES, cleDci, isSafeHttpsUrl,
  type FaitType, type Feu, type Frequence, type Gravite, type Population, type Portee, type SourceType,
} from './rcp-core.ts'

export class RcpSaisieError extends Error {}

const GRAVITES: Gravite[] = ['contre_indiquee', 'deconseillee', 'precaution', 'a_prendre_en_compte', 'non_precisee']
const POPULATIONS: Population[] = ['adulte', 'enfant', 'personne_agee', 'non_precisee']
const FEUX: Feu[] = ['vert', 'orange', 'rouge']

/** Rubrique proposée par défaut pour chaque type de fait. */
export const SECTION_PAR_TYPE: Record<FaitType, string> = {
  dose: '4.2', rein: '4.2', contre_indication: '4.3', interaction: '4.5',
  grossesse: '4.6', conduite: '4.7', effet: '4.8', conseil: '4.2',
}

/** Champs propres à chaque type : les autres sont remis à vide. */
const AVEC_GRAVITE: FaitType[] = ['interaction', 'grossesse']
const AVEC_FEU: FaitType[] = ['grossesse', 'conduite', 'rein']

/** Texte d'une ligne : caractères de contrôle retirés, espaces réduits, longueur bornée. */
export function cleanText(v: unknown, max: number): string | null {
  if (typeof v !== 'string') return null
  const s = v.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim()
  return s.length >= 1 && s.length <= max ? s : null
}

const optText = (v: unknown, max: number, label: string): string | null => {
  if (v === undefined || v === null || (typeof v === 'string' && !v.trim())) return null
  const s = cleanText(v, max)
  if (!s) throw new RcpSaisieError(`${label} invalide (${max} caractères au plus).`)
  return s
}

const oneOf = <T extends string>(v: unknown, list: readonly T[], label: string, optional = true): T | null => {
  if ((v === undefined || v === null || v === '') && optional) return null
  if (typeof v === 'string' && (list as readonly string[]).includes(v)) return v as T
  throw new RcpSaisieError(`${label} invalide.`)
}

export type ReferenceSaisie = {
  nom_commercial: string
  laboratoire: string | null
  source_type: SourceType
  pdf_url: string
  source_url: string | null
  version_texte: string | null
  dcis: string[]
  fiches: { n_enreg: string; code: string }[]
  depose_par: string
}

/** Contrôle le formulaire « Ajouter un RCP de référence ». */
export function validerReference(input: Record<string, unknown>): ReferenceSaisie {
  const nom = cleanText(input.nom_commercial, 140)
  if (!nom || nom.length < 2) throw new RcpSaisieError('Produit de référence manquant (2 à 140 caractères).')
  const source_type = oneOf(input.source_type, SOURCE_TYPES, 'Source', false)!
  const pdf = typeof input.pdf_url === 'string' ? input.pdf_url.trim() : ''
  if (!isSafeHttpsUrl(pdf) || pdf.length > 1000) throw new RcpSaisieError('PDF manquant : déposez le fichier ou collez son adresse https.')
  const sourceUrl = typeof input.source_url === 'string' ? input.source_url.trim() : ''
  if (sourceUrl && (!isSafeHttpsUrl(sourceUrl) || sourceUrl.length > 1000)) throw new RcpSaisieError('Adresse de la source invalide (https attendu).')

  const rawDcis = Array.isArray(input.dcis) ? input.dcis : []
  const dcis = [...new Set(rawDcis.map(d => (typeof d === 'string' ? cleDci(d) : '')).filter(d => d && d.length <= 300))]
  if (!dcis.length || dcis.length > 6) throw new RcpSaisieError('Choisissez de 1 à 6 substances (DCI de la nomenclature).')

  const rawFiches = Array.isArray(input.fiches) ? input.fiches : []
  if (rawFiches.length > 300) throw new RcpSaisieError('Trop de fiches (300 au plus).')
  const fiches: { n_enreg: string; code: string }[] = []
  const vues = new Set<string>()
  for (const f of rawFiches) {
    const n = f && typeof f === 'object' ? cleanText((f as any).n_enreg, 60) : null
    const c = f && typeof f === 'object' && typeof (f as any).code === 'string' ? (f as any).code.trim().slice(0, 60) : ''
    if (!n) throw new RcpSaisieError('Fiche invalide (numéro d\'enregistrement manquant).')
    const k = `${n}|${c}`
    if (!vues.has(k)) { vues.add(k); fiches.push({ n_enreg: n, code: c }) }
  }

  const depose_par = cleanText(input.depose_par, 80)
  if (!depose_par) throw new RcpSaisieError('Indiquez votre nom (dépôt tracé).')

  return {
    nom_commercial: nom,
    laboratoire: optText(input.laboratoire, 140, 'Laboratoire'),
    source_type,
    pdf_url: pdf,
    source_url: sourceUrl || null,
    version_texte: optText(input.version_texte, 40, 'Version'),
    dcis,
    fiches,
    depose_par,
  }
}

export type FaitSaisie = {
  type: FaitType
  section: string
  page: number
  libelle: string
  gravite: Gravite | null
  population: Population | null
  feu: Feu | null
  frequence: Frequence | null
  portee: Portee
  cible_type: 'dci' | 'classe' | null
  cible: string | null
  contexte: string | null
}

/** Contrôle un fait saisi à la main. Il entre toujours en brouillon. */
export function validerFait(input: Record<string, unknown>): FaitSaisie {
  const type = oneOf(input.type, FAIT_TYPES, 'Type', false)!
  const section = typeof input.section === 'string' && input.section.trim() ? input.section.trim() : SECTION_PAR_TYPE[type]
  if (!/^\d{1,2}(\.\d{1,2}){0,2}$/.test(section)) throw new RcpSaisieError('Rubrique invalide (ex. 4.2).')
  const page = typeof input.page === 'string' ? Number(input.page) : input.page
  if (!Number.isInteger(page) || (page as number) < 1 || (page as number) > 999) throw new RcpSaisieError('Page du PDF invalide (1 à 999).')
  const libelle = cleanText(input.libelle, 140)
  if (!libelle) throw new RcpSaisieError('Libellé invalide (1 à 140 caractères).')

  const cible_type = type === 'interaction' ? oneOf(input.cible_type, ['dci', 'classe'] as const, 'Type de cible') : null
  const cible = type === 'interaction' ? optText(input.cible, 140, 'Cible') : null
  if ((cible_type === null) !== (cible === null)) throw new RcpSaisieError('Cible : donnez le type et la valeur, ou aucun des deux.')

  return {
    type,
    section,
    page: page as number,
    libelle,
    gravite: AVEC_GRAVITE.includes(type) ? oneOf(input.gravite, GRAVITES, 'Gravité') : null,
    population: type === 'dose' ? oneOf(input.population, POPULATIONS, 'Population') : null,
    feu: AVEC_FEU.includes(type) ? oneOf(input.feu, FEUX, 'Feu') : null,
    frequence: type === 'effet' ? oneOf(input.frequence, FREQUENCES, 'Fréquence') : null,
    portee: oneOf(input.portee, ['substance', 'produit'] as const, 'Portée') ?? 'substance',
    cible_type: cible_type ? (cible_type === 'classe' ? 'classe' : 'dci') : null,
    cible: cible_type === 'dci' ? cleDci(cible) : cible,
    contexte: optText(input.contexte, 1000, 'Note'),
  }
}

/** Empreinte stable d'un fait saisi à la main (même rôle que `cle` à l'import). */
export function cleFaitManuel(f: Pick<FaitSaisie, 'type' | 'section' | 'libelle' | 'population'>): string {
  const norm = f.libelle.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()
  return `manuel|${f.type}|${f.section}|${f.population ?? ''}|${norm}`
}
