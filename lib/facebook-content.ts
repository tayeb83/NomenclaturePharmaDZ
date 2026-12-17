/**
 * DwaDZ — Générateur de contenu éditorial pour la Page Facebook.
 *
 * Objectif : produire, tous les 2-3 jours, un post thématique sur la
 * nomenclature pharmaceutique algérienne, avec un lien vers le site (c'est
 * l'aperçu du lien qui ramène le trafic — pas besoin de générer d'image).
 *
 * Quatre rubriques (choisies par l'éditeur) :
 *   - 'classe'    : « Tous les antidépresseurs / antidiabétiques… en Algérie »
 *   - 'algerie'   : focus 🇩🇿 sur les médicaments fabriqués localement
 *   - 'retrait'   : alerte sur les derniers retraits du marché (avec motif)
 *   - 'nouveaute' : nouveautés de l'année + chiffres clés de la nomenclature
 *
 * Une cinquième rubrique, 'demande' (médicaments recherchés), suit son propre
 * rythme : un brouillon par jour, créé par /api/cron/demandes-daily depuis les
 * demandes actives (lib/demandes.ts). Elle ne fait pas partie de la rotation et
 * ne compte pas dans la file des posts thématiques.
 *
 * Le générateur alimente une file d'attente (table social_content_queue). Un cron
 * « prepare » maintient quelques brouillons d'avance ; l'admin les relit /
 * valide ; un cron « publish » envoie les posts approuvés à échéance.
 */

import { query, queryOne } from './db'
import { getStats, getLastRetraits } from './queries'
import type { Retrait } from './db-types'
import type { IconKind } from './garde-ornaments'
import {
  appUrl, normalizeLien, lienTrace, composeMessageAvecLien, hashtagsPour, hashtagTheme,
  type FbStats, type VarianteRedaction,
} from './social-core'

export { normalizeLien }

export type Rubrique = 'classe' | 'algerie' | 'retrait' | 'nouveaute' | 'demande'

/**
 * Contenu structuré de l'image jointe au post (voir lib/social-visual.tsx).
 * Le texte de la légende reste libre et éditable ; l'image, elle, est
 * dessinée depuis ces données.
 */
export type PostVisual = {
  icon: IconKind | 'emblem'
  /** Rubrique, en grand dans l'en-tête */
  kicker: string
  /** Sujet : classe, médicament, périmètre… */
  headline: string
  subtitle?: string
  /** Chiffres clés affichés en grand (1 à 4) */
  stats?: { value: string; label: string }[]
  /** Puces (exemples de médicaments, laboratoires…) */
  tags?: string[]
  tagsLabel?: string
  /** Encadré de texte (motif d'un retrait…) */
  note?: { label: string; text: string }
  accent?: 'teal' | 'red'
  /** Texte du bouton d'appel à l'action */
  cta: string
}

export type PostCandidate = {
  rubrique: Rubrique
  titre: string
  /** Corps éditable du post (sans le lien) */
  corps: string
  /** Lien vers le site (l'aperçu Facebook en est tiré) */
  lien: string | null
  /** Clé de déduplication (rubrique:sujet) */
  dedupKey: string
  /** Données de l'image jointe */
  visuel?: PostVisual
}

export type SocialPost = {
  id: number
  rubrique: Rubrique
  titre: string
  corps: string
  lien: string | null
  statut: 'draft' | 'approuve' | 'publie' | 'ignore'
  scheduled_for: string | null
  published_at: string | null
  fb_post_id: string | null
  error: string | null
  dedup_key: string | null
  /** Absent tant que sql/22_social_visuel.sql n'est pas appliqué. */
  visuel?: PostVisual | null
  /** Colonnes de sql/48_social_qualite.sql (absentes avant la migration). */
  lien_commentaire?: boolean
  variantes?: VarianteRedaction[] | null
  fb_stats?: FbStats | null
  fb_stats_at?: string | null
  created_at: string
  updated_at: string
}


/** Fragment SQL : un enregistrement est « fabriqué en Algérie » si son pays de
 *  fabrication contient « algerie » (insensible aux accents/casse). */
const IS_ALGERIA_SQL = `LOWER(unaccent(COALESCE(e.pays, ''))) LIKE '%algerie%'`

// ─── Déduplication / rotation ────────────────────────────────────────────────

