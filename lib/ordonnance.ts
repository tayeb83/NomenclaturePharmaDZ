/**
 * DwaDZ — Lecture d'ordonnance : rapprochement du texte lu avec la nomenclature.
 *
 * Le serveur ne reçoit que du texte (lu sur l'appareil par Tesseract.js, puis
 * relu par l'utilisateur) : ni photo, ni appel à un service payant.
 * Le texte n'est ni stocké ni journalisé.
 */
import { searchMedicamentsTolerant } from './queries'
import {
  classer, extraireLignes, requetePourLigne,
  type Candidat, type LigneLue, type LigneRapprochee,
} from './ordonnance-core.ts'

export type Chercheur = (q: string, dci: boolean) => Promise<Candidat[]>

/** Recherche tolérante existante (fautes, arabe, synonymes), d'abord par nom puis par DCI. */
export const chercherEnBase: Chercheur = async (q, dci) => {
  const res = await searchMedicamentsTolerant(q, 'all', 25, dci ? { dciMode: true } : undefined)
  return res.results
}

/** Rapproche chaque ligne repérée de la nomenclature. */
export async function rapprocher(lignes: LigneLue[], chercher: Chercheur = chercherEnBase): Promise<LigneRapprochee[]> {
  return Promise.all(lignes.map(async (ligne) => {
    const q = requetePourLigne(ligne)
    let candidats = await chercher(q, false).catch(() => [] as Candidat[])
    let via_dci = false
    if (candidats.length === 0) {
      candidats = await chercher(q, true).catch(() => [] as Candidat[])
      via_dci = candidats.length > 0
    }
    return classer(ligne, candidats, via_dci)
  }))
}

export type AnalyseOrdonnance = { lignes: LigneRapprochee[] }

export async function analyserTexte(texte: string, chercher: Chercheur = chercherEnBase): Promise<AnalyseOrdonnance> {
  return { lignes: await rapprocher(extraireLignes(texte), chercher) }
}
