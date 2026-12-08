import type { Metadata } from 'next'

const APP_URL = process.env.NEXT_PUBLIC_APP_URL || process.env.NEXT_PUBLIC_BASE_URL || 'https://www.dzair-pharma.net'

export const metadata: Metadata = {
  title: 'Application mobile DwaDZ : installer sur Android et iPhone',
  description: 'Installez gratuitement l’application DwaDZ sur votre téléphone Android ou iPhone, sans passer par un store : tutoriel pas à pas pour Chrome et Safari.',
  alternates: { canonical: `${APP_URL}/application` },
}

export default function ApplicationLayout({ children }: { children: React.ReactNode }) {
  return children
}
