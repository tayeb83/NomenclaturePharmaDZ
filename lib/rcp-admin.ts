/**
 * DwaDZ — administration des RCP : interrupteurs d'urgence, masquage par
 * document ou par laboratoire, relecture des faits (sql/26, sql/27).
 */

import { randomUUID } from 'node:crypto'
import { getPool, query, queryOne } from './db.ts'
import type { FaitType } from './rcp-core.ts'
import { RcpSaisieError, analyserImportIa, analyserTraductionsAr, cleFaitManuel, indicationsSeules, libelleAr, validerFait, validerLiens, validerRattachement, validerReference, type FaitSaisie, type ImportErreur } from './rcp-reference.ts'

export type AdminReglages = { liens: boolean; faits: boolean }

export type AdminDocument = {
  rcp_id: string
  nom_commercial: string
  laboratoire_anpp: string | null
  pdf_url: string
  version_texte: string | null
  retire: boolean
  faits_masques: boolean
  nb_brouillon: number
  nb_publie: number
  nb_rejete: number
  nb_fiches: number
  /** sql/43 : anpp ou reference ; source, page officielle et substances d'un RCP de référence. */
  origine: 'anpp' | 'reference'
  source_type: string | null
  source_url: string | null
  dcis: string[]
}

export type AdminFait = {
  id: number
  type: FaitType
  section: string
  page: number
  libelle: string
  gravite: string | null
  population: string | null
  cible_type: string | null
  cible: string | null
  contexte: string | null
  feu: string | null
  frequence: string | null
  portee: string
  /** sql/44 */
  epingle: boolean
  libelle_ar: string | null
  /** importé par un script d'extraction automatique (clé qui ne commence pas par « manuel| ») */
  auto: boolean
  status: 'brouillon' | 'publie' | 'rejete'
  reviewed_by: string | null
  reviewed_at: string | null
}

export const FAIT_STATUSES = ['brouillon', 'publie', 'rejete'] as const
export type FaitStatus = (typeof FAIT_STATUSES)[number]

export type TablesState = { liens: boolean; faits: boolean; reference: boolean; carte: boolean; /** sql/49 */ indications: boolean; /** sql/50 appliqué et CIM-11 importée */ cim11: boolean }

export async function tablesState(): Promise<TablesState> {
  const row = await queryOne<TablesState>(
    `SELECT to_regclass('public.rcp_documents') IS NOT NULL AS liens,
            to_regclass('public.rcp_faits') IS NOT NULL AND to_regclass('public.rcp_reglages') IS NOT NULL AS faits,
            EXISTS (SELECT 1 FROM information_schema.columns
                    WHERE table_schema = current_schema() AND table_name = 'rcp_faits' AND column_name = 'portee') AS reference,
            EXISTS (SELECT 1 FROM information_schema.columns
                    WHERE table_schema = current_schema() AND table_name = 'rcp_faits' AND column_name = 'libelle_ar') AS carte,
            EXISTS (SELECT 1 FROM pg_constraint
                    WHERE conname = 'rcp_faits_type_check' AND conrelid = to_regclass('public.rcp_faits')
                      AND pg_get_constraintdef(oid) LIKE '%''indication''%') AS indications`
  )
  if (!row) return { liens: false, faits: false, reference: false, carte: false, indications: false, cim11: false }
  const cim11 = await query('SELECT 1 FROM cim11_codes LIMIT 1').then(r => r.length > 0, (err: any) => {
    if (err?.code === '42P01') return false
    throw err
  })
  return { ...row, cim11 }
}

export async function getReglagesAdmin(): Promise<AdminReglages> {
  const rows = await query<{ cle: string; actif: boolean }>(`SELECT cle, actif FROM rcp_reglages`)
  const get = (k: string) => rows.find(r => r.cle === k)?.actif ?? true
  return { liens: get('liens'), faits: get('faits') }
}

export async function setReglage(cle: 'liens' | 'faits', actif: boolean): Promise<void> {
  await query(
    `INSERT INTO rcp_reglages (cle, actif) VALUES ($1, $2)
     ON CONFLICT (cle) DO UPDATE SET actif = EXCLUDED.actif, updated_at = NOW()`,
    [cle, actif]
  )
}

