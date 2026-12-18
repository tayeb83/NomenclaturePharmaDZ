'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { AnalyticsDashboard, Breakdown, DailyRow } from '@/lib/admin-analytics'
import { ALGERIA_WILAYAS } from '@/lib/wilayas'

// ─── Formatage ────────────────────────────────────────────────

const nf = new Intl.NumberFormat('fr-FR')
const nf1 = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 1 })
const fmt = (n: number | null | undefined) => (n === null || n === undefined ? '—' : nf.format(n))
const regionName = (() => {
  try {
    const dn = new Intl.DisplayNames(['fr'], { type: 'region' })
    return (code: string) => {
      try { return dn.of(code) || code } catch { return code }
    }
  } catch {
    return (code: string) => code
  }
})()
const flag = (code: string) =>
  /^[A-Z]{2}$/.test(code) ? String.fromCodePoint(...[...code].map(c => 0x1f1e6 + c.charCodeAt(0) - 65)) : '🌐'

function duration(sec: number | null): string {
  if (sec === null || sec === undefined) return '—'
  const s = Math.round(sec)
  if (s < 60) return `${s} s`
  const m = Math.floor(s / 60)
  return `${m} min ${String(s % 60).padStart(2, '0')}`
}

const parseDay = (d: string) => new Date(d + 'T12:00:00')
const dayShort = (d: string) => parseDay(d).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })
const dayLong = (d: string) => parseDay(d).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
const dayRow = (d: string) => parseDay(d).toLocaleDateString('fr-FR', { weekday: 'short', day: '2-digit', month: '2-digit', year: 'numeric' })
/** Vendredi et samedi : week-end en Algérie. */
const isWeekend = (d: string) => [5, 6].includes(parseDay(d).getDay())

function delta(cur: number | null, prev: number | null): number | null {
  if (cur === null || prev === null || !prev) return null
  return Math.round(((cur - prev) / prev) * 1000) / 10
}

const PERIODS = [
  { days: 1, label: 'Aujourd’hui' },
  { days: 7, label: '7 jours' },
  { days: 30, label: '30 jours' },
  { days: 90, label: '90 jours' },
  { days: 365, label: '12 mois' },
]

type Metric = 'visitors' | 'sessions' | 'pageviews'
const METRICS: Record<Metric, string> = { visitors: 'Visiteurs', sessions: 'Visites', pageviews: 'Pages vues' }

const DEVICE_LABELS: Record<string, string> = { mobile: 'Mobile', tablette: 'Tablette', ordinateur: 'Ordinateur' }
const APP_ACTION_LABELS: Record<string, string> = {
  '/app/ouverture': 'Ouvertures de l’appli',
  '/app/recherche': 'Recherches',
  '/app/fiche': 'Fiches médicament consultées',
  '/app/fiche-site': 'Clics vers la fiche du site',
}
const APP_SCREEN_LABELS: Record<string, string> = {
  recherche: 'Recherche', garde: 'Pharmacies de garde', annuaire: 'Annuaire', interactions: 'Interactions',
  critiques: 'Médicaments critiques', alertes: 'Alertes', actualites: 'Actualités', nomenclature: 'Nomenclature',
}
const APP_ORIGIN_LABELS: Record<string, string> = {
  'pwa-installee': 'Appli installée (écran d’accueil)',
  'pwa-navigateur': 'Ouverte dans le navigateur',
  'app-android-apk': 'APK Android (site)',
  'app-android-play': 'Android Google Play',
  'app-ios-play': 'iOS',
}
function appActionLabel(path: string): string {
  if (APP_ACTION_LABELS[path]) return APP_ACTION_LABELS[path]
  const screen = path.startsWith('/app/ecran/') ? path.slice('/app/ecran/'.length) : ''
  return screen ? `Écran : ${APP_SCREEN_LABELS[screen] || screen}` : path
}

// ─── Page ─────────────────────────────────────────────────────


/** « 16 · Alger » ; la wilaya est un code 01-58 stocké sans IP ni ville. */
const WILAYA_NOMS = new Map(ALGERIA_WILAYAS.map(w => [w.code, w.name_fr]))
function wilayaLabel(code: string): string {
  if (code === 'Inconnu') return 'Non déterminée'
  return `${code} · ${WILAYA_NOMS.get(code) ?? 'Wilaya inconnue'}`
}

