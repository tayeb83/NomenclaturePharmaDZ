/**
 * DwaDZ — Agent SEO : fonctions pures (sans base, sans réseau), partagées par
 * l'analyse (lib/seo-agent.ts), la rédaction (lib/seo-redaction.ts), les pages
 * (lib/seo-textes.ts) et l'admin. Tests : npm run test:seo
 */

export type PageGoogle = { chemin: string; clics: number; impressions: number; position: number }
export type TypeAction = 'ctr' | 'position'
export type Candidat = PageGoogle & { type: TypeAction; gain: number }
export type TextePage = { titre: string | null; description: string | null }

/** Actions en attente au maximum : au-delà, on ne propose rien de plus. */
export const MAX_EN_ATTENTE = 10
/** Une page traitée n'est pas reproposée avant ce délai : Google met des semaines à refléter un changement. */
export const REPOS_JOURS = 60
/** En dessous, le taux de clic d'une page n'est que du bruit. */
export const MIN_IMPRESSIONS = 50

// ─── Chemins ─────────────────────────────────────────────────

const hote = (h: string) => h.toLowerCase().replace(/^www\./, '')

/** Encodage unique d'un chemin, pour que l'URL de Google et l'URL canonique se comparent. */
export function normaliserChemin(pathname: string): string {
  const p = pathname.split('/').map(s => {
    try { return encodeURIComponent(decodeURIComponent(s)) } catch { return s }
  }).join('/')
  return p.length > 1 ? p.replace(/\/+$/, '') || '/' : '/'
}

/** URL absolue → chemin normalisé ; null si elle n'est pas une page de ce site. */
export function cheminDuSite(url: string, base: string): string | null {
  try {
    const u = new URL(url)
    if (!/^https?:$/.test(u.protocol) || hote(u.hostname) !== hote(new URL(base).hostname)) return null
    return normaliserChemin(u.pathname)
  } catch { return null }
}

export const cheminLisible = (chemin: string) => { try { return decodeURIComponent(chemin) } catch { return chemin } }
export const langueChemin = (chemin: string): 'fr' | 'ar' =>
  /^\/ar(\/|$)/.test(chemin) || /^\/articles\/.*-ar$/.test(chemin) ? 'ar' : 'fr'

const MEDICAMENT = /^(?:\/ar)?\/medicament\/[^/]+\/\d+/
/** Pages dont le titre et la description suivent seo_textes. Les autres se corrigent à la main. */
export const estModifiable = (chemin: string) =>
  MEDICAMENT.test(chemin) || /^\/(?:dci|marque|substitution|classes-therapeutiques|laboratoire|forme)\/[^/]+$/.test(chemin)

// ─── Choix des pages ─────────────────────────────────────────

/** Tranches de position (borne haute exclue) et taux de clic de repli, volontairement prudents. */
const TRANCHES = [{ max: 3, ctr: 0.15 }, { max: 5, ctr: 0.07 }, { max: 10, ctr: 0.028 }, { max: 20.0001, ctr: 0.008 }]
const tranche = (position: number) => TRANCHES.findIndex(t => position < t.max)

/** Taux de clic habituel du site par tranche ; repli si le site n'a pas assez de données dans la tranche. */
export function reperesCtr(pages: PageGoogle[]): number[] {
  return TRANCHES.map((t, i) => {
    const p = pages.filter(x => tranche(x.position) === i)
    const impressions = p.reduce((s, x) => s + x.impressions, 0)
    return p.length >= 20 && impressions >= 1000 ? p.reduce((s, x) => s + x.clics, 0) / impressions : t.ctr
  })
}

/**
 * Pages à travailler, classées par clics gagnables :
 *   ctr      : première page de Google, mais nettement moins cliquée que les autres pages du site au même rang ;
 *   position : rangs 5 à 20, à portée de la tranche supérieure. Gain compté pour moitié : monter est plus incertain.
 */
