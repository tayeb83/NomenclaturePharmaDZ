import { cookies } from 'next/headers'
import { getAdminSessionInfo } from '@/lib/admin-auth'
import LoginForm from '../LoginForm'
import OutilsSuiviClient from './OutilsSuiviClient'

export const dynamic = 'force-dynamic'

export default async function AdminOutilsPage() {
  const cookieStore = await cookies()
  if (!getAdminSessionInfo(cookieStore.get('admin_session')?.value)) return <LoginForm />
  return <OutilsSuiviClient />
}
