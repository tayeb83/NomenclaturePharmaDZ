'use client'

import { useEffect, useMemo, useState } from 'react'
import { SECTION_PAR_TYPE, analyserImportIa, promptIa, type ImportAnalyse } from '@/lib/rcp-reference'
import type { FaitType } from '@/lib/rcp-core'

const box: React.CSSProperties = { background: 'white', border: '1px solid #e2e8f0', borderRadius: 10, padding: 16 }
const input: React.CSSProperties = { border: '1px solid #cbd5e1', borderRadius: 6, padding: '7px 10px', fontSize: 13.5, fontFamily: 'inherit', minWidth: 0, width: '100%' }
const lbl: React.CSSProperties = { display: 'grid', gap: 4, fontSize: 11.5, fontWeight: 700, color: '#64748b', textTransform: 'uppercase', letterSpacing: '.04em' }
const btn = (bg = 'white', color = '#0f172a', border = '#cbd5e1'): React.CSSProperties => ({
  padding: '6px 12px', borderRadius: 6, border: `1px solid ${border}`, background: bg, color, fontSize: 12.5, fontWeight: 600, cursor: 'pointer', fontFamily: 'inherit',
})
const pill = (on: boolean): React.CSSProperties => ({
  ...btn(on ? '#e0f2fe' : 'white', on ? '#075985' : '#0f172a', on ? '#38bdf8' : '#cbd5e1'), textTransform: 'none', letterSpacing: 0,
})

export const SOURCES = [
  { v: 'ansm', label: 'ANSM · BDPM', hint: 'base-donnees-publique.medicaments.gouv.fr (Licence Ouverte)' },
  { v: 'ema', label: 'EMA · EPAR', hint: 'ema.europa.eu (réutilisation autorisée, source citée)' },
  { v: 'anpp', label: 'ANPP', hint: 'RCP algérien hors portail' },
  { v: 'laboratoire', label: 'Laboratoire', hint: 'RCP transmis par le titulaire' },
  { v: 'autre', label: 'Autre', hint: '' },
] as const

