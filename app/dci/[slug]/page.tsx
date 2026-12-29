import { cache } from 'react'
import { notFound } from 'next/navigation'
import Link from 'next/link'
import type { Metadata } from 'next'
import { cookies } from 'next/headers'
import { getAllDciList } from '@/lib/queries'
import { getCachedAtcHierarchyByDci, getCachedDciLiees, getCachedDcisByAtc, getCachedMedicamentsByDci } from '@/lib/medicament-cache'
import { isLang, pickLang, type Lang } from '@/lib/i18n'
import { atcLabel } from '@/lib/atc-label'
import { displayName } from '@/lib/arabize'
import { displayField } from '@/lib/translate-fields'
import { medicamentPath } from '@/lib/medicament-url'
import { breadcrumbJsonLd, medicalPageJsonLd } from '@/lib/schema'
import { groupByMarque } from '@/lib/dci-groups'
import { buildDciDescription, buildDciTitle, chainesAtc, distincts, fourchettePpa, introDci, normDci, type DciListe } from '@/lib/dci-core'
import { formatPpa, getPpaParDci } from '@/lib/ppa'
import { getPublishedMonographie, hasContent } from '@/lib/monographies'
import { getInteractionsAnsm } from '@/lib/interactions'
import { allergiesDeDci } from '@/lib/allergies-core'
import { getInteractionsVers, getRcpForDci, RCP_PORTAL_URL } from '@/lib/rcp'
import { MarqueBlocks } from '@/components/MarqueBlocks'
import { avecTexteSeo } from '@/lib/seo-textes'
import { AdInContent } from '@/components/ads/AdBanner'
import { FicheSecurite, type SecuriteAllergies, type SecuriteInteractions } from '@/components/drug/FicheSecurite'
import { InteractionsAnsmSection } from '@/components/drug/InteractionsAnsmSection'
import { AllergiesSection, libelleBandeau, nombreAllergies } from '@/components/drug/AllergiesSection'
import { MonographieSection } from '@/components/drug/MonographieSection'
import { InteractionsEntrantes, RcpSection } from '@/components/drug/RcpSection'

const APP_URL = process.env.NEXT_PUBLIC_APP_URL || process.env.NEXT_PUBLIC_BASE_URL || 'https://www.dzair-pharma.net'

/** Noms commerciaux montrés dans « L'essentiel » ; tous sont dans l'onglet « Médicaments ». */
const APERCU_MARQUES = 6
const VOISINES = 8

const dciHref = (dci: string) => `/dci/${encodeURIComponent(dci.toLowerCase())}`

// Génère les paths statiques pour les 500 DCI les plus fréquentes
export async function generateStaticParams() {
  try {
    const list = await getAllDciList(500)
    return list.map(d => ({ slug: encodeURIComponent(d.dci.toLowerCase()) }))
  } catch {
    return []
  }
}

/** Tout ce que la page affiche. `cache` : métadonnées et page partagent le même chargement ; un bloc en échec est simplement absent. */
const chargerDci = cache(async (dci: string, lang: Lang) => {
  const meds = await getCachedMedicamentsByDci(dci, 300)
  if (!meds.length) return null
  const [atc, monographie, rcp, interactions, entrantes, ppa, liees] = await Promise.all([
    getCachedAtcHierarchyByDci(dci).catch(() => []),
    getPublishedMonographie(dci, lang).catch(() => null),
    getRcpForDci(dci).catch(() => ({ reference: [], anpp: [] })),
    getInteractionsAnsm(dci, lang).catch(() => null),
    getInteractionsVers(dci).catch(() => []),
    getPpaParDci(dci).catch(() => ({})),
    getCachedDciLiees(dci).catch(() => ({ composants: [], associations: [] })),
  ])
  const chaines = chainesAtc(atc)
  const classe = chaines[0]?.find(n => n.niveau === 4) ?? null
  const voisines = classe ? await getCachedDcisByAtc(classe.code).catch(() => []) : []
  return {
    meds, chaines, classe, rcp, interactions, entrantes, ppa, liees,
    monographie: hasContent(monographie) ? monographie : null,
    voisines: voisines.filter(v => normDci(v.dci) !== normDci(dci)),
  }
})

