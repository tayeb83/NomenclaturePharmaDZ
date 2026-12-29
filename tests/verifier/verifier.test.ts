/** Vérification rapide : règles des interactions et des allergies, suivi des clics. Sans base de données. */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { ALLERGIES_COURANTES, EXEMPLES_INTERACTIONS } from '../../components/verifier/exemples.ts'
import { CHOIX_ALLERGIES } from '../../lib/allergies-choix.ts'
import { buildThesaurusIndex, composantsDeDci, type Composant, type InteractionItem, type Niveau } from '../../lib/interactions-core.ts'
import { cumuler, lireEvenement, taux, type LigneSuivi } from '../../lib/outils-suivi-core.ts'
import { evaluerPaire, substancesCommunes, trierPaires, verdictAllergie } from '../../lib/verifier-core.ts'
import { lireMedicaments } from '../../lib/verifier-params.ts'

const connu = (nom: string): Composant => ({ nom, titre: nom, classes: [] })
const absent = (nom: string): Composant => ({ nom, titre: null, classes: [] })
const item = (niveau: Niveau) => ({ niveau }) as InteractionItem
const un = (...codes: string[]) => ({ codes, complet: true })

test('paramètres : majuscules, doublons retirés, 6 au plus, valeurs illisibles ignorées', () => {
  assert.deepEqual(lireMedicaments([' ibuprofene ', 'IBUPROFENE', 'x', '<b>', 'Acide  folique']), ['IBUPROFENE', 'ACIDE FOLIQUE'])
  assert.equal(lireMedicaments(Array.from({ length: 9 }, (_, i) => `DCI ${i}`)).length, 6)
})

test('paire : la gravité retenue est la plus forte', () => {
  const p = evaluerPaire(0, 1, [connu('A')], [connu('B')], [item('precaution_emploi'), item('contre_indication')])
  assert.equal(p.etat, 'interaction')
  assert.equal(p.niveau, 'contre_indication')
})

test('paire : une substance absente du thésaurus n’est jamais « rien de signalé »', () => {
  assert.equal(evaluerPaire(0, 1, [connu('A')], [connu('B')], []).etat, 'rien')
  const p = evaluerPaire(0, 1, [connu('A'), absent('X')], [connu('B')], [])
  assert.equal(p.etat, 'non_evalue')
  assert.deepEqual(p.absentes, ['X'])
})

test('paire : substance en double, y compris dans une association et malgré les accents', () => {
  assert.deepEqual(substancesCommunes([connu('PARACÉTAMOL'), connu('CODEINE')], [connu('PARACETAMOL')]), ['PARACÉTAMOL'])
  assert.equal(evaluerPaire(0, 1, [connu('PARACETAMOL')], [connu('PARACETAMOL'), connu('CAFEINE')], []).etat, 'doublon')
})

test('paires : la plus grave d’abord, « rien » en dernier', () => {
  const l = trierPaires([
    evaluerPaire(0, 1, [connu('A')], [connu('B')], []),
    evaluerPaire(0, 2, [connu('A')], [connu('C')], [item('precaution_emploi')]),
    evaluerPaire(1, 2, [connu('B')], [connu('C')], [item('contre_indication')]),
  ])
  assert.deepEqual(l.map(p => p.niveau), ['contre_indication', 'precaution_emploi', null])
})

test('allergie : substance en cause, puis classe visée', () => {
  assert.deepEqual(verdictAllergie('0040004', 'AMOXICILLINE', un('J01CA04')), { etat: 'concerne', relation: 'exact', classes: [] })
  assert.equal(verdictAllergie('0060520', 'AMOXICILLINE', un('J01CA04'))?.relation, 'classe')
})