export function choisirPages(pages: PageGoogle[], exclus: ReadonlySet<string> = new Set()): Candidat[] {
  const reperes = reperesCtr(pages)
  const out: Candidat[] = []
  for (const p of pages) {
    const i = tranche(p.position)
    if (i < 0 || p.impressions < MIN_IMPRESSIONS || exclus.has(p.chemin) || /^\/(admin|api|app)(\/|$)/.test(p.chemin)) continue
    const ctr = p.clics / p.impressions
    const gainCtr = p.position < 10 && ctr < 0.6 * reperes[i] ? p.impressions * (reperes[i] - ctr) : 0
    const gainPosition = p.position >= 5 ? 0.5 * p.impressions * (reperes[i - 1] - ctr) : 0
    const gain = Math.round(Math.max(gainCtr, gainPosition))
    if (gain >= 1) out.push({ ...p, type: gainCtr >= gainPosition ? 'ctr' : 'position', gain })
  }
  return out.sort((a, b) => b.gain - a.gain || b.impressions - a.impressions || a.chemin.localeCompare(b.chemin))
}

/** Additionne les lignes d'une même page (http/https, www, paramètres) ; position pondérée par les impressions. */
export function regrouper(lignes: PageGoogle[]): PageGoogle[] {
  const m = new Map<string, PageGoogle>()
  for (const l of lignes) {
    const v = m.get(l.chemin)
    if (!v) { m.set(l.chemin, { ...l }); continue }
    const total = v.impressions + l.impressions
    if (total) v.position = (v.position * v.impressions + l.position * l.impressions) / total
    v.impressions = total
    v.clics += l.clics
  }
  return [...m.values()]
}

// ─── Fichier exporté de la Search Console ────────────────────

const nombre = (v: unknown): number =>
  typeof v === 'number' ? v : typeof v === 'string' && v.trim() ? Number(v.replace(/[\s\u00a0\u202f]/g, '').replace(',', '.')) : NaN
const sansAccents = (v: unknown) => String(v ?? '').normalize('NFD').replace(/\p{M}/gu, '').trim().toLowerCase()

/**
 * Feuille « Pages » (français ou anglais). La colonne des adresses est la première ; le CTR est recalculé.
 * null si la feuille n'est pas celle des pages.
 */
export function lireFeuillePages(lignes: unknown[][], base: string): { pages: PageGoogle[]; ignorees: number } | null {
  const entete = (lignes[0] ?? []).map(sansAccents)
  const col = (...noms: string[]) => entete.findIndex(e => noms.includes(e))
  const [c, i, p] = [col('clics', 'clicks'), col('impressions'), col('position')]
  if (c < 1 || i < 1 || p < 1 || !/page/.test(entete[0])) return null
  const pages: PageGoogle[] = []
  let ignorees = 0
  for (const l of lignes.slice(1)) {
    if (!l?.length || l.every(x => x == null || x === '')) continue
    const chemin = cheminDuSite(String(l[0] ?? '').trim(), base)
    const [clics, impressions, position] = [nombre(l[c]), nombre(l[i]), nombre(l[p])]
    if (!chemin || !Number.isInteger(clics) || !Number.isInteger(impressions) || clics < 0 || impressions < clics || !(position >= 1)) { ignorees++; continue }
    pages.push({ chemin, clics, impressions, position })
  }
  return { pages: regrouper(pages), ignorees }
}

// ─── Lecture d'une page du site ──────────────────────────────

const ENTITES: Record<string, string> = { amp: '&', quot: '"', apos: "'", lt: '<', gt: '>', nbsp: ' ' }
const decoder = (s: string) => s.replace(/&(#x[\da-f]+|#\d+|\w+);/gi, (tout, e: string) => {
  if (e[0] !== '#') return ENTITES[e.toLowerCase()] ?? tout
  const n = /^#x/i.test(e) ? parseInt(e.slice(2), 16) : Number(e.slice(1))
  return n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : tout
})

