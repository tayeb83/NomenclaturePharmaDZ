'use client'

import { RcpSection } from '@/components/drug/RcpSection'
import { sortFaits, type RcpFait, type RcpLink } from '@/lib/rcp-core'
import type { CodeAdmin } from '@/lib/cim11-admin'
import type { AdminDocument, AdminFait } from '@/lib/rcp-admin'

/**
 * Aperçu de la carte publique « RCP en 30 s » telle qu'elle s'affichera sur les fiches,
 * avec les faits publiés et, au choix, les brouillons. Les liens vers les DCI et classes
 * des interactions ne sont résolus que sur le site.
 */
export function ApercuRcp({ doc, faits, codes = [], avecBrouillons, lang = 'fr' }: { doc: AdminDocument; faits: AdminFait[]; codes?: CodeAdmin[]; avecBrouillons: boolean; lang?: 'fr' | 'ar' }) {
  const visibles: RcpFait[] = faits
    .filter(f => f.status === 'publie' || (avecBrouillons && f.status === 'brouillon'))
    // un RCP de référence sans fiche rattachée s'affiche au niveau de la DCI : les faits « produit » n'y figurent pas
    .filter(f => !(doc.origine === 'reference' && !doc.nb_fiches && f.portee === 'produit'))
    .map(f => ({
      id: Number(f.id), type: f.type, section: f.section, page: Number(f.page), libelle: f.libelle,
      gravite: (f.gravite ?? null) as RcpFait['gravite'], cible_type: (f.cible_type ?? null) as RcpFait['cible_type'], cible: f.cible,
      population: (f.population ?? null) as RcpFait['population'], feu: (f.feu ?? null) as RcpFait['feu'],
      frequence: (f.frequence ?? null) as RcpFait['frequence'], portee: f.portee === 'produit' ? 'produit' : 'substance',
      epingle: !!f.epingle, libelle_ar: f.libelle_ar,
      codes: codes.filter(c => String(c.fait_id) === String(f.id) && !c.retire && (avecBrouillons || c.statut === 'valide')),
    }))
  const publies = faits.filter(f => f.status === 'publie' && f.reviewed_by)
  const dernier = publies.sort((a, b) => String(b.reviewed_at ?? '').localeCompare(String(a.reviewed_at ?? '')))[0]
  const rcp: RcpLink = {
    rcp_id: doc.rcp_id, nom_commercial: doc.nom_commercial, pdf_url: doc.pdf_url, laboratoire_anpp: doc.laboratoire_anpp,
    version_texte: doc.version_texte, statut: 'confirme', dosage: null,
    origine: doc.origine, source_type: (doc.source_type ?? null) as RcpLink['source_type'], source_url: doc.source_url,
    rattachement: doc.origine === 'reference' && !doc.nb_fiches ? 'dci' : 'fiche',
    relecture: dernier ? { par: dernier.reviewed_by!, le: dernier.reviewed_at ? String(dernier.reviewed_at).slice(0, 10) : null } : null,
    faits: sortFaits(visibles),
  }
  return (
 <div dir={lang === 'ar' ? 'rtl' : 'ltr'} lang={lang} style={{ background: '#f1f4f4', border: '1px solid #cbd5e1', borderRadius: 12, padding: '0 16px 12px' }}>
      <RcpSection rcps={[rcp]} lang={lang} partage={{ titre: doc.nom_commercial, url: 'https://www.dzair-pharma.net/' }} />
    </div>
  )
}
