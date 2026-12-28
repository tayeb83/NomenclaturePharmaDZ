/** DwaDZ — Agent SEO : les deux étapes communes au cron et à l'admin. */
import { query } from './db'
import { ouvrirSearchConsole, periodeApi } from './search-console'
import { URL_SITE, analyser, enregistrerProposition, enregistrerReleve, lirePage, listerActions, type Analyse } from './seo-agent'
import { sansProposition } from './seo-core'
import { redigerPropositions } from './seo-redaction'
import { redactionDisponible } from './social-redaction'

export async function analyserSearchConsole(): Promise<Analyse> {
  const gsc = await ouvrirSearchConsole(URL_SITE)
  const p = periodeApi()
  const pages = await gsc.pages(p)
  await enregistrerReleve(query, 'api', p, pages)
  return analyser(query, p, pages, { requetes: c => gsc.requetes(c, p) })
}

/** Rédige les actions en attente sans texte, après relecture de chaque page pour en donner le contenu à Claude. */
export async function redigerEnAttente(): Promise<number> {
  if (!redactionDisponible()) return 0
  const actions = (await listerActions(query)).filter(a => a.statut === 'proposee' && sansProposition(a))
  const propositions = await redigerPropositions(await Promise.all(actions.map(async a => ({ ...a, contenu: (await lirePage(a.chemin)).contenu }))))
  for (const [id, p] of propositions) await enregistrerProposition(query, id, p)
  return propositions.size
}
