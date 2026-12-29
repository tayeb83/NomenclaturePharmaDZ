'use client'

import Link from 'next/link'
import { useState } from 'react'
import { useLanguage } from '@/components/i18n/LanguageProvider'
import { AdHorizontal } from '@/components/ads/AdBanner'
import { SearchBox } from '@/components/search/SearchBox'
import { AccueilVerifier } from '@/components/verifier/AccueilVerifier'
import { AnnonceGooglePlay } from '@/components/ui/AnnonceGooglePlay'
import { getFeaturedArticles } from '@/lib/articles'
import { medicamentPath } from '@/lib/medicament-url'
import type { HomeChiffres } from '@/lib/home-chiffres'
import type { PopularSearch } from '@/lib/queries'

// Emplacements dédiés facultatifs. S'ils ne sont pas définis, on ne passe rien :
// AdBanner retombe alors sur l'emplacement « contenu » réel (jamais un faux ID).
const AD_SLOT_HOME_MIDDLE = process.env.NEXT_PUBLIC_AD_SLOT_HOME_MIDDLE || undefined

// Mois tels qu'on les écrit en Algérie, pour afficher « Octobre 2026 » en arabe.
const MOIS_AR: Record<string, string> = {
  janvier: 'جانفي', fevrier: 'فيفري', mars: 'مارس', avril: 'أفريل', mai: 'ماي', juin: 'جوان',
  juillet: 'جويلية', aout: 'أوت', septembre: 'سبتمبر', octobre: 'أكتوبر', novembre: 'نوفمبر', decembre: 'ديسمبر',
}
const versionAr = (v: string) =>
  v.replace(/\p{L}+/gu, w => MOIS_AR[w.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()] ?? w)

function formatDate(d: string | null): string | null {
  if (!d) return null
  const parts = d.slice(0, 10).split('-')
  if (parts.length !== 3) return null
  return `${parts[2]}/${parts[1]}/${parts[0]}`
}

type Stats = {
  total_enregistrements: number | null
  total_nouveautes: number | null
  total_retraits: number | null
  total_non_renouveles: number | null
  last_version: string | null
}

type Ligne = {
  id: number
  nom_marque: string
  dci: string
  forme: string | null
  dosage: string | null
  labo: string | null
  statut?: string | null
  motif_retrait?: string | null
}

/**
 * Accueil : une recherche, deux raccourcis (garde, générique), la vérification rapide (interactions, allergie), puis les chiffres de la
 * nomenclature, des comparaisons, ce qui a changé et trois articles. Le reste du site
 * est dans le menu « Plus » et le pied de page.
 */