export function listDocuments(withFaits: boolean, reference = false): Promise<AdminDocument[]> {
  const ref = reference
    ? `d.origine, d.source_type, d.source_url,
       COALESCE((SELECT array_agg(rd.dci ORDER BY rd.dci) FROM rcp_dci rd WHERE rd.rcp_id = d.rcp_id), '{}') AS dcis`
    : `'anpp' AS origine, NULL AS source_type, NULL AS source_url, '{}'::text[] AS dcis`
  const order = `ORDER BY ${reference ? `(d.origine = 'reference') DESC, ` : ''}d.laboratoire_anpp NULLS LAST, d.nom_commercial`
  if (!withFaits) {
    return query<AdminDocument>(
      `SELECT d.rcp_id, d.nom_commercial, d.laboratoire_anpp, d.pdf_url, d.version_texte, d.retire, FALSE AS faits_masques,
              0 AS nb_brouillon, 0 AS nb_publie, 0 AS nb_rejete,
              (SELECT COUNT(*)::INT FROM rcp_fiches x WHERE x.rcp_id = d.rcp_id) AS nb_fiches, ${ref}
       FROM rcp_documents d ${order}`
    )
  }
  return query<AdminDocument>(
    `SELECT d.rcp_id, d.nom_commercial, d.laboratoire_anpp, d.pdf_url, d.version_texte, d.retire, d.faits_masques,
            COUNT(f.id) FILTER (WHERE f.status = 'brouillon')::INT AS nb_brouillon,
            COUNT(f.id) FILTER (WHERE f.status = 'publie')::INT AS nb_publie,
            COUNT(f.id) FILTER (WHERE f.status = 'rejete')::INT AS nb_rejete,
            (SELECT COUNT(*)::INT FROM rcp_fiches x WHERE x.rcp_id = d.rcp_id) AS nb_fiches, ${ref}
     FROM rcp_documents d
     LEFT JOIN rcp_faits f ON f.rcp_id = d.rcp_id
     GROUP BY d.rcp_id
     ${order}`
  )
}

