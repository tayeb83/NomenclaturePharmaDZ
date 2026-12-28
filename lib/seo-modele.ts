/**
 * DwaDZ — Agent SEO : proposition immédiate, sans Claude, tirée du titre et de la description actuels.
 * Préremplit /admin/seo tant que Claude n'a pas écrit ; n'annonce que ce que la page annonce déjà.
 */
import { PRIX, cheminLisible, controlerTexte, type TextePage } from './seo-core.ts'

export type Modele = TextePage & { raison: string }

export function propositionModele(chemin: string, actuel: TextePage): Modele | null {
  const t = actuel.titre ?? '', d = actuel.description ?? ''
  if (!t || !d) return null
  const faits = `${t} ${d}`
  /** Le premier texte valable et différent de l'actuel. */
  const choisir = (champ: 'titre' | 'description', textes: (string | false | null | undefined)[]) =>
    textes.find((x): x is string => {
      if (!x || x === actuel[champ]) return false
      const c = controlerTexte(champ, x, chemin, actuel)
      return !c.bloquants.length && !c.inexacts.length
    }) ?? null
  const rendre = (titres: (string | false | null)[], descriptions: (string | false | null | undefined)[], raison: string): Modele | null => {
    const titre = choisir('titre', titres), description = choisir('description', descriptions)
    return titre || description ? { titre, description, raison } : null
  }
  const aPrix = d.includes(PRIX)

  const m = /^(\/ar)?\/(medicament)\/([^/]+)\//.exec(chemin)
  if (m) {
    const ar = !!m[1], retire = m[3] === 'retrait'
    // « NOM 500 mg : … » / « NOM 500 mg (dci) — … » ; description « NOM … : dci (classe). » ou « NOM … (dci) — labo. »
    const nom = ar ? t.split(' — ')[0].replace(/\s*\([^)]*\)$/, '').trim() : t.split(' : ')[0].trim()
    // Pas de découpe à la première phrase : une forme abrégée (« sol. buv. gttes ») contient des points.
    const lu = (retire ? /\(([^()]+)\)\s*(?:[—….]|$)/.exec(d.split(/Médicament retiré|دواء مسحوب/)[0])?.[1] : d.split(/\s?: /)[1]?.split(/\.\s|\s*\(|\.?$/)[0])?.trim() ?? ''
    const dci = /[{}…]/.test(lu) ? '' : lu
    if (!nom || nom.includes('…')) return null
    if (retire) {
      return ar
        ? rendre([`${nom}: لماذا سُحب من الجزائر؟ السبب والبدائل`, `${nom} — مسحوب: السبب والبدائل`, `${nom} — سحب وبدائل`],
          [dci && `${nom} (${dci}) لم يعد ضمن المدونة الوطنية للأدوية في الجزائر (MIPH). اطلع على سبب السحب وتاريخه والبدائل بنفس المادة الفعالة.`,
            `${nom} لم يعد ضمن المدونة الوطنية للأدوية (MIPH). سبب السحب وتاريخه والبدائل بنفس المادة الفعالة.`],
          'Le titre dit tout de suite que le médicament est retiré et répond à « pourquoi » et « par quoi ».')
        : rendre([`${nom} retiré en Algérie : motif et alternatives`, `${nom} retiré : motif et alternatives`, `${nom} : retrait, alternatives`],
          [dci && `${nom} (${dci}) ne figure plus dans la nomenclature algérienne (MIPH). Motif et date du retrait, et alternatives de même substance active.`,
            dci && `${nom} (${dci}) : retiré de la nomenclature algérienne. Motif, date et alternatives de même substance active.`,
            `${nom} ne figure plus dans la nomenclature algérienne (MIPH). Motif, date du retrait et alternatives de même substance.`],
          'Le titre dit tout de suite que le médicament est retiré et répond à « pourquoi » et « par quoi ».')
    }
    const notice = ar ? /نشرة/.test(faits) : /\bnotice\b/i.test(faits)
    if (ar) {
      const debut = `${nom}${dci ? `: المادة الفعالة ${dci}` : ''}.`
      const prix = aPrix ? ` السعر العمومي: ${PRIX}.` : '', n = notice ? ' النشرة الرسمية.' : ''
      return rendre(
        [aPrix && `${nom} — السعر والبدائل في الجزائر`, notice && `${nom} — النشرة والبدائل في الجزائر`, `${nom} — المادة الفعالة والبدائل في الجزائر`, `${nom} — المادة الفعالة والبدائل`],
        [`${debut}${prix}${n} اطلع على البدائل المسجلة في الجزائر ووضعيته الرسمية.`, `${debut}${prix} البدائل المسجلة في الجزائر.`, `${nom}.${prix}${n} المادة الفعالة والبدائل المسجلة في الجزائر ووضعيته الرسمية.`],
        'Annonce ce que la fiche contient vraiment : substance active et équivalents, avec le prix ou la notice quand ils existent.')
    }
    const debut = dci ? `Que contient ${nom} ? Substance active : ${dci}.` : `${nom} : substance active.`
    const prix = aPrix ? ` Prix public : ${PRIX}.` : '', n = notice ? ' Notice officielle.' : ''
    return rendre(
      [
        aPrix && notice && `${nom} : prix, notice et équivalents en Algérie`, aPrix && `${nom} : prix et équivalents en Algérie`, aPrix && `${nom} : prix et équivalents`,
        notice && `${nom} : notice et équivalents en Algérie`, notice && `${nom} : notice et équivalents`,
        `${nom} : substance active et équivalents en Algérie`, `${nom} : substance active et équivalents`, `${nom} : substance, équivalents`,
      ],
      [
        `${debut}${prix}${n} Voir les équivalents enregistrés en Algérie et son statut officiel.`, `${debut}${prix}${n} Équivalents enregistrés en Algérie.`,
        `${debut}${prix} Équivalents en Algérie.`, `${nom} : substance active,${n ? ' notice officielle,' : ''} équivalents enregistrés en Algérie et statut officiel.${prix}`,
      ],
      'Annonce ce que la fiche contient vraiment : substance active et équivalents, avec le prix ou la notice quand ils existent.')
  }

  const famille = /^\/([^/]+)\/([^/]+)$/.exec(chemin)
  if (!famille) return null
  const prixDit = /\bprix\b/i.test(faits)
  switch (famille[1]) {
    case 'dci': {
      const x = t.split(' en Algérie')[0]
      const marques = /Noms commerciaux : ([^.]+)\./.exec(d)?.[1]
      const p = prixDit ? ' et prix' : ''
      return rendre(
        [`Médicaments à base de ${x} en Algérie : marques${p}`, `${x} en Algérie : marques${p}`, `${x} : marques${p}`],
        [marques && `Quels médicaments contiennent ${x} en Algérie ? ${marques}… Toutes les marques, dosages et formes enregistrés${prixDit ? ', avec les prix' : ''}.`,
          `Quels médicaments contiennent ${x} en Algérie ? Toutes les marques, dosages et formes enregistrés${prixDit ? ', avec les prix' : ''}.`],
        'Répond à la question du visiteur : sous quels noms trouver cette substance en Algérie.')
    }
    case 'marque': {
      const x = t.split(' : ')[0]
      return rendre([`${x} en Algérie : tous les dosages et formes`, `${x} : tous les dosages et formes`],
        [`Tous les dosages et formes de ${x} enregistrés en Algérie, avec la substance active, le laboratoire et les génériques. Fiche détaillée pour chacun.`],
        'Dit que la page réunit toute la gamme, ce qu’une fiche seule ne fait pas.')
    }
    case 'substitution': {
      const x = /^Substitution (.+?) — /.exec(t)?.[1]
      return x ? rendre([`Génériques de ${x} en Algérie : la liste`, `Génériques de ${x} en Algérie`],
        [`Liste des génériques de ${x} enregistrés en Algérie : marques, dosages, formes et laboratoires. Pour toute substitution, demandez à votre pharmacien.`],
        '« Génériques de… » est plus proche de ce que l’on tape que « Substitution ».') : null
    }
    case 'laboratoire': {
      const x = t.split(' — ')[0]
      return rendre([`${x} : médicaments enregistrés en Algérie`, `${x} : ses médicaments en Algérie`],
        [`Tous les médicaments du laboratoire ${x} enregistrés en Algérie : substances actives, produits retirés, origine locale ou importée.`],
        '« Médicaments » est plus clair que « portefeuille pharmaceutique ».')
    }
    case 'classes-therapeutiques': {
      const [code, reste] = [cheminLisible(famille[2]), t.split(' — ').slice(1).join(' — ').replace(/ : médicaments en Algérie$/, '')]
      return reste ? rendre([`${reste} : médicaments en Algérie (${code})`, `${reste} (${code}) en Algérie`],
        [`Quels médicaments de la classe « ${reste} » sont enregistrés en Algérie ? Substances actives et marques, par code ATC (${code}).`],
        'Le nom de la classe passe avant son code, que peu de visiteurs connaissent.') : null
    }
    case 'forme': {
      const x = t.split(' — ')[0]
      return rendre([`Médicaments en ${x} : liste en Algérie`], [`Tous les médicaments sous forme de ${x} enregistrés en Algérie : marques, substances actives et laboratoires, avec une fiche pour chacun.`],
        'Phrase plus naturelle, avec « médicaments » en premier.')
    }
  }
  return null
}
