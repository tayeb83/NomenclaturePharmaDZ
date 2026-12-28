import { NextResponse } from 'next/server'
import { SearchConsoleError } from './search-console'
import { RedactionError } from './social-redaction'

/** Réponse d'erreur commune aux routes /api/admin/seo. */
export function erreurSeo(err: any) {
  if (err instanceof SearchConsoleError || err instanceof RedactionError) return NextResponse.json({ error: err.message }, { status: 502 })
  console.error('[api/admin/seo]', err?.message)
  return NextResponse.json({
    error: err?.code === '42P01' ? "Les tables de l'agent SEO n'existent pas : appliquez sql/53_seo_agent.sql." : 'Erreur serveur',
  }, { status: 500 })
}