export function listFaits(rcpId: string, reference = false, carte = false): Promise<AdminFait[]> {
  return query<AdminFait>(
    `SELECT id, type, section, page, libelle, gravite, population, cible_type, cible, contexte, status, reviewed_by, reviewed_at,
            ${reference ? 'feu, frequence, portee' : `NULL AS feu, NULL AS frequence, 'substance' AS portee`},
            ${carte ? 'epingle, libelle_ar' : 'FALSE AS epingle, NULL AS libelle_ar'}, cle NOT LIKE 'manuel|%' AS auto
     FROM rcp_faits WHERE rcp_id = $1
     ORDER BY CASE type WHEN 'indication' THEN -1 WHEN 'dose' THEN 0 WHEN 'rein' THEN 1 WHEN 'contre_indication' THEN 2 WHEN 'grossesse' THEN 3
                        WHEN 'conduite' THEN 4 WHEN 'interaction' THEN 5 WHEN 'effet' THEN 6 ELSE 7 END, section, page, id`,
    [rcpId]
  )
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
export const isUuid = (v: unknown): v is string => typeof v === 'string' && UUID.test(v)

export function cleanLibelle(v: unknown): string | null {
  if (typeof v !== 'string') return null
  const s = v.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim()
  return s.length >= 1 && s.length <= 140 ? s : null
}

export class AdminError extends Error {}

/** Corrige le libellé et/ou change le statut d'un fait. Publier exige un relecteur. */
export async function updateFait(
  id: number,
  patch: { libelle?: unknown; status?: unknown; reviewed_by?: unknown; feu?: unknown; portee?: unknown; libelle_ar?: unknown; epingle?: unknown },
): Promise<void> {
  const sets: string[] = []
  const params: unknown[] = []
  const add = (sql: string, v: unknown) => { params.push(v); sets.push(sql.replace('?', `$${params.length}`)) }

  if (patch.libelle !== undefined) {
    const lib = cleanLibelle(patch.libelle)
    if (!lib) throw new AdminError('Libellé invalide (1 à 140 caractères).')
    add('libelle = ?', lib)
  }
  if (patch.libelle_ar !== undefined) {
    try { add('libelle_ar = ?', libelleAr(patch.libelle_ar)) } catch (e) { if (e instanceof RcpSaisieError) throw new AdminError(e.message); throw e }
  }
  if (patch.epingle !== undefined) {
    if (typeof patch.epingle !== 'boolean') throw new AdminError('Épinglage invalide.')
    add('epingle = ?', patch.epingle)
  }
  if (patch.feu !== undefined) {
    if (patch.feu !== null && !['vert', 'orange', 'rouge'].includes(patch.feu as string)) throw new AdminError('Feu invalide.')
    add('feu = ?', patch.feu)
  }
  if (patch.portee !== undefined) {
    if (!['substance', 'produit'].includes(patch.portee as string)) throw new AdminError('Portée invalide.')
    add('portee = ?', patch.portee)
  }
  if (patch.status !== undefined) {
    if (!FAIT_STATUSES.includes(patch.status as FaitStatus)) throw new AdminError('Statut invalide.')
    const reviewer = typeof patch.reviewed_by === 'string' ? patch.reviewed_by.trim() : ''
    if (patch.status === 'publie' && !reviewer) throw new AdminError('Publication impossible sans relecteur.')
    add('status = ?', patch.status)
    if (patch.status === 'brouillon') {
      sets.push('reviewed_by = NULL', 'reviewed_at = NULL')
    } else {
      add('reviewed_by = ?', reviewer || null)
      sets.push('reviewed_at = NOW()')
    }
  }
  if (!sets.length) throw new AdminError('Rien à modifier.')
  if (patch.libelle !== undefined) {
    // le code a été validé pour l'ancien texte : il redevient une proposition
    await query(
      `UPDATE rcp_fait_codes c SET statut = 'propose', valide_par = NULL, valide_le = NULL
       FROM rcp_faits f WHERE f.id = c.fait_id AND f.id = $1 AND c.statut = 'valide' AND f.libelle IS DISTINCT FROM $2`,
      [id, cleanLibelle(patch.libelle)]
    ).catch((err: any) => { if (err?.code !== '42P01') throw err }) // sql/50 non appliqué
  }
  params.push(id)
  const res = await query(`UPDATE rcp_faits SET ${sets.join(', ')}, updated_at = NOW() WHERE id = $${params.length} RETURNING id`, params)
  if (!res.length) throw new AdminError('Fait introuvable.')
}

/**
 * Identifiant d'un fait : pg renvoie les BIGSERIAL en texte (« 42 »), le navigateur
 * les renvoie tels quels. Accepte un entier ou une chaîne de chiffres.
 */
export function idFait(v: unknown): number | null {
  const n = typeof v === 'number' ? v : typeof v === 'string' && /^\d{1,15}$/.test(v) ? Number(v) : NaN
  return Number.isSafeInteger(n) && n > 0 ? n : null
}

/** Change d'un coup le statut de faits choisis d'un même RCP. Publier exige un relecteur. Renvoie le nombre modifié. */
export async function updateFaitsMasse(rcpId: string, ids: unknown, status: unknown, reviewer: unknown): Promise<number> {
  const list = Array.isArray(ids) ? ids.map(idFait) : []
  if (!list.length || list.length > 500 || list.some(x => x === null)) throw new AdminError('Sélection invalide (1 à 500 faits).')
  if (!FAIT_STATUSES.includes(status as FaitStatus)) throw new AdminError('Statut invalide.')
  const name = typeof reviewer === 'string' ? reviewer.trim() : ''
  if (status === 'publie' && !name) throw new AdminError('Publication impossible sans relecteur.')
  const rows = status === 'brouillon'
    ? await query(
        `UPDATE rcp_faits SET status = 'brouillon', reviewed_by = NULL, reviewed_at = NULL, updated_at = NOW()
         WHERE rcp_id = $1 AND id = ANY($2::bigint[]) RETURNING id`, [rcpId, list])
    : await query(
        `UPDATE rcp_faits SET status = $3, reviewed_by = $4, reviewed_at = NOW(), updated_at = NOW()
         WHERE rcp_id = $1 AND id = ANY($2::bigint[]) RETURNING id`, [rcpId, list, status, name || null])
  return rows.length
}

/** Publie d'un coup tous les brouillons d'un RCP, après relecture. Renvoie le nombre de faits publiés. */
export async function publishDrafts(rcpId: string, reviewer: unknown): Promise<number> {
  const name = typeof reviewer === 'string' ? reviewer.trim() : ''
  if (!name) throw new AdminError('Publication impossible sans relecteur.')
  const rows = await query(
    `UPDATE rcp_faits SET status = 'publie', reviewed_by = $2, reviewed_at = NOW(), updated_at = NOW()
     WHERE rcp_id = $1 AND status = 'brouillon' RETURNING id`,
    [rcpId, name]
  )
  return rows.length
}

export type DocFlags = { retire?: boolean; faits_masques?: boolean }

function flagSets(flags: DocFlags): { sql: string; params: boolean[] } {
  const parts: string[] = []
  const params: boolean[] = []
  for (const k of ['retire', 'faits_masques'] as const) {
    if (typeof flags[k] === 'boolean') { params.push(flags[k]!); parts.push(`${k} = $${params.length + 1}`) }
  }
  if (!parts.length) throw new AdminError('Rien à modifier.')
  return { sql: parts.join(', '), params }
}

export async function setDocumentFlags(rcpId: string, flags: DocFlags): Promise<number> {
  const { sql, params } = flagSets(flags)
  const rows = await query(`UPDATE rcp_documents SET ${sql}, updated_at = NOW() WHERE rcp_id = $1 RETURNING rcp_id`, [rcpId, ...params])
  return rows.length
}

/** Retrait demandé par un laboratoire : tous ses documents d'un coup. */
export async function setLaboratoireFlags(labo: string, flags: DocFlags): Promise<number> {
  if (!labo.trim()) throw new AdminError('Laboratoire manquant.')
  const { sql, params } = flagSets(flags)
  const rows = await query(
    `UPDATE rcp_documents SET ${sql}, updated_at = NOW() WHERE laboratoire_anpp = $1 RETURNING rcp_id`,
    [labo, ...params]
  )
  return rows.length
}

// ─── RCP de référence (sql/43) ────────────────────────────────

/** Substances de la nomenclature dont le libellé contient la saisie (clé UPPER(btrim(dci))). */
export function searchDcis(q: string): Promise<{ dci: string; n: number }[]> {
  const t = q.trim()
  if (t.length < 2) return Promise.resolve([])
  return query<{ dci: string; n: number }>(
    `SELECT UPPER(btrim(dci)) AS dci, COUNT(*)::INT AS n FROM enregistrements
     WHERE dci ILIKE '%' || $1 || '%' GROUP BY 1 ORDER BY (UPPER(btrim(dci)) LIKE UPPER($1) || '%') DESC, 2 DESC, 1 LIMIT 20`,
    [t.slice(0, 80)]
  )
}

export type FicheChoix = { n_enreg: string; code: string; nom_marque: string; forme: string | null; dosage: string | null; labo: string | null; dci: string }

/** Fiches en vigueur des substances choisies, pour restreindre la portée d'un RCP de référence. */
export function fichesDeDcis(dcis: string[]): Promise<FicheChoix[]> {
  const keys = dcis.map(d => d.trim().toUpperCase()).filter(Boolean).slice(0, 6)
  if (!keys.length) return Promise.resolve([])
  return query<FicheChoix>(
    `SELECT DISTINCT ON (n_enreg, COALESCE(btrim(code), '')) n_enreg, COALESCE(btrim(code), '') AS code, nom_marque, forme, dosage, labo, UPPER(btrim(dci)) AS dci
     FROM enregistrements WHERE UPPER(btrim(dci)) = ANY($1::text[]) AND n_enreg IS NOT NULL
     ORDER BY n_enreg, COALESCE(btrim(code), ''), nom_marque LIMIT 400`,
    [keys]
  )
}

/** Remplace le lien d'un RCP de référence (et sa page source) par l'adresse officielle. */
export async function setLiensReference(rcpId: string, input: Record<string, unknown>): Promise<number> {
  let l
  try { l = validerLiens(input) } catch (e) { if (e instanceof RcpSaisieError) throw new AdminError(e.message); throw e }
  const rows = await query(
    `UPDATE rcp_documents SET pdf_url = $2, source_url = $3, updated_at = NOW()
     WHERE rcp_id = $1 AND origine = 'reference' RETURNING rcp_id`,
    [rcpId, l.pdf_url, l.source_url]
  )
  if (!rows.length) throw new AdminError('RCP de référence introuvable (le lien d\'un RCP ANPP vient du portail).')
  return rows.length
}

/** Crée un RCP de référence : document, substances, et fiches si la portée est restreinte. Renvoie son identifiant. */
export async function createReference(input: Record<string, unknown>): Promise<string> {
  let r
  try { r = validerReference(input) } catch (e) { if (e instanceof RcpSaisieError) throw new AdminError(e.message); throw e }
  const id = randomUUID()
  const client = await getPool().connect()
  try {
    await client.query('BEGIN')
    await client.query(
      `INSERT INTO rcp_documents (rcp_id, nom_commercial, laboratoire_anpp, pdf_url, source, version_texte, origine, source_type, source_url, depose_par)
       VALUES ($1, $2, $3, $4, $5, $6, 'reference', $7, $8, $9)`,
      [id, r.nom_commercial, r.laboratoire, r.pdf_url, r.source_type, r.version_texte, r.source_type, r.source_url, r.depose_par]
    )
    for (const dci of r.dcis) await client.query('INSERT INTO rcp_dci (rcp_id, dci) VALUES ($1, $2)', [id, dci])
    for (const f of r.fiches) {
      await client.query(
        `INSERT INTO rcp_fiches (rcp_id, n_enreg, code, statut, score) VALUES ($1, $2, $3, 'confirme', 1)`,
        [id, f.n_enreg, f.code]
      )
    }
    await ajouterDcisDesFiches(client, id, r.fiches)
    await client.query('COMMIT')
    return id
  } catch (err: any) {
    await client.query('ROLLBACK').catch(() => {})
    if (err?.code === '23505') throw new AdminError('Ce PDF est déjà enregistré.')
    throw err
  } finally {
    client.release()
  }
}

const INSERT_FAIT_SQL = `
  INSERT INTO rcp_faits (rcp_id, type, section, page, libelle, gravite, cible_type, cible, population, feu, frequence, portee, contexte, cle)
  VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
  ON CONFLICT (rcp_id, cle) DO NOTHING RETURNING id`
/** Avec sql/44 : traduction arabe et épinglage. */
const INSERT_FAIT_SQL_CARTE = INSERT_FAIT_SQL
  .replace('contexte, cle)', 'contexte, cle, libelle_ar, epingle)')
  .replace('$13, $14)', '$13, $14, $15, $16)')
const insertFait = (carte: boolean) => (carte ? INSERT_FAIT_SQL_CARTE : INSERT_FAIT_SQL)
const faitParams = (rcpId: string, f: FaitSaisie, carte = false) => [
  rcpId, f.type, f.section, f.page, f.libelle, f.gravite, f.cible_type, f.cible, f.population, f.feu, f.frequence, f.portee, f.contexte, cleFaitManuel(f),
  ...(carte ? [f.libelle_ar, f.epingle] : []),
]

const SANS_INDICATIONS = 'Appliquez d\'abord sql/49_rcp_indications.sql pour enregistrer des indications.'

/** Ajoute un fait saisi à la main, en brouillon : il passe ensuite par la relecture comme les autres. */
export async function addFait(rcpId: string, input: Record<string, unknown>, carte = false): Promise<number> {
  let f
  try { f = validerFait(input) } catch (e) { if (e instanceof RcpSaisieError) throw new AdminError(e.message); throw e }
  const rows = await query<{ id: number }>(insertFait(carte), faitParams(rcpId, f, carte)).catch((err: any) => {
    if (err?.code === '23503') throw new AdminError('RCP introuvable.')
    if (err?.code === '23514' && f.type === 'indication') throw new AdminError(SANS_INDICATIONS)
    throw err
  })
  if (!rows.length) throw new AdminError('Ce fait existe déjà pour ce RCP.')
  return rows[0].id
}

export type ImportResultat = { ajoutes: number; doublons: number; erreurs: ImportErreur[]; avertissements: ImportErreur[]; rejetes_auto: number }

/**
 * Importe en brouillon les faits du JSON produit par une IA externe (voir promptIa).
 * Tout ou rien pour l'écriture ; les faits invalides sont signalés et laissés de côté,
 * ceux déjà présents (même type, rubrique et libellé) sont ignorés.
 */
export async function importFaitsIa(
  rcpId: string,
  texte: unknown,
  options: { carte?: boolean; rejeterAuto?: boolean } = {},
): Promise<ImportResultat> {
  if (typeof texte !== 'string' || texte.length > 500_000) throw new AdminError('JSON manquant ou trop long (500 000 caractères au plus).')
  let analyse
  try { analyse = analyserImportIa(texte) } catch (e) { if (e instanceof RcpSaisieError) throw new AdminError(e.message); throw e }
  // migration pas encore appliquée : les indications sont écartées, le reste de l'import passe
  if (analyse.faits.some(f => f.type === 'indication') && !(await tablesState()).indications) {
    const ecartes = analyse.faits.filter(f => f.type === 'indication')
    analyse.erreurs.push(...ecartes.map(f => ({ index: -1, libelle: f.libelle, message: SANS_INDICATIONS })))
    analyse.faits = analyse.faits.filter(f => f.type !== 'indication')
  }
  if (!analyse.faits.length) throw new AdminError(`Aucun fait valide (${analyse.erreurs.length} erreur(s)). ${analyse.erreurs[0]?.message ?? ''}`.trim())
  const client = await getPool().connect()
  try {
    await client.query('BEGIN')
    const doc = await client.query('SELECT 1 FROM rcp_documents WHERE rcp_id = $1', [rcpId])
    if (!doc.rowCount) throw new AdminError('RCP introuvable.')
    // Les faits extraits automatiquement (scripts) doublent souvent ceux de l'IA : rejetés, jamais supprimés
    // (sauf si l'import n'apporte que des indications, que les scripts n'extraient pas)
    const rejetes_auto = options.rejeterAuto && !indicationsSeules(analyse.faits)
      ? (await client.query(
          `UPDATE rcp_faits SET status = 'rejete', reviewed_at = NOW(), updated_at = NOW()
           WHERE rcp_id = $1 AND cle NOT LIKE 'manuel|%' AND status <> 'rejete'`, [rcpId])).rowCount ?? 0
      : 0
    let ajoutes = 0
    const carte = !!options.carte
    for (const f of analyse.faits) ajoutes += (await client.query(insertFait(carte), faitParams(rcpId, f, carte))).rowCount ?? 0
    await client.query('COMMIT')
    return { ajoutes, doublons: analyse.faits.length - ajoutes, erreurs: analyse.erreurs, avertissements: analyse.avertissements, rejetes_auto }
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {})
    throw err
  } finally {
    client.release()
  }
}

