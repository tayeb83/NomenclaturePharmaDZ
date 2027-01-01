/**
 * DwaDZ — Moteur de la recherche libre. Sans dépendance serveur : testable seul (tests/search/temoins.test.ts).
 *
 * La nomenclature entière tient en mémoire (lib/recherche-index.ts la charge). Une requête passe par :
 *  1. la traduction de l'arabe par dictionnaire, puis la séparation nom / dosage / forme / « sans X » ;
 *  2. la recherche de CHAQUE mot du nom, du plus sûr au moins sûr : écrit tel quel, synonyme relu, faute corrigée ;
 *  3. le classement, puis le dosage et la forme qui précisent.
 *
 * Règle de prudence : un mot introuvable n'est jamais remplacé en silence. « insuline glargine » absente ne rend pas
 * une autre insuline : la liste est vide, `introuvable` dit quel mot manque et `proches` propose des noms à part.
 */

import { WORD_OVERRIDES } from './arabize.ts'
import { decouperRequete, preciser, type RequeteDecoupee } from './recherche-mots.ts'
import { foldPhonetic, foldSkeleton, hasArabic } from './search-normalize.ts'

export type LigneIndex = {
  source: 'enregistrement' | 'retrait' | 'non_renouvele'
  id: number
  n_enreg: string | null
  dci: string | null
  nom_marque: string | null
  forme: string | null
  dosage: string | null
  labo: string | null
  pays?: string | null
  type_prod?: string | null
  statut?: string | null
  annee?: number | null
  motif_retrait?: string | null
  code_atc?: string | null
}
export type Synonyme = { term: string; target: string }

type Doc<T> = { l: T; marque: string[]; dci: string[]; labo: string[]; texte: string; enreg: string; nb: number; cle: string }
type Champs = { marque: number; dci: number; labo: number }
export type IndexRecherche<T extends LigneIndex = LigneIndex> = {
  docs: Doc<T>[]
  /** mot → nombre de fiches où il figure, par champ */
  vocab: Map<string, Champs>
  phon: Map<string, string[]>
  /** mots des marques et des DCI, avec leur clé phonétique et leur squelette */
  noms: { mot: string; phon: string; squel: string }[]
  /** marques et DCI entières : « EAU POUR PREPARATION INJECTABLE » est un nom, pas une forme */
  entiers: Set<string>
  synonymes: Map<string, Synonyme>
  arabe: Map<string, string>
  /** clés phonétiques de noms réels absents de la nomenclature : jamais « corrigés » vers un autre médicament */
  connus: Set<string>
}

export type Correction = { de: string; vers: string[]; par: 'synonyme' | 'orthographe' | 'arabe' }
export type Compris = { mots: string[]; dosage: string | null; forme: string | null; sans: string[]; sansIgnore: string[] }
export type ReponseMoteur<T> = {
  lignes: T[]
  /** faux dès qu'un mot a été corrigé, qu'un dosage / une forme n'a pas été trouvé ou qu'un « sans … » n'a pas pu être vérifié */
  exact: boolean
  synonyme: Synonyme | null
  corrections: Correction[]
  compris: Compris
  introuvable: string[]
  proches: string[]
}
export type OptionsMoteur = { scope?: string; labo?: string; substance?: string; actifs?: boolean; nomSeul?: boolean; garder?: (l: LigneIndex) => boolean }

