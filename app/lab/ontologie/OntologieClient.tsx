'use client'

/**
 * Ontologie produit (Lab) — explorateur.
 * À gauche, l'arbre substance → dosage → forme (ou substance → forme → dosage), chargé nœud par nœud ;
 * à droite, le détail du nœud choisi : niveau, correspondances IDMP / RxNorm / dm+d / SNOMED CT, clé canonique,
 * forces UCUM, forme EDQM, parents, enfants et spécialités. L'état tient dans l'URL (?q=…&n=…&vue=forme).
 * Données : /api/lab/ontologie (lib/ontologie.ts), calculées en mémoire, sans toucher la recherche.
 */

import Link from 'next/link'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { useCallback, useEffect, useRef, useState } from 'react'
import { useLanguage } from '@/components/i18n/LanguageProvider'
import type { DetailNoeud, Niveau, ResultatRecherche, ResumeNoeud, Specialite } from '@/lib/ontologie-core'

type Detail = Omit<DetailNoeud, 'specialites'> & { specialites: (Specialite & { url: string })[] }
type Stats = { lignes: number; ignorees: number; dosageNonReconnu: number; formeNonReconnue: number; dosageIncoherent: number; noeuds: Record<Niveau, number> }
type Vue = 'dosage' | 'forme'

const API = '/api/lab/ontologie'

const T = {
  fr: {
    titre: 'Ontologie produit',
    intro: 'La nomenclature rangée par substance, dosage et forme, sur le modèle des niveaux PhPID d’ISO IDMP. Calcul à part : la recherche n’est pas modifiée. Identifiants provisoires, non officiels.',
    chercher: 'Substance ou marque…', parDosage: 'Dosage → forme', parForme: 'Forme → dosage', relire: 'À relire',
    specialites: 'spéc.', choisir: 'Choisir un nœud dans l’arbre.', aRelire: 'à relire', vide: 'Aucune substance ne correspond.',
    id: 'Identifiant provisoire', cle: 'Clé canonique', nb: 'Spécialités', forces: 'Forces (UCUM)', forme: 'Forme',
    corresp: 'Correspondances', parents: 'Parents (subClassOf)', enfants: 'Enfants', instances: 'Spécialités (instances)',
    charger: 'Chargement…', erreur: 'Impossible de charger l’ontologie.', viaMarque: 'via', telecharger: 'Télécharger',
    relireTitre: 'Nœuds à relire : dosage ou forme non reconnus par la normalisation', ecrit: 'écrit',
    fabrique: 'fabriqué en Algérie', importe: 'importé', version: 'Nomenclature',
  },
  ar: {
    titre: 'أنطولوجيا المنتجات',
    intro: 'المدونة مرتبة حسب المادة الفعالة والجرعة والشكل، على نموذج مستويات PhPID في معيار ISO IDMP. حساب منفصل: البحث لا يتغير. المعرّفات مؤقتة وغير رسمية.',
    chercher: 'مادة فعالة أو اسم تجاري…', parDosage: 'الجرعة ← الشكل', parForme: 'الشكل ← الجرعة', relire: 'للمراجعة',
    specialites: 'دواء', choisir: 'اختر عقدة من الشجرة.', aRelire: 'للمراجعة', vide: 'لا توجد مادة مطابقة.',
    id: 'المعرّف المؤقت', cle: 'المفتاح', nb: 'الأدوية', forces: 'التراكيز (UCUM)', forme: 'الشكل',
    corresp: 'المقابلات', parents: 'الآباء', enfants: 'الأبناء', instances: 'الأدوية',
    charger: 'جارٍ التحميل…', erreur: 'تعذر تحميل الأنطولوجيا.', viaMarque: 'عبر', telecharger: 'تنزيل',
    relireTitre: 'عقد للمراجعة: جرعة أو شكل لم يتم التعرف عليه', ecrit: 'مكتوب',
    fabrique: 'مصنع في الجزائر', importe: 'مستورد', version: 'المدونة',
  },
}