type Client = { query: (sql: string, params?: unknown[]) => Promise<{ rows: any[]; rowCount: number | null }> }

/** Substances des fiches rattachées (rcp_dci) : la page de la DCI et les interactions s'en servent. */
async function ajouterDcisDesFiches(client: Client, rcpId: string, fiches: { n_enreg: string; code: string }[]): Promise<void> {
  if (!fiches.length) return
  await client.query(
    `INSERT INTO rcp_dci (rcp_id, dci)
     SELECT DISTINCT $1::uuid, UPPER(btrim(e.dci))
     FROM enregistrements e
     JOIN unnest($2::text[], $3::text[]) AS f(n_enreg, code) ON e.n_enreg = f.n_enreg AND COALESCE(btrim(e.code), '') = f.code
     WHERE e.dci IS NOT NULL AND btrim(e.dci) <> ''
     ON CONFLICT DO NOTHING`,
    [rcpId, fiches.map(f => f.n_enreg), fiches.map(f => f.code)]
  )
}

export type MedicamentChoix = FicheChoix

/** Recherche d'un médicament de la nomenclature : nom commercial, DCI ou numéro d'enregistrement. */
export function searchMedicaments(q: string): Promise<MedicamentChoix[]> {
  const t = q.trim().slice(0, 80)
  if (t.length < 2) return Promise.resolve([])
  return query<MedicamentChoix>(
    `SELECT * FROM (
       SELECT DISTINCT ON (n_enreg, COALESCE(btrim(code), '')) n_enreg, COALESCE(btrim(code), '') AS code,
              nom_marque, forme, dosage, labo, UPPER(btrim(dci)) AS dci
       FROM enregistrements
       WHERE n_enreg IS NOT NULL AND (nom_marque ILIKE '%' || $1 || '%' OR dci ILIKE '%' || $1 || '%' OR n_enreg ILIKE $1 || '%')
       ORDER BY n_enreg, COALESCE(btrim(code), ''), nom_marque
     ) m
     ORDER BY (nom_marque ILIKE $1 || '%') DESC, nom_marque, dosage
     LIMIT 30`,
    [t]
  )
}

