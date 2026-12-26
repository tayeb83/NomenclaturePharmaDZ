import { cookies } from 'next/headers'
import Link from 'next/link'
import { ChevronRight } from 'lucide-react'
import { getAdminSessionInfo } from '@/lib/admin-auth'
import { SEUIL_TERME, getDashboardData, type File, type Taux } from '@/lib/admin-dashboard'
import { anciennete } from '@/lib/admin-dashboard-core'
import AudienceCard from './AudienceCard'
import LoginForm from './LoginForm'
import WilayasCard from './WilayasCard'

export const dynamic = 'force-dynamic'

const nf = new Intl.NumberFormat('fr-FR')
const pl = (n: number, s: string, p = `${s}s`) => `${nf.format(n)} ${n > 1 ? p : s}`

function TopList({ rows }: { rows: { label: string; title?: string; n: number }[] }) {
  if (!rows.length) return <p className="adm-mu">Rien sur la période.</p>
  const max = Math.max(1, ...rows.map(r => r.n))
  return (
    <ol className="db-top">
      {rows.map((r, i) => (
        <li key={`${r.label}-${i}`} title={r.title}>
          <span dir="auto">{r.label}</span><b>{nf.format(r.n)}</b>
          <i style={{ width: `${(100 * r.n) / max}%` }} />
        </li>
      ))}
    </ol>
  )
}

function Tache({ titre, href, n, note, urgent }: { titre: string; href: string; n: number | null; note: string; urgent?: boolean }) {
  return (
    <Link href={href} className={`db-tache${n ? '' : ' vide'}`}>
      <b>{n === null ? '—' : nf.format(n)}</b>
      <span>{titre}<small className={urgent ? 'adm-dn' : undefined}>{n === null ? 'Indisponible' : n === 0 ? 'Rien en attente' : note}</small></span>
      <ChevronRight size={16} aria-hidden />
    </Link>
  )
}

const maj = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)
const vieux = (f: File, jours: number) => !!f?.plusAncien && Date.now() - Date.parse(f.plusAncien) > jours * 86_400_000

