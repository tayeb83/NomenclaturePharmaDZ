import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { getAdminSessionInfo } from '@/lib/admin-auth'
import LoginForm from '../LoginForm'
import ImportClient from '../AdminClient'

export const dynamic = 'force-dynamic'

export default async function ImportPage({ searchParams }: { searchParams: { tab?: string } }) {
  const cookieStore = await cookies()
  const session = getAdminSessionInfo(cookieStore.get('admin_session')?.value)
  if (!session) return <LoginForm />
  if (session.role === 'editor') {
    return <div className="adm-page"><div className="adm-card">L’import de la nomenclature est réservé aux administrateurs.</div></div>
  }
  // L'ancien onglet « Analytics » est devenu la page Audience.
  if (searchParams.tab === 'analytics') redirect('/admin/analytics')
  const tab = searchParams.tab === 'archive' ? searchParams.tab : 'upload'
  return <ImportClient initialTab={tab} />
}