export type Rattachement = {
  origine: 'anpp' | 'reference'
  /** medicament : au moins une fiche active (auto ou confirme) ; substance : aucune */
  mode: 'medicament' | 'substance'
  fiches: (MedicamentChoix & { statut: string })[]
  dcis: string[]
}

/** Rattachement actuel d'un RCP : fiches (avec leur nom quand elles sont dans la nomenclature) et substances. */
export async function getRattachement(rcpId: string, reference: boolean): Promise<Rattachement> {
  const [doc] = await query<{ origine: string }>(
    `SELECT ${reference ? 'origine' : `'anpp' AS origine`} FROM rcp_documents WHERE rcp_id = $1`, [rcpId])
  if (!doc) throw new AdminError('RCP introuvable.')
  const fiches = await query<MedicamentChoix & { statut: string }>(
    `SELECT f.n_enreg, f.code, f.statut, e.nom_marque, e.forme, e.dosage, e.labo, UPPER(btrim(e.dci)) AS dci
     FROM rcp_fiches f
     LEFT JOIN LATERAL (
       SELECT nom_marque, forme, dosage, labo, dci FROM enregistrements x
       WHERE x.n_enreg = f.n_enreg AND COALESCE(btrim(x.code), '') = f.code LIMIT 1
     ) e ON TRUE
     WHERE f.rcp_id = $1 AND f.statut IN ('auto', 'confirme')
     ORDER BY e.nom_marque NULLS LAST, f.n_enreg`, [rcpId])
  const dcis = (await query<{ dci: string }>(`SELECT dci FROM rcp_dci WHERE rcp_id = $1 ORDER BY dci`, [rcpId])).map(r => r.dci)
  return { origine: doc.origine === 'reference' ? 'reference' : 'anpp', mode: fiches.length ? 'medicament' : 'substance', fiches, dcis }
}

