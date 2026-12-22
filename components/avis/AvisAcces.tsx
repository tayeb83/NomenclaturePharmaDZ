'use client'

import type { ReactNode } from 'react'
import { usePathname } from 'next/navigation'
import { useLanguage } from '@/components/i18n/LanguageProvider'
import { EVENEMENT_AVIS } from './AvisWidget'

/** Lien vers /contact qui ouvre le formulaire sur place quand le panneau est disponible. */
export function AvisLien({ className, children, onOuvrir }: { className: string; children: ReactNode; onOuvrir?: () => void }) {
  const pathname = usePathname() || '/'
  return (
    <a href="/contact" className={className} onClick={e => {
      onOuvrir?.()
      if (/^\/(?:admin|contact)(?:\/|$)/.test(pathname) || e.ctrlKey || e.metaKey || e.shiftKey) return
      e.preventDefault()
      window.dispatchEvent(new Event(EVENEMENT_AVIS))
    }}>{children}</a>
  )
}

/** Encadré avant le pied de page, sur toutes les pages publiques sauf /contact. */
export function AvisBande() {
  const pathname = usePathname() || '/'
  const { lang } = useLanguage()
  const t = (fr: string, ar: string) => (lang === 'ar' ? ar : fr)
  if (/^\/(?:admin|contact)(?:\/|$)/.test(pathname)) return null
  return (
    <section className="av-bande" aria-labelledby="av-bande-titre">
      <div>
        <h2 id="av-bande-titre">{t('Une idée, une erreur, une critique ?', 'فكرة؟ خطأ؟ نقد؟')}</h2>
        <p>{t('Dites-le-nous : DwaDZ s’améliore avec vos messages.', 'أخبرونا: يتحسّن DwaDZ بفضل رسائلكم.')}</p>
      </div>
      <AvisLien className="av-or">💬 {t('Donner mon avis', 'أعطوا رأيكم')}</AvisLien>
    </section>
  )
}
