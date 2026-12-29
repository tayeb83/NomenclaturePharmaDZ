'use client'

import { useState, useEffect, useCallback, useMemo } from 'react'
import Link from 'next/link'
import {
  apercuFacebook, accrocheDe, composeMessageAvecLien, engagement, texteCommentaireLien,
  FB_APERCU_CHARS, type FbStats, type VarianteRedaction,
} from '@/lib/social-core'

type Rubrique = 'classe' | 'algerie' | 'retrait' | 'nouveaute' | 'demande'

type Visuel = {
  headline?: string
  subtitle?: string
  cta?: string
  tags?: string[]
}

type SocialPost = {
  id: number
  rubrique: Rubrique
  titre: string
  corps: string
  lien: string | null
  lien_publie: string | null
  statut: 'draft' | 'approuve' | 'publie' | 'ignore'
  scheduled_for: string | null
  published_at: string | null
  fb_post_id: string | null
  error: string | null
  visuel?: Visuel | null
  lien_commentaire?: boolean
  variantes?: VarianteRedaction[] | null
  fb_stats?: FbStats | null
  fb_stats_at?: string | null
  created_at: string
  updated_at: string
}

type Draft = {
  corps: string
  scheduled_for: string
  headline: string
  subtitle: string
  cta: string
  tags: string
}

const RUBRIQUE_LABEL: Record<Rubrique, string> = {
  classe: '💊 Classe thérapeutique',
  algerie: '🇩🇿 Fabriqué en Algérie',
  retrait: '⚠️ Retrait',
  nouveaute: '🆕 Nouveautés & chiffres',
  demande: '🔎 Médicaments recherchés',
}
const RUBRIQUES_GENERABLES: Rubrique[] = ['classe', 'algerie', 'retrait', 'nouveaute']

const STATUT_LABEL: Record<SocialPost['statut'], { txt: string; color: string; bg: string }> = {
  draft: { txt: 'Brouillon', color: '#92400e', bg: '#fef3c7' },
  approuve: { txt: 'Approuvé', color: '#065f46', bg: '#d1fae5' },
  publie: { txt: 'Publié', color: '#1e40af', bg: '#dbeafe' },
  ignore: { txt: 'Ignoré', color: '#6b7280', bg: '#f3f4f6' },
}

function fmtDate(iso: string | null): string {
  if (!iso) return '—'
  return new Intl.DateTimeFormat('fr-FR', {
    day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Africa/Algiers',
  }).format(new Date(iso))
}

