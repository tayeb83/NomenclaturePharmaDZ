import { NextRequest, NextResponse } from 'next/server'
import { revalidateTag } from 'next/cache'
import { checkAdminAuth } from '@/lib/admin-auth'
import { RCP_TAG } from '@/lib/rcp'
import {
  AdminError, addFait, appliquerTraductionsAr, createReference, getRattachement, idFait, importFaitsIa, searchMedicaments, setRattachement, updateFaitsMasse, fichesDeDcis, getReglagesAdmin, isUuid, listDocuments, listFaits, publishDrafts,
  searchDcis, setDocumentFlags, setLaboratoireFlags, setLiensReference, setReglage, tablesState, updateFait,
} from '@/lib/rcp-admin'
import { ajouterCode, changerRelation, chercherCim11, chercherParCode, listCodes, retirerCode, validerCode } from '@/lib/cim11-admin'

const unauthorized = () => NextResponse.json({ error: 'Non autorisé' }, { status: 401 })

/**
 * Sans paramètre : interrupteurs et liste des RCP. Avec ?rcp=<uuid> : les faits d'un RCP.
 * ?cim11=<texte ou code> : recherche dans la CIM-11 ; ?cim11_code=<code> : code entier ou début de code.
 * ?dcis=<texte> : substances de la nomenclature ; ?fiches=DCI1|DCI2 : leurs fiches (RCP de référence).
 */
export async function GET(request: NextRequest) {
  if (!checkAdminAuth(request)) return unauthorized()
  try {
    const tables = await tablesState()
    if (!tables.liens) return NextResponse.json({ tables, reglages: null, documents: [] })
    const params = new URL(request.url).searchParams
    const rcp = params.get('rcp')
    if (rcp) {
      if (!isUuid(rcp)) return NextResponse.json({ error: 'Identifiant invalide' }, { status: 400 })
      const [faits, codes] = await Promise.all([
        tables.faits ? listFaits(rcp, tables.reference, tables.carte) : [],
        tables.faits && tables.cim11 ? listCodes(rcp) : [],
      ])
      return NextResponse.json({ faits, codes })
    }
    if (params.has('cim11_code')) return NextResponse.json({ resultats: tables.cim11 ? await chercherParCode(params.get('cim11_code') ?? '') : [] })
    if (params.has('cim11')) return NextResponse.json({ resultats: tables.cim11 ? await chercherCim11(params.get('cim11') ?? '') : [] })
    if (params.has('dcis')) return NextResponse.json({ dcis: await searchDcis(params.get('dcis') ?? '') })
    if (params.has('medicaments')) return NextResponse.json({ medicaments: await searchMedicaments(params.get('medicaments') ?? '') })
    const ratt = params.get('rattachement')
    if (ratt) {
      if (!isUuid(ratt)) return NextResponse.json({ error: 'Identifiant invalide' }, { status: 400 })
      return NextResponse.json({ rattachement: await getRattachement(ratt, tables.reference) })
    }
    if (params.has('fiches')) return NextResponse.json({ fiches: await fichesDeDcis((params.get('fiches') ?? '').split('|')) })
    return NextResponse.json({
      tables,
      reglages: tables.faits ? await getReglagesAdmin() : { liens: true, faits: false },
      documents: await listDocuments(tables.faits, tables.reference),
    })
  } catch (err) {
    console.error('Admin RCP GET error:', err)
    return NextResponse.json({ error: 'Erreur serveur' }, { status: 500 })
  }
}

/**
 * Actions (corps JSON { action, … }) : reglage, fait, publier_brouillons,
 * document, laboratoire, actualiser, creer_reference, liens_reference, ajouter_fait, importer_ia, faits_masse, rattachement, traduire_ar, code (CIM-11). Chaque écriture vide le cache des fiches.
 */