/**
 * Change le rattachement d'un RCP. Médicament(s) : les fiches choisies sont confirmées,
 * les autres passent en « rejeté » (jamais supprimées : un ré-import ANPP ne les rétablit pas),
 * et leurs substances sont ajoutées. Substance : réservé aux RCP de référence ; toutes les
 * fiches passent en « rejeté » et les substances sont remplacées par celles choisies.
 */
export async function setRattachement(rcpId: string, input: Record<string, unknown>, reference: boolean): Promise<Rattachement> {
  let r
  try { r = validerRattachement(input) } catch (e) { if (e instanceof RcpSaisieError) throw new AdminError(e.message); throw e }
  const client = await getPool().connect()
  try {
    await client.query('BEGIN')
    const doc = await client.query(`SELECT ${reference ? 'origine' : `'anpp' AS origine`} FROM rcp_documents WHERE rcp_id = $1 FOR UPDATE`, [rcpId])
    if (!doc.rowCount) throw new AdminError('RCP introuvable.')
    const estRef = doc.rows[0].origine === 'reference'
    if (r.mode === 'substance') {
      if (!estRef) throw new AdminError('Un RCP de l\'ANPP reste rattaché à des médicaments : seul un RCP de référence peut valoir pour toute la substance.')
      await client.query(`UPDATE rcp_fiches SET statut = 'rejete' WHERE rcp_id = $1 AND statut <> 'rejete'`, [rcpId])
      await client.query(`DELETE FROM rcp_dci WHERE rcp_id = $1 AND dci <> ALL($2::text[])`, [rcpId, r.dcis])
      for (const dci of r.dcis) await client.query(`INSERT INTO rcp_dci (rcp_id, dci) VALUES ($1, $2) ON CONFLICT DO NOTHING`, [rcpId, dci])
    } else {
      for (const f of r.fiches) {
        await client.query(
          `INSERT INTO rcp_fiches (rcp_id, n_enreg, code, statut, score) VALUES ($1, $2, $3, 'confirme', 1)
           ON CONFLICT (rcp_id, n_enreg, code) DO UPDATE SET statut = 'confirme'`,
          [rcpId, f.n_enreg, f.code])
      }
      await client.query(
        `UPDATE rcp_fiches SET statut = 'rejete'
         WHERE rcp_id = $1 AND statut IN ('auto', 'confirme')
           AND (n_enreg, code) NOT IN (SELECT * FROM unnest($2::text[], $3::text[]))`,
        [rcpId, r.fiches.map(f => f.n_enreg), r.fiches.map(f => f.code)])
      // RCP de référence : ses substances suivent les médicaments choisis ; ANPP : on n'en retire aucune
      if (estRef) await client.query(`DELETE FROM rcp_dci WHERE rcp_id = $1`, [rcpId])
      await ajouterDcisDesFiches(client, rcpId, r.fiches)
    }
    await client.query('COMMIT')
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {})
    throw err
  } finally {
    client.release()
  }
  return getRattachement(rcpId, reference)
}

