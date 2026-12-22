export type Lang = 'fr' | 'ar'

export function isLang(value: string | undefined | null): value is Lang {
  return value === 'fr' || value === 'ar'
}

export function getDir(lang: Lang): 'ltr' | 'rtl' {
  return lang === 'ar' ? 'rtl' : 'ltr'
}

export function pickLang<T>(lang: Lang, values: { fr: T; ar: T }): T {
  return lang === 'ar' ? values.ar : values.fr
}

/**
 * Langue imposée par l'adresse, ou null si c'est le choix du visiteur qui compte : pages /ar et /ar/…, et articles
 * en arabe (slug terminé par « -ar »). Attention à la barre : /articles commence aussi par « /ar ».
 */
export function langueDuChemin(pathname: string): Lang | null {
  if (pathname === '/ar' || pathname.startsWith('/ar/')) return 'ar'
  if (/^\/articles\/[^/]+-ar\/?$/.test(pathname)) return 'ar'
  return null
}
