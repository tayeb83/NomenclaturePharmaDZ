/**
 * DwaDZ — RCP publiés sur le portail de l'ANPP, rattachés aux fiches
 * (voir sql/26_rcp_anpp.sql et sql/27_rcp_faits.sql). Sans dépendance
 * serveur : testable seul.
 *
 * DwaDZ ne copie aucun RCP. On garde l'adresse du PDF sur rcp.anpp.dz (vérifiée
 * avant affichage) et, une fois relus, des faits courts avec leur rubrique et
 * leur page.
 */

import { buildMatchIndex, groupeDe, resolveCible, type MatchIndex, type MatchInput } from './rcp-match.ts'
export { buildMatchIndex, type MatchIndex, type MatchInput }
import { TYPES_CODABLES, type CodeCim11 } from './cim11.ts'

export const RCP_PORTAL_URL = 'https://rcp.anpp.dz/'
const RCP_HOST = 'rcp.anpp.dz'

export type Gravite = 'contre_indiquee' | 'deconseillee' | 'precaution' | 'a_prendre_en_compte' | 'non_precisee'
export type FaitType = 'indication' | 'dose' | 'interaction' | 'contre_indication' | 'grossesse' | 'conduite' | 'rein' | 'effet' | 'conseil'
export type Population = 'adulte' | 'enfant' | 'personne_agee' | 'non_precisee'
/** Feu de la carte « RCP en 30 s » (sql/43). */
export type Feu = 'vert' | 'orange' | 'rouge'
/** Fréquence des effets indésirables (rubrique 4.8, convention MedDRA). */
export type Frequence = 'tres_frequent' | 'frequent' | 'peu_frequent' | 'rare' | 'tres_rare' | 'indeterminee'
export type Portee = 'substance' | 'produit'
/** D'où vient un RCP de référence (sql/43). */
export type SourceType = 'ansm' | 'ema' | 'anpp' | 'laboratoire' | 'autre'

export const FAIT_TYPES: FaitType[] = ['indication', 'dose', 'interaction', 'contre_indication', 'grossesse', 'conduite', 'rein', 'effet', 'conseil']
export const FREQUENCES: Frequence[] = ['tres_frequent', 'frequent', 'peu_frequent', 'rare', 'tres_rare', 'indeterminee']
export const SOURCE_TYPES: SourceType[] = ['ansm', 'ema', 'anpp', 'laboratoire', 'autre']

export type RcpFait = {
  id: number
  type: FaitType
  section: string
  page: number
  libelle: string
  gravite: Gravite | null
  cible_type: 'dci' | 'classe' | null
  cible: string | null
  population: Population | null
  feu?: Feu | null
  frequence?: Frequence | null
  portee?: Portee
  /** sql/44 : fait épinglé dans « L'essentiel » ; libellé en arabe (vide : le français s'affiche). */
  epingle?: boolean
  libelle_ar?: string | null
  /** Interactions : DCI de la nomenclature correspondant à la cible, si elle existe (lien vers sa page). */
  dci_lien?: string | null
  /** Interactions : classe ATC reconnue pour une cible qui n'est pas une substance de la base. */
  classe_lien?: { code: string; label: string } | null
  /** Indications et contre-indications : codes CIM-11 validés (sql/50). */
  codes?: CodeCim11[]
}

export type RcpLink = {
  rcp_id: string
  nom_commercial: string
  pdf_url: string
  laboratoire_anpp: string | null
  version_texte: string | null
  statut: 'auto' | 'confirme'
  dosage: string | null
  /** anpp : portail rcp.anpp.dz ; reference : déposé dans l'admin (ANSM, EMA, laboratoire…). */
  origine?: 'anpp' | 'reference'
  source_type?: SourceType | null
  /** Page officielle du document, si l'admin l'a donnée. */
  source_url?: string | null
  /** fiche : rattaché à cette fiche ; dci : RCP de référence de la substance (autre produit, parfois autre pays). */
  rattachement?: 'fiche' | 'dci'
  /** Dernière relecture publiée. */
  relecture?: { par: string; le: string | null } | null
  /** Faits relus et publiés ; vide si l'interrupteur « faits » est coupé ou le document masqué. */
  faits: RcpFait[]
}

/** Seules les adresses https du portail officiel deviennent des liens. */
export function isOfficialRcpUrl(url: string | null | undefined): boolean {
  if (!url) return false
  try {
    const u = new URL(url)
    return u.protocol === 'https:' && u.hostname === RCP_HOST
  } catch {
    return false
  }
}

/** Adresse https sans identifiants : seule forme acceptée pour un RCP de référence (saisi dans l'admin). */
export function isSafeHttpsUrl(url: string | null | undefined): boolean {
  if (!url) return false
  try {
    const u = new URL(url)
    return u.protocol === 'https:' && !u.username && !u.password && u.hostname.includes('.')
  } catch {
    return false
  }
}

