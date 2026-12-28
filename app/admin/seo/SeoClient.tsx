'use client'

import { useCallback, useEffect, useState } from 'react'
import type { ActionSeo, Analyse, dernierReleve } from '@/lib/seo-agent'
import { DESCRIPTION_MAX, MAX_EN_ATTENTE, PRIX, REPOS_JOURS, TITRE_MAX, cheminLisible, conseilParDefaut, controlerTexte, estModifiable, langueChemin, sansProposition } from '@/lib/seo-core'
import { propositionModele } from '@/lib/seo-modele'

type Data = { gsc: boolean; claude: boolean; releve: Awaited<ReturnType<typeof dernierReleve>>; actions: ActionSeo[] }

const nf = new Intl.NumberFormat('fr-FR')
const dec = (n: number, d = 1) => n.toLocaleString('fr-FR', { maximumFractionDigits: d })
const jour = (j: string) => new Date(`${j.slice(0, 10)}T00:00:00`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })
const ctr = (p: { clics: number; impressions: number }) => (p.impressions ? `${dec((100 * p.clics) / p.impressions)} %` : '–')
const parSemaine = (p: { clics: number; debut: string; fin: string }) => dec((7 * p.clics) / ((Date.parse(p.fin) - Date.parse(p.debut)) / 86_400_000 + 1))
const ilYA = (n: number) => new Date(Date.now() - n * 86_400_000).toISOString().slice(0, 10)
const TYPES = {
  ctr: { nom: 'Vue mais peu cliquée', ton: 'wa' },
  position: { nom: 'Proche du haut', ton: 'in' },
} as const
const STATUTS = { proposee: 'En attente', appliquee: 'En ligne', faite: 'Fait à la main', refusee: 'Refusé', annulee: 'Annulé' } as const
const ETATS: Record<string, string> = { redirigee: 'redirigée', absente: 'introuvable (404)', noindex: 'hors index', inaccessible: 'illisible' }

async function lireReponse(res: Response) {
  const json = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(json.error || 'Le serveur n’a pas répondu à temps, rechargez la page.')
  return json
}
const envoyer = async (body: object) =>
  lireReponse(await fetch('/api/admin/seo', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }))

function Champ({ champ, a, valeur, changer }: { champ: 'titre' | 'description'; a: ActionSeo; valeur: string; changer: (v: string) => void }) {
  const actuel = champ === 'titre' ? a.titre_actuel : a.description_actuelle
  const max = champ === 'titre' ? TITRE_MAX : DESCRIPTION_MAX
  const t = valeur.trim()
  const c = t ? controlerTexte(champ, t, a.chemin, { titre: a.titre_actuel, description: a.description_actuelle }) : null
  // La proposition de Claude a été contrôlée avec tout le contenu de la page, que le navigateur n'a pas.
  const inexacts = t === a[champ] ? [] : c?.inexacts ?? []
  const dir = langueChemin(a.chemin) === 'ar' ? 'rtl' : 'ltr'
  return (
    <div style={{ display: 'grid', gap: 4 }}>
      <label className="adm-field">
        {champ === 'titre' ? 'Titre' : 'Description'} ({t.length}/{max})
        <textarea className="adm-input" style={{ fontWeight: 400, fontSize: 14 }} rows={champ === 'titre' ? 1 : 3} dir={dir} value={valeur} onChange={e => changer(e.target.value)} placeholder="Vide : texte actuel conservé" />
      </label>
      <div className="adm-mu" style={{ fontSize: 13 }}>Actuel : <span dir="auto">{actuel || 'non lu'}</span></div>
      {c?.bloquants.map(m => <div key={m} style={{ color: 'var(--adm-bad)', fontSize: 13 }}>À corriger : {m}</div>)}
      {c && [...inexacts, ...c.alertes].map(m => <div key={m} style={{ color: 'var(--adm-warn)', fontSize: 13 }}>À vérifier : {m}</div>)}
    </div>
  )
}

