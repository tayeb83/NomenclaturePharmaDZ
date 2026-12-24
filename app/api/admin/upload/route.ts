import { NextRequest, NextResponse } from 'next/server'
import { revalidateTag } from 'next/cache'
import { hasAdminRole } from '@/lib/admin-auth'
import { NOMENCLATURE_TAG } from '@/lib/medicament-cache'
import { invaliderGuideIndex } from '@/lib/guide'
import { invaliderRechercheIndex } from '@/lib/recherche-index'
import { invaliderOntologie } from '@/lib/ontologie'
import { synchroniserTerminologies } from '@/lib/terminologies'
import { getPool } from '@/lib/db'
import { assignStableIds, type StableIdRow } from '@/lib/stable-ids'
import {
  parseNomenclatureFile,
  parseReferenceDate,
  identityKey,
  type ParsedEnregistrement,
  type ParsedRetrait,
  type ParsedNonRenouvele,
} from '@/lib/excel-parser'

// Augmenter la limite de taille du body pour les fichiers Excel volumineux
export const maxDuration = 60 // secondes (Vercel Pro/hobby = 10s max en Edge)
export const runtime = 'nodejs'

// ─── Helpers SQL ──────────────────────────────────────────────

function toSqlNull(val: string | null): string | null {
  return val === '' ? null : val
}

async function ensureArchiveColumns(client: any) {
  // Élargir les colonnes VARCHAR contraintes pour éviter "value too long for type character varying(N)"
  // La vue v_stats référence des colonnes (ex: statut) des tables principales.
  // PostgreSQL interdit de modifier le type d'une colonne utilisée par une vue.
  // On supprime donc v_stats avant les ALTER et on la recrée ensuite.
  await client.query(`DROP VIEW IF EXISTS v_stats`)

  for (const table of ['enregistrements', 'retraits', 'non_renouveles']) {
    await client.query(`
      ALTER TABLE ${table}
        ALTER COLUMN statut    TYPE TEXT,
        ALTER COLUMN code      TYPE TEXT,
        ALTER COLUMN liste     TYPE TEXT,
        ALTER COLUMN prescription TYPE TEXT,
        ALTER COLUMN pays      TYPE TEXT,
        ALTER COLUMN type_prod TYPE TEXT
    `)
  }

  // Recréer la vue v_stats après les ALTER
  await client.query(`
    CREATE OR REPLACE VIEW v_stats AS
    WITH last_version AS (
      SELECT version_label
      FROM nomenclature_versions
      ORDER BY reference_date DESC NULLS LAST, created_at DESC
      LIMIT 1
    )
    SELECT
      (SELECT COUNT(*) FROM enregistrements e
       WHERE (SELECT version_label FROM last_version) IS NULL
          OR e.source_version = (SELECT version_label FROM last_version))::INT AS total_enregistrements,
      (SELECT COUNT(*) FROM enregistrements e
       WHERE ((SELECT version_label FROM last_version) IS NULL
          OR e.source_version = (SELECT version_label FROM last_version))
       AND e.is_new_vs_previous = TRUE)::INT AS total_nouveautes,
      (SELECT COUNT(*) FROM retraits)::INT                               AS total_retraits,
      (SELECT COUNT(*) FROM non_renouveles)::INT                         AS total_non_renouveles,
      (SELECT COUNT(*) FROM enregistrements e
       WHERE ((SELECT version_label FROM last_version) IS NULL
          OR e.source_version = (SELECT version_label FROM last_version))
       AND e.statut = 'F')::INT     AS fabriques_algerie,
      (SELECT COUNT(DISTINCT dci) FROM enregistrements e
       WHERE (SELECT version_label FROM last_version) IS NULL
          OR e.source_version = (SELECT version_label FROM last_version))::INT AS dci_uniques,
      (SELECT COUNT(*) FROM newsletter_subscribers WHERE confirmed = TRUE)::INT AS abonnes_newsletter,
      (SELECT version_label FROM last_version) AS last_version
  `)

  // Ajouter les colonnes d'archive si elles n'existent pas encore
  await client.query(`
    ALTER TABLE nomenclature_versions
      ADD COLUMN IF NOT EXISTS total_retraits       INTEGER DEFAULT 0,
      ADD COLUMN IF NOT EXISTS total_non_renouveles INTEGER DEFAULT 0,
      ADD COLUMN IF NOT EXISTS removed_count        INTEGER DEFAULT 0,
      ADD COLUMN IF NOT EXISTS uploaded_file        TEXT
  `)
  // Créer la table version_removed_drugs si elle n'existe pas
  await client.query(`
    CREATE TABLE IF NOT EXISTS version_removed_drugs (
      id            SERIAL PRIMARY KEY,
      version_label TEXT NOT NULL,
      n_enreg       TEXT,
      code          TEXT,
      dci           TEXT,
      nom_marque    TEXT,
      forme         TEXT,
      dosage        TEXT,
      labo          TEXT,
      pays          TEXT,
      type_prod     TEXT,
      statut        TEXT,
      created_at    TIMESTAMPTZ DEFAULT NOW()
    )
  `)
  await client.query(`
    CREATE INDEX IF NOT EXISTS idx_version_removed_drugs_version
      ON version_removed_drugs(version_label)
  `)
}

