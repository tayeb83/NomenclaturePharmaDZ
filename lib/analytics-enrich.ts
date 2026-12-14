/**
 * Enrichissement anonyme d'une page vue, côté serveur.
 *
 * Aucune donnée personnelle n'est conservée : l'IP sert uniquement à calculer
 * une empreinte journalière (visitor_hash) avec un sel secret qui change chaque
 * jour — même principe que Plausible ou Fathom. Pas de cookie, pas de
 * localStorage : le site et l'appli (public/app/app.js) sont couverts sans
 * rien changer côté client.
 */
import { ALGERIA_WILAYAS } from './wilayas.ts'
import { createHash } from 'node:crypto'

export type DeviceKind = 'mobile' | 'tablette' | 'ordinateur'

export type UaInfo = {
  device: DeviceKind
  browser: string
  os: string
  bot: boolean
}

/** Robots, prévisualisations et outils qui exécutent parfois le JavaScript. */
const BOT_RE = /bot\b|bot\/|crawler|spider|crawling|slurp|headless|lighthouse|pagespeed|gtmetrix|pingdom|uptime|monitor|preview|facebookexternalhit|whatsapp|telegrambot|python|curl|wget|axios|node-fetch|go-http|java\/|phantomjs|selenium|puppeteer|playwright/i

export function parseUserAgent(ua: string | null | undefined): UaInfo {
  const s = ua || ''
  const bot = !s || BOT_RE.test(s)

  let os = 'Autre'
  if (/Android/i.test(s)) os = 'Android'
  else if (/iPhone|iPad|iPod/i.test(s)) os = 'iOS'
  else if (/Macintosh|Mac OS X/i.test(s)) os = 'macOS'
  else if (/Windows/i.test(s)) os = 'Windows'
  else if (/CrOS/i.test(s)) os = 'ChromeOS'
  else if (/Linux/i.test(s)) os = 'Linux'

  // L'ordre compte : Edge, Opera, Samsung et les in-app contiennent « Chrome ».
  let browser = 'Autre'
  if (/FBAN|FBAV|FB_IAB|Instagram/i.test(s)) browser = 'Facebook (in-app)'
  else if (/Edg(e|A|iOS)?\//i.test(s)) browser = 'Edge'
  else if (/OPR\/|Opera|OPX\//i.test(s)) browser = 'Opera'
  else if (/SamsungBrowser/i.test(s)) browser = 'Samsung Internet'
  else if (/Firefox|FxiOS/i.test(s)) browser = 'Firefox'
  else if (/Chrome|CriOS|Chromium/i.test(s)) browser = 'Chrome'
  else if (/Safari/i.test(s)) browser = 'Safari'

  let device: DeviceKind = 'ordinateur'
  if (/iPad|Tablet/i.test(s) || (/Android/i.test(s) && !/Mobile/i.test(s))) device = 'tablette'
  else if (/Mobi|iPhone|iPod|Android/i.test(s)) device = 'mobile'

  return { device, browser, os, bot }
}

/** Moteurs, réseaux et messageries regroupés sous un libellé stable. */
const SOURCE_RULES: Array<[RegExp, string]> = [
  [/(^|\.)google\./, 'Google'],
  [/(^|\.)bing\.com$/, 'Bing'],
  [/(^|\.)yahoo\./, 'Yahoo'],
  [/(^|\.)duckduckgo\.com$/, 'DuckDuckGo'],
  [/(^|\.)yandex\./, 'Yandex'],
  [/(^|\.)ecosia\.org$/, 'Ecosia'],
  [/(^|\.)(facebook\.com|fb\.com|fb\.me|messenger\.com)$/, 'Facebook'],
  [/(^|\.)instagram\.com$/, 'Instagram'],
  [/(^|\.)(t\.co|twitter\.com|x\.com)$/, 'X (Twitter)'],
  [/(^|\.)linkedin\.com$|(^|\.)lnkd\.in$/, 'LinkedIn'],
  [/(^|\.)youtube\.com$|(^|\.)youtu\.be$/, 'YouTube'],
  [/(^|\.)tiktok\.com$/, 'TikTok'],
  [/(^|\.)whatsapp\.(com|net)$|^wa\.me$/, 'WhatsApp'],
  [/(^|\.)telegram\.(org|me)$|^t\.me$/, 'Telegram'],
  [/(^|\.)chatgpt\.com$|(^|\.)openai\.com$/, 'ChatGPT'],
  [/(^|\.)perplexity\.ai$/, 'Perplexity'],
  [/(^|\.)claude\.ai$/, 'Claude'],
  [/(^|\.)gemini\.google\.com$/, 'Gemini'],
]

/**
 * Domaine d'origine d'une visite. Renvoie null pour la navigation interne
 * (même domaine que le site) et 'Direct' quand il n'y a pas de referrer.
 */
export function normalizeSource(referrer: string | null | undefined, siteHost?: string | null): string | null {
  const ref = (referrer || '').trim()
  if (!ref) return 'Direct'
  let host: string
  try {
    host = new URL(ref).hostname.toLowerCase().replace(/^www\./, '').replace(/^m\./, '').replace(/^l\./, '').replace(/^lm\./, '')
  } catch {
    // Les ouvertures de l'appli envoient un libellé (pwa-installee…), pas une URL.
    return null
  }
  if (!host) return 'Direct'
  const site = (siteHost || '').toLowerCase().replace(/^www\./, '')
  if (site && (host === site || host.endsWith('.' + site))) return null
  if (host === 'android-app' || host.startsWith('com.google.android')) return 'Google'
  for (const [re, label] of SOURCE_RULES) if (re.test(host)) return label
  return host.slice(0, 80)
}

/** Jour civil algérien (Africa/Algiers, UTC+1 sans heure d'été). */
export function algiersDay(now: Date = new Date()): string {
  return new Date(now.getTime() + 3_600_000).toISOString().slice(0, 10)
}

/**
 * Empreinte anonyme d'un visiteur pour la journée en cours. Irréversible
 * (sel secret), non corrélable d'un jour à l'autre (le jour entre dans le sel).
 */
export function visitorHash(ip: string, ua: string, secret: string, day: string = algiersDay()): string {
  return createHash('sha256').update(`${secret}|${day}|${ip}|${ua}`).digest('base64url').slice(0, 22)
}

/** Première IP de la chaîne x-forwarded-for (celle du client). */
export function clientIp(forwardedFor: string | null, realIp: string | null): string {
  const first = (forwardedFor || '').split(',')[0]?.trim()
  return first || (realIp || '').trim() || '0.0.0.0'
}

export function normalizeCountry(code: string | null | undefined): string | null {
  const c = (code || '').trim().toUpperCase()
  return /^[A-Z]{2}$/.test(c) && c !== 'XX' ? c : null
}

/**
 * Wilaya (code 01 à 58) d'un visiteur d'Algérie, d'après le code de région
 * ISO 3166-2 que l'hébergeur déduit de l'IP (« 16 » ou « DZ-16 » → « 16 »).
 * null hors d'Algérie ou pour un code inconnu. L'IP elle-même n'est jamais
 * conservée : seule cette localisation approximative l'est.
 */
export function normalizeWilaya(country: string | null, region: string | null | undefined): string | null {
  if (country !== 'DZ') return null
  const m = /^(?:DZ-)?(\d{1,2})$/i.exec((region || '').trim())
  if (!m) return null
  const code = m[1].padStart(2, '0')
  return ALGERIA_WILAYAS.some(w => w.code === code) ? code : null
}
