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
  FAIT_TYPES, FREQUENCES, SOURCE_TYPES, cleDci, isHostedCopyUrl, isOfficialReferenceUrl,
  type FaitType, type Feu, type Frequence, type Gravite, type Population, type Portee, type SourceType,
} from './rcp-core.ts'

export class RcpSaisieError extends Error {}

const GRAVITES: Gravite[] = ['contre_indiquee', 'deconseillee', 'precaution', 'a_prendre_en_compte', 'non_precisee']
const POPULATIONS: Population[] = ['adulte', 'enfant', 'personne_agee', 'non_precisee']
const FEUX: Feu[] = ['vert', 'orange', 'rouge']

/** Rubrique proposée par défaut pour chaque type de fait. */
export const SECTION_PAR_TYPE: Record<FaitType, string> = {
  indication: '4.1', dose: '4.2', rein: '4.2', contre_indication: '4.3', interaction: '4.5',
  grossesse: '4.6', conduite: '4.7', effet: '4.8', conseil: '4.2',
}

/** Champs propres à chaque type : les autres sont remis à vide. */
const AVEC_GRAVITE: FaitType[] = ['interaction', 'grossesse']
const AVEC_FEU: FaitType[] = ['grossesse', 'conduite', 'rein']
const AVEC_POPULATION: FaitType[] = ['dose', 'indication']

/** Portée par défaut : une indication ne vaut que pour le produit (dosage, forme, pays) ; le reste, pour la substance. */
export const porteeParDefaut = (type: FaitType): Portee => (type === 'indication' ? 'produit' : 'substance')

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

/**
 * Liens d'un RCP de référence. Aucun PDF n'est stocké par DwaDZ : le lien pointe
 * chez l'éditeur (ANSM, EMA, ANPP, laboratoire), qui sert toujours la version en
 * vigueur. Une copie (Vercel Blob, Drive, Dropbox…) est refusée.
 */
export function validerLiens(input: Record<string, unknown>): { pdf_url: string; source_url: string | null } {
  const pdf = typeof input.pdf_url === 'string' ? input.pdf_url.trim() : ''
  if (isHostedCopyUrl(pdf)) throw new RcpSaisieError('Copie hébergée refusée : collez le lien officiel du RCP (ANSM, EMA, ANPP, laboratoire), qui suit toujours la version en vigueur.')
  if (!isOfficialReferenceUrl(pdf) || pdf.length > 1000) throw new RcpSaisieError('Lien du RCP manquant : collez son adresse https officielle.')
  const sourceUrl = typeof input.source_url === 'string' ? input.source_url.trim() : ''
  if (sourceUrl && isHostedCopyUrl(sourceUrl)) throw new RcpSaisieError('Copie hébergée refusée pour la page source : donnez la page officielle.')
  if (sourceUrl && (!isOfficialReferenceUrl(sourceUrl) || sourceUrl.length > 1000)) throw new RcpSaisieError('Adresse de la source invalide (https attendu).')
  return { pdf_url: pdf, source_url: sourceUrl || null }
}

