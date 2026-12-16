import type { Metadata } from 'next'
import { getGardeCoverage, buildWilayaHub } from '@/lib/garde'
import type { Lang } from '@/lib/garde-proximite'
import { AdInContent } from '@/components/ads/AdBanner'
import { GardeAutourClient } from './GardeAutourClient'

const APP_URL = process.env.NEXT_PUBLIC_APP_URL || process.env.NEXT_PUBLIC_BASE_URL || 'https://www.dzair-pharma.net'
const FR_PATH = '/pharmacie-de-garde/autour-de-moi'
const AR_PATH = '/ar/pharmacie-de-garde/autour-de-moi'

const T = {
  fr: {
    title: 'Pharmacie de garde la plus proche de moi, ouverte maintenant',
    description: 'Localisez-vous et trouvez en un geste la pharmacie de garde ouverte la plus proche : distance, téléphone, itinéraire. Listes officielles DSP, Algérie.',
    home: 'Accueil',
    hub: 'Pharmacies de garde',
    here: 'Autour de moi',
    covered: 'Wilayas couvertes',
    communes: (n: number) => `${n} commune${n > 1 ? 's' : ''}`,
    other: 'بالعربية',
    hubPath: '/pharmacie-de-garde',
  },
  ar: {
    title: 'أقرب صيدلية مناوبة مني، مفتوحة الآن',
    description: 'حدّد موقعك واعثر على أقرب صيدلية مناوبة مفتوحة: المسافة، الهاتف، الاتجاهات. قوائم رسمية من مديريات الصحة، الجزائر.',
    home: 'الرئيسية',
    hub: 'صيدليات المناوبة',
    here: 'بالقرب مني',
    covered: 'الولايات المغطاة',
    communes: (n: number) => `${n} بلدية`,
    other: 'En français',
    hubPath: '/ar/pharmacie-de-garde',
  },
}

export function autourMetadata(lang: Lang): Metadata {
  const t = T[lang]
  const url = `${APP_URL}${lang === 'ar' ? AR_PATH : FR_PATH}`
  return {
    title: t.title,
    description: t.description,
    alternates: {
      canonical: url,
      languages: { fr: `${APP_URL}${FR_PATH}`, ar: `${APP_URL}${AR_PATH}`, 'x-default': `${APP_URL}${FR_PATH}` },
    },
    openGraph: { title: t.title, description: t.description, url, type: 'website', locale: lang === 'ar' ? 'ar_DZ' : 'fr_DZ' },
  }
}

export async function GardeAutourView({ lang }: { lang: Lang }) {
  const t = T[lang]
  const coverage = await getGardeCoverage()
  const wilayas = buildWilayaHub(coverage).filter(w => w.covered)

  return (
    <div className="gx-page" dir={lang === 'ar' ? 'rtl' : 'ltr'} lang={lang}>
      <nav aria-label="Breadcrumb" className="gx-crumbs">
        <a href="/">{t.home}</a> › <a href={t.hubPath}>{t.hub}</a> › <b style={{ color: 'var(--navy)' }}>{t.here}</b>
        {' · '}<a href={lang === 'ar' ? FR_PATH : AR_PATH} style={{ color: 'var(--blue)' }}>{t.other}</a>
      </nav>

      <GardeAutourClient lang={lang} coverage={coverage} />

      {wilayas.length > 0 && (
        <section style={{ marginTop: 36 }}>
          <h2 className="gx-h2" style={{ marginBottom: 12 }}>{t.covered}</h2>
          <ul className="gx-grid" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(190px, 1fr))' }}>
            {wilayas.map(w => (
              <li key={w.slug}>
                <a href={`${t.hubPath}/${w.slug}`} className="gx-card" style={{ textDecoration: 'none' }}>
                  <span className="gx-name">{lang === 'ar' ? w.name_ar || w.name_fr : w.name_fr}</span>
                  <span className="gx-sub">{t.communes(w.communes.length)}</span>
                </a>
              </li>
            ))}
          </ul>
        </section>
      )}
      <AdInContent />
    </div>
  )
}
