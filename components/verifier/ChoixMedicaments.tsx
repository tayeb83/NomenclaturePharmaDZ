'use client'

import { useEffect, useRef, useState } from 'react'
import type { Lang } from '@/lib/i18n'
import type { SuggestionMedicament } from '@/lib/verifier'
import { MAX_MEDICAMENTS } from '@/lib/verifier-params'

export type Medicament = { nom: string; dci: string }

/** Un seul champ pour les marques et les substances ; chaque choix devient une étiquette que l'on retire d'un clic. */
export function ChoixMedicaments({ id, label, choisis, onChange, lang }: {
  id: string; label: string; choisis: Medicament[]; onChange: (m: Medicament[]) => void; lang: Lang
}) {
  const t = (fr: string, ar: string) => (lang === 'ar' ? ar : fr)
  const [q, setQ] = useState('')
  const [liste, setListe] = useState<SuggestionMedicament[]>([])
  const [etat, setEtat] = useState<'repos' | 'vide' | 'erreur'>('repos')
  const [ouvert, setOuvert] = useState(false)
  const [actif, setActif] = useState(0)
  const champ = useRef<HTMLInputElement>(null)
  const plein = choisis.length >= MAX_MEDICAMENTS

  useEffect(() => {
    const texte = q.trim()
    setListe([]); setEtat('repos')
    if (texte.length < 2) return
    const ctrl = new AbortController()
    const h = setTimeout(async () => {
      try {
        const r = await fetch(`/api/verifier/suggestions?${new URLSearchParams({ q: texte })}`, { signal: ctrl.signal })
        if (!r.ok) { setEtat('erreur'); return }
        const s: SuggestionMedicament[] = (await r.json()).suggestions
        setListe(s); setActif(0); setOuvert(true); setEtat(s.length ? 'repos' : 'vide')
      } catch { if (!ctrl.signal.aborted) setEtat('erreur') }
    }, 200)
    return () => { clearTimeout(h); ctrl.abort() }
  }, [q])

  const ajouter = (s: SuggestionMedicament) => {
    if (!choisis.some(c => c.dci === s.dci && c.nom === s.nom)) onChange([...choisis, { nom: s.nom, dci: s.dci }])
    setQ(''); setOuvert(false)
    champ.current?.focus()
  }

  return (
    <div className="vf-choix">
      <label htmlFor={id}>{label}</label>
      {choisis.length > 0 && (
        <ul className="vf-etiquettes">
          {choisis.map((m, i) => (
            <li key={`${m.nom}|${m.dci}`}>
              <span dir="ltr"><b>{m.nom}</b>{m.nom !== m.dci && <small>{m.dci}</small>}</span>
              <button type="button" aria-label={t(`Retirer ${m.nom}`, `إزالة ${m.nom}`)} onClick={() => onChange(choisis.filter((_, k) => k !== i))}>✕</button>
            </li>
          ))}
        </ul>
      )}
      {plein ? <p className="vf-aide">{t(`${MAX_MEDICAMENTS} médicaments au maximum.`, `${MAX_MEDICAMENTS} أدوية كحد أقصى.`)}</p> : (
        <div className="vf-champ">
          <input
            ref={champ} id={id} type="search" autoComplete="off" value={q} role="combobox" aria-autocomplete="list"
            aria-expanded={ouvert && liste.length > 0} aria-controls={`${id}-liste`}
            aria-activedescendant={ouvert && liste[actif] ? `${id}-${actif}` : undefined}
            placeholder={choisis.length ? t('Ajouter un autre médicament…', 'أضف دواءً آخر…') : t('Marque ou substance, ex. Doliprane, ibuprofène', 'اسم تجاري أو مادة فعالة')}
            onChange={e => setQ(e.target.value)} onFocus={() => setOuvert(true)} onBlur={() => setTimeout(() => setOuvert(false), 150)}
            onKeyDown={e => {
              if (e.key === 'Escape') setOuvert(false)
              if (!ouvert || !liste.length) return
              if (e.key === 'ArrowDown') { e.preventDefault(); setActif(a => (a + 1) % liste.length) }
              if (e.key === 'ArrowUp') { e.preventDefault(); setActif(a => (a + liste.length - 1) % liste.length) }
              if (e.key === 'Enter') { e.preventDefault(); ajouter(liste[actif]) }
            }}
          />
          {ouvert && liste.length > 0 && (
            <ul id={`${id}-liste`} role="listbox" className="vf-liste">
              {liste.map((s, i) => (
                <li key={`${s.marque}|${s.nom}|${s.dci}`} id={`${id}-${i}`} role="option" aria-selected={i === actif}
                  className={i === actif ? 'on' : ''} onMouseEnter={() => setActif(i)} onMouseDown={e => { e.preventDefault(); ajouter(s) }}>
                  <b dir="ltr">{s.nom}</b><small dir="auto">{s.marque ? s.dci : t('Substance', 'مادة فعالة')}</small>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
      {etat !== 'repos' && (
        <p className="vf-aide" role="status">
          {etat === 'vide' ? t('Aucun médicament de ce nom dans la nomenclature algérienne.', 'لا يوجد دواء بهذا الاسم في المدونة الجزائرية.')
            : t('Recherche impossible. Réessayez.', 'تعذر البحث. أعد المحاولة.')}
        </p>
      )}
    </div>
  )
}