export default function AnalyticsClient({ initialDays }: { initialDays: number }) {
  const [days, setDays] = useState(initialDays)
  const [data, setData] = useState<AnalyticsDashboard | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [metric, setMetric] = useState<Metric>('visitors')
  const reqId = useRef(0)

  const load = useCallback(async (windowDays: number, silent = false) => {
    const id = ++reqId.current
    if (!silent) setLoading(true)
    setError('')
    try {
      const res = await fetch(`/api/admin/analytics?days=${windowDays}`, { cache: 'no-store' })
      const payload = await res.json()
      if (id !== reqId.current) return
      if (!res.ok) setError(payload.error || 'Impossible de charger les statistiques')
      else setData(payload)
    } catch {
      if (id === reqId.current) setError('Erreur réseau lors du chargement des statistiques')
    } finally {
      if (id === reqId.current) setLoading(false)
    }
  }, [])

  useEffect(() => {
    load(days)
    const url = new URL(window.location.href)
    url.searchParams.set('days', String(days))
    window.history.replaceState(null, '', url)
    // Rafraîchissement discret chaque minute (bloc « en ce moment » et jour courant).
    const t = window.setInterval(() => { if (!document.hidden) load(days, true) }, 60_000)
    return () => window.clearInterval(t)
  }, [days, load])

  useEffect(() => {
    if (data && (!data.enriched || !data.trackingSince) && metric !== 'pageviews') setMetric('pageviews')
  }, [data, metric])

  const exportCsv = () => {
    if (!data) return
    const head = ['Jour', 'Visiteurs', 'Visites', 'Pages vues', 'Pages par visite', 'Taux de rebond (%)', 'Clics de recherche']
    const lines = data.daily.map(r => [
      r.day, r.visitors, r.sessions, r.pageviews,
      r.sessions ? (r.pageviews / r.sessions).toFixed(2).replace('.', ',') : '',
      r.bounceRate === null ? '' : String(r.bounceRate).replace('.', ','),
      r.searchClicks,
    ].join(';'))
    const blob = new Blob(['﻿' + [head.join(';'), ...lines].join('\n')], { type: 'text/csv;charset=utf-8' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `dwadz-audience-${data.daily[0]?.day}-${data.daily[data.daily.length - 1]?.day}.csv`
    a.click()
    URL.revokeObjectURL(a.href)
  }

  const t = data?.totals
  const pv = data?.previous
  // Visiteurs disponibles : migration appliquée ET collecte enrichie démarrée.
  const E = (data?.enriched ?? true) && (data ? !!data.trackingSince : true)
  const partialFrom = data?.trackingSince && data.trackingSince > data.periodStart ? new Date(data.trackingSince) : null

  return (
    <div className="adm-page an-page">
      <div className="adm-head">
        <div>
          <h1>Audience</h1>
          <p>Fréquentation du site public, en heure d’Alger. Visiteurs comptés sans cookie (empreinte anonyme renouvelée chaque jour).</p>
        </div>
        <div className="an-toolbar">
          <div className="an-seg" role="group" aria-label="Période">
            {PERIODS.map(p => (
              <button key={p.days} className={days === p.days ? 'on' : ''} onClick={() => setDays(p.days)} aria-pressed={days === p.days}>
                {p.label}
              </button>
            ))}
          </div>
          <button className="adm-btn" onClick={() => load(days)} disabled={loading}>{loading ? 'Chargement…' : 'Actualiser'}</button>
          <button className="adm-btn" onClick={exportCsv} disabled={!data}>Exporter CSV</button>
        </div>
      </div>

      {error && <div className="adm-msg err">{error}</div>}
      {data && !data.enriched && (
        <div className="adm-msg">
          Seules les <b>pages vues</b> sont disponibles. Pour activer visiteurs uniques, visites, rebond, sources, appareils et pays,
          exécutez <code>sql/45_analytics_visiteurs.sql</code> puis redéployez.
        </div>
      )}
      {data && data.enriched && !data.trackingSince && (
        <div className="adm-msg">
          La migration 45 est bien appliquée, mais <b>aucune page vue n’a encore été enregistrée avec une empreinte visiteur</b> :
          le site en production utilise encore l’ancien code de collecte. Visiteurs, visites, rebond, sources et appareils
          apparaîtront dès que cette version sera déployée en production. En attendant, seules les pages vues sont comptées.
        </div>
      )}
      {partialFrom && (
        <div className="adm-msg">
          Visiteurs et visites comptés depuis le {partialFrom.toLocaleString('fr-FR', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })} :
          sur la période choisie, les jours précédents n’ont que des pages vues, et les variations de ces indicateurs ne sont pas comparables.
        </div>
      )}
      {!data && loading && <div className="adm-card an-skel">Chargement des statistiques…</div>}

      {data && t && pv && (
        <>
          <div className="an-live">
            <span className="an-dot" aria-hidden />
            <b>{data.realtime.activeVisitors === null || !E ? '—' : fmt(data.realtime.activeVisitors)}</b>
            <span>visiteur{data.realtime.activeVisitors === 1 ? '' : 's'} en ce moment</span>
            <span className="an-sep">·</span>
            <span>{fmt(data.realtime.pageviews30m)} pages vues sur les 30 dernières minutes</span>
            <span className="an-upd">Mis à jour à {new Date(data.generatedAt).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}</span>
          </div>

          <div className="an-kpis">
            <Kpi label="Visiteurs uniques" value={E ? fmt(t.visitors) : '—'} d={E ? delta(t.visitors, pv.visitors) : null}
              hint="Somme des visiteurs uniques de chaque jour" active={metric === 'visitors'} onClick={E ? () => setMetric('visitors') : undefined} />
            <Kpi label="Visites" value={E ? fmt(t.sessions) : '—'} d={E ? delta(t.sessions, pv.sessions) : null}
              hint="Sessions : pause de plus de 30 min = nouvelle visite" active={metric === 'sessions'} onClick={E ? () => setMetric('sessions') : undefined} />
            <Kpi label="Pages vues" value={fmt(t.pageviews)} d={delta(t.pageviews, pv.pageviews)}
              active={metric === 'pageviews'} onClick={() => setMetric('pageviews')} />
            <Kpi label="Pages par visite" value={t.pagesPerSession === null ? '—' : nf1.format(t.pagesPerSession)} d={delta(t.pagesPerSession, pv.pagesPerSession)} />
            <Kpi label="Durée moyenne" value={duration(t.avgDuration)} d={delta(t.avgDuration, pv.avgDuration)}
              hint="Entre la première et la dernière page vue de la visite" />
            <Kpi label="Taux de rebond" value={t.bounceRate === null ? '—' : `${nf1.format(t.bounceRate)} %`} d={delta(t.bounceRate, pv.bounceRate)} invert
              hint="Visites d’une seule page (plus bas = mieux)" />
          </div>

          <div className="adm-card">
            <h3>
              <span>{METRICS[metric]} {data.hourly ? 'par heure, aujourd’hui' : 'par jour'}</span>
              <span className="an-seg sm" role="group" aria-label="Indicateur">
                {(Object.keys(METRICS) as Metric[]).filter(m => !data.hourly || m !== 'sessions').map(m => (
                  <button key={m} className={metric === m ? 'on' : ''} disabled={!E && m !== 'pageviews'} onClick={() => setMetric(m)}>{METRICS[m]}</button>
                ))}
              </span>
            </h3>
            {data.hourly
              ? <HourlyChart rows={data.hourly} metric={metric === 'sessions' ? 'pageviews' : metric} />
              : <DailyChart rows={data.daily} metric={metric} />}
            <p className="an-note">
              Chaque chiffre est compté sur le site public seulement (hors appli /app et hors administration), de minuit à maintenant en heure d’Alger.
              Variations calculées par rapport {data.days === 1 ? 'à hier à la même heure' : `aux ${data.days} jours précédents, arrêtés à la même heure`}. {data.hourly ? '' : 'Les barres claires signalent le week-end (vendredi, samedi).'}
            </p>
            <p className="an-note">
              <b>Comparaison avec AdSense :</b> {fmt(data.adsenseComparable.site)} pages du site
              {' + '}{fmt(data.adsenseComparable.appWeb)} ouvertures de l’appli /app dans un navigateur
              {' = '}<b>{fmt(data.adsenseComparable.total)}</b> pages chargées avec le code AdSense.
              L’appli Android (Play et APK) n’affiche pas AdSense. Écarts restants possibles : fuseau horaire du compte AdSense
              (souvent heure du Pacifique), autres sites du compte, robots que nous écartons, suivi bloqué côté navigateur.
            </p>
          </div>

          <DailyTable rows={data.daily} enriched={E} />

          <div className="an-grid">
            <div className="adm-card an-span2">
              <h3>Pages les plus consultées</h3>
              <TopPages rows={data.topPages} enriched={E} />
            </div>
            <div className="adm-card">
              <h3>Quand vient-on ? <small className="adm-mu">pages vues, heure d’Alger</small></h3>
              <Heatmap cells={data.heatmap} />
            </div>
          </div>

          <div className="an-grid three">
            <BarList title="Sources de trafic" rows={data.sources} unit="visites" empty={E ? undefined : data.enriched ? 'En attente du nouveau code de collecte en production.' : 'Nécessite la migration 45.'} />
            <BarList title="Pages d’entrée" rows={data.entryPages} unit="visites" empty={E ? undefined : data.enriched ? 'En attente du nouveau code de collecte en production.' : 'Nécessite la migration 45.'} />
            <BarList title="Rubriques" rows={data.sections} unit="pages vues" />
            <BarList title="Appareils" rows={data.devices.map(r => ({ ...r, label: DEVICE_LABELS[r.label] || r.label }))} unit="visiteurs" share />
            <BarList title="Pays" rows={data.countries.map(r => ({ ...r, label: r.label === 'Inconnu' ? '🌐 Inconnu' : `${flag(r.label)} ${regionName(r.label)}` }))} unit="visiteurs" share />
            <BarList
              title="Wilayas (visiteurs d’Algérie)"
              rows={(data.wilayas ?? []).map(r => ({ ...r, label: wilayaLabel(r.label) }))}
              limit={20}
              unit="visiteurs"
              share
              empty="Nécessite la migration 46 (sql/46_analytics_wilaya.sql), puis quelques visites. Localisation approximative déduite par l’hébergeur : le trafic mobile apparaît souvent à Alger."
            />
            <BarList title="Langue du site" rows={data.languages} unit="pages vues" share />
            <BarList title="Navigateurs" rows={data.browsers} unit="visiteurs" share />
            <BarList title="Systèmes" rows={data.os} unit="visiteurs" share />
            <RecentFeed rows={data.realtime.recent} />
          </div>

          <h2 className="an-h2">Recherche</h2>
          <div className="an-grid three">
            <div className="adm-card an-stat">
              <small>Clics sur un résultat de recherche</small>
              <b>{fmt(data.search.total)}</b>
              <Delta d={delta(data.search.total, data.search.previous)} />
              <small className="adm-mu">
                {t.sessions ? `${nf1.format((100 * data.search.total) / t.sessions)} clics pour 100 visites` : ''}
              </small>
            </div>
            <BarList title="Requêtes les plus fréquentes" rows={data.search.topQueries.map(q => ({ label: q.search_query, value: q.clicks }))} unit="clics" />
            <BarList title="Médicaments les plus cliqués" rows={data.search.topResults.map(r => ({ label: r.result_name, hint: r.result_dci, value: r.clicks }))} unit="clics" />
          </div>

          <h2 className="an-h2">Application mobile</h2>
          <div className="an-grid three">
            <div className="adm-card">
              <h3>Utilisateurs de l’appli par jour</h3>
              <MiniBars rows={data.app.daily.map(r => ({ day: r.day, n: E ? r.users : r.events }))} label={E ? 'utilisateurs' : 'événements'} />
            </div>
            <BarList title="Usage" rows={data.app.actions
              .slice()
              .sort((a, b) => Number(b.page_path in APP_ACTION_LABELS) - Number(a.page_path in APP_ACTION_LABELS) || b.n - a.n)
              .map(a => ({ label: appActionLabel(a.page_path), value: a.n }))} unit="" limit={12} />
            <BarList title="D’où l’ouvre-t-on ?" rows={data.app.origins.map(o => ({ label: APP_ORIGIN_LABELS[o.origin] || o.origin, value: o.n }))} unit="ouv." share />
            <BarList title="Fiches les plus consultées dans l’appli" rows={data.app.topFiches.map(f => ({ label: f.name, value: f.n }))} unit="vues" />
          </div>

          <details className="adm-card an-details">
            <summary>APIs les plus appelées</summary>
            <BarList bare rows={data.topApis.map(a => ({ label: `${a.method} ${a.api_path}`, value: a.calls }))} unit="appels" limit={20} />
          </details>
        </>
      )}
    </div>
  )
}

// ─── Indicateurs ──────────────────────────────────────────────

function Delta({ d, invert }: { d: number | null; invert?: boolean }) {
  if (d === null) return <span className="an-delta mu">— pas de comparaison</span>
  const good = invert ? d <= 0 : d >= 0
  return (
    <span className={`an-delta ${d === 0 ? 'mu' : good ? 'up' : 'dn'}`}>
      {d > 0 ? '▲' : d < 0 ? '▼' : '='} {nf1.format(Math.abs(d))} %
    </span>
  )
}

function Kpi({ label, value, d, hint, invert, active, onClick }: {
  label: string; value: string; d: number | null; hint?: string; invert?: boolean; active?: boolean; onClick?: () => void
}) {
  const Tag = onClick ? 'button' : 'div'
  return (
    <Tag className={`adm-card an-kpi${active ? ' on' : ''}${onClick ? ' click' : ''}`} onClick={onClick} title={hint}>
      <small>{label}</small>
      <b>{value}</b>
      <Delta d={d} invert={invert} />
    </Tag>
  )
}

// ─── Graphique quotidien ─────────────────────────────────────

/** Maximum d'axe divisible en 4 graduations entières et « rondes ». */
function niceMax(v: number): number {
  const raw = Math.max(1, v) / 4
  if (raw <= 1) return 4
  const p = 10 ** Math.floor(Math.log10(raw))
  for (const m of [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10]) {
    const step = m * p
    if (step >= raw && Number.isInteger(step)) return 4 * step
  }
  return 40 * p
}

function DailyChart({ rows, metric }: { rows: DailyRow[]; metric: Metric }) {
  const [hover, setHover] = useState<number | null>(null)
  const W = 960, H = 260, l = 48, r = 12, top = 12, b = 28
  const values = rows.map(row => row[metric])
  const max = niceMax(Math.max(1, ...values))
  const n = rows.length
  const slot = (W - l - r) / Math.max(1, n)
  const bw = Math.max(2, Math.min(28, slot - (n > 60 ? 1 : 2)))
  const y = (v: number) => top + (1 - v / max) * (H - top - b)
  const avg = n ? values.reduce((s, v) => s + v, 0) / n : 0
  const labelEvery = Math.ceil(n / 8)
  const hv = hover === null ? null : rows[hover]

  if (!n) return <p className="adm-mu">Aucune donnée.</p>

  return (
    <div className="an-chart" onMouseLeave={() => setHover(null)}>
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label={`${METRICS[metric]} par jour`}>
        {[0, 1, 2, 3, 4].map(k => (
          <g key={k}>
            <line x1={l} x2={W - r} y1={y((max * k) / 4)} y2={y((max * k) / 4)} className="an-grid-line" />
            <text x={l - 8} y={y((max * k) / 4) + 4} textAnchor="end">{nf.format((max * k) / 4)}</text>
          </g>
        ))}
        {rows.map((row, i) => {
          const x = l + i * slot + (slot - bw) / 2
          const v = row[metric]
          const h = Math.max(v > 0 ? 2 : 0, H - b - y(v))
          return (
            <g key={row.day}>
              <path
                d={roundedTop(x, H - b - h, bw, h, Math.min(4, bw / 2))}
                className={`an-bar${isWeekend(row.day) ? ' we' : ''}${hover === i ? ' hv' : ''}`}
              />
              {i % labelEvery === 0 && n > 1 && (
                <text x={x + bw / 2} y={H - 8} textAnchor="middle">{n <= 7 ? parseDay(row.day).toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric' }) : dayShort(row.day)}</text>
              )}
              <rect x={l + i * slot} y={top} width={slot} height={H - top - b} fill="transparent" onMouseEnter={() => setHover(i)} />
            </g>
          )
        })}
        {n > 1 && (
          <g>
            <line x1={l} x2={W - r} y1={y(avg)} y2={y(avg)} className="an-avg" />
            <text x={W - r} y={y(avg) - 5} textAnchor="end" className="an-avg-t">moyenne {nf1.format(avg)}</text>
          </g>
        )}
      </svg>
      {hv && hover !== null && (
        <div className="an-tip" style={{ left: `${((l + hover * slot + slot / 2) / W) * 100}%` }}>
          <b>{dayLong(hv.day)}</b>
          <div><span>Visiteurs</span><span>{fmt(hv.visitors)}</span></div>
          <div><span>Visites</span><span>{fmt(hv.sessions)}</span></div>
          <div><span>Pages vues</span><span>{fmt(hv.pageviews)}</span></div>
          <div><span>Rebond</span><span>{hv.bounceRate === null ? '—' : `${nf1.format(hv.bounceRate)} %`}</span></div>
          <div><span>Clics recherche</span><span>{fmt(hv.searchClicks)}</span></div>
        </div>
      )}
    </div>
  )
}

function HourlyChart({ rows, metric }: { rows: NonNullable<AnalyticsDashboard['hourly']>; metric: 'visitors' | 'pageviews' }) {
  const [hover, setHover] = useState<number | null>(null)
  const W = 960, H = 260, l = 48, r = 12, top = 12, b = 28
  const max = niceMax(Math.max(1, ...rows.map(x => x[metric])))
  const slot = (W - l - r) / 24
  const bw = slot - 6
  const y = (v: number) => top + (1 - v / max) * (H - top - b)
  const hv = hover === null ? null : rows.find(x => x.hour === hover)
  return (
    <div className="an-chart" onMouseLeave={() => setHover(null)}>
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label={`${METRICS[metric]} par heure aujourd’hui`}>
        {[0, 1, 2, 3, 4].map(k => (
          <g key={k}>
            <line x1={l} x2={W - r} y1={y((max * k) / 4)} y2={y((max * k) / 4)} className="an-grid-line" />
            <text x={l - 8} y={y((max * k) / 4) + 4} textAnchor="end">{nf.format((max * k) / 4)}</text>
          </g>
        ))}
        {Array.from({ length: 24 }, (_, h) => {
          const row = rows.find(x => x.hour === h)
          const x = l + h * slot + 3
          const v = row ? row[metric] : 0
          const hgt = Math.max(v > 0 ? 2 : 0, H - b - y(v))
          return (
            <g key={h}>
              {row && <path d={roundedTop(x, H - b - hgt, bw, hgt, 4)} className={`an-bar${hover === h ? ' hv' : ''}`} />}
              {h % 2 === 0 && <text x={x + bw / 2} y={H - 8} textAnchor="middle">{h} h</text>}
              {row && <rect x={l + h * slot} y={top} width={slot} height={H - top - b} fill="transparent" onMouseEnter={() => setHover(h)} />}
            </g>
          )
        })}
      </svg>
      {hv && (
        <div className="an-tip" style={{ left: `${((l + hv.hour * slot + slot / 2) / W) * 100}%` }}>
          <b>{hv.hour} h – {hv.hour + 1} h</b>
          <div><span>Visiteurs</span><span>{fmt(hv.visitors)}</span></div>
          <div><span>Pages vues</span><span>{fmt(hv.pageviews)}</span></div>
        </div>
      )}
    </div>
  )
}

/** Barre aux coins supérieurs arrondis, ancrée sur l'axe. */
function roundedTop(x: number, y: number, w: number, h: number, rad: number): string {
  if (h <= 0) return ''
  const r = Math.min(rad, h)
  return `M${x},${y + h} V${y + r} Q${x},${y} ${x + r},${y} H${x + w - r} Q${x + w},${y} ${x + w},${y + r} V${y + h} Z`
}

// ─── Tableau par jour ────────────────────────────────────────

function DailyTable({ rows, enriched }: { rows: DailyRow[]; enriched: boolean }) {
  const [all, setAll] = useState(false)
  const sorted = useMemo(() => rows.slice().reverse(), [rows])
  const shown = all ? sorted : sorted.slice(0, 14)
  const max = Math.max(1, ...rows.map(r => (enriched ? r.visitors : r.pageviews)))
  const sum = (k: 'visitors' | 'sessions' | 'pageviews' | 'searchClicks') => rows.reduce((s, r) => s + r[k], 0)
  const totS = sum('sessions')
  const totPv = sum('pageviews')

  return (
    <div className="adm-card">
      <h3>Détail par jour <small className="adm-mu">{rows.length} jour{rows.length > 1 ? 's' : ''}</small></h3>
      <div className="adm-tw">
        <table className="adm-table an-table">
          <thead>
            <tr>
              <th>Jour</th>
              {enriched && <th className="num">Visiteurs</th>}
              {enriched && <th className="num">Visites</th>}
              <th className="num">Pages vues</th>
              {enriched && <th className="num">Pages / visite</th>}
              {enriched && <th className="num">Rebond</th>}
              <th className="num">Clics recherche</th>
            </tr>
          </thead>
          <tbody>
            {shown.map(r => {
              const main = enriched ? r.visitors : r.pageviews
              return (
                <tr key={r.day} className={isWeekend(r.day) ? 'we' : ''}>
                  <td className="day">{dayRow(r.day)}</td>
                  {enriched && (
                    <td className="num">
                      <span className="an-cellbar"><i style={{ width: `${(100 * main) / max}%` }} /></span>
                      {fmt(r.visitors)}
                    </td>
                  )}
                  {enriched && <td className="num">{fmt(r.sessions)}</td>}
                  <td className="num">
                    {!enriched && <span className="an-cellbar"><i style={{ width: `${(100 * main) / max}%` }} /></span>}
                    {fmt(r.pageviews)}
                  </td>
                  {enriched && <td className="num">{r.sessions ? nf1.format(r.pageviews / r.sessions) : '—'}</td>}
                  {enriched && <td className="num">{r.bounceRate === null ? '—' : `${nf1.format(r.bounceRate)} %`}</td>}
                  <td className="num">{fmt(r.searchClicks)}</td>
                </tr>
              )
            })}
          </tbody>
          <tfoot>
            <tr>
              <td>Total</td>
              {enriched && <td className="num">{fmt(sum('visitors'))}</td>}
              {enriched && <td className="num">{fmt(totS)}</td>}
              <td className="num">{fmt(totPv)}</td>
              {enriched && <td className="num">{totS ? nf1.format(totPv / totS) : '—'}</td>}
              {enriched && <td className="num" />}
              <td className="num">{fmt(sum('searchClicks'))}</td>
            </tr>
          </tfoot>
        </table>
      </div>
      {sorted.length > 14 && (
        <button className="adm-link an-more" onClick={() => setAll(a => !a)}>
          {all ? 'Afficher les 14 derniers jours' : `Afficher les ${sorted.length} jours`}
        </button>
      )}
    </div>
  )
}

// ─── Listes ──────────────────────────────────────────────────

function BarList({ title, rows, unit, limit = 10, share, empty, bare }: {
  title?: string; rows: Array<Breakdown & { hint?: string }>; unit: string; limit?: number; share?: boolean; empty?: string; bare?: boolean
}) {
  const total = rows.reduce((s, r) => s + r.value, 0)
  const max = Math.max(1, ...rows.map(r => r.value))
  const body = (
    <>
      {title && <h3>{title}</h3>}
      {rows.length === 0 ? (
        <p className="adm-mu an-empty">{empty || 'Aucune donnée sur la période.'}</p>
      ) : (
        <ol className="an-bars">
          {rows.slice(0, limit).map((r, i) => (
            <li key={`${r.label}-${i}`} title={`${r.label} : ${nf.format(r.value)}${unit ? ' ' + unit : ''}`}>
              <span className="an-fill" style={{ width: `${(100 * r.value) / max}%` }} />
              <span className="an-lab">
                {r.label}
                {r.hint && <small>{r.hint}</small>}
              </span>
              <span className="an-val">
                {nf.format(r.value)}
                {share && total ? <small>{nf1.format((100 * r.value) / total)} %</small> : null}
              </span>
            </li>
          ))}
        </ol>
      )}
    </>
  )
  return bare ? body : <div className="adm-card">{body}</div>
}

function TopPages({ rows, enriched }: { rows: AnalyticsDashboard['topPages']; enriched: boolean }) {
  const max = Math.max(1, ...rows.map(r => r.pageviews))
  if (!rows.length) return <p className="adm-mu">Aucune page vue sur la période.</p>
  return (
    <div className="adm-tw">
      <table className="adm-table an-table">
        <thead>
          <tr>
            <th>Page</th>
            {enriched && <th className="num">Visiteurs</th>}
            <th className="num">Pages vues</th>
          </tr>
        </thead>
        <tbody>
          {rows.slice(0, 15).map(r => (
            <tr key={r.path}>
              <td className="an-page-cell">
                <span className="an-cellbar wide"><i style={{ width: `${(100 * r.pageviews) / max}%` }} /></span>
                <a href={r.path} target="_blank" rel="noreferrer">
                  {cleanTitle(r.title) || r.path}
                  {cleanTitle(r.title) && <small>{r.path}</small>}
                </a>
              </td>
              {enriched && <td className="num">{fmt(r.visitors)}</td>}
              <td className="num">{fmt(r.pageviews)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

const cleanTitle = (t: string | null) => (t || '').replace(/\s*\|\s*DwaDZ\s*$/i, '').trim()

function RecentFeed({ rows }: { rows: AnalyticsDashboard['realtime']['recent'] }) {
  return (
    <div className="adm-card">
      <h3>Dernières pages vues</h3>
      {rows.length === 0 ? <p className="adm-mu an-empty">Aucune visite ces dernières 24 h.</p> : (
        <ul className="an-feed">
          {rows.slice(0, 10).map((r, i) => (
            <li key={`${r.at}-${i}`}>
              <time>{new Date(r.at).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}</time>
              <span title={r.path}>{cleanTitle(r.title) || r.path}</span>
              <small>{[r.country ? flag(r.country) : '', r.device ? DEVICE_LABELS[r.device] || r.device : '', r.source].filter(Boolean).join(' · ')}</small>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

// ─── Heatmap jour × heure ────────────────────────────────────

const DOW = ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim']

function Heatmap({ cells }: { cells: AnalyticsDashboard['heatmap'] }) {
  const grid = useMemo(() => {
    const g = Array.from({ length: 7 }, () => Array(24).fill(0) as number[])
    for (const c of cells) if (c.dow >= 1 && c.dow <= 7) g[c.dow - 1][c.hour] = c.n
    return g
  }, [cells])
  const max = Math.max(1, ...grid.flat())
  const best = useMemo(() => {
    let bd = 0, bh = 0
    grid.forEach((row, d) => row.forEach((v, h) => { if (v > grid[bd][bh]) { bd = d; bh = h } }))
    return grid[bd][bh] ? `Pic : ${DOW[bd].toLowerCase()}. ${bh} h – ${bh + 1} h` : ''
  }, [grid])
  return (
    <div className="an-heat">
      <div className="an-heat-grid">
        <span />
        {Array.from({ length: 24 }, (_, h) => <span key={h} className="hh">{h % 3 === 0 ? h : ''}</span>)}
        {grid.map((row, d) => (
          <FragmentRow key={d} label={DOW[d]}>
            {row.map((v, h) => (
              <span
                key={h}
                className="cell"
                style={{ background: v ? `color-mix(in oklab, var(--adm-accent) ${Math.round(12 + (88 * v) / max)}%, var(--adm-surface))` : undefined }}
                title={`${DOW[d]} ${h} h – ${h + 1} h : ${nf.format(v)} pages vues`}
              />
            ))}
          </FragmentRow>
        ))}
      </div>
      <div className="an-heat-leg">
        <span>moins</span><i /><span>plus</span>
        <b>{best}</b>
      </div>
    </div>
  )
}

function FragmentRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <>
      <span className="dd">{label}</span>
      {children}
    </>
  )
}

// ─── Mini-barres (appli) ─────────────────────────────────────

function MiniBars({ rows, label }: { rows: Array<{ day: string; n: number }>; label: string }) {
  const max = Math.max(1, ...rows.map(r => r.n))
  const total = rows.reduce((s, r) => s + r.n, 0)
  return (
    <div>
      <div className="an-mini">
        {rows.map(r => (
          <span key={r.day} title={`${dayLong(r.day)} : ${nf.format(r.n)} ${label}`}>
            <i style={{ height: `${Math.max(r.n ? 4 : 0, (100 * r.n) / max)}%` }} />
          </span>
        ))}
      </div>
      <p className="an-note">{nf.format(total)} {label} au total{rows.length ? `, ${nf1.format(total / rows.length)} par jour en moyenne` : ''}.</p>
    </div>
  )
}

