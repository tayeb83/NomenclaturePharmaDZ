'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import type { Lang } from '@/lib/i18n'

/** Dernier jour d'affichage de l'annonce : passé cette date, elle disparaît d'elle-même. */
const FIN = '2027-01-31'
const CLE = 'dwadz-annonce-rcp-30s'
export const ARTICLE_RCP_SLUG = 'rcp-en-30-secondes-notice-medicament-algerie'

/**
 * Annonce de la carte « RCP en 30 secondes », au-dessus de la recherche de l'accueil :
 * lien vers l'exemple (DOLIPRANE 1000 mg, par /rcp-exemple) et vers l'article. Fermée
 * par le visiteur, elle ne revient pas (navigateur) ; elle s'éteint seule après FIN.
 */
export function AnnonceRcp({ lang }: { lang: Lang }) {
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
        <strong>{ar ? '📄 RCP في 30 ثانية' : '📄 Le RCP en 30 secondes'}</strong>{' '}
        {ar
          ? 'الجرعات، موانع الاستعمال، الحمل، الكلى… أهم ما في النشرة الرسمية، يراجعه صيدلي، مع رقم الصفحة في المستند.'
          : 'Posologie, contre-indications, grossesse, rein… l’essentiel de la notice officielle, relu par un pharmacien, avec la page du PDF.'}
        <span className="annonce-rcp-liens">
          <a href={ar ? '/rcp-exemple?lang=ar' : '/rcp-exemple'}>{ar ? 'مثال: DOLIPRANE 1000 ←' : 'Voir l’exemple : DOLIPRANE 1000 →'}</a>
          <Link href={`/articles/${ARTICLE_RCP_SLUG}${ar ? '-ar' : ''}`}>{ar ? 'اقرأ المقال' : 'Lire l’article'}</Link>
        </span>
      </div>
      <button type="button" className="annonce-rcp-fermer" onClick={fermer} aria-label={ar ? 'إغلاق' : 'Fermer l’annonce'}>×</button>
    </aside>
  )
}
