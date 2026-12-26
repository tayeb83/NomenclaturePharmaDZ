'use client'

import { useCallback, useEffect, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import type { PpaAdminRow } from '@/lib/ppa'

/**
 * Saisie du PPA (prix public algérien) par médicament. Un prix vide supprime
 * la valeur : la fiche publique affiche alors « Prix non disponible ».
 */
export function PpaClient() {
  const url = useSearchParams()
  const [rows, setRows] = useState<PpaAdminRow[]>([])
  const [tableMissing, setTableMissing] = useState(false)
  const [q, setQ] = useState(url.get('q') ?? '')
  const [missing, setMissing] = useState(url.get('missing') === '1')
  const [edits, setEdits] = useState<Record<number, string>>({})
  const [msg, setMsg] = useState('')

  const load = useCallback(async () => {
    const res = await fetch(`/api/admin/ppa?q=${encodeURIComponent(q)}&missing=${missing ? 1 : 0}`)
    const json = await res.json().catch(() => ({}))
    if (res.ok) { setRows(json.rows || []); setTableMissing(!!json.tableMissing); setEdits({}) }
  }, [q, missing])
  useEffect(() => {
    const t = setTimeout(load, 250)
    return () => clearTimeout(t)
  }, [load])

  async function save(r: PpaAdminRow) {
    setMsg('')
    const res = await fetch('/api/admin/ppa', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ n_enreg: r.n_enreg, code: r.code, ppa: edits[r.id] }),
    })
    const json = await res.json().catch(() => ({}))
    if (!res.ok) { setMsg(json.error || 'Échec de l\'enregistrement'); return }
    const v = (edits[r.id] ?? '').replace(/\s/g, '').replace(',', '.')
    setRows(rs => rs.map(x => (x.n_enreg === r.n_enreg && x.code === r.code ? { ...x, ppa_dzd: v === '' ? null : v } : x)))
    setEdits(e => { const n = { ...e }; delete n[r.id]; return n })
    setMsg(`${r.nom_marque} : ${v === '' ? 'prix supprimé' : 'PPA enregistré'}.`)
  }

  return (
    <div className="adm-page">
      <div className="adm-head">
        <div>
          <h1>PPA, prix public algérien</h1>
          <p>Laissez le champ vide pour retirer un prix : la fiche affiche alors « Prix non disponible ».</p>
        </div>
      </div>

      {tableMissing && <div className="adm-msg err">Table absente : appliquez <code>sql/20_medicament_ppa.sql</code> sur la base avant de saisir.</div>}

      <div className="adm-card">
        <div className="adm-filtres">
          <input className="adm-input" placeholder="Nom, DCI, n° d'enregistrement, laboratoire…" aria-label="Rechercher un médicament" value={q} onChange={e => setQ(e.target.value)} />
          <label><input type="checkbox" checked={missing} onChange={e => setMissing(e.target.checked)} /> Sans PPA uniquement</label>
          <span role="status">{msg}</span>
        </div>
        <div className="adm-tw">
          <table className="adm-table">
            <thead><tr><th>Médicament</th><th>Forme et dosage</th><th>Conditionnement</th><th>Laboratoire</th><th>PPA (DA)</th><th><span className="adm-cache">Action</span></th></tr></thead>
            <tbody>
              {rows.map(r => {
                const dirty = r.id in edits
                return (
                  <tr key={r.id}>
                    <td><strong>{r.nom_marque}</strong><div className="adm-mu">{r.dci} · n° {r.n_enreg}</div></td>
                    <td>{[r.forme, r.dosage].filter(Boolean).join(', ')}</td>
                    <td style={{ maxWidth: 220 }}>{r.conditionnement}</td>
                    <td>{r.labo}</td>
                    <td>
                      <input className="adm-input" style={{ width: 110 }} inputMode="decimal" placeholder="Non dispo." aria-label={`PPA de ${r.nom_marque} ${r.dosage ?? ''}`}
                        value={edits[r.id] ?? (r.ppa_dzd ?? '')}
                        onChange={e => setEdits(s => ({ ...s, [r.id]: e.target.value }))}
                        onKeyDown={e => { if (e.key === 'Enter' && dirty) save(r) }} />
                    </td>
                    <td><button type="button" className={`adm-btn${dirty ? ' p' : ''}`} disabled={!dirty} onClick={() => save(r)}>Enregistrer</button></td>
                  </tr>
                )
              })}
              {rows.length === 0 && <tr><td colSpan={6} className="adm-mu">Aucun médicament.</td></tr>}
            </tbody>
          </table>
        </div>
        <p className="an-note">100 résultats au maximum : affinez la recherche.</p>
      </div>
    </div>
  )
}
