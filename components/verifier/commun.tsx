'use client'

import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'
import { useLanguage } from '@/components/i18n/LanguageProvider'
import type { Emplacement, Outil } from '@/lib/outils-suivi-core'
import type { Medicament } from './ChoixMedicaments'
import { lireProvenance, suivre } from './suivi'

export const PAGES = { interactions: '/verifier-ordonnance', allergie: '/verifier-allergie' } as const

/** Adresse d'un outil déjà rempli : ?a=<allergie>&m=<substance>&m=<substance> */
export const lienOutil = (page: keyof typeof PAGES, dcis: string[] = [], allergie?: string) => {
  const p = new URLSearchParams([...(allergie ? [['a', allergie]] : []), ...dcis.map(d => ['m', d])])
  return `${PAGES[page]}${p.size ? `?${p}` : ''}`
}

/** Une substance reçue par l'adresse de la page ou par un exemple. */
export const enMedicament = (dci: string): Medicament => ({ nom: dci, dci })

export function useT() {
  const { lang } = useLanguage()
  return { lang, t: (fr: string, ar: string) => (lang === 'ar' ? ar : fr) }
}

/**
 * Interroge `url` à chaque changement (null : rien à demander) et compte le résultat affiché : « verif » si le visiteur
 * a fait un choix sur la page, « exemple » si elle est arrivée déjà remplie. `cle` évite de recompter un même contenu.
 */
export function useVerification<T>(outil: Outil, url: string | null, cle: string | null, saisi: boolean) {
  const [res, setRes] = useState<{ url: string; data: T } | null>(null)
  const [erreur, setErreur] = useState<{ url: string; code: number } | null>(null)
  const [essai, setEssai] = useState(0)
  const de = useRef<Emplacement | null>(null)
  const comptes = useRef(new Set<string>())

  useEffect(() => { de.current ??= lireProvenance() }, [])
  useEffect(() => {
    setErreur(null)
    if (!url) return
    const ctrl = new AbortController()
    fetch(url, { signal: ctrl.signal }).then(async r => {
      if (!r.ok) { setErreur({ url, code: r.status }); return }
      const data = await r.json() as T
      if (ctrl.signal.aborted) return
      setRes({ url, data })
      const action = saisi ? 'verif' : 'exemple'
      if (cle && !comptes.current.has(`${action}|${cle}`)) {
        comptes.current.add(`${action}|${cle}`)
        suivre(outil, action, de.current ?? 'direct')
      }
    }).catch(() => { if (!ctrl.signal.aborted) setErreur({ url, code: 0 }) })
    return () => ctrl.abort()
  }, [url, essai]) // eslint-disable-line react-hooks/exhaustive-deps

  // un résultat ne s'affiche que pour la demande en cours, jamais pour la précédente
  const data = res && res.url === url ? res.data : null
  const code = erreur && erreur.url === url ? erreur.code : null
  return { data, erreur: code, enCours: !!url && !data && code === null, reessayer: () => setEssai(n => n + 1) }
}

export function Entete({ page, titre, chapeau }: { page: keyof typeof PAGES; titre: string; chapeau: string }) {
  const { t } = useT()
  return (
    <div className="page-header">
      <div className="container vf-page">
        <nav className="vf-onglets" aria-label={t('Outils de vérification', 'أدوات التحقق')}>
          <Link href={PAGES.interactions} aria-current={page === 'interactions' ? 'page' : undefined}>💊 {t('Interactions', 'التداخلات')}</Link>
          <Link href={PAGES.allergie} aria-current={page === 'allergie' ? 'page' : undefined}>🩺 {t('Allergie', 'الحساسية')}</Link>
        </nav>
        <h1>{titre}</h1>
        <p className="vf-chapeau">{chapeau}</p>
      </div>
    </div>
  )
}

export function Etat({ enCours, erreur, reessayer }: { enCours: boolean; erreur: number | null; reessayer: () => void }) {
  const { t } = useT()
  if (enCours) return <p className="vf-aide" role="status">{t('Vérification…', 'جارٍ التحقق…')}</p>
  if (erreur === null) return null
  return (
    <div className="vf-carte" role="alert">
      <b>{t('Vérification impossible : aucun résultat à lire.', 'تعذر التحقق: لا توجد نتيجة.')}</b>
      <p>{erreur === 429 ? t('Trop de demandes. Réessayez dans quelques minutes.', 'طلبات كثيرة. أعد المحاولة بعد دقائق.') : t('Vérifiez votre connexion, puis réessayez.', 'تحقق من الاتصال ثم أعد المحاولة.')}</p>
      <button type="button" className="vf-btn" onClick={reessayer}>{t('Réessayer', 'أعد المحاولة')}</button>
    </div>
  )
}
