/**
 * Textes arabes de l'Observatoire. Les libellés de classes sont indexés par le code
 * (deux premiers chiffres du code de nomenclature), les pays par le libellé français
 * produit par scripts/build_observatoire.py : une version future qui ajoute un pays
 * ou une classe retombe sur le libellé français.
 */

/** Isole un texte latin (DCI, laboratoire, dosage) dans une phrase arabe. */
export const ltr = (t: string) => `⁦${t}⁩`

export const CLASSES_AR: Record<string, string> = {
  '01': 'الحساسية',
  '02': 'التخدير',
  '03': 'المسكّنات',
  '04': 'مضادات الالتهاب',
  '05': 'علاج الأورام',
  '06': 'أمراض القلب',
  '07': 'الأمراض الجلدية',
  '08': 'مواد التباين',
  '09': 'الغدد الصماء والهرمونات',
  '10': 'أمراض الجهاز الهضمي',
  '11': 'أمراض النساء والتوليد',
  '12': 'أمراض الدم',
  '13': 'الأمراض المعدية',
  '14': 'الأيض والتغذية والسكري',
  '15': 'طب الأعصاب',
  '16': 'الطب النفسي',
  '17': 'طب العيون',
  '18': 'الأنف والأذن والحنجرة',
  '19': 'مضادات الطفيليات',
  '20': 'أمراض الرئة',
  '21': 'أمراض الروماتيزم',
  '22': 'الأنف والأذن والحنجرة / المجاري التنفسية',
  '23': 'طب الفم والأسنان',
  '24': 'السموم / الترياقات',
  '25': 'المسالك البولية والكلى',
  '26': 'المطهّرات والمحاليل',
  '27': 'المناعة / زرع الأعضاء',
  '28': 'الأمراض النادرة',
}

export const PAYS_AR: Record<string, string> = {
  'France': 'فرنسا',
  'Inde': 'الهند',
  'Allemagne': 'ألمانيا',
  'Jordanie': 'الأردن',
  'Royaume-Uni': 'المملكة المتحدة',
  'Suisse': 'سويسرا',
  'Pays-Bas': 'هولندا',
  'Italie': 'إيطاليا',
  'Algérie (titulaire algérien)': 'الجزائر (حامل جزائري)',
  'Turquie': 'تركيا',
  'Espagne': 'إسبانيا',
  'Belgique': 'بلجيكا',
  'Etats-Unis': 'الولايات المتحدة',
  'États-Unis': 'الولايات المتحدة',
  'Tunisie': 'تونس',
  'Egypte': 'مصر',
  'Égypte': 'مصر',
  'Arabie saoudite': 'السعودية',
  'Emirats arabes unis': 'الإمارات',
  'ALGERIE': 'الجزائر',
}

export const paysAr = (p: string) => {
  const m = /^Autres pays \((\d+)\)$/.exec(p)
  if (m) return `دول أخرى (${m[1]})`
  return PAYS_AR[p] || p
}

export const CONCURRENCE_AR: Record<string, string> = {
  '1 seul titulaire': 'حامل واحد فقط',
  '2 à 3': 'من 2 إلى 3',
  '4 à 9': 'من 4 إلى 9',
  '10 et plus': '10 فأكثر',
}

export const AR = {
  local: 'مصنوعة في الجزائر',
  imported: 'مستوردة',
  registeredIn: 'سُجّلت في',
  yearsAria: 'العروض الصيدلانية المسجلة حاليًا حسب سنة تسجيلها الأول، المصنوعة في الجزائر والمستوردة',
}
