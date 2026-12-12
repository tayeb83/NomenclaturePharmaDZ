import { Suspense } from 'react'
import type { Metadata } from 'next'
import { exigerLab } from '@/lib/lab-access'
import { OntologieClient } from './OntologieClient'

// Au Lab : réservée aux sessions admin et hors index, le temps de valider les regroupements sur la vraie base.
export const metadata: Metadata = {
  title: 'Ontologie produit (Lab)',
  description: 'La nomenclature rangée par substance, dosage et forme, sur le modèle des niveaux PhPID d’ISO IDMP.',
  robots: { index: false, follow: false },
}

export const dynamic = 'force-dynamic'

export default function OntologiePage() {
  exigerLab()
  return (
    <Suspense fallback={null}>
      <OntologieClient />
    </Suspense>
  )
}
