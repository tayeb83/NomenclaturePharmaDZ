import type { Metadata } from 'next'
import { LecteurOrdonnance } from '@/components/ordonnance/LecteurOrdonnance'

export const metadata: Metadata = {
  title: 'Lire une ordonnance',
  description: 'Photographiez une ordonnance : DwaDZ retrouve chaque médicament prescrit dans la nomenclature algérienne.',
  // outil en test : pas d'indexation pour l'instant
  robots: { index: false, follow: true },
}

export default function OrdonnancePage() {
  return <LecteurOrdonnance />
}