async function post(body: Record<string, unknown>) {
  const res = await fetch('/api/admin/rcp', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
  const json = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(json.error || 'Échec')
  return json
}

type Fiche = { n_enreg: string; code: string; nom_marque: string; forme: string | null; dosage: string | null; labo: string | null; dci: string }

/**
 * « Ajouter un RCP de référence » : substance(s), produit de référence, source,
 * PDF (déposé ou adresse officielle), portée (toute la DCI ou certaines fiches).
 */
export function ReferenceForm({ auteur, setAuteur, onCreated }: { auteur: string; setAuteur: (v: string) => void; onCreated: (id: string) => void }) {
  const [dcis, setDcis] = useState<string[]>([])
  const [q, setQ] = useState('')
  const [suggest, setSuggest] = useState<{ dci: string; n: number }[]>([])
  const [nom, setNom] = useState('')
  const [labo, setLabo] = useState('')
  const [source, setSource] = useState<string>('ansm')
  const [sourceUrl, setSourceUrl] = useState('')
  const [version, setVersion] = useState('')
  const [pdfUrl, setPdfUrl] = useState('')
  const [portee, setPortee] = useState<'dci' | 'fiches'>('dci')
  const [fiches, setFiches] = useState<Fiche[]>([])
  const [choix, setChoix] = useState<Set<string>>(new Set())
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    const t = q.trim()
    if (t.length < 2) { setSuggest([]); return }
    const ctl = new AbortController()
    const h = setTimeout(() => {
      fetch(`/api/admin/rcp?dcis=${encodeURIComponent(t)}`, { signal: ctl.signal })
        .then(r => r.json()).then(j => setSuggest(j.dcis || [])).catch(() => {})
    }, 200)
    return () => { clearTimeout(h); ctl.abort() }
  }, [q])

  useEffect(() => {
    if (!dcis.length) { setFiches([]); return }
    fetch(`/api/admin/rcp?fiches=${encodeURIComponent(dcis.join('|'))}`).then(r => r.json()).then(j => setFiches(j.fiches || [])).catch(() => setFiches([]))
  }, [dcis])

  const cle = (f: Fiche) => `${f.n_enreg}|${f.code}`
  const nbFiches = useMemo(() => fiches.length, [fiches])

  async function upload(file: File) {
    setBusy(true); setMsg('')
    try {
      const fd = new FormData()
      fd.append('file', file)
      fd.append('name', nom || file.name.replace(/\.pdf$/i, ''))
      const res = await fetch('/api/admin/rcp/upload', { method: 'POST', body: fd })
      const json = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(json.error || 'Échec de l\'envoi')
      setPdfUrl(json.url); setMsg('PDF déposé.')
    } catch (e: any) { setMsg(e.message) } finally { setBusy(false) }
  }

  async function submit() {
    setBusy(true); setMsg('')
    try {
      const json = await post({
        action: 'creer_reference', dcis, nom_commercial: nom, laboratoire: labo, source_type: source, source_url: sourceUrl,
        version_texte: version, pdf_url: pdfUrl, depose_par: auteur,
        fiches: portee === 'fiches' ? fiches.filter(f => choix.has(cle(f))).map(f => ({ n_enreg: f.n_enreg, code: f.code })) : [],
      })
      setMsg('RCP de référence créé : ajoutez ses faits, puis relisez et publiez.')
      setDcis([]); setNom(''); setLabo(''); setSourceUrl(''); setVersion(''); setPdfUrl(''); setChoix(new Set()); setPortee('dci')
      onCreated(json.rcp)
    } catch (e: any) { setMsg(e.message) } finally { setBusy(false) }
  }

  const pret = dcis.length > 0 && nom.trim().length >= 2 && /^https:\/\//.test(pdfUrl) && auteur.trim() && (portee === 'dci' || choix.size > 0)

  return (
    <div style={{ display: 'grid', gap: 12 }}>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 12 }}>
        <div style={lbl}>
          Substance(s) de la nomenclature
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            {dcis.map(d => (
              <span key={d} style={{ ...pill(true), cursor: 'default' }}>{d} <button onClick={() => setDcis(dcis.filter(x => x !== d))} style={{ border: 0, background: 'none', cursor: 'pointer', color: '#075985' }} aria-label={`Retirer ${d}`}>×</button></span>
            ))}
          </div>
          <input style={{ ...input, textTransform: 'none' }} value={q} onChange={e => setQ(e.target.value)} placeholder="metformine…" />
          {suggest.length > 0 && (
            <div style={{ border: '1px solid #e2e8f0', borderRadius: 6, maxHeight: 180, overflowY: 'auto', textTransform: 'none', letterSpacing: 0, fontWeight: 500 }}>
              {suggest.map(s => (
                <button key={s.dci} onClick={() => { if (!dcis.includes(s.dci)) setDcis([...dcis, s.dci]); setQ(''); setSuggest([]) }}
                  style={{ display: 'block', width: '100%', textAlign: 'left', border: 0, background: 'white', padding: '6px 9px', cursor: 'pointer', fontSize: 13, fontFamily: 'inherit' }}>
                  {s.dci} <span style={{ color: '#94a3b8' }}>· {s.n} fiche(s)</span>
                </button>
              ))}
            </div>
          )}
          <span style={{ textTransform: 'none', letterSpacing: 0, fontWeight: 400 }}>Ajoutez les sels utilisés dans la nomenclature (ex. METFORMINE et METFORMINE CHLORHYDRATE).</span>
        </div>
        <label style={lbl}>Produit de référence<input style={input} value={nom} onChange={e => setNom(e.target.value)} placeholder="GLUCOPHAGE 850 mg, comprimé pelliculé" /></label>
        <label style={lbl}>Laboratoire titulaire<input style={input} value={labo} onChange={e => setLabo(e.target.value)} placeholder="facultatif" /></label>
        <label style={lbl}>Date de révision / version<input style={input} value={version} onChange={e => setVersion(e.target.value)} placeholder="03/2025" /></label>
        <label style={lbl}>Déposé par (votre nom)<input style={input} value={auteur} onChange={e => setAuteur(e.target.value)} placeholder="Dr …" /></label>
      </div>

      <div style={lbl}>
        Source
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          {SOURCES.map(s => <button key={s.v} type="button" style={pill(source === s.v)} title={s.hint} onClick={() => setSource(s.v)}>{s.label}</button>)}
        </div>
      </div>
      <label style={lbl}>Page officielle du document (facultatif)<input style={input} value={sourceUrl} onChange={e => setSourceUrl(e.target.value)} placeholder="https://base-donnees-publique.medicaments.gouv.fr/…" /></label>

      <div style={{ border: '2px dashed #cbd5e1', borderRadius: 10, padding: 12, display: 'grid', gap: 8, background: '#fbfcfd' }}>
        <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap', fontSize: 13 }}>
          <strong>📄 PDF</strong>
          <input type="file" accept="application/pdf" disabled={busy} onChange={e => { const f = e.target.files?.[0]; if (f) upload(f) }} />
          <span style={{ color: '#64748b' }}>4 Mo maximum (Vercel Blob), ou collez l'adresse https du PDF officiel :</span>
        </div>
        <input style={input} value={pdfUrl} onChange={e => setPdfUrl(e.target.value.trim())} placeholder="https://…/rcp.pdf" />
        {pdfUrl && /^https:\/\//.test(pdfUrl) && <a href={pdfUrl} target="_blank" rel="noopener noreferrer" style={{ color: '#0284c7', fontSize: 12.5 }}>Vérifier le PDF ↗</a>}
      </div>

      <div style={lbl}>
        Portée
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          <button type="button" style={pill(portee === 'dci')} onClick={() => setPortee('dci')}>Toute la substance{dcis.length ? ` (${nbFiches} fiches)` : ''}</button>
          <button type="button" style={pill(portee === 'fiches')} onClick={() => setPortee('fiches')} disabled={!dcis.length}>Seulement certaines fiches…</button>
        </div>
        <span style={{ textTransform: 'none', letterSpacing: 0, fontWeight: 400 }}>
          Toute la substance : affiché sur chaque fiche de la DCI qui n'a pas de RCP ANPP, avec la mention « RCP d'un autre produit ». Les faits « produit » (excipients…) n'y apparaissent pas.
        </span>
      </div>
      {portee === 'fiches' && (
        <div style={{ maxHeight: 220, overflowY: 'auto', border: '1px solid #e2e8f0', borderRadius: 8, padding: 6, display: 'grid', gap: 2 }}>
          {fiches.map(f => (
            <label key={cle(f)} style={{ display: 'flex', gap: 8, fontSize: 13, alignItems: 'center', cursor: 'pointer' }}>
              <input type="checkbox" checked={choix.has(cle(f))} onChange={e => { const n = new Set(choix); if (e.target.checked) n.add(cle(f)); else n.delete(cle(f)); setChoix(n) }} />
              <strong>{f.nom_marque}</strong> <span style={{ color: '#64748b' }}>{[f.forme, f.dosage, f.labo].filter(Boolean).join(' · ')} · {f.n_enreg}</span>
            </label>
          ))}
          {!fiches.length && <span style={{ fontSize: 13, color: '#64748b' }}>Aucune fiche pour ces substances.</span>}
        </div>
      )}

      <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
        <button style={btn('#0f172a', 'white', '#0f172a')} disabled={busy || !pret} onClick={submit}>Créer le RCP de référence</button>
        {!auteur.trim() && <span style={{ fontSize: 12.5, color: '#b45309' }}>Renseignez votre nom (dépôt tracé).</span>}
        {msg && <span style={{ fontSize: 13 }}>{msg}</span>}
      </div>
    </div>
  )
}

