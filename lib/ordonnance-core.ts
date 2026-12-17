/**
 * DwaDZ — Lecture d'ordonnance : partie sans serveur (testable sans base).
 *
 * Aucune IA payante : la lecture (OCR) se fait sur l'appareil de l'utilisateur
 * avec Tesseract.js (open source, Apache 2.0). La photo ne quitte jamais le
 * téléphone ; seul le texte lu, relu et corrigé par l'utilisateur, est envoyé.
 *
 * Ensuite :
 *   1. extraireLignes() repère dans ce texte les lignes de médicaments
 *      (dosage, forme ou posologie) et ignore l'en-tête (médecin, patient…) ;
 *   2. le serveur rapproche chaque ligne de la nomenclature avec la recherche
 *      tolérante existante (fautes, arabizi, synonymes) ;
 *   3. classer() ordonne les candidats : nom, dosage, forme, statut.
 *
 * Seule la base décide qu'un médicament existe : une ligne sans candidat
 * est affichée « introuvable ».
 *
 * Tests : npm run test:ordonnance
 */
import { normalizeLatin } from './search-normalize.ts'
import { medicamentPath } from './medicament-url.ts'

/** Une ligne de prescription repérée dans le texte. */
export type LigneLue = {
  /** Nom tel qu'écrit (marque ou DCI), sans le dosage ni la forme */
  nom: string
  dosage: string | null
  forme: string | null
  posologie: string | null
  /** Ligne d'origine, pour que l'utilisateur voie ce qui a été lu */
  texte: string
}

export const MAX_LIGNES = 15
export const MAX_TEXTE = 5000

// ─── Rapprochement avec la nomenclature ──────────────────────────────

/** Ce dont le classement a besoin d'une ligne de la nomenclature (sous-ensemble de SearchResult). */
export type Candidat = {
  source: 'enregistrement' | 'retrait' | 'non_renouvele'
  id: number
  nom_marque: string
  dci: string
  dosage: string | null
  forme: string | null
  labo: string | null
  pays: string | null
  statut: string | null
  is_critical?: boolean
}

export type Verdict = 'identifie' | 'proche' | 'a_verifier' | 'introuvable'

export type CandidatClasse = Candidat & {
  score: number
  nom_ok: boolean
  /** Nom identique, ou à une ou deux lettres près (erreur de lecture probable) */
  nom_approche: boolean
  dosage_ok: boolean | null
  forme_ok: boolean | null
  url: string
}

export type LigneRapprochee = {
  lue: LigneLue
  verdict: Verdict
  /** Rapprochement fait par DCI (le nom lu n'est pas une marque connue) */
  via_dci: boolean
  candidats: CandidatClasse[]
}

/**
 * Dosages ramenés à une forme comparable : « 1 g » → « 1000mg », « 0,5g » → « 500mg »,
 * « 20 mg/ml » → « 20mg/ml ». Renvoie la liste des quantités trouvées.
 */
export function dosagesNormalises(s: string | null | undefined): string[] {
  if (!s) return []
  const t = s.toLowerCase().replace(/,/g, '.').replace(/\s+/g, '')
  const out: string[] = []
  const re = /(\d+(?:\.\d+)?)(mg|g|µg|mcg|ug|ui|ml|%)(\/(?:\d+(?:\.\d+)?)?(?:ml|g|dose|l))?/g
  for (const m of t.matchAll(re)) {
    let n = parseFloat(m[1])
    let u = m[2]
    if (u === 'g' && !m[3]) { n *= 1000; u = 'mg' }
    if (u === 'mcg' || u === 'ug') u = 'µg'
    out.push(`${+n.toFixed(4)}${u}${m[3] ?? ''}`)
  }
  return out
}