const plier = (s: string | null | undefined) => (s ?? '').toLowerCase().replace(/œ/g, 'oe').normalize('NFD').replace(/\p{Diacritic}/gu, '')
/** « sulfate d'abacavir » : l'élision n'est pas un mot. */
const motsDe = (s: string | null | undefined) => plier(s).replace(/(?<![a-z0-9])[dl]['’]/g, ' ').split(/[^a-z0-9]+/).filter(Boolean)
const compact = (s: string | null | undefined) => plier(s).replace(/[^a-z0-9]+/g, '')
/** Mots d'une DCI qui ne nomment pas la substance : ils ne servent ni aux corrections ni aux noms proches. */
const VIDES_DCI = new Set('de du des la le les et en ou sous forme exprime exprimee expirime pour sel acide base element anhydre monohydrate dihydrate trihydrate hydrate chlorhydrate sulfate maleate sodique sodium potassique potassium calcique calcium phosphate acetate fumarate mesilate besilate tartrate succinate citrate bromhydrate'.split(' '))
/** Mots de conversation : ils comptent s'ils figurent dans une fiche, sinon ils sont ignorés. */
const FACULTATIFS = new Set(('medicament medicaments medoc prix ppa cout tarif acheter achat pharmacie boite boites generique generiques notice posologie dose dosage '
  + 'rcp traitement contre avec chez enfant enfants adulte adultes bebe nourrisson nourrissons homme femme algerie algerien disponible disponibilite equivalent equivalents marque labo laboratoire '
  + 'ge mg ml g ui comment quel quelle est ce que un une').split(' '))

/** Marques réelles, absentes de la nomenclature, qu'une faute de frappe rapprocherait d'un tout autre médicament. */
const MARQUES_ABSENTES = ['heptamyl', 'euphon', 'histoacryl']

// ─── Arabe ───────────────────────────────────────────────────

/** Une seule graphie pour les variantes courantes : diacritiques, hamza, ta marbouta, ya. */
const plierArabe = (s: string) => s.replace(/[\u064B-\u0652\u0670\u0640]/g, '').replace(/[أإآٱ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/ؤ/g, 'و').replace(/ئ/g, 'ي')
/** Termes de forme, d'unité et de conversation. Relisible à la main. */
const TERMES_ARABES: Record<string, string> = {
  'ملغ': 'mg', 'مغ': 'mg', 'ملغم': 'mg', 'غ': 'g', 'غرام': 'g', 'مل': 'ml', 'وحدة': 'ui',
  'شراب': 'sirop', 'قرص': 'comprime', 'اقراص': 'comprime', 'حبة': 'comprime', 'حبوب': 'comprime', 'كبسولة': 'gelule', 'كبسولات': 'gelule',
  'مرهم': 'pommade', 'كريم': 'creme', 'محلول': 'solution', 'معلق': 'suspension', 'تحاميل': 'suppositoire', 'تحميلة': 'suppositoire', 'حقن': 'injectable', 'حقنة': 'injectable',
  'دواء': 'medicament', 'ادوية': 'medicament', 'سعر': 'prix', 'ثمن': 'prix', 'اطفال': 'enfant', 'للاطفال': 'enfant', 'بدون': 'sans',
}
const chiffres = (s: string) => s.replace(/[٠-٩]/g, c => String(c.charCodeAt(0) - 0x660)).replace(/٫/g, '.')

const RANG_SOURCE = { enregistrement: 0, retrait: 1, non_renouvele: 2 }
const { compare } = new Intl.Collator('fr', { sensitivity: 'base', numeric: true })
/** Enregistrés d'abord, puis marque et dosage. L'index est rangé dans cet ordre : une recherche n'a plus qu'à classer par note. */
const parNom = (a: LigneIndex, b: LigneIndex) => RANG_SOURCE[a.source] - RANG_SOURCE[b.source]
  || compare(a.nom_marque ?? '', b.nom_marque ?? '') || compare(a.dosage ?? '', b.dosage ?? '') || a.id - b.id

// ─── Index ───────────────────────────────────────────────────

/** `substances` : DCI de la classification ATC, présentes ou non dans la nomenclature. */
export function construireIndexRecherche<T extends LigneIndex>(lignes: T[], synonymes: Synonyme[] = [], substances: string[] = []): IndexRecherche<T> {
  const vocab = new Map<string, Champs>()
  const vu = new Set<string>()
  const entiers = new Set<string>()
  const docs: Doc<T>[] = []
  for (const l of [...lignes].sort(parNom)) {
    const cle = `${l.source}-${l.id}`
    if (vu.has(cle)) continue
    vu.add(cle)
    const d: Doc<T> = {
      l, cle, marque: motsDe(l.nom_marque), dci: motsDe(l.dci), labo: motsDe(l.labo), enreg: compact(l.n_enreg),
      nb: (l.dci ?? '').split(/[/+]/).length,
      texte: plier([l.n_enreg, l.dci, l.nom_marque, l.forme, l.dosage, l.labo, l.pays, l.type_prod, l.statut, l.annee, l.motif_retrait, l.code_atc].filter(x => x != null && x !== '').join(' ')).replace(/\s+/g, ' '),
    }
    docs.push(d)
    entiers.add(d.marque.join(' ')).add(d.dci.join(' '))
    for (const champ of ['marque', 'dci', 'labo'] as const) for (const m of new Set(d[champ])) {
      let v = vocab.get(m)
      if (!v) vocab.set(m, (v = { marque: 0, dci: 0, labo: 0 }))
      v[champ]++
    }
  }
  const noms: IndexRecherche['noms'] = []
  const phon = new Map<string, string[]>()
  for (const [mot, v] of vocab) {
    if (mot.length < 3 || /^\d/.test(mot) || !(v.marque || v.dci) || VIDES_DCI.has(mot)) continue
    const p = foldPhonetic(mot)
    noms.push({ mot, phon: p, squel: foldSkeleton(mot) })
    phon.set(p, [...(phon.get(p) ?? []), mot])
  }
  const arabe = new Map<string, string>()
  for (const [latin, ar] of Object.entries(WORD_OVERRIDES)) if (ar.length > 2) arabe.set(plierArabe(ar), latin)
  for (const [ar, latin] of Object.entries(TERMES_ARABES)) arabe.set(plierArabe(ar), latin)
  const syn = new Map<string, Synonyme>()
  for (const s of synonymes) syn.set(hasArabic(s.term) ? plierArabe(s.term) : compact(s.term), s)
  const connus = new Set([...substances, ...MARQUES_ABSENTES].map(s => motsDe(s)).filter(m => m.length === 1 && m[0].length >= 4).map(m => foldPhonetic(m[0])))
  return { docs, vocab, phon, noms, entiers, synonymes: syn, arabe, connus }
}

// ─── Mots proches ────────────────────────────────────────────

/** Distance d'édition plafonnée ; deux lettres voisines inversées comptent pour une faute. */
function ecart(a: string, b: string, max: number): number {
  if (Math.abs(a.length - b.length) > max) return max + 1
  let avant: number[] = []
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i)
  for (let i = 1; i <= a.length; i++) {
    const cur = [i]
    let min = i
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) cur[j] = Math.min(cur[j], avant[j - 2] + 1)
      if (cur[j] < min) min = cur[j]
    }
    if (min > max) return max + 1
    avant = prev
    prev = cur
  }
  return prev[b.length]
}