const NIVEAUX: Record<Niveau, { fr: string; ar: string }> = {
  C: { fr: 'Contient la substance', ar: 'يحتوي على المادة' },
  N1: { fr: 'Substance(s)', ar: 'المادة (المواد)' },
  N2: { fr: 'Substance(s) + dosage', ar: 'المادة + الجرعة' },
  N3: { fr: 'Substance(s) + forme', ar: 'المادة + الشكل' },
  N4: { fr: 'Substance(s) + dosage + forme', ar: 'المادة + الجرعة + الشكل' },
}

/** Enfants affichés dans l'arbre selon la vue : C → N1 → (N2 | N3) → N4. */
function enfantsVue(d: Detail, vue: Vue): ResumeNoeud[] {
  const voulu: Niveau | null = d.niveau === 'C' ? 'N1' : d.niveau === 'N1' ? (vue === 'dosage' ? 'N2' : 'N3') : d.niveau === 'N4' ? null : 'N4'
  return voulu ? d.enfants.filter(e => e.niveau === voulu) : []
}

const dosageDe = (n: ResumeNoeud) => (n.forces ?? []).map(f => f.label).join(' + ')

/** Libellé court dans l'arbre : le parent dit déjà la substance, le dosage ou la forme. */
function libelleCourt(n: ResumeNoeud, parent: ResumeNoeud | null): string {
  if (n.niveau === 'C') return n.label.replace(/^Médicament contenant /, '')
  if (!parent || parent.niveau === 'C') return n.label
  const assoc = (n.forces?.length ?? 0) > 1
  if (n.niveau === 'N2') return assoc ? n.label : dosageDe(n) || n.label
  if (n.niveau === 'N3') return n.forme?.fr ?? n.label
  // N4 : sous un N2 on montre la forme, sous un N3 le dosage
  if (parent.niveau === 'N2') return n.forme?.fr ?? n.label
  return assoc ? n.label.replace(/, [^,]*$/, '') : dosageDe(n) || n.label
}