function Mesures({ p }: { p: { clics: number; impressions: number; position: number } }) {
  return <>{nf.format(p.impressions)} affichages, {nf.format(p.clics)} clics ({ctr(p)}), rang {dec(p.position)}</>
}

function Carte({ a, redaction, recharger }: { a: ActionSeo; redaction: boolean; recharger: () => Promise<void> }) {
  const attend = sansProposition(a)
  const modele = attend ? propositionModele(a.chemin, { titre: a.titre_actuel, description: a.description_actuelle }) : null
  const [titre, setTitre] = useState(a.titre ?? modele?.titre ?? '')
  const [description, setDescription] = useState(a.description ?? modele?.description ?? '')
  const [occupe, setOccupe] = useState(false)
  const [err, setErr] = useState('')
  const modifiable = estModifiable(a.chemin)

  async function agir(body: object) {
    setOccupe(true); setErr('')
    try { await envoyer({ id: a.id, ...body }); await recharger() } catch (e) { setErr((e as Error).message) } finally { setOccupe(false) }
  }

  return (
    <article className="adm-card" style={{ display: 'grid', gap: 12 }}>
      <div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
          <span className={`adm-pill ${TYPES[a.type].ton}`}>{TYPES[a.type].nom}</span>
          <a href={a.chemin} target="_blank" rel="noreferrer" style={{ color: 'var(--adm-accent)', fontWeight: 600, overflowWrap: 'anywhere' }}>{cheminLisible(a.chemin)}</a>
        </div>
        <div className="adm-mu" style={{ marginTop: 4 }}><Mesures p={a} />. Gain estimé : {nf.format(a.gain)} clic{a.gain > 1 ? 's' : ''} (du {jour(a.debut)} au {jour(a.fin)})</div>
        {a.requetes.length > 0 && <div style={{ marginTop: 4, fontSize: 13 }}>Recherches Google : {a.requetes.map((q, i) => <span key={q}>{i > 0 && ', '}<b dir="auto">{q}</b></span>)}</div>}
      </div>
      {redaction && attend
        ? <p className="adm-mu" style={{ margin: 0 }}>Claude écrit une proposition pour cette page…</p>
        : (attend ? modele : a.raison) && <p style={{ margin: 0 }}><b>{attend ? 'Proposition automatique :' : 'Proposition de Claude :'}</b> {attend ? modele!.raison : a.raison}</p>}
      <fieldset disabled={redaction && attend} style={{ border: 0, padding: 0, margin: 0, minWidth: 0, display: 'grid', gap: 12 }}>
      <Champ champ="titre" a={a} valeur={titre} changer={setTitre} />
      <Champ champ="description" a={a} valeur={description} changer={setDescription} />
      </fieldset>
      {[a.titre_actuel, a.description_actuelle].some(t => t?.includes(PRIX)) && <div className="adm-mu">{PRIX} est remplacé par le prix du jour à l’affichage.</div>}
      {a.alertes.map(m => <div key={m} className="adm-mu" dir="auto">{m}</div>)}
      <div><b>À faire en plus :</b> {a.conseil || conseilParDefaut(a.type, a.chemin)}</div>
      {!modifiable && <div className="adm-mu">Le titre de cette page se change à la main (article ou code), puis cliquez sur « Fait à la main ».</div>}
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        {modifiable && <button type="button" className="adm-btn p" disabled={occupe || (redaction && attend) || (!titre.trim() && !description.trim())} onClick={() => agir({ action: 'appliquer', titre, description })}>Mettre en ligne</button>}
        <button type="button" className="adm-btn" disabled={occupe} onClick={() => agir({ action: 'faite' })}>Fait à la main</button>
        <button type="button" className="adm-btn d" disabled={occupe} onClick={() => agir({ action: 'refuser' })}>Refuser</button>
      </div>
      {err && <div role="alert" style={{ color: 'var(--adm-bad)' }}>{err}</div>}
    </article>
  )
}