/** Contrôle le formulaire « Ajouter un RCP de référence ». */
export function validerReference(input: Record<string, unknown>): ReferenceSaisie {
  const nom = cleanText(input.nom_commercial, 140)
  if (!nom || nom.length < 2) throw new RcpSaisieError('Produit de référence manquant (2 à 140 caractères).')
  const source_type = oneOf(input.source_type, SOURCE_TYPES, 'Source', false)!
  const { pdf_url: pdf, source_url } = validerLiens(input)

  const { dcis, fiches } = lireCibles(input)
  // médicament(s) : les substances se déduisent des fiches ; substance : au moins une DCI
  if (!fiches.length && !dcis.length) throw new RcpSaisieError('Rattachez le RCP à un médicament ou à une substance.')

  const depose_par = cleanText(input.depose_par, 80)
  if (!depose_par) throw new RcpSaisieError('Indiquez votre nom (dépôt tracé).')

  return {
    nom_commercial: nom,
    laboratoire: optText(input.laboratoire, 140, 'Laboratoire'),
    source_type,
    pdf_url: pdf,
    source_url,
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
  /** sql/44 : traduction arabe (relue) et fait épinglé dans « L'essentiel ». */
  libelle_ar: string | null
  epingle: boolean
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
    population: AVEC_POPULATION.includes(type) ? oneOf(input.population, POPULATIONS, 'Population') : null,
    feu: AVEC_FEU.includes(type) ? oneOf(input.feu, FEUX, 'Feu') : null,
    frequence: type === 'effet' ? oneOf(input.frequence, FREQUENCES, 'Fréquence') : null,
    portee: oneOf(input.portee, ['substance', 'produit'] as const, 'Portée') ?? porteeParDefaut(type),
    cible_type: cible_type ? (cible_type === 'classe' ? 'classe' : 'dci') : null,
    cible: cible_type === 'dci' ? cleDci(cible) : cible,
    // « citation » : nom du champ dans le JSON de l'IA (phrase d'origine, admin seulement)
    libelle_ar: libelleAr(input.libelle_ar),
    epingle: input.epingle === true || input.essentiel === true,
    contexte: optText(typeof input.contexte === 'string' ? input.contexte : typeof input.citation === 'string' ? input.citation.slice(0, 1000) : input.contexte, 1000, 'Note'),
  }
}

type Cible = { n_enreg: string; code: string }

/** Substances (1 à 6, normalisées) et fiches (300 au plus, dédoublonnées) d'un formulaire. */
function lireCibles(input: Record<string, unknown>): { dcis: string[]; fiches: Cible[] } {
  const rawDcis = Array.isArray(input.dcis) ? input.dcis : []
  const dcis = [...new Set(rawDcis.map(d => (typeof d === 'string' ? cleDci(d) : '')).filter(d => d && d.length <= 300))]
  if (dcis.length > 6) throw new RcpSaisieError('Six substances au plus.')
  const rawFiches = Array.isArray(input.fiches) ? input.fiches : []
  if (rawFiches.length > 300) throw new RcpSaisieError('Trop de fiches (300 au plus).')
  const fiches: Cible[] = []
  const vues = new Set<string>()
  for (const f of rawFiches) {
    const n = f && typeof f === 'object' ? cleanText((f as any).n_enreg, 60) : null
    const c = f && typeof f === 'object' && typeof (f as any).code === 'string' ? (f as any).code.trim().slice(0, 60) : ''
    if (!n) throw new RcpSaisieError('Fiche invalide (numéro d\'enregistrement manquant).')
    const k = `${n}|${c}`
    if (!vues.has(k)) { vues.add(k); fiches.push({ n_enreg: n, code: c }) }
  }
  return { dcis, fiches }
}

export type RattachementSaisie = { mode: 'medicament'; fiches: Cible[] } | { mode: 'substance'; dcis: string[] }

/**
 * Changement de rattachement d'un RCP : à un ou plusieurs médicaments (fiches de la
 * nomenclature), ou à une substance (toutes ses fiches sans RCP ANPP).
 */
export function validerRattachement(input: Record<string, unknown>): RattachementSaisie {
  const { dcis, fiches } = lireCibles(input)
  if (input.mode === 'medicament') {
    if (!fiches.length) throw new RcpSaisieError('Choisissez au moins un médicament.')
    return { mode: 'medicament', fiches }
  }
  if (input.mode === 'substance') {
    if (!dcis.length) throw new RcpSaisieError('Choisissez au moins une substance.')
    return { mode: 'substance', dcis }
  }
  throw new RcpSaisieError('Rattachement invalide : médicament ou substance.')
}

/** Libellé arabe facultatif : 200 caractères au plus, avec au moins une lettre arabe. */
export function libelleAr(v: unknown): string | null {
  if (v === undefined || v === null || (typeof v === 'string' && !v.trim())) return null
  const s = cleanText(v, 200)
  if (!s) throw new RcpSaisieError('Libellé arabe invalide (200 caractères au plus).')
  if (!/[\u0600-\u06FF]/.test(s)) throw new RcpSaisieError('Libellé arabe sans lettre arabe.')
  return s
}

