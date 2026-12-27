/**
 * Page d'une substance (/dci) : associations, chaînes ATC, prix, title et description, RCP.
 *   npm run test:dci
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { buildDciDescription, buildDciTitle, chainesAtc, clePpa, composantsDci, dciLiees, distincts, fourchettePpa, introDci, type DciSeo } from '../../lib/dci-core.ts'
import { fetchRcpForDci, type QueryFn } from '../../lib/rcp-core.ts'

test('associations : séparateurs de la nomenclature, sel « exprimé en » écarté', () => {
  assert.deepEqual(composantsDci('AMOXICILLINE/ACIDE CLAVULANIQUE'), ['AMOXICILLINE', 'ACIDE CLAVULANIQUE'])
  assert.deepEqual(composantsDci('paracetamol  + codeine'), ['PARACETAMOL', 'CODEINE'])
  assert.deepEqual(composantsDci('AMOXICILLINE TRIHYDRATEE EXPRIMEE EN AMOXICILLINE'), ['AMOXICILLINE TRIHYDRATEE'])
  assert.deepEqual(composantsDci('IBUPROFENE'), ['IBUPROFENE'])
})

test('pages liées : associations pour une substance, substances pour une association, jamais un nom approchant', () => {
  const liste = [
    { dci: 'AMOXICILLINE', n: 40 }, { dci: 'AMOXICILLINE/ACIDE CLAVULANIQUE', n: 60 }, { dci: 'ACIDE CLAVULANIQUE', n: 1 },
    { dci: 'AMOXICILLINE SODIQUE', n: 3 }, { dci: 'AMOXICILLINE SODIQUE / ACIDE CLAVULANIQUE', n: 2 },
  ]
  const simple = dciLiees('amoxicilline', liste)
  assert.deepEqual(simple.associations.map(d => d.dci), ['AMOXICILLINE/ACIDE CLAVULANIQUE'])
  assert.deepEqual(simple.composants, [])
  const assoc = dciLiees('amoxicilline/acide clavulanique', liste)
  assert.deepEqual(assoc.composants.map(d => d.dci), ['AMOXICILLINE', 'ACIDE CLAVULANIQUE'])
  assert.deepEqual(assoc.associations, [])
})

test('ATC : une chaîne complète par code le plus précis', () => {
  const n = (code: string, niveau: number) => ({ code, niveau })
  const niveaux = [n('M', 1), n('G', 1), n('M01', 2), n('M01A', 3), n('M01AE', 4), n('M01AE01', 5), n('G02', 2), n('G02C', 3), n('G02CC', 4), n('G02CC01', 5), n('M', 1)]
  assert.deepEqual(chainesAtc(niveaux).map(c => c.map(x => x.code)), [
    ['G', 'G02', 'G02C', 'G02CC', 'G02CC01'], ['M', 'M01', 'M01A', 'M01AE', 'M01AE01'],
  ])
  assert.deepEqual(chainesAtc([]), [])
})

test('prix : fourchette des seuls PPA saisis', () => {
  const ppa = { [clePpa('1', ' A ')]: 120, [clePpa('2', null)]: 90 }
  const m = (n_enreg: string, code: string | null) => ({ n_enreg, code })
  assert.deepEqual(fourchettePpa([m('1', 'A'), m('2', ''), m('3', '')], ppa), { min: 90, max: 120 })
  assert.equal(fourchettePpa([m('3', '')], ppa), null)
  assert.deepEqual(distincts(['200 mg', null, ' 200  mg', '400 mg', '']), ['200 mg', '400 mg'])
})

const seo: DciSeo = { dci: 'IBUPROFENE', nbMeds: 62, nbGeneriques: 40, marques: ['ADVIL', 'BRUFEN', 'IBUFEN', 'RAPIDOL', 'AUTRE'], aPrix: false, aIndications: false, nbInteractions: 0 }

test('title et description : rien qui ne soit sur la page, longueurs bornées', () => {
  assert.equal(buildDciTitle(seo), 'IBUPROFENE en Algérie : génériques')
  assert.doesNotMatch(buildDciTitle(seo) + buildDciDescription(seo), /prix|indications|interaction/i)
  const complet = { ...seo, aPrix: true, aIndications: true, nbInteractions: 23 }
  assert.equal(buildDciTitle(complet), 'IBUPROFENE en Algérie : indications, prix')
  assert.equal(buildDciDescription(complet), 'IBUPROFENE en Algérie : 62 médicaments enregistrés, dont 40 génériques. Noms commerciaux : ADVIL, BRUFEN, IBUFEN. Indications, 23 interactions, prix (PPA).')
  for (const s of [seo, complet, { ...complet, dci: 'D'.repeat(20), marques: ['M'.repeat(90)] }]) {
    assert.ok(buildDciTitle(s).length <= 52)
    assert.ok(buildDciDescription(s).length <= 158)
  }
  assert.equal(buildDciTitle({ ...seo, nbGeneriques: 0 }), 'IBUPROFENE en Algérie')
})

test('phrase d\'introduction : accords', () => {
  assert.equal(introDci({ nbMeds: 1, nbGeneriques: 0, nbLocaux: 1, nbMarques: 1 }, 'fr'), '1 présentation enregistrée en Algérie sous 1 nom commercial, dont 0 générique et 1 fabriquée en Algérie.')
  assert.match(introDci({ nbMeds: 62, nbGeneriques: 40, nbLocaux: 30, nbMarques: 12 }, 'fr'), /62 présentations enregistrées .* 12 noms commerciaux, dont 40 génériques et 30 fabriquées/)
})

test('RCP d\'une substance : les faits d\'un RCP de l\'ANPP (un produit) ne sont jamais généralisés', async () => {
  const demandes: string[][] = []
  const run = (async (sql: string, params: unknown[] = []) => {
    if (sql.includes('to_regclass')) return [{ ok: true, ref: true, carte: true }]
    if (sql.includes('rcp_reglages')) return []
    if (sql.includes('JOIN enregistrements')) {
      assert.match(sql, /origine = 'anpp'/)
      return [{ rcp_id: 'anpp1', nom_commercial: 'BRUFEN', pdf_url: 'https://rcp.anpp.dz/a.pdf' }, { rcp_id: 'x', nom_commercial: 'X', pdf_url: 'https://ailleurs.example/a.pdf' }]
    }
    if (sql.includes('rcp_dci')) return [{ rcp_id: 'ref1', nom_commercial: 'REF', origine: 'reference', source_type: 'ema', pdf_url: 'https://www.ema.europa.eu/a.pdf' }]
    if (sql.includes('FROM rcp_faits')) {
      demandes.push(params[0] as string[])
      const f = { rcp_id: 'ref1', section: '4.6', page: 2, gravite: null, cible_type: null, cible: null, population: null }
      return [{ ...f, id: 1, type: 'conduite', libelle: 'Vertiges', portee: 'substance' }, { ...f, id: 2, type: 'conseil', libelle: 'Contient du lactose', portee: 'produit' }]
    }
    return []
  }) as QueryFn
  const r = await fetchRcpForDci(run, 'ibuprofene')
  assert.deepEqual(demandes, [['ref1']])
  assert.deepEqual(r.reference[0].faits.map(f => f.libelle), ['Vertiges'])
  assert.deepEqual(r.anpp.map(l => l.rcp_id), ['anpp1'])
  assert.deepEqual(await fetchRcpForDci(run, '  '), { reference: [], anpp: [] })
})
