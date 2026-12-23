/**
 * DwaDZ — import des RCP de référence relus dans documents.csv (scripts/match_rcp_reference.mts).
 * Les règles d'affichage (lib/rcp-core.ts) imposent trois précautions :
 *   - un RCP de référence sans fiche active s'affiche sur TOUTE la substance : on n'écrit jamais un document sans fiche ;
 *   - un RCP rattaché à une fiche masque celui de la substance, peut-être déjà relu : ces fiches sont laissées ;
 *   - le site ouvre source_url avant pdf_url : on la laisse vide, le lien mène ainsi droit au RCP.
 */
import { randomUUID } from 'node:crypto'
import { cleanText, validerLiens } from './rcp-reference.ts'

export type Decision = 'oui' | 'tout' | 'non'
export type LigneImport = { ligne: number; nom: string; laboratoire: string | null; source_type: 'ansm' | 'ema'; pdf_url: string; cis: string | null; fiches: { n_enreg: string; code: string }[] }
export type Lecture = { lignes: LigneImport[]; sansDecision: number; refusees: number; erreurs: string[] }

const HOTES = { ansm: 'base-donnees-publique.medicaments.gouv.fr', ema: 'www.ema.europa.eu' } as const
const COLONNES = ['decision', 'source_type', 'nom_commercial', 'laboratoire', 'pdf_url', 'fiches_auto', 'fiches_probables']

const lireFiches = (s: string) => s.split(' ; ').map(x => x.trim()).filter(Boolean).map(x => {
  const i = x.lastIndexOf('|')
  return i < 0 ? { n_enreg: x, code: '' } : { n_enreg: x.slice(0, i).trim(), code: x.slice(i + 1).trim() }
})
const court = (s: string, max: number) => (s.length > max ? `${s.slice(0, max - 1).trimEnd()}…` : s)

