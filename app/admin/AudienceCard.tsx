'use client'

import { useState } from 'react'
import Link from 'next/link'
import type { Audience } from '@/lib/admin-dashboard'
import { evolution, hautEchelle, somme, tauxAboutie, type Serie } from '@/lib/admin-dashboard-core'

const nf = new Intl.NumberFormat('fr-FR')
const nf1 = new Intl.NumberFormat('fr-FR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })
const jour = (d: string, o: Intl.DateTimeFormatOptions) => new Date(`${d}T00:00:00Z`).toLocaleDateString('fr-FR', { ...o, timeZone: 'UTC' })
const signe = (v: number) => `${v < 0 ? '−' : '+'}${nf1.format(Math.abs(v))}`

type Mesure = { nom: string; pct?: boolean; now: Serie; prev: Serie; total: number | null; delta: number | null }

/** Une ligne brisée par suite de jours mesurés. */
function segments(s: Serie, x: (i: number) => number, y: (v: number) => number): string[] {
  const out: string[][] = [[]]
  s.forEach((v, i) => { if (v === null) out.push([]); else out[out.length - 1].push(`${x(i).toFixed(1)},${y(v).toFixed(1)}`) })
  return out.filter(p => p.length).map(p => p.join(' '))
}

export default function AudienceCard({ audience: a }: { audience: Audience }) {
  const [choix, setChoix] = useState(0)
  const [survol, setSurvol] = useState<number | null>(null)

  const simple = (nom: string, s: Serie): Mesure => {
    const now = s.slice(30), prev = s.slice(0, 30)
    return { nom, now, prev, total: somme(now), delta: evolution(now, prev) }
  }
  const mesures: Mesure[] = []
  if (a.visiteurs) mesures.push(simple('Visiteurs', a.visiteurs))
  mesures.push(simple('Pages vues', a.pages))
  if (a.recherches && a.abouties) {
    mesures.push(simple('Recherches', a.recherches))
    const { recherches, abouties } = a
    const taux = recherches.map((t, i) => (t ? (100 * (abouties[i] ?? 0)) / t : null))
    const total = tauxAboutie(abouties.slice(30), recherches.slice(30))
    const avant = recherches.slice(0, 30).includes(null) ? null : tauxAboutie(abouties.slice(0, 30), recherches.slice(0, 30))
    mesures.push({ nom: 'Recherches abouties', pct: true, now: taux.slice(30), prev: taux.slice(0, 30), total, delta: total !== null && avant !== null ? total - avant : null })
  }

  const m = mesures[choix]
  const comparable = m.delta !== null
  const visibles = [...m.now, ...(comparable ? m.prev : [])].filter((v): v is number => v !== null)
  const [bas, haut] = m.pct ? [Math.max(0, Math.floor((Math.min(100, ...visibles) - 1) / 20) * 20), 100] : [0, hautEchelle(Math.max(0, ...visibles))]
  const x = (i: number) => (i * 1000) / 29
  const y = (v: number) => 240 - ((v - bas) / (haut - bas)) * 240
  const fmt = (v: number | null) => (v === null ? 'pas de mesure' : m.pct ? `${nf1.format(v)} %` : nf.format(v))
  const i = survol ?? 29
  const jours = a.jours.slice(30)
  const lignes = segments(m.now, x, y)

  function clavier(e: React.KeyboardEvent) {
    const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0
    if (d) { e.preventDefault(); setSurvol(Math.min(29, Math.max(0, i + d))) }
  }

  return (
    <section className="adm-card db-aud" aria-label="Audience sur 30 jours">
      <div className="db-mes">
        {mesures.map((k, n) => (
          <button key={k.nom} type="button" aria-pressed={n === choix} onClick={() => setChoix(n)}>
            <small>{k.nom}</small>
            <b>{k.total === null ? '—' : k.pct ? `${nf1.format(k.total)} %` : nf.format(k.total)}</b>
            <span className={k.delta === null ? 'adm-mu' : k.delta >= 0 ? 'adm-up' : 'adm-dn'}>
              {k.delta === null ? 'Pas encore comparable' : k.pct ? `${signe(k.delta)} points sur 30 jours` : `${signe(k.delta)} % sur 30 jours`}
            </span>
          </button>
        ))}
      </div>
      <div className="db-graphe">
        <div className="db-lect" aria-live="polite">
          <b>{jour(jours[i], { weekday: 'long', day: 'numeric', month: 'long' })}{i === 29 ? ' (en cours)' : ''}</b>
          <span><i />30 derniers jours : <b>{fmt(m.now[i])}</b></span>
          {comparable && <span className="adm-mu"><i className="av" />30 jours d’avant : {fmt(m.prev[i])}</span>}
          <Link href="/admin/analytics">Audience détaillée</Link>
        </div>
        <div className="db-plot">
          <div className="db-y" aria-hidden>{[4, 3, 2, 1, 0].map(k => { const v = bas + ((haut - bas) * k) / 4; return <span key={k}>{m.pct ? `${v} %` : nf.format(v)}</span> })}</div>
          <div className="db-zone" tabIndex={0} role="group" aria-label={`${m.nom} par jour. Flèches gauche et droite pour lire chaque jour.`} onKeyDown={clavier} onBlur={() => setSurvol(null)}
            onPointerMove={e => { const r = e.currentTarget.getBoundingClientRect(); setSurvol(Math.min(29, Math.max(0, Math.round(((e.clientX - r.left) / r.width) * 29)))) }}
            onPointerLeave={() => setSurvol(null)}>
            <svg viewBox="0 0 1000 240" preserveAspectRatio="none" aria-hidden>
              <path d="M0 0H1000M0 60H1000M0 120H1000M0 180H1000M0 240H1000" className="grille" />
              {lignes.map((p, n) => { const pts = p.split(' '); return <polygon key={n} className="aire" points={`${pts[0].split(',')[0]},240 ${p} ${pts[pts.length - 1].split(',')[0]},240`} /> })}
              {comparable && segments(m.prev, x, y).map((p, n) => <polyline key={n} className="avant" points={p} />)}
              {lignes.map((p, n) => <polyline key={n} className="ligne" points={p} />)}
            </svg>
            <span className="db-curseur" style={{ left: `${(100 * i) / 29}%` }} />
            {m.now[i] !== null && <span className="db-point" style={{ left: `${(100 * i) / 29}%`, top: `${(100 * y(m.now[i] as number)) / 240}%` }} />}
          </div>
          <div className="db-x" aria-hidden>{[0, 7, 15, 22, 29].map(k => <span key={k} style={{ left: `${(100 * k) / 29}%` }}>{jour(jours[k], { day: 'numeric', month: 'short' })}</span>)}</div>
        </div>
      </div>
    </section>
  )
}
