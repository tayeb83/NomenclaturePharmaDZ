import { redirect } from 'next/navigation'

/** Adresse admin inconnue : la page 404 du site a besoin du layout public, absent ici. */
export default function PageInconnue() {
  redirect('/admin')
}