const tolerance = (n: number) => (n >= 9 ? 2 : n >= 5 ? 1 : 0)

/** Clavier QWERTY pris pour un AZERTY, ou l'inverse : « simexqne » → « simexane ». */
const CLAVIER: Record<string, string> = { a: 'q', q: 'a', z: 'w', w: 'z' }
const autreClavier = (mot: string) => mot.replace(/[aqzw]/g, c => CLAVIER[c])

/** Le nom que la saisie écrit autrement, du plus sûr au moins sûr. Tous les ex æquo : choisir serait deviner. */
function corriger(idx: IndexRecherche, mot: string): string[] {
  const p = foldPhonetic(mot)
  if (mot.length >= 4 && idx.phon.has(p)) return idx.phon.get(p)!
  // « valaciclovir » n'est pas un « valganciclovir » mal écrit. Seule une variante d'écriture de la même DCI passe (« chlorthalidone »).
  if (idx.connus.has(p)) return aUneFautePres(idx, mot, p, 1).filter(m => idx.vocab.get(m)!.dci && !idx.connus.has(foldPhonetic(m)))
  const autre = autreClavier(mot)
  if (mot.length >= 5 && autre !== mot) { const x = idx.phon.get(foldPhonetic(autre)); if (x) return x }
  // début d'un nom écrit à l'oreille (« dexaametha ») : plus sûr qu'un autre nom à deux fautes près
  if (p.length >= 6) { const debuts = idx.noms.filter(n => n.phon.startsWith(p)); if (debuts.length) return debuts.map(n => n.mot) }
  const proches = aUneFautePres(idx, mot, p)
  return proches.length || autre === mot ? proches : aUneFautePres(idx, autre, foldPhonetic(autre))
}

/** Mots de la nomenclature à une faute près (deux pour un nom long). */
function aUneFautePres(idx: IndexRecherche, mot: string, p: string, plafond = 2): string[] {
  const max = Math.min(tolerance(mot.length), plafond)
  if (!max) return []
  let mieux = max + 1
  let out: string[] = []
  for (const n of idx.noms) {
    const d = Math.min(ecart(mot, n.mot, max), p.length >= 5 ? ecart(p, n.phon, max) : max + 1)
    if (d > max || d > mieux) continue
    if (d < mieux) { mieux = d; out = [] }
    out.push(n.mot)
  }
  return out
}

