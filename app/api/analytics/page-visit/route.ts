import { NextRequest, NextResponse } from 'next/server'
import { algiersDay, clientIp, normalizeCountry, normalizeSource, parseUserAgent, visitorHash } from '@/lib/analytics-enrich'

export const dynamic = 'force-dynamic'

export async function POST(request: NextRequest) {
  try {
    const body = await request.json()

    const pagePath = String(body?.page_path || '').trim().slice(0, 500)
    const pageTitle = body?.page_title ? String(body.page_title).trim().slice(0, 300) : null
    const referrer = body?.referrer ? String(body.referrer).trim().slice(0, 500) : null

    if (!pagePath || !pagePath.startsWith('/')) {
      return NextResponse.json({ error: 'Payload invalide' }, { status: 400 })
    }
    // L'administration ne fait pas partie de l'audience du site.
    if (pagePath === '/admin' || pagePath.startsWith('/admin/')) {
      return NextResponse.json({ success: true, skipped: 'admin' })
    }

    const ua = request.headers.get('user-agent') || ''
    const info = parseUserAgent(ua)
    if (info.bot) return NextResponse.json({ success: true, skipped: 'bot' })

    const secret = process.env.ANALYTICS_SALT || process.env.ADMIN_SESSION_SECRET || process.env.API_SECRET_KEY || 'dwadz-analytics'
    const ip = clientIp(request.headers.get('x-forwarded-for'), request.headers.get('x-real-ip'))

    const { recordPageVisit } = await import('@/lib/queries')

    await recordPageVisit({
      page_path: pagePath,
      page_title: pageTitle,
      referrer,
      visitor_hash: visitorHash(ip, ua, secret, algiersDay()),
      device: info.device,
      browser: info.browser,
      os: info.os,
      country: normalizeCountry(request.headers.get('x-vercel-ip-country')),
      source: normalizeSource(referrer, request.nextUrl.hostname),
    })

    return NextResponse.json({ success: true })
  } catch {
    return NextResponse.json({ error: 'Erreur serveur' }, { status: 500 })
  }
}