/** Clés de sujet déjà présentes en file (tous statuts sauf 'ignore'). On évite
 *  ainsi de reproposer un sujet déjà couvert ou en attente. */
async function usedDedupKeys(rubrique?: Rubrique): Promise<Set<string>> {
  const rows = rubrique
    ? await query<{ dedup_key: string }>(
        `SELECT dedup_key FROM social_content_queue WHERE dedup_key IS NOT NULL AND statut <> 'ignore' AND rubrique = $1`,
        [rubrique]
      )
    : await query<{ dedup_key: string }>(
        `SELECT dedup_key FROM social_content_queue WHERE dedup_key IS NOT NULL AND statut <> 'ignore'`
      )
  return new Set(rows.map((r) => r.dedup_key))
}

// ─── Exemples parlants ───────────────────────────────────────────────────────

/**
 * Les marques (ou laboratoires) d'une classe ATC les plus connues du public :
 * d'abord les plus consultées sur le site (clics de recherche des 6 derniers
 * mois), puis celles qui ont le plus de présentations. Sans la table d'analyse,
 * seul le second critère s'applique. Avant, on prenait les 4 premières par
 * ordre alphabétique, rarement les plus parlantes.
 */
async function exemplesPopulaires(
  codeAtc: string,
  opts: { champ: 'nom_marque' | 'labo'; algerieSeulement?: boolean; limite?: number }
): Promise<string[]> {
  const champ = opts.champ === 'labo' ? 'e.labo' : 'e.nom_marque'
  const filtreAlgerie = opts.algerieSeulement ? `AND ${IS_ALGERIA_SQL}` : ''
  const params = [codeAtc, opts.limite ?? 4]
  const base = (avecClics: boolean) => `
    SELECT INITCAP(LOWER(TRIM(${champ}))) AS nom
    FROM enregistrements e
    JOIN (SELECT DISTINCT dci FROM dci_atc_mapping WHERE code_atc LIKE $1 || '%') m
      ON m.dci = UPPER(TRIM(e.dci))
    ${avecClics ? `LEFT JOIN (
      SELECT result_id, COUNT(*) AS n FROM search_click_events
      WHERE result_source = 'enregistrement' AND created_at >= NOW() - INTERVAL '180 days'
      GROUP BY result_id
    ) c ON c.result_id = e.id` : ''}
    WHERE ${champ} IS NOT NULL AND TRIM(${champ}) <> '' ${filtreAlgerie}
    GROUP BY 1
    ORDER BY ${avecClics ? 'COALESCE(SUM(c.n), 0) DESC,' : ''} COUNT(*) DESC, 1
    LIMIT $2`
  try {
    const rows = await query<{ nom: string }>(base(true), params)
    return rows.map((r) => r.nom)
  } catch (err: any) {
    if (err?.code !== '42P01') throw err // table d'analyse absente : critère simple
    const rows = await query<{ nom: string }>(base(false), params)
    return rows.map((r) => r.nom)
  }
}

// ─── Rubrique 1 : classe thérapeutique ───────────────────────────────────────

type AtcClassRow = {
  code: string
  label_fr: string | null
  nb_dci: number
  nb_produits: number
  nb_algerie: number
}

/**
 * Pioche une classe thérapeutique ATC (niveau 3 — le niveau des noms parlants :
 * « antidépresseurs », « antidiabétiques »…) pas encore couverte, ayant assez de
 * médicaments en nomenclature pour un post intéressant.
 */