/** Nom arabisé hors dictionnaire : même squelette de consonnes, puis la prononciation la plus proche. */
function lireArabe(idx: IndexRecherche, mot: string): string[] {
  const squel = foldSkeleton(mot)
  const p = foldPhonetic(mot)
  if (squel.length < 2) return []
  const voyelle = (s: string) => /^[aeiou]/.test(s)
  const memes = idx.noms.filter(n => n.squel === squel && voyelle(n.phon) === voyelle(p))
  const cands = memes.length ? memes : squel.length >= 3 ? idx.noms.filter(n => n.squel.startsWith(squel) && voyelle(n.phon) === voyelle(p)) : []
  if (!cands.length) return []
  const notes = cands.map(n => ({ mot: n.mot, d: ecart(p, n.phon, 12) }))
  const min = Math.min(...notes.map(n => n.d))
  return notes.filter(n => n.d === min).map(n => n.mot)
}

const trigrammes = (s: string) => { const t = `  ${s} `; return new Set(Array.from({ length: t.length - 2 }, (_, i) => t.slice(i, i + 3))) }
function ressemblance(a: Set<string>, b: Set<string>): number {
  let n = 0
  for (const x of a) if (b.has(x)) n++
  return n / (a.size + b.size - n)
}

// ─── Recherche ───────────────────────────────────────────────

/** Un mot demandé et ses écritures acceptées ; `sur` : le mot est écrit tel quel dans la nomenclature. */
type Mot = { brut: string; formes: string[]; groupe: string[] | null; sur: boolean; facultatif: boolean }

/** Où et comment la fiche contient le mot : 0 = pas du tout. */
function note(d: Doc<LigneIndex>, mot: string, estDci: boolean): number {
  if (d.dci.includes(mot)) return 90
  if (d.marque.includes(mot)) return estDci ? 90 : 100
  if (mot.length >= 2) {
    if (d.marque.some(m => m.startsWith(mot))) return 80
    if (d.dci.some(m => m.startsWith(mot))) return 70
  }
  if (d.labo.includes(mot)) return 60
  if (mot.length >= 2 && d.labo.some(m => m.startsWith(mot))) return 50
  if (mot.length < 3) return 0
  // au milieu d'un nom (« codoliprane »), puis dans le reste de la fiche (forme, pays, motif de retrait…)
  if (d.marque.some(m => m.includes(mot))) return 40
  return d.texte.includes(mot) ? 20 : 0
}

/** Lignes dont la marque ou la DCI contient chaque mot de `cible`, en entier : ce que vaut un synonyme vers cette cible. */
export function lignesDeCible<T extends LigneIndex>(idx: IndexRecherche<T>, cible: string): T[] {
  const mots = motsDe(cible)
  return mots.length ? idx.docs.filter(d => mots.every(m => d.dci.includes(m) || d.marque.includes(m))).map(d => d.l) : []
}

