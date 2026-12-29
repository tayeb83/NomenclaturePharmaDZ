'use client'

import { useEffect, useState } from 'react'
import { EMPLACEMENTS, OUTILS, cumuler, taux, type Compteurs, type Emplacement, type LigneSuivi, type Outil } from '@/lib/outils-suivi-core'

const NOMS: Record<Outil, string> = { interactions: 'Vérifier une ordonnance', allergie: 'Vérifier une allergie', comparateur: 'Comparateur détaillé (avec compte)' }
const LIEUX: Record<Emplacement, string> = {
  accueil: 'Accueil (cartes)', annonce: 'Accueil (annonce)', facebook: 'Publications Facebook', menu: 'Menu', fiche: 'Fiches médicament et substance', outils: 'Page Outils', verifier: 'D’un outil à l’autre', direct: 'Direct (Google, partage, favori)',
}
const nf = new Intl.NumberFormat('fr-FR')
const pct = (n: number, sur: number) => { const v = taux(n, sur); return v === null ? '—' : `${nf.format(v)} %` }
const D: React.CSSProperties = { textAlign: 'right' }

function Cellules({ c }: { c: Compteurs }) {
  return <><td style={D}>{nf.format(c.vu)}</td><td style={D}>{nf.format(c.clic)}</td><td style={D}>{pct(c.clic, c.vu)}</td><td style={D}>{nf.format(c.exemple)}</td><td style={D}><b>{nf.format(c.verif)}</b></td></>
}
const Titres = ({ premier }: { premier: string }) => (
  <thead><tr><th>{premier}</th><th style={D}>Vues</th><th style={D}>Clics</th><th style={D}>Taux de clic</th><th style={D}>Préremplis</th><th style={D}>Vérifications</th></tr></thead>
)

export default function OutilsSuiviClient() {
  const [jours, setJours] = useState(30)
  const [lignes, setLignes] = useState<LigneSuivi[] | null>(null)
  const [err, setErr] = useState('')

  useEffect(() => {
    let actif = true
    setErr('')
    fetch(`/api/admin/outils?jours=${jours}`).then(async r => {
      const j = await r.json().catch(() => null)
      if (!actif) return
      if (r.ok) setLignes(j.lignes); else { setLignes(null); setErr(j?.error || 'Erreur de chargement') }
    }).catch(() => { if (actif) { setLignes(null); setErr('Erreur de chargement') } })
    return () => { actif = false }
  }, [jours])

  const parJour = [...new Set(lignes?.map(l => l.jour) ?? [])]
  return (
    <div className="adm-page">
      <div className="adm-head">
        <div>
          <h1>Utilisation des outils</h1>
          <p>Les visiteurs voient-ils les outils, cliquent-ils, et vont-ils jusqu’au résultat ? Ce sont des actions, pas des personnes. Robots et administrateurs connectés exclus.</p>
        </div>
        <select className="adm-input" style={{ width: 'auto' }} value={jours} onChange={e => setJours(Number(e.target.value))} aria-label="Période">
          <option value={7}>7 jours</option><option value={30}>30 jours</option><option value={90}>90 jours</option><option value={365}>12 mois</option>
        </select>
      </div>
      {err && <div className="adm-card" role="alert" style={{ color: 'var(--adm-bad)' }}>{err}</div>}
      {lignes && (
        <>
          <div className="adm-kpis">
            {OUTILS.map(o => {
              const c = cumuler(lignes, l => l.outil === o)
              return <div key={o} className="adm-card adm-kpi"><small>{NOMS[o]}</small><b>{nf.format(c.verif)}</b><span className="adm-mu">vérifications · {nf.format(c.clic)} clics</span></div>
            })}
          </div>
          {lignes.length === 0 ? <div className="adm-card adm-mu">Aucune donnée sur la période.</div> : (
            <>
              {OUTILS.map(o => {
                const lieux = EMPLACEMENTS.filter(e => lignes.some(l => l.outil === o && l.emplacement === e))
                return lieux.length > 0 && (
                  <div key={o} className="adm-card">
                    <h3>{NOMS[o]} <small>selon la provenance</small></h3>
                    <div style={{ overflowX: 'auto' }}><table className="adm-table"><Titres premier="Provenance" /><tbody>
                      {lieux.map(e => <tr key={e}><td>{LIEUX[e]}</td><Cellules c={cumuler(lignes, l => l.outil === o && l.emplacement === e)} /></tr>)}
                    </tbody></table></div>
                  </div>
                )
              })}
              <div className="adm-card">
                <h3>Jour par jour <small>tous outils</small></h3>
                <div style={{ overflowX: 'auto' }}><table className="adm-table"><Titres premier="Jour" /><tbody>
                  {parJour.map(j => <tr key={j}><td>{new Date(`${j}T00:00:00`).toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' })}</td><Cellules c={cumuler(lignes, l => l.jour === j)} /></tr>)}
                </tbody></table></div>
              </div>
            </>
          )}
          <p className="adm-mu">
            Vue : la carte ou le bouton est apparu à l’écran (le menu, toujours visible, n’est pas compté). Prérempli : résultat affiché sans rien saisir, depuis un exemple ou un lien.
            Vérification : résultat obtenu après une saisie du visiteur, c’est le chiffre qui mesure l’usage réel.
          </p>
        </>
      )}
    </div>
  )
}
