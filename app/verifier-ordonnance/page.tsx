import type { Metadata } from 'next'
import { VerifierOrdonnance } from '@/components/verifier/VerifierOrdonnance'
import { lireMedicaments } from '@/lib/verifier-params'

const APP_URL = process.env.NEXT_PUBLIC_APP_URL || process.env.NEXT_PUBLIC_BASE_URL || 'https://www.dzair-pharma.net'

export const metadata: Metadata = {
  title: 'Interactions médicamenteuses : vérifier une ordonnance',
  description: 'Vérifiez gratuitement les interactions entre 2 à 6 médicaments de la nomenclature algérienne, par marque ou substance, selon le Thesaurus ANSM : gravité, risque et conduite à tenir.',
  alternates: { canonical: `${APP_URL}/verifier-ordonnance` },
}

type Params = Record<string, string | string[] | undefined>

export default function Page({ searchParams }: { searchParams: Params }) {
  const initiaux = lireMedicaments([searchParams.m ?? []].flat())
  // la clé remet l'outil à zéro quand on y arrive avec d'autres paramètres
  return <VerifierOrdonnance key={JSON.stringify(searchParams)} initiaux={initiaux} />
}