/** Familles de formes : la nomenclature écrit « COMPRIME PELLICULE », l'ordonnance « cp ». */
const FAMILLES_FORME: [string, RegExp][] = [
  ['comprime', /\b(cp|cpr|comp|comprim)/],
  ['gelule', /\b(gel(ule)?|gél|caps)/],
  ['sirop', /\b(sirop|sp)\b/],
  ['suspension', /\b(susp|suspension)/],
  ['sachet', /\b(sachet|sach|pdre|poudre)/],
  ['injectable', /\b(inj|amp|ampoule|flacon|perf|ser(ingue)?)/],
  ['suppositoire', /\b(suppo)/],
  ['pommade', /\b(pommade|creme|crème|gel dermique|topique)/],
  ['collyre', /\b(collyre|gtt opht)/],
  ['gouttes', /\b(gouttes?|gtt)\b/],
  ['inhalation', /\b(inhal|aerosol|aérosol|spray|bouffee)/],
]

export function familleForme(s: string | null | undefined): string | null {
  return famillesForme(s)[0] ?? null
}

/** Toutes les familles citées : « POUDRE POUR SUSPENSION EN SACHET » → suspension et sachet. */
export function famillesForme(s: string | null | undefined): string[] {
  if (!s) return []
  const t = s.toLowerCase()
  return FAMILLES_FORME.filter(([, re]) => re.test(t)).map(([f]) => f)
}

/** Distance d'édition (Levenshtein) : tolère les fautes de lecture de l'OCR. */
function distance(a: string, b: string): number {
  const d = Array.from({ length: b.length + 1 }, (_, j) => j)
  for (let i = 1; i <= a.length; i++) {
    let prec = d[0]
    d[0] = i
    for (let j = 1; j <= b.length; j++) {
      const tmp = d[j]
      d[j] = Math.min(d[j] + 1, d[j - 1] + 1, prec + (a[i - 1] === b[j - 1] ? 0 : 1))
      prec = tmp
    }
  }
  return d[b.length]
}

/**
 * Le nom lu correspond-il au nom de marque ou à la DCI du candidat ?
 * 'exact' : même nom (ou l'un commence l'autre) ; 'approche' : une ou deux lettres
 * de différence, typique d'une erreur d'OCR (« Augmantin ») ; sinon null.
 */
export function correspondanceNom(nomLu: string, c: Pick<Candidat, 'nom_marque' | 'dci'>): 'exact' | 'approche' | null {
  const lu = normalizeLatin(nomLu)
  if (lu.length < 3) return null
  let approche = false
  for (const n of [c.nom_marque, c.dci]) {
    const v = normalizeLatin(n ?? '')
    if (!v) continue
    if (v === lu || v.startsWith(lu) || lu.startsWith(v)) return 'exact'
    // on compare aussi au premier mot (« OMEPRAZOLE SAIDAL » ↔ « omeprazol »)
    const premier = normalizeLatin((n ?? '').split(/[\s/]+/)[0] ?? '')
    for (const cible of [v, premier]) {
      if (cible.length >= 4 && distance(lu, cible) <= (Math.max(lu.length, cible.length) >= 8 ? 2 : 1)) approche = true
    }
  }
  return approche ? 'approche' : null
}

/** Score d'un candidat pour une ligne lue : nom, dosage, forme, puis statut. */
export function scorer(ligne: LigneLue, c: Candidat): CandidatClasse {
  const nom = correspondanceNom(ligne.nom, c)
  const nom_ok = nom !== null
  const dLu = dosagesNormalises(ligne.dosage)
  const dCand = dosagesNormalises(c.dosage)
  const dosage_ok = dLu.length && dCand.length ? dLu.some((d) => dCand.includes(d)) : null
  const fLu = familleForme(ligne.forme)
  const fCand = famillesForme(c.forme)
  const forme_ok = fLu && fCand.length ? fCand.includes(fLu) : null

  let score = 0
  if (nom === 'exact') score += 50
  else if (nom === 'approche') score += 40
  if (dosage_ok === true) score += 30
  if (dosage_ok === false) score -= 20
  if (forme_ok === true) score += 15
  if (forme_ok === false) score -= 10
  if (c.source === 'enregistrement') score += 5
  else score -= 15 // retiré ou non renouvelé : à signaler, pas à proposer en premier

  return {
    ...c,
    score,
    nom_ok,
    nom_approche: nom === 'approche',
    dosage_ok,
    forme_ok,
    url: medicamentPath(c.source, c.id, c),
  }
}