/** Empreinte stable d'un fait saisi à la main (même rôle que `cle` à l'import). */
export function cleFaitManuel(f: Pick<FaitSaisie, 'type' | 'section' | 'libelle' | 'population'>): string {
  const norm = f.libelle.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()
  return `manuel|${f.type}|${f.section}|${f.population ?? ''}|${norm}`
}

// ─── Import du JSON produit par une IA externe ───────────────────────────────

export const IMPORT_MAX_FAITS = 300

export type ImportErreur = { index: number; libelle: string | null; message: string }
/** erreurs : faits écartés ; avertissements : faits gardés, avec une partie ignorée (traduction arabe invalide). */
export type ImportAnalyse = { faits: FaitSaisie[]; erreurs: ImportErreur[]; avertissements: ImportErreur[] }

/** JSON d'une réponse d'IA : seul, ou entouré de texte ou de ```json … ```. */
function extraireJson(texte: string): unknown {
  const brut = (texte ?? '').replace(/^\uFEFF/, '').trim()
  if (!brut) throw new RcpSaisieError('Collez la réponse JSON de l\'IA.')
  const bloc = brut.match(/```(?:json)?\s*([\s\S]*?)```/i)?.[1] ?? brut
  const debut = bloc.search(/[[{]/)
  const fin = Math.max(bloc.lastIndexOf('}'), bloc.lastIndexOf(']'))
  if (debut < 0 || fin < debut) throw new RcpSaisieError('Aucun JSON trouvé dans la réponse.')
  try {
    return JSON.parse(bloc.slice(debut, fin + 1))
  } catch (e: any) {
    throw new RcpSaisieError(`JSON illisible : ${e?.message ?? e}`)
  }
}

/**
 * Lit la réponse d'une IA : JSON seul, ou entouré de texte ou de ```json … ```.
 * Accepte { "faits": [...] } ou directement un tableau. Chaque fait est contrôlé
 * comme une saisie à la main ; les faits invalides sont listés, pas importés.
 */
export function analyserImportIa(texte: string): ImportAnalyse {
  const data = extraireJson(texte)
  const liste = Array.isArray(data) ? data : data && typeof data === 'object' && Array.isArray((data as any).faits) ? (data as any).faits : null
  if (!liste) throw new RcpSaisieError('Le JSON doit contenir un tableau « faits ».')
  if (liste.length > IMPORT_MAX_FAITS) throw new RcpSaisieError(`Trop de faits (${liste.length}) : ${IMPORT_MAX_FAITS} au plus par import.`)

  const faits: FaitSaisie[] = []
  const erreurs: ImportErreur[] = []
  const avertissements: ImportErreur[] = []
  const vues = new Set<string>()
  liste.forEach((item: unknown, index: number) => {
    const libelle = item && typeof item === 'object' && typeof (item as any).libelle === 'string' ? (item as any).libelle : null
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      erreurs.push({ index, libelle, message: 'Élément qui n\'est pas un objet.' })
      return
    }
    try {
      let f: FaitSaisie
      try {
        f = validerFait(item as Record<string, unknown>)
      } catch (e) {
        // une traduction arabe invalide ne doit pas faire perdre le fait : on la laisse de côté
        if (!(e instanceof RcpSaisieError) || !e.message.startsWith('Libellé arabe')) throw e
        f = validerFait({ ...(item as Record<string, unknown>), libelle_ar: null })
        avertissements.push({ index, libelle, message: `${e.message} Traduction ignorée.` })
      }
      const cle = cleFaitManuel(f)
      if (vues.has(cle)) erreurs.push({ index, libelle, message: 'Doublon dans le JSON.' })
      else { vues.add(cle); faits.push(f) }
    } catch (e) {
      if (!(e instanceof RcpSaisieError)) throw e
      erreurs.push({ index, libelle, message: e.message })
    }
  })
  return { faits, erreurs, avertissements }
}

export type PromptDoc = { nom_commercial: string; laboratoire?: string | null; version_texte?: string | null; dcis?: string[] }

/** « Produit · laboratoire · version · substances », en tête des prompts. */
const identifiant = (doc: PromptDoc): string => [
  doc.nom_commercial,
  doc.laboratoire ? `laboratoire ${doc.laboratoire}` : null,
  doc.version_texte ? `version ${doc.version_texte}` : null,
  doc.dcis?.length ? `substance(s) : ${doc.dcis.join(', ')}` : null,
].filter(Boolean).join(' · ')

/**
 * Prompt limité aux indications (4.1), en français et en arabe : complète un RCP déjà
 * traité sans refaire ses autres faits. Même format de réponse que promptIa.
 */
export function promptIndications(doc: PromptDoc): string {
  return `Tu es pharmacien et traducteur médical (français → arabe).
Le PDF joint est le RCP de : ${identifiant(doc)}.

Lis UNIQUEMENT la rubrique 4.1 (Indications thérapeutiques) et réponds UNIQUEMENT par un JSON valide, sans texte autour, au format :

{
  "faits": [
    {
      "type": "indication",
      "section": "4.1",
      "page": 1,
      "libelle": "libellé court en français",
      "libelle_ar": "الترجمة العربية للنص نفسه",
      "population": "enfant",
      "portee": "produit",
      "citation": "phrase exacte du RCP d'où vient l'indication"
    }
  ]
}

CHAMPS :
- "type" : toujours "indication" ; "section" : toujours "4.1" ; "portee" : toujours "produit".
- "page" : numéro de page DANS LE FICHIER PDF (1 = première page du fichier), pas le numéro imprimé.
- "libelle" : 140 caractères au plus, court et reformulé, en français.
- "libelle_ar" : le même libellé en arabe standard, avec les termes médicaux usuels au Maghreb, 200 caractères au plus.
  Garde en caractères latins les chiffres, les unités (mg, ml, kg) et les symboles (<, >, ≤, ≥).
  Même sens que le français : n'ajoute rien, ne retire rien. En cas de doute, omets ce champ.
- "population" : adulte | enfant | personne_agee | non_precisee, uniquement selon ce que dit le RCP.
- "citation" : la phrase exacte du RCP, en français, 1000 caractères au plus.

RÈGLES :
- Une indication par fait. Si une phrase en contient plusieurs (douleur ET fièvre), fais un fait pour chacune.
- Garde dans le libellé, en français ET en arabe, toutes les limites du RCP : sévérité, âge, poids,
  traitement ou prévention, 2e intention, association à un autre médicament.
- N'invente rien et n'utilise pas tes connaissances sur ce médicament : seulement le texte du PDF.
- Aucun usage hors RCP. Pas de posologie, pas de contre-indication, pas de code CIM.
- Si la rubrique 4.1 est absente ou illisible, réponds { "faits": [] }.
- Réponds par le JSON seul.`
}

/**
 * Import fait seulement d'indications : il ne remplace pas les faits extraits
 * automatiquement (doses, interactions…), qui ne doivent donc pas être rejetés.
 */
export const indicationsSeules = (faits: Pick<FaitSaisie, 'type'>[]): boolean =>
  faits.length > 0 && faits.every(f => f.type === 'indication')

/**
 * Prompt à donner à une IA externe avec le PDF du RCP. La réponse attendue est un
 * JSON { "faits": [...] } que l'admin importe en brouillon.
 */
export function promptIa(doc: PromptDoc): string {
  const ident = identifiant(doc)
  return `Tu es pharmacien et tu prépares une synthèse courte d'un RCP (Résumé des Caractéristiques du Produit).
Le PDF joint est le RCP de : ${ident}.

Extrais des FAITS COURTS, chacun avec sa rubrique et sa page, et réponds UNIQUEMENT par un JSON valide, sans texte autour, au format :

{
  "faits": [
    {
      "type": "dose",
      "section": "4.2",
      "page": 2,
      "libelle": "500 ou 850 mg × 2–3/j",
      "population": "adulte",
      "portee": "substance",
      "essentiel": true,
      "libelle_ar": "500 أو 850 ملغ × 2–3 مرات يوميًا",
      "citation": "phrase exacte du RCP d'où vient le fait"
    }
  ]
}

CHAMPS (tous les faits) :
- "type" : indication | dose | rein | contre_indication | grossesse | conduite | interaction | effet | conseil
- "section" : rubrique du RCP (4.1, 4.2, 4.3, 4.4, 4.5, 4.6, 4.7, 4.8, 4.9, 6.1, 6.4…)
- "page" : numéro de page DANS LE FICHIER PDF (1 = première page du fichier), pas le numéro imprimé
- "libelle" : 140 caractères au plus, reformulé et télégraphique ; ne recopie pas la phrase du RCP
- "portee" : "substance" (vaut pour tous les produits de la substance) ou "produit" (propre à ce produit : excipients, conservation, sachet, sécabilité, dosage précis)
- "citation" : la phrase exacte du RCP qui justifie le fait (sert à la relecture, jamais publiée)
- "libelle_ar" : le même libellé traduit en arabe (arabe standard, termes médicaux usuels au Maghreb), 200 caractères au plus ;
  garde les chiffres, les unités (mg, ml, kg) et les noms de substances en caractères latins si c'est l'usage. Omets-le en cas de doute.
- "essentiel" : true pour 3 à 6 faits AU TOTAL, les plus utiles au comptoir (dose maximale, contre-indication majeure,
  interaction déconseillée, conseil qui évite un accident) ; false ou absent pour les autres.

CHAMPS SELON LE TYPE :
- indication (4.1) : une indication par fait. Le libellé GARDE toutes les limites du RCP : sévérité, âge, traitement
  ou prévention, 2e intention, association (« Migraine légère à modérée, traitement de la crise »,
  « Hypertension artérielle, en 2e intention, en association »). Jamais d'usage hors RCP.
  "population" = adulte | enfant | personne_agee | non_precisee ; "portee" = "produit" ; pas de "essentiel".
- dose (4.2) : "population" = adulte | enfant | personne_agee | non_precisee.
  Un fait par information chiffrée : « 1,5 mg/kg par prise, 3 prises/j », « max 3 g/j », « dès 6 ans ».
- rein (4.2, 4.4) : un fait par seuil, libellé « DFG 30–44 : max 1 000 mg/j » ou « ClCr < 30 : contre-indiqué » ;
  "feu" = vert (pas d'adaptation) | orange (dose à adapter, prudence) | rouge (contre-indiqué).
- contre_indication (4.3) : une contre-indication par fait, en quelques mots (« Insuffisance hépatique sévère »).
- grossesse (4.6) : deux faits au plus, un pour la grossesse, un pour l'allaitement.
  Le libellé COMMENCE par « Grossesse » ou « Allaitement », précision éventuelle après deux-points (« Grossesse : relais insuline »).
  "gravite" = contre_indiquee | deconseillee | precaution | a_prendre_en_compte | non_precisee ;
  "feu" = vert (possible) | orange (déconseillé, prudence) | rouge (contre-indiqué).
- conduite (4.7) : un fait ; libellé court (« Pas d'effet », « Somnolence : prudence ») ;
  "feu" = vert (pas d'effet ou négligeable) | orange (prudence) | rouge (conduite déconseillée).
- interaction (4.5) : une substance ou une classe par fait (« Méthotrexate », « AINS ») ;
  "gravite" = contre_indiquee | deconseillee | precaution | a_prendre_en_compte | non_precisee ;
  facultatif : "cible_type" = dci | classe et "cible" = nom de la substance en DCI ou code ATC de la classe.
- effet (4.8) : "frequence" = tres_frequent | frequent | peu_frequent | rare | tres_rare | indeterminee.
  Garde les effets très fréquents et fréquents, et les effets rares mais graves ; regroupe par appareil (« Troubles digestifs (nausées, diarrhée) »).
- conseil : 3 à 6 conseils pratiques à dire au patient au comptoir, tirés du RCP
  (moment de prise, mode d'administration, conservation, signes qui doivent faire consulter).

RÈGLES :
- N'invente rien : si une information est absente du RCP, n'écris pas de fait.
- Pas de doublon ; pas de phrase longue ; garde les unités du RCP (mg, mg/kg, UI…).
- Les feux et gravités reflètent ce que dit le RCP, pas un avis personnel.
- Réponds par le JSON seul.`
}

// ─── Traduction arabe des faits existants, par une IA externe ───────────────

export type FaitATraduire = { id: number | string; type: FaitType; libelle: string }
export type Traduction = { id: number; libelle_ar: string }
export type TraductionAnalyse = { traductions: Traduction[]; erreurs: ImportErreur[] }

/**
 * Prompt de traduction : les faits du RCP (id, type, libellé français). L'IA renvoie
 * { "traductions": [{ "id": …, "libelle_ar": "…" }] }, que l'admin applique après aperçu.
 */
export function promptTraductionAr(doc: PromptDoc, faits: FaitATraduire[]): string {
  const lignes = faits.map(f => JSON.stringify({ id: Number(f.id), type: f.type, libelle: f.libelle })).join('\n')
  return `Tu es pharmacien et traducteur médical (français → arabe).
Voici des repères courts tirés du RCP de : ${doc.nom_commercial}${doc.dcis?.length ? ` (substance(s) : ${doc.dcis.join(', ')})` : ''}.
Ils s'affichent sur un site destiné aux pharmaciens et aux patients en Algérie.

Traduis chaque « libelle » en arabe et réponds UNIQUEMENT par un JSON valide, sans texte autour :

{ "traductions": [ { "id": 123, "libelle_ar": "…" } ] }

RÈGLES :
- Garde exactement les "id" donnés ; une traduction par repère ; n'en invente pas d'autres.
- Arabe standard, clair et court (200 caractères au plus), avec les termes médicaux usuels au Maghreb.
- Garde en caractères latins les chiffres, les unités (mg, g, ml, kg, mg/kg/j, h), les symboles (<, >, ≤, ≥, ≈),
  les abréviations (ClCr, DFG, IH, cp) et les noms de substances ou de marques.
- Même sens que le français : n'ajoute rien, ne retire rien, ne donne pas d'avis.
- Type "grossesse" : commence par « الحمل » ou « الرضاعة » selon le libellé, puis « : » et la précision s'il y en a une
  (ex. « Grossesse : relais insuline » → « الحمل: التحويل إلى الأنسولين »).
- En cas de doute sur un repère, omets-le plutôt que de traduire approximativement.

REPÈRES (un par ligne) :
${lignes}`
}

/** Lit la réponse de traduction : chaque libellé arabe est contrôlé comme une saisie (lettre arabe, 200 caractères). */
export function analyserTraductionsAr(texte: string, idsAttendus?: Iterable<number | string>): TraductionAnalyse {
  const data = extraireJson(texte)
  const liste = Array.isArray(data) ? data : data && typeof data === 'object' && Array.isArray((data as any).traductions) ? (data as any).traductions : null
  if (!liste) throw new RcpSaisieError('Le JSON doit contenir un tableau « traductions ».')
  if (liste.length > IMPORT_MAX_FAITS) throw new RcpSaisieError(`Trop de traductions (${liste.length}) : ${IMPORT_MAX_FAITS} au plus.`)
  const attendus = idsAttendus ? new Set([...idsAttendus].map(Number)) : null
  const traductions: Traduction[] = []
  const erreurs: ImportErreur[] = []
  const vus = new Set<number>()
  liste.forEach((item: unknown, index: number) => {
    const o = item && typeof item === 'object' ? (item as Record<string, unknown>) : {}
    const id = typeof o.id === 'number' ? o.id : typeof o.id === 'string' && /^\d+$/.test(o.id) ? Number(o.id) : NaN
    const brut = typeof o.libelle_ar === 'string' ? o.libelle_ar : null
    if (!Number.isSafeInteger(id) || id <= 0) { erreurs.push({ index, libelle: brut, message: 'Identifiant manquant ou invalide.' }); return }
    if (attendus && !attendus.has(id)) { erreurs.push({ index, libelle: brut, message: `Repère ${id} inconnu pour ce RCP.` }); return }
    if (vus.has(id)) { erreurs.push({ index, libelle: brut, message: `Repère ${id} traduit deux fois.` }); return }
    try {
      const ar = libelleAr(brut)
      if (!ar) { erreurs.push({ index, libelle: brut, message: 'Traduction vide.' }); return }
      vus.add(id)
      traductions.push({ id, libelle_ar: ar })
    } catch (e) {
      if (!(e instanceof RcpSaisieError)) throw e
      erreurs.push({ index, libelle: brut, message: e.message })
    }
  })
  return { traductions, erreurs }
}
