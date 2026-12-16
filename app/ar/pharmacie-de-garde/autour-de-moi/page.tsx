import { GardeAutourView, autourMetadata } from '@/app/pharmacie-de-garde/GardeAutourView'

export const revalidate = 3600

export const metadata = autourMetadata('ar')

export default function GardeAutourPageAr() {
  return <GardeAutourView lang="ar" />
}
