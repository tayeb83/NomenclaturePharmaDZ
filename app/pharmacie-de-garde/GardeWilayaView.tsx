import { notFound } from 'next/navigation'
import { getGardeCoverage, getGardeWilayaDays, buildWilayaHub, slugify } from '@/lib/garde'
import type { WilayaHubEntry, GardeShiftPlaced } from '@/lib/garde'
import type { Lang } from '@/lib/i18n'
import { algiersDateStr, formatLongDate, isFriday, nextFridayAfter } from '@/lib/garde-proximite'
import { AdInContent } from '@/components/ads/AdBanner'
import { GardeWilayaBody, type WilayaCommune } from './GardeWilayaBody'

const APP_URL = process.env.NEXT_PUBLIC_APP_URL || process.env.NEXT_PUBLIC_BASE_URL || 'https://www.dzair-pharma.net'

export type WilayaPageData = {
  wilaya: WilayaHubEntry
  /** Commune principale (chef-lieu), affichée en premier et cible du planning du mois. */
  mainCommune: WilayaHubEntry['communes'][number] | null
  today: string
  friday: string
  shiftsToday: GardeShiftPlaced[]
  shiftsFriday: GardeShiftPlaced[]
}

/**
 * Charge la wilaya demandée (404 si le slug est inconnu) et les gardes de
 * toutes ses communes couvertes, aujourd'hui et vendredi. Le chef-lieu est la
 * commune de même nom que la wilaya (Oran, Saïda…), sinon la première.
 */
export async function loadWilayaPage(wilayaSlug: string): Promise<WilayaPageData> {
  const coverage = await getGardeCoverage()
  const wilaya = buildWilayaHub(coverage).find(w => w.slug === wilayaSlug)
  if (!wilaya) notFound()

  const mainCommune =
    wilaya.communes.find(c => slugify(c.commune_name_fr) === wilaya.slug) || wilaya.communes[0] || null

  const today = algiersDateStr()
  const friday = nextFridayAfter(today)
  const shifts = wilaya.covered
    ? await getGardeWilayaDays(wilaya.slug, [today, friday]).catch(() => [] as GardeShiftPlaced[])
    : []

  return {
    wilaya,
    mainCommune,
    today,
    friday,
    shiftsToday: shifts.filter(s => s.duty_day === today),
    shiftsFriday: shifts.filter(s => s.duty_day === friday),
  }
}

/** Titre daté, partagé par la balise <title> et le H1 (FR et AR). */
export function wilayaTitles(data: Pick<WilayaPageData, 'wilaya' | 'today'>, lang: Lang) {
  const name = lang === 'ar' ? data.wilaya.name_ar || data.wilaya.name_fr : data.wilaya.name_fr
  const date = formatLongDate(data.today, lang)
  return lang === 'ar'
    ? { name, date, h1: `صيدليات المناوبة في ${name}`, title: `صيدلية المناوبة ${name} اليوم، ${date}` }
    : { name, date, h1: `Pharmacies de garde à ${name}`, title: `Pharmacie de garde ${name} aujourd'hui, ${date}` }
}

const T = {
  fr: {
    home: 'Accueil',
    hub: 'Pharmacies de garde',
    soon: 'Le programme de garde de cette wilaya n’est pas encore disponible.',
    soonLink: 'Voir les wilayas couvertes',
    near: 'Trouver la plus proche de moi',
    other: 'بالعربية',
  },
  ar: {
    home: 'الرئيسية',
    hub: 'صيدليات المناوبة',
    soon: 'برنامج المناوبة لهذه الولاية غير متوفر بعد.',
    soonLink: 'عرض الولايات المغطاة',
    near: 'ابحث عن الأقرب مني',
    other: 'En français',
  },
}