async function saveRemovedDrugs(client: any, versionLabel: string, removedKeys: string[]) {
  if (!removedKeys.length) return
  // Récupérer les données complètes des médicaments supprimés AVANT le TRUNCATE
  const placeholders = removedKeys.map((_, i) => `$${i + 2}`).join(', ')
  const { rows } = await client.query(`
    SELECT n_enreg, code, dci, nom_marque, forme, dosage, labo, pays, type_prod, statut
    FROM enregistrements
    WHERE CONCAT_WS('|', COALESCE(n_enreg,''), COALESCE(code,''), COALESCE(dci,''), COALESCE(nom_marque,''), COALESCE(dosage,'')) = ANY($1::text[])
  `, [removedKeys])

  if (!rows.length) return

  // Supprimer les anciens enregistrements de cette version (au cas où on réimporte)
  await client.query(`DELETE FROM version_removed_drugs WHERE version_label = $1`, [versionLabel])

  // Insérer par lots de 200
  for (let i = 0; i < rows.length; i += 200) {
    const batch = rows.slice(i, i + 200)
    const ph = batch.map((_: any, bi: number) => {
      const b = bi * 11
      return `($${b+1},$${b+2},$${b+3},$${b+4},$${b+5},$${b+6},$${b+7},$${b+8},$${b+9},$${b+10},$${b+11})`
    }).join(',')
    const flat = batch.flatMap((r: any) => [
      versionLabel, r.n_enreg, r.code, r.dci, r.nom_marque,
      r.forme, r.dosage, r.labo, r.pays, r.type_prod, r.statut,
    ])
    await client.query(
      `INSERT INTO version_removed_drugs
       (version_label, n_enreg, code, dci, nom_marque, forme, dosage, labo, pays, type_prod, statut)
       VALUES ${ph}`,
      flat
    )
  }
}

async function getCurrentEnregistrementKeys(client: any): Promise<Set<string>> {
  const { rows } = await client.query(`
    SELECT n_enreg, code, dci, nom_marque, dosage FROM enregistrements
  `)
  const keys = new Set<string>()
  for (const row of rows) {
    keys.add(identityKey(row))
  }
  return keys
}

function buildIdentityKeySet(enregistrements: ParsedEnregistrement[]): Set<string> {
  const keys = new Set<string>()
  for (const r of enregistrements) {
    keys.add(identityKey(r))
  }
  return keys
}

/**
 * Identifiant de chaque ligne du nouveau fichier dans la version précédente
 * de la table (null : fiche nouvelle, la séquence lui en donnera un neuf).
 */
async function previousIdsFor(client: any, table: 'enregistrements' | 'retraits' | 'non_renouveles', rows: StableIdRow[]): Promise<(number | null)[]> {
  const { rows: previous } = await client.query(
    `SELECT id, n_enreg, code, dci, nom_marque, dosage, forme, conditionnement, labo FROM ${table}`
  )
  return assignStableIds(previous.map((p: any) => ({ ...p, id: Number(p.id) })), rows)
}