/**
 * Applique les traductions arabes rendues par une IA (voir promptTraductionAr) aux faits
 * de ce RCP : seul libelle_ar change ; le statut de relecture reste tel quel.
 */
export async function appliquerTraductionsAr(rcpId: string, texte: unknown): Promise<{ traduits: number; erreurs: ImportErreur[] }> {
  if (typeof texte !== 'string' || texte.length > 500_000) throw new AdminError('JSON manquant ou trop long (500 000 caractères au plus).')
  const ids = (await query<{ id: string }>(`SELECT id FROM rcp_faits WHERE rcp_id = $1`, [rcpId])).map(r => Number(r.id))
  if (!ids.length) throw new AdminError('Aucun fait pour ce RCP.')
  let analyse
  try { analyse = analyserTraductionsAr(texte, ids) } catch (e) { if (e instanceof RcpSaisieError) throw new AdminError(e.message); throw e }
  if (!analyse.traductions.length) throw new AdminError(`Aucune traduction valide (${analyse.erreurs.length} erreur(s)).`)
  const client = await getPool().connect()
  try {
    await client.query('BEGIN')
    let traduits = 0
    for (const t of analyse.traductions) {
      traduits += (await client.query(
        `UPDATE rcp_faits SET libelle_ar = $3, updated_at = NOW() WHERE rcp_id = $1 AND id = $2`, [rcpId, t.id, t.libelle_ar])).rowCount ?? 0
    }
    await client.query('COMMIT')
    return { traduits, erreurs: analyse.erreurs }
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {})
    throw err
  } finally {
    client.release()
  }
}