export async function POST(request: NextRequest) {
  if (!checkAdminAuth(request)) return unauthorized()
  let body: any
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Corps JSON invalide' }, { status: 400 })
  }
  try {
    let result: Record<string, unknown> = {}
    switch (body?.action) {
      case 'reglage':
        if (!['liens', 'faits'].includes(body.cle) || typeof body.actif !== 'boolean') throw new AdminError('Paramètres invalides.')
        await setReglage(body.cle, body.actif)
        break
      case 'fait': {
        // pg renvoie les identifiants BIGSERIAL en texte : « 42 » est accepté comme 42
        const id = idFait(body.id)
        if (id === null) throw new AdminError('Identifiant invalide.')
        await updateFait(id, { libelle: body.libelle, status: body.status, reviewed_by: body.reviewed_by, feu: body.feu, portee: body.portee, libelle_ar: body.libelle_ar, epingle: body.epingle })
        break
      }
      case 'code': {
        const id = idFait(body.id)
        if (id === null) throw new AdminError('Identifiant invalide.')
        if (!(await tablesState()).cim11) throw new AdminError('Appliquez d\'abord sql/50_cim11.sql, puis scripts/import_cim11.py.')
        if (body.op === 'ajouter') await ajouterCode(id, body.code, body.relation)
        else if (body.op === 'relation') await changerRelation(id, body.code, body.relation)
        else if (body.op === 'valider') await validerCode(id, body.code, body.valide, body.reviewed_by)
        else if (body.op === 'retirer') await retirerCode(id, body.code)
        else throw new AdminError('Opération inconnue.')
        break
      }
      case 'rattachement':
        if (!isUuid(body.rcp)) throw new AdminError('Identifiant invalide.')
        result = { rattachement: await setRattachement(body.rcp, body, (await tablesState()).reference) }
        break
      case 'traduire_ar':
        if (!isUuid(body.rcp)) throw new AdminError('Identifiant invalide.')
        if (!(await tablesState()).carte) throw new AdminError('Appliquez d\'abord sql/44_rcp_carte.sql.')
        result = await appliquerTraductionsAr(body.rcp, body.json)
        break
      case 'faits_masse':
        if (!isUuid(body.rcp)) throw new AdminError('Identifiant invalide.')
        result = { modifies: await updateFaitsMasse(body.rcp, body.ids, body.status, body.reviewed_by) }
        break
      case 'creer_reference':
        if (!(await tablesState()).reference) throw new AdminError('Appliquez d\'abord sql/43_rcp_reference.sql.')
        result = { rcp: await createReference(body) }
        break
      case 'liens_reference':
        if (!isUuid(body.rcp)) throw new AdminError('Identifiant invalide.')
        if (!(await tablesState()).reference) throw new AdminError('Appliquez d\'abord sql/43_rcp_reference.sql.')
        result = { documents: await setLiensReference(body.rcp, body) }
        break
      case 'importer_ia':
        if (!isUuid(body.rcp)) throw new AdminError('Identifiant invalide.')
        if (!(await tablesState()).reference) throw new AdminError('Appliquez d\'abord sql/43_rcp_reference.sql.')
        result = await importFaitsIa(body.rcp, body.json, { carte: (await tablesState()).carte, rejeterAuto: body.rejeter_auto === true })
        break
      case 'ajouter_fait':
        if (!isUuid(body.rcp)) throw new AdminError('Identifiant invalide.')
        if (!(await tablesState()).reference) throw new AdminError('Appliquez d\'abord sql/43_rcp_reference.sql.')
        result = { id: await addFait(body.rcp, body.fait ?? {}, (await tablesState()).carte) }
        break
      case 'publier_brouillons':
        if (!isUuid(body.rcp)) throw new AdminError('Identifiant invalide.')
        result = { publies: await publishDrafts(body.rcp, body.reviewed_by) }
        break
      case 'document':
        if (!isUuid(body.rcp)) throw new AdminError('Identifiant invalide.')
        result = { documents: await setDocumentFlags(body.rcp, { retire: body.retire, faits_masques: body.faits_masques }) }
        break
      case 'laboratoire':
        if (typeof body.labo !== 'string') throw new AdminError('Laboratoire manquant.')
        result = { documents: await setLaboratoireFlags(body.labo, { retire: body.retire, faits_masques: body.faits_masques }) }
        break
      case 'actualiser':
        break // après un import en ligne de commande : vide le cache des fiches
      default:
        throw new AdminError('Action inconnue.')
    }
    revalidateTag(RCP_TAG)
    return NextResponse.json({ ok: true, ...result })
  } catch (err: any) {
    if (err instanceof AdminError) return NextResponse.json({ error: err.message }, { status: 400 })
    if (err?.code === '42P01' || err?.code === '42703') {
      return NextResponse.json({ error: 'Tables absentes : appliquez sql/26_rcp_anpp.sql, sql/27_rcp_faits.sql et sql/43_rcp_reference.sql' }, { status: 500 })
    }
    if (err?.code === '23514') return NextResponse.json({ error: 'Refusé par la base (publication sans relecteur ?).' }, { status: 400 })
    console.error('Admin RCP POST error:', err)
    return NextResponse.json({ error: 'Erreur serveur' }, { status: 500 })
  }
}
