'use client'

import { useEffect, useState } from 'react'
import { RELATIONS, RELATION_SIGNE, lienCim11, type Relation } from '@/lib/cim11'
import type { CodeAdmin, ResultatCim11 } from '@/lib/cim11-admin'
import type { AdminFait } from '@/lib/rcp-admin'

const RELATION_LABEL: Record<Relation, string> = { exact: 'exacte', large: 'plus large', proche: 'proche' }
const btn = (bg = 'white', color = '#0f172a', border = '#cbd5e1'): React.CSSProperties => ({
  padding: '3px 9px', borderRadius: 6, border: `1px solid ${border}`, background: bg, color, fontSize: 12, fontWeight: 600, cursor: 'pointer', fontFamily: 'inherit',
})
const champ: React.CSSProperties = { border: '1px solid #cbd5e1', borderRadius: 6, padding: '4px 8px', fontSize: 12.5, fontFamily: 'inherit', background: 'white' }

/** Code, titres officiels et, pour l'admin seulement, la correspondance CIM-10 de l'OMS. */
function Titre({ c }: { c: ResultatCim11 }) {
  const page = lienCim11(c.uri, c.version)
  return (
    <span style={{ flex: '1 1 240px', minWidth: 0, fontSize: 12.5 }}>
      <strong style={{ fontFamily: 'ui-monospace, monospace' }}>{page ? <a href={page} target="_blank" rel="noopener noreferrer" style={{ color: '#0284c7' }}>{c.code}</a> : c.code}</strong>{' '}
      {c.titre_fr}{c.titre_ar && <> · <bdi lang="ar">{c.titre_ar}</bdi></>}
      <span style={{ color: '#64748b' }}>{c.cim10_code ? ` · CIM-10 (OMS) : ${c.cim10_code} ${c.cim10_titre ?? ''}` : ' · pas de code CIM-10 précis'}</span>
    </span>
  )
}

/**
 * Codes CIM-11 d'une indication ou d'une contre-indication : recherche, relation, validation.
 * Un code proposé n'apparaît pas sur le site ; il faut le valider avec son nom.
 */
