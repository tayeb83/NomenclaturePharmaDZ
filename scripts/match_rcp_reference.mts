/**
 * Propose un RCP de référence (BDPM France, EMA) pour chaque fiche de la nomenclature.
 * N'écrit rien en base et ne télécharge aucun RCP : seulement les listes officielles, puis des liens à relire.
 *
 *   # depuis la base (enregistrements, dci_atc_mapping ; signale les fiches qui ont déjà un RCP de l'ANPP)
 *   DATABASE_URL=... npx tsx scripts/match_rcp_reference.mts --db
 *   # depuis un export CSV : colonnes dci, nom_marque, forme, dosage ; facultatives id, n_enreg, code, labo, code_atc
 *   npx tsx scripts/match_rcp_reference.mts --csv nomenclature.csv
 *
 * Options : --out DOSSIER (défaut rcp_reference), --actualiser (retélécharge les listes ; sinon gardées 7 jours).
 *
 * Sorties :
 *   documents.csv      une ligne par RCP proposé, le plus utile d'abord, avec ses fiches (n_enreg|code) : la liste à relire
 *                      Remplir « decision » (oui, tout, non), puis scripts/import_rcp_reference.mts
 *   fiches.csv         une ligne par fiche de la nomenclature : statut, RCP proposé, ce qui diffère
 *   non_trouvees.csv   DCI sans RCP proposé, les plus fréquentes d'abord
 *   bilan.json         compteurs, sources et dates
 * Statuts : auto (tout concorde), probable (à valider), substance_seule et aucune (rien de proposé). Voir lib/rcp-sources-core.ts.
 */
import { copyFileSync, existsSync, mkdirSync, readFileSync, renameSync, statSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { BDPM, indexer, lireBdpm, lireEma, rapprocher, type FicheNom, type Resultat, type Statut } from '../lib/rcp-sources-core.ts'
import { lireTableur } from './tableur.mts'

const arg = (nom: string): string | null => {
  const i = process.argv.indexOf(nom)
  return i > 0 ? process.argv[i + 1] ?? null : null
}
const has = (nom: string) => process.argv.includes(nom)
const arreter = (message: string): never => { console.error(message); process.exit(1) }

const out = arg('--out') ?? 'rcp_reference'
const fichierCsv = arg('--csv')
if (!has('--db') === !fichierCsv) arreter('Indiquez la nomenclature : --db (avec DATABASE_URL) ou --csv fichier.csv')

// ─── Listes officielles ──────────────────────────────────────────────────────
const EMA = 'https://www.ema.europa.eu/en/documents/report'
const LISTES: Record<string, string> = {
  'CIS_bdpm.txt': `${BDPM}/download/file/CIS_bdpm.txt`,
  'CIS_COMPO_bdpm.txt': `${BDPM}/download/file/CIS_COMPO_bdpm.txt`,
  'CIS_GENER_bdpm.txt': `${BDPM}/download/file/CIS_GENER_bdpm.txt`,
  'ema_medicaments.json': `${EMA}/medicines-output-medicines_json-report_en.json`,
  'ema_documents.json': `${EMA}/documents-output-epar_documents_json-report_en.json`,
}
const SEPT_JOURS = 7 * 86_400_000

async function liste(nom: string): Promise<{ octets: Buffer; date: string }> {
  const chemin = join(out, 'sources', nom)
  if (has('--actualiser') || !existsSync(chemin) || Date.now() - statSync(chemin).mtimeMs > SEPT_JOURS) {
    const r = await fetch(LISTES[nom], { headers: { 'User-Agent': 'DwaDZ-rapprochement-RCP/1.0' }, signal: AbortSignal.timeout(120_000) })
    const octets = Buffer.from(await r.arrayBuffer())
    // une page d'erreur HTML servie en 200 ne doit pas remplacer la liste
    if (!r.ok || octets.length < 100_000 || octets.subarray(0, 200).toString('latin1').trimStart().startsWith('<')) throw new Error(`${LISTES[nom]} : réponse inattendue (HTTP ${r.status}, ${octets.length} octets)`)
    writeFileSync(`${chemin}.tmp`, octets)
    renameSync(`${chemin}.tmp`, chemin)
  }
  return { octets: readFileSync(chemin), date: statSync(chemin).mtime.toISOString().slice(0, 10) }
}
const texte = (b: Buffer) => new TextDecoder('windows-1252').decode(b) // encodage des fichiers de la BDPM
const donnees = (b: Buffer) => { const d = JSON.parse(b.toString('utf8')); return Array.isArray(d) ? d : d.data }

// ─── Nomenclature ────────────────────────────────────────────────────────────
const fiche = (r: Record<string, unknown>, i: number): FicheNom => {
  const t = (k: string) => String(r[k] ?? '').trim()
  return {
    id: t('id') || String(i + 1), n_enreg: t('n_enreg'), code: t('code'), dci: t('dci'), nom_marque: t('nom_marque'), forme: t('forme'),
    dosage: t('dosage'), labo: t('labo'), code_atc: t('code_atc').toUpperCase() || null, anpp: r.anpp === true,
  }
}

async function depuisBase(): Promise<FicheNom[]> {
  if (!process.env.DATABASE_URL) arreter('DATABASE_URL absent.')
  const { default: pg } = await import('pg')
  const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL })
  try {
    const { rows } = await pool.query(
      `SELECT e.id, e.n_enreg, COALESCE(e.code, '') AS code, e.dci, e.nom_marque, e.forme, e.dosage, e.labo, m.code_atc
         FROM enregistrements e LEFT JOIN dci_atc_mapping m ON m.dci = UPPER(TRIM(e.dci)) ORDER BY e.id`)
    // sql/26 et sql/43 peuvent ne pas être appliqués : aucune fiche n'a alors de RCP de l'ANPP
    const couvertes = await pool.query(
      `SELECT DISTINCT f.n_enreg, f.code FROM rcp_fiches f JOIN rcp_documents d ON d.rcp_id = f.rcp_id
        WHERE f.statut IN ('auto', 'confirme') AND NOT d.retire AND COALESCE(to_jsonb(d)->>'origine', 'anpp') = 'anpp'`)
      .then(r => new Set(r.rows.map(x => `${x.n_enreg}|${x.code}`)))
      .catch((e: { code?: string }) => { if (e.code === '42P01') return new Set<string>(); throw e })
    return rows.map((r, i) => fiche({ ...r, anpp: couvertes.has(`${r.n_enreg}|${r.code}`) }, i))
  } finally { await pool.end() }
}

