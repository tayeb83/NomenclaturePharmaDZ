import type { Metadata } from 'next'
import ObservatoireClient, { ObservatoireHeader } from './ObservatoireClient'
import { OBSERVATOIRE } from '@/lib/observatoire-data'

const APP_URL = process.env.NEXT_PUBLIC_APP_URL || process.env.NEXT_PUBLIC_BASE_URL || 'https://www.dzair-pharma.net'

export const metadata: Metadata = {
  title: 'Observatoire du médicament en Algérie : production locale, importations, laboratoires',
  description: `Les chiffres clés de la nomenclature nationale (${OBSERVATOIRE.version}) en graphiques : part fabriquée en Algérie par classe thérapeutique, substances sans production locale, risque de rupture, premiers laboratoires, pays d’importation.`,
  alternates: { canonical: `${APP_URL}/observatoire` },
  keywords: ['observatoire médicament Algérie', 'production locale médicaments', 'nomenclature nationale', 'مرصد الدواء في الجزائر', 'المدونة الوطنية للأدوية'],
  openGraph: {
    title: 'Observatoire du médicament en Algérie',
    description: 'Production locale, dépendance aux importations, laboratoires : la nomenclature nationale en graphiques interactifs.',
    url: `${APP_URL}/observatoire`,
  },
}

export default function ObservatoirePage() {
  return (
    <>
      <ObservatoireHeader />
      <div className="page-body">
        <div className="container" style={{ maxWidth: 1000 }}>
          <ObservatoireClient />
        </div>
      </div>
    </>
  )
}
