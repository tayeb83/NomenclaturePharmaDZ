/**
 * DwaDZ — rapprochement de la nomenclature avec les RCP publiés par la BDPM (France) et l'EMA.
 * Logique pure, sans réseau ni base : scripts/match_rcp_reference.mts la branche sur les fichiers officiels.
 *
 * Principe : prudence. Un RCP étranger rattaché à tort est pire qu'un RCP manquant.
 *   auto             substance, sel, voie, forme, libération et dosage concordent
 *   probable         même substance et même voie, mais un critère diffère ou manque : à valider
 *   substance_seule  la substance existe, sous une autre voie ou une autre libération : aucun lien proposé
 *   aucune           substance absente des deux sources
 *
 * Formes et dosages : normalisation de la recherche guidée (lib/guide-core.ts), la même des deux côtés.
 */
import { normaliserDci, normaliserDosage, normaliserForme, type FormeNorm } from './guide-core.ts'
import { foldNom } from './rcp-match.ts'

export const BDPM = 'https://base-donnees-publique.medicaments.gouv.fr'
export const lienBdpm = (cis: string) => `${BDPM}/medicament/${cis}/extrait#tab-rcp`

// ─── Substances ──────────────────────────────────────────────────────────────

const mots = (s: string) => s.split(/\s+/).filter(Boolean)
/** Eau de cristallisation et présentation physique : sans effet sur le choix du RCP. */
const HYDRATES = new Set(mots(`anhydre anhydres hemihydrate hemihydratee monohydrate monohydratee dihydrate dihydratee trihydrate trihydratee
  tetrahydrate pentahydrate sesquihydrate hydrate hydratee micronise micronisee base racemique`))
/** Sels et esters : retirés du nom, mais gardés à part pour repérer un sel différent. */
const SELS: Record<string, string> = {}
for (const [sel, graphies] of Object.entries({
  chlorhydrate: 'chlorhydrate dichlorhydrate monochlorhydrate hydrochloride hydrochlorure', bromhydrate: 'bromhydrate hydrobromure',
  sulfate: 'sulfate hemisulfate bisulfate hydrogenosulfate', phosphate: 'phosphate', nitrate: 'nitrate', maleate: 'maleate dimaleate',
  fumarate: 'fumarate hemifumarate', tartrate: 'tartrate bitartrate hemitartrate', succinate: 'succinate', citrate: 'citrate', lactate: 'lactate',
  gluconate: 'gluconate digluconate', mesilate: 'mesilate mesylate', besilate: 'besilate besylate', tosilate: 'tosilate tosylate',
  oxalate: 'oxalate', benzoate: 'benzoate', pamoate: 'pamoate embonate', hyclate: 'hyclate', stearate: 'stearate', bromure: 'bromure',
  acetate: 'acetate diacetate', valerate: 'valerate', propionate: 'propionate', dipropionate: 'dipropionate', furoate: 'furoate',
  butyrate: 'butyrate', pivalate: 'pivalate', hemisuccinate: 'hemisuccinate hydrogenosuccinate', decanoate: 'decanoate',
  enantate: 'enantate enanthate', cipionate: 'cipionate cypionate', undecanoate: 'undecanoate undecylate', palmitate: 'palmitate',
  ethylsuccinate: 'ethylsuccinate', lactobionate: 'lactobionate', medoxomil: 'medoxomil', cilexetil: 'cilexetil', axetil: 'axetil', proxetil: 'proxetil',
  sodium: 'sodium sodique monosodique disodique', potassium: 'potassium potassique', calcium: 'calcium calcique',
  magnesium: 'magnesium magnesique', zinc: 'zinc', lysine: 'lysine', arginine: 'arginine', erbumine: 'erbumine tertbutylamine',
  diethylamine: 'diethylamine diethylammonium', propanediol: 'propanediol',
})) for (const g of mots(graphies)) SELS[g] = sel
/** Esters dont l'activité ou l'usage change : un nom « nu » en face ne suffit pas à conclure. */
const ESTERS = new Set(mots(`acetate valerate propionate dipropionate furoate butyrate pivalate hemisuccinate decanoate enantate cipionate
  undecanoate palmitate ethylsuccinate lactobionate`))
