export type Enregistrement = {
  id: number
  n_enreg: string
  code: string | null
  dci: string
  nom_marque: string
  forme: string | null
  dosage: string | null
  conditionnement: string | null
  liste: string | null
  prescription: string | null
  labo: string | null
  pays: string | null
  date_init: string | null
  date_final: string | null
  type_prod: string | null
  statut: string | null
  stabilite: string | null
  annee: number | null
  source_version: string | null
  is_new_vs_previous: boolean | null
}

export type Retrait = {
  id: number
  n_enreg: string | null
  dci: string
  nom_marque: string
  forme: string | null
  dosage: string | null
  labo: string | null
  pays: string | null
  type_prod: string | null
  statut: string | null
  date_retrait: string | null
  motif_retrait: string | null
}

export type NonRenouvele = {
  id: number
  n_enreg: string | null
  dci: string
  nom_marque: string
  forme: string | null
  dosage: string | null
  labo: string | null
  pays: string | null
  type_prod: string | null
  statut: string | null
  date_final: string | null
}

export type SearchResult = {
  source: 'enregistrement' | 'retrait' | 'non_renouvele'
  id: number
  n_enreg: string | null
  dci: string
  nom_marque: string
  forme: string | null
  dosage: string | null
  labo: string | null
  pays: string | null
  type_prod: string | null
  statut: string | null
  annee: number | null
  date_retrait: string | null
  motif_retrait: string | null
  date_final: string | null
  code_atc?: string | null
  is_critical?: boolean
  critical_class_therapeutique?: string | null
  /** Filtre « allergie connue » en mode signalement : l'allergie choisie concerne cette ligne (substance ou classe déclarée). */
  allergie?: { code: string; relation: 'exact' | 'classe' | 'proche'; via: string } | null
  /** RCP disponible (ANPP ou de référence) et ses feux : grossesse, allaitement, conduite, rein (sql/43). */
  rcp?: { origine: 'anpp' | 'reference'; feux: { cle: 'grossesse' | 'allaitement' | 'conduite' | 'rein'; feu: 'vert' | 'orange' | 'rouge' | null }[] } | null
}

export type Stats = {
  total_enregistrements: number
  total_nouveautes: number
  total_retraits: number
  total_non_renouveles: number
  fabriques_algerie: number
  dci_uniques: number
  abonnes_newsletter: number
  last_version: string | null
}

export type AtcCode = {
  code: string
  parent_code: string | null
  niveau: number
  label_en: string | null
  label_fr: string | null
  label_ar?: string | null
}

export type MedicamentDetail = {
  source: 'enregistrement' | 'retrait' | 'non_renouvele'
  id: number
  n_enreg: string | null
  code: string | null
  dci: string
  nom_marque: string
  forme: string | null
  dosage: string | null
  conditionnement: string | null
  liste: string | null
  prescription: string | null
  obs: string | null
  labo: string | null
  pays: string | null
  date_init: string | null
  date_final: string | null
  type_prod: string | null
  statut: string | null
  stabilite: string | null
  annee: number | null
  source_version: string | null
  is_new_vs_previous: boolean | null
  date_retrait: string | null
  motif_retrait: string | null
  code_atc: string | null
  atc_label_fr: string | null
  atc_label_en: string | null
  atc_label_ar?: string | null
  is_critical?: boolean
  critical_class_therapeutique?: string | null
}

export type CriticalMedicament = {
  id: number
  dci: string
  forme: string
  dosage: string
  classe_therapeutique: string | null
  source_label: string | null
  created_at: string
}

export type GardePharmacy = {
  pharmacy_id: string
  type: string
  name_fr: string | null
  name_ar: string | null
  name_fr_confidence: string | null
  address_fr: string | null
  address_ar: string | null
  phone_e164: string | null
  lat: number | null
  lng: number | null
  wilaya_code?: string
  commune_code?: string
  commune_name_fr?: string
  commune_name_ar?: string | null
  geocode_status?: string
  // Fiche premium (offre /pro) — absents tant que sql/15_garde_premium.sql
  // n'est pas appliqué, d'où l'optionalité.
  is_premium?: boolean
  premium_verified?: boolean | null
  whatsapp_e164?: string | null
  hours_fr?: string | null
  hours_ar?: string | null
  highlight_fr?: string | null
  highlight_ar?: string | null
  photos?: { url: string; caption?: string | null }[] | null
}

export type GardeShift = GardePharmacy & {
  id: string
  shift: string
  duty_date: string
  weekday: string | null
  starts_at: string
  ends_at: string
  source: string
  source_ref: string | null
  active_now?: boolean
}

export type GardeRosterMeta = {
  wilaya_code: string
  wilaya_name_fr: string
  commune_code: string
  commune_name_fr: string
  period_from: string
  period_to: string
  review_status: string
  issuer_fr: string | null
  source_page: string | null
  imported_at?: string
}

export type GardeCoverageEntry = {
  wilaya_code: string
  wilaya_name_fr: string
  wilaya_name_ar: string | null
  commune_code: string
  commune_name_fr: string
  commune_name_ar: string | null
  period_from: string
  period_to: string
  review_status: string
}
