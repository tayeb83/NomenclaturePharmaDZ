'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { SECTION_PAR_TYPE, analyserImportIa, analyserTraductionsAr, indicationsSeules, porteeParDefaut, promptIa, promptIndications, promptTraductionAr, type ImportAnalyse, type TraductionAnalyse } from '@/lib/rcp-reference'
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

/** Où trouver le lien permanent du RCP, par source : DwaDZ ne stocke aucun PDF. */
export const LIEN_CONSEIL: Record<string, string> = {
  ansm: 'BDPM : lien de la page RCP du médicament (avec son specid), pas un PDF téléchargé : la BDPM sert toujours la version en vigueur.',
  ema: 'EMA : lien « Product information » de l\'EPAR (…-epar-product-information_fr.pdf), mis à jour par l\'EMA à chaque révision.',
  anpp: 'ANPP : lien du document sur le site de l\'ANPP.',
  laboratoire: 'Laboratoire : lien publié sur le site du titulaire (pas une pièce jointe ni un partage Drive).',
  autre: 'Lien de l\'éditeur du document.',
}

/** Copie hébergée (Vercel Blob, Drive, Dropbox…) : refusée, le serveur fait le même contrôle. */
export const estCopieHebergee = (url: string) =>
  /^https?:\/\/([^/?#]*\.)?(vercel-storage\.com|vercel\.app|drive\.google\.com|docs\.google\.com|googleusercontent\.com|dropbox\.com|dropboxusercontent\.com|onedrive\.live\.com|1drv\.ms|sharepoint\.com|wetransfer\.com|we\.tl|mediafire\.com|box\.com)([/:?#]|$)/i.test(url.trim())

/** Saisie du lien officiel du RCP, avec le conseil propre à la source. */
export function LienOfficiel({ source, pdfUrl, setPdfUrl }: { source: string; pdfUrl: string; setPdfUrl: (v: string) => void }) {
  const copie = estCopieHebergee(pdfUrl)
  return (
    <div style={{ border: '2px dashed #cbd5e1', borderRadius: 10, padding: 12, display: 'grid', gap: 8, background: '#fbfcfd' }}>
      <div style={{ fontSize: 13 }}>
        <strong>🔗 Lien officiel du RCP</strong>{' '}
        <span style={{ color: '#64748b' }}>Aucun PDF n'est stocké : le lien pointe chez l'éditeur, qui sert toujours la version à jour. {LIEN_CONSEIL[source] ?? ''}</span>
      </div>
      <input style={input} value={pdfUrl} onChange={e => setPdfUrl(e.target.value.trim())} placeholder="https://base-donnees-publique.medicaments.gouv.fr/…" />
      {copie && <span style={{ fontSize: 12.5, color: '#b91c1c' }}>Copie hébergée refusée : donnez le lien de l'éditeur (ANSM, EMA, ANPP, laboratoire).</span>}
      {pdfUrl && /^https:\/\//.test(pdfUrl) && !copie && <a href={pdfUrl} target="_blank" rel="noopener noreferrer" style={{ color: '#0284c7', fontSize: 12.5 }}>Vérifier le lien ↗</a>}
    </div>
  )
}

/** Lien d'un RCP de référence existant : le remplacer (copie hébergée → lien officiel, nouvelle adresse de l'éditeur). */
export function LiensReferenceEditor({ rcp, source, pdfUrl, sourceUrl, onSaved }: { rcp: string; source: string | null; pdfUrl: string; sourceUrl: string | null; onSaved: () => void }) {
  const copie = estCopieHebergee(pdfUrl)
  const [edit, setEdit] = useState(copie)
  const [lien, setLien] = useState(copie ? '' : pdfUrl)
  const [page, setPage] = useState(sourceUrl ?? '')
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)
  async function save() {
    setBusy(true); setMsg('')
    try { await post({ action: 'liens_reference', rcp, pdf_url: lien, source_url: page }); setMsg('Lien mis à jour.'); setEdit(false); onSaved() }
    catch (e: any) { setMsg(e.message) } finally { setBusy(false) }
  }
  return (
    <div style={{ display: 'grid', gap: 8 }}>
      {copie && (
        <p style={{ margin: 0, fontSize: 12.5, color: '#b91c1c', background: '#fef2f2', borderRadius: 6, padding: '6px 9px' }}>
          Ce RCP pointe vers une copie hébergée : il n'est plus affiché sur le site. Collez le lien officiel pour le rétablir.
        </p>
      )}
      {!edit ? (
        <div><button style={btn('white')} onClick={() => setEdit(true)}>Changer le lien officiel</button>{msg && <span style={{ fontSize: 13, marginLeft: 8 }}>{msg}</span>}</div>
      ) : (
        <>
          <LienOfficiel source={source ?? 'autre'} pdfUrl={lien} setPdfUrl={setLien} />
          <label style={lbl}>Page officielle du document (facultatif)<input style={input} value={page} onChange={e => setPage(e.target.value.trim())} /></label>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
            <button style={btn('#0f172a', 'white', '#0f172a')} disabled={busy || !/^https:\/\//.test(lien) || estCopieHebergee(lien) || estCopieHebergee(page)} onClick={save}>Enregistrer le lien</button>
            {!copie && <button style={btn('white')} disabled={busy} onClick={() => { setEdit(false); setLien(pdfUrl); setPage(sourceUrl ?? '') }}>Annuler</button>}
            {msg && <span style={{ fontSize: 13 }}>{msg}</span>}
          </div>
        </>
      )}
    </div>
  )
}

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

export type Cible = 'medicament' | 'substance'

/** Recherche en direct dans l'API admin (attente de 200 ms entre deux frappes). */
function useRecherche<T>(param: 'dcis' | 'medicaments', q: string): T[] {
  const [res, setRes] = useState<T[]>([])
  useEffect(() => {
    const t = q.trim()
    if (t.length < 2) { setRes([]); return }
    const ctl = new AbortController()
    const h = setTimeout(() => {
      fetch(`/api/admin/rcp?${param}=${encodeURIComponent(t)}`, { signal: ctl.signal })
        .then(r => r.json()).then(j => setRes(j[param] || [])).catch(() => {})
    }, 200)
    return () => { clearTimeout(h); ctl.abort() }
  }, [param, q])
  return res
}

const cleFiche = (f: { n_enreg: string; code: string }) => `${f.n_enreg}|${f.code}`
const suggestBox: React.CSSProperties = { border: '1px solid #e2e8f0', borderRadius: 6, maxHeight: 220, overflowY: 'auto', background: 'white', textTransform: 'none', letterSpacing: 0, fontWeight: 500 }
const suggestBtn: React.CSSProperties = { display: 'block', width: '100%', textAlign: 'left', border: 0, borderBottom: '1px solid #f1f5f9', background: 'white', padding: '6px 9px', cursor: 'pointer', fontSize: 13, fontFamily: 'inherit' }

/** Médicaments choisis (fiches de la nomenclature) et recherche par nom commercial, DCI ou numéro d'enregistrement. */
export function MedicamentPicker({ value, onChange }: { value: Fiche[]; onChange: (v: Fiche[]) => void }) {
  const [q, setQ] = useState('')
  const res = useRecherche<Fiche>('medicaments', q)
  const pris = new Set(value.map(cleFiche))
  return (
    <div style={{ display: 'grid', gap: 6 }}>
      {value.length > 0 && (
        <div style={{ display: 'grid', gap: 4 }}>
          {value.map(f => (
            <div key={cleFiche(f)} style={{ display: 'flex', gap: 8, alignItems: 'center', background: '#e0f2fe', border: '1px solid #bae6fd', borderRadius: 8, padding: '4px 8px', fontSize: 13, textTransform: 'none', letterSpacing: 0, fontWeight: 500, color: '#0f172a' }}>
              <span>💊 <strong>{f.nom_marque || '(hors nomenclature)'}</strong> <span style={{ color: '#475569' }}>{[f.forme, f.dosage, f.labo, f.dci].filter(Boolean).join(' · ')} · {f.n_enreg}{f.code ? ` · ${f.code}` : ''}</span></span>
              <button onClick={() => onChange(value.filter(x => cleFiche(x) !== cleFiche(f)))} aria-label={`Retirer ${f.nom_marque}`}
                style={{ marginLeft: 'auto', border: 0, background: 'none', cursor: 'pointer', color: '#075985', fontSize: 16 }}>×</button>
            </div>
          ))}
        </div>
      )}
      <input style={{ ...input, textTransform: 'none' }} value={q} onChange={e => setQ(e.target.value)} placeholder="Nom commercial, DCI ou n° d'enregistrement…" />
      {res.length > 0 && (
        <div style={suggestBox}>
          {res.map(f => (
            <button key={cleFiche(f)} disabled={pris.has(cleFiche(f))} onClick={() => { onChange([...value, f]); setQ('') }}
              style={{ ...suggestBtn, opacity: pris.has(cleFiche(f)) ? .45 : 1 }}>
              <strong>{f.nom_marque}</strong> <span style={{ color: '#64748b' }}>{[f.forme, f.dosage, f.labo].filter(Boolean).join(' · ')}</span>
              <span style={{ display: 'block', color: '#94a3b8', fontSize: 12 }}>{f.dci} · {f.n_enreg}{f.code ? ` · ${f.code}` : ''}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

/** Substances choisies (DCI de la nomenclature) et recherche. */
export function DciPicker({ value, onChange }: { value: string[]; onChange: (v: string[]) => void }) {
  const [q, setQ] = useState('')
  const res = useRecherche<{ dci: string; n: number }>('dcis', q)
  return (
    <div style={{ display: 'grid', gap: 6 }}>
      {value.length > 0 && (
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          {value.map(d => (
            <span key={d} style={{ ...pill(true), cursor: 'default' }}>🧪 {d} <button onClick={() => onChange(value.filter(x => x !== d))} style={{ border: 0, background: 'none', cursor: 'pointer', color: '#075985' }} aria-label={`Retirer ${d}`}>×</button></span>
          ))}
        </div>
      )}
      <input style={{ ...input, textTransform: 'none' }} value={q} onChange={e => setQ(e.target.value)} placeholder="metformine…" />
      {res.length > 0 && (
        <div style={suggestBox}>
          {res.map(s => (
            <button key={s.dci} disabled={value.includes(s.dci)} onClick={() => { onChange([...value, s.dci]); setQ('') }} style={{ ...suggestBtn, opacity: value.includes(s.dci) ? .45 : 1 }}>
              {s.dci} <span style={{ color: '#94a3b8' }}>· {s.n} fiche(s)</span>
            </button>
          ))}
        </div>
      )}
      <span style={{ fontSize: 12, color: '#64748b', textTransform: 'none', letterSpacing: 0, fontWeight: 400 }}>
        Ajoutez les sels utilisés dans la nomenclature (ex. METFORMINE et METFORMINE CHLORHYDRATE).
      </span>
    </div>
  )
}

/** Texte d'aide : neutralise le style des intitulés (majuscules, gras) quand il est placé dans un libellé. */
const aide: React.CSSProperties = { fontSize: 12, color: '#64748b', textTransform: 'none', letterSpacing: 0, fontWeight: 400 }

/** « Rattacher à » : un ou plusieurs médicaments, ou une substance entière. */
function CibleChoix({ cible, setCible, fiches, setFiches, dcis, setDcis, substanceInterdite }: {
  cible: Cible; setCible: (c: Cible) => void
  fiches: Fiche[]; setFiches: (v: Fiche[]) => void
  dcis: string[]; setDcis: (v: string[]) => void
  substanceInterdite?: string
}) {
  return (
    <div style={{ display: 'grid', gap: 8 }}>
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
        <button type="button" style={pill(cible === 'medicament')} onClick={() => setCible('medicament')}>💊 Un ou des médicaments</button>
        <button type="button" style={pill(cible === 'substance')} disabled={!!substanceInterdite} title={substanceInterdite} onClick={() => setCible('substance')}>🧪 Une substance (toutes ses fiches)</button>
      </div>
      {cible === 'medicament' ? (
        <>
          <MedicamentPicker value={fiches} onChange={setFiches} />
          <span style={aide}>Affiché seulement sur ces fiches, faits « produit » compris (excipients, conservation…).</span>
        </>
      ) : (
        <>
          <DciPicker value={dcis} onChange={setDcis} />
          <span style={aide}>
            Affiché sur chaque fiche de la substance qui n'a pas de RCP ANPP, avec la mention « RCP d'un autre produit ». Les faits « produit » n'y apparaissent pas.
          </span>
        </>
      )}
      {substanceInterdite && <span style={{ ...aide, color: '#b45309' }}>{substanceInterdite}</span>}
    </div>
  )
}

/**
 * « Ajouter un RCP de référence » : rattaché à un médicament ou à une substance, produit
 * de référence, source, PDF (déposé ou adresse officielle).
 */
export function ReferenceForm({ auteur, setAuteur, onCreated }: { auteur: string; setAuteur: (v: string) => void; onCreated: (id: string) => void }) {
  const [cible, setCible] = useState<Cible>('medicament')
  const [fiches, setFiches] = useState<Fiche[]>([])
  const [dcis, setDcis] = useState<string[]>([])
  const [nom, setNom] = useState('')
  const [labo, setLabo] = useState('')
  const [source, setSource] = useState<string>('ansm')
  const [sourceUrl, setSourceUrl] = useState('')
  const [version, setVersion] = useState('')
  const [pdfUrl, setPdfUrl] = useState('')
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)

  // un médicament choisi propose son nom et son laboratoire comme produit de référence
  const choisirFiches = (v: Fiche[]) => {
    if (!fiches.length && v.length && !nom.trim()) { setNom([v[0].nom_marque, v[0].dosage, v[0].forme].filter(Boolean).join(' ')); if (!labo.trim() && v[0].labo) setLabo(v[0].labo) }
    setFiches(v)
  }

  async function submit() {
    setBusy(true); setMsg('')
    try {
      const json = await post({
        action: 'creer_reference', nom_commercial: nom, laboratoire: labo, source_type: source, source_url: sourceUrl,
        version_texte: version, pdf_url: pdfUrl, depose_par: auteur,
        dcis: cible === 'substance' ? dcis : [],
        fiches: cible === 'medicament' ? fiches.map(f => ({ n_enreg: f.n_enreg, code: f.code })) : [],
      })
      setMsg('RCP créé : ajoutez ses faits, puis relisez et publiez.')
      setDcis([]); setFiches([]); setNom(''); setLabo(''); setSourceUrl(''); setVersion(''); setPdfUrl('')
      onCreated(json.rcp)
    } catch (e: any) { setMsg(e.message) } finally { setBusy(false) }
  }

  const cibleOk = cible === 'medicament' ? fiches.length > 0 : dcis.length > 0
  const copie = estCopieHebergee(pdfUrl) || estCopieHebergee(sourceUrl)
  const pret = cibleOk && nom.trim().length >= 2 && /^https:\/\//.test(pdfUrl) && !copie && auteur.trim()

  return (
    <div style={{ display: 'grid', gap: 12 }}>
      <div style={lbl}>
        Rattacher à
        <CibleChoix cible={cible} setCible={setCible} fiches={fiches} setFiches={choisirFiches} dcis={dcis} setDcis={setDcis} />
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 12 }}>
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

      <LienOfficiel source={source} pdfUrl={pdfUrl} setPdfUrl={setPdfUrl} />

      <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
        <button style={btn('#0f172a', 'white', '#0f172a')} disabled={busy || !pret} onClick={submit}>Créer le RCP</button>
        {!cibleOk && <span style={{ fontSize: 12.5, color: '#b45309' }}>Choisissez {cible === 'medicament' ? 'au moins un médicament' : 'au moins une substance'}.</span>}
        {!auteur.trim() && <span style={{ fontSize: 12.5, color: '#b45309' }}>Renseignez votre nom (dépôt tracé).</span>}
        {estCopieHebergee(sourceUrl) && <span style={{ fontSize: 12.5, color: '#b91c1c' }}>Page source : copie hébergée refusée.</span>}
        {msg && <span style={{ fontSize: 13 }}>{msg}</span>}
      </div>
    </div>
  )
}

type RattachementVue = { origine: 'anpp' | 'reference'; mode: Cible; fiches: (Fiche & { statut: string })[]; dcis: string[] }

/** Rattachement d'un RCP existant : le voir, et le changer (médicament(s) ↔ substance). */
export function RattachementEditor({ rcp, onSaved }: { rcp: string; onSaved: () => void }) {
  const [vue, setVue] = useState<RattachementVue | null>(null)
  const [edit, setEdit] = useState(false)
  const [cible, setCible] = useState<Cible>('medicament')
  const [fiches, setFiches] = useState<Fiche[]>([])
  const [dcis, setDcis] = useState<string[]>([])
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)

  const charger = useCallback(async () => {
    const res = await fetch(`/api/admin/rcp?rattachement=${rcp}`)
    const json = await res.json().catch(() => ({}))
    if (res.ok) setVue(json.rattachement)
    else setMsg(json.error || 'Échec du chargement')
  }, [rcp])
  useEffect(() => { charger() }, [charger])

  const ouvrir = () => {
    if (!vue) return
    setCible(vue.mode); setFiches(vue.fiches); setDcis(vue.dcis); setEdit(true); setMsg('')
  }

  async function enregistrer() {
    setBusy(true); setMsg('')
    try {
      const json = await post({
        action: 'rattachement', rcp, mode: cible,
        fiches: cible === 'medicament' ? fiches.map(f => ({ n_enreg: f.n_enreg, code: f.code })) : [],
        dcis: cible === 'substance' ? dcis : [],
      })
      setVue(json.rattachement); setEdit(false); setMsg('Rattachement enregistré.'); onSaved()
    } catch (e: any) { setMsg(e.message) } finally { setBusy(false) }
  }

  if (!vue) return null
  return (
    <div style={{ ...box, background: '#f8fafc', display: 'grid', gap: 8, padding: 12 }}>
      <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
        <strong style={{ fontSize: 14 }}>🔗 Rattaché à</strong>
        {!edit && (vue.mode === 'medicament'
          ? <span style={{ fontSize: 13 }}>💊 {vue.fiches.length} médicament(s) : {vue.fiches.slice(0, 4).map(f => f.nom_marque || f.n_enreg).join(', ')}{vue.fiches.length > 4 ? '…' : ''}</span>
          : <span style={{ fontSize: 13 }}>🧪 substance : {vue.dcis.join(', ') || '—'}</span>)}
        {!edit && <button style={{ ...btn(), marginLeft: 'auto' }} onClick={ouvrir}>Modifier</button>}
      </div>
      {edit && (
        <>
          <CibleChoix cible={cible} setCible={setCible} fiches={fiches} setFiches={setFiches} dcis={dcis} setDcis={setDcis}
            substanceInterdite={vue.origine === 'anpp' ? 'Un RCP de l\'ANPP reste rattaché à des médicaments : seul un RCP de référence peut valoir pour toute une substance.' : undefined} />
          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            <button style={btn('#0f172a', 'white', '#0f172a')} disabled={busy || (cible === 'medicament' ? !fiches.length : !dcis.length)} onClick={enregistrer}>Enregistrer le rattachement</button>
            <button style={btn()} onClick={() => setEdit(false)}>Annuler</button>
            <span style={{ fontSize: 12, color: '#64748b' }}>Un médicament retiré passe en « rejeté » : un ré-import ne le rétablit pas.</span>
          </div>
        </>
      )}
      {msg && <span style={{ fontSize: 13 }}>{msg}</span>}
    </div>
  )
}

const TYPES: { v: FaitType; label: string; aide: string }[] = [
  { v: 'indication', label: 'Indication', aide: '« Migraine légère à modérée, traitement de la crise »' },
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
export function FaitForm({ rcp, carte = true, indications = true, parSubstance = false, onAdded }: {
  rcp: string
  carte?: boolean
  /** sql/49 appliqué */
  indications?: boolean
  /** RCP rattaché à une substance entière : un fait de portée « produit » n'y est jamais affiché */
  parSubstance?: boolean
  onAdded: () => void
}) {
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

  const changeType = (t: FaitType) => { setType(t); setSection(SECTION_PAR_TYPE[t]); setGravite(''); setFeu(''); if ((t === 'indication') !== (type === 'indication')) setPortee(porteeParDefaut(t)) }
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
        {TYPES.filter(t => indications || t.v !== 'indication').map(t => <button key={t.v} type="button" style={pill(type === t.v)} onClick={() => changeType(t.v)}>{t.label}</button>)}
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 3fr) 80px 80px', gap: 8 }}>
        <label style={lbl}>Libellé public (court)<input style={input} value={libelle} maxLength={140} onChange={e => setLibelle(e.target.value)} placeholder={aide} /></label>
        <label style={lbl}>Rubrique<input style={input} value={section} onChange={e => setSection(e.target.value)} /></label>
        <label style={lbl}>Page PDF<input style={input} value={page} inputMode="numeric" onChange={e => setPage(e.target.value.replace(/\D/g, ''))} /></label>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 8 }}>
        {(type === 'dose' || type === 'indication') && <label style={lbl}>Population{sel(population, setPopulation, [['adulte', 'Adulte'], ['enfant', 'Enfant'], ['personne_agee', 'Personne âgée'], ['non_precisee', 'Non précisée']])}</label>}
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
      {parSubstance && portee === 'produit' && (
        <p role="note" style={{ margin: 0, fontSize: 13, color: '#92400e' }}>
          Ce RCP vaut pour une substance entière : un fait de portée « produit » ne s'affichera sur aucune fiche.
          Rattachez le RCP à des médicaments, ou choisissez « Substance » si l'information vaut vraiment pour tous.
        </p>
      )}
      {/* sans sql/44, la traduction et l'épinglage seraient ignorés : on ne les propose pas */}
      {carte && (
        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) auto', gap: 8, alignItems: 'end' }}>
          <label style={lbl}>Libellé en arabe (facultatif)<input style={{ ...input, direction: 'rtl', textAlign: 'right' }} lang="ar" value={libelleAr} maxLength={200} onChange={e => setLibelleAr(e.target.value)} placeholder="الترجمة العربية" /></label>
          <label style={{ fontSize: 13, paddingBottom: 8 }}><input type="checkbox" checked={epingle} onChange={e => setEpingle(e.target.checked)} /> 📌 Dans « L'essentiel »</label>
        </div>
      )}
      <label style={lbl}>Phrase d'origine (admin seulement, jamais publiée)<input style={input} value={contexte} onChange={e => setContexte(e.target.value)} placeholder="facultatif : aide à la relecture" /></label>
      <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
        <button style={btn('#0f172a', 'white', '#0f172a')} disabled={busy || !libelle.trim() || !page} onClick={submit}>Ajouter en brouillon</button>
        {msg && <span style={{ fontSize: 13 }}>{msg}</span>}
      </div>
    </div>
  )
}

const TYPE_COURT: Record<FaitType, string> = {
  indication: 'Indication', dose: 'Posologie', rein: 'Rein', contre_indication: 'Contre-ind.', grossesse: 'Grossesse', conduite: 'Conduite',
  interaction: 'Interaction', effet: 'Effet', conseil: 'Conseil',
}
const FEU_ICON: Record<string, string> = { vert: '🟢', orange: '🟠', rouge: '🔴' }

type DocIa = { rcp_id: string; nom_commercial: string; laboratoire_anpp: string | null; version_texte: string | null; dcis: string[]; pdf_url: string }

/**
 * Import des faits préparés par une IA externe : 1. copier le prompt (avec le PDF),
 * 2. coller la réponse JSON, aperçu contrôlé, 3. importer en brouillon.
 */
export function ImportIa({ doc, nbAuto = 0, indications = true, parSubstance = false, onImported }: {
  doc: DocIa
  nbAuto?: number
  /** sql/49 appliqué */
  indications?: boolean
  /** RCP rattaché à une substance entière : un fait de portée « produit » n'y est jamais affiché */
  parSubstance?: boolean
  onImported: () => void
}) {
  const [mode, setMode] = useState<'tout' | 'indications'>('tout')
  const [rejeterAuto, setRejeterAuto] = useState(true)
  const [open, setOpen] = useState(false)
  const [texte, setTexte] = useState('')
  const [copie, setCopie] = useState('')
  const [showPrompt, setShowPrompt] = useState(false)
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)

  const prompt = useMemo(
    () => (mode === 'indications' ? promptIndications : promptIa)({ nom_commercial: doc.nom_commercial, laboratoire: doc.laboratoire_anpp, version_texte: doc.version_texte, dcis: doc.dcis }),
    [doc, mode],
  )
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
      const json = await post({ action: 'importer_ia', rcp: doc.rcp_id, json: texte, rejeter_auto: proposerRejet && rejeterAuto })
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
  // un import d'indications seules ne remplace pas les doses et interactions extraites par script
  const proposerRejet = nbAuto > 0 && !!ok && !indicationsSeules(ok.faits)
  const nbProduit = ok?.faits.filter(f => f.portee === 'produit').length ?? 0
  return (
    <div style={{ ...box, background: '#f5f7ff', borderColor: '#c7d2fe', display: 'grid', gap: 10 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <strong style={{ fontSize: 14 }}>🤖 Préparer les faits avec une IA</strong>
        <button style={btn()} onClick={() => setOpen(false)}>Fermer</button>
      </div>

      <div style={{ display: 'grid', gap: 6, fontSize: 13 }}>
        <div><strong>1.</strong> Copiez le prompt et donnez-le à l'IA (Claude, ChatGPT…) avec le PDF du RCP.</div>
        {indications && (
          <div role="group" aria-label="Contenu du prompt" style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
            {([['tout', 'Tous les faits'], ['indications', 'Indications seules (4.1), fr + ar']] as const).map(([v, l]) => (
              <button key={v} type="button" aria-pressed={mode === v} style={pill(mode === v)} onClick={() => { setMode(v); setCopie('') }}>{l}</button>
            ))}
            {mode === 'indications' && <span style={{ color: '#475569' }}>Pour compléter un RCP déjà traité : les autres faits ne changent pas.</span>}
          </div>
        )}
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
          <button style={btn('#3730a3', 'white', '#3730a3')} onClick={copier}>📋 Copier le prompt</button>
          <a href={doc.pdf_url} target="_blank" rel="noopener noreferrer" style={{ color: '#0284c7', fontSize: 13 }}>Ouvrir le RCP officiel ↗</a>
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
              {ok.erreurs.map((e, i) => <li key={i}>{e.index >= 0 ? `n° ${e.index + 1}` : 'Indication'}{e.libelle ? ` « ${e.libelle.slice(0, 60)} »` : ''} : {e.message}</li>)}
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
          {parSubstance && nbProduit > 0 && (
            <p role="note" style={{ margin: 0, fontSize: 13, color: '#92400e' }}>
              {nbProduit} fait(s) de portée « produit » : ce RCP vaut pour une substance entière, ils ne s'afficheront sur aucune fiche.
              Rattachez le RCP à des médicaments, ou remplacez "produit" par "substance" dans le JSON si l'information vaut pour tous.
            </p>
          )}
          {proposerRejet && (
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

type FaitTrad = { id: number | string; type: FaitType; libelle: string; libelle_ar: string | null; status: string }

/**
 * Traduction arabe des faits existants par une IA externe : 1. copier le prompt (les faits
 * du RCP, avec leur identifiant), 2. coller la réponse JSON, aperçu français → arabe,
 * 3. appliquer. Seul le libellé arabe change ; les faits rejetés ne sont pas proposés.
 */
export function TraductionAr({ doc, faits, onApplied }: { doc: DocIa; faits: FaitTrad[]; onApplied: () => void }) {
  const [open, setOpen] = useState(false)
  const [manquants, setManquants] = useState(true)
  const [texte, setTexte] = useState('')
  const [copie, setCopie] = useState('')
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)

  const actifs = faits.filter(f => f.status !== 'rejete')
  const aTraduire = manquants ? actifs.filter(f => !f.libelle_ar?.trim()) : actifs
  const nbSans = actifs.filter(f => !f.libelle_ar?.trim()).length
  const parId = useMemo(() => new Map(faits.map(f => [Number(f.id), f])), [faits])
  const prompt = useMemo(() => promptTraductionAr({ nom_commercial: doc.nom_commercial, dcis: doc.dcis }, aTraduire), [doc, aTraduire])
  const analyse = useMemo<{ ok: TraductionAnalyse | null; err: string }>(() => {
    if (!texte.trim()) return { ok: null, err: '' }
    try { return { ok: analyserTraductionsAr(texte, actifs.map(f => Number(f.id))), err: '' } } catch (e: any) { return { ok: null, err: e.message } }
  }, [texte, actifs])

  async function copier() {
    try { await navigator.clipboard.writeText(prompt); setCopie('Prompt copié.') } catch { setCopie('Copie impossible : sélectionnez le texte du prompt.') }
  }
  async function appliquer() {
    setBusy(true); setMsg('')
    try {
      const json = await post({ action: 'traduire_ar', rcp: doc.rcp_id, json: texte })
      setMsg(`${json.traduits} traduction(s) enregistrée(s)${json.erreurs?.length ? `, ${json.erreurs.length} écartée(s)` : ''}. Vérifiez-les avec l'aperçu en arabe.`)
      setTexte(''); onApplied()
    } catch (e: any) { setMsg(e.message) } finally { setBusy(false) }
  }

  if (!open) {
    return (
      <button style={{ ...btn('#ecfdf5', '#065f46', '#a7f3d0'), width: '100%', padding: '9px 12px', textAlign: 'left' }} onClick={() => setOpen(true)}>
        🌐 Traduire les faits en arabe avec une IA {nbSans ? `(${nbSans} sans traduction)` : '(tous traduits)'}
      </button>
    )
  }
  const ok = analyse.ok
  return (
    <div style={{ ...box, background: '#f0fdf4', borderColor: '#a7f3d0', display: 'grid', gap: 10 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <strong style={{ fontSize: 14 }}>🌐 Traduire les faits en arabe avec une IA</strong>
        <button style={btn()} onClick={() => setOpen(false)}>Fermer</button>
      </div>
      <div style={{ display: 'grid', gap: 6, fontSize: 13 }}>
        <div><strong>1.</strong> Copiez le prompt (il contient les faits et leur identifiant) et donnez-le à l'IA. Le PDF n'est pas nécessaire.</div>
        <label><input type="checkbox" checked={manquants} onChange={e => setManquants(e.target.checked)} /> Seulement les faits sans traduction ({nbSans}) — sinon tous les faits non rejetés ({actifs.length})</label>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          <button style={btn('#065f46', 'white', '#065f46')} disabled={!aTraduire.length} onClick={copier}>📋 Copier le prompt ({aTraduire.length} fait(s))</button>
          {copie && <span style={{ color: '#475569' }}>{copie}</span>}
        </div>
        <details><summary style={{ cursor: 'pointer', color: '#065f46', fontWeight: 600 }}>Voir le prompt</summary>
          <textarea readOnly value={prompt} style={{ ...input, minHeight: 200, fontFamily: 'ui-monospace, monospace', fontSize: 12, marginTop: 6 }} onFocus={e => e.currentTarget.select()} />
        </details>
      </div>
      <div style={{ display: 'grid', gap: 6, fontSize: 13 }}>
        <div><strong>2.</strong> Collez la réponse de l'IA.</div>
        <textarea value={texte} onChange={e => setTexte(e.target.value)} placeholder='{ "traductions": [ { "id": 123, "libelle_ar": "…" } ] }'
          style={{ ...input, minHeight: 120, fontFamily: 'ui-monospace, monospace', fontSize: 12 }} />
        {analyse.err && <div style={{ color: '#b91c1c' }}>⚠️ {analyse.err}</div>}
      </div>
      {ok && (
        <div style={{ display: 'grid', gap: 8 }}>
          <div style={{ fontSize: 13 }}>
            <strong>3.</strong> Aperçu : <strong style={{ color: '#15803d' }}>{ok.traductions.length} traduction(s)</strong>
            {ok.erreurs.length > 0 && <> · <strong style={{ color: '#b91c1c' }}>{ok.erreurs.length} écartée(s)</strong></>}
          </div>
          {ok.erreurs.length > 0 && (
            <ul style={{ margin: 0, paddingLeft: 18, fontSize: 12.5, color: '#b91c1c' }}>
              {ok.erreurs.map(e => <li key={e.index}>n° {e.index + 1}{e.libelle ? ` « ${e.libelle.slice(0, 60)} »` : ''} : {e.message}</li>)}
            </ul>
          )}
          <div style={{ maxHeight: 340, overflowY: 'auto', border: '1px solid #e2e8f0', borderRadius: 8, background: 'white' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
              <thead><tr style={{ background: '#f8fafc', textAlign: 'left' }}>
                <th style={{ padding: '6px 8px', width: '45%' }}>Français</th><th style={{ padding: '6px 8px', textAlign: 'right' }}>العربية</th>
              </tr></thead>
              <tbody>
                {ok.traductions.map(t => {
                  const f = parId.get(t.id)
                  return (
                    <tr key={t.id} style={{ borderTop: '1px solid #eef2f6', verticalAlign: 'top' }}>
                      <td style={{ padding: '6px 8px' }}><span style={{ color: '#94a3b8', fontSize: 11.5 }}>{f ? TYPE_COURT[f.type] : ''} · </span>{f?.libelle}
                        {f?.libelle_ar && <div style={{ color: '#b45309', fontSize: 11.5 }}>remplace : <bdi>{f.libelle_ar}</bdi></div>}</td>
                      <td dir="rtl" lang="ar" style={{ padding: '6px 8px', textAlign: 'right', fontSize: 14 }}>{t.libelle_ar}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
          <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
            <button style={btn('#0f172a', 'white', '#0f172a')} disabled={busy || !ok.traductions.length} onClick={appliquer}>Appliquer {ok.traductions.length} traduction(s)</button>
            <span style={{ fontSize: 12, color: '#64748b' }}>Seul le libellé arabe change. Sur un fait déjà publié, la traduction s'affiche aussitôt en arabe : relisez l'aperçu.</span>
          </div>
        </div>
      )}
      {msg && <div style={{ fontSize: 13, background: '#e0f2fe', borderRadius: 6, padding: '6px 10px' }}>{msg}</div>}
    </div>
  )
}