function depuisCsv(fichier: string): FicheNom[] {
  const lignes = lireTableur(fichier)
  const manquantes = ['dci', 'nom_marque', 'forme', 'dosage'].filter(c => !(c in (lignes[0] ?? {})))
  if (manquantes.length) arreter(`Colonnes absentes de ${fichier} : ${manquantes.join(', ')}`)
  return lignes.map(fiche)
}

// ─── Sorties ─────────────────────────────────────────────────────────────────
/** Un texte qui commence par = + - @ serait lu comme une formule par Excel. */
const cellule = (v: unknown) => {
  const s = String(v ?? '')
  const sur = /^[=+@-]/.test(s) ? `'${s}` : s
  return /[",\n\r;]/.test(sur) ? `"${sur.replace(/"/g, '""')}"` : sur
}
/** Séparateur « ; » : Excel en français ouvre alors le fichier en colonnes. */
const ecrire = (nom: string, entete: string[], lignes: unknown[][]) =>
  writeFileSync(join(out, nom), '\uFEFF' + [entete, ...lignes].map(l => l.map(cellule).join(';')).join('\r\n') + '\r\n')
const distinct = (xs: string[]) => [...new Set(xs.filter(Boolean))]
const compter = (rs: Resultat[]) => Object.fromEntries((['auto', 'probable', 'substance_seule', 'aucune'] as Statut[]).map(s => [s, rs.filter(r => r.statut === s).length]))

async function main() {
  mkdirSync(join(out, 'sources'), { recursive: true })
  const fiches = fichierCsv ? depuisCsv(fichierCsv) : await depuisBase()
  if (!fiches.length) arreter('Nomenclature vide : rien à rapprocher.')
  const [cis, compo, gener, medicaments, documents] = await Promise.all(Object.keys(LISTES).map(liste))
  const ema = lireEma(donnees(medicaments.octets), donnees(documents.octets))
  const { produits, centralisesSansPdf } = lireBdpm(texte(cis.octets), texte(compo.octets), texte(gener.octets), ema)
  if (produits.length < 5000 || ema.length < 500) arreter(`Listes officielles incomplètes ou format changé (${produits.length} produits BDPM, ${ema.length} RCP EMA) : rien n'est écrit.`)
  const idx = indexer(produits, ema)
  const resultats = fiches.map(f => rapprocher(f, idx))

  ecrire('fiches.csv', ['id', 'n_enreg', 'code', 'nom_marque', 'dci', 'forme', 'dosage', 'labo', 'rcp_anpp', 'statut', 'source', 'rcp_propose', 'dosage_concorde', 'remarques', 'autres_rcp_possibles', 'lien'],
    resultats.map(({ fiche: f, produit: p, ...r }) => [f.id, f.n_enreg, f.code, f.nom_marque, f.dci, f.forme, f.dosage, f.labo, f.anpp ? 'oui' : '', r.statut,
      p?.source ?? '', p?.nom ?? '', r.dosage, r.remarques.join(' ; '), p ? r.autres : '', p?.url ?? '']))

  // Le RCP de l'ANPP passe toujours en premier : ces fiches n'ont pas besoin de référence
  const utiles = resultats.filter(r => !r.fiche.anpp)
  const parLien = new Map<string, Resultat[]>()
  for (const r of utiles) if (r.produit) parLien.set(r.produit.url, [...(parLien.get(r.produit.url) ?? []), r])
  const cles = (rs: Resultat[]) => distinct(rs.map(r => r.fiche.n_enreg && `${r.fiche.n_enreg}|${r.fiche.code}`)).join(' ; ')
  const docs = [...parLien.values()].map(rs => ({ p: rs[0].produit!, rs, auto: rs.filter(r => r.statut === 'auto'), probable: rs.filter(r => r.statut === 'probable') }))
    .sort((a, b) => b.auto.length - a.auto.length || b.probable.length - a.probable.length || a.p.nom.localeCompare(b.p.nom, 'fr'))
  // Relancer le script ne doit pas effacer une relecture : la décision est reprise si le RCP et ses fiches n'ont pas changé
  const chemin = join(out, 'documents.csv')
  const cleDoc = (url: string, auto: string, probables: string) => `${url}\n${auto}\n${probables}`
  const decisions = new Map<string, string>()
  if (existsSync(chemin)) {
    for (const l of lireTableur(chemin)) if (l.decision) decisions.set(cleDoc(l.pdf_url, l.fiches_auto, l.fiches_probables), l.decision)
    if (decisions.size) copyFileSync(chemin, join(out, 'documents.precedent.csv'))
  }
  let reprises = 0
  const reprendre = (url: string, auto: string, probables: string) => { const d = decisions.get(cleDoc(url, auto, probables)) ?? ''; if (d) reprises++; return d }
  ecrire('documents.csv', ['decision', 'source_type', 'nom_commercial', 'laboratoire', 'dci', 'pdf_url', 'source_url', 'nb_auto', 'nb_probable', 'fiches_auto', 'fiches_probables', 'remarques'],
    docs.map(({ p, rs, auto, probable }) => [reprendre(p.url, cles(auto), cles(probable)), p.source, p.nom, p.labo, distinct(rs.map(r => r.fiche.dci.toUpperCase())).join(' | '), p.url, p.page,
      auto.length, probable.length, cles(auto), cles(probable), distinct(probable.flatMap(r => r.remarques)).join(' ; ')]))

  const sans = new Map<string, { n: number; r: Resultat }>()
  for (const r of utiles) if (!r.produit) { const k = r.fiche.dci.toUpperCase(); sans.set(k, { n: (sans.get(k)?.n ?? 0) + 1, r }) }
  ecrire('non_trouvees.csv', ['dci', 'nb_fiches', 'statut', 'remarques'], [...sans].sort((a, b) => b[1].n - a[1].n).map(([dci, { n, r }]) => [dci, n, r.statut, r.remarques.join(' ; ')]))

  const bilan = {
    fiches: fiches.length, avec_rcp_anpp: fiches.length - utiles.length, sans_rcp_anpp: compter(utiles), toutes: compter(resultats),
    documents_proposes: docs.length, documents_bdpm: docs.filter(d => d.p.source === 'ansm').length, documents_ema: docs.filter(d => d.p.source === 'ema').length,
    sources: {
      bdpm: { specialites: produits.filter(p => p.source === 'ansm').length, telecharge_le: cis.date, mention: 'Base de données publique des médicaments (ANSM, HAS, UNCAM)' },
      ema: { rcp_francais: ema.length, telecharge_le: medicaments.date, mention: 'Source : European Medicines Agency' },
      produits_europeens_de_la_bdpm_sans_pdf_ema: centralisesSansPdf,
    },
  }
  writeFileSync(join(out, 'bilan.json'), JSON.stringify(bilan, null, 2) + '\n')

  const n = Math.max(1, utiles.length)
  console.log(`${fiches.length} fiches, dont ${bilan.avec_rcp_anpp} avec un RCP de l'ANPP. Pour les ${utiles.length} autres :`)
  for (const [s, v] of Object.entries(bilan.sans_rcp_anpp)) console.log(`  ${s.padEnd(16)} ${String(v).padStart(6)}  ${(100 * v / n).toFixed(1).padStart(5)} %`)
  console.log(`${docs.length} RCP à relire (${bilan.documents_bdpm} BDPM, ${bilan.documents_ema} EMA) : ${chemin}`)
  if (decisions.size) console.log(`${reprises} décision(s) reprise(s) sur ${decisions.size} ; ancien fichier : ${join(out, 'documents.precedent.csv')}`)
}
main().catch(e => { console.error(e instanceof Error ? `${e.message}${e.cause ? ` (${(e.cause as Error).message ?? e.cause})` : ''}` : e); process.exit(1) })
