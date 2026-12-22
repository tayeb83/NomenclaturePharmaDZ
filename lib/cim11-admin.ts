/**
 * DwaDZ — administration des codes CIM-11 des RCP (sql/50) : recherche, association, validation.
 */

import { query } from './db.ts'
import { RELATIONS, TYPES_CODABLES, commeCode, debutDeCode, motsRecherche, type CodeCim11, type Relation } from './cim11.ts'
import { AdminError } from './rcp-admin.ts'

export type ResultatCim11 = Omit<CodeCim11, 'relation'> & { cim10_code: string | null; cim10_titre: string | null }
export type CodeAdmin = ResultatCim11 & {
  fait_id: string; relation: Relation; statut: 'propose' | 'valide'; valide_par: string | null; retire: boolean
}

const CHAMPS = 'code, titre_fr, titre_ar, uri, version, cim10_code, cim10_titre'

/** Code saisi à la main, entier ou non : le code exact d'abord, puis ceux qui commencent pareil. */
export async function chercherParCode(texte: string): Promise<ResultatCim11[]> {
  const code = debutDeCode(texte.slice(0, 40))
  if (!code) return []
  return query<ResultatCim11>(
    `SELECT ${CHAMPS} FROM cim11_codes WHERE NOT retire AND starts_with(code, $1) ORDER BY length(code), code LIMIT 50`, [code])
}

/**
 * Recherche par code ou par mots des titres fr et ar. Les titres qui contiennent le plus de
 * mots passent d'abord : un libellé entier de RCP donne donc déjà des pistes.
 */
export async function chercherCim11(texte: string): Promise<ResultatCim11[]> {
  const code = commeCode(texte.slice(0, 200))
  if (code) {
    const rows = await chercherParCode(code)
    if (rows.length) return rows
  }
  const mots = motsRecherche(texte.slice(0, 200))
  if (!mots.length) return []
  // mots normalisés : lettres et chiffres seulement, donc sans joker LIKE
  return query<ResultatCim11>(
    `SELECT ${CHAMPS} FROM (
       SELECT c.*, (SELECT COUNT(*) FROM unnest($1::text[]) m WHERE c.recherche LIKE '% ' || m || '%' OR c.recherche LIKE '% ال' || m || '%') AS n
       FROM cim11_codes c WHERE NOT retire
     ) x
     WHERE n > 0
     ORDER BY n DESC, (recherche LIKE ' ' || $2 || '%') DESC, residuel, length(titre_fr), code
     LIMIT 30`, [mots, mots[0]])
}

/** Codes d'un RCP, tous statuts, pour l'admin. */
export function listCodes(rcpId: string): Promise<CodeAdmin[]> {
  return query<CodeAdmin>(
    `SELECT fc.fait_id, fc.relation, fc.statut, fc.valide_par, c.code, c.titre_fr, c.titre_ar, c.uri, c.version, c.cim10_code, c.cim10_titre, c.retire
     FROM rcp_fait_codes fc JOIN cim11_codes c USING (code) JOIN rcp_faits f ON f.id = fc.fait_id
     WHERE f.rcp_id = $1 ORDER BY fc.created_at, c.code`, [rcpId])
}

const lireRelation = (v: unknown): Relation => {
  if (!RELATIONS.includes(v as Relation)) throw new AdminError('Relation invalide (exact, large ou proche).')
  return v as Relation
}
const lireCode = (v: unknown): string => {
  if (typeof v !== 'string' || !v || v.length > 20) throw new AdminError('Code invalide.')
  return v
}

/** Associe un code à une indication ou une contre-indication, comme proposition. */
export async function ajouterCode(faitId: number, code: unknown, relation: unknown): Promise<void> {
  const c = lireCode(code), r = lireRelation(relation)
  const [fait] = await query<{ type: string }>('SELECT type FROM rcp_faits WHERE id = $1', [faitId])
  if (!fait) throw new AdminError('Fait introuvable.')
  if (!(TYPES_CODABLES as string[]).includes(fait.type)) throw new AdminError('Seules les indications et les contre-indications se codent.')
  if (!(await query('SELECT 1 FROM cim11_codes WHERE code = $1 AND NOT retire', [c])).length) throw new AdminError(`Code ${c} absent de la CIM-11 importée.`)
  const rows = await query(
    `INSERT INTO rcp_fait_codes (fait_id, code, relation) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING RETURNING code`, [faitId, c, r])
  if (!rows.length) throw new AdminError('Ce code est déjà associé à ce fait.')
}

/** Change la relation : l'association redevient une proposition, à valider de nouveau. */
export async function changerRelation(faitId: number, code: unknown, relation: unknown): Promise<void> {
  const rows = await query(
    `UPDATE rcp_fait_codes SET relation = $3, statut = 'propose', valide_par = NULL, valide_le = NULL
     WHERE fait_id = $1 AND code = $2 RETURNING code`, [faitId, lireCode(code), lireRelation(relation)])
  if (!rows.length) throw new AdminError('Association introuvable.')
}

/** Valide (nom obligatoire) ou remet en proposition. */
export async function validerCode(faitId: number, code: unknown, valide: unknown, par: unknown): Promise<void> {
  if (typeof valide !== 'boolean') throw new AdminError('Statut invalide.')
  const nom = typeof par === 'string' ? par.trim().slice(0, 80) : ''
  if (valide && !nom) throw new AdminError('Validation impossible sans relecteur.')
  const rows = await query(
    `UPDATE rcp_fait_codes SET statut = $3, valide_par = $4, valide_le = CASE WHEN $4::text IS NULL THEN NULL ELSE NOW() END
     WHERE fait_id = $1 AND code = $2 RETURNING code`, [faitId, lireCode(code), valide ? 'valide' : 'propose', valide ? nom : null])
  if (!rows.length) throw new AdminError('Association introuvable.')
}

export async function retirerCode(faitId: number, code: unknown): Promise<void> {
  const rows = await query('DELETE FROM rcp_fait_codes WHERE fait_id = $1 AND code = $2 RETURNING code', [faitId, lireCode(code)])
  if (!rows.length) throw new AdminError('Association introuvable.')
}