/** Sels minéraux : « chlorure de sodium » et « chlorure de potassium » ne doivent jamais se confondre. */
const MINERAUX = new Set(mots(`chlorure carbonate bicarbonate hydrogenocarbonate hydroxyde oxyde iodure fluorure bromure hydrogenophosphate
  dihydrogenophosphate glycerophosphate aspartate fer ferreux ferrique aluminium lithium baryum cuivre manganese selenium selenite argent ammonium iode`))
const LIAISON = new Set(mots('de d du des l la le et'))
/** Même substance sous un autre nom, sel ou anion nommé ; seulement des équivalences sûres. */
const ALIAS: Record<string, string> = {
  aspirine: 'acide acetylsalicylique', acetaminophene: 'paracetamol', cyclosporine: 'ciclosporine', epinephrine: 'adrenaline',
  norepinephrine: 'noradrenaline', lignocaine: 'lidocaine', albuterol: 'salbutamol', glibenclamid: 'glibenclamide', frusemide: 'furosemide',
  clavulanate: 'acide clavulanique', valproate: 'acide valproique', alendronate: 'acide alendronique', risedronate: 'acide risedronique',
  ibandronate: 'acide ibandronique', zoledronate: 'acide zoledronique', fusidate: 'acide fusidique', tranexamate: 'acide tranexamique',
  'vitamine c': 'acide ascorbique', 'vitamine d3': 'colecalciferol', cholecalciferol: 'colecalciferol', 'vitamine b12': 'cyanocobalamine',
  hydroxyuree: 'hydroxycarbamide', salbutamole: 'salbutamol',
}

export type Substance = { cle: string; sels: Set<string> }

