import {
  getStats,
  getLatestNouveautes,
  getLastRetraits,
  getLastVersionDate,
  getPopularSearches,
} from '@/lib/queries'
import { getHomeChiffres } from '@/lib/home-chiffres'
import { HomeClient } from './HomeClient'
import type { Metadata } from 'next'

export const revalidate = 3600
const APP_URL = process.env.NEXT_PUBLIC_APP_URL || process.env.NEXT_PUBLIC_BASE_URL || 'https://www.dzair-pharma.net'

export const metadata: Metadata = {
  title: 'Pharma DZ & Médicaments Algérie — DwaDZ',
  description:
    'Pharma DZ : trouvez un médicament en Algérie, suivez les alertes de retraits, et consultez la nomenclature pharmaceutique officielle.',
  keywords: [
    'pharma dz',
    'pharmacie algérie',
    'médicaments algérie',
    'médicament algérie',
    'nomenclature pharmaceutique algérie',
    'liste médicaments algérie',
  ],
  alternates: {
    canonical: APP_URL,
  },
  openGraph: {
    title: 'Pharma DZ & Médicaments Algérie — DwaDZ',
    description:
      'La plateforme Pharma DZ pour rechercher les médicaments en Algérie et suivre les mises à jour officielles.',
    url: APP_URL,
    type: 'website',
    locale: 'fr_DZ',
  },
}

export default async function HomePage() {
  const [stats, nouveautes, retraits, lastVersionDate, popularSearches] = await Promise.all([
    getStats(),
    getLatestNouveautes(5),
    getLastRetraits(5),
    getLastVersionDate(),
    getPopularSearches(5, 30),
  ])

  return (
    <HomeClient
      stats={stats}
      nouveautes={nouveautes}
      retraits={retraits}
      lastVersionDate={lastVersionDate}
      popularSearches={popularSearches}
      chiffres={getHomeChiffres()}
    />
  )
}