/**
 * Hébergeurs de COPIES (Vercel Blob, partages de fichiers) : un RCP n'y est jamais
 * pointé. Une copie se fige à sa date de dépôt, alors que le lien de l'éditeur
 * (ANSM, EMA, ANPP, laboratoire) suit toujours la version en vigueur.
 */
const HEBERGEURS_DE_COPIES = [
  'vercel-storage.com', 'vercel.app', 'drive.google.com', 'docs.google.com', 'googleusercontent.com',
  'dropbox.com', 'dropboxusercontent.com', 'onedrive.live.com', '1drv.ms', 'sharepoint.com',
  'wetransfer.com', 'we.tl', 'mediafire.com', 'box.com',
]

/** L'adresse désigne-t-elle une copie hébergée (et non le document de l'éditeur) ? */
export function isHostedCopyUrl(url: string | null | undefined): boolean {
  if (!url) return false
  try {
    const h = new URL(url).hostname.toLowerCase()
    return HEBERGEURS_DE_COPIES.some(d => h === d || h.endsWith(`.${d}`))
  } catch {
    return false
  }
}

/** Lien d'un RCP de référence : https, sans identifiants, chez l'éditeur (jamais une copie hébergée). */
export function isOfficialReferenceUrl(url: string | null | undefined): boolean {
  return isSafeHttpsUrl(url) && !isHostedCopyUrl(url)
}

/** Le document peut-il devenir un lien ? ANPP : le portail seulement ; référence : le site de l'éditeur. */
export function isDisplayableRcp(d: { pdf_url: string; origine?: string | null }): boolean {
  return d.origine === 'reference' ? isOfficialReferenceUrl(d.pdf_url) : isOfficialRcpUrl(d.pdf_url)
}

/**
 * Lien vers une page précise du PDF (les lecteurs PDF des navigateurs comprennent #page=).
 * Une adresse qui porte déjà une ancre (BDPM : « …/extrait#tab-rcp ») est une page web : on la garde telle quelle.
 */
export function pdfPageUrl(pdfUrl: string, page: number): string {
  return Number.isInteger(page) && page > 0 && !pdfUrl.includes('#') ? `${pdfUrl}#page=${page}` : pdfUrl
}

const GRAVITE_RANK: Record<Gravite, number> = {
  contre_indiquee: 0, deconseillee: 1, precaution: 2, a_prendre_en_compte: 3, non_precisee: 4,
}
const POPULATION_RANK: Record<Population, number> = { adulte: 0, enfant: 1, personne_agee: 2, non_precisee: 3 }

const TYPE_RANK: Record<FaitType, number> = { indication: -1, dose: 0, rein: 1, contre_indication: 2, grossesse: 3, conduite: 4, interaction: 5, effet: 6, conseil: 7 }
const FREQUENCE_RANK: Record<Frequence, number> = { tres_frequent: 0, frequent: 1, peu_frequent: 2, rare: 3, tres_rare: 4, indeterminee: 5 }

export function sortFaits(faits: RcpFait[]): RcpFait[] {
  return [...faits].sort((a, b) => {
    if (a.type !== b.type) return TYPE_RANK[a.type] - TYPE_RANK[b.type]
    if (a.type === 'dose') {
      const pa = POPULATION_RANK[a.population ?? 'non_precisee'], pb = POPULATION_RANK[b.population ?? 'non_precisee']
      return pa - pb || a.page - b.page || a.id - b.id // ordre du RCP
    }
    if (a.type === 'indication' || a.type === 'contre_indication' || a.type === 'conseil' || a.type === 'rein' || a.type === 'conduite') return a.id - b.id // ordre du RCP
    if (a.type === 'grossesse') return Number(estAllaitement(a)) - Number(estAllaitement(b)) || a.id - b.id
    if (a.type === 'effet') {
      return FREQUENCE_RANK[a.frequence ?? 'indeterminee'] - FREQUENCE_RANK[b.frequence ?? 'indeterminee'] || a.id - b.id
    }
    const ga = GRAVITE_RANK[a.gravite ?? 'non_precisee'], gb = GRAVITE_RANK[b.gravite ?? 'non_precisee']
    return ga - gb || a.libelle.localeCompare(b.libelle, 'fr')
  })
}

/**
 * RCP à afficher pour une fiche : rattachements sûrs seulement (auto, ou validés à
 * la main), hors documents retirés. Les « probable » attendent une validation.
 * La clé est (n_enreg, code), comme medicament_ppa : elle survit aux ré-imports.
 */
