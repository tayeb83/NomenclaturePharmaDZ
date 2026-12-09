'use client'

import { useCallback, useState, type ReactNode } from 'react'
import Link from 'next/link'
import { OBSERVATOIRE as D } from '@/lib/observatoire-data'
import { slugify } from '@/lib/slug'

/**
 * Observatoire du médicament en Algérie : graphiques interactifs calculés sur la
 * nomenclature nationale (lib/observatoire-data.ts, généré par scripts/build_observatoire.py).
 *
 * Graphiques dessinés à la main (HTML/SVG, sans bibliothèque) selon des règles fixes :
 * barres ≤ 18 px, extrémité arrondie de 4 px et base carrée, écart de 2 px entre segments,
 * une seule échelle par graphique, texte toujours dans les encres du site (jamais dans la
 * couleur des données), infobulle au survol et au clavier, tableau et CSV pour chaque graphique.
 * Palette validée (daltonisme, contraste) : bleu du site = fabriqué en Algérie,
 * laiton = importé.
 */

const C = {
  local: '#1d4e9e',
  import: '#b98425',
  grid: '#e2e8f0',
  ink: '#12233f',
  muted: '#5b6577',
  surface: '#ffffff',
}

const CARD: React.CSSProperties = { background: '#fff', border: '1.5px solid #e2e8f0', borderRadius: 12 }

const fmt = (n: number) => n.toLocaleString('fr-FR').replace(/\u202f/g, '\u00a0')
const pct = (n: number) => `${n.toLocaleString('fr-FR', { maximumFractionDigits: 1 })}\u00a0%`

// ─── Infobulle partagée ───────────────────────────────────────────────────────

type Tip = { x: number; y: number; title: string; rows: { k: string; v: string; color?: string }[] } | null
type ShowTip = (e: { clientX: number; clientY: number } | Element, title: string, rows: { k: string; v: string; color?: string }[]) => void

function Tooltip({ tip }: { tip: Tip }) {
  if (!tip) return null
  const left = Math.min(tip.x + 14, (typeof window !== 'undefined' ? window.innerWidth : 1200) - 250)
  return (
    <div role="status" style={{
      position: 'fixed', left, top: tip.y + 14, zIndex: 50, pointerEvents: 'none', maxWidth: 240,
      background: C.surface, border: '1px solid #cbd5e1', borderRadius: 8, padding: '8px 10px',
      boxShadow: '0 6px 20px rgba(18,35,63,.15)', fontSize: 13, color: C.ink,
    }}>
      <div style={{ fontWeight: 700, marginBottom: 4 }}>{tip.title}</div>
      {tip.rows.map(r => (
        <div key={r.k} style={{ display: 'flex', alignItems: 'center', gap: 8, lineHeight: 1.5 }}>
          {r.color && <span style={{ width: 12, height: 3, borderRadius: 2, background: r.color, flex: 'none' }} />}
          <b style={{ fontVariantNumeric: 'tabular-nums' }}>{r.v}</b>
          <span style={{ color: C.muted }}>{r.k}</span>
        </div>
      ))}
    </div>
  )
}

/** Propriétés d'une marque survolable : souris, clavier (focus) et lecteur d'écran. */
function hoverProps(show: ShowTip, hide: () => void, title: string, rows: { k: string; v: string; color?: string }[]) {
  return {
    tabIndex: 0,
    'aria-label': `${title} : ${rows.map(r => `${r.v} ${r.k}`).join(', ')}`,
    onPointerMove: (e: React.PointerEvent) => show(e, title, rows),
    onPointerLeave: hide,
    onFocus: (e: React.FocusEvent<Element>) => show(e.currentTarget, title, rows),
    onBlur: hide,
  }
}

// ─── Carte de graphique : titre = l'enseignement, tableau et CSV ─────────────

