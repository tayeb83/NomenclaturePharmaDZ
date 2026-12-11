import { cookies } from 'next/headers'
import { getAdminSessionInfo } from '@/lib/admin-auth'
import LoginForm from '../LoginForm'
import AnalyticsClient from './AnalyticsClient'

export const dynamic = 'force-dynamic'

export default async function AnalyticsPage({ searchParams }: { searchParams: { days?: string } }) {
  const cookieStore = await cookies()
  const session = getAdminSessionInfo(cookieStore.get('admin_session')?.value)
  if (!session) return <LoginForm />
  const days = Number(searchParams.days)
  return <AnalyticsClient initialDays={[1, 7, 30, 90, 365].includes(days) ? days : 30} />
}