export const RCP_FOR_FICHE_SQL = `
  SELECT d.rcp_id, d.nom_commercial, d.pdf_url, d.laboratoire_anpp, d.version_texte, f.statut, f.dosage
  FROM rcp_fiches f
  JOIN rcp_documents d USING (rcp_id)
  WHERE f.n_enreg = $1 AND f.code = $2
    AND f.statut IN ('auto', 'confirme')
    AND NOT d.retire
  ORDER BY (f.statut = 'confirme') DESC, d.nom_commercial, d.pdf_url
`

/** Même requête avec le masquage des faits par document (sql/27). */
export const RCP_FOR_FICHE_SQL_V2 = RCP_FOR_FICHE_SQL.replace(
  'd.version_texte, f.statut, f.dosage',
  'd.version_texte, f.statut, f.dosage, d.faits_masques',
)

/** Même requête avec l'origine du document (sql/43) : l'ANPP passe avant les RCP de référence. */
export const RCP_FOR_FICHE_SQL_V3 = RCP_FOR_FICHE_SQL_V2
  .replace('f.dosage, d.faits_masques', `f.dosage, d.faits_masques, d.origine, d.source_type, d.source_url`)
  .replace('ORDER BY (f.statut', `ORDER BY (d.origine = 'anpp') DESC, (f.statut`)

/**
 * RCP de référence d'une substance (sql/43), pour les fiches sans RCP rattaché.
 * Un document rattaché à des fiches précises (portée restreinte) n'apparaît pas ici.
 */
export const RCP_REFERENCE_DCI_SQL = `
  SELECT d.rcp_id, d.nom_commercial, d.pdf_url, d.laboratoire_anpp, d.version_texte, 'confirme' AS statut, NULL AS dosage,
         d.faits_masques, d.origine, d.source_type, d.source_url
  FROM rcp_dci rd
  JOIN rcp_documents d USING (rcp_id)
  WHERE rd.dci = $1 AND d.origine = 'reference' AND NOT d.retire
    AND NOT EXISTS (SELECT 1 FROM rcp_fiches x WHERE x.rcp_id = d.rcp_id AND x.statut IN ('auto', 'confirme'))
  ORDER BY d.updated_at DESC, d.nom_commercial
`

export const RCP_FAITS_SQL = `
  SELECT id, rcp_id, type, section, page, libelle, gravite, cible_type, cible, population
  FROM rcp_faits
  WHERE rcp_id = ANY($1::uuid[]) AND status = 'publie'
`

/** Faits publiés avec leur relecture et, après sql/43, feu, fréquence et portée. */
export function faitsSql(ref: boolean, carte = false): string {
  return RCP_FAITS_SQL.replace(
    'cible, population',
    `cible, population, reviewed_by, reviewed_at${ref ? ', feu, frequence, portee' : ''}${carte ? ', epingle, libelle_ar' : ''}`,
  )
}

export type QueryFn = <T>(sql: string, params?: unknown[]) => Promise<T[]>

export type Reglages = { liens: boolean; faits: boolean }

/**
 * Interrupteurs d'urgence (sql/27). Table absente : liens actifs comme avant, faits éteints.
 * `reference` : sql/43 appliqué (RCP de référence, feux, portée).
 */
export async function fetchReglages(run: QueryFn): Promise<Reglages & { tablesFaits: boolean; reference: boolean; carte: boolean }> {
  const [t] = await run<{ ok: boolean; ref: boolean; carte: boolean }>(
    `SELECT to_regclass('public.rcp_reglages') IS NOT NULL AND to_regclass('public.rcp_faits') IS NOT NULL AS ok,
            EXISTS (SELECT 1 FROM information_schema.columns
                    WHERE table_schema = current_schema() AND table_name = 'rcp_faits' AND column_name = 'portee') AS ref,
            EXISTS (SELECT 1 FROM information_schema.columns
                    WHERE table_schema = current_schema() AND table_name = 'rcp_faits' AND column_name = 'libelle_ar') AS carte`
  )
  if (!t?.ok) return { liens: true, faits: false, tablesFaits: false, reference: false, carte: false }
  const rows = await run<{ cle: string; actif: boolean }>(`SELECT cle, actif FROM rcp_reglages`)
  const get = (k: string) => rows.find(r => r.cle === k)?.actif ?? true
  return { liens: get('liens'), faits: get('faits'), tablesFaits: true, reference: !!t.ref, carte: !!t.carte }
}

/** Clé de substance commune à rcp_dci, dci_monographies… : UPPER(btrim(dci)). */
export const cleDci = (dci: string | null | undefined) => (dci ?? '').trim().toUpperCase()

type DocRow = Omit<RcpLink, 'faits'> & { faits_masques?: boolean }
type FaitRow = RcpFait & { rcp_id: string; reviewed_by?: string | null; reviewed_at?: string | Date | null }