export function OntologieClient() {
  const { lang } = useLanguage()
  const ar = lang === 'ar'
  const t = T[ar ? 'ar' : 'fr']
  const router = useRouter()
  const pathname = usePathname()
  const sp = useSearchParams()
  const q = sp.get('q') ?? ''
  const sel = sp.get('n')
  const vue: Vue = sp.get('vue') === 'forme' ? 'forme' : 'dosage'
  const relire = sp.get('relire') === '1'

  const [saisie, setSaisie] = useState(q)
  const [racines, setRacines] = useState<ResultatRecherche[] | null>(null)
  const [aRelire, setARelire] = useState<ResumeNoeud[] | null>(null)
  const [stats, setStats] = useState<Stats | null>(null)
  const [version, setVersion] = useState('')
  const [erreur, setErreur] = useState<string | null>(null)
  const details = useRef(new Map<string, Detail>())
  const [, forcer] = useState(0)
  const [ouverts, setOuverts] = useState<Set<string>>(new Set())

  const majUrl = useCallback((p: Record<string, string | null>) => {
    const u = new URLSearchParams(sp.toString())
    for (const [k, v] of Object.entries(p)) v ? u.set(k, v) : u.delete(k)
    router.replace(`${pathname}${u.toString() ? `?${u}` : ''}`, { scroll: false })
  }, [pathname, router, sp])

  // recherche (avec un court délai pendant la frappe)
  useEffect(() => {
    const h = setTimeout(() => { if (saisie !== q) majUrl({ q: saisie || null }) }, 250)
    return () => clearTimeout(h)
  }, [saisie, q, majUrl])

  useEffect(() => {
    let annule = false
    setErreur(null)
    fetch(`${API}?q=${encodeURIComponent(q)}`)
      .then(r => r.ok ? r.json() : Promise.reject(r.status))
      .then(j => { if (!annule) { setRacines(j.resultats); setStats(j.stats); setVersion(j.version) } })
      .catch(() => { if (!annule) setErreur(t.erreur) })
    return () => { annule = true }
  }, [q, t.erreur])

  useEffect(() => {
    if (!relire || aRelire) return
    fetch(`${API}?relire=1`).then(r => r.json()).then(j => setARelire(j.noeuds)).catch(() => setErreur(t.erreur))
  }, [relire, aRelire, t.erreur])

  const charger = useCallback(async (id: string): Promise<Detail | null> => {
    const c = details.current.get(id)
    if (c) return c
    const r = await fetch(`${API}?id=${encodeURIComponent(id)}&lang=${lang}`)
    if (!r.ok) return null
    const d: Detail = (await r.json()).noeud
    details.current.set(id, d)
    forcer(x => x + 1)
    return d
  }, [lang])

  useEffect(() => { if (sel) charger(sel).then(d => { if (!d) setErreur(t.erreur) }) }, [sel, charger, t.erreur])

  const basculer = (id: string) => {
    const o = new Set(ouverts)
    if (o.has(id)) o.delete(id)
    else { o.add(id); charger(id) }
    setOuverts(o)
  }
  const choisir = (id: string) => { majUrl({ n: id }); charger(id) }

  const ligne = (n: ResumeNoeud, parent: ResumeNoeud | null, cle: string, extra?: React.ReactNode): React.ReactNode => {
    const d = details.current.get(n.id)
    const ouvert = ouverts.has(n.id)
    const sousNoeuds = d ? enfantsVue(d, vue) : []
    const feuille = n.niveau === 'N4'
    return (
      <li key={cle}>
        <div className={`onto-noeud${sel === n.id ? ' sel' : ''}`}>
          <button type="button" className="onto-car" onClick={() => basculer(n.id)} aria-expanded={ouvert} aria-label={ouvert ? '−' : '+'}>{ouvert ? '▾' : '▸'}</button>
          <button type="button" className="onto-lib" onClick={() => choisir(n.id)}>
            <span className={`onto-niv onto-niv-${n.niveau}`}>{n.niveau}</span>
            <span>{libelleCourt(n, parent)}</span>
            <span className="onto-nb">{n.nb}</span>
            {n.forme?.edqm && n.niveau !== 'N2' && <span className="code code-edqm">EDQM {n.forme.edqm}</span>}
            {n.aRelire && <span className="onto-relire">{t.aRelire}</span>}
          </button>
          {extra}
        </div>
        {ouvert && (
          !d ? <p className="onto-attente">{t.charger}</p> : (
            <ul>
              {sousNoeuds.map(e => ligne(e, n, `${cle}/${e.id}`))}
              {feuille && d.specialites.map(s => (
                <li key={s.id} className="onto-spe">
                  ● <Link href={s.url}><b>{s.nom}</b></Link> — {[s.labo, s.pays].filter(Boolean).join(' · ')} · <span className="onto-brut">{t.ecrit} « {s.dosageBrut} / {s.formeBrute} »</span>
                </li>
              ))}
            </ul>
          )
        )}
      </li>
    )
  }

  const d = sel ? details.current.get(sel) : null

  return (
    <div dir={ar ? 'rtl' : 'ltr'}>
      <div className="page-header">
        <div className="container">
          <h1>🧬 {t.titre} <span className="onto-tag">Lab</span></h1>
          <p style={{ maxWidth: 820 }}>{t.intro}</p>
          {stats && (
            <p className="onto-stats">
              {t.version} {version} · {(['C', 'N1', 'N2', 'N3', 'N4'] as Niveau[]).map(k => `${k} ${stats.noeuds[k]}`).join(' · ')} · {stats.lignes} {t.specialites}
              {' · '}<a href={`${API}?export=ttl`}>{t.telecharger} Turtle</a> · <a href={`${API}?export=json`}>JSON</a>
            </p>
          )}
        </div>
      </div>
      <div className="page-body">
        <div className="container onto-grille">
          <section className="onto-arbre">
            <input className="onto-saisie" value={saisie} onChange={e => setSaisie(e.target.value)} placeholder={t.chercher} autoFocus />
            <div className="onto-barre">
              <div className="guide-segments" role="group">
                <button type="button" className={vue === 'dosage' ? 'actif' : ''} onClick={() => majUrl({ vue: null })}>{t.parDosage}</button>
                <button type="button" className={vue === 'forme' ? 'actif' : ''} onClick={() => majUrl({ vue: 'forme' })}>{t.parForme}</button>
              </div>
              <label className="guide-case">
                <input type="checkbox" checked={relire} onChange={e => majUrl({ relire: e.target.checked ? '1' : null })} />
                {t.relire}{stats ? ` (${stats.dosageNonReconnu + stats.dosageIncoherent + stats.formeNonReconnue})` : ''}
              </label>
            </div>
            {erreur && <p className="guide-erreur">{erreur}</p>}
            {relire ? (
              <>
                <p className="guide-note">{t.relireTitre}</p>
                {!aRelire ? <p className="onto-attente">{t.charger}</p> : <ul className="onto-liste">{aRelire.map(n => ligne(n, null, `r/${n.id}`))}</ul>}
              </>
            ) : !racines ? <p className="onto-attente">{t.charger}</p>
              : racines.length === 0 ? <p className="guide-vide">{t.vide}</p>
              : (
                <ul className="onto-liste">
                  {racines.map(r => ligne(r, null, r.id, r.marques.length > 0 && <span className="onto-via">{t.viaMarque} {r.marques.join(', ')}</span>))}
                </ul>
              )}
          </section>

          <aside className="onto-detail">
            {!sel ? <p className="guide-note">{t.choisir}</p> : !d ? <p className="onto-attente">{t.charger}</p> : (
              <>
                <div className="onto-detail-tete">
                  <span className={`onto-niv onto-niv-${d.niveau}`}>{d.niveau}</span>
                  <span className="guide-note">{NIVEAUX[d.niveau][ar ? 'ar' : 'fr']}</span>
                  {d.aRelire && <span className="onto-relire">{t.aRelire}</span>}
                </div>
                <h2 className="onto-detail-titre">{d.label}</h2>
                <table className="onto-table"><tbody>
                  <tr><th>{t.id}</th><td><code>{d.id}</code></td></tr>
                  <tr><th>{t.cle}</th><td><code>{d.cle}</code></td></tr>
                  <tr><th>{t.nb}</th><td>{d.nb}</td></tr>
                  {d.forces && <tr><th>{t.forces}</th><td>{d.forces.map(f => <div key={f.substance}>{f.substance} : <b>{f.label}</b> <code>{f.cle}</code></div>)}</td></tr>}
                  {d.forme && <tr><th>{t.forme}</th><td>{d.forme.fr}{d.forme.edqm && <> <span className="code code-edqm">EDQM {d.forme.edqm}</span> <small>({d.forme.relation})</small></>}</td></tr>}
                </tbody></table>
                <h3 className="onto-h3">{t.corresp}</h3>
                <table className="onto-table"><tbody>
                  <tr><th>ISO IDMP</th><td>{d.correspondances.idmp}</td></tr>
                  <tr><th>RxNorm (TTY)</th><td>{d.correspondances.rxnorm}</td></tr>
                  <tr><th>dm+d</th><td>{d.correspondances.dmd}</td></tr>
                  <tr><th>SNOMED CT</th><td>{d.correspondances.snomed}</td></tr>
                </tbody></table>
                {d.parents.length > 0 && <>
                  <h3 className="onto-h3">{t.parents}</h3>
                  {d.parents.map(p => <div key={p.id} className="onto-lien"><span className={`onto-niv onto-niv-${p.niveau}`}>{p.niveau}</span> <button type="button" onClick={() => choisir(p.id)}>{p.label}</button> <span className="onto-nb">{p.nb}</span></div>)}
                </>}
                {d.enfants.length > 0 && <>
                  <h3 className="onto-h3">{t.enfants} · {d.enfants.length}</h3>
                  {d.enfants.map(e => <div key={e.id} className="onto-lien"><span className={`onto-niv onto-niv-${e.niveau}`}>{e.niveau}</span> <button type="button" onClick={() => choisir(e.id)}>{e.label}</button> <span className="onto-nb">{e.nb}</span></div>)}
                </>}
                {d.specialites.length > 0 && <>
                  <h3 className="onto-h3">{t.instances} · {d.specialites.length}</h3>
                  {d.specialites.map(s => (
                    <div key={s.id} className="onto-spe">
                      <Link href={s.url}><b>{s.nom}</b></Link> — {[s.labo, s.pays, s.n_enreg].filter(Boolean).join(' · ')}
                      {' · '}{/^f/i.test(s.statut ?? '') ? t.fabrique : /^i/i.test(s.statut ?? '') ? t.importe : ''}
                      <div className="onto-brut">{t.ecrit} « {s.dosageBrut} / {s.formeBrute} »</div>
                    </div>
                  ))}
                </>}
              </>
            )}
          </aside>
        </div>
      </div>
    </div>
  )
}