export function GardeWilayaView({ data, lang }: { data: WilayaPageData; lang: Lang }) {
  const t = T[lang]
  const { wilaya, mainCommune, today, friday, shiftsToday, shiftsFriday } = data
  const basePath = lang === 'ar' ? '/ar/pharmacie-de-garde' : '/pharmacie-de-garde'
  const otherPath = lang === 'ar' ? `/pharmacie-de-garde/${wilaya.slug}` : `/ar/pharmacie-de-garde/${wilaya.slug}`
  const titles = wilayaTitles(data, lang)
  const altTitles = wilayaTitles(data, lang === 'ar' ? 'fr' : 'ar')

  // Chef-lieu d'abord, puis les communes par nom.
  const communes: WilayaCommune[] = [...wilaya.communes]
    .sort((a, b) => (a === mainCommune ? -1 : b === mainCommune ? 1 : a.commune_name_fr.localeCompare(b.commune_name_fr, 'fr')))
    .map(c => ({
      key: `${c.wilaya_code}|${c.commune_code}`,
      name: lang === 'ar' ? c.commune_name_ar || c.commune_name_fr : c.commune_name_fr,
      nameFr: c.commune_name_fr,
      href: `${basePath}/${wilaya.slug}/${slugify(c.commune_name_fr)}`,
    }))

  const communeOf = new Map(wilaya.communes.map(c => [`${c.wilaya_code}|${c.commune_code}`, c.commune_name_fr]))

  const breadcrumbLd = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: t.home, item: APP_URL },
      { '@type': 'ListItem', position: 2, name: t.hub, item: `${APP_URL}${basePath}` },
      { '@type': 'ListItem', position: 3, name: titles.name, item: `${APP_URL}${basePath}/${wilaya.slug}` },
    ],
  }

  const listLd = shiftsToday.length
    ? {
        '@context': 'https://schema.org',
        '@type': 'ItemList',
        name: `${titles.h1} — ${titles.date}`,
        itemListElement: shiftsToday.map((s, i) => ({
          '@type': 'ListItem',
          position: i + 1,
          item: {
            '@type': 'Pharmacy',
            name: s.name_fr || s.name_ar,
            address: {
              '@type': 'PostalAddress',
              streetAddress: s.address_fr || s.address_ar || undefined,
              addressLocality: communeOf.get(`${s.wilaya_code}|${s.commune_code}`),
              addressRegion: wilaya.name_fr,
              addressCountry: 'DZ',
            },
            ...(s.phone_e164 ? { telephone: s.phone_e164 } : {}),
            ...(s.lat != null && s.lng != null ? { geo: { '@type': 'GeoCoordinates', latitude: s.lat, longitude: s.lng } } : {}),
          },
        })),
      }
    : null

  return (
    <div className="gx-page" dir={lang === 'ar' ? 'rtl' : 'ltr'} lang={lang}>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbLd) }} />
      {listLd && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(listLd) }} />}

      <nav aria-label="Breadcrumb" className="gx-crumbs">
        <a href="/">{t.home}</a> › <a href={basePath}>{t.hub}</a> › <b style={{ color: 'var(--navy)' }}>{titles.name}</b>
        {' · '}<a href={otherPath} style={{ color: 'var(--blue)' }}>{t.other}</a>
      </nav>

      <div className="gx-head">
        <div style={{ minWidth: 0 }}>
          <h1 className="gx-h1">{titles.h1}</h1>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px 16px', alignItems: 'baseline', marginTop: 6 }}>
            <span className="gx-date">{titles.date}</span>
            <span className="gx-alt" dir={lang === 'ar' ? 'ltr' : 'rtl'} lang={lang === 'ar' ? 'fr' : 'ar'}>
              {altTitles.h1} — {altTitles.date}
            </span>
          </div>
        </div>
        <a className="gx-btn gx-btn-ghost" href={`${basePath}/autour-de-moi`}>{t.near}</a>
      </div>

      {!wilaya.covered ? (
        <div className="gx-note">
          {t.soon} <a href={basePath} style={{ fontWeight: 700 }}>{t.soonLink}</a>
        </div>
      ) : (
        <GardeWilayaBody
          lang={lang}
          wilayaName={titles.name}
          communes={communes}
          monthHref={mainCommune ? `${basePath}/${wilaya.slug}/${slugify(mainCommune.commune_name_fr)}?mode=month` : null}
          today={today}
          friday={friday}
          todayIsFriday={isFriday(today)}
          shiftsToday={shiftsToday}
          shiftsFriday={shiftsFriday}
          basePath={basePath}
        />
      )}

      <AdInContent />
    </div>
  )
}
