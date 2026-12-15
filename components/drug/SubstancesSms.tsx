/**
 * Fiche médicament : la ou les substances actives selon le référentiel EMA (SMS) — structure 2D,
 * formule brute, masse molaire, InChIKey et fraction active d'un sel. Données : lib/sms.ts.
 */
import { pickLang, type Lang } from '@/lib/i18n'
import { masseLisible, morceauxFormule, urlPubchem, urlStructure, type LienSms, type SubstanceSms } from '@/lib/sms-core'
import { StructureImage } from './StructureImage'

const RELATIONS = {
  approche: {
    fr: 'Correspondance approchée : nom rapproché de l’écriture anglaise, à confirmer',
    ar: 'مطابقة تقريبية: الاسم مقارب للكتابة الإنجليزية، قيد التأكيد',
    court: { fr: 'approché', ar: 'تقريبي' },
  },
  'fraction-active': {
    fr: 'Ce sel n’est pas dans SMS : la fiche montre sa fraction active',
    ar: 'هذا الملح غير موجود في SMS: تُعرض جزيئته الفعالة',
    court: { fr: 'fraction active', ar: 'الجزء الفعال' },
  },
} as const

function Formule({ formule }: { formule: string | null }) {
  const m = morceauxFormule(formule)
  if (!m.length) return null
  return (
    <span className="sms-formule" dir="ltr">
      {m.map((x, i) => (x.indice ? <sub key={i}>{x.texte}</sub> : <span key={i}>{x.texte}</span>))}
    </span>
  )
}

function InChIKey({ cle }: { cle: string }) {
  return (
    <a href={urlPubchem(cle)} target="_blank" rel="noopener nofollow" className="sms-inchikey" dir="ltr" title="PubChem">
      {cle}
    </a>
  )
}

function Carte({ lien, lang }: { lien: LienSms; lang: Lang }) {
  const s: SubstanceSms = lien.sms
  // Sel sans InChIKey dans SMS (Ceftriaxone sodium…) : on montre la structure de sa fraction active
  const avecCle = s.inchikey ? s : lien.fraction?.inchikey ? lien.fraction : null
  const image = urlStructure(avecCle?.inchikey)
  const rel = lien.relation === 'exact' ? null : RELATIONS[lien.relation]
  const masse = masseLisible(s.masse_molaire, lang)
  const nomFr = s.nom_fr && s.nom_fr.toUpperCase() !== s.nom.toUpperCase() ? s.nom_fr : null
  return (
    <article className="sms-carte">
      {image && avecCle && <StructureImage src={image} alt={pickLang(lang, { fr: `Structure de ${avecCle.nom}`, ar: `بنية ${avecCle.nom}` })} />}
      <div className="sms-infos">
        <div className="sms-titre" dir="ltr">
          <span className="sms-nom">{s.nom}</span>
          {rel && <span className="sms-relation" title={pickLang(lang, rel)}>{pickLang(lang, rel.court)}</span>}
        </div>
        {nomFr && <div className="sms-nom-fr" dir="ltr">{nomFr}</div>}
        <dl className="sms-grille">
          {s.formule && (<><dt>{pickLang(lang, { fr: 'Formule brute', ar: 'الصيغة الجزيئية' })}</dt><dd><Formule formule={s.formule} /></dd></>)}
          {masse && (<><dt>{pickLang(lang, { fr: 'Masse molaire', ar: 'الكتلة المولية' })}</dt><dd dir="ltr">{masse}</dd></>)}
          {s.inchikey && (<><dt>InChIKey</dt><dd><InChIKey cle={s.inchikey} /></dd></>)}
          {lien.fraction && (
            <>
              <dt>{pickLang(lang, { fr: 'Fraction active', ar: 'الجزء الفعال' })}</dt>
              <dd dir="ltr" className="sms-fraction">
                <strong>{lien.fraction.nom}</strong>
                {lien.fraction.formule && <> · <Formule formule={lien.fraction.formule} /></>}
                {lien.fraction.inchikey && <><br /><InChIKey cle={lien.fraction.inchikey} /></>}
              </dd>
            </>
          )}
        </dl>
        <div className="sms-codes" dir="ltr">
          <span className="fiche-code sms" title="EMA Substance Management Services">SMS {s.sms_id}</span>
          {s.ev_code && <span className="fiche-code sms" title="EudraVigilance (xEVMPD)">EV {s.ev_code}</span>}
          {s.unii && <span className="fiche-code sms" title="FDA Unique Ingredient Identifier">UNII {s.unii}</span>}
        </div>
      </div>
    </article>
  )
}

export function SubstancesSms({ liens, lang }: { liens: LienSms[]; lang: Lang }) {
  if (!liens.length) return null
  return (
    <section className="fiche-box">
      <h2 className="fiche-box-title">
        {pickLang(lang, { fr: 'Substance active — référentiel EMA', ar: 'المادة الفعالة — مرجع EMA' })}
      </h2>
      <div className="sms-liste">
        {liens.map(l => <Carte key={l.sms.sms_id} lien={l} lang={lang} />)}
      </div>
      <p className="sms-source">
        {pickLang(lang, {
          fr: 'Source : EMA, SPOR Substance Management Services (SMS). Structures : PubChem.',
          ar: 'المصدر: EMA، خدمات إدارة المواد SPOR (SMS). البُنى: PubChem.',
        })}
      </p>
    </section>
  )
}
