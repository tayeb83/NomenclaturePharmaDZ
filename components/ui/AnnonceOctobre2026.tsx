'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import type { Lang } from '@/lib/i18n'
import { ARTICLE_OCTOBRE_2026_SLUG } from '@/lib/articles-octobre-2026'

/** Dernier jour d'affichage : passé cette date, l'annonce disparaît d'elle-même. */
const FIN = '2027-01-31'
const CLE = 'dwadz-annonce-octobre-2026'

/**
 * Annonce « Nomenclature octobre 2026 + bilan de l'année », en tête de l'accueil, au
 * format des autres annonces (AnnonceRcp, AnnonceApplication) : vers l'article illustré.
 * Fermée par le visiteur, elle ne revient pas ; elle s'éteint seule après FIN.
 */
export function AnnonceOctobre2026({ lang }: { lang: Lang }) {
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
    <aside className="annonce-rcp" aria-label={ar ? 'مدونة أكتوبر 2026' : 'Nomenclature octobre 2026'}>
      <span className="annonce-rcp-tag">{ar ? 'أكتوبر 2026' : 'Octobre 2026'}</span>
      <div className="annonce-rcp-texte">
        <strong>{ar ? '💊 المدونة الجديدة: مونجارو، 27 جديدًا و87 تعليقًا مؤقتًا' : '💊 Nouvelle nomenclature : Mounjaro, 27 nouveautés et 87 suspensions'}</strong>{' '}
        {ar
          ? 'وحصيلة 2026: 162 عرضًا جديدًا، 61 % مصنّعة في الجزائر.'
          : 'Et le bilan 2026 : 162 nouvelles présentations, dont 61 % fabriquées en Algérie.'}
        <span className="annonce-rcp-liens">
          <Link href={`/articles/${ARTICLE_OCTOBRE_2026_SLUG}${ar ? '-ar' : ''}`}>{ar ? 'الجديد، جدول المقارنة والحصيلة ←' : 'Nouveautés, fiche comparative et bilan →'}</Link>
        </span>
      </div>
      <button type="button" className="annonce-rcp-fermer" onClick={fermer} aria-label={ar ? 'إغلاق' : 'Fermer l’annonce'}>×</button>
    </aside>
  )
}
