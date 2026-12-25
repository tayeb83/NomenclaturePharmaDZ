'use client'

import { useCallback, useEffect, useState } from 'react'
import type { TermeSuivi, TotauxSuivi } from '@/lib/recherche-suivi'
import type { Motif } from '@/lib/recherche-suivi-core'

type Ligne = TermeSuivi & { regle: boolean; trouve: number; marques: string[]; proches: string[]; corrige: string[] }
type Essai = { cible: string; trouve: number; marques: string[] }

const MOTIFS: Record<Motif, { nom: string; ton: string; aide: string }> = {
  introuvable: { nom: 'Sans résultat', ton: 'bad', aide: 'Le visiteur n’a rien vu.' },
  corrigee: { nom: 'Faute corrigée', ton: 'wa', aide: 'Résultats affichés après correction : vérifiez qu’elle est juste.' },
  presentation: { nom: 'Dosage ou forme absents', ton: 'in', aide: 'Le nom existe, pas la présentation demandée.' },
}
const VUES = [['a_traiter', 'À traiter'], ['regles', 'Réglés'], ['ignores', 'Ignorés ou validés']] as const
const nf = new Intl.NumberFormat('fr-FR')
const pct = (n: number, t: number) => (t ? `${((100 * n) / t).toLocaleString('fr-FR', { maximumFractionDigits: 1 })} % des recherches` : '')

async function envoyer(body: object) {
  const res = await fetch('/api/admin/recherches', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
  const json = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(json.error || 'Erreur serveur')
  return json
}

function LigneTerme({ l, recharger }: { l: Ligne; recharger: () => void }) {
  const [ouvert, setOuvert] = useState(false)
  const [cible, setCible] = useState('')
  const [essai, setEssai] = useState<Essai | null>(null)
  const [ajoute, setAjoute] = useState<{ id: number; cible: string; trouve: number } | null>(null)
  const [msg, setMsg] = useState('')
  const [occupe, setOccupe] = useState(false)
  const m = MOTIFS[l.motif]

  async function agir(f: () => Promise<void>) {
    setOccupe(true); setMsg('')
    try { await f() } catch (e) { setMsg((e as Error).message) } finally { setOccupe(false) }
  }
  const choisir = (v: string) => { setCible(v); setEssai(null); setMsg('') }

  return (
    <tr>
      <td>
        <b dir="auto" style={{ fontSize: 14 }}>{l.terme}</b>
        {l.exemple !== l.terme && <div className="adm-mu" dir="auto">dans « {l.exemple} »</div>}
      </td>
      <td><span className={`adm-pill ${m.ton}`} title={m.aide}>{m.nom}</span></td>
      <td style={{ textAlign: 'right' }}><b>{nf.format(l.n)}</b><div className="adm-mu">{l.jours} j</div></td>
      <td style={{ whiteSpace: 'nowrap' }}>{new Date(`${l.dernier}T00:00:00`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })}</td>
      <td style={{ minWidth: 300 }}>
        {ajoute ? (
          <>
            {ajoute.trouve > 0
              ? <span className="adm-pill ok">→ {ajoute.cible} : {nf.format(ajoute.trouve)} présentations</span>
              : <span className="adm-pill wa">Enregistré, mais « {l.terme} » ne trouve toujours rien : annulez et choisissez une autre cible</span>}{' '}
            <button type="button" className="adm-btn d" disabled={occupe} onClick={() => agir(async () => { await envoyer({ action: 'retirer', id: ajoute.id }); setAjoute(null); setEssai(null) })}>Annuler</button>
          </>
        ) : l.regle ? (
          <span className="adm-mu">Trouve maintenant {nf.format(l.trouve)} présentation{l.trouve > 1 ? 's' : ''} : {l.marques.join(', ')}</span>
        ) : (
          <>
            {l.corrige.length > 0 && <div>Lu <b>{l.corrige.join(', ').toUpperCase()}</b> <span className="adm-mu">({nf.format(l.trouve)} présentation{l.trouve > 1 ? 's' : ''})</span></div>}
            {!ouvert ? (
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 4 }}>
                {l.motif !== 'presentation' && !l.ignore && <button type="button" className="adm-btn p" onClick={() => setOuvert(true)}>Ajouter un synonyme</button>}
                <button type="button" className="adm-btn" disabled={occupe} onClick={() => agir(async () => { await envoyer({ action: 'ignorer', terme: l.terme, ignorer: !l.ignore }); recharger() })}>{l.ignore ? 'Remettre dans la liste' : l.motif === 'corrigee' ? 'Correction juste' : 'Ignorer'}</button>
              </div>
            ) : (
              <form onSubmit={e => { e.preventDefault(); agir(async () => { setEssai(await envoyer({ action: 'essai', cible })) }) }}>
                <label style={{ display: 'block', marginBottom: 4 }}>« <span dir="auto">{l.terme}</span> » désigne :</label>
                <div style={{ display: 'flex', gap: 8 }}>
                  <input className="adm-input" value={cible} onChange={e => choisir(e.target.value)} placeholder="Substance (DCI) ou marque" autoFocus />
                  <button type="submit" className="adm-btn" disabled={occupe || !cible.trim()}>Vérifier</button>
                </div>
                {l.proches.length > 0 && (
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 6, alignItems: 'center' }}>
                    <span className="adm-mu">Noms proches :</span>
                    {l.proches.map(p => <button key={p} type="button" className="adm-btn" onClick={() => choisir(p)}>{p}</button>)}
                  </div>
                )}
                {essai && (
                  <div style={{ marginTop: 8 }}>
                    <div><b>{essai.cible}</b> : {nf.format(essai.trouve)} présentation{essai.trouve > 1 ? 's' : ''} ({essai.marques.join(', ')})</div>
                    <button type="button" className="adm-btn p" style={{ marginTop: 6 }} disabled={occupe}
                      onClick={() => agir(async () => { setAjoute(await envoyer({ action: 'synonyme', terme: l.terme, cible: essai.cible })) })}>Enregistrer ce synonyme</button>
                  </div>
                )}
                <button type="button" className="adm-btn" style={{ marginTop: 6 }} onClick={() => { setOuvert(false); choisir('') }}>Fermer</button>
              </form>
            )}
          </>
        )}
        {msg && <div role="alert" style={{ color: 'var(--adm-bad)', marginTop: 6 }}>{msg}</div>}
      </td>
    </tr>
  )
}

