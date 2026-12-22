/**
 * DwaDZ — API publique en lecture pour l'application mobile (dwadz-mobile).
 *
 * L'application n'affiche jamais le site dans une WebView : elle lit des JSON.
 * Ce module assemble la fiche médicament (RCP, interactions ANSM, interactions
 * citées par d'autres RCP, alternatives) à partir des mêmes lectures que la page
 * /medicament/…, sans rien recalculer. Fonctions pures : testées sans base.
 *   npm run test:api-mobile
 */

import type { Enregistrement, MedicamentDetail } from './db-types'
import type { InteractionEntrante, Population, RcpFait, RcpLink } from './rcp-core'
import { idsEssentielMobile } from './rcp-core.ts'
import type { InteractionsFiche } from './interactions'
import type { AllergiesFiche, AllergieMatch } from './allergies-core'
import type { TermeFiche } from './terminologie-fiche'

export type Lang = 'fr' | 'ar'
export type SourceFiche = MedicamentDetail['source']

const SOURCES: readonly SourceFiche[] = ['enregistrement', 'retrait', 'non_renouvele']

/** Version du contrat JSON, à incrémenter à chaque changement incompatible pour l'application. */
export const API_MOBILE_VERSION = 1

export function parseLang(raw: string | null | undefined): Lang {
  return raw === 'ar' ? 'ar' : 'fr'
}

/** Source et identifiant d'une fiche, ou null si l'un des deux est invalide. */
export function parseFicheParams(source: string | null | undefined, id: string | null | undefined): { source: SourceFiche; id: number } | null {
  if (!source || !(SOURCES as readonly string[]).includes(source)) return null
  if (!id || !/^\d{1,9}$/.test(id)) return null
  const n = Number(id)
  return n > 0 ? { source: source as SourceFiche, id: n } : null
}

/** Seuls les liens https sont transmis à l'application (elle les ouvre dans le navigateur du téléphone). */
export function lienHttps(url: string | null | undefined): string | null {
  if (!url) return null
  try {
    const u = new URL(url)
    return u.protocol === 'https:' && !u.username && !u.password ? u.toString() : null
  } catch {
    return null
  }
}

export type RcpMobile = {
  rcp_id: string
  nom_commercial: string
  pdf_url: string
  laboratoire: string | null
  version: string | null
  dosage: string | null
  /** anpp : RCP algérien ; reference : RCP d'une autre agence (ANSM, EMA, laboratoire…) */
  origine: 'anpp' | 'reference'
  /** fiche : rattaché à cette présentation ; dci : RCP de référence de la substance */
  rattachement: 'fiche' | 'dci'
  source_url: string | null
  /** Le seul lien à afficher (comme le site) : la page de l'éditeur si elle est connue, sinon le document. */
  lien_source: string
  confirme: boolean
  /** Faits relus (posologie, grossesse, conduite, rein…), avec la page du PDF. */
  faits: {
    type: string
    section: string
    page: number
    libelle: string
    gravite: string | null
    feu: string | null
    /** à montrer d'emblée : épinglé dans l'admin, ou choisi automatiquement si rien ne l'est (idsEssentielMobile) */
    epingle: boolean
    pdf_page_url: string
  }[]
}

const POPULATION: Partial<Record<Population, { fr: string; ar: string }>> = {
  adulte: { fr: 'adulte', ar: 'البالغ' }, enfant: { fr: 'enfant', ar: 'الطفل' }, personne_agee: { fr: 'personne âgée', ar: 'المسن' },
}

/**
 * L'app liste les faits sans titre de rubrique : une indication y est annoncée en toutes
 * lettres, pour ne pas être lue comme une contre-indication.
 */
function libelleMobile(f: RcpFait, lang: Lang): string {
  const libelle = (lang === 'ar' && f.libelle_ar) || f.libelle
  if (f.type !== 'indication') return libelle
  const p = f.population ? POPULATION[f.population]?.[lang] : undefined
  return `${lang === 'ar' ? 'دواعي الاستعمال' : 'Indiqué'}${p ? ` (${p})` : ''}${lang === 'ar' ? ':' : ' :'} ${libelle}`
}

export function rcpMobile(r: RcpLink, lang: Lang): RcpMobile | null {
  const pdf = lienHttps(r.pdf_url)
  if (!pdf) return null
  const essentiel = idsEssentielMobile(r.faits ?? [])
  return {
    rcp_id: r.rcp_id,
    nom_commercial: r.nom_commercial,
    pdf_url: pdf,
    laboratoire: r.laboratoire_anpp,
    version: r.version_texte,
    dosage: r.dosage,
    origine: r.origine === 'reference' ? 'reference' : 'anpp',
    rattachement: r.rattachement === 'dci' ? 'dci' : 'fiche',
    source_url: lienHttps(r.source_url),
    lien_source: lienHttps(r.source_url) ?? pdf,
    confirme: r.statut === 'confirme',
    faits: (r.faits ?? []).map(f => ({
      type: f.type,
      section: f.section,
      page: f.page,
      libelle: libelleMobile(f, lang),
      gravite: f.gravite,
      feu: f.feu ?? null,
      epingle: essentiel.has(f.id),
      pdf_page_url: Number.isInteger(f.page) && f.page > 0 ? `${pdf}#page=${f.page}` : pdf,
    })),
  }
}

