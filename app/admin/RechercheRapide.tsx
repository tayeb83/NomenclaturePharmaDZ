'use client'

import { useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Search, X } from 'lucide-react'
import type { ResultatRapide } from '@/app/api/admin/recherche-rapide/route'
import { correspond } from '@/lib/admin-dashboard-core'
import { DIRECTS, GROUPES } from './nav'

type Ligne = { cle: string; titre: string; note: string; href: string; externe?: boolean }
const VIDE: ResultatRapide = { dci: [], marques: [], pharmacies: [] }

/** Fenêtre Ctrl K : pages de l'admin, DCI (avec leurs actions), marques et pharmacies de garde. */
export default function RechercheRapide({ ouverte, fermer, editeur }: { ouverte: boolean; fermer: () => void; editeur: boolean }) {
  const router = useRouter()
  const boite = useRef<HTMLDialogElement>(null)
  const [q, setQ] = useState('')
  const [res, setRes] = useState<{ q: string; r: ResultatRapide }>({ q: '', r: VIDE })
  const [erreur, setErreur] = useState(false)
  const [sel, setSel] = useState(0)
  const saisie = q.trim()

  useEffect(() => {
    const d = boite.current
    if (ouverte && d && !d.open) { setQ(''); setSel(0); d.showModal() }
    if (!ouverte && d?.open) d.close()
  }, [ouverte])

  useEffect(() => {
    setSel(0); setErreur(false)
    if (saisie.length < 2) return
    const ctrl = new AbortController()
    const t = setTimeout(async () => {
      try {
        const rep = await fetch(`/api/admin/recherche-rapide?q=${encodeURIComponent(saisie)}`, { signal: ctrl.signal })
        if (!rep.ok) throw new Error()
        setRes({ q: saisie, r: await rep.json() })
      } catch {
        if (!ctrl.signal.aborted) setErreur(true)
      }
    }, 200)
    return () => { clearTimeout(t); ctrl.abort() }
  }, [saisie])

  const r = saisie.length < 2 ? VIDE : res.r
  const enAttente = saisie.length >= 2 && res.q !== saisie && !erreur
  const pages: Ligne[] = [...DIRECTS.map(i => ({ ...i, groupe: '' })), ...GROUPES.flatMap(g => g.items.map(i => ({ ...i, groupe: g.title })))]
    .filter(i => !(i.adminOnly && editeur) && (saisie ? correspond(`${i.label} ${i.groupe} ${i.mots ?? ''}`, saisie) : !i.groupe || i.badge))
    .slice(0, 6)
    .map(i => ({ cle: i.href, titre: i.label, note: i.groupe, href: i.href }))
  const dci = r.dci[0]?.dci
  const e = encodeURIComponent
  const sections: { titre: string; lignes: Ligne[] }[] = [
    { titre: 'Pages', lignes: pages },
    { titre: 'Substances (DCI)', lignes: r.dci.map(d => ({ cle: `d-${d.dci}`, titre: d.dci, note: `Monographie, ${d.n} fiche${d.n > 1 ? 's' : ''}`, href: `/admin/monographies?dci=${e(d.dci)}` })) },
    {
      titre: dci ? `Actions sur ${dci}` : '',
      lignes: dci ? [
        { cle: 'a-int', titre: 'Voir ses interactions', note: 'Interactions', href: `/admin/interactions?q=${e(dci)}` },
        { cle: 'a-ppa', titre: 'Renseigner ses PPA', note: 'PPA', href: `/admin/ppa?q=${e(dci)}` },
      ] : [],
    },
    { titre: 'Marques', lignes: r.marques.map(m => ({ cle: m.href, titre: m.nom, note: m.detail, href: m.href, externe: true })) },
    { titre: 'Pharmacies de garde', lignes: r.pharmacies.map((p, k) => ({ cle: `p-${k}`, titre: p.nom, note: p.lieu, href: `/admin/garde?q=${e(p.nom)}` })) },
  ].filter(s => s.lignes.length)
  const plates = sections.flatMap(s => s.lignes)
  const actif = plates[Math.min(sel, plates.length - 1)]

  function ouvrir(l: Ligne) {
    fermer()
    // Autre page avec les mêmes composants montés : rechargement, pour que ?q= soit pris en compte.
    if (l.externe) window.open(l.href, '_blank', 'noopener')
    else if (l.href.split('?')[0] === window.location.pathname) window.location.assign(l.href)
    else router.push(l.href)
  }

  function clavier(ev: React.KeyboardEvent) {
    if (ev.key === 'ArrowDown' || ev.key === 'ArrowUp') {
      ev.preventDefault()
      if (plates.length) setSel(s => (Math.min(s, plates.length - 1) + (ev.key === 'ArrowDown' ? 1 : plates.length - 1)) % plates.length)
    } else if (ev.key === 'Enter' && actif) { ev.preventDefault(); ouvrir(actif) }
  }
  useEffect(() => { boite.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' }) }, [sel])

  return (
    <dialog ref={boite} className="adm-pal" aria-label="Recherche rapide" onClose={fermer} onClick={ev => { if (ev.target === ev.currentTarget) fermer() }}>
      <div className="adm-pal-in">
        <div className="adm-pal-q">
          <Search size={18} aria-hidden />
          <input autoFocus value={q} onChange={ev => setQ(ev.target.value)} onKeyDown={clavier} dir="auto" placeholder="Médicament, pharmacie, page" aria-label="Rechercher"
            role="combobox" aria-expanded aria-controls="adm-pal-liste" aria-activedescendant={actif ? `pal-${plates.indexOf(actif)}` : undefined} />
          <button type="button" onClick={fermer} aria-label="Fermer"><X size={18} aria-hidden /></button>
        </div>
        <div className="adm-pal-l" id="adm-pal-liste" role="listbox" aria-label="Résultats">
          {sections.map(s => (
            <div key={s.titre} role="group" aria-label={s.titre}>
              <h4>{s.titre}</h4>
              {s.lignes.map(l => {
                const k = plates.indexOf(l)
                return (
                  <div key={l.cle} id={`pal-${k}`} role="option" aria-selected={l === actif} className="adm-pal-o" onMouseMove={() => k !== sel && setSel(k)} onClick={() => ouvrir(l)}>
                    <span dir="auto">{l.titre}</span><small dir="auto">{l.note}</small>
                  </div>
                )
              })}
            </div>
          ))}
          {erreur ? <p role="alert">La recherche n’a pas répondu. Réessayez.</p> : enAttente ? <p>Recherche…</p> : !plates.length && <p>Aucun résultat pour « {saisie} ».</p>}
        </div>
      </div>
    </dialog>
  )
}