/** Codes CIM-11 validés de faits publiés ; un code retiré par l'OMS n'est plus affiché. */
export const FAIT_CODES_SQL = `
  SELECT fc.fait_id, c.code, c.titre_fr, c.titre_ar, c.uri, c.version, fc.relation
  FROM rcp_fait_codes fc JOIN cim11_codes c USING (code)
  WHERE fc.fait_id = ANY($1::bigint[]) AND fc.statut = 'valide' AND NOT c.retire
  ORDER BY fc.created_at, c.code
`

/** Ajoute aux documents leurs faits publiés (et la dernière relecture), selon les interrupteurs. */
async function avecFaits(run: QueryFn, docs: DocRow[], reglages: Reglages & { reference: boolean; carte: boolean }): Promise<RcpLink[]> {
  const byRcp = new Map<string, FaitRow[]>()
  const showFaits = reglages.faits ? docs.filter(d => !d.faits_masques).map(d => d.rcp_id) : []
  if (showFaits.length) {
    for (const f of await run<FaitRow>(faitsSql(reglages.reference, reglages.carte), [showFaits])) {
      byRcp.set(f.rcp_id, [...(byRcp.get(f.rcp_id) ?? []), f])
    }
    const codables = [...byRcp.values()].flat().filter(f => TYPES_CODABLES.includes(f.type))
    if (codables.length) {
      const codes = await siTableExiste(run<CodeCim11 & { fait_id: string }>(FAIT_CODES_SQL, [codables.map(f => f.id)]))
      for (const { fait_id, ...c } of codes) {
        const f = codables.find(x => String(x.id) === String(fait_id))
        if (f) f.codes = [...(f.codes ?? []), c]
      }
    }
  }
  return docs.map(({ faits_masques: _m, ...d }) => {
    // portée « produit » (excipients, conservation…) : seulement sur les fiches rattachées au document
    const rows = (byRcp.get(d.rcp_id) ?? []).filter(f => d.rattachement !== 'dci' || (f.portee ?? 'substance') === 'substance')
    let relecture: RcpLink['relecture'] = null
    for (const f of rows) {
      if (!f.reviewed_by) continue
      const le = f.reviewed_at ? new Date(f.reviewed_at).toISOString().slice(0, 10) : null
      if (!relecture || (le && (!relecture.le || le > relecture.le))) relecture = { par: f.reviewed_by, le }
    }
    const faits = rows.map(({ rcp_id: _r, reviewed_by: _b, reviewed_at: _a, ...f }) => ({ ...f, page: Number(f.page) }))
    return { ...d, relecture, faits: sortFaits(faits) }
  })
}

/**
 * RCP d'une fiche : ceux qui lui sont rattachés (ANPP, ou référence à portée restreinte) ;
 * à défaut, et si la DCI est donnée, les RCP de référence de sa substance.
 */
export async function fetchRcpForFiche(
  run: QueryFn,
  nEnreg: string | null,
  code: string | null,
  dci?: string | null,
): Promise<RcpLink[]> {
  if (!nEnreg) return []
  const reglages = await fetchReglages(run)
  if (!reglages.liens) return []

  const sql = reglages.reference ? RCP_FOR_FICHE_SQL_V3 : reglages.tablesFaits ? RCP_FOR_FICHE_SQL_V2 : RCP_FOR_FICHE_SQL
  let docs: DocRow[] = (await run<DocRow>(sql, [nEnreg, (code ?? '').trim()]))
    .map(d => ({ ...d, origine: d.origine ?? 'anpp', rattachement: 'fiche' as const }))
    .filter(isDisplayableRcp)
  if (!docs.length && reglages.reference && cleDci(dci)) {
    docs = (await run<DocRow>(RCP_REFERENCE_DCI_SQL, [cleDci(dci)]))
      .map(d => ({ ...d, rattachement: 'dci' as const }))
      .filter(isDisplayableRcp)
  }
  return avecFaits(run, docs, reglages)
}

/** RCP de l'ANPP rattachés à au moins un médicament de la substance (clé cleDci). */
export const RCP_ANPP_DCI_SQL = `
  SELECT DISTINCT d.rcp_id, d.nom_commercial, d.pdf_url, d.laboratoire_anpp, d.version_texte
  FROM rcp_documents d
  JOIN rcp_fiches f USING (rcp_id)
  JOIN enregistrements e ON e.n_enreg = f.n_enreg AND COALESCE(TRIM(e.code), '') = f.code
  WHERE UPPER(TRIM(e.dci)) = $1 AND f.statut IN ('auto', 'confirme') AND NOT d.retire
  ORDER BY d.nom_commercial, d.pdf_url
`

export type RcpLien = Pick<RcpLink, 'rcp_id' | 'nom_commercial' | 'pdf_url' | 'laboratoire_anpp' | 'version_texte'>
export type RcpDci = { reference: RcpLink[]; anpp: RcpLien[] }

