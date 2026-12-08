'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import type { Lang } from '@/lib/i18n'
import { ARTICLE_APPLICATION_SLUG } from '@/lib/articles-application'

/** Dernier jour d'affichage de l'annonce : passé cette date, elle disparaît d'elle-même. */
const FIN = '2027-03-31'
const CLE = 'dwadz-annonce-application'

/**
 * Annonce « DwaDZ sur votre téléphone », en tête de l'accueil (même présentation que
 * AnnonceRcp) : lien vers le tutoriel /application et vers l'article illustré.
 * Fermée par le visiteur, elle ne revient pas (navigateur) ; elle s'éteint seule après FIN.
 */
export function AnnonceApplication({ lang }: { lang: Lang }) {
  const [visible, setVisible] = useState(true)
  useEffect(() => {
    if (new Date().toISOString().slice(0, 10) > FIN) { setVisible(false); return }
    try { if (localStorage.getItem(CLE)) setVisible(false) } catch { /* stockage indisponible : l'annonce reste */ }
  }, [])
  if (!visible) return null
  const ar = lang === 'ar'
  const fermer = () => {
    setVisible(false)
    try { localStorage.setItem(CLE, '1') } catch { /* ignoré */ }
  }
  return (
    <aside className="annonce-rcp" aria-label={ar ? 'جديد' : 'Nouveauté'}>
      <span className="annonce-rcp-tag">{ar ? 'جديد' : 'Nouveau'}</span>
      <div className="annonce-rcp-texte">
        <strong>{ar ? '📲 DwaDZ على هاتفك' : '📲 DwaDZ sur votre téléphone'}</strong>{' '}
        {ar
          ? 'الأدوية، صيدليات المناوبة، التنبيهات… في تطبيق مجاني على شاشتك الرئيسية، دون متجر، في دقيقة.'
          : 'Médicaments, pharmacies de garde, alertes… dans une application gratuite sur votre écran d’accueil, sans store, en 1 minute.'}
        <span className="annonce-rcp-liens">
          <Link href="/application">{ar ? 'ثبّت التطبيق ←' : 'Installer l’application →'}</Link>
          <Link href={`/articles/${ARTICLE_APPLICATION_SLUG}${ar ? '-ar' : ''}`}>{ar ? 'الشرح بالصور' : 'Le tuto en images'}</Link>
        </span>
      </div>
      <button type="button" className="annonce-rcp-fermer" onClick={fermer} aria-label={ar ? 'إغلاق' : 'Fermer l’annonce'}>×</button>
    </aside>
  )
}