test('allergie : même classe, signalée sans être déduite en allergie croisée', () => {
  const v = verdictAllergie('0040004', 'AMPICILLINE', un('J01CA01'))
  assert.equal(v?.etat, 'meme_classe')
  assert.deepEqual(v?.classes, ['0060520', '0060519']) // pénicillines avant bêta-lactamines
  assert.deepEqual(verdictAllergie('0060520', 'CEFTRIAXONE', un('J01DD04')), { etat: 'meme_classe', relation: null, classes: ['0060519'] })
  assert.equal(verdictAllergie('0060520', 'AZITHROMYCINE', un('J01FA10'))?.etat, 'rien')
})

test('allergie : corticoïde d’une association inhalée, retrouvé par le code de la substance', () => {
  assert.equal(verdictAllergie('0040014', 'FLUTICASONE/SALMETEROL', un('R03AK06', 'R03BA05', 'R03AC12'))?.etat, 'concerne')
  assert.equal(verdictAllergie('0040014', 'FLUTICASONE/SALMETEROL', { codes: ['R03AK06'], complet: false })?.etat, 'non_evalue')
})

test('allergie : sans code ATC, une classe n’est pas évaluée ; une substance sans classe l’est', () => {
  const rien = { codes: [], complet: false }
  assert.equal(verdictAllergie('0060520', 'PRODUIT X', rien)?.etat, 'non_evalue')
  assert.equal(verdictAllergie('0040002', 'PARACETAMOL', rien)?.etat, 'rien')
  assert.equal(verdictAllergie('9999999', 'PARACETAMOL', rien), null)
})

test('raccourcis : codes d’allergie valides, exemples connus du thésaurus', () => {
  for (const a of ALLERGIES_COURANTES) assert.ok(CHOIX_ALLERGIES.some(c => c.code === a.code), a.fr)
  const { substances } = JSON.parse(readFileSync(new URL('../../data/ansm/interactions_fr.json', import.meta.url), 'utf8')) as
    { substances: { nom: string; voir_aussi: string[]; membres?: string[] }[] }
  const index = buildThesaurusIndex(substances.map(x => x.nom), substances.flatMap(x => [
    ...x.voir_aussi.map(classe => ({ classe, membre: x.nom })), ...(x.membres ?? []).map(membre => ({ classe: x.nom, membre })),
  ]))
  for (const e of EXEMPLES_INTERACTIONS) for (const d of e.dcis) {
    const [c] = composantsDeDci(index, d)
    assert.ok(c.titre || c.classes.length, d)
  }
})

test('thésaurus : une classe dont la liste suit un commentaire garde ses membres (AVK, torsades de pointes…)', () => {
  const { substances } = JSON.parse(readFileSync(new URL('../../data/ansm/interactions_fr.json', import.meta.url), 'utf8'))
  const membres = (nom: string): string[] => substances.find((s: any) => s.nom === nom)?.membres ?? []
  assert.deepEqual(membres('ANTIVITAMINES K'), ['acenocoumarol', 'fluindione', 'warfarine'])
  assert.ok(membres('SUBSTANCES SUSCEPTIBLES DE DONNER DES TORSADES DE POINTES').includes('sotalol'))
  // aucune énumération finale ne doit rester dans un commentaire
  for (const s of substances) assert.ok(!/\([^()]*,[^()]*,[^()]*\)$/.test(s.precision ?? ''), s.nom)
})

test('suivi : vocabulaire fermé, totaux et taux', () => {
  assert.deepEqual(lireEvenement({ outil: 'allergie', action: 'clic', emplacement: 'fiche', dci: 'X' }), { outil: 'allergie', action: 'clic', emplacement: 'fiche' })
  assert.equal(lireEvenement({ outil: 'allergie', action: 'clic', emplacement: 'x' }), null)
  assert.equal(lireEvenement(null), null)
  const l = [{ jour: 'j', outil: 'allergie', action: 'vu', emplacement: 'accueil', n: 200 }, { jour: 'j', outil: 'allergie', action: 'clic', emplacement: 'accueil', n: 7 }] as LigneSuivi[]
  const c = cumuler(l, () => true)
  assert.equal(taux(c.clic, c.vu), 3.5)
  assert.equal(taux(3, 0), null)
})
