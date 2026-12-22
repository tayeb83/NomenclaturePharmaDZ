'use client'

import { useEffect, useState } from 'react'
import { useLanguage } from '@/components/i18n/LanguageProvider'

/** Page tutoriel : bouton « Ouvrir l'application » et étapes d'installation par téléphone. */
const APP_URL = '/application'
const BANNER_HEIGHT = 52

/**
 * PWAManager :
 * 1. Enregistre le service worker du site (/sw.js)
 * 2. Affiche en permanence, en bas de chaque page, un bandeau qui mène à
 *    la page /application (ouverture de l'app web DwaDZ et tutoriel d'installation).
 *    Le bandeau ne se ferme pas (choix éditorial). Téléphones et tablettes
 *    seulement : sur ordinateur, il n'y a rien à installer.
 */

/** Téléphone ou tablette (l'iPad récent se présente comme un Mac tactile). */
function isMobileDevice(): boolean {
  const ua = navigator.userAgent
  return /Android|iPhone|iPad|iPod|Mobile/i.test(ua) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
}
export function PWAManager() {
  const { lang } = useLanguage()
  const t = (fr: string, ar: string) => (lang === 'ar' ? ar : fr)
  // Décidé après le montage (le serveur ne connaît pas l'appareil) : rien sur ordinateur.
  const [mobile, setMobile] = useState(false)

  useEffect(() => {
    setMobile(isMobileDevice())

    // En dev, un SW peut mettre en cache des chunks Next obsolètes
    // et provoquer des erreurs runtime après refresh (ex: options.factory / webpack).
    if ('serviceWorker' in navigator) {
      if (process.env.NODE_ENV !== 'production') {
        navigator.serviceWorker.getRegistrations()
          .then((registrations) => Promise.all(registrations.map((r) => r.unregister())))
          .catch(() => { /* silencieux */ })
      } else {
        navigator.serviceWorker
          .register('/sw.js')
          .catch(() => { /* silencieux en prod */ })
      }
    }

    // L'installation proposée est celle de l'app (/app/), pas du site :
    // on retient l'invite automatique du navigateur pour le site.
    const handler = (e: Event) => e.preventDefault()
    window.addEventListener('beforeinstallprompt', handler)
    return () => window.removeEventListener('beforeinstallprompt', handler)
  }, [])

  // Les barres fixées en bas (fiche médicament) se posent au-dessus du bandeau.
  useEffect(() => {
    if (!mobile) return
    document.documentElement.style.setProperty('--bas-bandeau', `calc(${BANNER_HEIGHT}px + env(safe-area-inset-bottom))`)
    return () => { document.documentElement.style.removeProperty('--bas-bandeau') }
  }, [mobile])

  if (!mobile) return null

  return (
    <>
      {/* Réserve la hauteur du bandeau pour qu'il ne masque jamais le pied de page. */}
      <div aria-hidden="true" style={{ height: BANNER_HEIGHT }} />
      <a
        href={APP_URL}
        dir={lang === 'ar' ? 'rtl' : 'ltr'}
        style={{
          position: 'fixed',
          left: 0,
          right: 0,
          bottom: 0,
          zIndex: 9999,
          minHeight: BANNER_HEIGHT,
          paddingBottom: 'env(safe-area-inset-bottom)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 12,
          background: '#173f82',
          color: '#fff',
          textDecoration: 'none',
          fontSize: 14,
          boxShadow: '0 -4px 16px rgba(0,0,0,0.18)',
        }}
      >
        <span style={{ fontSize: 22 }} aria-hidden="true">📲</span>
        <span style={{ fontWeight: 700 }}>
          {t('Installez l’application DwaDZ sur votre téléphone', 'ثبّت تطبيق DwaDZ على هاتفك')}
        </span>
        <span
          style={{
            background: '#fff',
            color: '#173f82',
            borderRadius: 999,
            padding: '5px 14px',
            fontWeight: 700,
            fontSize: 13,
            whiteSpace: 'nowrap',
          }}
        >
          {t('Installer', 'تثبيت')}
        </span>
      </a>
    </>
  )
}
