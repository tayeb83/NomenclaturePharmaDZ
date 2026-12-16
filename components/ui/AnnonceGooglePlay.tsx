'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import type { Lang } from '@/lib/i18n'
import { ARTICLE_GOOGLE_PLAY_SLUG, GOOGLE_PLAY_URL } from '@/lib/articles-google-play'

/** Dernier jour d'affichage : passé cette date, l'annonce disparaît d'elle-même. */
const FIN = '2027-03-31'
const CLE = 'dwadz-annonce-google-play'

/**
 * Annonce « DwaDZ est disponible sur Google Play », en tête de l'accueil, sur une ligne comme
 * les annonces précédentes (AnnonceFormulesChimiques, AnnonceRcp) : lien vers le Play Store
 * et vers l'article (lib/articles-google-play.ts).
 * Fermée par le visiteur, elle ne revient pas ; elle s'éteint seule après FIN.
 */
export function AnnonceGooglePlay({ lang }: { lang: Lang }) {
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
    <aside className="annonce-rcp annonce-ligne" aria-label={ar ? 'جديد' : 'Nouveauté'}>
      <span className="annonce-rcp-tag">{ar ? 'جديد' : 'Nouveau'}</span>
      <p className="annonce-rcp-texte">
        <strong>{ar ? '📱 DwaDZ على Google Play' : '📱 DwaDZ sur Google Play'}</strong>
        <span className="annonce-ligne-plus">{ar ? ': الأدوية وصيدليات الحراسة على أندرويد' : ' : médicaments et pharmacies de garde sur Android'}</span>
        {' · '}
        <a href={GOOGLE_PLAY_URL} target="_blank" rel="noopener">{ar ? 'تحميل ←' : 'Installer →'}</a>
        {' · '}
        <Link href={`/articles/${ARTICLE_GOOGLE_PLAY_SLUG}${ar ? '-ar' : ''}`}>{ar ? 'اقرأ' : 'Lire'}</Link>
      </p>
      <button type="button" className="annonce-rcp-fermer" onClick={fermer} aria-label={ar ? 'إغلاق' : 'Fermer l’annonce'}>×</button>
    </aside>
  )
}