export function rechercher<T extends LigneIndex>(idx: IndexRecherche<T>, requete: string, options: OptionsMoteur = {}): ReponseMoteur<T> {
  const compris: Compris = { mots: [], dosage: null, forme: null, sans: [], sansIgnore: [] }
  const corrections: Correction[] = []
  let synonyme: Synonyme | null = null
  const rep = (lignes: Doc<T>[], exact: boolean, plus: Partial<ReponseMoteur<T>> = {}): ReponseMoteur<T> =>
    ({ lignes: lignes.map(d => d.l), exact, synonyme, corrections, compris, introuvable: [], proches: [], ...plus })

  const labo = plier(options.labo).trim()
  const substance = plier(options.substance).trim()
  const portee = options.actifs ? 'enregistrement' : options.scope ?? 'all'
  const permis = (d: Doc<T>) => (portee === 'all' || !(portee in RANG_SOURCE) || d.l.source === portee)
    && (!labo || plier(d.l.labo).includes(labo)) && (!substance || plier(d.l.dci).includes(substance)) && (!options.garder || options.garder(d.l))
  const docs = idx.docs.filter(permis)
  let q = chiffres(requete).replace(/\s+/g, ' ').trim()
  if (!q) return rep(docs, true)

  // Code ATC (« C10AA05 », « C10AA ») et numéro d'enregistrement : identifiants, comparés tels quels
  if (/^[a-z]\d\d(?:[a-z](?:[a-z](?:\d\d)?)?)?$/i.test(q) && !idx.vocab.has(q.toLowerCase())) {
    const parAtc = docs.filter(d => plier(d.l.code_atc).startsWith(q.toLowerCase()))
    if (parAtc.length) return rep(parAtc, true)
  }
  const cherche = compact(q)
  if (/\d/.test(q) && /^[\da-z\s/.-]+$/i.test(q) && /^\d/.test(q) && cherche.length >= 5) {
    const parNumero = docs.filter(d => d.enreg.includes(cherche))
    if (parNumero.length) return rep(parNumero.sort((a, b) => Number(b.enreg === cherche) - Number(a.enreg === cherche)), true)
  }

  // Arabe : dictionnaire d'abord ; ce qu'il ne connaît pas est rapproché mot à mot par la prononciation
  const luArabe = new Map<string, string[]>()
  if (hasArabic(q)) {
    // une marque présente l'emporte sur son synonyme : « دوليبران » montre d'abord Doliprane
    const marqueLue = (brut: string) => {
      const lus = lireArabe(idx, brut).filter(m => { const v = idx.vocab.get(m)!; return v.marque && !v.dci && foldSkeleton(m) === foldSkeleton(brut) && ecart(foldPhonetic(brut), foldPhonetic(m), 1) <= 1 })
      return foldSkeleton(brut).length >= 4 && lus.length === 1 ? lus[0] : null
    }
    const entier = marqueLue(q) ? undefined : idx.synonymes.get(plierArabe(q))
    if (entier) { synonyme = entier; q = entier.target } else {
      q = q.replace(/(\d)(?=[؀-ۿ])/g, '$1 ').split(/[\s،,]+/).map(brut => {
        const m = plierArabe(brut)
        if (!hasArabic(m)) return brut
        const connu = idx.arabe.get(m) ?? (m.startsWith('ال') ? idx.arabe.get(m.slice(2)) : undefined)
        if (connu) return connu
        const marque = marqueLue(brut)
        if (marque) return marque
        const syn = idx.synonymes.get(m)
        if (syn) { synonyme ??= syn; return syn.target }
        const lus = lireArabe(idx, brut)
        if (!lus.length) return brut
        luArabe.set(lus[0], lus)
        corrections.push({ de: brut, vers: lus, par: 'arabe' })
        return lus[0]
      }).join(' ')
    }
  }
  // Même confusion de clavier : la touche M y donne une virgule (« sie,xqne »)
  q = q.replace(/\p{L}+(?:,\p{L}+)+/gu, tout => {
    const colle = compact(tout.replace(/,/g, 'm'))
    return /[qw]/.test(colle) && motsDe(tout).some(m => !idx.vocab.has(m)) && corriger(idx, colle).length ? colle : tout
  })
  const pliee = plier(q).replace(/\s+/g, ' ')

  // « paracetamol sans codeine » : exclusion, sauf si la nomenclature écrit elle-même « sans … »
  const sans: string[] = []
  q = q.replace(/(?:^|\s)sans\s+([\p{L}\d-]{3,})/giu, (tout, mot: string) => {
    const m = compact(mot)
    if (idx.docs.some(d => d.texte.includes(`sans ${plier(mot)}`))) return tout
    const vers = idx.vocab.get(m)?.dci ? [m] : corriger(idx, m).filter(x => idx.vocab.get(x)!.dci)
    // excipient, additif… : la nomenclature ne le dit pas, le visiteur doit savoir que ce n'est pas vérifié
    if (!vers.length) { compris.sansIgnore.push(mot); return ' ' }
    sans.push(...vers)
    return ' '
  })
  compris.sans = sans
  const exclu = (d: Doc<T>) => sans.some(s => d.dci.includes(s))

  q = q.replace(/([\p{L}]{3,})(\d+(?:[.,]\d+)?\s*(?:mg|g|ml|ui|%))(?![\p{L}])/giu, '$1 $2').trim() // « tahor20mg »
  const nomSeul = options.nomSeul || idx.entiers.has(motsDe(q).join(' '))
  const decoupe: RequeteDecoupee = (nomSeul ? null : decouperRequete(q, true)) ?? { mots: q.split(' ').filter(Boolean), dosage: null, forme: null }
  compris.dosage = decoupe.dosage
  compris.forme = decoupe.forme

  // ── Chaque mot : tel quel, sinon synonyme relu, sinon faute corrigée ──
  const demandes = hasArabic(decoupe.mots.join('')) ? decoupe.mots.flatMap(m => (hasArabic(m) ? [m] : motsDe(m))) : decoupe.mots.flatMap(m => motsDe(m))
  const debute = (m: string) => { if (idx.vocab.has(m)) return true; if (m.length < 2) return false; for (const v of idx.vocab.keys()) if (v.startsWith(m)) return true; return false }
  const presents = (m: string) => debute(m) || (m.length >= 3 && idx.docs.some(d => d.texte.includes(m)))
  const parSynonyme = (s: Synonyme, brut: string): Mot => {
    synonyme ??= s
    if (!corrections.some(c => c.de === brut)) corrections.push({ de: brut, vers: [s.target], par: 'synonyme' })
    return { brut, formes: [], groupe: motsDe(s.target), sur: true, facultatif: false }
  }
  const lire = (m: string): Mot | null => {
    // une lettre isolée (« P. » de « PDRE. P. SUSP. ») ne nomme rien, sauf si un nom la porte (« vitamine C »)
    const facultatif = FACULTATIFS.has(m) || (m.length === 1 && !idx.vocab.has(m))
    if (luArabe.has(m)) return { brut: m, formes: luArabe.get(m)!, groupe: null, sur: true, facultatif: false }
    if (debute(m) || facultatif) return { brut: m, formes: [m], groupe: null, sur: true, facultatif }
    const syn = idx.synonymes.get(m)
    if (syn) return parSynonyme(syn, m)
    if (presents(m)) return { brut: m, formes: [m], groupe: null, sur: true, facultatif }
    const vers = corriger(idx, m)
    if (vers.length) { corrections.push({ de: m, vers, par: 'orthographe' }); return { brut: m, formes: vers, groupe: null, sur: false, facultatif } }
    // faute dans un nom connu des seuls synonymes
    const max = idx.connus.has(foldPhonetic(m)) ? 0 : tolerance(m.length)
    if (max) for (const [k, s] of idx.synonymes) if (!hasArabic(k) && ecart(m, k, max) <= max) return { ...parSynonyme(s, m), sur: false }
    return null
  }

  const mots: Mot[] = []
  let introuvable: string[] = []
  // nom écrit en deux morceaux (« doli prane »), ou synonyme de plusieurs mots
  const colle = demandes.join('')
  const synEntier = demandes.length > 1 ? idx.synonymes.get(colle) : undefined
  if (synEntier && !idx.vocab.has(colle)) mots.push(parSynonyme(synEntier, demandes.join(' ')))
  else if (demandes.length > 1 && !demandes.every(presents) && idx.vocab.has(colle)) mots.push({ brut: colle, formes: [colle], groupe: null, sur: true, facultatif: false })
  else for (const m of demandes) { const x = lire(m); if (x) mots.push(x); else introuvable.push(m) }
  compris.mots = mots.filter(m => !m.facultatif || demandes.length === 1).map(m => (m.groupe ?? [m.formes[0]]).join(' '))

  const requis = mots.some(m => !m.facultatif) || introuvable.length ? mots.filter(m => !m.facultatif) : mots
  const estDci = new Map<string, boolean>()
  for (const m of mots) for (const f of m.groupe ?? m.formes) estDci.set(f, Boolean(idx.vocab.get(f)?.dci))
  const noter = (d: Doc<T>, m: Mot): number => {
    if (m.groupe) { let min = 100; for (const g of m.groupe) min = Math.min(min, d.dci.includes(g) || d.marque.includes(g) ? 90 : 0); return min }
    let max = 0
    for (const f of m.formes) max = Math.max(max, note(d, f, estDci.get(f)!))
    return max
  }

  /** La fiche contient la saisie telle quelle, ou tous ses mots : libellé recopié avec une forme non reconnue (« RÉSISTANT(E) »). */
  const motsSaisis = motsDe(pliee)
  const recopie = (d: Doc<T>) => {
    if (d.texte.includes(pliee)) return true
    if (motsSaisis.length < 3 || !motsSaisis.every(m => d.texte.includes(m))) return false
    const siens = new Set(motsDe(d.texte))
    return motsSaisis.every(m => siens.has(m))
  }

  const classes: { d: Doc<T>; s: number }[] = []
  const nomEntier = demandes.join(' ')
  if (!introuvable.length && (mots.length || decoupe.dosage || decoupe.forme)) for (const d of docs) {
    if (exclu(d)) continue
    let s = 0
    let ok = true
    for (const m of requis) { const n = noter(d, m); if (!n) { ok = false; break } s += n }
    if (!ok) continue
    s = requis.length ? s / requis.length : 0
    const marque = d.marque.join(' ')
    if (nomEntier && !estDci.get(nomEntier)) { if (marque === nomEntier) s += 30; else if (marque.startsWith(`${nomEntier} `)) s += 15 }
    for (const m of mots) if (m.facultatif && !requis.includes(m) && noter(d, m) >= 40) s += 3
    // la substance seule avant les associations
    if (requis.length && s >= 90 && requis.every(m => m.groupe || m.formes.some(f => estDci.get(f)))) s += d.nb <= requis.length ? 2 : 0
    classes.push({ d, s })
  }
  classes.sort((a, b) => b.s - a.s)

  // Un mot trouvé seulement au milieu d'un texte (forme, pays, motif) s'efface devant de vrais noms
  const vrais = classes.some(c => c.s >= 40) ? classes.filter(c => c.s >= 40 || requis.length > 1) : classes
  let trouves = vrais.map(c => c.d)
  let exact = !corrections.some(c => c.par === 'orthographe') && !(synonyme && corrections.length) && !compris.sansIgnore.length
  if (trouves.length && (decoupe.dosage || decoupe.forme)) {
    const parLigne = new Map(trouves.map(d => [d.l as LigneIndex, d]))
    const p = preciser(trouves.map(d => d.l), decoupe)
    // la phrase telle quelle dans la fiche l'emporte sur la lecture du dosage (« NOVOMIX 30 »)
    const phrase = trouves.filter(recopie)
    if (!p.exact && phrase.length) trouves = phrase
    else {
      exact &&= p.exact
      // sans nom, la demande n'est que « sirop 250 mg » : rien à montrer si elle n'est pas respectée
      trouves = !mots.length && !p.exact ? [] : p.lignes.map(l => parLigne.get(l)!)
      const deja = new Set(trouves)
      trouves.push(...phrase.filter(d => !deja.has(d)))
    }
  }
  if (!trouves.length && pliee.length >= 3 && !sans.length) {
    const phrase = docs.filter(recopie)
    if (phrase.length) return rep(phrase, true)
  }
  if (trouves.length) return rep(trouves, exact)

  // ── Rien : dire ce qui manque et proposer, à part, des noms proches ──
  const proches = new Map<string, number>()
  const tri = introuvable.filter(m => !hasArabic(m) && m.length >= 4).map(trigrammes)
  if (tri.length) for (const n of idx.noms) {
    const s = Math.max(...tri.map(t => ressemblance(t, trigrammes(n.mot))))
    if (s >= 0.4) proches.set(n.mot.toUpperCase(), s)
  }
  // Des mots connus, jamais réunis (« glutamate de calcium ») : le nom entier le plus ressemblant
  if (!introuvable.length && demandes.length > 1) {
    const t = trigrammes(nomEntier)
    for (const nom of idx.entiers) {
      const s = Math.abs(nom.length - nomEntier.length) <= 8 ? ressemblance(t, trigrammes(nom)) : 0
      if (s >= 0.5) proches.set(nom.toUpperCase(), s)
    }
  }
  if (requis.length) for (const d of docs) {
    const n = Math.min(...requis.map(m => noter(d, m)))
    const nom = (d.l.dci ?? '').trim().toUpperCase()
    if (n >= 70 && nom && !exclu(d)) proches.set(nom, Math.max(proches.get(nom) ?? 0, n / 1000))
  }
  return rep([], false, { introuvable, proches: [...proches].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 6).map(p => p[0]) })
}