export type InteractionMobile = {
  id: number
  niveau: string
  niveaux: string[]
  partenaire: string
  partenaire_origine: string | null
  partenaire_est_classe: boolean
  /** DCI de la nomenclature correspondant au partenaire, pour ouvrir sa recherche */
  partenaire_dci: string | null
  membres: { nom: string; dci: string | null }[]
  membres_total: number
  risque: string
  conduite: string
  mecanisme: string | null
  langue: Lang
  substance: string
  via_classe: string | null
  source: string
  source_url: string | null
  page: number | null
}

/** Interactions du thésaurus, à plat, triées par gravité (l'ordre de la lib est conservé). */
export function interactionsMobile(f: InteractionsFiche | null): { items: InteractionMobile[]; version: string | null; repli_fr: boolean } {
  if (!f) return { items: [], version: null, repli_fr: false }
  return {
    version: f.version,
    repli_fr: f.repli_fr,
    items: f.items.map(it => {
      const p = f.partenaires[it.id]
      return {
        id: it.id,
        niveau: it.niveau,
        niveaux: it.niveaux,
        partenaire: it.partenaire,
        partenaire_origine: it.partenaire_origine,
        partenaire_est_classe: it.partenaire_est_classe,
        partenaire_dci: p?.dci ?? null,
        membres: p?.membres ?? [],
        membres_total: p?.membres_total ?? 0,
        risque: it.risque,
        conduite: it.conduite,
        mecanisme: it.mecanisme,
        langue: it.langue,
        substance: it.substance,
        via_classe: it.via_classe,
        source: it.source ? (it.source.titre || it.source.type) : 'ANSM',
        source_url: lienHttps(it.source?.url),
        page: it.page,
      }
    }),
  }
}

export type AllergieMobile = {
  code: string
  /** libellé français de l'allergie (HDO) ; l'arabe n'existe pas encore côté site */
  libelle: string
  /** exact : la substance ; proche : rattachement à confirmer ; classe : par la classe ATC */
  relation: AllergieMatch['relation']
  niveau: AllergieMatch['niveau']
  /** substance ou code ATC par lequel la fiche est concernée */
  via: string
  /** traduction française encore en brouillon */
  brouillon: boolean
}

/** Allergies (HDO) dont la substance ou la classe ATC de la fiche est le déclencheur documenté. */
export function allergiesMobile(f: AllergiesFiche | null): AllergieMobile[] {
  if (!f) return []
  return [...f.substance, ...f.classes].map(m => ({
    code: m.allergie.code,
    libelle: m.allergie.fr ?? m.allergie.en,
    relation: m.relation,
    niveau: m.niveau,
    via: m.via,
    brouillon: m.allergie.fr_statut !== 'relu',
  }))
}

export type FicheMobileEntree = {
  med: MedicamentDetail
  lang: Lang
  ppa: number | null
  rcps: RcpLink[]
  interactions: InteractionsFiche | null
  entrantes: InteractionEntrante[]
  alternatifs: Enregistrement[]
  allergies?: AllergiesFiche | null
  /** voies d'administration EDQM de la fiche (code 200xxxxx), pour l'icône de forme */
  voies?: TermeFiche[]
  siteUrl: string
}

export function ficheMobile(e: FicheMobileEntree) {
  const { med, lang } = e
  const autres = e.alternatifs
    .filter(a => !(med.source === 'enregistrement' && a.id === med.id))
    .slice(0, 10)
    .map(a => ({
      source: 'enregistrement' as const, id: a.id, nom_marque: a.nom_marque, dci: a.dci,
      forme: a.forme, dosage: a.dosage, labo: a.labo, pays: a.pays, type_prod: a.type_prod, statut: a.statut,
    }))
  return {
    api_version: API_MOBILE_VERSION,
    lang,
    medicament: {
      source: med.source, id: med.id, n_enreg: med.n_enreg, code: med.code,
      dci: med.dci, nom_marque: med.nom_marque, forme: med.forme, dosage: med.dosage,
      conditionnement: med.conditionnement, liste: med.liste, prescription: med.prescription,
      labo: med.labo, pays: med.pays, type_prod: med.type_prod, statut: med.statut, stabilite: med.stabilite,
      date_init: med.date_init, date_final: med.date_final, annee: med.annee,
      date_retrait: med.date_retrait, motif_retrait: med.motif_retrait, obs: med.obs,
      code_atc: med.code_atc,
      atc_label: (lang === 'ar' ? med.atc_label_ar || null : med.atc_label_fr) ?? med.atc_label_en ?? null,
      is_critical: !!med.is_critical,
      critical_class_therapeutique: med.critical_class_therapeutique ?? null,
      ppa: e.ppa,
      voies_edqm: (e.voies ?? []).map(v => ({ code: v.code, libelle: (lang === 'ar' && v.ar) || v.fr || v.en })),
    },
    url: `${e.siteUrl}/medicament/${med.source}/${med.id}${lang === 'ar' ? '?lang=ar' : ''}`,
    rcps: e.rcps.map(r => rcpMobile(r, lang)).filter((r): r is RcpMobile => r !== null),
    interactions: interactionsMobile(e.interactions),
    /** Médicaments dont le RCP cite cette substance (lecture dans l'autre sens). */
    interactions_entrantes: e.entrantes
      .map(x => ({
        nom_commercial: x.nom_commercial, laboratoire: x.laboratoire_anpp, substance: x.source_dci,
        section: x.section, page: x.page, gravite: x.gravite, via_classe: x.via_classe ?? null,
        pdf_url: lienHttps(x.pdf_url),
      }))
      .filter(x => x.pdf_url !== null),
    alternatifs: autres,
    allergies: allergiesMobile(e.allergies ?? null),
  }
}