const estGenerique = (m: { type_prod: string | null }) => ['GE', 'Gé'].includes(m.type_prod ?? '')

export async function generateMetadata({ params }: { params: { slug: string } }): Promise<Metadata> {
  const dci = decodeURIComponent(params.slug)
  // Le snippet reste en français : une seule URL par substance, quelle que soit la langue d'affichage.
  const d = await chargerDci(dci, 'fr')
  if (!d) return { title: 'DCI introuvable' }

  const canonical = `${APP_URL}${dciHref(dci)}`
  const aPrix = Object.keys(d.ppa).length > 0
  const seo = {
    dci: dci.toUpperCase(),
    nbMeds: d.meds.length,
    nbGeneriques: d.meds.filter(estGenerique).length,
    marques: groupByMarque(d.meds).map(g => g.nom),
    aPrix,
    aIndications: !!d.monographie?.indications?.trim() || d.rcp.reference.some(r => r.faits.some(f => f.type === 'indication')),
    nbInteractions: d.interactions?.items.length ?? 0,
  }
  const title = buildDciTitle(seo)
  const description = buildDciDescription(seo)

  return avecTexteSeo({
    title,
    description,
    keywords: [
      `${dci} algérie`, `${dci} générique algérie`, `médicament ${dci} algérie`, `${dci} nomenclature algérie`,
      ...(aPrix ? [`${dci} prix algérie`] : []),
    ],
    alternates: { canonical },
    openGraph: { title, description, type: 'website', siteName: 'DwaDZ', locale: 'fr_DZ', url: canonical },
  }, canonical)
}

export const revalidate = 86400 // 24h

function ListeDci({ items, lang }: { items: DciListe[]; lang: Lang }) {
  return (
    <ul>
      {items.map(d => (
        <li key={d.dci}>
          <Link href={dciHref(d.dci)}>{displayName(d.dci.trim(), lang)}</Link>{' '}
          <small>({d.n})</small>
        </li>
      ))}
    </ul>
  )
}