function csvOf(headers: string[], rows: (string | number)[][]): string {
  const esc = (v: string | number) => {
    const s = String(v)
    return /[";\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
  }
  return [headers, ...rows].map(r => r.map(esc).join(';')).join('\n')
}

function ChartCard({ id, title, sub, children, headers, rows, legend }: {
  id: string; title: string; sub: string; children: ReactNode
  headers: string[]; rows: (string | number)[][]; legend?: ReactNode
}) {
  const [table, setTable] = useState(false)
  const telecharger = () => {
    const blob = new Blob(['﻿' + csvOf(headers, rows)], { type: 'text/csv;charset=utf-8' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `dwadz-observatoire-${id}.csv`
    a.click()
    URL.revokeObjectURL(a.href)
  }
  return (
    <section id={id} style={{ ...CARD, padding: '18px 18px 14px', marginBottom: 18, scrollMarginTop: 80 }}>
      <h2 style={{ fontFamily: 'var(--font-display)', fontSize: 22, lineHeight: 1.25, color: C.ink, margin: 0 }}>{title}</h2>
      <p style={{ color: C.muted, fontSize: 14.5, margin: '6px 0 12px', lineHeight: 1.5 }}>{sub}</p>
      {legend}
      {table ? <DataTable headers={headers} rows={rows} /> : children}
      <div style={{ display: 'flex', gap: 14, marginTop: 12, fontSize: 13 }}>
        <button type="button" onClick={() => setTable(t => !t)} style={linkBtn}>
          {table ? 'Voir le graphique' : 'Voir les données'}
        </button>
        <button type="button" onClick={telecharger} style={linkBtn}>Télécharger (CSV)</button>
      </div>
    </section>
  )
}

const linkBtn: React.CSSProperties = {
  background: 'none', border: 0, padding: 0, color: 'var(--blue)', fontWeight: 700, cursor: 'pointer', font: 'inherit',
}

function DataTable({ headers, rows }: { headers: string[]; rows: (string | number)[][] }) {
  return (
    <div style={{ overflowX: 'auto', maxHeight: 420 }}>
      <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13.5 }}>
        <thead>
          <tr>{headers.map((h, i) => (
            <th key={h} style={{ textAlign: i ? 'right' : 'left', padding: '6px 8px', borderBottom: `1px solid ${C.grid}`, color: C.muted, position: 'sticky', top: 0, background: C.surface }}>{h}</th>
          ))}</tr>
        </thead>
        <tbody>
          {rows.map((r, ri) => (
            <tr key={ri}>{r.map((c, i) => (
              <td key={i} style={{ textAlign: i ? 'right' : 'left', padding: '5px 8px', borderBottom: `1px solid ${C.grid}`, fontVariantNumeric: 'tabular-nums' }}>
                {typeof c === 'number' ? fmt(c) : c}
              </td>
            ))}</tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function Legend({ items }: { items: { label: string; color: string }[] }) {
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px 16px', fontSize: 13, color: C.ink, marginBottom: 10 }}>
      {items.map(i => (
        <span key={i.label} style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
          <span style={{ width: 12, height: 12, borderRadius: 3, background: i.color }} />{i.label}
        </span>
      ))}
    </div>
  )
}

// ─── Barres horizontales (une série ou deux empilées) ────────────────────────

type HRow = { label: ReactNode; key: string; a: number; b?: number; value: string; tipTitle: string; tip: { k: string; v: string; color?: string }[] }

function HBars({ rows, max, show, hide, refLine, labelWidth = 210 }: {
  rows: HRow[]; max: number; show: ShowTip; hide: () => void
  refLine?: { at: number; label: string }; labelWidth?: number
}) {
  return (
    <div className="obs-hbars" style={{ position: 'relative', ['--obs-label' as string]: `${labelWidth}px` }}>
      {refLine && (
        <div className="obs-hrow obs-refrow" aria-hidden="true">
          <div />
          <div className="obs-htrack"><span className="obs-reflabel" style={{ left: `${(refLine.at / max) * 100}%` }}>{refLine.label}</span></div>
        </div>
      )}
      {rows.map(r => {
        const total = r.a + (r.b || 0)
        const wa = (r.a / max) * 100
        const wb = ((r.b || 0) / max) * 100
        return (
          <div key={r.key} className="obs-hrow" {...hoverProps(show, hide, r.tipTitle, r.tip)}>
            <div className="obs-hlabel">{r.label}</div>
            <div className="obs-htrack">
              {refLine && <span className="obs-ref" style={{ left: `${(refLine.at / max) * 100}%` }} aria-hidden="true" />}
              <span style={{ display: 'flex', gap: r.b ? 2 : 0, width: `${((total / max) * 100).toFixed(2)}%`, minWidth: total > 0 ? 3 : 0 }}>
                <span style={{ width: `${(wa / (wa + wb || 1)) * 100}%`, height: 18, background: C.local, borderRadius: r.b ? '0' : '0 4px 4px 0' }} />
                {r.b ? <span style={{ flex: 1, height: 18, background: C.import, borderRadius: '0 4px 4px 0' }} /> : null}
              </span>
              <span className="obs-hval">{r.value}</span>
            </div>
          </div>
        )
      })}
    </div>
  )
}

// ─── Colonnes empilées par année (SVG, une échelle) ──────────────────────────

function YearColumns({ show, hide }: { show: ShowTip; hide: () => void }) {
  const data = D.annees
  const W = 760, H = 280, padL = 40, padB = 28, padT = 10
  const max = Math.max(...data.map(d => d.local + d.import))
  const top = Math.ceil(max / 100) * 100
  const band = (W - padL) / data.length
  const bw = Math.min(16, band * 0.7)
  const y = (v: number) => padT + (H - padT - padB) * (1 - v / top)
  const ticks = [0, top / 4, top / 2, (3 * top) / 4, top]
  return (
    <svg viewBox={`0 0 ${W} ${H}`} style={{ width: '100%', height: 'auto', display: 'block' }} role="img"
      aria-label="Présentations actuellement enregistrées, par année d'enregistrement initial, fabriquées en Algérie et importées">
      {ticks.map(t => (
        <g key={t}>
          <line x1={padL} x2={W} y1={y(t)} y2={y(t)} stroke={C.grid} strokeWidth={1} />
          <text x={padL - 6} y={y(t) + 4} textAnchor="end" fontSize={11} fill={C.muted}>{fmt(t)}</text>
        </g>
      ))}
      {data.map((d, i) => {
        const x = padL + i * band + (band - bw) / 2
        const yl = y(d.local), yi = y(d.local + d.import)
        const hl = y(0) - yl
        const hi = Math.max(0, yl - yi - 2)
        const rows = [
          { k: 'fabriquées en Algérie', v: fmt(d.local), color: C.local },
          { k: 'importées', v: fmt(d.import), color: C.import },
        ]
        return (
          <g key={d.an} {...hoverProps(show, hide, `Enregistrées en ${d.an}`, rows)} style={{ outline: 'none' }}>
            <rect x={padL + i * band} y={padT} width={band} height={H - padT - padB} fill="transparent" />
            {/* importé en haut (extrémité arrondie), local à la base (carrée) */}
            {hi > 0 && <path d={roundTop(x, yi, bw, hi, 4)} fill={C.import} />}
            <rect x={x} y={yl} width={bw} height={hl} fill={C.local} rx={0} />
            {d.an % 5 === 0 && (
              <text x={x + bw / 2} y={H - 10} textAnchor="middle" fontSize={11} fill={C.muted}>{d.an}</text>
            )}
          </g>
        )
      })}
      <line x1={padL} x2={W} y1={y(0)} y2={y(0)} stroke="#94a3b8" strokeWidth={1} />
    </svg>
  )
}

function roundTop(x: number, y: number, w: number, h: number, r: number): string {
  const rr = Math.min(r, h, w / 2)
  return `M${x},${y + h}V${y + rr}Q${x},${y} ${x + rr},${y}H${x + w - rr}Q${x + w},${y} ${x + w},${y + rr}V${y + h}Z`
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function ObservatoireClient() {
  const [tip, setTip] = useState<Tip>(null)
  const show: ShowTip = useCallback((e, title, rows) => {
    if (e instanceof Element) {
      const r = e.getBoundingClientRect()
      setTip({ x: r.left + Math.min(r.width, 260) / 2, y: r.top + r.height / 2, title, rows })
    } else setTip({ x: e.clientX, y: e.clientY, title, rows })
  }, [])
  const hide = useCallback(() => setTip(null), [])

  const k = D.kpi
  const r = D.risque
  const sansLocal = Math.round((r.import_only / r.dci_total) * 100)
  const mono = Math.round((r.mono / r.dci_total) * 100)
  const classesAsc = [...D.classes]
  const classesImport = [...D.classes].sort((a, b) => b.dci_import_only - a.dci_import_only).slice(0, 12)
  const typesTotal = Object.values(D.types).reduce((s, v) => s + v, 0)
  const TYPES: { key: keyof typeof D.types; label: string; color: string }[] = [
    { key: 'GE', label: 'Génériques', color: C.local },
    { key: 'RE', label: 'Produits de référence', color: C.import },
    { key: 'BIO', label: 'Biomédicaments', color: '#1e8e8a' },
    { key: 'Non précisé', label: 'Non précisé', color: '#94a3b8' },
  ]
  const enreg = D.annees.filter(a => a.an >= 2016 && a.an <= 2025).reduce((s, a) => s + a.local + a.import, 0)

  return (
    <div onScroll={hide}>
      <Tooltip tip={tip} />

      {/* Chiffres clés */}
      <div className="obs-kpis">
        {[
          { v: fmt(k.presentations), l: 'présentations enregistrées' },
          { v: pct(k.local_pct), l: 'fabriquées en Algérie' },
          { v: fmt(k.dci), l: 'substances actives' },
          { v: `${sansLocal} %`, l: 'des substances sans aucune fabrication locale' },
          { v: fmt(k.labos), l: 'laboratoires titulaires' },
        ].map(x => (
          <div key={x.l} className="obs-kpi" style={CARD}>
            <div className="obs-kpi-v">{x.v}</div>
            <div className="obs-kpi-l">{x.l}</div>
          </div>
        ))}
      </div>

      <nav aria-label="Sommaire" className="obs-toc">
        <a href="#production-locale">Production locale</a>
        <a href="#dependance">Dépendance</a>
        <a href="#rupture">Risque de rupture</a>
        <a href="#laboratoires">Laboratoires</a>
        <a href="#pays">Pays</a>
        <a href="#enregistrements">Enregistrements</a>
        <a href="#types">Génériques</a>
      </nav>

      <ChartCard
        id="production-locale"
        title={`Production locale : de ${pct(classesAsc[classesAsc.length - 1].local_pct)} pour les antalgiques à ${pct(classesAsc[1].local_pct)} pour les produits de contraste`}
        sub={`Part des présentations fabriquées en Algérie, par classe thérapeutique de la nomenclature. Le trait vertical marque la moyenne nationale (${pct(k.local_pct)}). Survolez une barre pour le détail.`}
        headers={['Classe', 'Présentations', 'Fabriquées en Algérie', 'Part locale (%)', 'Substances actives', 'Substances sans fabrication locale']}
        rows={classesAsc.map(c => [`${c.code} · ${c.label}`, c.n, c.local, c.local_pct, c.dci, c.dci_import_only])}
      >
        <HBars
          show={show} hide={hide} max={100}
          refLine={{ at: k.local_pct, label: `moyenne ${pct(k.local_pct)}` }}
          rows={classesAsc.map(c => ({
            key: c.code,
            label: <><span style={{ color: C.muted }}>{c.code}</span> {c.label}</>,
            a: c.local_pct,
            value: pct(c.local_pct),
            tipTitle: `${c.code} · ${c.label}`,
            tip: [
              { k: 'fabriquées en Algérie', v: pct(c.local_pct) },
              { k: 'présentations au total', v: fmt(c.n) },
              { k: 'substances sans fabrication locale', v: `${fmt(c.dci_import_only)} sur ${fmt(c.dci)}` },
            ],
          }))}
        />
      </ChartCard>

      <ChartCard
        id="dependance"
        title={`${fmt(r.import_only)} substances actives n’ont aucune présentation fabriquée en Algérie`}
        sub={`Soit ${sansLocal} % des ${fmt(r.dci_total)} substances de la nomenclature. Les classes qui en comptent le plus : la dépendance aux importations y est structurelle.`}
        headers={['Classe', 'Substances sans fabrication locale', 'Substances au total']}
        rows={classesImport.map(c => [`${c.code} · ${c.label}`, c.dci_import_only, c.dci])}
      >
        <HBars
          show={show} hide={hide} max={Math.max(...classesImport.map(c => c.dci_import_only))}
          rows={classesImport.map(c => ({
            key: c.code,
            label: c.label,
            a: c.dci_import_only,
            value: fmt(c.dci_import_only),
            tipTitle: `${c.code} · ${c.label}`,
            tip: [
              { k: 'substances sans fabrication locale', v: fmt(c.dci_import_only) },
              { k: 'substances dans la classe', v: fmt(c.dci) },
            ],
          }))}
        />
      </ChartCard>

      <ChartCard
        id="rupture"
        title={`${mono} % des substances actives dépendent d’un seul laboratoire`}
        sub={`${fmt(r.mono)} substances n’ont qu’un titulaire de décision d’enregistrement, dont ${fmt(r.mono_import)} uniquement importées : au moindre arrêt de ce fournisseur, il n’y a pas d’alternative enregistrée. À l’inverse, ${fmt(D.concurrence[3].n)} substances comptent 10 titulaires ou plus.`}
        headers={['Nombre de titulaires', 'Substances actives']}
        rows={D.concurrence.map(c => [c.k, c.n])}
      >
        <HBars
          show={show} hide={hide} max={Math.max(...D.concurrence.map(c => c.n))} labelWidth={150}
          rows={D.concurrence.map(c => ({
            key: c.k, label: c.k, a: c.n, value: fmt(c.n),
            tipTitle: c.k,
            tip: [{ k: 'substances actives', v: fmt(c.n) }, { k: 'du total', v: pct(Math.round((c.n / r.dci_total) * 1000) / 10) }],
          }))}
        />
        <div style={{ marginTop: 14, fontSize: 13.5, color: C.muted }}>
          Les plus concurrentielles :{' '}
          {D.dci_top.slice(0, 6).map((d, i) => (
            <span key={d.dci}>{i ? ', ' : ''}<b style={{ color: C.ink }}>{d.dci.toLowerCase()}</b> ({d.titulaires})</span>
          ))}.
        </div>
      </ChartCard>

      <ChartCard
        id="laboratoires"
        title="Les 15 premiers laboratoires titulaires"
        sub="Nombre de présentations enregistrées par laboratoire titulaire de la décision d’enregistrement, selon le lieu de fabrication. Cliquez sur un laboratoire pour voir tous ses produits."
        legend={<Legend items={[{ label: 'Fabriquées en Algérie', color: C.local }, { label: 'Importées', color: C.import }]} />}
        headers={['Laboratoire', 'Présentations', 'Fabriquées en Algérie', 'Importées', 'Pays']}
        rows={D.labos.map(l => [l.labo, l.n, l.local, l.n - l.local, l.pays])}
      >
        <HBars
          show={show} hide={hide} max={Math.max(...D.labos.map(l => l.n))} labelWidth={240}
          rows={D.labos.map(l => ({
            key: l.labo,
            label: <Link href={`/laboratoire/${slugify(l.labo)}`} style={{ color: C.ink, textDecoration: 'none' }}>{l.labo}</Link>,
            a: l.local, b: l.n - l.local || undefined,
            value: fmt(l.n),
            tipTitle: l.labo,
            tip: [
              { k: 'fabriquées en Algérie', v: fmt(l.local), color: C.local },
              { k: 'importées', v: fmt(l.n - l.local), color: C.import },
            ],
          }))}
        />
      </ChartCard>

      <ChartCard
        id="pays"
        title={`D’où viennent les ${fmt(D.import_total)} présentations importées ?`}
        sub="Pays du laboratoire titulaire de la décision d’enregistrement, pour les présentations importées. La France reste le premier partenaire, l’Inde le deuxième."
        headers={['Pays du titulaire', 'Présentations importées', 'Part (%)']}
        rows={D.pays_import.map(p => [p.pays, p.n, Math.round((p.n / D.import_total) * 1000) / 10])}
      >
        <HBars
          show={show} hide={hide} max={Math.max(...D.pays_import.map(p => p.n))} labelWidth={200}
          rows={D.pays_import.map(p => ({
            key: p.pays, label: p.pays, a: p.n, value: fmt(p.n),
            tipTitle: p.pays,
            tip: [{ k: 'présentations importées', v: fmt(p.n) }, { k: 'des importations', v: pct(Math.round((p.n / D.import_total) * 1000) / 10) }],
          }))}
        />
      </ChartCard>

      <ChartCard
        id="enregistrements"
        title={`${fmt(enreg)} présentations enregistrées entre 2016 et 2025, toujours sur le marché`}
        sub="Présentations de la nomenclature actuelle selon l’année de leur enregistrement initial. Les produits retirés depuis n’y figurent plus : les années anciennes sont donc sous-représentées. La dernière colonne, 2026, est une année incomplète (jusqu’à octobre)."
        legend={<Legend items={[{ label: 'Fabriquées en Algérie', color: C.local }, { label: 'Importées', color: C.import }]} />}
        headers={['Année', 'Fabriquées en Algérie', 'Importées', 'Total']}
        rows={D.annees.map(a => [String(a.an), a.local, a.import, a.local + a.import])}
      >
        <YearColumns show={show} hide={hide} />
      </ChartCard>

      <ChartCard
        id="types"
        title={`${pct(Math.round((D.types.GE / typesTotal) * 1000) / 10)} de génériques, ${fmt(D.types.BIO)} biomédicaments`}
        sub="Répartition des présentations par type dans la nomenclature (GE générique, RE produit de référence, BIO biomédicament)."
        headers={['Type', 'Présentations', 'Part (%)']}
        rows={TYPES.map(t => [t.label, D.types[t.key], Math.round((D.types[t.key] / typesTotal) * 1000) / 10])}
        legend={<Legend items={TYPES.map(t => ({ label: t.label, color: t.color }))} />}
      >
        <div style={{ display: 'flex', gap: 2, height: 28 }} role="img" aria-label={TYPES.map(t => `${t.label} ${fmt(D.types[t.key])}`).join(', ')}>
          {TYPES.map(t => {
            const v = D.types[t.key]
            const p = (v / typesTotal) * 100
            return (
              <div key={t.key} {...hoverProps(show, hide, t.label, [{ k: 'présentations', v: fmt(v) }, { k: 'du total', v: pct(Math.round(p * 10) / 10) }])}
                style={{ width: `${p}%`, background: t.color, borderRadius: 4, color: '#fff', fontSize: 12.5, fontWeight: 700, display: 'flex', alignItems: 'center', paddingLeft: 8, overflow: 'visible', whiteSpace: 'nowrap', outline: 'none' }}>
                {p > 12 ? `${Math.round(p)} %` : ''}
              </div>
            )
          })}
        </div>
      </ChartCard>

      {/* Méthode, citation, appel aux professionnels */}
      <section style={{ ...CARD, padding: 18, marginBottom: 18, fontSize: 14, lineHeight: 1.6, color: 'var(--slate-700)' }}>
        <h2 style={{ fontFamily: 'var(--font-display)', fontSize: 20, color: C.ink, margin: '0 0 6px' }}>Méthode et source</h2>
        <p style={{ margin: '0 0 8px' }}>
          Source : <b>{D.source}</b> (Ministère de l’Industrie pharmaceutique). Une <b>présentation</b> est une ligne de la nomenclature
          (un dosage, une forme, un conditionnement). « Fabriquée en Algérie » correspond au statut <b>F</b>, « importée » au statut <b>I</b>.
          Les <b>substances actives</b> regroupent les écritures d’une même DCI (sels, hydrates, « exprimé en ») ; les associations comptent
          comme une substance. Les <b>classes</b> suivent les deux premiers chiffres du code de la nomenclature ; leurs intitulés sont donnés par DwaDZ.
        </p>
        <p style={{ margin: 0 }}>
          Pour citer : <i>DwaDZ, Observatoire du médicament en Algérie, d’après la nomenclature nationale ({D.version}), dzair-pharma.net/observatoire.</i>
        </p>
      </section>

      <section style={{ ...CARD, padding: 18, marginBottom: 24, borderInlineStart: '4px solid var(--brass)' }}>
        <h2 style={{ fontFamily: 'var(--font-display)', fontSize: 20, color: C.ink, margin: '0 0 6px' }}>Laboratoires, institutions : une analyse sur mesure ?</h2>
        <p style={{ margin: '0 0 10px', fontSize: 14.5, color: 'var(--slate-700)', lineHeight: 1.6 }}>
          Positionnement d’un portefeuille, concurrence sur une substance, suivi des nouveautés et des retraits, données de la nomenclature
          structurées et versionnées par API : DwaDZ prépare des analyses pour les laboratoires, distributeurs et institutions.
        </p>
        <Link href="/pro" style={{ display: 'inline-block', background: 'var(--blue)', color: '#fff', fontWeight: 700, padding: '9px 16px', borderRadius: 10, textDecoration: 'none' }}>Découvrir l’Espace Pro →</Link>
      </section>

      <style>{`
        .obs-kpis { display: grid; grid-template-columns: repeat(5, 1fr); gap: 12px; margin-bottom: 14px; }
        .obs-kpi { padding: 14px; }
        .obs-kpi-v { font-size: 30px; font-weight: 800; color: var(--navy); line-height: 1.1; }
        .obs-kpi-l { font-size: 13px; color: var(--slate-500); margin-top: 4px; line-height: 1.35; }
        .obs-toc { display: flex; flex-wrap: wrap; gap: 6px 14px; margin: 0 0 16px; font-size: 14px; }
        .obs-toc a { color: var(--blue); font-weight: 700; text-decoration: none; }
        .obs-hrow { display: grid; grid-template-columns: var(--obs-label) 1fr; align-items: center; gap: 10px; padding: 3px 0; outline: none; border-radius: 4px; }
        .obs-hrow:hover, .obs-hrow:focus-visible { background: #f1f5f9; }
        .obs-hlabel { font-size: 13.5px; color: ${C.ink}; text-align: right; line-height: 1.25; overflow-wrap: anywhere; }
        .obs-htrack { position: relative; display: flex; align-items: center; gap: 8px; min-height: 22px; }
        .obs-hval { font-size: 12.5px; font-weight: 700; color: ${C.ink}; white-space: nowrap; font-variant-numeric: tabular-nums; }
        .obs-ref { position: absolute; top: -3px; bottom: -3px; width: 1px; background: #64748b; pointer-events: none; }
        .obs-refrow:hover { background: none; }
        .obs-reflabel { position: absolute; transform: translateX(-50%); bottom: 0; font-size: 12px; color: var(--slate-500); white-space: nowrap; }
        .obs-hval { position: relative; z-index: 1; background: #fff; padding: 0 3px; border-radius: 3px; }
        @media (max-width: 760px) {
          .obs-kpis { grid-template-columns: repeat(2, 1fr); }
          .obs-hrow { grid-template-columns: 1fr; gap: 2px; padding: 4px 0; }
          .obs-hlabel { text-align: left; }
        }
      `}</style>
    </div>
  )
}