export async function genClasseTherapeutique(): Promise<PostCandidate | null> {
  const used = await usedDedupKeys('classe')
  const excluded = [...used].map((k) => k.replace(/^classe:/, ''))

  const rows = await query<AtcClassRow>(
    `
    SELECT
      a.code,
      a.label_fr,
      COUNT(DISTINCT m.dci)::INT                                  AS nb_dci,
      COUNT(e.id)::INT                                            AS nb_produits,
      COUNT(e.id) FILTER (WHERE ${IS_ALGERIA_SQL})::INT           AS nb_algerie
    FROM atc_codes a
    JOIN dci_atc_mapping m ON m.code_atc LIKE a.code || '%'
    LEFT JOIN enregistrements e ON UPPER(TRIM(e.dci)) = m.dci
    WHERE a.niveau = 3
      AND a.label_fr IS NOT NULL
      AND ($1::text[] IS NULL OR a.code <> ALL($1))
    GROUP BY a.code, a.label_fr
    HAVING COUNT(e.id) >= 5
    ORDER BY RANDOM()
    LIMIT 1
    `,
    [excluded.length ? excluded : null]
  )

  const c = rows[0]
  if (!c) return null

  const label = (c.label_fr || c.code).trim()
  const lien = `${appUrl()}/classes-therapeutiques/${c.code}`
  const exemples = await exemplesPopulaires(c.code, { champ: 'nom_marque' })

  // Accroche en question, puis la réponse chiffrée : on a envie de lire la suite.
  const lignes: string[] = []
  lignes.push(`💊 Combien de médicaments de la classe « ${label} » sont enregistrés en Algérie ?`)
  lignes.push('')
  lignes.push(
    `👉 ${fmtNum(c.nb_produits)} ! Répartis sur ${fmtNum(c.nb_dci)} substance${plural(c.nb_dci)} active${plural(c.nb_dci)}.`
  )
  if (c.nb_algerie > 0) {
    lignes.push(`🇩🇿 Dont ${fmtNum(c.nb_algerie)} fabriqué${plural(c.nb_algerie)} en Algérie.`)
  }
  if (exemples.length) {
    lignes.push(`✨ Par exemple : ${exemples.join(', ')}…`)
  }
  lignes.push('')
  lignes.push('🔎 La liste complète, avec laboratoires et détails :')
  lignes.push('')
  lignes.push(hashtagsPour('classe', hashtagTheme(label)))

  const stats = [
    { value: fmtNum(c.nb_produits), label: `médicament${plural(c.nb_produits)} enregistré${plural(c.nb_produits)}` },
    { value: fmtNum(c.nb_dci), label: `substance${plural(c.nb_dci)} active${plural(c.nb_dci)}` },
  ]
  if (c.nb_algerie > 0) stats.push({ value: fmtNum(c.nb_algerie), label: `fabriqué${plural(c.nb_algerie)} en Algérie` })

  return {
    rubrique: 'classe',
    titre: `Classe : ${capitalize(label)} (${c.code})`,
    corps: lignes.join('\n'),
    lien,
    dedupKey: `classe:${c.code}`,
    visuel: {
      icon: 'pill',
      kicker: 'Classe thérapeutique',
      headline: capitalize(label),
      subtitle: `disponibles en Algérie · ATC ${c.code}`,
      stats,
      tags: exemples,
      tagsLabel: 'Par exemple',
      cta: 'Voir la liste complète',
    },
  }
}

// ─── Rubrique 2 : fabriqué en Algérie 🇩🇿 ─────────────────────────────────────

/**
 * Focus sur une classe thérapeutique où la production locale est significative :
 * « le diabète soigné localement », etc.
 */
export async function genFabriqueEnAlgerie(): Promise<PostCandidate | null> {
  const used = await usedDedupKeys('algerie')
  const excluded = [...used].map((k) => k.replace(/^algerie:/, ''))

  const rows = await query<AtcClassRow>(
    `
    SELECT
      a.code,
      a.label_fr,
      COUNT(DISTINCT m.dci)::INT                                  AS nb_dci,
      COUNT(e.id)::INT                                            AS nb_produits,
      COUNT(e.id) FILTER (WHERE ${IS_ALGERIA_SQL})::INT           AS nb_algerie
    FROM atc_codes a
    JOIN dci_atc_mapping m ON m.code_atc LIKE a.code || '%'
    LEFT JOIN enregistrements e ON UPPER(TRIM(e.dci)) = m.dci
    WHERE a.niveau = 3
      AND a.label_fr IS NOT NULL
      AND ($1::text[] IS NULL OR a.code <> ALL($1))
    GROUP BY a.code, a.label_fr
    HAVING COUNT(e.id) FILTER (WHERE ${IS_ALGERIA_SQL}) >= 3
    ORDER BY RANDOM()
    LIMIT 1
    `,
    [excluded.length ? excluded : null]
  )

  const c = rows[0]
  if (!c) return null

  const label = (c.label_fr || c.code).trim()
  const lien = `${appUrl()}/classes-therapeutiques/${c.code}`
  const labos = await exemplesPopulaires(c.code, { champ: 'labo', algerieSeulement: true })
  const part = c.nb_produits > 0 ? Math.round((c.nb_algerie / c.nb_produits) * 100) : 0

  const lignes: string[] = []
  lignes.push(`🇩🇿 Made in Algeria : et si on parlait de production locale ?`)
  lignes.push('')
  lignes.push(
    `Dans la classe « ${label} », ${fmtNum(c.nb_algerie)} médicament${plural(c.nb_algerie)} ${
      c.nb_algerie > 1 ? 'sont fabriqués' : 'est fabriqué'
    } en Algérie${part ? ` — soit ${part}% de l'offre` : ''} 💪`
  )
  if (labos.length) {
    lignes.push(`🏭 Laboratoires locaux : ${labos.join(', ')}…`)
  }
  lignes.push('')
  lignes.push('🔎 Le détail des médicaments fabriqués localement :')
  lignes.push('')
  lignes.push(hashtagsPour('algerie', hashtagTheme(label)))

  const stats = [{ value: fmtNum(c.nb_algerie), label: `médicament${plural(c.nb_algerie)} produit${plural(c.nb_algerie)} localement` }]
  if (part) stats.push({ value: `${part}%`, label: "de l'offre de la classe" })
  stats.push({ value: fmtNum(c.nb_produits), label: `médicament${plural(c.nb_produits)} au total` })

  return {
    rubrique: 'algerie',
    titre: `Fabriqué en Algérie : ${capitalize(label)} (${c.code})`,
    corps: lignes.join('\n'),
    lien,
    dedupKey: `algerie:${c.code}`,
    visuel: {
      icon: 'emblem',
      kicker: 'Fabriqué en Algérie',
      headline: capitalize(label),
      subtitle: `la production algérienne · ATC ${c.code}`,
      stats,
      tags: labos,
      tagsLabel: 'Laboratoires locaux',
      cta: 'Voir les médicaments locaux',
    },
  }
}

