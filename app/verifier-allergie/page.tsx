import type { Metadata } from 'next'
import { VerifierAllergie } from '@/components/verifier/VerifierAllergie'
import { CHOIX_ALLERGIES } from '@/lib/allergies-choix'
import { lireMedicaments } from '@/lib/verifier-params'

const APP_URL = process.env.NEXT_PUBLIC_APP_URL || process.env.NEXT_PUBLIC_BASE_URL || 'https://www.dzair-pharma.net'

export const metadata: Metadata = {
  title: 'Allergie à un médicament : vérifier avant de dispenser',
  description: 'Pénicillines, aspirine, sulfamides… Choisissez une allergie connue et vérifiez si un médicament de la nomenclature algérienne est concerné.',
  alternates: { canonical: `${APP_URL}/verifier-allergie` },
}

type Params = Record<string, string | string[] | undefined>

export default function Page({ searchParams }: { searchParams: Params }) {
  const initiaux = lireMedicaments([searchParams.m ?? []].flat())
  const a = [searchParams.a ?? ''].flat()[0]
  // la clé remet l'outil à zéro quand on y arrive avec d'autres paramètres
  return <VerifierAllergie key={JSON.stringify(searchParams)} initiaux={initiaux} allergieInitiale={CHOIX_ALLERGIES.some(x => x.code === a) ? a : ''} />
}
