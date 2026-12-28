/**
 * DwaDZ — Rédaction assistée des légendes Facebook (Claude).
 *
 * Le générateur (lib/facebook-content.ts) extrait des FAITS de la base
 * (chiffres, classes, médicaments, motif de retrait…). Claude ne fait que les
 * mettre en mots : trois variantes de ton (pédagogique, conversation, arabe),
 * que l'admin choisit, retouche ou ignore. Rien n'est publié sans relecture.
 *
 * Garde-fous :
 *   - Claude ne reçoit que les faits du post, et doit s'y tenir ;
 *   - chaque variante est contrôlée (chiffres absents des faits, lien écrit en
 *     dur, accroche trop longue) et les alertes sont affichées dans l'admin ;
 *   - sans ANTHROPIC_API_KEY, la fonction est simplement indisponible : les
 *     modèles de texte habituels continuent de fonctionner.
 */
import Anthropic from '@anthropic-ai/sdk'
import {
  controlerVariante, hashtagsPour, FB_APERCU_CHARS,
  type RubriqueSociale, type VarianteRedaction,
} from './social-core.ts'

export const MODELE_REDACTION = process.env.SOCIAL_REDACTION_MODEL || 'claude-opus-5-5'

export function redactionDisponible(): boolean {
  return !!(process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN)
}

export type PostARediger = {
  rubrique: RubriqueSociale
  titre: string
  corps: string
  visuel?: unknown
}

const SYSTEM = `Tu es l'éditeur de la Page Facebook de DwaDZ, la nomenclature des médicaments enregistrés en Algérie (site de référence pour les pharmaciens, les médecins et le grand public).

Ta tâche : écrire la légende d'un post à partir des FAITS fournis, extraits de la base officielle. Une image accompagne le post et reprend déjà les chiffres clés : la légende donne envie de la regarder et de cliquer, elle ne la recopie pas.

Ce qui fait un bon post ici :
- La première ligne est l'accroche : c'est souvent la seule lue, car Facebook coupe après environ ${FB_APERCU_CHARS} caractères sur mobile. Elle tient en moins de 110 caractères et pique la curiosité (une question, un fait surprenant, une situation que le lecteur connaît).
- Ensuite 2 à 5 lignes courtes, une idée par ligne, avec ce qui est utile au lecteur : pourquoi cela le concerne, à quoi l'information sert au comptoir ou à la maison.
- Trois ou quatre emoji au plus sur tout le texte, en début de ligne, jamais à la suite.
- La dernière ligne avant les hashtags invite à cliquer vers le détail (le lien est ajouté automatiquement juste après : ne l'écris pas, ne cite aucune adresse web).
- Termine par une ligne vide puis exactement les hashtags fournis, tels quels.

Exactitude, sans exception :
- N'utilise que les chiffres, noms de médicaments, laboratoires, classes et motifs présents dans les faits. N'arrondis pas et n'invente aucun chiffre, aucune date, aucune indication thérapeutique, aucun effet.
- Pas de conseil médical personnel (posologie, arrêt ou substitution d'un traitement). Si c'est pertinent, renvoie vers le pharmacien ou le médecin.
- Un retrait du marché se traite sobrement : factuel, sans alarmisme, motif cité tel qu'il est donné.
- Écris les nombres en chiffres occidentaux (0-9), y compris dans la variante arabe.
- Les noms de marque restent tels quels (en majuscules ou capitalisés comme fournis) dans toutes les langues.

Produis exactement trois variantes, dans cet ordre :
1. ton "pédagogique", langue "fr" : clair et rassurant, on apprend quelque chose.
2. ton "conversation", langue "fr" : plus direct, termine le corps par une question simple qui invite à répondre en commentaire (avant l'appel au clic).
3. ton "arabe", langue "ar" : en arabe standard simple et accessible, compréhensible par le public algérien ; mêmes règles, mêmes hashtags.`

