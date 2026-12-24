import { cookies } from 'next/headers'
import { getAdminSessionInfo } from '@/lib/admin-auth'
import LoginForm from '../LoginForm'
import RecherchesClient from './RecherchesClient'

export const dynamic = 'force-dynamic'

export default async function AdminRecherchesPage() {
  const cookieStore = await cookies()
  const session = getAdminSessionInfo(cookieStore.get('admin_session')?.value)
  if (!session) return <LoginForm />
  return <RecherchesClient />
}