function Suivi({ actions, recharger }: { actions: ActionSeo[]; recharger: () => Promise<void> }) {
  const [err, setErr] = useState('')
  return (
    <div className="adm-card">
      <h3>Suivi <small>avant et après chaque décision</small></h3>
      {err && <div role="alert" style={{ color: 'var(--adm-bad)' }}>{err}</div>}
      <div className="adm-tw">
        <table className="adm-table">
          <thead><tr><th>Page</th><th>Décision</th><th>Avant</th><th>Après</th><th></th></tr></thead>
          <tbody>{actions.map(a => (
            <tr key={a.id}>
              <td style={{ overflowWrap: 'anywhere', minWidth: 220 }}><a href={a.chemin} target="_blank" rel="noreferrer">{cheminLisible(a.chemin)}</a>{a.titre && <div className="adm-mu" dir="auto">{a.titre}</div>}</td>
              <td style={{ whiteSpace: 'nowrap' }}>{STATUTS[a.statut]}{a.traitee_le && <div className="adm-mu">{jour(a.traitee_le)}</div>}</td>
              <td>{parSemaine(a)} clics/semaine<div className="adm-mu">{ctr(a)} de clics, rang {dec(a.position)}</div></td>
              <td>{a.apres
                ? <>{parSemaine(a.apres)} clics/semaine<div className="adm-mu">{ctr(a.apres)} de clics, rang {dec(a.apres.position)}, dès le {jour(a.apres.debut)}</div></>
                : <span className="adm-mu">{a.statut === 'appliquee' || a.statut === 'faite' ? 'Attend un relevé commencé après cette date' : '–'}</span>}</td>
              <td>{a.statut === 'appliquee' && <button type="button" className="adm-btn d" onClick={async () => {
                if (!confirm('Remettre le titre et la description automatiques ?')) return
                try { setErr(''); await envoyer({ action: 'annuler', id: a.id }); await recharger() } catch (e) { setErr((e as Error).message) }
              }}>Annuler</button>}</td>
            </tr>
          ))}</tbody>
        </table>
      </div>
    </div>
  )
}