/**
 * RCP d'une substance, pour sa page. Les faits ne viennent que des RCP de référence, déposés pour toute la
 * substance et relus comme tels. Un RCP de l'ANPP décrit un produit, et la colonne `portee` y vaut « substance »
 * par défaut sans que personne l'ait décidé : on ne donne donc que son lien, jamais ses faits.
 */
export async function fetchRcpForDci(run: QueryFn, dci: string | null | undefined): Promise<RcpDci> {
  const key = cleDci(dci)
  const reglages = await fetchReglages(run)
  if (!key || !reglages.liens) return { reference: [], anpp: [] }
  const anppSql = reglages.reference ? RCP_ANPP_DCI_SQL.replace('NOT d.retire', `NOT d.retire AND d.origine = 'anpp'`) : RCP_ANPP_DCI_SQL
  const [docs, liens] = await Promise.all([
    reglages.reference ? run<DocRow>(RCP_REFERENCE_DCI_SQL, [key]) : Promise.resolve([]),
    run<RcpLien>(anppSql, [key]),
  ])
  return {
    reference: await avecFaits(run, docs.map(d => ({ ...d, rattachement: 'dci' as const })).filter(isDisplayableRcp), reglages),
    anpp: liens.filter(l => isDisplayableRcp({ ...l, origine: 'anpp' })),
  }
}

// ─── Feux : grossesse, allaitement, conduite, rein ──────────────────────────

export type FeuCle = 'grossesse' | 'allaitement' | 'conduite' | 'rein'
export const FEU_CLES: FeuCle[] = ['grossesse', 'allaitement', 'conduite', 'rein']
/**
 * feu null : information présente mais sans niveau (affichée en gris).
 * suite : les autres faits du thème, du plus au moins sévère (« 1er trimestre : déconseillé »
 * à côté de « 3e trimestre : contre-indiqué ») ; autres : leur nombre.
 */
export type FeuItem = { cle: FeuCle; feu: Feu | null; fait: RcpFait; autres: number; suite: RcpFait[] }

const fold = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()

/** Un fait « grossesse » concerne l'allaitement quand son libellé commence par « Allaitement ». */
export function estAllaitement(f: Pick<RcpFait, 'libelle'>): boolean {
  return fold(f.libelle).trimStart().startsWith('allaitement')
}

/** « Grossesse : relais insuline » → « relais insuline » ; « Grossesse » → null. */
export function precisionDe(f: Pick<RcpFait, 'libelle'>): string | null {
  const i = f.libelle.indexOf(':')
  const p = i >= 0 ? f.libelle.slice(i + 1).trim() : ''
  return p || null
}

/** Faits importés sans feu : la gravité en tient lieu (contre-indiqué rouge ; déconseillé, précaution orange). */
export function feuDe(f: Pick<RcpFait, 'feu' | 'gravite'>): Feu | null {
  if (f.feu) return f.feu
  if (f.gravite === 'contre_indiquee') return 'rouge'
  if (f.gravite === 'deconseillee' || f.gravite === 'precaution') return 'orange'
  return null
}

const FEU_RANK = (f: Feu | null) => (f === 'rouge' ? 0 : f === 'orange' ? 1 : f === 'vert' ? 2 : 3)

function cleDe(f: RcpFait): FeuCle | null {
  if (f.type === 'grossesse') return estAllaitement(f) ? 'allaitement' : 'grossesse'
  if (f.type === 'conduite' || f.type === 'rein') return f.type
  return null
}

/** Un feu par thème, le plus sévère des faits publiés ; `suite` porte les autres faits du thème. */
export function feuxDe(faits: RcpFait[]): FeuItem[] {
  const out: FeuItem[] = []
  for (const cle of FEU_CLES) {
    const list = faits.filter(f => cleDe(f) === cle)
    if (!list.length) continue
    const [fait, ...suite] = [...list].sort((a, b) => FEU_RANK(feuDe(a)) - FEU_RANK(feuDe(b)) || a.id - b.id)
    out.push({ cle, feu: feuDe(fait), fait, autres: suite.length, suite })
  }
  return out
}

// ─── Pastilles des résultats de recherche ───────────────────────────────────

export type RcpBadge = { origine: 'anpp' | 'reference'; feux: { cle: FeuCle; feu: Feu | null }[] }

/**
 * Pastilles RCP pour des lignes de la table enregistrements (par id) : RCP rattaché à la
 * fiche, sinon RCP de référence de la substance ; feux tirés des faits publiés.
 * Une seule requête par recherche, plus une pour les faits.
 */