const TYPES: { v: FaitType; label: string; aide: string }[] = [
  { v: 'dose', label: 'Posologie', aide: '« 500–850 mg × 2–3/j » ou « max 3 g/j »' },
  { v: 'rein', label: 'Rein', aide: '« DFG 30–44 : max 1 000 mg/j » — le plus sévère devient le feu' },
  { v: 'contre_indication', label: 'Contre-indication', aide: '« Insuffisance hépatique »' },
  { v: 'grossesse', label: 'Grossesse / allaitement', aide: '« Grossesse : relais insuline » ou « Allaitement »' },
  { v: 'conduite', label: 'Conduite', aide: '« Pas d\'effet » ou « Niveau 2 : prudence »' },
  { v: 'interaction', label: 'Interaction', aide: '« Produits de contraste iodés »' },
  { v: 'effet', label: 'Effet indésirable', aide: '« Troubles digestifs (nausées, diarrhée) »' },
  { v: 'conseil', label: 'Conseil au comptoir', aide: '« À prendre pendant ou à la fin du repas »' },
]

/** Saisie d'un fait court, toujours en brouillon. */
export function FaitForm({ rcp, onAdded }: { rcp: string; onAdded: () => void }) {
  const [type, setType] = useState<FaitType>('dose')
  const [section, setSection] = useState(SECTION_PAR_TYPE.dose)
  const [page, setPage] = useState('')
  const [libelle, setLibelle] = useState('')
  const [gravite, setGravite] = useState('')
  const [population, setPopulation] = useState('adulte')
  const [feu, setFeu] = useState('')
  const [frequence, setFrequence] = useState('frequent')
  const [portee, setPortee] = useState<'substance' | 'produit'>('substance')
  const [contexte, setContexte] = useState('')
  const [libelleAr, setLibelleAr] = useState('')
  const [epingle, setEpingle] = useState(false)
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)

  const changeType = (t: FaitType) => { setType(t); setSection(SECTION_PAR_TYPE[t]); setGravite(''); setFeu('') }
  const aide = TYPES.find(t => t.v === type)?.aide

  async function submit() {
    setBusy(true); setMsg('')
    try {
      await post({ action: 'ajouter_fait', rcp, fait: { type, section, page: Number(page), libelle, gravite, population, feu, frequence, portee, contexte, libelle_ar: libelleAr, epingle } })
      setLibelle(''); setContexte(''); setLibelleAr(''); setEpingle(false); setMsg('Ajouté en brouillon.'); onAdded()
    } catch (e: any) { setMsg(e.message) } finally { setBusy(false) }
  }

  const sel = (value: string, set: (v: string) => void, opts: [string, string][]) => (
    <select style={input} value={value} onChange={e => set(e.target.value)}>{opts.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
  )

  return (
    <div style={{ ...box, background: '#f8fafc', display: 'grid', gap: 10 }}>
      <strong style={{ fontSize: 14 }}>➕ Ajouter un fait</strong>
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
        {TYPES.map(t => <button key={t.v} type="button" style={pill(type === t.v)} onClick={() => changeType(t.v)}>{t.label}</button>)}
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 3fr) 80px 80px', gap: 8 }}>
        <label style={lbl}>Libellé public (court)<input style={input} value={libelle} maxLength={140} onChange={e => setLibelle(e.target.value)} placeholder={aide} /></label>
        <label style={lbl}>Rubrique<input style={input} value={section} onChange={e => setSection(e.target.value)} /></label>
        <label style={lbl}>Page PDF<input style={input} value={page} inputMode="numeric" onChange={e => setPage(e.target.value.replace(/\D/g, ''))} /></label>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 8 }}>
        {type === 'dose' && <label style={lbl}>Population{sel(population, setPopulation, [['adulte', 'Adulte'], ['enfant', 'Enfant'], ['personne_agee', 'Personne âgée'], ['non_precisee', 'Non précisée']])}</label>}
        {(type === 'grossesse' || type === 'conduite' || type === 'rein') && (
          <label style={lbl}>Feu{sel(feu, setFeu, [['', '— (gris)'], ['vert', '🟢 vert'], ['orange', '🟠 orange'], ['rouge', '🔴 rouge']])}</label>
        )}
        {(type === 'grossesse' || type === 'interaction') && (
          <label style={lbl}>Gravité{sel(gravite, setGravite, [['', '—'], ['contre_indiquee', 'Contre-indiquée'], ['deconseillee', 'Déconseillée'], ['precaution', 'Précaution d\'emploi'], ['a_prendre_en_compte', 'À prendre en compte'], ['non_precisee', 'Non précisée']])}</label>
        )}
        {type === 'effet' && (
          <label style={lbl}>Fréquence{sel(frequence, setFrequence, [['tres_frequent', 'Très fréquent'], ['frequent', 'Fréquent'], ['peu_frequent', 'Peu fréquent'], ['rare', 'Rare'], ['tres_rare', 'Très rare'], ['indeterminee', 'Indéterminée']])}</label>
        )}
        <label style={lbl}>Portée{sel(portee, v => setPortee(v as 'substance' | 'produit'), [['substance', 'Substance (toutes les fiches)'], ['produit', 'Produit (fiches rattachées seulement)']])}</label>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) auto', gap: 8, alignItems: 'end' }}>
        <label style={lbl}>Libellé en arabe (facultatif)<input style={{ ...input, direction: 'rtl', textAlign: 'right' }} lang="ar" value={libelleAr} maxLength={200} onChange={e => setLibelleAr(e.target.value)} placeholder="الترجمة العربية" /></label>
        <label style={{ fontSize: 13, paddingBottom: 8 }}><input type="checkbox" checked={epingle} onChange={e => setEpingle(e.target.checked)} /> 📌 Dans « L'essentiel »</label>
      </div>
      <label style={lbl}>Phrase d'origine (admin seulement, jamais publiée)<input style={input} value={contexte} onChange={e => setContexte(e.target.value)} placeholder="facultatif : aide à la relecture" /></label>
      <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
        <button style={btn('#0f172a', 'white', '#0f172a')} disabled={busy || !libelle.trim() || !page} onClick={submit}>Ajouter en brouillon</button>
        {msg && <span style={{ fontSize: 13 }}>{msg}</span>}
      </div>
    </div>
  )
}