export default function SeoClient() {
  const [data, setData] = useState<Data | null>(null)
  const [err, setErr] = useState('')
  const [msg, setMsg] = useState('')
  const [etape, setEtape] = useState('')
  const [fichier, setFichier] = useState<File | null>(null)
  const [debut, setDebut] = useState(() => ilYA(92))
  const [fin, setFin] = useState(() => ilYA(3))

  const charger = useCallback(async () => {
    try { setData(await lireReponse(await fetch('/api/admin/seo'))) } catch (e) { setErr((e as Error).message) }
  }, [])
  useEffect(() => { charger() }, [charger])

  async function rediger() {
    setEtape('Rédaction des propositions… (jusqu’à deux minutes)')
    await envoyer({ action: 'rediger' })
  }
  async function lancer(analyse: (() => Promise<Analyse>) | null) {
    setErr(''); setMsg('')
    try {
      if (analyse) {
        setEtape('Analyse des pages…')
        const r = await analyse()
        const ecartees = r.ecartees.map(e => `${cheminLisible(e.chemin)} : ${ETATS[e.etat]}`)
        setMsg(r.pleine
          ? `Relevé enregistré (${nf.format(r.pages)} pages). ${MAX_EN_ATTENTE} actions attendent déjà : traitez-les pour en recevoir d’autres.`
          : `${nf.format(r.pages)} pages analysées, ${r.creees} action${r.creees > 1 ? 's' : ''} ajoutée${r.creees > 1 ? 's' : ''}.${ecartees.length ? ` Écartées : ${ecartees.join(' ; ')}.` : ''}`)
        await charger()
      }
      if (data?.claude) await rediger()
    } catch (e) { setErr((e as Error).message) } finally { setEtape(''); await charger() }
  }
  const importer = () => lancer(async () => {
    const f = new FormData()
    f.set('fichier', fichier!); f.set('debut', debut); f.set('fin', fin)
    return lireReponse(await fetch('/api/admin/seo/import', { method: 'POST', body: f }))
  })

  const attente = data?.actions.filter(a => a.statut === 'proposee') ?? []
  const traitees = data?.actions.filter(a => a.statut !== 'proposee') ?? []
  const sansTexte = attente.filter(sansProposition).length
  const r = data?.releve

  return (
    <div className="adm-page">
      <div className="adm-head">
        <div>
          <h1>Agent SEO</h1>
          <p>Les pages que Google montre déjà et qui peuvent recevoir plus de clics. Chaque carte est préremplie : relisez, corrigez au besoin, puis mettez en ligne. Rien ne change sur le site sans votre accord. Une page traitée n’est pas reproposée avant {REPOS_JOURS} jours.</p>
        </div>
        {data?.gsc && <button type="button" className="adm-btn p" disabled={!!etape} onClick={() => lancer(() => envoyer({ action: 'analyser' }))}>Analyser maintenant</button>}
      </div>
      <div aria-live="polite">
        {etape && <div className="adm-card">{etape}</div>}
        {msg && !etape && <div className="adm-card" style={{ overflowWrap: 'anywhere' }}>{msg}</div>}
      </div>
      {err && <div className="adm-card" role="alert" style={{ color: 'var(--adm-bad)' }}>{err}</div>}
      {r && (
        <div className="adm-kpis">
          <div className="adm-card adm-kpi"><small>Clics Google</small><b>{nf.format(r.clics)}</b><span className="adm-mu">du {jour(r.debut)} au {jour(r.fin)}</span></div>
          <div className="adm-card adm-kpi"><small>Affichages</small><b>{nf.format(r.impressions)}</b><span className="adm-mu">{ctr(r)} de clics</span></div>
          <div className="adm-card adm-kpi"><small>Pages vues dans Google</small><b>{nf.format(r.pages)}</b><span className="adm-mu">{r.source === 'api' ? 'relevé automatique' : 'fichier importé'}</span></div>
        </div>
      )}
      {data && (
        <details className="adm-card" open={!data.gsc && !attente.length}>
          <summary style={{ cursor: 'pointer', fontWeight: 600 }}>Importer un export de la Search Console</summary>
          {!data.gsc && <p className="adm-mu">Le relevé automatique du mardi demande GSC_SERVICE_ACCOUNT_JSON et GSC_SITE_URL. En attendant, importez un fichier.</p>}
          <p className="adm-mu">Search Console, Performances, Exporter : le classeur Excel, ou Pages.csv. L’export ne dit pas quelles recherches mènent à chaque page.</p>
          <div className="adm-fields" style={{ alignItems: 'end' }}>
            <label className="adm-field">Fichier<input className="adm-input" type="file" accept=".xlsx,.csv" onChange={e => setFichier(e.target.files?.[0] ?? null)} /></label>
            <label className="adm-field">Début de la période<input className="adm-input" type="date" value={debut} onChange={e => setDebut(e.target.value)} /></label>
            <label className="adm-field">Fin de la période<input className="adm-input" type="date" value={fin} onChange={e => setFin(e.target.value)} /></label>
            <div><button type="button" className="adm-btn p" disabled={!fichier || !!etape} onClick={importer}>Importer et analyser</button></div>
          </div>
        </details>
      )}
      {data && sansTexte > 0 && !etape && (
        <div className="adm-card">
          {data.claude
            ? <>{sansTexte} carte{sansTexte > 1 ? 's ont' : ' a'} une proposition automatique, utilisable telle quelle. Claude peut en écrire une plus précise. <button type="button" className="adm-btn p" onClick={() => lancer(null)}>Améliorer avec Claude</button></>
            : <>Propositions automatiques. Pour des textes écrits par Claude, ajoutez ANTHROPIC_API_KEY dans Vercel.</>}
        </div>
      )}
      {data && !attente.length && !etape && r && <div className="adm-card adm-mu">Aucune action en attente.</div>}
      {attente.map(a => <Carte key={`${a.id}-${a.redigee_le}`} a={a} redaction={etape.startsWith('Rédaction')} recharger={charger} />)}
      {traitees.length > 0 && <Suivi actions={traitees} recharger={charger} />}
    </div>
  )
}