function fmtDateInput(iso: string | null): string {
  if (!iso) return ''
  const d = new Date(iso)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

function fmtNum(n: number | undefined): string {
  if (n == null) return '—'
  return n >= 1000 ? `${(n / 1000).toFixed(n >= 10000 ? 0 : 1).replace('.', ',')} k` : String(Math.round(n))
}

type FacebookDiagnostic = {
  configured: { pageId: boolean; token: boolean; appId: boolean; appSecret: boolean }
  tokenType?: string
  tokenAppId?: string
  tokenAppName?: string
  tokenUserId?: string
  tokenValid?: boolean
  expiresAt?: string | null
  scopes?: string[]
  missingScopes?: string[]
  page?: { id: string; name?: string; canPost: boolean }
  accessiblePages?: { id: string; name?: string; canPost: boolean }[]
  pageIdMatches?: boolean
  usedTokenSource?: 'page' | 'configured'
  ok: boolean
  problems: string[]
  hints: string[]
}

export function SocialClient() {
  const [posts, setPosts] = useState<SocialPost[]>([])
  const [redaction, setRedaction] = useState(false)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState<number | 'gen' | 'stats' | null>(null)
  const [msg, setMsg] = useState<{ txt: string; kind: 'info' | 'error' } | null>(null)
  const [editing, setEditing] = useState<Record<number, Draft>>({})
  const [rubriqueGen, setRubriqueGen] = useState<Rubrique | ''>('')

  const info = (txt: string) => setMsg({ txt, kind: 'info' })
  const fail = (txt: string) => setMsg({ txt, kind: 'error' })

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const res = await fetch('/api/admin/social', { cache: 'no-store' })
      const data = await res.json()
      if (res.ok) {
        setPosts(data.posts || [])
        setRedaction(!!data.redaction)
      } else fail(data.error || 'Erreur de chargement')
    } catch {
      fail('Erreur réseau')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { load() }, [load])

  async function generate(count: number, promo?: 'outils') {
    setBusy('gen'); setMsg(null)
    try {
      const res = await fetch('/api/admin/social', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(promo ? { promo } : { count, rubrique: rubriqueGen || undefined }),
      })
      const data = await res.json()
      if (res.ok) {
        info(data.count > 0 ? `${data.count} brouillon(s) généré(s).` : promo ? 'Ces brouillons ont déjà été créés.' : 'Aucun nouveau sujet à proposer pour le moment.')
        await load()
      } else fail(data.error || 'Erreur de génération')
    } catch {
      fail('Erreur réseau')
    } finally {
      setBusy(null)
    }
  }

  async function refreshStats() {
    setBusy('stats'); setMsg(null)
    try {
      const res = await fetch('/api/admin/social/stats', { method: 'POST' })
      const data = await res.json()
      if (res.ok) {
        const errs: string[] = data.errors || []
        const txt = `${data.updated} post(s) relevé(s).` + (errs.length ? ` ${errs.length} erreur(s) : ${errs.slice(0, 2).join(' · ')}` : '')
        errs.length && !data.updated ? fail(txt) : info(txt)
        await load()
      } else fail(data.error || 'Erreur')
    } catch {
      fail('Erreur réseau')
    } finally {
      setBusy(null)
    }
  }

  async function patch(id: number, body: any, confirmMsg?: string): Promise<boolean> {
    if (confirmMsg && !window.confirm(confirmMsg)) return false
    setBusy(id); setMsg(null)
    try {
      const res = await fetch(`/api/admin/social/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
      const data = await res.json()
      if (res.ok) {
        setEditing((e) => { const n = { ...e }; delete n[id]; return n })
        if (data.warning) fail(data.warning)
        else if (body.action === 'publish') info('Publié sur Facebook ✓')
        else if (body.action === 'regenerate') info('Nouveau sujet proposé.')
        await load()
        return true
      }
      fail(data.error || 'Erreur')
    } catch {
      fail('Erreur réseau')
    } finally {
      setBusy(null)
    }
    return false
  }

  function startEdit(p: SocialPost) {
    const v = p.visuel || {}
    setEditing((e) => ({
      ...e,
      [p.id]: {
        corps: p.corps,
        scheduled_for: fmtDateInput(p.scheduled_for),
        headline: v.headline || '',
        subtitle: v.subtitle || '',
        cta: v.cta || '',
        tags: (v.tags || []).join(', '),
      },
    }))
  }

  function saveEdit(p: SocialPost) {
    const e = editing[p.id]
    if (!e) return
    const body: any = { corps: e.corps }
    if (e.scheduled_for) body.scheduled_for = new Date(e.scheduled_for).toISOString()
    body.visuel = {
      headline: e.headline,
      subtitle: e.subtitle,
      cta: e.cta,
      tags: e.tags.split(',').map((t) => t.trim()).filter(Boolean),
    }
    patch(p.id, body)
  }

  const drafts = posts.filter((p) => p.statut === 'draft')
  const approved = posts.filter((p) => p.statut === 'approuve')
  const published = posts.filter((p) => p.statut === 'publie')

  const cardProps = (p: SocialPost) => ({
    p,
    busy: busy === p.id,
    redaction,
    editing: editing[p.id],
    onStartEdit: () => startEdit(p),
    onChange: (d: Partial<Draft>) => setEditing((e) => ({ ...e, [p.id]: { ...e[p.id], ...d } })),
    onSaveEdit: () => saveEdit(p),
    onCancelEdit: () => setEditing((e) => { const n = { ...e }; delete n[p.id]; return n }),
    onPatch: (body: any, confirmMsg?: string) => patch(p.id, body, confirmMsg),
    onVariantes: load,
    onMessage: (txt: string, kind: 'info' | 'error' = 'info') => setMsg({ txt, kind }),
  })

  return (
    <div style={{ minHeight: '100vh', background: '#f1f5f9', color: '#0f172a' }}>
      <div style={{ maxWidth: 1080, margin: '0 auto', padding: '24px 16px 64px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
          <h1 style={{ fontSize: 22, fontWeight: 700, margin: 0 }}>📣 Publications Facebook</h1>
          <Link href="/admin" style={{ color: '#64748b', fontSize: 13, textDecoration: 'none' }}>← Admin</Link>
        </div>
        <p style={{ color: '#64748b', fontSize: 14, marginTop: 0, maxWidth: 760 }}>
          Le site prépare des posts à partir de la nomenclature. Chaque carte montre le post <strong>tel qu’il
          apparaîtra dans le fil Facebook sur mobile</strong> : l’accroche visible avant « Voir plus », l’image et le
          lien. Relisez, faites réécrire par Claude si besoin, puis approuvez.
        </p>

        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', margin: '16px 0' }}>
          <select value={rubriqueGen} onChange={(e) => setRubriqueGen(e.target.value as Rubrique | '')} style={selectStyle}>
            <option value="">Toutes rubriques (rotation)</option>
            {RUBRIQUES_GENERABLES.map((r) => <option key={r} value={r}>{RUBRIQUE_LABEL[r]}</option>)}
          </select>
          <button onClick={() => generate(1)} disabled={busy === 'gen'} style={btnPrimary}>
            {busy === 'gen' ? '…' : '＋ Générer 1 brouillon'}
          </button>
          <button onClick={() => generate(5)} disabled={busy === 'gen'} style={btnSecondary}>Générer 5</button>
          <button onClick={() => generate(0, 'outils')} disabled={busy === 'gen'} style={btnSecondary} title="4 brouillons sur les outils interactions et allergie, un tous les deux jours">📣 Promouvoir les outils</button>
          <button onClick={load} disabled={loading} style={btnSecondary}>↻ Rafraîchir</button>
          <button onClick={refreshStats} disabled={busy === 'stats'} style={btnSecondary}>
            {busy === 'stats' ? 'Relevé…' : '📊 Relever les statistiques'}
          </button>
          <Link href="/admin/garde/publication" style={{ ...btnSecondary, textDecoration: 'none', display: 'inline-block' }}>
            🇩🇿 Publier les gardes
          </Link>
          <span style={{
            fontSize: 12, fontWeight: 600, borderRadius: 999, padding: '4px 10px', marginLeft: 'auto',
            color: redaction ? '#5b21b6' : '#64748b', background: redaction ? '#ede9fe' : '#e2e8f0',
          }} title={redaction ? '' : 'Ajoutez ANTHROPIC_API_KEY aux variables d’environnement pour activer la réécriture.'}>
            {redaction ? '✨ Rédaction Claude active' : '✨ Rédaction Claude : clé API absente'}
          </span>
        </div>

        <FacebookDiagnosticPanel />

        {msg && (
          <div style={{
            background: msg.kind === 'error' ? '#fef2f2' : '#eff6ff',
            border: `1px solid ${msg.kind === 'error' ? '#fecaca' : '#bfdbfe'}`,
            color: msg.kind === 'error' ? '#991b1b' : '#1e40af',
            padding: '8px 12px', borderRadius: 8, fontSize: 14, marginBottom: 16,
          }}>
            {msg.txt}
          </div>
        )}

        {loading ? (
          <p style={{ color: '#94a3b8' }}>Chargement…</p>
        ) : (
          <>
            <PerformancePanel posts={published} />

            <Section title={`Brouillons à valider (${drafts.length})`}>
              {drafts.length === 0 && <Empty>Aucun brouillon. Cliquez sur « Générer » pour en créer.</Empty>}
              {drafts.map((p) => (
                <PostCard key={p.id} {...cardProps(p)}
                  actions={[
                    { label: '✓ Approuver', style: btnApprove, onClick: () => patch(p.id, { action: 'approve' }) },
                    { label: '⚡ Publier maintenant', style: btnPublish, onClick: () => patch(p.id, { action: 'publish' }, 'Publier ce post sur Facebook immédiatement ?') },
                    ...(p.rubrique !== 'demande'
                      ? [{ label: '🎲 Autre sujet', style: btnGhost, onClick: () => patch(p.id, { action: 'regenerate' }, 'Remplacer ce brouillon par un autre sujet de la même rubrique ?') }]
                      : []),
                    { label: 'Ignorer', style: btnGhost, onClick: () => patch(p.id, { action: 'ignore' }) },
                  ]}
                />
              ))}
            </Section>

            <Section title={`Approuvés — en attente de publication (${approved.length})`}>
              {approved.length === 0 && <Empty>Aucun post approuvé.</Empty>}
              {approved.map((p) => (
                <PostCard key={p.id} {...cardProps(p)}
                  actions={[
                    { label: '⚡ Publier maintenant', style: btnPublish, onClick: () => patch(p.id, { action: 'publish' }, 'Publier ce post sur Facebook immédiatement ?') },
                    { label: '↩ Remettre en brouillon', style: btnGhost, onClick: () => patch(p.id, { statut: 'draft' }) },
                  ]}
                />
              ))}
            </Section>

            <Section title={`Publiés (${published.length})`}>
              {published.length === 0 && <Empty>Rien de publié pour l’instant.</Empty>}
              {published.map((p) => <PostCard key={p.id} {...cardProps(p)} readOnly />)}
            </Section>
          </>
        )}
      </div>
    </div>
  )
}

// ─── Performance ─────────────────────────────────────────────────────────────

/** Moyennes par rubrique et meilleur post : ce qui marche, pour orienter les prochains choix. */
function PerformancePanel({ posts }: { posts: SocialPost[] }) {
  const mesures = posts.filter((p) => p.fb_stats)
  const parRubrique = useMemo(() => {
    const acc = new Map<Rubrique, { n: number; reactions: number; commentaires: number; partages: number; portee: number; nPortee: number; score: number }>()
    for (const p of mesures) {
      const s = p.fb_stats!
      const a = acc.get(p.rubrique) ?? { n: 0, reactions: 0, commentaires: 0, partages: 0, portee: 0, nPortee: 0, score: 0 }
      a.n++
      a.reactions += s.reactions ?? 0
      a.commentaires += s.commentaires ?? 0
      a.partages += s.partages ?? 0
      if (s.portee != null) { a.portee += s.portee; a.nPortee++ }
      a.score += engagement(s)
      acc.set(p.rubrique, a)
    }
    return [...acc.entries()].sort((x, y) => y[1].score / y[1].n - x[1].score / x[1].n)
  }, [mesures])

  if (!mesures.length) {
    return (
      <div style={{ ...panelStyle, color: '#64748b', fontSize: 13 }}>
        📊 <strong>Performance</strong> — pas encore de statistiques. Elles sont relevées chaque jour par le cron de
        publication, ou tout de suite avec « Relever les statistiques ».
      </div>
    )
  }

  const meilleur = [...mesures].sort((a, b) => engagement(b.fb_stats) - engagement(a.fb_stats))[0]
  return (
    <div style={panelStyle}>
      <div style={{ fontSize: 14, fontWeight: 700, marginBottom: 10 }}>📊 Performance des 30 derniers jours, par rubrique</div>
      <div style={{ overflowX: 'auto' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
          <thead>
            <tr style={{ color: '#64748b', textAlign: 'right' }}>
              <th style={{ ...th, textAlign: 'left' }}>Rubrique</th>
              <th style={th}>Posts</th>
              <th style={th}>Réactions moy.</th>
              <th style={th}>Commentaires moy.</th>
              <th style={th}>Partages moy.</th>
              <th style={th}>Portée moy.</th>
            </tr>
          </thead>
          <tbody>
            {parRubrique.map(([r, a]) => (
              <tr key={r} style={{ borderTop: '1px solid #f1f5f9', textAlign: 'right' }}>
                <td style={{ ...td, textAlign: 'left' }}>{RUBRIQUE_LABEL[r]}</td>
                <td style={td}>{a.n}</td>
                <td style={td}>{fmtNum(a.reactions / a.n)}</td>
                <td style={td}>{fmtNum(a.commentaires / a.n)}</td>
                <td style={td}>{fmtNum(a.partages / a.n)}</td>
                <td style={td}>{a.nPortee ? fmtNum(a.portee / a.nPortee) : '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {meilleur && (
        <div style={{ marginTop: 10, fontSize: 13, color: '#334155' }}>
          🏆 Meilleur post : <strong>{meilleur.titre}</strong> — « {accrocheDe(meilleur.corps).slice(0, 90)} »
        </div>
      )}
    </div>
  )
}

// ─── Diagnostic Facebook ─────────────────────────────────────────────────────

/**
 * Vérification de la configuration Facebook, sans rien publier. Répond à
 * l'erreur « Cannot call API for app … on behalf of user … » : elle signale
 * un jeton *utilisateur* là où l'API Graph attend un jeton de Page.
 */
function FacebookDiagnosticPanel() {
  const [diag, setDiag] = useState<FacebookDiagnostic | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function run() {
    setLoading(true); setError(null)
    try {
      const res = await fetch('/api/admin/social/diagnostic', { cache: 'no-store' })
      const data = await res.json()
      if (res.ok) setDiag(data)
      else setError(data.error || 'Erreur de diagnostic')
    } catch {
      setError('Erreur réseau')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div style={panelStyle}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
        <span style={{ fontSize: 14, fontWeight: 700 }}>🩺 Connexion Facebook</span>
        <button onClick={run} disabled={loading} style={btnSecondary}>
          {loading ? 'Vérification…' : 'Vérifier la configuration'}
        </button>
      </div>

      {error && <div style={{ marginTop: 8, fontSize: 13, color: '#b91c1c' }}>{error}</div>}

      {diag && (
        <div style={{ marginTop: 10, fontSize: 13, color: '#334155' }}>
          <div style={{
            display: 'inline-block', fontSize: 12, fontWeight: 700, borderRadius: 999, padding: '3px 10px',
            color: diag.ok ? '#065f46' : '#991b1b', background: diag.ok ? '#d1fae5' : '#fee2e2',
          }}>
            {diag.ok ? 'Configuration valide' : 'Publication impossible en l’état'}
          </div>

          <ul style={{ margin: '10px 0 0', paddingLeft: 18, lineHeight: 1.6 }}>
            <li>Page : {diag.page?.name ? `${diag.page.name} (${diag.page.id})` : diag.configured.pageId ? 'identifiant configuré, non joignable' : 'FACEBOOK_PAGE_ID manquant'}</li>
            <li>Jeton : {diag.tokenType ? `type ${diag.tokenType}` : 'type inconnu'}
              {diag.usedTokenSource === 'page' && ' — jeton de Page dérivé automatiquement ✓'}
              {diag.expiresAt && ` — expire le ${new Date(diag.expiresAt).toLocaleDateString('fr-FR')}`}
              {diag.expiresAt === null && diag.tokenType && ' — sans expiration'}
            </li>
            {diag.tokenAppName && <li>Application : {diag.tokenAppName} ({diag.tokenAppId})</li>}
            {diag.tokenUserId && <li>Émis pour l’utilisateur : {diag.tokenUserId}</li>}
            {diag.scopes?.length ? <li>Autorisations : {diag.scopes.join(', ')}</li> : null}
            {diag.accessiblePages && (
              <li>
                Pages accessibles :{' '}
                {diag.accessiblePages.length
                  ? diag.accessiblePages
                      .map((p) => `${p.name || '?'} (${p.id})${p.canPost ? '' : ' — publication interdite'}`)
                      .join(', ')
                  : 'aucune'}
                {diag.pageIdMatches === false && ' — FACEBOOK_PAGE_ID n’en fait pas partie'}
              </li>
            )}
          </ul>

          {diag.problems.map((p, i) => (
            <div key={i} style={{ marginTop: 8, fontSize: 13, color: '#b91c1c' }}>⚠️ {p}</div>
          ))}
          {diag.hints.map((h, i) => (
            <div key={i} style={{ marginTop: 8, fontSize: 13, color: '#1e40af', background: '#eff6ff', padding: '8px 10px', borderRadius: 8 }}>
              💡 {h}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div style={{ marginBottom: 28 }}>
      <h2 style={{ fontSize: 15, fontWeight: 600, color: '#334155', margin: '0 0 10px', textTransform: 'uppercase', letterSpacing: 0.4 }}>{title}</h2>
      {children}
    </div>
  )
}

function Empty({ children }: { children: React.ReactNode }) {
  return <p style={{ color: '#94a3b8', fontSize: 14, fontStyle: 'italic' }}>{children}</p>
}

// ─── Aperçu « fil Facebook » ─────────────────────────────────────────────────

function FacebookPreview({ p, corps }: { p: SocialPost; corps: string }) {
  const [deplie, setDeplie] = useState(false)
  const lien = p.lien_publie
  const enCommentaire = !!p.lien_commentaire && !!lien
  const message = enCommentaire ? corps : composeMessageAvecLien(corps, lien)
  const { visible, tronque } = apercuFacebook(message)
  const date = p.statut === 'publie' ? fmtDate(p.published_at) : fmtDate(p.scheduled_for)
  const s = p.fb_stats

  return (
    <div style={{ background: 'white', borderRadius: 10, border: '1px solid #dadde1', width: '100%', maxWidth: 400, fontFamily: 'Helvetica, Arial, sans-serif', overflow: 'hidden' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '10px 12px 6px' }}>
        <div style={{ width: 36, height: 36, borderRadius: '50%', background: '#0f766e', color: 'white', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700, fontSize: 13 }}>DZ</div>
        <div>
          <div style={{ fontSize: 14, fontWeight: 600, color: '#050505' }}>DwaDZ</div>
          <div style={{ fontSize: 12, color: '#65676b' }}>{date} · 🌐</div>
        </div>
      </div>

      <div style={{ padding: '2px 12px 8px', fontSize: 14, lineHeight: 1.35, color: '#050505', whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>
        <Lignes texte={deplie || !tronque ? message : visible} />
        {tronque && !deplie && (
          <button onClick={() => setDeplie(true)} style={{ border: 'none', background: 'none', padding: 0, color: '#65676b', fontWeight: 600, cursor: 'pointer', fontSize: 14 }}>
            … Voir plus
          </button>
        )}
      </div>

      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={`/api/admin/social/${p.id}/image?v=${encodeURIComponent(p.updated_at)}`}
        alt="Image du post"
        loading="lazy"
        onError={(e) => { e.currentTarget.style.display = 'none' }}
        style={{ display: 'block', width: '100%', aspectRatio: '1080 / 1350', objectFit: 'cover', background: '#f0f2f5' }}
      />

      <div style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 12px', fontSize: 13, color: '#65676b', borderBottom: '1px solid #e4e6eb' }}>
        <span>{s ? `👍❤️ ${fmtNum(s.reactions)}` : '👍❤️'}</span>
        <span>{s ? `${fmtNum(s.commentaires)} commentaires · ${fmtNum(s.partages)} partages` : 'commentaires · partages'}</span>
      </div>

      {enCommentaire && (
        <div style={{ display: 'flex', gap: 8, padding: '8px 12px 10px' }}>
          <div style={{ width: 28, height: 28, borderRadius: '50%', background: '#0f766e', color: 'white', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700, fontSize: 10, flexShrink: 0 }}>DZ</div>
          <div style={{ background: '#f0f2f5', borderRadius: 14, padding: '6px 10px', fontSize: 13, color: '#050505', wordBreak: 'break-all' }}>
            <div style={{ fontWeight: 600, fontSize: 12 }}>DwaDZ</div>
            {texteCommentaireLien(lien!, p.rubrique)}
          </div>
        </div>
      )}
    </div>
  )
}

/**
 * Texte multiligne où chaque ligne prend son propre sens de lecture (comme
 * Facebook) : une ligne de hashtags latins reste lisible dans un post arabe.
 */
function Lignes({ texte, style }: { texte: string; style?: React.CSSProperties }) {
  return (
    <>
      {texte.split('\n').map((l, i) => (
        <div key={i} dir="auto" style={{ minHeight: '1.35em', ...style }}>{l}</div>
      ))}
    </>
  )
}

/** Jauge de l'accroche : la partie lue sans cliquer sur « Voir plus ». */
function AccrocheMeter({ corps }: { corps: string }) {
  const n = accrocheDe(corps).length
  const ok = n <= FB_APERCU_CHARS
  return (
    <div style={{ fontSize: 12, color: ok ? '#047857' : '#b45309' }}>
      Accroche : {n}/{FB_APERCU_CHARS} caractères {ok ? '✓ lue en entier' : '— coupée par « Voir plus » sur mobile'}
    </div>
  )
}

// ─── Carte d'un post ─────────────────────────────────────────────────────────

type Action = { label: string; style: React.CSSProperties; onClick: () => void }

function PostCard({
  p, busy, readOnly, actions, editing, redaction,
  onStartEdit, onChange, onSaveEdit, onCancelEdit, onPatch, onVariantes, onMessage,
}: {
  p: SocialPost
  busy: boolean
  readOnly?: boolean
  actions?: Action[]
  editing?: Draft
  redaction: boolean
  onStartEdit: () => void
  onChange: (d: Partial<Draft>) => void
  onSaveEdit: () => void
  onCancelEdit: () => void
  onPatch: (body: any, confirmMsg?: string) => Promise<boolean>
  onVariantes: () => Promise<void>
  onMessage: (txt: string, kind?: 'info' | 'error') => void
}) {
  const st = STATUT_LABEL[p.statut]
  const corps = editing ? editing.corps : p.corps

  return (
    <div style={{ background: 'white', border: '1px solid #e2e8f0', borderRadius: 14, padding: 16, marginBottom: 16, boxShadow: '0 1px 2px rgba(0,0,0,0.04)' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 12, flexWrap: 'wrap' }}>
        <span style={{ fontSize: 13, color: '#334155', fontWeight: 600 }}>{RUBRIQUE_LABEL[p.rubrique]} · <span style={{ color: '#64748b', fontWeight: 400 }}>{p.titre}</span></span>
        <span style={{ fontSize: 11, fontWeight: 700, color: st.color, background: st.bg, padding: '2px 8px', borderRadius: 999 }}>{st.txt}</span>
      </div>

      <div style={{ display: 'flex', gap: 20, flexWrap: 'wrap', alignItems: 'flex-start' }}>
        <div style={{ flex: '0 1 400px', minWidth: 280 }}>
          <FacebookPreview p={p} corps={corps} />
        </div>

        <div style={{ flex: '1 1 380px', minWidth: 280, display: 'flex', flexDirection: 'column', gap: 12 }}>
          {editing ? (
            <EditForm draft={editing} busy={busy} onChange={onChange} onSave={onSaveEdit} onCancel={onCancelEdit} />
          ) : (
            <>
              <AccrocheMeter corps={p.corps} />

              {!readOnly && (
                <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, color: '#334155', cursor: 'pointer' }}>
                  <input type="checkbox" checked={!!p.lien_commentaire} disabled={busy}
                    onChange={(e) => onPatch({ lien_commentaire: e.target.checked })} />
                  Lien en premier commentaire (légende plus propre)
                </label>
              )}

              {p.lien_publie && (
                <div style={{ fontSize: 12, color: '#64748b', wordBreak: 'break-all' }}>
                  Lien publié (avec suivi UTM) : <a href={p.lien_publie} target="_blank" rel="noreferrer" style={{ color: '#2563eb' }}>{p.lien_publie}</a>
                </div>
              )}

              {p.statut === 'publie' && (
                <PublishedInfo p={p} />
              )}

              {!readOnly && (
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  <button onClick={onStartEdit} disabled={busy} style={btnGhost}>✎ Modifier texte & image</button>
                  {actions?.map((a) => (
                    <button key={a.label} onClick={a.onClick} disabled={busy} style={a.style}>{a.label}</button>
                  ))}
                </div>
              )}

              {!readOnly && p.statut !== 'publie' && (
                <RedactionPanel p={p} redaction={redaction} busy={busy} onPatch={onPatch} onVariantes={onVariantes} onMessage={onMessage} />
              )}

              {p.error && <div style={{ fontSize: 12, color: '#b91c1c' }}>Erreur : {p.error}</div>}
            </>
          )}
        </div>
      </div>
    </div>
  )
}

function PublishedInfo({ p }: { p: SocialPost }) {
  const s = p.fb_stats
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      {s ? (
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <Stat label="Réactions" value={s.reactions} />
          <Stat label="Commentaires" value={s.commentaires} />
          <Stat label="Partages" value={s.partages} />
          {s.portee != null && <Stat label="Portée" value={s.portee} />}
          {s.clics != null && <Stat label="Clics" value={s.clics} />}
        </div>
      ) : (
        <div style={{ fontSize: 12, color: '#94a3b8' }}>Statistiques pas encore relevées.</div>
      )}
      <div style={{ fontSize: 12, color: '#94a3b8' }}>
        {p.fb_stats_at && `Relevé le ${fmtDate(p.fb_stats_at)} · `}
        {p.fb_post_id && (
          <a href={`https://www.facebook.com/${p.fb_post_id}`} target="_blank" rel="noreferrer" style={{ color: '#2563eb' }}>
            Voir sur Facebook ↗
          </a>
        )}
      </div>
    </div>
  )
}