const TYPE_COURT: Record<FaitType, string> = {
  dose: 'Posologie', rein: 'Rein', contre_indication: 'Contre-ind.', grossesse: 'Grossesse', conduite: 'Conduite',
  interaction: 'Interaction', effet: 'Effet', conseil: 'Conseil',
}
const FEU_ICON: Record<string, string> = { vert: '🟢', orange: '🟠', rouge: '🔴' }

type DocIa = { rcp_id: string; nom_commercial: string; laboratoire_anpp: string | null; version_texte: string | null; dcis: string[]; pdf_url: string }

/**
 * Import des faits préparés par une IA externe : 1. copier le prompt (avec le PDF),
 * 2. coller la réponse JSON, aperçu contrôlé, 3. importer en brouillon.
 */
export function ImportIa({ doc, nbAuto = 0, onImported }: { doc: DocIa; nbAuto?: number; onImported: () => void }) {
  const [rejeterAuto, setRejeterAuto] = useState(true)
  const [open, setOpen] = useState(false)
  const [texte, setTexte] = useState('')
  const [copie, setCopie] = useState('')
  const [showPrompt, setShowPrompt] = useState(false)
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)

  const prompt = useMemo(() => promptIa({ nom_commercial: doc.nom_commercial, laboratoire: doc.laboratoire_anpp, version_texte: doc.version_texte, dcis: doc.dcis }), [doc])
  const analyse = useMemo<{ ok: ImportAnalyse | null; err: string }>(() => {
    if (!texte.trim()) return { ok: null, err: '' }
    try { return { ok: analyserImportIa(texte), err: '' } } catch (e: any) { return { ok: null, err: e.message } }
  }, [texte])

  async function copier() {
    try { await navigator.clipboard.writeText(prompt); setCopie('Prompt copié.') }
    catch { setShowPrompt(true); setCopie('Copie impossible : sélectionnez le texte ci-dessous.') }
  }

  async function importer() {
    setBusy(true); setMsg('')
    try {
      const json = await post({ action: 'importer_ia', rcp: doc.rcp_id, json: texte, rejeter_auto: nbAuto > 0 && rejeterAuto })
      setMsg(`${json.ajoutes} fait(s) ajouté(s) en brouillon${json.doublons ? `, ${json.doublons} déjà présent(s)` : ''}${json.erreurs?.length ? `, ${json.erreurs.length} écarté(s)` : ''}${json.rejetes_auto ? `, ${json.rejetes_auto} ancien(s) fait(s) automatique(s) rejeté(s)` : ''}. Relisez-les ci-dessous avant de publier.`)
      setTexte(''); onImported()
    } catch (e: any) { setMsg(e.message) } finally { setBusy(false) }
  }

  if (!open) {
    return (
      <button style={{ ...btn('#eef2ff', '#3730a3', '#c7d2fe'), width: '100%', padding: '9px 12px', textAlign: 'left' }} onClick={() => setOpen(true)}>
        🤖 Préparer les faits avec une IA (prompt + import JSON)
      </button>
    )
  }

  const ok = analyse.ok
  return (
    <div style={{ ...box, background: '#f5f7ff', borderColor: '#c7d2fe', display: 'grid', gap: 10 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <strong style={{ fontSize: 14 }}>🤖 Préparer les faits avec une IA</strong>
        <button style={btn()} onClick={() => setOpen(false)}>Fermer</button>
      </div>

      <div style={{ display: 'grid', gap: 6, fontSize: 13 }}>
        <div><strong>1.</strong> Copiez le prompt et donnez-le à l'IA (Claude, ChatGPT…) avec le PDF du RCP.</div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
          <button style={btn('#3730a3', 'white', '#3730a3')} onClick={copier}>📋 Copier le prompt</button>
          <a href={doc.pdf_url} target="_blank" rel="noopener noreferrer" style={{ color: '#0284c7', fontSize: 13 }}>Télécharger le PDF ↗</a>
          <button style={btn()} onClick={() => setShowPrompt(!showPrompt)}>{showPrompt ? 'Masquer' : 'Voir'} le prompt</button>
          {copie && <span style={{ color: '#475569' }}>{copie}</span>}
        </div>
        {showPrompt && <textarea readOnly value={prompt} style={{ ...input, minHeight: 220, fontFamily: 'ui-monospace, monospace', fontSize: 12 }} onFocus={e => e.currentTarget.select()} />}
      </div>

      <div style={{ display: 'grid', gap: 6, fontSize: 13 }}>
        <div><strong>2.</strong> Collez la réponse de l'IA (le JSON, avec ou sans <code>```json</code>).</div>
        <textarea value={texte} onChange={e => setTexte(e.target.value)} placeholder='{ "faits": [ … ] }'
          style={{ ...input, minHeight: 140, fontFamily: 'ui-monospace, monospace', fontSize: 12 }} />
        {analyse.err && <div style={{ color: '#b91c1c' }}>⚠️ {analyse.err}</div>}
      </div>

      {ok && (
        <div style={{ display: 'grid', gap: 8 }}>
          <div style={{ fontSize: 13 }}>
            <strong>3.</strong> Aperçu : <strong style={{ color: '#15803d' }}>{ok.faits.length} fait(s) valide(s)</strong>
            {ok.erreurs.length > 0 && <> · <strong style={{ color: '#b91c1c' }}>{ok.erreurs.length} écarté(s)</strong></>}
          </div>
          {ok.avertissements.length > 0 && (
            <ul style={{ margin: 0, paddingLeft: 18, fontSize: 12.5, color: '#b45309' }}>
              {ok.avertissements.map(e => <li key={e.index}>n° {e.index + 1}{e.libelle ? ` « ${e.libelle.slice(0, 60)} »` : ''} : {e.message}</li>)}
            </ul>
          )}
          {ok.erreurs.length > 0 && (
            <ul style={{ margin: 0, paddingLeft: 18, fontSize: 12.5, color: '#b91c1c' }}>
              {ok.erreurs.map(e => <li key={e.index}>n° {e.index + 1}{e.libelle ? ` « ${e.libelle.slice(0, 60)} »` : ''} : {e.message}</li>)}
            </ul>
          )}
          <div style={{ maxHeight: 320, overflowY: 'auto', border: '1px solid #e2e8f0', borderRadius: 8, background: 'white' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12.5 }}>
              <thead><tr style={{ background: '#f8fafc', textAlign: 'left' }}>
                <th style={{ padding: '6px 8px' }}>Type</th><th style={{ padding: '6px 8px' }}>Fait</th><th style={{ padding: '6px 8px' }}>Rub. · p.</th><th style={{ padding: '6px 8px' }}>Détail</th>
              </tr></thead>
              <tbody>
                {ok.faits.map((f, i) => (
                  <tr key={i} style={{ borderTop: '1px solid #eef2f6', verticalAlign: 'top' }}>
                    <td style={{ padding: '6px 8px', whiteSpace: 'nowrap' }}>{TYPE_COURT[f.type]}</td>
                    <td style={{ padding: '6px 8px' }}>
                      <strong>{f.epingle ? '📌 ' : ''}{f.libelle}</strong>
                      {f.libelle_ar && <div dir="rtl" lang="ar" style={{ textAlign: 'right', color: '#0f172a', marginTop: 2 }}>{f.libelle_ar}</div>}
                      {f.contexte && <div style={{ color: '#64748b', fontStyle: 'italic', marginTop: 2 }}>« {f.contexte.slice(0, 160)}{f.contexte.length > 160 ? '…' : ''} »</div>}
                    </td>
                    <td style={{ padding: '6px 8px', whiteSpace: 'nowrap' }}>
                      <a href={`${doc.pdf_url}#page=${f.page}`} target="_blank" rel="noopener noreferrer" style={{ color: '#0284c7' }}>{f.section} · p.{f.page}</a>
                    </td>
                    <td style={{ padding: '6px 8px', color: '#475569' }}>
                      {[f.feu && FEU_ICON[f.feu], f.population, f.gravite, f.frequence, f.cible && `→ ${f.cible}`, f.portee === 'produit' && 'portée produit'].filter(Boolean).join(' · ')}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {nbAuto > 0 && (
            <label style={{ fontSize: 13, background: '#fff7ed', border: '1px solid #fed7aa', borderRadius: 6, padding: '6px 10px' }}>
              <input type="checkbox" checked={rejeterAuto} onChange={e => setRejeterAuto(e.target.checked)} />{' '}
              Rejeter les {nbAuto} fait(s) extraits automatiquement de ce RCP (ils doublent souvent ceux de l'IA ; rien n'est supprimé)
            </label>
          )}
          <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
            <button style={btn('#0f172a', 'white', '#0f172a')} disabled={busy || !ok.faits.length} onClick={importer}>
              Importer {ok.faits.length} fait(s) en brouillon
            </button>
            <span style={{ fontSize: 12, color: '#64748b' }}>Rien n'est publié : chaque fait reste à relire (lien vers la page du PDF).</span>
          </div>
        </div>
      )}
      {msg && <div style={{ fontSize: 13, background: '#e0f2fe', borderRadius: 6, padding: '6px 10px' }}>{msg}</div>}
    </div>
  )
}