/**
 * « ($1,$2,…) » pour une ligne ; le premier paramètre est l'identifiant
 * conservé, ou NULL pour une fiche nouvelle qui prend la valeur suivante de la séquence.
 */
function rowPlaceholders(base: number, count: number, table: string): string {
  const cols = [`COALESCE($${base + 1}::int, nextval(pg_get_serial_sequence('${table}', 'id')))`]
  for (let c = 2; c <= count; c++) cols.push(`$${base + c}`)
  return `(${cols.join(',')})`
}

// Insert par lots pour éviter les timeouts sur de gros fichiers
async function batchInsert(client: any, sql: string, rows: any[][], batchSize = 500) {
  for (let i = 0; i < rows.length; i += batchSize) {
    const batch = rows.slice(i, i + batchSize)
    const placeholders = batch.map((_, bIdx) => {
      const base = bIdx * (batch[0]?.length ?? 1)
      const cols = (batch[0] ?? []).map((_: any, cIdx: number) => `$${base + cIdx + 1}`)
      return `(${cols.join(', ')})`
    })
    const flat = batch.flat()
    await client.query(`${sql} ${placeholders.join(', ')}`, flat)
  }
}

// ─── Route principale ─────────────────────────────────────────

export async function POST(req: NextRequest) {
  if (!hasAdminRole(req, ['owner', 'admin'])) {
    return NextResponse.json({ error: 'Non autorisé' }, { status: 401 })
  }

  let formData: FormData
  try {
    formData = await req.formData()
  } catch {
    return NextResponse.json({ error: 'Impossible de lire le formulaire multipart' }, { status: 400 })
  }

  const file = formData.get('file') as File | null
  const labelInput = (formData.get('label') as string | null)?.trim() || null

  if (!file || file.size === 0) {
    return NextResponse.json({ error: 'Aucun fichier fourni' }, { status: 400 })
  }

  if (!file.name.match(/\.(xlsx|xls)$/i)) {
    return NextResponse.json({ error: 'Le fichier doit être au format .xlsx ou .xls' }, { status: 400 })
  }

  // Lire le fichier en mémoire
  let buffer: Buffer
  try {
    const arrayBuffer = await file.arrayBuffer()
    buffer = Buffer.from(arrayBuffer)
  } catch {
    return NextResponse.json({ error: 'Impossible de lire le fichier uploadé' }, { status: 400 })
  }

  // Parser le fichier Excel
  let parsed: Awaited<ReturnType<typeof parseNomenclatureFile>>
  try {
    parsed = parseNomenclatureFile(buffer, file.name, labelInput ?? undefined)
  } catch (err: any) {
    return NextResponse.json({
      error: `Erreur de lecture Excel : ${err?.message ?? 'format inattendu'}`,
    }, { status: 422 })
  }

  const { enregistrements, retraits, nonRenouveles, versionLabel } = parsed
  const refDate = parseReferenceDate(versionLabel)

  if (enregistrements.length === 0) {
    return NextResponse.json({
      error: 'La feuille "Nomenclature" ne contient aucune donnée valide',
    }, { status: 422 })
  }

  const client = await getPool().connect()
  try {
    await client.query('BEGIN')

    // S'assurer que les colonnes d'archive existent
    await ensureArchiveColumns(client)

    // Calculer les statistiques AVANT d'écraser les données
    const existingKeys = await getCurrentEnregistrementKeys(client)
    const newKeys = buildIdentityKeySet(enregistrements)

    const addedCount = [...newKeys].filter(k => !existingKeys.has(k)).length
    const removedKeys = [...existingKeys].filter(k => !newKeys.has(k))
    const removedCount = removedKeys.length

    // Sauvegarder les médicaments supprimés AVANT le TRUNCATE (pour la page /diff)
    if (removedCount > 0) {
      await saveRemovedDrugs(client, versionLabel, removedKeys)
    }

    // Préparer l'année depuis le label de version
    const yearMatch = versionLabel.match(/20\d{2}/)
    const currentYear = yearMatch ? parseInt(yearMatch[0]) : new Date().getFullYear()

    // ── Enregistrements : tronquer et réinsérer ──────────────
    // Identifiants conservés d'une version à l'autre : ils font partie des URLs
    // des fiches (voir lib/stable-ids.ts). Plus de RESTART IDENTITY.
    const enregIds = await previousIdsFor(client, 'enregistrements', enregistrements)
    await client.query('TRUNCATE TABLE enregistrements CASCADE')

    const enregRows = enregistrements.map((r: ParsedEnregistrement, idx: number) => [
      enregIds[idx],
      toSqlNull(r.n_enreg),
      toSqlNull(r.code),
      toSqlNull(r.dci),
      toSqlNull(r.nom_marque),
      toSqlNull(r.forme),
      toSqlNull(r.dosage),
      toSqlNull(r.conditionnement),
      toSqlNull(r.liste),
      toSqlNull(r.prescription),
      toSqlNull(r.obs),
      toSqlNull(r.labo),
      toSqlNull(r.pays),
      toSqlNull(r.date_init),
      toSqlNull(r.date_final),
      toSqlNull(r.type_prod),
      toSqlNull(r.statut),
      toSqlNull(r.stabilite),
      currentYear,
      versionLabel,
      !existingKeys.has(identityKey(r)),  // is_new_vs_previous
    ])

    // Insert par lots de 200 lignes (21 colonnes × 200 = 4200 params, < limite pg 65535)
    for (let i = 0; i < enregRows.length; i += 200) {
      const batch = enregRows.slice(i, i + 200)
      const placeholders = batch.map((_, bi) => rowPlaceholders(bi * 21, 21, 'enregistrements')).join(',')
      await client.query(
        `INSERT INTO enregistrements
         (id, n_enreg, code, dci, nom_marque, forme, dosage, conditionnement, liste,
          prescription, obs, labo, pays, date_init, date_final, type_prod, statut,
          stabilite, annee, source_version, is_new_vs_previous)
         VALUES ${placeholders}`,
        batch.flat()
      )
    }

    // ── Retraits : tronquer et réinsérer ─────────────────────
    const retraitIds = await previousIdsFor(client, 'retraits', retraits)
    await client.query('TRUNCATE TABLE retraits CASCADE')

    for (let i = 0; i < retraits.length; i += 200) {
      const batch: ParsedRetrait[] = retraits.slice(i, i + 200)
      const placeholders = batch.map((_, bi) => rowPlaceholders(bi * 17, 17, 'retraits')).join(',')
      const flat = batch.flatMap((r: ParsedRetrait, bi: number) => [
        retraitIds[i + bi],
        toSqlNull(r.n_enreg), toSqlNull(r.code), toSqlNull(r.dci), toSqlNull(r.nom_marque),
        toSqlNull(r.forme), toSqlNull(r.dosage), toSqlNull(r.conditionnement),
        toSqlNull(r.liste), toSqlNull(r.prescription),
        toSqlNull(r.labo), toSqlNull(r.pays), toSqlNull(r.date_init),
        toSqlNull(r.type_prod), toSqlNull(r.statut),
        toSqlNull(r.date_retrait), toSqlNull(r.motif_retrait),
      ])
      await client.query(
        `INSERT INTO retraits
         (id, n_enreg, code, dci, nom_marque, forme, dosage, conditionnement, liste,
          prescription, labo, pays, date_init, type_prod, statut, date_retrait, motif_retrait)
         VALUES ${placeholders}`,
        flat
      )
    }

    // ── Non renouvelés : tronquer et réinsérer ───────────────
    const nonRenouvIds = await previousIdsFor(client, 'non_renouveles', nonRenouveles)
    await client.query('TRUNCATE TABLE non_renouveles CASCADE')

    for (let i = 0; i < nonRenouveles.length; i += 200) {
      const batch: ParsedNonRenouvele[] = nonRenouveles.slice(i, i + 200)
      const placeholders = batch.map((_, bi) => rowPlaceholders(bi * 16, 16, 'non_renouveles')).join(',')
      const flat = batch.flatMap((r: ParsedNonRenouvele, bi: number) => [
        nonRenouvIds[i + bi],
        toSqlNull(r.n_enreg), toSqlNull(r.code), toSqlNull(r.dci), toSqlNull(r.nom_marque),
        toSqlNull(r.forme), toSqlNull(r.dosage), toSqlNull(r.conditionnement),
        toSqlNull(r.liste), toSqlNull(r.prescription),
        toSqlNull(r.labo), toSqlNull(r.pays),
        toSqlNull(r.date_init), toSqlNull(r.date_final),
        toSqlNull(r.type_prod), toSqlNull(r.statut),
      ])
      await client.query(
        `INSERT INTO non_renouveles
         (id, n_enreg, code, dci, nom_marque, forme, dosage, conditionnement, liste,
          prescription, labo, pays, date_init, date_final, type_prod, statut)
         VALUES ${placeholders}`,
        flat
      )
    }

    // ── Historique des versions (INSERT, pas TRUNCATE) ────────
    // On garde l'historique complet. Si la version existe déjà, on la met à jour.
    await client.query(`
      INSERT INTO nomenclature_versions
        (version_label, reference_date, previous_label,
         total_enregistrements, total_nouveautes,
         total_retraits, total_non_renouveles, removed_count, uploaded_file)
      VALUES ($1, $2,
        (SELECT version_label FROM nomenclature_versions
         WHERE version_label != $9
         ORDER BY reference_date DESC NULLS LAST, created_at DESC LIMIT 1),
        $3, $4, $5, $6, $7, $8)
      ON CONFLICT (version_label) DO UPDATE SET
        reference_date         = EXCLUDED.reference_date,
        total_enregistrements  = EXCLUDED.total_enregistrements,
        total_nouveautes       = EXCLUDED.total_nouveautes,
        total_retraits         = EXCLUDED.total_retraits,
        total_non_renouveles   = EXCLUDED.total_non_renouveles,
        removed_count          = EXCLUDED.removed_count,
        uploaded_file          = EXCLUDED.uploaded_file,
        created_at             = NOW()
    `, [
      versionLabel,
      refDate,
      enregistrements.length,
      addedCount,
      retraits.length,
      nonRenouveles.length,
      removedCount,
      file.name,
      versionLabel,
    ])

    await client.query('COMMIT')

    // Les fiches sont servies depuis le cache de données (lib/medicament-cache) :
    // sans cette invalidation, la nouvelle nomenclature mettrait jusqu'à 24 h à
    // apparaître sur le site.
    revalidateTag(NOMENCLATURE_TAG)
    // Index de la recherche guidée (Lab) : reconstruit à la prochaine requête de cette instance.
    invaliderGuideIndex()
    // Recherche libre : même principe.
    invaliderRechercheIndex()
    // Ontologie produit (Lab) : recalculée à la prochaine requête de cette instance.
    invaliderOntologie()
    // Référentiel terminologique : relie les nouvelles fiches à l'EDQM et à l'UCUM (sql/39_terminologies.sql).
    // Sans la migration, ou en cas d'échec, l'import reste valide : `npx tsx scripts/sync_terminologies.mts --apply`.
    try {
      await synchroniserTerminologies()
    } catch (e) {
      console.error('[upload] synchronisation des terminologies impossible', e)
    }

    return NextResponse.json({
      success: true,
      versionLabel,
      stats: {
        total_enregistrements: enregistrements.length,
        added_count:           addedCount,
        removed_count:         removedCount,
        total_retraits:        retraits.length,
        total_non_renouveles:  nonRenouveles.length,
      },
    })

  } catch (err: any) {
    await client.query('ROLLBACK').catch(() => {})
    console.error('Admin upload error:', err)
    return NextResponse.json({
      error: `Erreur lors de l'ingestion : ${err?.message ?? 'erreur inconnue'}`,
    }, { status: 500 })
  } finally {
    client.release()
  }
}
