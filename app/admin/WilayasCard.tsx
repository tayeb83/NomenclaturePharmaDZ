'use client'

import { useState } from 'react'
import Link from 'next/link'
import type { EtatWilaya, WilayaGarde } from '@/lib/admin-dashboard-core'

const ETATS: [EtatWilaya, string][] = [['ok', 'à jour'], ['attention', 'à renouveler'], ['expire', 'planning expiré'], ['absent', 'sans planning']]

export default function WilayasCard({ wilayas }: { wilayas: WilayaGarde[] }) {
  // Au départ, la première wilaya qui demande une action.
  const [k, setK] = useState(() => Math.max(0, ['expire', 'attention'].map(e => wilayas.findIndex(w => w.etat === e)).find(i => i >= 0) ?? 0))
  const w = wilayas[k]
  return (
    <section className="adm-card">
      <h3>Plannings de garde par wilaya <Link href="/admin/garde/publication">Publier les gardes</Link></h3>
      <div className="db-wil">
        {wilayas.map((v, i) => (
          <button key={`${v.code}-${v.nom}`} type="button" className={v.etat} aria-pressed={i === k} aria-label={`${v.nom} : ${v.detail}`} onPointerEnter={() => setK(i)} onFocus={() => setK(i)} onClick={() => setK(i)}>{v.code}</button>
        ))}
      </div>
      <p className="db-wil-l"><b>{w.nom}</b> : {w.detail}</p>
      <ul className="db-leg">
        {ETATS.map(([e, t]) => <li key={e}><i className={e} />{wilayas.filter(v => v.etat === e).length} {t}</li>)}
      </ul>
    </section>
  )
}