export async function fetchRcpBadges(run: QueryFn, ids: number[]): Promise<Record<number, RcpBadge>> {
  const clean = [...new Set(ids.filter(n => Number.isInteger(n) && n > 0))].slice(0, 200)
  if (!clean.length) return {}
  const reglages = await fetchReglages(run)
  if (!reglages.liens) return {}
  const ref = reglages.reference
  const rows = await run<{ id: number; rcp_id: string; pdf_url: string; origine: string; rattachement: 'fiche' | 'dci'; faits_masques: boolean }>(`
    WITH e AS (
      SELECT id, n_enreg, COALESCE(btrim(code), '') AS code, UPPER(btrim(dci)) AS dci
      FROM enregistrements WHERE id = ANY($1::int[])
    ), fiche AS (
      SELECT e.id, f.rcp_id FROM e
      JOIN rcp_fiches f ON f.n_enreg = e.n_enreg AND f.code = e.code AND f.statut IN ('auto', 'confirme')
    )
    SELECT l.id, l.rcp_id, d.pdf_url, ${ref ? 'd.origine' : `'anpp' AS origine`}, l.rattachement,
           ${reglages.tablesFaits ? 'd.faits_masques' : 'FALSE AS faits_masques'}
    FROM (
      SELECT id, rcp_id, 'fiche' AS rattachement FROM fiche
      ${ref ? `UNION ALL
      SELECT e.id, rd.rcp_id, 'dci' FROM e
      JOIN rcp_dci rd ON rd.dci = e.dci
      JOIN rcp_documents dd ON dd.rcp_id = rd.rcp_id AND dd.origine = 'reference'
      WHERE e.id NOT IN (SELECT id FROM fiche)
        AND NOT EXISTS (SELECT 1 FROM rcp_fiches x WHERE x.rcp_id = rd.rcp_id AND x.statut IN ('auto', 'confirme'))` : ''}
    ) l
    JOIN rcp_documents d ON d.rcp_id = l.rcp_id
    WHERE NOT d.retire`, [clean])
  const docs = rows.filter(isDisplayableRcp)
  if (!docs.length) return {}

  const faitsParDoc = new Map<string, RcpFait[]>()
  const avec = reglages.faits && reglages.tablesFaits ? [...new Set(docs.filter(d => !d.faits_masques).map(d => d.rcp_id))] : []
  if (avec.length) {
    const faits = await run<RcpFait & { rcp_id: string }>(
      `SELECT id, rcp_id, type, libelle, gravite${ref ? ', feu, portee' : ''} FROM rcp_faits
       WHERE rcp_id = ANY($1::uuid[]) AND status = 'publie' AND type IN ('grossesse', 'conduite', 'rein')`, [avec])
    for (const f of faits) faitsParDoc.set(f.rcp_id, [...(faitsParDoc.get(f.rcp_id) ?? []), f])
  }

  const out: Record<number, RcpBadge> = {}
  for (const id of clean) {
    const mine = docs.filter(d => d.id === id)
    if (!mine.length) continue
    // l'ANPP d'abord, comme sur la fiche
    const doc = mine.find(d => d.origine === 'anpp') ?? mine[0]
    const faits = (faitsParDoc.get(doc.rcp_id) ?? []).filter(f => doc.rattachement !== 'dci' || (f.portee ?? 'substance') === 'substance')
    out[id] = { origine: doc.origine === 'reference' ? 'reference' : 'anpp', feux: feuxDe(faits).map(({ cle, feu }) => ({ cle, feu })) }
  }
  return out
}


/**
 * Table pas encore créée (migration non appliquée) : liste vide. Toute autre erreur (connexion,
 * délai dépassé…) remonte, pour qu'un résultat vide ne soit jamais mis en cache à sa place.
 */
async function siTableExiste<T>(lignes: Promise<T[]>): Promise<T[]> {
  try {
    return await lignes
  } catch (err) {
    if ((err as { code?: string })?.code === '42P01') return []
    throw err
  }
}

/** Données du rapprochement : DCI de la nomenclature (avec leur nombre de fiches) et classes ATC. */
export async function loadMatchIndex(run: QueryFn): Promise<MatchIndex> {
  const dcis = await siTableExiste(run<{ dci: string; n: number }>(
    `SELECT btrim(dci) AS dci, COUNT(*)::int AS n FROM enregistrements WHERE dci IS NOT NULL AND btrim(dci) <> '' GROUP BY btrim(dci)`,
  ))
  const atc = await siTableExiste(run<MatchInput['atc'][number]>(
    `SELECT code, niveau, label_fr, label_en FROM atc_codes WHERE niveau BETWEEN 2 AND 4`,
  ))
  return buildMatchIndex({ dcis, atc })
}

/**
 * Pour chaque interaction citée, retrouve la DCI de la nomenclature (accents, pluriel, sels,
 * synonymes usuels) ou, à défaut, la classe ATC. Les liens permettent la navigation dans les deux sens.
 */
export function resolveDciLiens(rcps: RcpLink[], index: MatchIndex): RcpLink[] {
  return rcps.map(r => ({
    ...r,
    faits: (r.faits ?? []).map(f => {
      if (f.type !== 'interaction') return f
      const c = resolveCible(index, f)
      return { ...f, dci_lien: c.dci, classe_lien: c.classe }
    }),
  }))
}