export function HomeClient({
  stats,
  nouveautes,
  retraits,
  lastVersionDate,
  popularSearches = [],
  chiffres,
}: {
  stats: Stats | null
  nouveautes: Ligne[]
  retraits: Ligne[]
  lastVersionDate: string | null
  popularSearches?: PopularSearch[]
  chiffres: HomeChiffres
}) {
  const { lang } = useLanguage()
  const ar = lang === 'ar'
  const t = (fr: string, a: string) => (ar ? a : fr)
  const formattedDate = formatDate(lastVersionDate)
  const num = (v: number | null | undefined) => (v == null ? '—' : v.toLocaleString('fr'))
  const pct = (v: number) => `${v.toLocaleString('fr', { maximumFractionDigits: 1 })} %`
  const arrow = ar ? '←' : '→'
  const [onglet, setOnglet] = useState<'new' | 'ret'>('new')

  const featuredArticles = getFeaturedArticles(lang, 3)
  const b = chiffres.bilan
  const bilanLocalPct = Math.round((b.local / b.total) * 100)
  const maxVersion = Math.max(...b.versions.map(v => v.n))
  const maxTitulaires = Math.max(...chiffres.dciTop.map(d => d.titulaires))
  const presentations = stats?.total_enregistrements || chiffres.presentations
  const version = stats?.last_version || chiffres.version

  const detail = (d: Ligne) => [d.dci, d.forme, d.labo].filter(Boolean).join(' · ')

  return (
    <>
      {/* ─── 1. Recherche ─── */}
      <section className="hero home-hero home-simple">
        <div className="container">
          <AnnonceGooglePlay lang={lang} />
          <span className="hero-eyebrow">
            {formattedDate
              ? t(`Nomenclature officielle · mise à jour du ${formattedDate}`, `التسمية الرسمية · آخر تحديث ${formattedDate}`)
              : t('Nomenclature officielle des médicaments', 'التسمية الرسمية للأدوية')}
          </span>
          <h1>{t('Trouvez un médicament en Algérie', 'ابحث عن دواء في الجزائر')}</h1>
          <SearchBox simple />

          {popularSearches.length > 0 && (
            <div className="home-search-chips">
              <span>{t('Souvent recherchés :', 'الأكثر بحثًا:')}</span>
              {popularSearches.slice(0, 5).map(search => (
                <Link key={search.query} href={`/recherche?q=${encodeURIComponent(search.query)}`} className="home-chip">
                  {search.query}
                </Link>
              ))}
            </div>
          )}

          <div className="home-hero-cta">
            <Link href="/garde" className="home-action-btn solid">📍 {t('Pharmacie de garde près de moi', 'صيدلية مناوبة قربي')}</Link>
            <Link href="/substitution" className="home-action-btn outline">♻️ {t('Trouver un générique', 'البحث عن بديل جنيس')}</Link>
          </div>
          <Link href="/recherche?onglet=guide" className="home-guidee">
            {t('Vous ne connaissez pas le nom exact ? Essayez la recherche guidée', 'لا تعرف الاسم بدقة؟ جرّب البحث الموجَّه')} {arrow}
          </Link>
        </div>
      </section>

      <div className="page-body home-simple-body">
        <div className="container">

          {/* ─── Vérification rapide : interactions et allergie ─── */}
          <AccueilVerifier />

          {/* ─── 2. Chiffres ─── */}
          <section className="home-block" aria-labelledby="home-chiffres">
            <div className="home-block-head">
              <div>
                <h2 className="section-title" id="home-chiffres">{t('La nomenclature en chiffres', 'التسمية بالأرقام')}</h2>
                <div className="section-sub">
                  {t(`Version ${version}. Source : nomenclature nationale des produits pharmaceutiques.`, `إصدار ${versionAr(version)}. المصدر: المدونة الوطنية للمواد الصيدلانية.`)}
                </div>
              </div>
              <Link href="/observatoire" className="home-more">{t('Explorer l’observatoire', 'استكشف المرصد')} {arrow}</Link>
            </div>

            <Link href={`/articles/${b.articleSlug}${ar ? '-ar' : ''}`} className="home-headline">
              <span className="home-headline-big">{bilanLocalPct} %</span>
              <span>
                {t(
                  `des ${b.total} nouvelles présentations de ${b.annee} sont fabriquées en Algérie.`,
                  `من ${b.total} عرضًا جديدًا في ${b.annee} مصنّعة في الجزائر.`,
                )}
                <small>{t(`Bilan ${b.annee} : ${b.local} sur ${b.total} · lire le bilan`, `حصيلة ${b.annee}: ${b.local} من ${b.total} · اقرأ الحصيلة`)} {arrow}</small>
              </span>
            </Link>

            <div className="home-kpis">
              <Link href="/medicaments" className="home-kpi">
                <span className="home-kpi-label">{t('Présentations enregistrées', 'عروض مسجّلة')}</span>
                <span className="home-kpi-value">{num(presentations)}</span>
                <span className="home-kpi-sub">
                  {t(`${num(chiffres.dci)} substances · ${num(chiffres.labos)} laboratoires`, `${num(chiffres.dci)} مادة فعالة · ${num(chiffres.labos)} مخبرًا`)}
                </span>
                <span className="home-kpi-split" title={t(`Génériques : ${pct(chiffres.generiquesPct)}`, `الجنيسة: ${pct(chiffres.generiquesPct)}`)}>
                  <i style={{ width: `${chiffres.generiquesPct}%` }} /><i style={{ width: `${100 - chiffres.generiquesPct}%` }} />
                </span>
                <span className="home-kpi-legend"><span>{t('Génériques', 'جنيسة')} {pct(chiffres.generiquesPct)}</span><span>{t('Autres', 'أخرى')}</span></span>
                <span className="home-kpi-go">{t('Toute la liste', 'القائمة كاملة')} {arrow}</span>
              </Link>

              <Link href="/diff" className="home-kpi">
                <span className="home-kpi-label">{t('Nouveautés de la version', 'مستجدات الإصدار')}</span>
                <span className="home-kpi-value">+{num(stats?.total_nouveautes ?? b.versions[b.versions.length - 1].n)}</span>
                <span className="home-kpi-sub">{t(`${b.total} en ${b.annee}`, `${b.total} في ${b.annee}`)}</span>
                <span className="home-kpi-bars" role="img" aria-label={b.versions.map(v => `${ar ? v.ar : v.fr} : ${v.n}`).join(', ')}>
                  {b.versions.map((v, i) => (
                    <span key={v.fr} className={i === b.versions.length - 1 ? 'last' : ''} title={`${ar ? v.ar : v.fr} ${b.annee} : ${v.n}`}>
                      <i style={{ height: `${Math.max(8, (v.n / maxVersion) * 100)}%` }} />
                      <small>{ar ? v.ar : v.fr}</small>
                    </span>
                  ))}
                </span>
                <span className="home-kpi-go">{t('Voir les nouveautés', 'عرض المستجدات')} {arrow}</span>
              </Link>

              <Link href="/alertes" className="home-kpi">
                <span className="home-kpi-label">{t('Suspensions temporaires', 'تعليق مؤقت')}</span>
                <span className="home-kpi-value red">{num(b.suspensions)}</span>
                <span className="home-kpi-sub">{t('dans la dernière version', 'في الإصدار الأخير')}</span>
                <span className="home-kpi-sub">
                  {t(`${num(stats?.total_retraits)} retraits · ${num(stats?.total_non_renouveles)} AMM non renouvelées`, `${num(stats?.total_retraits)} سحبًا · ${num(stats?.total_non_renouveles)} رخصة غير مجددة`)}
                </span>
                <span className="home-kpi-go">{t('Voir les alertes', 'عرض التنبيهات')} {arrow}</span>
              </Link>

              <Link href="/observatoire" className="home-kpi">
                <span className="home-kpi-label">{t('Fabriqué en Algérie', 'مصنّع في الجزائر')}</span>
                <span className="home-kpi-value">{pct(chiffres.localPct)}</span>
                <span className="home-kpi-sub">{t(`des présentations · importations de ${chiffres.pays} pays`, `من العروض · استيراد من ${chiffres.pays} بلدًا`)}</span>
                <span className="home-kpi-split" title={t(`Local ${pct(chiffres.localPct)} · importé ${pct(100 - chiffres.localPct)}`, `محلي ${pct(chiffres.localPct)} · مستورد ${pct(100 - chiffres.localPct)}`)}>
                  <i style={{ width: `${chiffres.localPct}%` }} /><i style={{ width: `${100 - chiffres.localPct}%` }} />
                </span>
                <span className="home-kpi-legend"><span>{t('Local', 'محلي')}</span><span>{t('Importé', 'مستورد')} {pct(Math.round((100 - chiffres.localPct) * 10) / 10)}</span></span>
                <span className="home-kpi-go">{t('Par classe et par pays', 'حسب الصنف والبلد')} {arrow}</span>
              </Link>
            </div>
          </section>

          {/* ─── 3. Comparer ─── */}
          <section className="home-block" aria-labelledby="home-comparer">
            <div className="home-block-head">
              <div>
                <h2 className="section-title" id="home-comparer">{t('Comparer', 'المقارنة')}</h2>
                <div className="section-sub">{t('Génériques disponibles et origine des médicaments, substance par substance et classe par classe.', 'البدائل الجنيسة المتوفرة ومصدر الأدوية، حسب المادة الفعالة وحسب الصنف.')}</div>
              </div>
            </div>
            <div className="home-compare">
              <div className="home-card">
                <h3>{t('Les substances qui ont le plus de génériques', 'المواد الفعالة الأكثر بدائل جنيسة')}</h3>
                <p className="home-card-sub">{t('Nombre de titulaires différents pour une même substance', 'عدد أصحاب الرخص المختلفين للمادة نفسها')}</p>
                <div className="home-bars">
                  {chiffres.dciTop.map(d => (
                    <Link key={d.dci} href={`/substitution/${encodeURIComponent(d.dci.toLowerCase())}`} className="home-bar-row" title={t(`${d.titulaires} titulaires, ${d.presentations} présentations`, `${d.titulaires} صاحب رخصة، ${d.presentations} عرضًا`)}>
                      <span className="home-bar-name" dir="ltr">{d.dci}</span>
                      <span className="home-bar-track"><i style={{ width: `${(d.titulaires / maxTitulaires) * 100}%` }} /></span>
                      <span className="home-bar-val">{d.titulaires}</span>
                    </Link>
                  ))}
                </div>
                <p className="home-insight">
                  💡 {t(
                    `À l’inverse, ${num(chiffres.dciSansAlternative)} substances sur ${num(chiffres.dci)} n’ont qu’un seul titulaire : aucune alternative en cas de rupture.`,
                    `في المقابل، ${num(chiffres.dciSansAlternative)} مادة من ${num(chiffres.dci)} لها صاحب رخصة واحد فقط: لا بديل عند الانقطاع.`,
                  )}
                </p>
                <Link href="/substitution" className="home-more">{t('Chercher un générique', 'البحث عن بديل جنيس')} {arrow}</Link>
              </div>

              <div className="home-card">
                <h3>{t('Part fabriquée en Algérie, par classe', 'نسبة التصنيع في الجزائر حسب الصنف')}</h3>
                <p className="home-card-sub">{t(`Les 6 classes les plus fournies · moyenne nationale ${pct(chiffres.localPct)}`, `الأصناف الستة الأكثر عروضًا · المعدل الوطني ${pct(chiffres.localPct)}`)}</p>
                <div className="home-bars">
                  {chiffres.classes.map(c => (
                    <div key={c.code} className="home-bar-row" title={t(`${c.n} présentations`, `${c.n} عرضًا`)}>
                      <span className="home-bar-name">{ar ? c.ar : c.fr}</span>
                      <span className="home-bar-track">
                        <i style={{ width: `${c.localPct}%` }} />
                        <b className="home-bar-ref" style={{ insetInlineStart: `${chiffres.localPct}%` }} aria-hidden />
                      </span>
                      <span className="home-bar-val">{pct(c.localPct)}</span>
                    </div>
                  ))}
                </div>
                <p className="home-card-note"><b className="home-bar-ref-key" aria-hidden /> {t('moyenne nationale', 'المعدل الوطني')}</p>
                <Link href="/observatoire" className="home-more">{t('Toutes les classes', 'كل الأصناف')} {arrow}</Link>
              </div>
            </div>
          </section>

          {/* ─── 4. Ce qui a changé ─── */}
          <section className="home-block" aria-labelledby="home-changes">
            <div className="home-block-head">
              <div>
                <h2 className="section-title" id="home-changes">{t('Ce qui a changé', 'ما الذي تغيّر')}</h2>
                <div className="section-sub">{t('Comparaison automatique avec la version précédente de la nomenclature.', 'مقارنة تلقائية مع الإصدار السابق من التسمية.')}</div>
              </div>
              <Link href={onglet === 'new' ? '/diff' : '/alertes'} className="home-more">{t('Voir tout', 'عرض الكل')} {arrow}</Link>
            </div>
            <div className="home-card home-changes">
              <div className="home-tabs" role="tablist">
                <button type="button" role="tab" aria-selected={onglet === 'new'} className={onglet === 'new' ? 'on' : ''} onClick={() => setOnglet('new')}>
                  {t('Nouveautés', 'المستجدات')} <span>{num(stats?.total_nouveautes)}</span>
                </button>
                <button type="button" role="tab" aria-selected={onglet === 'ret'} className={onglet === 'ret' ? 'on' : ''} onClick={() => setOnglet('ret')}>
                  {t('Derniers retraits', 'آخر السحوبات')}
                </button>
              </div>
              <ul className="home-rows" role="tabpanel">
                {(onglet === 'new' ? nouveautes : retraits).map(d => (
                  <li key={`${onglet}-${d.id}`}>
                    <Link href={medicamentPath(onglet === 'new' ? 'enregistrement' : 'retrait', d.id, d, lang)} className="home-row">
                      <span>
                        <b dir="ltr">{[d.nom_marque, d.dosage].filter(Boolean).join(' ')}</b>
                        <small dir="ltr">{onglet === 'ret' && d.motif_retrait ? d.motif_retrait : detail(d)}</small>
                      </span>
                      {onglet === 'new' ? (
                        <span className={`home-pill ${d.statut === 'F' ? 'local' : 'import'}`}>
                          {d.statut === 'F' ? t('Fabriqué en Algérie', 'مصنّع في الجزائر') : t('Importé', 'مستورد')}
                        </span>
                      ) : (
                        <span className="home-pill retrait">{t('Retiré', 'مسحوب')}</span>
                      )}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          </section>

          <AdHorizontal slot={AD_SLOT_HOME_MIDDLE} />

          {/* ─── 5. Articles ─── */}
          <section className="home-block">
            <div className="home-block-head">
              <h2 className="section-title">{t('À lire', 'للقراءة')}</h2>
              <Link href="/articles" className="home-more">{t('Tous les articles', 'كل المقالات')} {arrow}</Link>
            </div>
            <div className="home-articles-grid">
              {featuredArticles.map(article => (
                <Link key={article.slug} href={`/articles/${article.slug}`} className="home-article">
                  <div className="home-article-meta">
                    <span className="home-article-tag">
                      {article.audience === 'professionnel' ? t('Professionnel', 'مهني') : t('Étudiant', 'طالب')}
                    </span>
                    <span className="home-article-time">{article.readingTime} {ar ? 'دقائق' : 'min'}</span>
                  </div>
                  <div className="home-article-title" dir={article.lang === 'ar' ? 'rtl' : 'ltr'}>{article.title}</div>
                  <div className="home-article-desc" dir={article.lang === 'ar' ? 'rtl' : 'ltr'}>{article.description}</div>
                </Link>
              ))}
            </div>
          </section>

          {/* Présentation courte, VISIBLE : le texte masqué est traité comme du spam par Google
              (classement, validation AdSense). */}
          <section className="home-about">
            <h2>{t('Pharma DZ : votre guide médicaments en Algérie', 'Pharma DZ: دليلك لأدوية الجزائر')}</h2>
            <p>
              {ar ? (
                <>إذا كنت تبحث عن <strong>Pharma DZ</strong> أو <strong>صيدلية الجزائر</strong> أو <strong>أدوية الجزائر</strong>، يوفر لك DwaDZ البحث السريع في التسمية الرسمية مع صفحات مخصصة لـ <Link href="/recherche">الأدوية</Link> و<Link href="/alertes">التنبيهات</Link> و<Link href="/substitution">البدائل الجنيسة</Link>.</>
              ) : (
                <>Si vous cherchez <strong>Pharma DZ</strong>, <strong>pharmacie Algérie</strong> ou <strong>médicaments Algérie</strong>, DwaDZ centralise la nomenclature officielle avec des pages dédiées à la <Link href="/recherche">recherche de médicaments</Link>, aux <Link href="/alertes">alertes</Link> et à la <Link href="/substitution">substitution générique</Link>.</>
              )}
            </p>
          </section>
        </div>
      </div>

    </>
  )
}