function Stat({ label, value }: { label: string; value?: number }) {
  return (
    <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 10, padding: '6px 12px', minWidth: 80 }}>
      <div style={{ fontSize: 18, fontWeight: 700, color: '#0f172a' }}>{fmtNum(value)}</div>
      <div style={{ fontSize: 11, color: '#64748b' }}>{label}</div>
    </div>
  )
}

function EditForm({ draft, busy, onChange, onSave, onCancel }: {
  draft: Draft
  busy: boolean
  onChange: (d: Partial<Draft>) => void
  onSave: () => void
  onCancel: () => void
}) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <label style={labelStyle}>Légende</label>
      <textarea
        dir="auto"
        value={draft.corps}
        onChange={(e) => onChange({ corps: e.target.value })}
        rows={Math.max(8, draft.corps.split('\n').length + 1)}
        style={{ width: '100%', fontFamily: 'inherit', fontSize: 14, lineHeight: 1.5, padding: 10, border: '1px solid #cbd5e1', borderRadius: 8, resize: 'vertical', boxSizing: 'border-box' }}
      />
      <AccrocheMeter corps={draft.corps} />
      <div style={{ fontSize: 12, color: '#64748b' }}>
        Le lien est ajouté automatiquement avant les hashtags : ne l’écrivez pas.
      </div>

      <fieldset style={{ border: '1px solid #e2e8f0', borderRadius: 10, padding: '10px 12px', display: 'flex', flexDirection: 'column', gap: 8 }}>
        <legend style={{ fontSize: 12, fontWeight: 700, color: '#334155', padding: '0 4px' }}>Textes de l’image</legend>
        <Field label="Titre" value={draft.headline} max={80} onChange={(v) => onChange({ headline: v })} />
        <Field label="Sous-titre" value={draft.subtitle} max={80} onChange={(v) => onChange({ subtitle: v })} />
        <Field label="Bouton" value={draft.cta} max={40} onChange={(v) => onChange({ cta: v })} />
        <Field label="Puces (séparées par des virgules, 4 max)" value={draft.tags} max={160} onChange={(v) => onChange({ tags: v })} />
        <div style={{ fontSize: 11, color: '#94a3b8' }}>Les chiffres clés viennent de la base et ne se modifient pas ici.</div>
      </fieldset>

      <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
        <label style={labelStyle}>Publication :</label>
        <input type="datetime-local" value={draft.scheduled_for} onChange={(e) => onChange({ scheduled_for: e.target.value })}
          style={{ fontSize: 13, padding: '4px 8px', border: '1px solid #cbd5e1', borderRadius: 6 }} />
      </div>
      <div style={{ display: 'flex', gap: 8 }}>
        <button onClick={onSave} disabled={busy} style={btnApprove}>💾 Enregistrer</button>
        <button onClick={onCancel} disabled={busy} style={btnGhost}>Annuler</button>
      </div>
    </div>
  )
}