export function lireMeta(html: string): { titre: string | null; description: string | null; noindex: boolean; canonical: string | null } {
  const balises = html.match(/<(?:meta|link)\b[^>]*>/gi) ?? []
  const attribut = (b: string, nom: string) => { const m = new RegExp(`\\s${nom}="([^"]*)"`, 'i').exec(b); return m ? decoder(m[1]).trim() : null }
  const meta = (nom: string) => { const b = balises.find(x => attribut(x, 'name')?.toLowerCase() === nom); return b ? attribut(b, 'content') : null }
  const lien = balises.find(x => attribut(x, 'rel')?.toLowerCase() === 'canonical')
  const titre = /<title[^>]*>([^<]*)<\/title>/i.exec(html)?.[1]
  return {
    titre: titre ? decoder(titre).trim().replace(/\s*\|\s*DwaDZ$/, '') : null, // suffixe ajouté par app/layout.tsx
    description: meta('description'),
    noindex: /noindex/i.test(meta('robots') ?? ''),
    canonical: lien ? attribut(lien, 'href') : null,
  }
}

/** Ce que la page montre : titres de sections (sans les questions, qui ne prouvent pas une réponse) et lignes des tableaux. */
export function lireContenu(html: string): string[] {
  const corps = /<main\b[\s\S]*<\/main>/i.exec(html)?.[0] ?? ''
  const texte = (s: string) => masquerPrix(decoder(s.replace(/<(script|style|svg)\b[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim()).slice(0, 160)
  const sections = [...corps.matchAll(/<h([12])\b[^>]*>([\s\S]*?)<\/h\1>/gi)].map(m => texte(m[2])).filter(s => s && !/[?؟]$/.test(s))
  const lignes = [...corps.matchAll(/<th\b[^>]*scope="row"[^>]*>([\s\S]*?)<\/th>\s*<td\b[^>]*>([\s\S]*?)<\/td>/gi)].map(m => [texte(m[1]), texte(m[2])]).filter(l => l[0] && l[1]).map(l => l.join(' : '))
  return [...new Set([...sections.slice(0, 20), ...lignes.slice(0, 25)])]
}

// ─── Textes : prix, contrôle, application ────────────────────

/** Repère remplacé à l'affichage par le PPA du moment : un prix écrit en dur deviendrait faux. */
export const PRIX = '{prix}'
const MONTANT = /\d(?:[\d\s\u00a0\u202f.,]*\d)?[\s\u00a0\u202f]*(?:DA|DZD|دج|دينار|dinars?)(?!\p{L})/giu
export const masquerPrix = (s: string) => s.replace(MONTANT, PRIX)

export const TITRE_MAX = 60
export const DESCRIPTION_MAX = 160

const chiffres = (s: string) => new Set((s
  .replace(/[٠-٩]/g, d => String(d.charCodeAt(0) - 0x660))
  .replace(/(\d)[\s\u00a0\u202f](?=\d{3}(?!\d))/g, '$1')
  .match(/\d+(?:[.,]\d+)?/g) ?? []).map(n => n.replace(',', '.')))

/** Ce qu'un texte promet : à n'écrire que si la page l'annonce déjà. */
const PROMESSES: [string, RegExp][] = [
  ['le prix', /\bprix\b|\bPPA\b|\btarifs?\b|سعر|ثمن/iu],
  ['la notice', /\bnotice\b|\bRCP\b|نشرة/iu],
  ['les indications', /\bindications?\b|دواعي/iu],
  ['les interactions', /\binteractions?\b|تداخل|تفاعل/iu],
  ['la posologie', /\bposologies?\b|جرعات|الجرعة/iu],
  ['le remboursement', /\brembours|تعويض/iu],
  ['la disponibilité', /\bdisponib|\ben stock\b|\brupture|متوفر|متاح/iu],
]
const COMPTE = /\d+\s+(?:\p{L}+\s+)?(?:médicaments?|présentations?|génériques?|équivalents?|produits?|interactions?|dosages?|دواء|جنيس|تقديم)/iu

export type Controle = {
  /** Refusé, même à la main. */ bloquants: string[]
  /** Absent de la page actuelle : écarté d'une proposition automatique, signalé à l'administrateur. */ inexacts: string[]
  alertes: string[]
}

export function controlerTexte(champ: 'titre' | 'description', texte: string, chemin: string, actuel: TextePage): Controle {
  const r: Controle = { bloquants: [], inexacts: [], alertes: [] }
  const max = champ === 'titre' ? TITRE_MAX : DESCRIPTION_MAX
  const faits = `${actuel.titre ?? ''}\n${actuel.description ?? ''}`
  if (texte.length > max) r.bloquants.push(`${texte.length} caractères, ${max} au maximum`)
  if (texte.length < (champ === 'titre' ? 10 : 50)) r.bloquants.push('trop court')
  if (/[<>]|https?:|www\./i.test(texte)) r.bloquants.push('balise ou adresse web')
  if (masquerPrix(texte) !== texte) r.bloquants.push(`montant écrit en dur : utilisez ${PRIX}`)
  if (texte.includes(PRIX) && !(MEDICAMENT.test(chemin) && faits.includes(PRIX))) r.bloquants.push(`${PRIX} : cette page n'affiche pas de prix`)
  if (/[{}]/.test(texte.replaceAll(PRIX, ''))) r.bloquants.push('repère inconnu entre accolades')
  const connus = chiffres(`${faits}\n${cheminLisible(chemin).replace(/^(\/ar)?\/medicament\/[^/]+\/\d+/, '')}`)
  const inconnus = [...chiffres(texte)].filter(n => !connus.has(n))
  if (inconnus.length) r.inexacts.push(`chiffre absent de la page actuelle : ${inconnus.join(', ')}`)
  for (const [nom, re] of PROMESSES) if (re.test(texte) && !re.test(faits)) r.inexacts.push(`promet ${nom}, que la page n'annonce pas`)
  if (COMPTE.test(texte)) r.alertes.push('nombre qui changera à la prochaine nomenclature')
  return r
}

type MetaPage = { title?: unknown; description?: unknown; openGraph?: object | null; twitter?: object | null }

/** Remplace titre et description. Un texte à {prix} est ignoré tant que la page n'a pas de prix : le texte automatique reste. */
export function appliquerTexte<T extends MetaPage>(meta: T, texte: TextePage | undefined, prix?: string | null): T {
  const rendre = (s: string | null | undefined) => !s ? null : !s.includes(PRIX) ? s : prix ? s.replaceAll(PRIX, prix) : null
  const title = rendre(texte?.titre), description = rendre(texte?.description)
  if (!title && !description) return meta
  const champs = { ...(title ? { title } : {}), ...(description ? { description } : {}) }
  return {
    ...meta, ...champs,
    ...(meta.openGraph ? { openGraph: { ...meta.openGraph, ...champs } } : {}),
    ...(meta.twitter ? { twitter: { ...meta.twitter, ...champs } } : {}),
  }
}

/** Rien d'utilisable de Claude : pas encore passé, ou ses deux textes ont été écartés. */
export const sansProposition = (a: TextePage & { redigee_le: string | null }) => !a.redigee_le || (!a.titre && !a.description)

/** Conseil par défaut, quand Claude n'est pas configuré. */
export const conseilParDefaut = (type: TypeAction, chemin: string) =>
  type === 'ctr'
    ? 'La page est bien placée mais peu cliquée : reprenez dans le titre les mots que tapent les visiteurs.'
    : MEDICAMENT.test(chemin)
      ? 'Ajoutez un lien vers cette fiche depuis un article qui parle de ce médicament ou de sa substance.'
      : 'Ajoutez des liens vers cette page depuis les articles et les pages proches.'
