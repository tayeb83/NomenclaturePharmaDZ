'use client'

import { useCallback, useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { AVIS_STATUTS, AVIS_TYPES, lienReponse, type AvisRow, type AvisStatut, type AvisType } from '@/lib/avis-core'

const TYPE: Record<AvisType, string> = { idee: '💡 Idée', erreur: '🛠️ Erreur', critique: '💬 Critique', autre: '✉️ Autre' }
const STATUT: Record<AvisStatut, { label: string; tone: string }> = {
  nouveau: { label: 'Nouveau', tone: 'in' },
  en_cours: { label: 'En cours', tone: 'wa' },
  traite: { label: 'Traité', tone: 'ok' },
  indesirable: { label: 'Indésirable', tone: 'bad' },
}
const FILTRES = [
  { cle: 'ouverts', label: 'À traiter', garde: (s: AvisStatut) => s === 'nouveau' || s === 'en_cours' },
  { cle: 'traites', label: 'Traités', garde: (s: AvisStatut) => s === 'traite' },
  { cle: 'indesirables', label: 'Indésirables', garde: (s: AvisStatut) => s === 'indesirable' },
] as const
const date = (iso: string) => new Date(iso).toLocaleString('fr-FR', { dateStyle: 'medium', timeStyle: 'short' })

async function api(body?: unknown) {
  try {
    const res = await fetch('/api/admin/avis', body
      ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }
      : { cache: 'no-store' })
    return { ok: res.ok, json: await res.json().catch(() => ({})) }
  } catch { return { ok: false, json: { error: 'Connexion impossible' } } }
}

export default function AvisClient() {
  const router = useRouter()
  const [rows, setRows] = useState<AvisRow[] | null>(null)
  const [erreur, setErreur] = useState('')
  const [filtre, setFiltre] = useState<(typeof FILTRES)[number]['cle']>('ouverts')
  const [type, setType] = useState<AvisType | ''>('')
  const [busy, setBusy] = useState(false)

  const charger = useCallback(async () => {
    const { ok, json } = await api()
    if (ok) { setRows(json.avis); setErreur('') } else setErreur(json.error || 'Erreur de chargement')
  }, [])
  useEffect(() => { charger() }, [charger])

  async function agir(body: unknown) {
    setBusy(true)
    const { ok, json } = await api(body)
    setBusy(false)
    if (!ok) { setErreur(json.error || 'Action impossible'); return }
    await charger()
    router.refresh() // compteur du menu
  }

  const garde = FILTRES.find(f => f.cle === filtre)!.garde
  const visibles = (rows || []).filter(r => garde(r.statut) && (!type || r.type === type))

  return (
    <div className="adm-page">
      <div className="adm-head">
        <div>
          <h1>Messages des visiteurs</h1>
          <p>Idées, erreurs et critiques envoyées par le bouton « Votre avis » et la page /contact. Un message est effacé 12 mois après son dernier changement de statut.</p>
        </div>
        <label className="adm-field">Type
          <select className="adm-input" value={type} onChange={e => setType(e.target.value as AvisType | '')}>
            <option value="">Tous</option>
            {AVIS_TYPES.map(k => <option key={k} value={k}>{TYPE[k]}</option>)}
          </select>
        </label>
      </div>
      {erreur && <div className="adm-msg err" role="alert">{erreur}</div>}
      <div className="adm-subtabs">
        {FILTRES.map(f => (
          <button key={f.cle} className={filtre === f.cle ? 'on' : ''} aria-pressed={filtre === f.cle} onClick={() => setFiltre(f.cle)}>
            {f.label} ({(rows || []).filter(r => f.garde(r.statut)).length})
          </button>
        ))}
      </div>
      {!rows && !erreur && <p className="adm-mu">Chargement…</p>}
      {rows && !visibles.length && <div className="adm-card adm-mu">Aucun message ici.</div>}
      {visibles.map(r => {
        const reponse = lienReponse(r)
        return (
          <article key={r.id} className="adm-card">
            <h3>
              <span>{TYPE[r.type]} <span className={`adm-pill ${STATUT[r.statut].tone}`}>{STATUT[r.statut].label}</span></span>
              <time className="adm-mu" style={{ fontWeight: 400, fontSize: 12.5 }}>{date(r.created_at)}</time>
            </h3>
            <p dir="auto" style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', margin: '0 0 10px', fontSize: 15 }}>{r.message}</p>
            <p className="adm-mu" style={{ margin: '0 0 12px', fontSize: 13, overflowWrap: 'anywhere' }}>
              {r.page && <>Page : <a href={r.page} target="_blank" rel="noopener noreferrer"><bdi>{r.sujet || r.page}</bdi></a> · </>}
              {r.email ? <>E-mail : <bdi>{r.email}</bdi></> : 'Sans adresse e-mail'}
              {r.lang === 'ar' && ' · Site en arabe'}
            </p>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              {reponse && <a className="adm-btn p" href={reponse}>Répondre par e-mail</a>}
              {AVIS_STATUTS.filter(s => s !== r.statut).map(s => (
                <button key={s} className="adm-btn" disabled={busy} onClick={() => agir({ id: r.id, statut: s })}>{STATUT[s].label}</button>
              ))}
              <button className="adm-btn d" disabled={busy}
                onClick={() => { if (confirm('Supprimer définitivement ce message ?')) agir({ id: r.id, supprimer: true }) }}>Supprimer</button>
            </div>
          </article>
        )
      })}
    </div>
  )
}