function Field({ label, value, max, onChange }: { label: string; value: string; max: number; onChange: (v: string) => void }) {
  return (
    <label style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
      <span style={{ fontSize: 12, color: '#64748b' }}>{label}</span>
      <input value={value} maxLength={max} onChange={(e) => onChange(e.target.value)}
        style={{ fontSize: 13, padding: '6px 8px', border: '1px solid #cbd5e1', borderRadius: 6 }} />
    </label>
  )
}

// ─── Rédaction assistée (Claude) ─────────────────────────────────────────────

function RedactionPanel({ p, redaction, busy, onPatch, onVariantes, onMessage }: {
  p: SocialPost
  redaction: boolean
  busy: boolean
  onPatch: (body: any, confirmMsg?: string) => Promise<boolean>
  onVariantes: () => Promise<void>
  onMessage: (txt: string, kind?: 'info' | 'error') => void
}) {
  const [consigne, setConsigne] = useState('')
  const [loading, setLoading] = useState(false)
  const [local, setLocal] = useState<VarianteRedaction[] | null>(null)
  const variantes = local ?? p.variantes ?? null

  async function rediger() {
    setLoading(true)
    try {
      const res = await fetch(`/api/admin/social/${p.id}/rediger`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ consigne: consigne || undefined }),
      })
      const data = await res.json()
      if (res.ok) {
        setLocal(data.variantes)
        await onVariantes()
      } else onMessage(data.error || 'Erreur de rédaction', 'error')
    } catch {
      onMessage('Erreur réseau', 'error')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div style={{ background: '#faf5ff', border: '1px solid #e9d5ff', borderRadius: 12, padding: 12 }}>
      <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
        <span style={{ fontSize: 13, fontWeight: 700, color: '#5b21b6' }}>✨ Réécrire avec Claude</span>
        <input
          value={consigne}
          onChange={(e) => setConsigne(e.target.value)}
          placeholder="Consigne facultative : plus court, insister sur…"
          maxLength={300}
          disabled={!redaction}
          style={{ flex: '1 1 180px', fontSize: 13, padding: '6px 8px', border: '1px solid #ddd6fe', borderRadius: 6 }}
        />
        <button onClick={rediger} disabled={!redaction || loading || busy} style={btnClaude}
          title={redaction ? '' : 'ANTHROPIC_API_KEY non configurée'}>
          {loading ? 'Rédaction… (≈20 s)' : variantes ? '↻ Nouvelles variantes' : 'Proposer 3 variantes'}
        </button>
      </div>
      <div style={{ fontSize: 11, color: '#7c3aed', marginTop: 6 }}>
        Claude ne reçoit que les données de ce post et ne doit rien inventer ; chaque chiffre est revérifié. Relisez toujours avant de publier.
      </div>

      {variantes && variantes.length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginTop: 10 }}>
          {variantes.map((v, i) => (
            <div key={i} style={{ background: 'white', border: '1px solid #e9d5ff', borderRadius: 10, padding: 10 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6, gap: 8 }}>
                <span style={{ fontSize: 12, fontWeight: 700, color: '#6d28d9', textTransform: 'capitalize' }}>{v.ton}{v.langue === 'ar' ? ' · العربية' : ''}</span>
                <button
                  disabled={busy}
                  onClick={async () => {
                    if (await onPatch({ corps: v.corps })) onMessage(`Variante « ${v.ton} » appliquée.`)
                  }}
                  style={btnSmallClaude}
                >
                  Utiliser cette version
                </button>
              </div>
              <div style={{ whiteSpace: 'pre-wrap', fontSize: 13, lineHeight: 1.45, color: '#1e293b' }}><Lignes texte={v.corps} /></div>
              {v.alertes?.map((a, j) => (
                <div key={j} style={{ marginTop: 6, fontSize: 12, color: '#b45309' }}>⚠️ {a}</div>
              ))}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

// ─── Styles ──────────────────────────────────────────────────────────────────

const btnBase: React.CSSProperties = {
  fontSize: 13, fontWeight: 600, padding: '7px 12px', borderRadius: 8, border: 'none', cursor: 'pointer',
}
const btnPrimary: React.CSSProperties = { ...btnBase, background: '#2563eb', color: 'white' }
const btnSecondary: React.CSSProperties = { ...btnBase, background: '#e2e8f0', color: '#334155' }
const btnApprove: React.CSSProperties = { ...btnBase, background: '#059669', color: 'white' }
const btnPublish: React.CSSProperties = { ...btnBase, background: '#7c3aed', color: 'white' }
const btnGhost: React.CSSProperties = { ...btnBase, background: 'transparent', color: '#64748b', border: '1px solid #cbd5e1' }
const btnClaude: React.CSSProperties = { ...btnBase, background: '#6d28d9', color: 'white' }
const btnSmallClaude: React.CSSProperties = { ...btnBase, fontSize: 12, padding: '4px 10px', background: '#ede9fe', color: '#5b21b6' }
const selectStyle: React.CSSProperties = { fontSize: 13, padding: '7px 8px', border: '1px solid #cbd5e1', borderRadius: 8, background: 'white' }
const panelStyle: React.CSSProperties = { background: 'white', border: '1px solid #e2e8f0', borderRadius: 12, padding: 14, marginBottom: 16 }
const labelStyle: React.CSSProperties = { fontSize: 12, color: '#64748b', fontWeight: 600 }
const th: React.CSSProperties = { padding: '6px 8px', fontWeight: 600 }
const td: React.CSSProperties = { padding: '6px 8px' }
