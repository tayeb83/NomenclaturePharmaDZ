/**
 * Importe les RCP de référence relus dans documents.csv (produit par scripts/match_rcp_reference.mts).
 * Rien n'est écrit sans --apply : sans lui, tout s'exécute dans une transaction annulée à la fin.
 *
 *   DATABASE_URL=... npx tsx scripts/import_rcp_reference.mts rcp_reference/documents.csv --relecteur "Nom"          # essai à blanc
 *   DATABASE_URL=... npx tsx scripts/import_rcp_reference.mts rcp_reference/documents.csv --relecteur "Nom" --apply  # écrit
 *
 * Colonne « decision », à remplir dans Excel (.csv ou .xlsx) :
 *   oui    rattache le RCP aux fiches « auto »
 *   tout   aussi aux fiches « probables »
 *   non    refusé ; vide : pas encore relu. Rien n'est importé.
 * Une décision prise dans l'admin (fiche rejetée, document retiré, référence posée pour la substance) n'est jamais modifiée.
 * Prérequis : sql/26, sql/27 et sql/43.
 */
import { lireDecisions, importerReferences } from '../lib/rcp-reference-import.ts'
import { cleanText } from '../lib/rcp-reference.ts'
import { lireTableur } from './tableur.mts'

const args = process.argv.slice(2)
const i = args.indexOf('--relecteur')
const relecteur = i >= 0 ? cleanText(args[i + 1], 80) : null
const fichier = args.find((a, k) => !a.startsWith('--') && (i < 0 || k !== i + 1))
const apply = args.includes('--apply')
const arreter = (message: string): never => { console.error(message); process.exit(1) }

async function main() {
  if (!fichier) return arreter('Indiquez le fichier relu : rcp_reference/documents.csv')
  if (!relecteur || relecteur.startsWith('--')) return arreter('Indiquez qui a relu : --relecteur "Nom" (dépôt tracé).')
  if (!process.env.DATABASE_URL) return arreter('DATABASE_URL absent.')

  const lu = lireDecisions(lireTableur(fichier))
  console.log(`${lu.lignes.length} RCP acceptés, ${lu.refusees} refusés, ${lu.sansDecision} sans décision.`)
  if (lu.erreurs.length) {
    console.error(`${lu.erreurs.length} erreur(s) dans ${fichier}, rien n'est importé :`)
    for (const e of lu.erreurs.slice(0, 30)) console.error(`  ${e}`)
    return process.exit(1)
  }
  if (!lu.lignes.length) return console.log('Rien à importer : remplissez la colonne « decision » (oui, tout ou non).')

  const { default: pg } = await import('pg')
  const db = new pg.Client({ connectionString: process.env.DATABASE_URL })
  await db.connect()
  try {
    const { rows: [t] } = await db.query(
      `SELECT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = current_schema() AND table_name = 'rcp_documents' AND column_name = 'origine') AS ok`)
    if (!t.ok) throw new Error('Appliquez d\'abord sql/26_rcp_anpp.sql, sql/27_rcp_faits.sql et sql/43_rcp_reference.sql.')
    await db.query('BEGIN')
    const bilan = await importerReferences(db, lu.lignes, relecteur)
    await db.query(apply ? 'COMMIT' : 'ROLLBACK')
    for (const [k, v] of Object.entries(bilan)) if (v) console.log(`  ${k.replace(/_/g, ' ')} : ${v}`)
    console.log(apply ? 'Écrit en base. Dans /admin/rcp, cliquez « Actualiser le site » pour l\'afficher tout de suite.'
      : 'Essai à blanc : rien n\'a été écrit. Ajoutez --apply pour importer.')
  } finally { await db.end() } // une erreur ferme la connexion : la transaction est annulée
}
main().catch(e => arreter(e instanceof Error ? e.message : String(e)))