export type InteractionEntrante = {
  id: number
  rcp_id: string
  section: string
  page: number
  gravite: Gravite | null
  /** Médicament dont le RCP cite la substance. */
  nom_commercial: string
  laboratoire_anpp: string | null
  pdf_url: string
  /** Substance de ce médicament (DCI de la nomenclature, majuscules). */
  source_dci: string
  /** Renseigné quand le RCP cite la classe de la substance, pas la substance elle-même. */
  via_classe?: string | null
}

/** Interactions publiées, avec le médicament et la substance qui les citent. */
export const RCP_INTERACTIONS_PUBLIEES_SQL = `
  SELECT f.id, f.rcp_id, f.section, f.page, f.gravite, f.libelle, f.cible_type, f.cible,
         d.nom_commercial, d.laboratoire_anpp, d.pdf_url, rd.dci AS source_dci
  FROM rcp_faits f
  JOIN rcp_documents d USING (rcp_id)
  JOIN rcp_dci rd USING (rcp_id)
  WHERE f.type = 'interaction' AND f.status = 'publie' AND NOT d.retire AND NOT d.faits_masques
  LIMIT 20000
`

/**
 * Interactions citées par les RCP d'AUTRES substances et qui visent celle-ci, même si elle n'a
 * elle-même aucun RCP : directement, ou par sa classe ATC (« Tétracyclines » pour la doxycycline).
 */
export async function fetchInteractionsVers(run: QueryFn, dci: string, index: MatchIndex): Promise<InteractionEntrante[]> {
  const reglages = await fetchReglages(run)
  if (!reglages.liens || !reglages.faits || !reglages.tablesFaits) return []
  const cle = dci.trim().toUpperCase()
  const groupe = groupeDe(cle)
  const codes = (await siTableExiste(run<{ code_atc: string }>(
    `SELECT code_atc FROM dci_atc_mapping WHERE UPPER(btrim(dci)) = $1`, [cle],
  ))).map(r => r.code_atc)

  type Row = InteractionEntrante & { libelle: string; cible_type: 'dci' | 'classe' | null; cible: string | null }
  const out: InteractionEntrante[] = []
  for (const r of await run<Row>(RCP_INTERACTIONS_PUBLIEES_SQL)) {
    if (!isOfficialRcpUrl(r.pdf_url)) continue
    if (groupeDe(r.source_dci) === groupe) continue // la substance elle-même
    const c = resolveCible(index, r)
    let via: string | null = null
    if (c.dci && groupeDe(c.dci) === groupe) via = null
    else if (!c.dci && c.classe && codes.some(code => code.startsWith(c.classe!.code))) via = c.classe.label
    else continue
    const { libelle: _l, cible_type: _t, cible: _c, ...rest } = r
    out.push({ ...rest, page: Number(r.page), via_classe: via })
  }
  return out.sort((a, b) => a.source_dci.localeCompare(b.source_dci, 'fr') || a.page - b.page).slice(0, 200)
}

// ─── Carte « l'essentiel + sections repliées » (sql/44) ─────────────────────

/** Libellé dans la langue d'affichage : l'arabe s'il a été traduit, sinon le français. */
export function libelleDe(f: Pick<RcpFait, 'libelle' | 'libelle_ar'>, lang: 'fr' | 'ar'): string {
  return lang === 'ar' && f.libelle_ar?.trim() ? f.libelle_ar.trim() : f.libelle
}

/**
 * Clé de comparaison : accents, casse et ponctuation ignorés ; « formes sévères d'X »
 * devient « X sévère » (sans jamais confondre une forme sévère et une forme simple).
 */
