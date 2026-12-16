import type { Metadata } from 'next'
import { getGardeCoverage, buildWilayaHub } from '@/lib/garde'
import { GardeWilayaGrid } from '@/app/pharmacie-de-garde/GardeWilayaGrid'
import { AdInContent } from '@/components/ads/AdBanner'

const APP_URL = process.env.NEXT_PUBLIC_APP_URL || process.env.NEXT_PUBLIC_BASE_URL || 'https://www.dzair-pharma.net'

export const revalidate = 3600

export const metadata: Metadata = {
  title: 'صيدلية المناوبة في الجزائر — حسب الولاية',
  description: 'ابحث عن صيدلية المناوبة المفتوحة اليوم أو هذه الليلة أو يوم الجمعة في بلديتك — وهران، سيدي بلعباس، سعيدة و58 ولاية جزائرية. قوائم رسمية من مديريات الصحة والسكان.',
  keywords: [
    'صيدلية المناوبة الجزائر', 'صيدلية مناوبة', 'صيدلية المناوبة وهران',
    'صيدلية المناوبة سيدي بلعباس', 'صيدلية المناوبة سعيدة', 'صيدلية الليل الجزائر',
  ],
  alternates: {
    canonical: `${APP_URL}/ar/pharmacie-de-garde`,
    languages: { fr: `${APP_URL}/pharmacie-de-garde`, ar: `${APP_URL}/ar/pharmacie-de-garde`, 'x-default': `${APP_URL}/pharmacie-de-garde` },
  },
  openGraph: {
    title: 'صيدلية المناوبة في الجزائر — حسب الولاية',
    description: 'قوائم رسمية حسب الولاية والبلدية — العناوين، الهواتف، أوقات المناوبة.',
    url: `${APP_URL}/ar/pharmacie-de-garde`,
    type: 'website',
    locale: 'ar_DZ',
  },
}

export default async function GardeHubPageAr() {
  const coverage = await getGardeCoverage()
  const wilayas = buildWilayaHub(coverage)

  return (
    <div className="container" dir="rtl" lang="ar" style={{ maxWidth: 1100, margin: '0 auto', padding: '40px 16px 80px' }}>
      <div style={{ marginBottom: 28 }}>
        <h1 style={{ fontSize: 30, fontWeight: 800, marginBottom: 10, color: 'var(--navy)' }}>
          🏥 صيدلية المناوبة في الجزائر، حسب الولاية
        </h1>
        <p style={{ color: 'var(--slate-500)', fontSize: 16, maxWidth: 640, lineHeight: 1.6 }}>
          اختر ولايتك ثم بلديتك لعرض قائمة صيدليات المناوبة اليوم أو هذه الليلة أو يوم الجمعة —
          الأسماء والعناوين وأرقام الهاتف وأوقات المناوبة، من القوائم الرسمية لمديريات الصحة والسكان (DSP).
        </p>
        <p style={{ fontSize: 13, marginTop: 8 }}>
          <a href="/ar/pharmacie-de-garde/autour-de-moi" style={{ color: 'var(--blue)' }}>← ابحث عن أقرب صيدلية مناوبة مني</a>
          {' · '}
          <a href="/pharmacie-de-garde" style={{ color: 'var(--blue)' }}>En français</a>
        </p>
      </div>

      <GardeWilayaGrid wilayas={wilayas} lang="ar" basePath="/ar/pharmacie-de-garde" />
      <AdInContent />
    </div>
  )
}
