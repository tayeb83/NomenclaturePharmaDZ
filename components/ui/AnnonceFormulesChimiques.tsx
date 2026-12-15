'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import type { Lang } from '@/lib/i18n'
import { ARTICLE_FORMULES_CHIMIQUES_SLUG } from '@/lib/articles-formules-chimiques'

/** Dernier jour d'affichage : passé cette date, l'annonce disparaît d'elle-même. */
const FIN = '2027-02-28'
const CLE = 'dwadz-annonce-formules-chimiques'

/**
 * Annonce « la molécule de chaque médicament sur sa fiche » (bloc Substance active — référentiel EMA),
 * en tête de l'accueil, sur une ligne comme les annonces précédentes (AnnonceOctobre2026, AnnonceRcp) :
 * vers l'article « Pour les amoureux des formules chimiques ».
 * Fermée par le visiteur, elle ne revient pas ; elle s'éteint seule après FIN.
 */
export function AnnonceFormulesChimiques({ lang }: { lang: Lang }) {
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
        <strong>{ar ? '🧪 الصيغة الكيميائية لكل دواء' : '🧪 La molécule de chaque médicament'}</strong>
        {ar ? ' في بطاقته' : ' sur sa fiche'}
        <span className="annonce-ligne-plus">{ar ? ': البنية وInChIKey' : ' : structure et InChIKey'}</span>
        {' · '}
        <Link href={`/articles/${ARTICLE_FORMULES_CHIMIQUES_SLUG}${ar ? '-ar' : ''}`}>{ar ? 'اقرأ ←' : 'Lire →'}</Link>
      </p>
      <button type="button" className="annonce-rcp-fermer" onClick={fermer} aria-label={ar ? 'إغلاق' : 'Fermer l’annonce'}>×</button>
    </aside>
  )
}
