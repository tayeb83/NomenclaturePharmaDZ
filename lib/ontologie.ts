/**
 * DwaDZ — Ontologie produit (Lab) : index en mémoire de la nomenclature courante.
 *
 * Même principe que la recherche guidée (lib/guide.ts) : la table enregistrements est lue une fois par
 * instance, rangée par lib/ontologie-core.ts, puis gardée en mémoire. Aucune table dérivée, aucune écriture :
 * la recherche et son indexation ne sont pas touchées, et l'arborescence suit chaque import, au plus tard
 * après ONTOLOGIE_TTL_MS (ou tout de suite : l'import appelle invaliderOntologie()).
 */

import { query } from './db'
import { construire, indexer, type IndexOntologie, type LigneOntologie } from './ontologie-core'

export const ONTOLOGIE_TTL_MS = 6 * 60 * 60 * 1000

export type OntologieChargee = { index: IndexOntologie; version: string; calculeLe: string }

type Cache = { valeur: OntologieChargee; at: number } | null
const g = globalThis as unknown as { _ontoCache?: Cache; _ontoLoading?: Promise<OntologieChargee> | null }

async function charger(): Promise<OntologieChargee> {
  // ORDER BY id : le libellé d'une association suit l'écriture de la première fiche rencontrée ; il reste stable.
  const lignes = await query<LigneOntologie>(`
    SELECT id, n_enreg, dci, nom_marque, forme, dosage, labo, pays, statut
    FROM enregistrements
    WHERE nom_marque IS NOT NULL AND btrim(nom_marque) <> ''
    ORDER BY id
  `)
  let version = 'inconnue'
  try {
    const v = await query<{ version_label: string }>(`SELECT version_label FROM nomenclature_versions ORDER BY id DESC LIMIT 1`)
    version = v[0]?.version_label ?? version
  } catch { /* table absente : version inconnue */ }
  return { index: indexer(construire(lignes)), version, calculeLe: new Date().toISOString() }
}

export async function getOntologie(): Promise<OntologieChargee> {
  const c = g._ontoCache
  if (c && Date.now() - c.at < ONTOLOGIE_TTL_MS) return c.valeur
  if (!g._ontoLoading) {
    g._ontoLoading = charger()
      .then(valeur => { g._ontoCache = { valeur, at: Date.now() }; return valeur })
      .finally(() => { g._ontoLoading = null })
  }
  // index périmé mais présent : servi pendant le rechargement
  return c ? c.valeur : g._ontoLoading
}

/** À appeler après un import de nomenclature : l'arborescence est recalculée à la prochaine requête. */
export function invaliderOntologie(): void {
  g._ontoCache = null
}