export function cleLibelle(libelle: string): string {
  return libelle.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/^\s*formes? (?:severes?|graves?) d['’ ]\s*(.+)$/, '$1 severe')
    .replace(/\b(?:severe|grave)s?\b/g, 'severe')
    .replace(/[^a-z0-9<>≤≥]+/g, ' ').trim()
}

/**
 * Doublons écartés : même type, même population et même libellé une fois normalisé
 * (« Hépatite aiguë » cité en 4.3 par deux extractions). Le premier fait, dans l'ordre
 * de tri, est gardé ; un fait épinglé passe avant son double.
 */
export function sansDoublons(faits: RcpFait[]): RcpFait[] {
  const vus = new Map<string, number>()
  const out: RcpFait[] = []
  for (const f of faits) {
    const k = `${f.type}|${f.population ?? ''}|${cleLibelle(f.libelle)}`
    const i = vus.get(k)
    if (i === undefined) { vus.set(k, out.length); out.push(f) }
    else if (f.epingle && !out[i].epingle) out[i] = f
  }
  return out
}

/** `reste` : faits du même type publiés mais absents de l'encadré ; affiché « + n autres », jamais passé sous silence. */
export type LigneEssentiel = { type: FaitType; faits: RcpFait[]; reste: number }

const ESSENTIEL_ORDRE: FaitType[] = ['dose', 'contre_indication', 'interaction', 'rein', 'grossesse', 'conduite', 'effet', 'conseil']
/** Types dont la suite est annoncée ; les autres ont leur propre bloc toujours visible (feux, conseils) ou ne bloquent pas l'emploi. */
const ESSENTIEL_AVEC_RESTE: FaitType[] = ['dose', 'contre_indication', 'interaction']

const estGrave = (f: RcpFait) => f.type === 'interaction' && (f.gravite === 'contre_indiquee' || f.gravite === 'deconseillee')

/**
 * Lignes de l'encadré « L'essentiel ». Faits épinglés s'il y en a (tous) ; sinon, choix
 * automatique : doses maximales (ou la première de chaque population), contre-indications,
 * interactions contre-indiquées ou déconseillées, premier conseil. Une ligne par type,
 * sauf doses et conseils (une par fait). Les indications n'y figurent jamais : elles ont
 * leur propre bloc, toujours visible en tête de carte.
 */
export function lignesEssentiel(tous: RcpFait[]): LigneEssentiel[] {
  const faits = tous.filter(f => f.type !== 'indication')
  const epingles = faits.filter(f => f.epingle)
  const choisis: RcpFait[] = []
  if (epingles.length) {
    choisis.push(...epingles)
  } else {
    const doses = faits.filter(f => f.type === 'dose')
    const max = doses.filter(f => /\bmax/i.test(f.libelle))
    const parPop = new Map<Population, RcpFait>()
    for (const f of doses) {
      const p = f.population ?? 'non_precisee'
      if (!parPop.has(p)) parPop.set(p, f)
    }
    choisis.push(...(max.length ? max.slice(0, 2) : parPop.values()))
    choisis.push(...faits.filter(f => f.type === 'contre_indication').slice(0, 3))
    choisis.push(...faits.filter(estGrave).slice(0, 3))
    choisis.push(...faits.filter(f => f.type === 'conseil').slice(0, 1))
  }
  const lignes: LigneEssentiel[] = []
  for (const type of ESSENTIEL_ORDRE) {
    const list = choisis.filter(f => f.type === type)
    if (!list.length) continue
    // interactions : seules celles contre-indiquées ou déconseillées comptent dans la suite
    const reste = ESSENTIEL_AVEC_RESTE.includes(type)
      ? faits.filter(f => f.type === type && (type !== 'interaction' || estGrave(f)) && !list.includes(f)).length
      : 0
    // pour les doses, une ligne par fait : une phrase chacune ; ailleurs une ligne par type
    if (type === 'dose' || type === 'conseil') list.forEach((f, i) => lignes.push({ type, faits: [f], reste: i === list.length - 1 ? reste : 0 }))
    else lignes.push({ type, faits: list, reste })
  }
  return lignes
}

/**
 * Faits que l'application mobile doit montrer : elle affiche les faits `epingle`, ou à défaut les
 * six premiers (donc surtout des doses). Sans épinglage dans l'admin, on choisit pour elle :
 * l'essentiel, plus toutes les contre-indications, les interactions graves et les feux rouges ou orange.
 * Les indications sont toujours montrées, comme sur la fiche du site.
 */
export function idsEssentielMobile(faits: RcpFait[]): Set<number> {
  const uniques = sansDoublons(faits)
  const ids = new Set(uniques.filter(f => f.type === 'indication').map(f => f.id))
  const epingles = uniques.filter(f => f.epingle && f.type !== 'indication')
  if (epingles.length) {
    epingles.forEach(f => ids.add(f.id))
    return ids
  }
  lignesEssentiel(uniques).forEach(l => l.faits.forEach(f => ids.add(f.id)))
  for (const f of uniques) {
    const feu = cleDe(f) ? feuDe(f) : null
    if (f.type === 'contre_indication' || estGrave(f) || feu === 'rouge' || feu === 'orange') ids.add(f.id)
  }
  return ids
}

/**
 * Ce que l'on peut dire des fréquences sans ouvrir la section des effets indésirables :
 * « frequents » s'il y en a, « non_precisee » dès qu'une fréquence manque, « peu_frequents »
 * seulement quand toutes sont connues et qu'aucune n'est fréquente.
 */
export function bilanFrequences(effets: Pick<RcpFait, 'frequence'>[]): 'frequents' | 'non_precisee' | 'peu_frequents' {
  if (effets.some(f => f.frequence === 'tres_frequent' || f.frequence === 'frequent')) return 'frequents'
  if (effets.some(f => !f.frequence || f.frequence === 'indeterminee')) return 'non_precisee'
  return 'peu_frequents'
}