export default function RecherchesClient() {
  const [jours, setJours] = useState(30)
  const [vue, setVue] = useState<(typeof VUES)[number][0]>('a_traiter')
  const [motif, setMotif] = useState<Motif | ''>('')
  const [data, setData] = useState<{ totaux: TotauxSuivi; termes: Ligne[] } | null>(null)
  const [err, setErr] = useState('')

  const charger = useCallback(async () => {
    setErr('')
    const res = await fetch(`/api/admin/recherches?jours=${jours}`).catch(() => null)
    const json = await res?.json().catch(() => null)
    if (res?.ok) setData(json); else { setData(null); setErr(json?.error || 'Erreur de chargement') }
  }, [jours])
  useEffect(() => { charger() }, [charger])

  const dansVue = (l: Ligne) => (vue === 'ignores' ? l.ignore : !l.ignore && l.regle === (vue === 'regles'))
  const lignes = (data?.termes ?? []).filter(l => dansVue(l) && (!motif || l.motif === motif))
  const t = data?.totaux

  return (
    <div className="adm-page">
      <div className="adm-head">
        <div>
          <h1>Recherches des visiteurs</h1>
          <p>Ce que les visiteurs du site cherchent sans le trouver. Aucun identifiant n’est enregistré. L’application mobile n’est pas comptée.</p>
        </div>
        <select className="adm-input" style={{ width: 'auto' }} value={jours} onChange={e => setJours(Number(e.target.value))} aria-label="Période">
          <option value={7}>7 jours</option><option value={30}>30 jours</option><option value={90}>90 jours</option><option value={365}>12 mois</option>
        </select>
      </div>
      {err && <div className="adm-card" role="alert" style={{ color: 'var(--adm-bad)' }}>{err}</div>}
      {t && (
        <div className="adm-kpis">
          <div className="adm-card adm-kpi"><small>Recherches</small><b>{nf.format(t.total)}</b><span className="adm-mu">saisies terminées</span></div>
          {(Object.keys(MOTIFS) as Motif[]).map(k => (
            <div key={k} className="adm-card adm-kpi"><small>{MOTIFS[k].nom}</small><b>{nf.format(t[k])}</b><span className="adm-mu">{pct(t[k], t.total)}</span></div>
          ))}
        </div>
      )}
      {data && (
        <div className="adm-card">
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 12 }}>
            {VUES.map(([id, nom]) => <button key={id} type="button" className={`adm-btn${vue === id ? ' p' : ''}`} aria-pressed={vue === id} onClick={() => setVue(id)}>{nom}</button>)}
            <select className="adm-input" style={{ width: 'auto' }} value={motif} onChange={e => setMotif(e.target.value as Motif | '')} aria-label="Motif">
              <option value="">Tous les motifs</option>
              {(Object.keys(MOTIFS) as Motif[]).map(k => <option key={k} value={k}>{MOTIFS[k].nom}</option>)}
            </select>
          </div>
          {lignes.length === 0 ? <p className="adm-mu">{data.termes.length ? 'Rien dans cette vue.' : 'Aucune recherche en échec sur la période.'}</p> : (
            <div style={{ overflowX: 'auto' }}>
              <table className="adm-table">
                <thead><tr><th>Terme saisi</th><th>Motif</th><th style={{ textAlign: 'right' }}>Fois</th><th>Dernière</th><th>Suite à donner</th></tr></thead>
                <tbody>{lignes.map(l => <LigneTerme key={`${l.motif}-${l.terme}`} l={l} recharger={charger} />)}</tbody>
              </table>
            </div>
          )}
          <p className="adm-mu" style={{ marginTop: 12 }}>Les 150 termes les plus fréquents. Un synonyme est actif au plus tard 10 minutes après son ajout.</p>
        </div>
      )}
    </div>
  )
}