// ─── Rubrique 3 : alerte retraits ────────────────────────────────────────────

/**
 * Signale le retrait du marché le plus récent pas encore posté. Rubrique
 * « d'actualité » : ne produit un post que s'il y a du nouveau.
 */
export async function genAlerteRetraits(): Promise<PostCandidate | null> {
  const used = await usedDedupKeys('retrait')
  const recents = await getLastRetraits(15)

  const r: Retrait | undefined = recents.find((x) => !used.has(`retrait:${retraitKey(x)}`))
  if (!r) return null

  const lien = `${appUrl()}/retraits`
  const nom = [r.nom_marque, r.dosage].filter(Boolean).join(' ')

  const lignes: string[] = []
  lignes.push('⚠️ ALERTE — Retrait du marché')
  lignes.push('')
  lignes.push(`💊 ${nom} (${r.dci})${r.labo ? ` — ${r.labo}` : ''}`)
  if (r.motif_retrait) {
    lignes.push(`📌 Motif : ${r.motif_retrait}`)
  }
  lignes.push('')
  lignes.push('🔁 Pharmaciens, patients : vérifiez votre stock et partagez l\'info autour de vous.')
  lignes.push('👉 Tous les retraits recensés :')
  lignes.push('')
  lignes.push(hashtagsPour('retrait'))

  return {
    rubrique: 'retrait',
    titre: `Retrait : ${nom}`,
    corps: lignes.join('\n'),
    lien,
    dedupKey: `retrait:${retraitKey(r)}`,
    visuel: {
      icon: 'alert',
      kicker: 'Retrait du marché',
      headline: nom,
      subtitle: `${r.dci}${r.labo ? ` · ${r.labo}` : ''}`,
      note: r.motif_retrait
        ? { label: 'Motif du retrait', text: r.motif_retrait }
        : { label: 'À savoir', text: 'Vérifiez votre armoire à pharmacie et votre stock.' },
      accent: 'red',
      cta: 'Tous les retraits',
    },
  }
}

function retraitKey(r: Retrait): string {
  return String(r.id)
}

// ─── Rubrique 4 : nouveautés & chiffres ──────────────────────────────────────

/**
 * Alterne entre deux formats : un instantané chiffré de la nomenclature, et le
 * point sur les nouveautés de l'année. Dédupliqué par mois pour rester frais.
 */
