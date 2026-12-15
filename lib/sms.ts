/**
 * DwaDZ — Substances EMA (SMS) d'une fiche, lues dans dci_sms / sms_substances (sql/47_sms_substances.sql).
 *
 * Même principe que lib/terminologie-cache.ts : la donnée ne change qu'à l'import, on garde le résultat 24 h
 * (ou jusqu'à `revalidateTag(NOMENCLATURE_TAG)`), clé = DCI. Sans la migration, ou si la base répond mal,
 * la fiche s'affiche sans ce bloc : cette lecture ne doit jamais la faire échouer.
 */

import { unstable_cache } from 'next/cache'
import { query } from './db'
import { NOMENCLATURE_TAG } from './medicament-cache'
import { dedoublonner, substancesDeDci, type LienSms, type RelationSms, type SubstanceSms } from './sms-core'

type Ligne = {
  substance: string
  relation: RelationSms
  s: SubstanceSms
  f: SubstanceSms | null
}

const COLS = (t: string) => `json_build_object(
  'sms_id', ${t}.sms_id, 'nom', ${t}.nom, 'nom_fr', ${t}.nom_fr, 'formule', ${t}.formule,
  'masse_molaire', ${t}.masse_molaire::float8, 'inchikey', ${t}.inchikey, 'ev_code', ${t}.ev_code, 'unii', ${t}.unii)`

/** Levée quand les tables manquent : une erreur n'est pas mise en cache, un tableau vide le serait 24 h. */
class TablesAbsentes extends Error {}

async function lire(substances: string[]): Promise<LienSms[]> {
  if (!substances.length) return []
  try {
    const ok = await query<{ ok: boolean }>(`SELECT to_regclass('public.dci_sms') IS NOT NULL AS ok`)
    // Sans la migration (ou avant le premier import), on ne garde rien en cache : la fiche
    // montrera le bloc dès que les tables seront remplies, sans attendre 24 h.
    if (!ok[0]?.ok) throw new TablesAbsentes()
    const rows = await query<Ligne>(`
      SELECT d.substance, d.relation, ${COLS('s')} AS s,
             CASE WHEN f.sms_id IS NULL THEN NULL ELSE ${COLS('f')} END AS f
      FROM dci_sms d
      JOIN sms_substances s ON s.sms_id = d.sms_id
      LEFT JOIN sms_substances f ON f.sms_id = COALESCE(d.fraction_sms_id, s.parent_sms_id) AND f.sms_id <> s.sms_id
      WHERE d.substance = ANY($1)
    `, [substances])
    const parCle = new Map(rows.map(r => [r.substance, r]))
    // dans l'ordre de la DCI
    return dedoublonner(substances.flatMap(k => {
      const r = parCle.get(k)
      return r ? [{ substance: r.substance, relation: r.relation, sms: r.s, fraction: r.f }] : []
    }))
  } catch (e) {
    if (e instanceof TablesAbsentes) throw e
    return []
  }
}

export function getCachedSubstancesSms(dci: string | null | undefined): Promise<LienSms[]> {
  const substances = substancesDeDci(dci)
  if (!substances.length) return Promise.resolve([])
  return unstable_cache(
    () => lire(substances),
    ['sms-substances-v2', substances.join(' + ')],
    { revalidate: 86_400, tags: [NOMENCLATURE_TAG] },
  )().catch(() => [])
}