/** « Bésilate d'amlodipine », « AMLODIPINE BESILATE EXPRIME EN AMLODIPINE » → { amlodipine, [besilate] } */
export function lireSubstance(brut: string): Substance | null {
  let f = foldNom(brut.replace(/\((?:d|l|de|du)['’ ]?\s*\)/gi, ' '))
  const m = f.match(/^(.*?)\s+(?:exprimee?s?\s+(?:en|sous forme de)|sous forme(?:\s+(?:de|d))?)\s+(.+)$/)
  const sousForme = !!m && /sous forme/.test(f) && !/exprimee?s?\s+en/.test(f)
  const nom = m ? (sousForme ? m[1] : m[2]) : f
  if (m) f = `${m[1]} ${m[2]}`
  // « midodrine MIDODRINE chlorhydrate » : mot répété
  const toks = nom.split(' ').filter((t, i, a) => t && t !== a[i - 1] && !HYDRATES.has(t))
  const coeur = toks.filter(t => !SELS[t] && !LIAISON.has(t))
  const mineral = coeur.every(t => MINERAUX.has(t))
  if (mineral) {
    const cle = toks.filter(t => !LIAISON.has(t)).map(t => SELS[t] ?? t).sort().join(' ')
    return cle ? { cle, sels: new Set() } : null
  }
  const sels = new Set(f.split(' ').map(t => SELS[t]).filter(Boolean))
  const joint = coeur.join(' ')
  return { cle: (ALIAS[joint] ?? joint).replace(/ /g, ''), sels }
}

export function lireDci(dci: string | null | undefined): Substance[] {
  // « CHOLECALCIFEROL (VITAMINE D3) » : synonyme ; « (A + B) » : parenthèses sans information ; « POLYMYXINE B/NYSTATINE »
  const texte = (dci ?? '').replace(/\(\s*vitamine[^)]*\)/gi, ' ').replace(/[()]/g, ' ').replace(/\s*\/\s*/g, ' + ')
  const parts = normaliserDci(texte).substances.map(lireSubstance).filter((s): s is Substance => !!s)
  const vus = new Map(parts.map(p => [p.cle, p]))
  return [...vus.values()].sort((a, b) => (a.cle < b.cle ? -1 : 1))
}
const cleComp = (s: Substance[]) => s.map(x => x.cle).join('+')

/** Les sels des deux côtés sont-ils compatibles ? Un ester précisé d'un seul côté reste à valider. */
export function selsCompatibles(a: Set<string>, b: Set<string>): boolean {
  if (a.size && b.size) return [...a].some(x => b.has(x))
  return ![...a, ...b].some(x => ESTERS.has(x))
}

/** Distance de Levenshtein plafonnée. */
export function distance(a: string, b: string, max: number): number {
  if (Math.abs(a.length - b.length) > max) return max + 1
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i)
  for (let i = 1; i <= a.length; i++) {
    const cur = [i]
    for (let j = 1; j <= b.length; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
    prev = cur
  }
  return prev[b.length]
}

// ─── Dosages ─────────────────────────────────────────────────────────────────

/** Quantités en unités de base, triées. `par` : quantité pour 1 ml ou 1 g (concentration), sinon par unité de prise. */
export type Dose = { par: boolean; q: string[] }
const arrondi = (v: number, u: string) => `${Number(v.toPrecision(3))}${u}`

/** Depuis la clé de guide-core : « 250mg/5ml », « 5mg+160mg », « 2% ». */
export function doseDeCle(cle: string): Dose | null {
  const [nums, den] = cle.split('/')
  const d = den ? den.match(/^([\d.]+)(ml|g|dose|pulv|goutte)$/) : null
  if (den && !d) return null
  const par = !!d && (d[2] === 'ml' || d[2] === 'g')
  const q: string[] = []
  let pct = 0
  for (const n of nums.split('+')) {
    const m = n.match(/^([\d.]+)(mg|ui|%|mmol|meq)$/)
    if (!m) return null
    if (m[2] === '%') { pct++; q.push(arrondi(parseFloat(m[1]) * 10, 'mg')) } else q.push(arrondi(parseFloat(m[1]) / (d ? parseFloat(d[1]) : 1), m[2]))
  }
  if (pct && (pct !== q.length || d)) return null
  return { par: par || pct > 0, q: q.sort() }
}

export function doseFiche(dosage: string | null | undefined, nb: number): Dose | null {
  const d = normaliserDosage(dosage, nb)
  return d.reconnu && d.cle && d.composants === nb ? doseDeCle(d.cle) : null
}

const unites = (s: string) => s.replace(/\bUnités?\b/gi, 'UI').replace(/\bmicrogrammes?\b/gi, 'µg')

/** Dosages d'une spécialité BDPM : un par composant (« 100,00 mg » pour « 1 ml de suspension »). */
export function doseBdpm(comps: { dosage: string; ref: string }[]): Dose | null {
  const q: string[] = []
  let par: boolean | null = null
  for (const c of comps) {
    const m = unites(c.ref).trim().match(/^(\d+(?:[.,]\d+)?|un|une)?\s*(ml|g|grammes?|millilitres?|litres?|l)\b/i)
    const brut = m ? `${unites(c.dosage)}/${/^\d/.test(m[1] ?? '') ? m[1] : 1} ${m[2]}` : unites(c.dosage)
    const n = normaliserDosage(brut, 1)
    const d = n.reconnu && n.composants === 1 ? doseDeCle(n.cle) : null
    if (!d || (par !== null && par !== d.par)) return null
    par = d.par
    q.push(d.q[0])
  }
  return par === null ? null : { par, q: q.sort() }
}

export type Accord = 'egal' | 'different' | 'inconnu'
export function comparerDoses(a: Dose | null, doses: Dose[]): Accord {
  const b = a ? doses.filter(d => d.par === a.par && d.q.length === a.q.length) : []
  if (!a || !b.length) return 'inconnu'
  return b.some(d => a.q.every((x, i) => x === d.q[i])) ? 'egal' : 'different'
}

/** Dosage du titre : « COAPROVEL 150 mg/12,5 mg, comprimé pelliculé » → clé guide-core ; '' s'il ne se lit pas. */
export function cleDuTitre(nom: string, nb: number): string {
  const m = unites(nom).replace(/\([^)]*\)/g, '').match(/\s(\d.*?)(?:,(?!\d)|$)/)
  const d = m ? normaliserDosage(m[1], nb) : null
  return d?.reconnu && d.composants === nb ? d.cle : ''
}

// ─── Formes ──────────────────────────────────────────────────────────────────

export type Forme = { voie: string; liberation: string; genre: string; voies: string[]; connue: boolean }

export function lireForme(brut: string | null | undefined, voiesBdpm = ''): Forme {
  const n: FormeNorm = normaliserForme((brut ?? '').replace(/\([a-z]{1,3}\)/gi, ' '))
  const f = foldNom(n.fr)
  let voie: string = n.voie
  if (voie === 'autre' && voiesBdpm) {
    const v = foldNom(voiesBdpm)
    voie = /veineuse|musculaire|sous cutanee/.test(v) ? 'injectable' : v === 'cutanee' ? 'cutanee' : v === 'ophtalmique' ? 'ophtalmique'
      : v === 'auriculaire' ? 'auriculaire' : v === 'nasale' ? 'nasale' : v === 'inhalee' ? 'inhalee' : v === 'vaginale' ? 'vaginale' : v === 'rectale' ? 'rectale' : voie
  }
  const liberation = /liberation prolongee/.test(f) ? 'lp' : /liberation modifiee/.test(f) ? 'lm' : /gastro/.test(f) ? 'gr' : ''
  const mode = f.match(/orodispersible|dispersible|effervescent|sublingual|croquer|sucer/)?.[0] ?? ''
  let genre = /^capsule molle/.test(f) ? 'capsule molle' : /^capsule/.test(f) ? 'gelule' : /^lyophilisat/.test(f) ? 'poudre' : f.split(' ')[0]
  if (voie === 'ophtalmique' && /^(solution|suspension|gouttes|collyre)$/.test(genre)) genre = 'collyre'
  // routes parentérales : celles que la forme écrit, ou la colonne « voies » de la BDPM
  const texte = foldNom(`${brut ?? ''} ${voiesBdpm}`)
  const voies = voie !== 'injectable' ? [] : ([['iv', /\bi ?v\b|veineu/], ['im', /\bi ?m\b|musculaire/], ['sc', /\bs ?c\b|sous cutane/]] as const)
    .filter(([, re]) => re.test(texte)).map(([k]) => k)
  return { voie, liberation, genre: `${genre} ${mode}`.trim(), voies, connue: n.reconnu && voie !== 'autre' }
}

// ─── Sources ─────────────────────────────────────────────────────────────────

export type Produit = {
  source: 'ansm' | 'ema'
  /** code CIS (BDPM) ou numéro EMA */
  id: string
  nom: string
  marque: string
  labo: string
  url: string
  page: string
  comp: Substance[]
  forme: Forme | null
  /** écritures possibles du dosage : en base, en sel, et celle du titre (« GLUCOPHAGE 850 mg » = 663 mg de metformine base) */
  doses: Dose[]
  /** clé guide-core du dosage écrit dans le titre */
  cleTitre: string
  commercialise: boolean
  princeps: boolean
  parallele: boolean
  atc: string | null
}

type Teneur = { dosage: string; ref: string }
const lignes = (texte: string) => texte.split(/\r?\n/).filter(l => l.trim()).map(l => l.split('\t').map(c => c.trim()))

type MedicamentEma = { category?: string; name_of_medicine?: string; ema_product_number?: string; medicine_status?: string; atc_code_human?: string; marketing_authorisation_developer_applicant_holder?: string; medicine_url?: string }
type DocumentEma = { type?: string; ema_product_number?: string; translations?: Record<string, string> | unknown }
export type RcpEma = { numero: string; nom: string; labo: string; url: string; page: string; atc: string | null }

/** Médicaments humains autorisés dont l'information produit existe en français. */
export function lireEma(medicaments: MedicamentEma[], documents: DocumentEma[]): RcpEma[] {
  const fr = new Map<string, string>()
  for (const d of documents) {
    const url = (d.translations as Record<string, string> | undefined)?.fr
    if (d.type !== 'product-information' || !d.ema_product_number || !url) continue
    if (/^https:\/\/www\.ema\.europa\.eu\//.test(url)) fr.set(d.ema_product_number, url)
  }
  const out: RcpEma[] = []
  for (const m of medicaments) {
    const url = m.ema_product_number && fr.get(m.ema_product_number)
    if (m.category !== 'Human' || m.medicine_status !== 'Authorised' || !url) continue
    out.push({
      numero: m.ema_product_number!, nom: (m.name_of_medicine ?? '').replace(/\s*\((?:previously|ex)\b.*$/i, '').trim(), url,
      labo: m.marketing_authorisation_developer_applicant_holder ?? '', page: m.medicine_url ?? '',
      atc: /^[A-Z]\d{2}[A-Z]{2}\d{2}$/.test(m.atc_code_human ?? '') ? m.atc_code_human! : null,
    })
  }
  return out
}

const SANS_TENEUR: Teneur = { dosage: '', ref: '' }
/** Nom de marque : le titre jusqu'au premier dosage ou à la virgule. */
const marqueDe = (nom: string) => nom.split(',')[0].replace(/\s+\d.*$/, '').trim()

/**
 * Spécialités BDPM exploitables. Un produit à AMM européenne n'a pas de RCP sur la BDPM, qui renvoie au PDF de l'EMA :
 * on prend directement ce PDF, et la composition en français de la BDPM sert au rapprochement.
 */
export function lireBdpm(specialites: string, compositions: string, generiques: string, ema: RcpEma[]): { produits: Produit[]; centralisesSansPdf: number } {
  const compo = new Map<string, Map<string, { sa: string[]; ft: string[]; doseSa: Teneur | null; doseFt: Teneur | null }>>()
  for (const [cis, , , nom, dosage, ref, nature, liaison] of lignes(compositions)) {
    if (!nom) continue
    const parCis = compo.get(cis) ?? compo.set(cis, new Map()).get(cis)!
    const c = parCis.get(liaison) ?? parCis.set(liaison, { sa: [], ft: [], doseSa: null, doseFt: null }).get(liaison)!
    c[nature === 'FT' ? 'ft' : 'sa'].push(nom)
    if (dosage) c[nature === 'FT' ? 'doseFt' : 'doseSa'] ??= { dosage, ref }
  }
  const princeps = new Set(lignes(generiques).filter(l => l[3] === '0').map(l => l[2]))
  const emaParNom = new Map(ema.map(e => [foldNom(e.nom), e]))
  const trouverEma = (nom: string): RcpEma | null => {
    const m = foldNom(nom).split(' ')
    for (let n = m.length; n > 0; n--) { const e = emaParNom.get(m.slice(0, n).join(' ')); if (e) return e }
    return null
  }
  const produits: Produit[] = []
  let centralisesSansPdf = 0
  for (const [cis, nom, forme, voies, statut, procedure, commercialisation, , , , titulaire] of lignes(specialites)) {
    if (!/^\d{8}$/.test(cis) || statut !== 'Autorisation active' || /^Enreg/i.test(procedure ?? '')) continue
    const comps = [...(compo.get(cis)?.values() ?? [])]
    const subst = new Map<string, Substance>()
    for (const c of comps) {
      // « calcium élément » (fraction) : la substance est le sel, « carbonate de calcium »
      const s = lireSubstance(c.ft.find(n => !/[ée]l[ée]ment/i.test(n)) ?? c.sa[0] ?? c.ft[0])
      if (!s) continue
      for (const n of [...c.sa, ...c.ft]) for (const sel of lireSubstance(n)?.sels ?? []) s.sels.add(sel)
      subst.set(s.cle, s)
    }
    if (!subst.size) continue
    const centralise = /centralis/i.test(procedure) && !/d[ée]centralis/i.test(procedure)
    const e = centralise ? trouverEma(nom) : null
    if (centralise && !e) { centralisesSansPdf++; continue }
    const cleTitre = cleDuTitre(nom, subst.size)
    const doses = subst.size !== comps.length ? [] : [
      doseBdpm(comps.map(c => c.doseFt ?? c.doseSa ?? SANS_TENEUR)), doseBdpm(comps.map(c => c.doseSa ?? c.doseFt ?? SANS_TENEUR)),
      cleTitre ? doseDeCle(cleTitre) : null,
    ].filter((d): d is Dose => !!d)
    produits.push({
      source: e ? 'ema' : 'ansm', id: e ? e.numero : cis, nom: e ? e.nom : nom, marque: e ? e.nom : marqueDe(nom), labo: titulaire ?? '',
      url: e ? e.url : lienBdpm(cis), page: e ? e.page : `${BDPM}/medicament/${cis}/extrait`,
      comp: [...subst.values()].sort((a, b) => (a.cle < b.cle ? -1 : 1)),
      forme: lireForme(forme, voies), doses, cleTitre,
      commercialise: commercialisation === 'Commercialisée', princeps: princeps.has(cis), parallele: /parall/i.test(procedure), atc: e?.atc ?? null,
    })
  }
  return { produits, centralisesSansPdf }
}

// ─── Rapprochement ───────────────────────────────────────────────────────────

export type FicheNom = { id: string; n_enreg: string; code: string; dci: string; nom_marque: string; forme: string; dosage: string; labo: string; code_atc: string | null; anpp: boolean }
export type Statut = 'auto' | 'probable' | 'substance_seule' | 'aucune'
export type Resultat = { fiche: FicheNom; statut: Statut; produit: Produit | null; dosage: Accord | ''; remarques: string[]; autres: number }

export type IndexSources = { parComp: Map<string, Produit[]>; parAtc: Map<string, RcpEma[]>; cles: string[]; connues: Set<string> }

export function indexer(produits: Produit[], ema: RcpEma[]): IndexSources {
  const parComp = new Map<string, Produit[]>()
  const connues = new Set<string>()
  for (const p of produits) {
    const k = cleComp(p.comp)
    parComp.has(k) ? parComp.get(k)!.push(p) : parComp.set(k, [p])
    for (const s of p.comp) connues.add(s.cle)
  }
  const parAtc = new Map<string, RcpEma[]>()
  for (const e of ema) if (e.atc) parAtc.has(e.atc) ? parAtc.get(e.atc)!.push(e) : parAtc.set(e.atc, [e])
  return { parComp, parAtc, cles: [...connues], connues }
}

/**
 * Faute de frappe : une seule substance connue à une lettre près (deux si le nom est long).
 * Jamais pour un nom déjà connu : « prednisone » n'est pas une faute de « prednisolone ».
 */
function corriger(cle: string, idx: IndexSources): string | null {
  if (idx.connues.has(cle)) return cle
  if (cle.length < 7) return null
  const max = cle.length >= 12 ? 2 : 1
  const proches = idx.cles.filter(k => k[0] === cle[0] && distance(cle, k, max) <= max)
  return proches.length === 1 ? proches[0] : null
}

const volume = (cle: string) => parseFloat(cle.match(/\/([\d.]+)ml$/)?.[1] ?? '0')

type Evaluation = { p: Produit; auto: boolean; dose: Accord; remarques: string[]; note: number }

function evaluer(p: Produit, f: { comp: Substance[]; forme: Forme; dose: Dose | null; cle: string; marque: string }): Evaluation | null {
  const g = p.forme!
  if (f.forme.connue && g.connue && (g.voie !== f.forme.voie || g.liberation !== f.forme.liberation)) return null
  const remarques: string[] = []
  const formeSure = f.forme.connue && g.connue
  if (!formeSure) remarques.push('forme non reconnue')
  const memeGenre = g.genre === f.forme.genre
  if (formeSure && !memeGenre) remarques.push('forme proche')
  const memesVoies = !g.voies.length || !f.forme.voies.length || f.forme.voies.some(v => g.voies.includes(v))
  if (!memesVoies) remarques.push('voie injectable différente')
  const sels = f.comp.every(s => selsCompatibles(s.sels, p.comp.find(x => x.cle === s.cle)?.sels ?? new Set()))
  if (!sels) remarques.push('sel ou ester différent, ou précisé d\'un seul côté')
  const dose = comparerDoses(f.dose, p.doses)
  if (dose === 'different') remarques.push('dosage différent')
  if (dose === 'inconnu') remarques.push('dosage non comparable')
  // une seringue de 0,4 ml n'est pas celle de 0,2 ml, même à concentration égale
  const [va, vb] = [volume(f.cle), volume(p.cleTitre)]
  const memeVolume = g.voie !== 'injectable' || dose !== 'egal' || !va || !vb || va === 1 || vb === 1 || va === vb
  if (!memeVolume) remarques.push('volume différent')
  const auto = memeVolume && formeSure && memeGenre && memesVoies && sels && dose === 'egal'
  const marque = foldNom(p.marque)
  const memeMarque = !!marque && (f.marque === marque || f.marque.startsWith(marque + ' '))
  const note = (auto ? 1000 : 0) + (dose === 'egal' ? 200 : dose === 'inconnu' ? 60 : 0) + (sels ? 100 : 0) + (memesVoies ? 80 : 0) + (memeGenre ? 50 : 0)
    + (memeMarque ? 40 : 0) + (f.cle && f.cle === p.cleTitre ? 15 : 0) + (p.commercialise ? 20 : 0) + (p.princeps ? 10 : 0) - (p.parallele ? 30 : 0)
  return { p, auto, dose, remarques, note }
}

export function rapprocher(fiche: FicheNom, idx: IndexSources): Resultat {
  const vide = (statut: Statut, remarques: string[] = []): Resultat => ({ fiche, statut, produit: null, dosage: '', remarques, autres: 0 })
  let comp = lireDci(fiche.dci)
  if (!comp.length) return vide('aucune', ['DCI vide'])
  const remarquesDci: string[] = []
  let cands = idx.parComp.get(cleComp(comp))
  if (!cands) {
    const corr = comp.map(s => corriger(s.cle, idx))
    if (corr.every(Boolean)) {
      const essai = comp.map((s, i) => ({ ...s, cle: corr[i]! })).sort((a, b) => (a.cle < b.cle ? -1 : 1))
      cands = idx.parComp.get(cleComp(essai))
      if (cands) { remarquesDci.push(`graphie proche : ${cleComp(essai)}`); comp = essai }
    }
  }
  if (cands) {
    const ctx = { comp, forme: lireForme(fiche.forme), dose: doseFiche(fiche.dosage, comp.length), cle: normaliserDosage(fiche.dosage, comp.length).cle, marque: foldNom(fiche.nom_marque) }
    const ev = cands.map(p => evaluer(p, ctx)).filter((e): e is Evaluation => !!e)
      .sort((a, b) => b.note - a.note || (a.p.id < b.p.id ? -1 : a.p.id > b.p.id ? 1 : 0))
    if (!ev.length) return vide('substance_seule', [...remarquesDci, 'autre voie ou autre libération dans les sources'])
    const best = ev[0]
    return {
      fiche, statut: best.auto && !remarquesDci.length ? 'auto' : 'probable', produit: best.p, dosage: best.dose,
      remarques: [...remarquesDci, ...best.remarques], autres: new Set(ev.map(e => e.p.url)).size - 1,
    }
  }
  // Produit européen absent de la BDPM : seul le code ATC relie la DCI française au nom anglais de l'EMA
  const atc = fiche.code_atc ? idx.parAtc.get(fiche.code_atc) : undefined
  if (atc?.length) {
    const marque = foldNom(fiche.nom_marque)
    const e = [...atc].sort((a, b) => Number(foldNom(b.nom) === marque) - Number(foldNom(a.nom) === marque) || (a.numero < b.numero ? -1 : 1))[0]
    const produit: Produit = { source: 'ema', id: e.numero, nom: e.nom, marque: e.nom, labo: e.labo, url: e.url, page: e.page, comp: [], forme: null, doses: [], cleTitre: '', commercialise: true, princeps: false, parallele: false, atc: e.atc }
    return { fiche, statut: 'probable', produit, dosage: 'inconnu', remarques: ['relié par le code ATC seul : substance, forme et dosage à vérifier'], autres: atc.length - 1 }
  }
  return vide(comp.some(s => idx.connues.has(s.cle)) ? 'substance_seule' : 'aucune', comp.some(s => idx.connues.has(s.cle)) ? ['association absente des sources'] : [])
}
