/**
 * DwaDZ — Lecture de l'API Search Console (lecture seule), avec un compte de service Google.
 *   GSC_SERVICE_ACCOUNT_JSON : clé JSON du compte, sur une ligne ;
 *   GSC_SITE_URL             : propriété telle qu'affichée (« sc-domain:dzair-pharma.net » ou « https://www.dzair-pharma.net/ »).
 */
import crypto from 'node:crypto'
import { cheminDuSite, regrouper, type PageGoogle } from './seo-core.ts'

export class SearchConsoleError extends Error {}
export const searchConsoleConfiguree = () => !!(process.env.GSC_SERVICE_ACCOUNT_JSON && process.env.GSC_SITE_URL)

type Ligne = { keys: string[]; clicks: number; impressions: number; position: number }
type Fetch = typeof fetch
const LOT = 25_000
const TOKEN_URL = 'https://oauth2.googleapis.com/token'
const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url')

async function appeler(f: Fetch, url: string, init: RequestInit): Promise<any> {
  let res: Response
  try { res = await f(url, { ...init, method: 'POST', cache: 'no-store', signal: AbortSignal.timeout(30_000) }) }
  catch { throw new SearchConsoleError('Google ne répond pas, réessayez.') }
  const json = await res.json().catch(() => ({}))
  if (res.ok) return json
  const detail = json?.error?.message || json?.error_description || ''
  if (res.status === 403) throw new SearchConsoleError(`Accès refusé par la Search Console : ajoutez l’adresse du compte de service comme utilisateur de la propriété ${process.env.GSC_SITE_URL}. ${detail}`.trim())
  throw new SearchConsoleError(`Erreur Search Console (${res.status}). ${detail}`.trim())
}

/** 28 jours, arrêtés à J-3 : les derniers jours ne sont pas encore complets chez Google. */
export function periodeApi(maintenant = new Date()): { debut: string; fin: string } {
  const jour = (n: number) => new Date(maintenant.getTime() - n * 86_400_000).toISOString().slice(0, 10)
  return { debut: jour(30), fin: jour(3) }
}

export async function ouvrirSearchConsole(base: string, f: Fetch = fetch) {
  if (!searchConsoleConfiguree()) throw new SearchConsoleError('Search Console non configurée : GSC_SERVICE_ACCOUNT_JSON et GSC_SITE_URL sont nécessaires.')
  let assertion: string
  try {
    const cle = JSON.parse(process.env.GSC_SERVICE_ACCOUNT_JSON!) as { client_email: string; private_key: string }
    const iat = Math.floor(Date.now() / 1000)
    const corps = `${b64({ alg: 'RS256', typ: 'JWT' })}.${b64({
      iss: cle.client_email, scope: 'https://www.googleapis.com/auth/webmasters.readonly', aud: TOKEN_URL, iat, exp: iat + 3600,
    })}`
    // Une clé collée dans un formulaire peut garder ses « \n » en toutes lettres.
    assertion = `${corps}.${crypto.sign('RSA-SHA256', Buffer.from(corps), cle.private_key.replace(/\\n/g, '\n')).toString('base64url')}`
  } catch { throw new SearchConsoleError('GSC_SERVICE_ACCOUNT_JSON illisible : collez le fichier JSON complet du compte de service.') }

  const { access_token } = await appeler(f, TOKEN_URL, {
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion }),
  })
  const interroger = async (corps: object): Promise<Ligne[]> => (await appeler(
    f, `https://www.googleapis.com/webmasters/v3/sites/${encodeURIComponent(process.env.GSC_SITE_URL!)}/searchAnalytics/query`,
    { headers: { Authorization: `Bearer ${access_token}`, 'Content-Type': 'application/json' }, body: JSON.stringify(corps) },
  )).rows ?? []

  const urls = new Map<string, string>() // chemin → URL la plus vue, telle que Google la connaît
  return {
    async pages(p: { debut: string; fin: string }): Promise<PageGoogle[]> {
      const out: PageGoogle[] = []
      const vues = new Map<string, number>()
      for (let startRow = 0; ; startRow += LOT) {
        const lignes = await interroger({ startDate: p.debut, endDate: p.fin, dimensions: ['page'], rowLimit: LOT, startRow })
        for (const l of lignes) {
          const chemin = cheminDuSite(l.keys[0], base)
          if (!chemin) continue
          out.push({ chemin, clics: l.clicks, impressions: l.impressions, position: l.position })
          if (l.impressions > (vues.get(chemin) ?? -1)) { vues.set(chemin, l.impressions); urls.set(chemin, l.keys[0]) }
        }
        if (lignes.length < LOT) return regrouper(out)
      }
    },
    /** Ce que tapent les visiteurs qui voient cette page (Google masque les requêtes trop rares). */
    async requetes(chemin: string, p: { debut: string; fin: string }): Promise<string[]> {
      const lignes = await interroger({
        startDate: p.debut, endDate: p.fin, dimensions: ['query'], rowLimit: 100,
        dimensionFilterGroups: [{ filters: [{ dimension: 'page', operator: 'equals', expression: urls.get(chemin) ?? base + chemin }] }],
      })
      return lignes.sort((a, b) => b.impressions - a.impressions).slice(0, 8).map(l => l.keys[0].slice(0, 100))
    },
  }
}
