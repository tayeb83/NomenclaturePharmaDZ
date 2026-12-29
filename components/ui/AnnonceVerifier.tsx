'use client'

import { useEffect, useState } from 'react'
import type { Lang } from '@/lib/i18n'
import { LienOutil, VuOutil } from '@/components/verifier/suivi'
import { AnnonceGooglePlay } from './AnnonceGooglePlay'

/** Dernier jour d'affichage : ensuite, l'annonce Google Play reprend sa place. */
const FIN = '2027-02-28'
const CLE = 'dwadz-annonce-verifier'

/** Annonce des deux outils de vérification, en tête de l'accueil. Une seule annonce à la fois : fermée ou terminée, elle laisse la suivante. */
export function AnnonceVerifier({ lang }: { lang: Lang }) {
  const [visible, setVisible] = useState(true)
  useEffect(() => {
    if (new Date().toISOString().slice(0, 10) > FIN) { setVisible(false); return }
    try { if (localStorage.getItem(CLE)) setVisible(false) } catch { /* stockage indisponible : l'annonce reste */ }
  }, [])
  if (!visible) return <AnnonceGooglePlay lang={lang} />
  const ar = lang === 'ar'
  const fermer = () => {
    setVisible(false)
    try { localStorage.setItem(CLE, '1') } catch { /* ignoré */ }
  }
  return (
    <VuOutil outil="interactions" de="annonce"><VuOutil outil="allergie" de="annonce">
      <aside className="annonce-rcp annonce-ligne" aria-label={ar ? 'جديد' : 'Nouveauté'}>
        <span className="annonce-rcp-tag">{ar ? 'جديد' : 'Nouveau'}</span>
        <p className="annonce-rcp-texte">
          <strong>{ar ? 'تحقق' : 'Vérifier'}<span className="annonce-ligne-plus">{ar ? ' قبل الصرف' : ' avant de dispenser'}</span></strong>
          {' · '}
          <LienOutil outil="interactions" de="annonce" href="/verifier-ordonnance">💊 {ar ? 'التداخلات ←' : 'Interactions →'}</LienOutil>
          {' · '}
          <LienOutil outil="allergie" de="annonce" href="/verifier-allergie">🩺 {ar ? 'الحساسية ←' : 'Allergie →'}</LienOutil>
        </p>
        <button type="button" className="annonce-rcp-fermer" onClick={fermer} aria-label={ar ? 'إغلاق' : 'Fermer l’annonce'}>×</button>
      </aside>
    </VuOutil></VuOutil>
  )
}
