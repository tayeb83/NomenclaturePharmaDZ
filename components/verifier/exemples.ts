/** Exemples en un clic (accueil et pages de vérification) ; leurs réponses sont vérifiées par tests/verifier. */
export const EXEMPLES_INTERACTIONS = [
  { fr: 'Clarithromycine + simvastatine', ar: 'كلاريثروميسين + سيمفاستاتين', dcis: ['CLARITHROMYCINE', 'SIMVASTATINE'] },
  { fr: 'Ibuprofène + ramipril', ar: 'إيبوبروفين + راميبريل', dcis: ['IBUPROFENE', 'RAMIPRIL'] },
]

/** Allergies proposées en premier : classes et substances de médicaments courants. Codes de lib/allergies-choix.ts. */
export const ALLERGIES_COURANTES = [
  { code: '0060520', fr: 'Pénicillines', ar: 'البنسلينات' },
  { code: '0040002', fr: 'Aspirine', ar: 'الأسبرين' },
  { code: '0040015', fr: 'Sulfamides', ar: 'السلفاميدات' },
  { code: '0040021', fr: 'Céphalosporines', ar: 'السيفالوسبورينات' },
  { code: '0040009', fr: 'Lidocaïne', ar: 'ليدوكايين' },
]