export async function genNouveautesChiffres(): Promise<PostCandidate | null> {
  const used = await usedDedupKeys('nouveaute')
  const now = new Date()
  const moisKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`

  const stats = await getStats()

  // Deux variantes possibles ce mois-ci : stats globales, ou nouveautés.
  const variantStats = `nouveaute:stats:${moisKey}`
  const variantNew = `nouveaute:new:${moisKey}`

  if (!used.has(variantNew) && stats.total_nouveautes > 0) {
    const lien = `${appUrl()}/nouveautes`
    const n = stats.total_nouveautes
    const lignes = [
      '🆕 Du nouveau dans la nomenclature algérienne !',
      '',
      `${fmtNum(n)} nouveau${plural(n, 'x')} médicament${plural(n)} ${
        n > 1 ? 'ont été enregistrés' : 'a été enregistré'
      } récemment${stats.last_version ? ` (version ${stats.last_version})` : ''} 💊`,
      '',
      '👀 Découvrez lesquels :',
      '',
      hashtagsPour('nouveaute'),
    ]
    return {
      rubrique: 'nouveaute',
      titre: `Nouveautés (${moisKey})`,
      corps: lignes.join('\n'),
      lien,
      dedupKey: variantNew,
      visuel: {
        icon: 'sparkle',
        kicker: 'Nouveautés',
        headline: 'Nomenclature algérienne',
        subtitle: stats.last_version ? `version ${stats.last_version}` : 'derniers enregistrements',
        stats: [{ value: fmtNum(n), label: `nouveau${plural(n, 'x')} médicament${plural(n)} enregistré${plural(n)}` }],
        cta: 'Découvrir les nouveautés',
      },
    }
  }

  if (!used.has(variantStats)) {
    const lien = `${appUrl()}/`
    const pct =
      stats.total_enregistrements > 0
        ? Math.round((stats.fabriques_algerie / stats.total_enregistrements) * 100)
        : 0
    const lignes = [
      '📊 La pharmacie algérienne en chiffres : ça donne le tournis !',
      '',
      `💊 ${fmtNum(stats.total_enregistrements)} médicaments enregistrés`,
      `🧪 ${fmtNum(stats.dci_uniques)} substances actives (DCI)`,
      `🇩🇿 ${fmtNum(stats.fabriques_algerie)} fabriqués en Algérie${pct ? ` (${pct}%)` : ''}`,
      `⚠️ ${fmtNum(stats.total_retraits)} retraits recensés`,
      '',
      '🔎 Explorez toute la base :',
      '',
      hashtagsPour('nouveaute'),
    ]
    return {
      rubrique: 'nouveaute',
      titre: `Chiffres clés (${moisKey})`,
      corps: lignes.join('\n'),
      lien,
      dedupKey: variantStats,
      visuel: {
        icon: 'chart',
        kicker: 'Chiffres clés',
        headline: 'Nomenclature algérienne',
        subtitle: 'la base en un coup d’œil',
        stats: [
          { value: fmtNum(stats.total_enregistrements), label: 'médicaments enregistrés' },
          { value: fmtNum(stats.dci_uniques), label: 'substances actives' },
          { value: fmtNum(stats.fabriques_algerie), label: `fabriqués en Algérie${pct ? ` (${pct}%)` : ''}` },
          { value: fmtNum(stats.total_retraits), label: 'retraits recensés' },
        ],
        cta: 'Explorer la base',
      },
    }
  }

  return null
}

// ─── Orchestration ───────────────────────────────────────────────────────────

const GENERATORS: Record<Rubrique, () => Promise<PostCandidate | null>> = {
  classe: genClasseTherapeutique,
  algerie: genFabriqueEnAlgerie,
  retrait: genAlerteRetraits,
  nouveaute: genNouveautesChiffres,
  // Rubrique pilotée par son propre cron (lib/demandes.ts::preparerPostDuJour).
  demande: async () => null,
}

/** Ordre de rotation par défaut des rubriques thématiques ('demande' en est exclue). */
export const RUBRIQUE_ROTATION: Rubrique[] = ['classe', 'algerie', 'retrait', 'nouveaute']

/**
 * Génère un candidat pour une rubrique donnée (ou null si épuisée/rien de neuf).
 */
export async function generateForRubrique(rubrique: Rubrique): Promise<PostCandidate | null> {
  return GENERATORS[rubrique]()
}

/**
 * Génère le prochain candidat en faisant tourner les rubriques à partir d'une
 * rubrique de départ. Saute celles qui n'ont rien à proposer.
 */
export async function generateNextCandidate(startFrom?: Rubrique): Promise<PostCandidate | null> {
  const start = startFrom ? RUBRIQUE_ROTATION.indexOf(startFrom) : 0
  for (let i = 0; i < RUBRIQUE_ROTATION.length; i++) {
    const rubrique = RUBRIQUE_ROTATION[(start + i) % RUBRIQUE_ROTATION.length]
    const candidate = await generateForRubrique(rubrique)
    if (candidate) return candidate
  }
  return null
}

// ─── File d'attente (CRUD) ───────────────────────────────────────────────────

/** Insère un candidat en brouillon. Ignore silencieusement les doublons de
 *  dedup_key (contrainte UNIQUE). Retourne le post créé, ou null si doublon. */
export async function enqueueCandidate(
  candidate: PostCandidate,
  scheduledFor: Date
): Promise<SocialPost | null> {
  const base = [
    candidate.rubrique,
    candidate.titre,
    candidate.corps,
    candidate.lien,
    scheduledFor.toISOString(),
    candidate.dedupKey,
  ]
  try {
    return await queryOne<SocialPost>(
      `
      INSERT INTO social_content_queue (rubrique, titre, corps, lien, scheduled_for, dedup_key, visuel)
      VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb)
      ON CONFLICT (dedup_key) DO NOTHING
      RETURNING *
      `,
      [...base, candidate.visuel ? JSON.stringify(candidate.visuel) : null]
    )
  } catch (err: any) {
    // Colonne `visuel` absente (migration 22 pas encore appliquée) : on
    // enregistre le brouillon sans ; l'image sera déduite du texte.
    if (err?.code !== '42703') throw err
    return queryOne<SocialPost>(
      `
      INSERT INTO social_content_queue (rubrique, titre, corps, lien, scheduled_for, dedup_key)
      VALUES ($1, $2, $3, $4, $5, $6)
      ON CONFLICT (dedup_key) DO NOTHING
      RETURNING *
      `,
      base
    )
  }
}

/** Nombre de posts encore « en attente » (brouillon ou approuvé, non publiés). */
export async function pendingCount(): Promise<number> {
  const row = await queryOne<{ n: string }>(
    `SELECT COUNT(*)::text AS n FROM social_content_queue
     WHERE statut IN ('draft', 'approuve') AND rubrique <> 'demande'`
  )
  return parseInt(row?.n ?? '0', 10)
}

/** Date de publication la plus lointaine déjà planifiée (pour enchaîner). */
export async function lastScheduledDate(): Promise<Date | null> {
  const row = await queryOne<{ scheduled_for: string | null }>(
    `SELECT scheduled_for FROM social_content_queue
     WHERE statut IN ('draft', 'approuve') AND scheduled_for IS NOT NULL AND rubrique <> 'demande'
     ORDER BY scheduled_for DESC LIMIT 1`
  )
  return row?.scheduled_for ? new Date(row.scheduled_for) : null
}

export async function listPosts(limit = 80): Promise<SocialPost[]> {
  return query<SocialPost>(
    `SELECT * FROM social_content_queue
     ORDER BY
       CASE statut WHEN 'draft' THEN 0 WHEN 'approuve' THEN 1 WHEN 'publie' THEN 2 ELSE 3 END,
       scheduled_for ASC NULLS LAST, created_at DESC
     LIMIT $1`,
    [limit]
  )
}

export async function getPost(id: number): Promise<SocialPost | null> {
  return queryOne<SocialPost>(`SELECT * FROM social_content_queue WHERE id = $1`, [id])
}

/** Colonnes JSONB : sérialisées explicitement (node-pg transformerait un tableau en ARRAY). */
const JSON_COLUMNS = new Set(['visuel', 'variantes', 'fb_stats'])

export type PostEdits = Partial<Pick<SocialPost,
  'corps' | 'titre' | 'lien' | 'statut' | 'scheduled_for' | 'visuel' | 'lien_commentaire' | 'variantes' | 'dedup_key'
>>

export async function updatePost(id: number, fields: PostEdits): Promise<SocialPost | null> {
  const sets: string[] = []
  const values: any[] = []
  let i = 1
  for (const [key, val] of Object.entries(fields)) {
    if (val === undefined) continue
    if (JSON_COLUMNS.has(key)) {
      sets.push(`${key} = $${i++}::jsonb`)
      values.push(val === null ? null : JSON.stringify(val))
    } else {
      sets.push(`${key} = $${i++}`)
      values.push(val)
    }
  }
  if (!sets.length) return getPost(id)
  sets.push(`updated_at = NOW()`)
  values.push(id)
  return queryOne<SocialPost>(
    `UPDATE social_content_queue SET ${sets.join(', ')} WHERE id = $${i} RETURNING *`,
    values
  )
}

/**
 * Remplace le sujet d'un brouillon par un autre de la même rubrique (le sujet
 * actuel, déjà en file, est exclu par la déduplication). Retourne null s'il
 * n'y a plus rien de neuf à proposer dans cette rubrique.
 */
export async function regenererBrouillon(post: SocialPost): Promise<SocialPost | null> {
  if (post.rubrique === 'demande') return null
  const candidate = await generateForRubrique(post.rubrique)
  if (!candidate) return null
  return updatePost(post.id, {
    titre: candidate.titre,
    corps: candidate.corps,
    lien: candidate.lien,
    dedup_key: candidate.dedupKey,
    visuel: candidate.visuel ?? null,
    variantes: null,
  })
}

/** Posts publiés récemment, à relever sur Facebook (les moins récemment relevés d'abord). */
export async function postsARelever(jours = 30, limite = 15): Promise<SocialPost[]> {
  return query<SocialPost>(
    `SELECT * FROM social_content_queue
     WHERE statut = 'publie' AND fb_post_id IS NOT NULL AND fb_post_id <> ''
       AND published_at >= NOW() - ($1 || ' days')::interval
     ORDER BY fb_stats_at ASC NULLS FIRST, published_at DESC
     LIMIT $2`,
    [String(jours), limite]
  )
}

export async function saveStats(id: number, stats: FbStats): Promise<void> {
  await query(
    `UPDATE social_content_queue SET fb_stats = $2::jsonb, fb_stats_at = NOW() WHERE id = $1`,
    [id, JSON.stringify(stats)]
  )
}

/**
 * Prochain post approuvé dont l'échéance est passée (à publier maintenant).
 * `flux` sépare les deux rythmes : 'themes' (rubriques thématiques, tous les
 * 2-3 jours) et 'demandes' (un post par jour). Sans `flux`, tout flux confondu.
 */
export async function getNextDuePost(flux?: 'themes' | 'demandes'): Promise<SocialPost | null> {
  const filtre =
    flux === 'demandes' ? `AND rubrique = 'demande'` :
    flux === 'themes' ? `AND rubrique <> 'demande'` : ''
  return queryOne<SocialPost>(
    `SELECT * FROM social_content_queue
     WHERE statut = 'approuve'
       AND (scheduled_for IS NULL OR scheduled_for <= NOW())
       ${filtre}
     ORDER BY scheduled_for ASC NULLS FIRST
     LIMIT 1`
  )
}

export async function markPublished(id: number, fbPostId: string): Promise<void> {
  await query(
    `UPDATE social_content_queue SET statut = 'publie', published_at = NOW(), fb_post_id = $2, error = NULL, updated_at = NOW() WHERE id = $1`,
    [id, fbPostId]
  )
}

export async function markError(id: number, error: string): Promise<void> {
  await query(
    `UPDATE social_content_queue SET error = $2, updated_at = NOW() WHERE id = $1`,
    [id, error.slice(0, 500)]
  )
}

/**
 * Message final Facebook : corps + lien tracé (UTM) sur le domaine courant,
 * placé avant les hashtags. En mode « lien en premier commentaire », la
 * légende part sans lien (voir lib/social-publish.ts).
 */
export function composeMessage(
  post: Pick<SocialPost, 'corps' | 'lien'> & Partial<Pick<SocialPost, 'id' | 'rubrique' | 'lien_commentaire'>>
): string {
  if (post.lien_commentaire) return post.corps
  return composeMessageAvecLien(post.corps, lienDuPost(post))
}

/** Lien publié pour un post : domaine courant + paramètres UTM. */
export function lienDuPost(
  post: Pick<SocialPost, 'lien'> & Partial<Pick<SocialPost, 'id' | 'rubrique'>>
): string | null {
  return lienTrace(post.lien, { rubrique: post.rubrique, postId: post.id ?? null })
}

// ─── Utilitaires de formatage ────────────────────────────────────────────────

function plural(n: number, suffix = 's'): string {
  return n > 1 ? suffix : ''
}

/** 12 345 → « 12 345 » (espace insécable : présent dans les polices des visuels). */
function fmtNum(n: number): string {
  return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '\u00a0')
}

function capitalize(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1)
}