export const MAX_CANDIDATS = 5

/** Classe les candidats d'une ligne et en tire un verdict. */
export function classer(ligne: LigneLue, candidats: Candidat[], via_dci = false): LigneRapprochee {
  const vus = new Set<string>()
  const classes = candidats
    .filter((c) => {
      const k = `${c.source}:${c.id}`
      if (vus.has(k)) return false
      vus.add(k)
      return true
    })
    .map((c) => scorer(ligne, c))
    .sort((a, b) => b.score - a.score || a.nom_marque.localeCompare(b.nom_marque))
    .slice(0, MAX_CANDIDATS)

  const top = classes[0]
  let verdict: Verdict
  if (!top) verdict = 'introuvable'
  else if (top.nom_ok && !top.nom_approche && top.dosage_ok !== false && top.source === 'enregistrement' && !via_dci) {
    verdict = top.dosage_ok === true ? 'identifie' : 'proche'
  } else if (top.nom_ok) verdict = 'proche'
  else verdict = 'a_verifier'

  return { lue: ligne, verdict, via_dci, candidats: classes }
}

/** Nom à chercher dans la nomenclature : le nom lu, sans dosage ni forme collés. */
export function requetePourLigne(ligne: LigneLue): string {
  return ligne.nom
    .replace(/\d+(?:[.,]\d+)?\s*(mg|g|µg|mcg|ui|ml|%)\b.*$/i, '')
    .replace(/\b(cp|cpr|comprimés?|gélules?|gel|sirop|sachets?|amp(oules?)?|inj(ectable)?)\b.*$/i, '')
    .trim() || ligne.nom
}

// ─── Repérage des lignes de médicaments dans le texte lu ─────────────

