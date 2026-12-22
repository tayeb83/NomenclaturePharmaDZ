'use client'

import { useEffect, useRef, useState } from 'react'
import { usePathname } from 'next/navigation'
import { useLanguage } from '@/components/i18n/LanguageProvider'
import { AvisForm, type AvisContexte } from './AvisForm'

/** Ouvre le formulaire depuis un autre endroit (barre du bas des fiches sur mobile). */
export const EVENEMENT_AVIS = 'dwadz:avis'

// Pages dont le titre dit de quoi parle le message (« DOLIPRANE 1000 mg »)
const FICHES = /^(?:\/ar)?\/(?:medicament|dci|marque|laboratoire|pharmacie)\//

/**
 * Bouton « Votre avis », sur le bord de l'écran : le bas est déjà pris par les annonces, le bandeau de
 * l'application et la barre des fiches. Absent de l'admin et de /contact, qui a le formulaire dans la page.
 */
export function AvisWidget() {
  const { lang } = useLanguage()
  const pathname = usePathname() || '/'
  const t = (fr: string, ar: string) => (lang === 'ar' ? ar : fr)
  const [contexte, setContexte] = useState<AvisContexte | null>(null)
  const panneau = useRef<HTMLDivElement>(null)
  const retour = useRef<HTMLElement | null>(null)
  const absent = /^\/(?:admin|contact)(?:\/|$)/.test(pathname)

  useEffect(() => {
    const ouvrir = () => {
      retour.current = document.activeElement as HTMLElement | null
      const titre = FICHES.test(location.pathname) ? document.querySelector('main h1')?.textContent?.replace(/\s+/g, ' ').trim() : ''
      setContexte({ page: location.pathname, sujet: titre || null })
    }
    window.addEventListener(EVENEMENT_AVIS, ouvrir)
    return () => window.removeEventListener(EVENEMENT_AVIS, ouvrir)
  }, [])

  useEffect(() => { setContexte(null) }, [pathname])

  const ouvert = !!contexte && !absent
  useEffect(() => {
    if (!ouvert) return
    panneau.current?.focus()
    const touche = (e: KeyboardEvent) => { if (e.key === 'Escape') fermer() }
    document.addEventListener('keydown', touche)
    return () => document.removeEventListener('keydown', touche)
  }, [ouvert])

  function fermer() { setContexte(null); retour.current?.focus?.() }

  if (absent) return null
  return (
    <>
      <button type="button" className="av-bouton" aria-haspopup="dialog" aria-expanded={ouvert}
        onClick={() => window.dispatchEvent(new Event(EVENEMENT_AVIS))}>
        <span aria-hidden="true">💬</span>{t('Votre avis', 'رأيكم')}
      </button>
      {ouvert && contexte && (
        <div className="av-panneau" role="dialog" aria-labelledby="av-titre" tabIndex={-1} ref={panneau}>
          <div className="av-tete">
            <h2 id="av-titre">{t('Aidez-nous à améliorer DwaDZ', 'ساعدونا على تحسين DwaDZ')}</h2>
            <button type="button" onClick={fermer} aria-label={t('Fermer', 'إغلاق')}>×</button>
          </div>
          <AvisForm contexte={contexte} />
        </div>
      )}
    </>
  )
}