export default async function AdminPage() {
  const cookieStore = await cookies()
  const session = getAdminSessionInfo(cookieStore.get('admin_session')?.value)
  if (!session) return <LoginForm />

  const d = await getDashboardData()
  const jour = new Date().toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Africa/Algiers' })
  const { garde, training, avis, questions, social, termes } = d.todo
  const attente = (f: File) => (f ? maj(anciennete(f.plusAncien)) : '')

  const jauges = ([
    { titre: 'Monographies DCI publiées', t: d.completude.monographies, href: '/admin/monographies', reste: n => `${pl(n, 'DCI', 'DCI')} sans monographie en français` },
    { titre: 'Interactions relues en arabe', t: d.completude.interactionsAr, href: '/admin/interactions', reste: n => `${pl(n, 'interaction')} à relire` },
    { titre: 'Médicaments avec un PPA', t: d.completude.ppa, href: '/admin/ppa?missing=1', reste: n => `${pl(n, 'prix', 'prix')} à saisir` },
    { titre: 'Pharmacies géolocalisées', t: d.completude.gps, href: '/admin/garde', reste: n => `${nf.format(n)} sans coordonnées GPS` },
  ] as { titre: string; t: Taux; href: string; reste: (n: number) => string }[])
    .filter((j): j is typeof j & { t: NonNullable<Taux> } => !!j.t && j.t.total > 0)
    .sort((a, b) => a.t.fait / a.t.total - b.t.fait / b.t.total)
  const pct = (t: NonNullable<Taux>) => {
    // Jamais « 100 % » tant qu'il reste quelque chose, ni « 0 % » dès qu'un élément est fait.
    const v = (100 * t.fait) / t.total
    return t.fait === t.total ? 100 : t.fait > 0 ? Math.min(99, Math.max(1, Math.round(v))) : 0
  }

  return (
    <div className="adm-page db">
      <div className="adm-head">
        <div>
          <h1>Tableau de bord</h1>
          <p>
            {maj(jour)}
            {d.today && <> · <Link href="/admin/analytics?days=1">{d.today.visitors !== null ? pl(d.today.visitors, 'visiteur') : pl(d.today.pageviews, 'page vue', 'pages vues')} aujourd’hui{d.today.active !== null && `, ${nf.format(d.today.active)} en ce moment`}</Link></>}
          </p>
          {d.version && d.medicaments !== null && <p>Nomenclature {d.version.label} : {pl(d.medicaments, 'médicament')}, dont {pl(d.version.nouveautes, 'nouveauté')}</p>}
        </div>
        {session.role !== 'editor' && <Link href="/admin/import" className="adm-btn p">Importer une nomenclature</Link>}
      </div>

      <div className="db-haut">
        {d.audience ? <AudienceCard audience={d.audience} /> : <section className="adm-card"><h3>Audience</h3><p className="adm-mu">Les statistiques de visites ne sont pas disponibles (sql/16_analytics_events.sql).</p></section>}
        <section className="adm-card db-todo">
          <h3>À traiter</h3>
          <Tache titre="Signalements de garde" href="/admin/garde/signalements" n={garde?.n ?? null} note={attente(garde)} urgent={vieux(garde, 3)} />
          <Tache titre="Demandes d’accès Training" href="/admin/training" n={training?.n ?? null} note={attente(training)} urgent={vieux(training, 7)} />
          <Tache titre="Messages des visiteurs" href="/admin/avis" n={avis?.n ?? null} note={attente(avis)} urgent={vieux(avis, 7)} />
          <Tache titre="Termes sans résultat" href="/admin/recherches" n={termes?.n ?? null} note={`${pl(termes?.recherches ?? 0, 'recherche')} sur 30 jours`} />
          <Tache titre="Questions QCM à relire" href="/admin/training/questions" n={questions?.n ?? null} note="Brouillons" />
          <Tache titre="Publications Facebook" href="/admin/social" n={social?.n ?? null} note="Brouillons à valider" />
        </section>
      </div>

      <div className="adm-cols even">
        {d.wilayas ? <WilayasCard wilayas={d.wilayas} /> : <section className="adm-card"><h3>Plannings de garde par wilaya</h3><p className="adm-mu">Indisponible (sql/08_garde_officines.sql).</p></section>}
        <section className="adm-card">
          <h3>Complétude des données</h3>
          <div className="db-jauges">
            {jauges.map(j => (
              <Link key={j.href} href={j.href}>
                <span>{j.titre}<b>{pct(j.t)} %</b></span>
                <i><i style={{ width: `${(100 * j.t.fait) / j.t.total}%` }} /></i>
                <small>{j.t.fait === j.t.total ? 'Complet' : j.reste(j.t.total - j.t.fait)}</small>
              </Link>
            ))}
            {!jauges.length && <p className="adm-mu">Aucune donnée à mesurer pour le moment.</p>}
          </div>
        </section>
      </div>

      <div className="db-trois">
        <section className="adm-card">
          <h3>Pages les plus vues <small>vues, 7 jours</small></h3>
          <TopList rows={(d.topPages7d || []).map(p => ({ label: (p.title || '').replace(/\s*\|\s*DwaDZ\s*$/i, '') || p.path, title: p.path, n: p.n }))} />
        </section>
        <section className="adm-card">
          <h3>Recherches les plus cliquées <small>clics, 7 jours</small></h3>
          <TopList rows={(d.topSearches7d || []).map(q => ({ label: q.q, n: q.n }))} />
        </section>
        <section className="adm-card">
          <h3>Termes sans résultat <Link href="/admin/recherches">Traiter</Link></h3>
          {termes?.top.length ? <TopList rows={termes.top.map(t => ({ label: t.terme, n: t.n }))} /> : <p className="adm-mu">{termes ? `Aucun terme cherché au moins ${SEUIL_TERME} fois sans résultat sur 30 jours.` : 'Indisponible (sql/52_recherches_suivi.sql).'}</p>}
        </section>
      </div>
    </div>
  )
}