const DOSAGE_RE = /(\d+(?:[.,]\d+)?)\s*(mg|g|µg|mcg|ui|ml|%)(\s*\/\s*\d*\s*(?:ml|g|dose))?(?![a-z])/i
const FORME_RE = /(?:^|[\s,.;:(])(comprim[ée]s?(?:\s+(?:pellicul[ée]s?|effervescents?|s[ée]cables?|dispersibles?))?|cpr?s?|g[ée]lules?|caps(?:ules?)?|sirop|susp(?:ension)?|sachets?|poudre|inj(?:ectable)?|amp(?:oules?)?|flacons?|suppo(?:sitoires?)?|pommade|cr[èe]me|collyre|gouttes?|gtt|spray|a[ée]rosol|inhal\w*)(?=$|[\s,.;:)])/i
const POSO_RE = /(\d+\s*(?:fois|x)\s*(?:\/|par)?\s*j(?:our)?|par\s+jour|\/\s*j\b|matin|midi|soir|au\s+coucher|pendant\s+\d+|\d+\s*jours?|\d+\s*semaines?|\d+\s*mois\b|\d+\s*(?:cp|gél|gel|sachets?|c\.?\s*à\s*[cs]|cuill))/i
/** En-tête et pied d'ordonnance : jamais des médicaments (et souvent des données personnelles). */
const ENTETE_RE = /^(n[°ºo]\s*\.?\s*(d['’]ordre|\d)|n°|dr\b|docteur|pr\b|professeur|nom\b|pr[ée]nom|[âa]ge\b|poids|date\b|le\s+\d|t[ée]l|adresse|cabinet|clinique|h[ôo]pital|ordonnance|signature|cachet|n[ée]e?\s|mme\b|mlle\b|melle\b|mr\b|m\.\s|patient|sp[ée]cialiste|m[ée]decin|ordre\b|cnas|casnos|qr\b)/i
/** Première forme citée, hors posologie : dans « 5 mg 1 cp le soir », « 1 cp » est une quantité à prendre. */
function formeDansLigne(ligne: string): RegExpExecArray | null {
  const re = new RegExp(FORME_RE.source, 'gi')
  for (let m = re.exec(ligne); m; m = re.exec(ligne)) {
    const debut = m.index + m[0].length - m[1].length
    const avant = ligne.slice(0, debut)
    // « 1 cp » après un dosage ou en début de ligne = posologie ; « AUGMENTIN 19 sachet » (OCR) = forme
    const posologie = /\d\s*$/.test(avant) && (/^\s*\d/.test(avant) || DOSAGE_RE.test(avant))
    if (!posologie) return m
    if (re.lastIndex === m.index) re.lastIndex++
  }
  return null
}
const PUCE_RE = /^\s*(?:\d{1,2}\s*[).\-/°]|[-•*–>·])\s*/

function nettoyerNom(s: string): string {
  return s
    .replace(/[\s,.;:()\-–]+$/, '')
    .replace(/\s+\d+(?:[.,]\d+)?$/, '') // nombre sans unité collé au nom (« AUGMENTIN 19 », OCR de « 1 g »)
    .replace(/^[\s,.;:()\-–]+/, '')
    .replace(/\s+/g, ' ')
    .trim()
}

/** Au moins trois lettres d'affilée : écarte les débris d'OCR (« l| 1 . »). */
function nomPlausible(s: string): boolean {
  return /[a-zà-ÿ]{3,}/i.test(s) && !ENTETE_RE.test(s)
}

/**
 * Repère les lignes de médicaments dans un texte d'ordonnance (OCR ou saisie).
 * Une ligne de médicament porte un dosage ou une forme ; une ligne qui ne porte
 * qu'une posologie (« 1 cp matin et soir ») est rattachée au médicament précédent.
 */
export function extraireLignes(texte: string): LigneLue[] {
  const lignes: LigneLue[] = []
  let nomEnAttente: string | null = null

  for (const brute of texte.slice(0, MAX_TEXTE).split(/\r?\n/)) {
    const ligne = brute.replace(PUCE_RE, '').replace(/\s+/g, ' ').trim()
    if (!ligne) continue
    if (ENTETE_RE.test(ligne)) { nomEnAttente = null; continue }

    const dose = DOSAGE_RE.exec(ligne)
    const forme = formeDansLigne(ligne)
    const debutForme = forme ? forme.index + forme[0].length - forme[1].length : -1
    const coupures = [dose?.index ?? -1, debutForme].filter((i) => i >= 0)
    const coupure = coupures.length ? Math.min(...coupures) : -1

    if (coupure >= 0) {
      let nom = nettoyerNom(ligne.slice(0, coupure))
      if (!nomPlausible(nom) && nomEnAttente) nom = nomEnAttente
      nomEnAttente = null
      if (!nomPlausible(nom)) {
        // « 1 cp 3 fois par jour » : une posologie, pas un nouveau médicament
        const prec = lignes[lignes.length - 1]
        if (prec && POSO_RE.test(ligne)) prec.posologie = prec.posologie ? `${prec.posologie} ${ligne}` : ligne
        continue
      }
      const apres = ligne.slice(Math.max(dose ? dose.index + dose[0].length : 0, forme ? forme.index + forme[0].length : 0))
      const poso = POSO_RE.test(apres) ? nettoyerNom(apres) : null
      lignes.push({
        nom,
        dosage: dose ? dose[0].replace(/\s+/g, ' ').trim() : null,
        forme: forme ? forme[1] : null,
        posologie: poso,
        texte: ligne,
      })
      continue
    }

    const derniere = lignes[lignes.length - 1]
    if (POSO_RE.test(ligne) && derniere && !nomEnAttente) {
      derniere.posologie = derniere.posologie ? `${derniere.posologie} ${ligne}` : ligne
      continue
    }

    // Nom seul (« AUGMENTIN ») : le dosage suit souvent à la ligne suivante.
    const mots = ligne.split(' ')
    nomEnAttente = mots.length <= 4 && nomPlausible(ligne) ? nettoyerNom(ligne) : null
  }

  return lignes.slice(0, MAX_LIGNES)
}

/**
 * Retire l'en-tête et le pied (médecin, patient, date, cachet) avant envoi :
 * le serveur ne reçoit que les lignes utiles. Appelé côté navigateur.
 */
export function texteSansEntete(texte: string): string {
  return texte
    .split(/\r?\n/)
    .filter((l) => !ENTETE_RE.test(l.replace(PUCE_RE, '').trim()))
    .join('\n')
}
