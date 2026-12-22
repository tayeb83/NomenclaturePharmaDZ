import { cookies } from 'next/headers'
import { getAdminSessionInfo } from '@/lib/admin-auth'
import LoginForm from '../LoginForm'
import AvisClient from './AvisClient'

export const dynamic = 'force-dynamic'

export default async function AdminAvisPage() {
  const cookieStore = await cookies()
  const session = getAdminSessionInfo(cookieStore.get('admin_session')?.value)
  if (!session) return <LoginForm />
  return <AvisClient />
}