/** Contrôle documents.csv. Une décision vide n'importe rien ; une valeur inconnue est une erreur, pas un refus silencieux. */
export function lireDecisions(rangees: Record<string, string>[]): Lecture {
  const out: Lecture = { lignes: [], sansDecision: 0, refusees: 0, erreurs: [] }
  const manquantes = COLONNES.filter(c => !(c in (rangees[0] ?? {})))
  if (manquantes.length) { out.erreurs.push(`Colonnes absentes : ${manquantes.join(', ')}`); return out }
  const vus = new Set<string>()
  rangees.forEach((r, i) => {
    const ligne = i + 2
    const refus = (m: string) => { out.erreurs.push(`Ligne ${ligne} (${r.nom_commercial || 'sans nom'}) : ${m}`) }
    const decision = r.decision.toLowerCase()
    if (!decision) { out.sansDecision++; return }
    if (decision === 'non') { out.refusees++; return }
    if (decision !== 'oui' && decision !== 'tout') return refus(`décision « ${r.decision} » inconnue (oui, tout ou non)`)
    if (r.source_type !== 'ansm' && r.source_type !== 'ema') return refus(`source « ${r.source_type} » inconnue`)
    let url: string
    try { url = validerLiens({ pdf_url: r.pdf_url }).pdf_url } catch (e) { return refus((e as Error).message) }
    if (new URL(url).hostname !== HOTES[r.source_type]) return refus(`le lien ne vient pas de ${HOTES[r.source_type]}`)
    if (vus.has(url)) return refus('lien en double')
    vus.add(url)
    // l'apostrophe protège Excel d'une formule : elle ne fait pas partie du nom
    const nom = cleanText(court(r.nom_commercial.replace(/^'(?=[=+@-])/, ''), 140), 140)
    if (!nom) return refus('nom commercial absent')
    const fiches = [...lireFiches(r.fiches_auto), ...(decision === 'tout' ? lireFiches(r.fiches_probables) : [])]
    if (!fiches.length) return refus(decision === 'oui' ? 'aucune fiche « auto » : écrivez « tout » pour accepter les fiches probables' : 'aucune fiche')
    out.lignes.push({
      ligne, nom, laboratoire: r.laboratoire ? cleanText(court(r.laboratoire, 140), 140) : null, source_type: r.source_type, pdf_url: url,
      cis: url.match(/\/medicament\/(\d{8})\//)?.[1] ?? null, fiches,
    })
  })
  return out
}

type Client = { query: (sql: string, params?: unknown[]) => Promise<{ rows: any[]; rowCount: number | null }> }
export type Bilan = {
  documents_ajoutes: number; documents_completes: number; fiches_rattachees: number
  fiches_deja_rattachees: number; fiches_rejetees_dans_l_admin: number; fiches_avec_rcp_anpp: number
  fiches_avec_autre_reference: number; fiches_dont_la_substance_a_une_reference: number; fiches_introuvables: number
  documents_sans_fiche_a_rattacher: number; documents_retires: number; documents_deja_poses_pour_la_substance: number
}

/** Écrit dans la transaction de l'appelant, qui valide ou annule. */
export async function importerReferences(db: Client, lignes: LigneImport[], relecteur: string): Promise<Bilan> {
  const n: Bilan = {
    documents_ajoutes: 0, documents_completes: 0, fiches_rattachees: 0, fiches_deja_rattachees: 0, fiches_rejetees_dans_l_admin: 0,
    fiches_avec_rcp_anpp: 0, fiches_avec_autre_reference: 0, fiches_dont_la_substance_a_une_reference: 0, fiches_introuvables: 0,
    documents_sans_fiche_a_rattacher: 0, documents_retires: 0, documents_deja_poses_pour_la_substance: 0,
  }
  for (const l of lignes) {
    // même lien, ou même médicament de la BDPM saisi à la main avec l'ancienne adresse (…?specid=<CIS>&typedoc=R)
    const { rows: [doc] } = await db.query(
      `SELECT d.rcp_id, d.retire,
              EXISTS (SELECT 1 FROM rcp_fiches f WHERE f.rcp_id = d.rcp_id AND f.statut IN ('auto', 'confirme')) AS actif
         FROM rcp_documents d
        WHERE d.origine = 'reference' AND (d.pdf_url = $1 OR ($2::text IS NOT NULL AND d.source_type = 'ansm' AND d.pdf_url ~ ('[=/]' || $2 || '([^0-9]|$)')))
        ORDER BY (d.pdf_url = $1) DESC LIMIT 1`, [l.pdf_url, l.cis])
    if (doc?.retire) { n.documents_retires++; continue }
    if (doc && !doc.actif) { n.documents_deja_poses_pour_la_substance++; continue }

    const { rows: fiches } = await db.query(
      `SELECT v.ord, e.n_enreg, e.code, e.dci,
              (SELECT f.statut FROM rcp_fiches f WHERE f.rcp_id = $3::uuid AND f.n_enreg = e.n_enreg AND f.code = e.code) AS ici,
              (SELECT CASE WHEN bool_or(d.origine = 'anpp') THEN 'anpp' WHEN count(*) > 0 THEN 'reference' END
                 FROM rcp_fiches f JOIN rcp_documents d USING (rcp_id)
                WHERE f.n_enreg = e.n_enreg AND f.code = e.code AND f.statut IN ('auto', 'confirme') AND NOT d.retire
                  AND d.rcp_id IS DISTINCT FROM $3::uuid) AS ailleurs,
              EXISTS (SELECT 1 FROM rcp_dci rd JOIN rcp_documents d USING (rcp_id)
                       WHERE rd.dci = e.dci AND d.origine = 'reference' AND NOT d.retire
                         AND NOT EXISTS (SELECT 1 FROM rcp_fiches x WHERE x.rcp_id = d.rcp_id AND x.statut IN ('auto', 'confirme'))) AS par_substance
         FROM unnest($1::text[], $2::text[]) WITH ORDINALITY AS v(n_enreg, code, ord)
         LEFT JOIN LATERAL (
           SELECT x.n_enreg, COALESCE(btrim(x.code), '') AS code, UPPER(btrim(x.dci)) AS dci FROM enregistrements x
            WHERE btrim(x.n_enreg) = v.n_enreg AND COALESCE(btrim(x.code), '') = v.code LIMIT 1
         ) e ON TRUE
        ORDER BY v.ord`, [l.fiches.map(f => f.n_enreg), l.fiches.map(f => f.code), doc?.rcp_id ?? null])

    const ajouts = fiches.filter(f => {
      const motif: keyof Bilan | null = !f.n_enreg ? 'fiches_introuvables'
        : f.ici === 'rejete' ? 'fiches_rejetees_dans_l_admin'
        : f.ici === 'auto' || f.ici === 'confirme' ? 'fiches_deja_rattachees'
        : f.ailleurs === 'anpp' ? 'fiches_avec_rcp_anpp'
        : f.ailleurs ? 'fiches_avec_autre_reference'
        : f.par_substance ? 'fiches_dont_la_substance_a_une_reference' : null
      if (motif) n[motif]++
      return !motif
    })
    if (!ajouts.length) { if (!doc) n.documents_sans_fiche_a_rattacher++; continue }

    const id: string = doc?.rcp_id ?? randomUUID()
    if (!doc) {
      await db.query(
        `INSERT INTO rcp_documents (rcp_id, nom_commercial, laboratoire_anpp, pdf_url, source, origine, source_type, depose_par)
         VALUES ($1, $2, $3, $4, $5, 'reference', $6, $7)`, [id, l.nom, l.laboratoire, l.pdf_url, l.source_type, l.source_type, relecteur])
      n.documents_ajoutes++
    } else n.documents_completes++
    for (const f of ajouts) {
      const r = await db.query(`INSERT INTO rcp_fiches (rcp_id, n_enreg, code, statut, score) VALUES ($1, $2, $3, 'confirme', 1)
        ON CONFLICT (rcp_id, n_enreg, code) DO UPDATE SET statut = 'confirme' WHERE rcp_fiches.statut = 'probable'`, [id, f.n_enreg, f.code])
      n.fiches_rattachees += r.rowCount ?? 0
      await db.query(`INSERT INTO rcp_dci (rcp_id, dci) VALUES ($1, $2) ON CONFLICT DO NOTHING`, [id, f.dci])
    }
  }
  return n
}
