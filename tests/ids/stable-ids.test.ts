/**
 * Identifiants stables à l'import et rattrapage des URLs par slug. Sans base de données.
 *   node --test tests/ids/
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { assignStableIds, type StableIdRow } from '../../lib/stable-ids.ts'
import { resolveSlug, urlsRenumerotees, type SlugIndexEntry } from '../../lib/medicament-url.ts'

const r = (n_enreg: string | null, nom_marque: string, extra: Partial<StableIdRow> = {}): StableIdRow =>
  ({ n_enreg, code: 'C', dci: 'DCI', nom_marque, dosage: '10MG', forme: 'COMPRIME', conditionnement: 'B/30', labo: 'L', ...extra })

test('une ligne insérée en tête ne décale plus les identifiants des autres', () => {
  const avant = [{ id: 1, ...r('A', 'ALPHA') }, { id: 2, ...r('B', 'BETA') }, { id: 3, ...r('C', 'DAPAFLUX') }]
  const apres = [r('Z', 'NOUVEAU'), r('A', 'ALPHA'), r('B', 'BETA'), r('C', 'DAPAFLUX')]
  assert.deepEqual(assignStableIds(avant, apres), [null, 1, 2, 3])
})

test("une fiche retirée ne cède pas son identifiant à la suivante", () => {
  const avant = [{ id: 1, ...r('A', 'ALPHA') }, { id: 2, ...r('B', 'BETA') }, { id: 3, ...r('C', 'GAMMA') }]
  assert.deepEqual(assignStableIds(avant, [r('A', 'ALPHA'), r('C', 'GAMMA')]), [1, 3])
})

test('même n° pour deux conditionnements : chacun garde le sien, quel que soit l’ordre du fichier', () => {
  const avant = [{ id: 10, ...r('A', 'X', { conditionnement: 'B/30' }) }, { id: 11, ...r('A', 'X', { conditionnement: 'B/60' }) }]
  const apres = [r('A', 'X', { conditionnement: 'B/60' }), r('A', 'X', { conditionnement: 'B/30' })]
  assert.deepEqual(assignStableIds(avant, apres), [11, 10])
})

test('renouvellement avec nouveau n° : rattaché par la description du produit', () => {
  const avant = [{ id: 7, ...r('598/14 B 225/20', 'BIOMYXE 30') }]
  assert.deepEqual(assignStableIds(avant, [r('598/14 B 225/24', 'BIOMYXE 30')]), [7])
})

test('doublons exacts : la n-ième ligne reprend le n-ième identifiant, sans réemploi', () => {
  const avant = [{ id: 4, ...r('D', 'DUP') }, { id: 5, ...r('D', 'DUP') }]
  assert.deepEqual(assignStableIds(avant, [r('D', 'DUP'), r('D', 'DUP'), r('D', 'DUP')]), [4, 5, null])
})

const INDEX: SlugIndexEntry[] = [
  { slug: 'biomyxe-30-100ui-ml-suspension-injectable', source: 'enregistrement', id: 3557 },
  { slug: 'dapaflux-10mg-comprime-pellicule', source: 'enregistrement', id: 3561 },
  { slug: 'dapaflux-10mg-comprime-pellicule', source: 'enregistrement', id: 4200 },
  { slug: 'ancien-produit-5mg', source: 'retrait', id: 12 },
]

test("l'URL Dapaflux renumérotée retrouve Dapaflux (identifiant le plus proche)", () => {
  assert.deepEqual(resolveSlug(INDEX, 'dapaflux-10mg-comprime-pellicule', 'enregistrement', 3557),
    { slug: 'dapaflux-10mg-comprime-pellicule', source: 'enregistrement', id: 3561 })
})

test('une fiche passée aux retraits est retrouvée dans une autre source', () => {
  assert.equal(resolveSlug(INDEX, 'ancien-produit-5mg', 'enregistrement', 12)?.source, 'retrait')
})

test('slug inconnu ou vide : pas de cible', () => {
  assert.equal(resolveSlug(INDEX, 'inconnu', 'enregistrement', 1), null)
  assert.equal(resolveSlug(INDEX, '', 'enregistrement', 1), null)
})

test('sitemap de migration : seules les URLs qui redirigent vers une autre fiche', () => {
  const urls = [
    '/medicament/enregistrement/3557/dapaflux-10mg-comprime-pellicule',          // renumérotée → 3561
    '/ar/medicament/enregistrement/3557/dapaflux-10mg-comprime-pellicule',       // idem en arabe
    '/medicament/enregistrement/3557/biomyxe-30-100ui-ml-suspension-injectable', // déjà juste
    '/medicament/enregistrement/9/produit-disparu',                               // slug introuvable
    '/medicament/enregistrement/3557',                                            // sans slug
  ]
  assert.deepEqual(urlsRenumerotees(urls, INDEX), urls.slice(0, 2))
})

test('URL nue : rattrapée par le slug d’août 2026, sinon écartée', () => {
  const aout = (source: string, id: number) =>
    source === 'enregistrement' && id === 113 ? 'dapaflux-10mg-comprime-pellicule' : null
  assert.deepEqual(
    urlsRenumerotees(['/medicament/enregistrement/113', '/medicament/enregistrement/114'], INDEX, aout),
    ['/medicament/enregistrement/113'],
  )
})

test('table d’août 2026 : identifiant = rang + 1 (Dapaflux était le n° 3557)', () => {
  const t = JSON.parse(readFileSync(new URL('../../lib/slugs-aout-2026.json', import.meta.url), 'utf8'))
  assert.equal(t.enregistrement[3557 - 1], 'dapaflux-10mg-comprime-pellicule')
  assert.equal(t.enregistrement.length, 5425) // total « Aout 2026 » de nomenclature_versions
})