export function CodesCim11({ fait, codes, reviewer, onChange }: { fait: AdminFait; codes: CodeAdmin[]; reviewer: string; onChange: () => Promise<void> | void }) {
  const [open, setOpen] = useState(false)
  // premier terme du libellé : « Fièvre, en particulier… » → « Fièvre » (le reste brouille la recherche)
  const [texte, setTexte] = useState(() => fait.libelle.split(/[,;:(]/)[0].trim() || fait.libelle)
  /** code saisi à la main : prioritaire sur la recherche par mots */
  const [saisie, setSaisie] = useState('')
  const [relation, setRelation] = useState<Relation>('exact')
  const [resultats, setResultats] = useState<ResultatCim11[] | null>(null)
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!open) return
    const ctrl = new AbortController()
    const params = saisie.trim() ? `cim11_code=${encodeURIComponent(saisie.trim())}` : `cim11=${encodeURIComponent(texte.slice(0, 200))}`
    setResultats(null); setMsg('')
    const t = setTimeout(async () => {
      try {
        const res = await fetch(`/api/admin/rcp?${params}`, { signal: ctrl.signal })
        const json = await res.json()
        if (!res.ok) throw new Error(json.error || 'Recherche impossible.')
        setResultats(json.resultats)
      } catch (e: any) { if (e.name !== 'AbortError') setMsg(e.message) }
    }, 300)
    return () => { clearTimeout(t); ctrl.abort() }
  }, [open, texte, saisie])

  async function agir(op: string, body: Record<string, unknown>) {
    setBusy(true); setMsg('')
    try {
      const res = await fetch('/api/admin/rcp', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'code', op, id: fait.id, ...body }) })
      const json = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(json.error || 'Échec')
      await onChange()
    } catch (e: any) { setMsg(e.message) } finally { setBusy(false) }
  }

  const choixRelation = (value: Relation, set: (r: Relation) => void) => (
    <select style={champ} value={value} disabled={busy} aria-label="Relation" onChange={e => set(e.target.value as Relation)}>
      {RELATIONS.map(r => <option key={r} value={r}>{RELATION_SIGNE[r]} {RELATION_LABEL[r]}</option>)}
    </select>
  )

  return (
    <div style={{ marginTop: 8, borderTop: '1px dashed #e2e8f0', paddingTop: 8, display: 'grid', gap: 6 }}>
      {codes.map(c => (
        <div key={c.code} style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
          <span title={c.statut === 'valide' ? `Validé par ${c.valide_par}` : 'Proposé : pas affiché sur le site'}>{c.statut === 'valide' ? '✅' : '📝'}</span>
          <Titre c={c} />
          {c.retire && <span style={{ fontSize: 12, color: '#b91c1c' }}>retiré par l'OMS : à remplacer</span>}
          {choixRelation(c.relation, r => agir('relation', { code: c.code, relation: r }))}
          {c.statut === 'valide'
            ? <button style={btn()} disabled={busy} onClick={() => agir('valider', { code: c.code, valide: false })}>Dévalider</button>
            : <button style={btn('#16a34a', 'white', '#16a34a')} disabled={busy || !reviewer.trim() || c.retire} title={reviewer.trim() ? undefined : 'Renseignez le relecteur'}
                onClick={() => agir('valider', { code: c.code, valide: true, reviewed_by: reviewer })}>Valider le code</button>}
          <button style={btn('white', '#991b1b', '#fca5a5')} disabled={busy} onClick={() => agir('retirer', { code: c.code })} aria-label={`Retirer ${c.code}`}>×</button>
        </div>
      ))}
      <div><button style={btn('#eef2ff', '#3730a3', '#c7d2fe')} aria-expanded={open} onClick={() => setOpen(!open)}>{open ? 'Fermer la recherche' : '🏷 Ajouter un code CIM-11'}</button></div>
      {open && (
        <div style={{ display: 'grid', gap: 6, background: '#f5f7ff', borderRadius: 8, padding: 10 }}>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
            <label style={{ fontSize: 12, fontWeight: 600, display: 'inline-flex', gap: 6, alignItems: 'center' }}>
              Je connais le code
              <input style={{ ...champ, width: 120, fontFamily: 'ui-monospace, monospace', textTransform: 'uppercase' }} value={saisie} maxLength={12} autoCapitalize="characters" spellCheck={false}
                onChange={e => setSaisie(e.target.value)} placeholder="MG3Z" />
            </label>
            {saisie && <button type="button" style={btn()} onClick={() => setSaisie('')}>Revenir à la recherche par mots</button>}
            <a href="https://icd.who.int/browse/latestrelease/mms/fr" target="_blank" rel="noopener noreferrer" style={{ color: '#0284c7', fontSize: 12 }}>Trouver un code sur le site de l'OMS ↗</a>
          </div>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
            <input style={{ ...champ, flex: '1 1 240px', opacity: saisie ? 0.5 : 1 }} disabled={!!saisie} value={texte} maxLength={200} onChange={e => setTexte(e.target.value)} aria-label="Rechercher dans la CIM-11" placeholder="ou chercher par mots : céphalée, صداع" />
            <label style={{ fontSize: 12 }}>Relation {choixRelation(relation, setRelation)}</label>
          </div>
          <span style={{ fontSize: 11.5, color: '#64748b' }}>≡ même notion · ⊃ le code couvre plus que le RCP · ≈ code voisin. La recherche porte sur les titres seulement : essayez aussi le terme médical (« myalgie »).</span>
          {resultats && !resultats.length && (
            <span role="status" style={{ fontSize: 12.5 }}>
              {saisie.trim()
                ? `Aucun code « ${saisie.trim().toUpperCase()} » dans la CIM-11 importée. Vérifiez la saisie ; les extensions (X…), le fonctionnement (V…) et la médecine traditionnelle ne sont pas importés.`
                : 'Aucun titre trouvé.'}
            </span>
          )}
          <div style={{ maxHeight: 260, overflowY: 'auto', display: 'grid', gap: 4 }}>
            {(resultats ?? []).map(r => {
              const deja = codes.some(c => c.code === r.code)
              return (
                <div key={r.code} style={{ display: 'flex', gap: 6, alignItems: 'center', background: 'white', borderRadius: 6, padding: '4px 8px' }}>
                  <Titre c={r} />
                  <button style={btn()} disabled={busy || deja} onClick={() => agir('ajouter', { code: r.code, relation })} aria-label={`Ajouter ${r.code}`}>{deja ? 'Ajouté' : 'Ajouter'}</button>
                </div>
              )
            })}
          </div>
        </div>
      )}
      {msg && <span role="alert" style={{ fontSize: 12.5, color: '#b91c1c' }}>{msg}</span>}
    </div>
  )
}
