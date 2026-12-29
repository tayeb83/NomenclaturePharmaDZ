/** DwaDZ — suivi des outils : vocabulaire et calculs (sql/54_outils_suivi.sql). Sans dépendance serveur. */
export const OUTILS = ['interactions', 'allergie', 'comparateur'] as const
export const ACTIONS = ['vu', 'clic', 'exemple', 'verif'] as const
/** D'où vient le visiteur. « direct » : adresse saisie, Google, autre réseau, nouvel onglet. */
export const EMPLACEMENTS = ['accueil', 'annonce', 'facebook', 'menu', 'fiche', 'outils', 'verifier', 'direct'] as const
export type Outil = (typeof OUTILS)[number]
export type Action = (typeof ACTIONS)[number]
export type Emplacement = (typeof EMPLACEMENTS)[number]
export type Evenement = { outil: Outil; action: Action; emplacement: Emplacement }

const parmi = <T extends string>(l: readonly T[], v: unknown): v is T => (l as readonly unknown[]).includes(v)

export function lireEvenement(b: any): Evenement | null {
  return parmi(OUTILS, b?.outil) && parmi(ACTIONS, b?.action) && parmi(EMPLACEMENTS, b?.emplacement)
    ? { outil: b.outil, action: b.action, emplacement: b.emplacement } : null
}
export const estEmplacement = (v: unknown): v is Emplacement => parmi(EMPLACEMENTS, v)

export type LigneSuivi = Evenement & { jour: string; n: number }
export type Compteurs = Record<Action, number>

export function cumuler(lignes: LigneSuivi[], garder: (l: LigneSuivi) => boolean): Compteurs {
  const c: Compteurs = { vu: 0, clic: 0, exemple: 0, verif: 0 }
  for (const l of lignes) if (garder(l)) c[l.action] += l.n
  return c
}

/** Part en %, une décimale. null sans dénominateur (le menu, toujours visible, n'est pas compté en « vu »). */
export const taux = (n: number, sur: number): number | null => (sur > 0 ? Math.round((1000 * n) / sur) / 10 : null)
