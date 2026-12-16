/**
 * Calculs purs pour les pages de garde (« autour de moi » et pages wilaya) :
 * dates en heure d'Alger, distances et classement des gardes par proximité.
 * Aucune dépendance à Next.js ni à la base, pour être testés avec node --test.
 */

export type Lang = 'fr' | 'ar'

export type Position = { lat: number; lng: number }

/** Le minimum d'une garde dont ont besoin les calculs ci-dessous. */
export type ShiftLike = {
  id: string
  starts_at: string
  ends_at: string
  /** Jour de garde AAAA-MM-JJ. */
  duty_day: string
  lat: number | null
  lng: number | null
}

/** Date civile à Alger (AAAA-MM-JJ) de l'instant donné. */
export function algiersDateStr(d: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Algiers' }).format(d)
}

/** AAAA-MM-JJ décalée de `days` jours (calcul en UTC, sans heure). */
export function addDaysStr(date: string, days: number): string {
  const [y, m, d] = date.split('-').map(Number)
  const dt = new Date(Date.UTC(y, m - 1, d + days))
  return dt.toISOString().slice(0, 10)
}

/** Vendredi à venir à Alger ; si l'on est vendredi, le vendredi suivant. */
export function nextFridayAfter(today: string): string {
  const [y, m, d] = today.split('-').map(Number)
  const dow = new Date(Date.UTC(y, m - 1, d)).getUTCDay() // 5 = vendredi
  const delta = ((5 - dow + 7) % 7) || 7
  return addDaysStr(today, delta)
}

export function isFriday(date: string): boolean {
  const [y, m, d] = date.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay() === 5
}

/** « mercredi 16 décembre 2026 » / « الأربعاء 16 ديسمبر 2026 » pour une date AAAA-MM-JJ. */
export function formatLongDate(date: string, lang: Lang): string {
  const [y, m, d] = date.split('-').map(Number)
  return new Intl.DateTimeFormat(lang === 'ar' ? 'ar-DZ' : 'fr-FR', {
    weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC',
  }).format(new Date(Date.UTC(y, m - 1, d)))
}

/** Heure à Alger, « 20:00 ». */
export function formatHour(iso: string): string {
  return new Intl.DateTimeFormat('fr-FR', { hour: '2-digit', minute: '2-digit', timeZone: 'Africa/Algiers' }).format(new Date(iso))
}

export function haversineKm(a: Position, b: Position): number {
  const R = 6371
  const rad = Math.PI / 180
  const dLat = (b.lat - a.lat) * rad
  const dLng = (b.lng - a.lng) * rad
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) ** 2
  return R * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h))
}

/** « 850 m », « 2,8 km » (FR) ; « 2.8 كم » (AR). */
export function formatDistance(km: number, lang: Lang): string {
  if (km < 1) return lang === 'ar' ? `${Math.round(km * 1000)} م` : `${Math.round(km * 1000)} m`
  const value = km < 10 ? km.toFixed(1) : String(Math.round(km))
  return lang === 'ar' ? `${value} كم` : `${value.replace('.', ',')} km`
}

/**
 * Position plausible en Algérie (boîte englobante large). Sert à refuser des
 * coordonnées absurdes avant tout calcul côté serveur.
 */
export function isInAlgeria(p: Position): boolean {
  return Number.isFinite(p.lat) && Number.isFinite(p.lng) && p.lat >= 18 && p.lat <= 38 && p.lng >= -9 && p.lng <= 12.5
}

/** Arrondi à ~100 m : suffisant pour classer, et la position exacte n'est pas transmise. */
export function coarsen(p: Position): Position {
  return { lat: Math.round(p.lat * 1000) / 1000, lng: Math.round(p.lng * 1000) / 1000 }
}

export type Ranked<T> = { shift: T; distanceKm: number }

export type AroundResult<T> = {
  /** `open` : de garde en ce moment ; `upcoming` : rien d'ouvert, prochaines gardes du jour. */
  status: 'open' | 'upcoming' | 'none'
  items: Ranked<T>[]
}

/**
 * Classe les gardes géolocalisées par distance. Priorité aux gardes en cours
 * à l'instant `now` ; à défaut, celles qui commencent plus tard aujourd'hui.
 * Une même pharmacie n'apparaît qu'une fois (sa garde la plus proche dans le temps).
 */
export function rankAroundMe<T extends ShiftLike & { pharmacy_id?: string | null }>(
  shifts: T[],
  pos: Position,
  now: Date,
  opts: { limit?: number; maxKm?: number } = {},
): AroundResult<T> {
  const limit = opts.limit ?? 6
  const maxKm = opts.maxKm ?? Infinity
  const t = now.getTime()
  const today = algiersDateStr(now)

  const located = shifts
    .filter(s => s.lat != null && s.lng != null)
    .map(s => ({ shift: s, distanceKm: haversineKm(pos, { lat: s.lat as number, lng: s.lng as number }) }))
    .filter(r => r.distanceKm <= maxKm)

  const pick = (rows: Ranked<T>[]) => {
    const seen = new Set<string>()
    const out: Ranked<T>[] = []
    for (const r of rows.sort((a, b) => a.distanceKm - b.distanceKm)) {
      const key = r.shift.pharmacy_id || r.shift.id
      if (seen.has(key)) continue
      seen.add(key)
      out.push(r)
      if (out.length >= limit) break
    }
    return out
  }

  const open = located.filter(r => new Date(r.shift.starts_at).getTime() <= t && new Date(r.shift.ends_at).getTime() > t)
  if (open.length) return { status: 'open', items: pick(open) }

  const upcoming = located.filter(r => r.shift.duty_day === today && new Date(r.shift.starts_at).getTime() > t)
  if (upcoming.length) return { status: 'upcoming', items: pick(upcoming) }

  return { status: 'none', items: [] }
}

/** Lien Google Maps : coordonnées si connues, sinon nom + adresse. */
export function mapsHref(s: { lat: number | null; lng: number | null; name_fr?: string | null; name_ar?: string | null; address_fr?: string | null; address_ar?: string | null }): string {
  if (s.lat != null && s.lng != null) {
    return `https://www.google.com/maps/dir/?api=1&destination=${s.lat},${s.lng}`
  }
  const q = [s.name_fr || s.name_ar, s.address_fr || s.address_ar].filter(Boolean).join(', ')
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}`
}