const SCHEMA = {
  type: 'object',
  properties: {
    variantes: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          ton: { type: 'string', description: 'pédagogique | conversation | arabe' },
          langue: { type: 'string', enum: ['fr', 'ar'] },
          corps: { type: 'string', description: 'Légende complète, hashtags compris, sans lien' },
        },
        required: ['ton', 'langue', 'corps'],
        additionalProperties: false,
      },
    },
  },
  required: ['variantes'],
  additionalProperties: false,
} as const

/** Les faits transmis à Claude, aussi utilisés pour contrôler ses chiffres. */
export function faitsDuPost(post: PostARediger): string {
  return JSON.stringify(
    {
      rubrique: post.rubrique,
      sujet: post.titre,
      donnees_visuel: post.visuel ?? null,
      texte_actuel: post.corps,
    },
    null,
    2
  )
}

export class RedactionError extends Error {}

export async function redigerVariantes(
  post: PostARediger,
  opts: { consigne?: string; client?: Anthropic } = {}
): Promise<VarianteRedaction[]> {
  if (!opts.client && !redactionDisponible()) {
    throw new RedactionError('Rédaction assistée indisponible : ANTHROPIC_API_KEY n’est pas configurée.')
  }
  const client = opts.client ?? new Anthropic()
  const faits = faitsDuPost(post)
  const hashtags = hashtagsPour(post.rubrique)

  const consigne = opts.consigne?.trim()
  const demande = [
    '<faits>',
    faits,
    '</faits>',
    '',
    `Hashtags à reprendre tels quels en fin de légende : ${hashtags}`,
    consigne ? `\nConsigne de l'éditeur pour ce post : ${consigne.slice(0, 500)}` : '',
  ].join('\n')

  let response: Anthropic.Beta.Messages.BetaMessage
  try {
    response = await client.beta.messages.create({
      model: MODELE_REDACTION,
      max_tokens: 16000,
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      output_config: {
        effort: 'medium',
        format: { type: 'json_schema', schema: SCHEMA as unknown as Record<string, unknown> },
      },
      system: SYSTEM,
      messages: [{ role: 'user', content: demande }],
    })
  } catch (err) {
    if (err instanceof Anthropic.AuthenticationError) throw new RedactionError('Clé ANTHROPIC_API_KEY refusée.')
    if (err instanceof Anthropic.RateLimitError) throw new RedactionError('Trop de demandes à Claude, réessayez dans une minute.')
    if (err instanceof Anthropic.APIError) throw new RedactionError(`Erreur de l’API Claude (${err.status ?? '?'}) : ${err.message}`)
    throw err
  }

  if (response.stop_reason === 'refusal') {
    throw new RedactionError('Claude a décliné cette demande ; gardez le texte actuel ou modifiez-le à la main.')
  }
  if (response.stop_reason === 'max_tokens') {
    throw new RedactionError('Réponse incomplète de Claude, réessayez.')
  }

  const texte = response.content
    .filter((b): b is Anthropic.Beta.Messages.BetaTextBlock => b.type === 'text')
    .map((b) => b.text)
    .join('')

  let parsed: { variantes?: { ton?: unknown; langue?: unknown; corps?: unknown }[] }
  try {
    parsed = JSON.parse(texte)
  } catch {
    throw new RedactionError('Réponse de Claude illisible, réessayez.')
  }

  const variantes: VarianteRedaction[] = (parsed.variantes ?? [])
    .filter((v) => typeof v?.corps === 'string' && v.corps.trim())
    .slice(0, 3)
    .map((v) => {
      const corps = String(v.corps).trim()
      return {
        ton: typeof v.ton === 'string' ? v.ton : 'variante',
        langue: v.langue === 'ar' ? 'ar' : 'fr',
        corps,
        alertes: controlerVariante(corps, faits),
      }
    })

  if (!variantes.length) throw new RedactionError('Claude n’a proposé aucune variante, réessayez.')
  return variantes
}