export default async function DciPage({ params }: { params: { slug: string } }) {
  const dci = decodeURIComponent(params.slug)
  const langCookie = cookies().get('lang')?.value
  const lang: Lang = isLang(langCookie) ? langCookie : 'fr'
  const t = (fr: string, ar: string) => pickLang(lang, { fr, ar })

  const d = await chargerDci(dci, lang)
  if (!d) notFound()
  const { meds, chaines, classe, voisines, rcp, monographie, interactions, ppa, liees } = d

  const marques = groupByMarque(meds)
  const generiques = meds.filter(estGenerique).length
  const dciUpper = dci.toUpperCase()
  const dciUrl = `${APP_URL}${dciHref(dci)}`
  const aPrix = Object.keys(ppa).length > 0

  // Allergies HDO : calcul local, jamais bloquant
  const codeAtc = chaines.flat().find(n => n.niveau === 5)?.code ?? null
  const allergies = (() => { try { return allergiesDeDci(dci, codeAtc) } catch { return null } })()
  const nbAllergies = nombreAllergies(allergies)
  const securiteInteractions: SecuriteInteractions | null = interactions
    ? { total: interactions.items.length, items: interactions.items.map(i => ({ niveau: i.niveau, nom: i.partenaire, classe: i.partenaire_est_classe })) }
    : null
  const securiteAllergies: SecuriteAllergies | null = allergies && nbAllergies > 0
    ? {
        total: nbAllergies,
        items: [...allergies.substance, ...allergies.classes].map(m => {
          const { label, fr } = libelleBandeau(m.allergie, lang)
          return {
            code: m.allergie.code, relation: m.relation, label, fr,
            detail: m.niveau === 'classe' ? `ATC ${m.via}` : (m.allergie.agents[0]?.id ?? ''),
          }
        }),
      }
    : null

  const entrantes = <InteractionsEntrantes items={d.entrantes} dci={dci} lang={lang} />
  const aDuTexte = !!monographie || rcp.reference.length > 0

  const jsonLd = medicalPageJsonLd({
    name: `${dciUpper} — médicaments enregistrés en Algérie`,
    description: introDci({ nbMeds: meds.length, nbGeneriques: generiques, nbLocaux: meds.filter(m => m.statut === 'F').length, nbMarques: marques.length }, 'fr'),
    url: dciUrl,
    about: { name: dciUpper, activeIngredient: dciUpper, url: dciUrl },
    mentions: [{ '@type': 'Country', name: 'Algeria', identifier: 'DZ' }],
    // Les spécialités disponibles sous cette DCI : un ItemList reste hors de
    // la hiérarchie Product, contrairement au `brand` d'un nœud Drug.
    extra: {
      mainEntity: {
        '@type': 'ItemList',
        name: `Médicaments à base de ${dciUpper}`,
        numberOfItems: meds.length,
        itemListElement: meds.slice(0, 20).map((m, i) => ({
          '@type': 'ListItem',
          position: i + 1,
          name: m.nom_marque,
          url: `${APP_URL}${medicamentPath('enregistrement', m.id, m)}`,
        })),
      },
    },
  })
  const filAriane = breadcrumbJsonLd([
    { name: 'Accueil', url: APP_URL },
    ...(classe ? [{ name: atcLabel(classe, 'fr') || classe.code, url: `${APP_URL}/classes-therapeutiques/${classe.code}` }] : [{ name: 'Médicaments', url: `${APP_URL}/medicaments` }]),
    { name: dciUpper, url: dciUrl },
  ])

  const essentiel = (
    <div className="dci-corps">
      <div className="dci-main">
        <RcpSection rcps={rcp.reference} lang={lang} partage={{ titre: dciUpper, url: dciUrl }} quatreFeux />
        {/* L'onglet Interactions (ANSM) remplace le paragraphe « Interactions » de la monographie. */}
        {monographie && <MonographieSection m={monographie} dci={dciUpper} lang={lang} repliable sansInteractions={!!interactions} />}
        {!aDuTexte && (
          <div className="dci-vide">
            <p>{t('Pas encore de texte relu pour cette substance (indications, contre-indications, effets indésirables).', 'لا يوجد بعد نص مُراجَع لهذه المادة (دواعي الاستعمال، موانع الاستعمال، الآثار الجانبية).')}</p>
            <p>
              {t('Le RCP de chaque médicament est publié par l\'ANPP : ', 'ينشر موقع الوكالة الوطنية للمنتجات الصيدلانية RCP كل دواء: ')}
              <a href={RCP_PORTAL_URL} target="_blank" rel="noopener noreferrer" className="dci-lien">rcp.anpp.dz ↗</a>
            </p>
          </div>
        )}
        {!interactions && (
          <div className="dci-vide">
            <p>{t('Aucune interaction du Thesaurus de l\'ANSM n\'est rattachée à cette substance sur DwaDZ. Cela ne veut pas dire qu\'il n\'en existe pas : demandez à votre médecin ou à votre pharmacien.', 'لا توجد في DwaDZ تداخلات من دليل ANSM مرتبطة بهذه المادة. هذا لا يعني عدم وجودها: اسأل طبيبك أو الصيدلي.')}</p>
          </div>
        )}
        {!interactions && entrantes}

        <AdInContent placement="top" style={{ margin: 0 }} />

        <section>
          <h2 className="section-title">{t(`Médicaments à base de ${dciUpper}`, `أدوية تحتوي على ${dciUpper}`)}</h2>
          <div style={{ marginTop: 12, overflowX: 'auto' }}>
            <table className="data-table">
              <thead>
                <tr>
                  <th>{t('Nom commercial', 'الاسم التجاري')}</th>
                  <th>{t('Forme', 'الشكل')}</th>
                  <th>{t('Dosages', 'الجرعات')}</th>
                  {aPrix && <th>{t('Prix (PPA)', 'السعر (PPA)')}</th>}
                </tr>
              </thead>
              <tbody>
                {[...marques].sort((a, b) => b.presentations.length - a.presentations.length).slice(0, APERCU_MARQUES).map(g => {
                  const prix = fourchettePpa(g.presentations, ppa)
                  return (
                    <tr key={g.anchor}>
                      <td>
                        {g.presentations.length === 1
                          ? <Link href={medicamentPath('enregistrement', g.presentations[0].id, g.presentations[0], lang)} className="dci-lien">{displayName(g.nom, lang)}</Link>
                          : <a href={`#${g.anchor}`} className="dci-lien">{displayName(g.nom, lang)}</a>}
                      </td>
                      <td>{distincts(g.presentations.map(m => displayField('forme', m.forme, lang))).join(', ') || '—'}</td>
                      <td>{distincts(g.presentations.map(m => displayField('dosage', m.dosage, lang))).join(', ') || '—'}</td>
                      {aPrix && (
                        <td>
                          {!prix ? '—' : prix.min === prix.max ? formatPpa(prix.min, lang)
                            : t(`de ${formatPpa(prix.min, lang)} à ${formatPpa(prix.max, lang)}`, `من ${formatPpa(prix.min, lang)} إلى ${formatPpa(prix.max, lang)}`)}
                        </td>
                      )}
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
          <a href="#medicaments" className="dci-tout">
            {meds.length > 1 ? t(`Voir les ${meds.length} présentations`, `عرض كل التقديمات (${meds.length})`) : t('Voir la présentation', 'عرض التقديم')}
          </a>
        </section>
      </div>

      <aside className="dci-cote">
        {chaines.length > 0 && (
          <section className="dci-carte">
            <h2>{t('Classe thérapeutique (ATC)', 'الصنف العلاجي (ATC)')}</h2>
            {chaines.map((chaine, i) => (
              <ul key={chaine[chaine.length - 1].code} className="dci-atc" style={i ? { marginTop: 14, paddingTop: 14, borderTop: '2px solid #e2e8f0' } : undefined}>
                {chaine.map(n => (
                  <li key={n.code}><code dir="ltr">{n.code}</code><Link href={`/classes-therapeutiques/${n.code}`}>{atcLabel(n, lang) || n.code}</Link></li>
                ))}
              </ul>
            ))}
          </section>
        )}
        {liees.composants.length > 0 && (
          <section className="dci-carte">
            <h2>{t('Substances de cette association', 'مواد هذه التركيبة')}</h2>
            <ListeDci items={liees.composants} lang={lang} />
          </section>
        )}
        {liees.associations.length > 0 && (
          <section className="dci-carte">
            <h2>{t(`Associations avec ${dciUpper}`, `تركيبات تحتوي على ${dciUpper}`)}</h2>
            <ListeDci items={liees.associations} lang={lang} />
          </section>
        )}
        {classe && voisines.length > 0 && (
          <section className="dci-carte">
            <h2>{t('Autres substances de la classe', 'مواد أخرى من الصنف نفسه')}</h2>
            <ListeDci items={[...voisines].sort((a, b) => b.nb_produits - a.nb_produits).slice(0, VOISINES).map(v => ({ dci: v.dci, n: v.nb_produits }))} lang={lang} />
            {voisines.length > VOISINES && (
              <p style={{ margin: '12px 0 0', fontSize: 14 }}>
                <Link href={`/classes-therapeutiques/${classe.code}`}>{t(`Voir les ${voisines.length}`, `عرض الكل (${voisines.length})`)}</Link>
              </p>
            )}
          </section>
        )}
        {rcp.anpp.length > 0 && (
          <section className="dci-carte">
            <h2>{t('RCP publiés par l\'ANPP', 'RCP المنشورة من الوكالة')}</h2>
            <ul>
              {rcp.anpp.slice(0, 10).map(r => (
                <li key={r.rcp_id}>
                  <a href={r.pdf_url} target="_blank" rel="noopener noreferrer">{r.nom_commercial} ↗</a>
                  {r.laboratoire_anpp && <> <small>{r.laboratoire_anpp}</small></>}
                </li>
              ))}
            </ul>
          </section>
        )}
        <section className="dci-carte">
          <h2>{t('Aller plus loin', 'للمزيد')}</h2>
          <ul>
            {generiques > 0 && <li><Link href={`/substitution/${encodeURIComponent(dci.toLowerCase())}`}>{t('Génériques et substitution', 'الجنيسات والاستبدال')}</Link></li>}
            <li><Link href="/outils/comparateur-medicaments">{t('Comparer deux médicaments', 'مقارنة دواءين')}</Link></li>
            <li><Link href={`/recherche?q=${encodeURIComponent(dci)}`} rel="nofollow">{t('Rechercher cette substance', 'البحث عن هذه المادة')}</Link></li>
            <li><Link href="/contact">{t('Signaler une erreur', 'الإبلاغ عن خطأ')}</Link></li>
          </ul>
        </section>
      </aside>
    </div>
  )

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(filAriane) }} />

      <div className="page-header">
        <div className="container">
          <nav aria-label={t('Fil d\'Ariane', 'مسار التنقل')} style={{ fontSize: 14, color: 'var(--slate-600)' }}>
            <Link href="/medicaments" className="dci-lien">{t('Médicaments', 'الأدوية')}</Link>
            {classe && <> › <Link href={`/classes-therapeutiques/${classe.code}`} className="dci-lien">{atcLabel(classe, lang) || classe.code}</Link></>}
          </nav>
          <h1 style={{ fontFamily: 'var(--font-display)', fontSize: 34, fontWeight: 800, color: 'var(--navy)', margin: '10px 0 0', overflowWrap: 'anywhere' }}>
            {displayName(dciUpper, lang)}
          </h1>
          <p style={{ color: 'var(--slate-600)', margin: '8px 0 0', fontSize: 16, lineHeight: 1.6 }}>
            {introDci({ nbMeds: meds.length, nbGeneriques: generiques, nbLocaux: meds.filter(m => m.statut === 'F').length, nbMarques: marques.length }, lang)}
          </p>
        </div>
      </div>

      <div className="page-body">
        <div className="container" style={{ maxWidth: 1180 }}>
          <FicheSecurite
            lang={lang}
            dci={dciUpper}
            interactions={securiteInteractions}
            allergies={securiteAllergies}
            generiques={0}
            rcp={false}
            medicaments={meds.length}
            panneaux={{
              essentiel,
              medicaments: (
                <section id="medicaments">
                  <h2 className="section-title">{t(`Noms commerciaux de ${dciUpper}`, `الأسماء التجارية لـ ${dciUpper}`)}</h2>
                  <p style={{ color: '#475569', fontSize: 15, lineHeight: 1.6, margin: '8px 0 16px' }}>
                    {t('Chaque bloc regroupe les présentations d\'une même marque, avec un lien vers leur fiche.', 'تجمع كل كتلة تقديمات علامة واحدة، مع رابط إلى بطاقتها.')}
                    {aPrix && ` ${t('Un tiret signale un prix non renseigné.', 'الشَّرطة تعني أن السعر غير متوفر.')}`}
                  </p>
                  <MarqueBlocks marques={marques} lang={lang} ppa={ppa} />
                </section>
              ),
              interactions: interactions ? (
                <>
                  <InteractionsAnsmSection fiche={interactions} lang={lang} />
                  {entrantes}
                </>
              ) : null,
              allergies: allergies && nbAllergies > 0 ? <AllergiesSection fiche={allergies} lang={lang} /> : null,
            }}
          />
        </div>
      </div>
      <AdInContent />
    </>
  )
}
