import { GardeAutourView, autourMetadata } from '../GardeAutourView'

export const revalidate = 3600

export const metadata = autourMetadata('fr')

export default function GardeAutourPage() {
  return <GardeAutourView lang="fr" />
}
