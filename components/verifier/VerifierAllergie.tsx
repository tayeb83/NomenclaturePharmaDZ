'use client'

import Link from 'next/link'
import { useState } from 'react'
import { CHOIX_ALLERGIES } from '@/lib/allergies-choix'
import type { VerificationAllergie } from '@/lib/verifier'
import { ChoixMedicaments, type Medicament } from './ChoixMedicaments'
import { ALLERGIES_COURANTES } from './exemples'
import { Entete, Etat, enMedicament, lienOutil, useT, useVerification } from './commun'
import { LienOutil } from './suivi'

const VISEES_MAX = 12
const dciHref = (dci: string) => `/dci/${encodeURIComponent(dci.toLowerCase())}`

export function VerifierAllergie({ initiaux, allergieInitiale }: { initiaux: string[]; allergieInitiale: string }) {
  const { lang, t } = useT()
  const [code, setCode] = useState(allergieInitiale)
  const [meds, setMeds] = useState<Medicament[]>(() => initiaux.map(enMedicament))
  const [saisi, setSaisi] = useState(false)
  const dcis = [...new Set(meds.map(m => m.dci))]
  const url = code ? `/api/verifier/allergie?${new URLSearchParams([['a', code], ...dcis.map(d => ['m', d])])}` : null
  // la liste des substances visées n'est pas encore une vérification : on ne compte qu'à partir d'un médicament
  const { data, erreur, enCours, reessayer } = useVerification<VerificationAllergie>('allergie', url, url && dcis.length ? `${code}|${[...dcis].sort().join('|')}` : null, saisi)
  const choisir = (c: string) => { setSaisi(true); setCode(c) }

  const courante = ALLERGIES_COURANTES.some(a => a.code === code)
  const groupe = (classe: boolean) => CHOIX_ALLERGIES.filter(a => a.classe === classe).map(a => <option key={a.code} value={a.code}>{a.fr}</option>)

  return (
    <>
      <Entete page="allergie" titre={t('Allergie connue : ce médicament est-il concerné ?', 'حساسية معروفة: هل هذا الدواء معني بها؟')}
        chapeau={t('Choisissez l’allergie du patient, puis les médicaments à vérifier. Sans compte.', 'اختر حساسية المريض ثم الأدوية المراد التحقق منها. دون حساب.')} />
      <div className="page-body"><div className="container vf-page vf-pile">
        <div className="vf-carte">
          <p className="vf-etape" id="vf-allergie">1. {t('Allergie du patient', 'حساسية المريض')}</p>
          <div className="vf-exemples" role="group" aria-labelledby="vf-allergie">
            {ALLERGIES_COURANTES.map(a => (
              <button key={a.code} type="button" className="vf-puce" aria-pressed={code === a.code} onClick={() => choisir(a.code)}>{t(a.fr, a.ar)}</button>
            ))}
            <select value={courante ? '' : code} onChange={e => choisir(e.target.value)} aria-label={t('Autre allergie', 'حساسية أخرى')} className={code && !courante ? 'on' : ''}>
              <option value="">{t('Autre allergie…', 'حساسية أخرى…')}</option>
              <optgroup label={t('Classes', 'أصناف')}>{groupe(true)}</optgroup>
              <optgroup label={t('Substances', 'مواد فعالة')}>{groupe(false)}</optgroup>
            </select>
          </div>
          <ChoixMedicaments id="vf-meds" lang={lang} choisis={meds} onChange={m => { setSaisi(true); setMeds(m) }} label={`2. ${t('Médicaments à vérifier', 'الأدوية المراد التحقق منها')}`} />
          {!code && meds.length > 0 && <p className="vf-aide">{t('Choisissez l’allergie pour lancer la vérification.', 'اختر الحساسية لبدء التحقق.')}</p>}
        </div>

        <Etat enCours={enCours} erreur={erreur} reessayer={reessayer} />

        <div aria-live="polite" className="vf-pile">
          {data?.medicaments.map(m => <Verdict key={m.dci} m={m} agent={data.agent} nom={meds.filter(x => x.dci === m.dci).map(x => x.nom).join(' / ')} />)}
          {data && (
            <div className="vf-carte">
              <b>{t(`Substances de la nomenclature visées par l’allergie « ${data.agent} »`, 'مواد المدونة المعنية بهذه الحساسية')} ({data.visees.length})</b>
              {data.visees.length === 0
                ? <p>{t('Aucune substance de la nomenclature algérienne n’est rattachée à cette allergie.', 'لا توجد مادة في المدونة الجزائرية مرتبطة بهذه الحساسية.')}</p>
                : <p className="vf-visees" dir="ltr">{data.visees.slice(0, VISEES_MAX).map(v => <Link key={v.dci} href={dciHref(v.dci)}>{v.dci}</Link>)}</p>}
              <Link href={`/allergies/${data.code}`} rel="nofollow">{t('Liste complète et source', 'القائمة الكاملة والمصدر')} ›</Link>
            </div>
          )}
          {data && dcis.length >= 2 && (
            <div className="vf-suite"><LienOutil outil="interactions" de="verifier" href={lienOutil('interactions', dcis)} className="vf-btn">💊 {t('Vérifier aussi les interactions entre eux', 'تحقق أيضًا من التداخلات بينها')}</LienOutil></div>
          )}
          <p className="vf-note">{t('Source : Human Disease Ontology. Les excipients ne sont pas vérifiés (la nomenclature ne les donne pas : voir le RCP) et aucune allergie croisée n’est déduite. Information destinée aux étudiants et professionnels de santé : elle ne remplace pas l’avis d’un médecin ou d’un pharmacien. Vos saisies ne sont pas enregistrées.', 'المصدر: Human Disease Ontology. لا يتم التحقق من السواغات (المدونة لا تذكرها: راجع ملخص خصائص المنتج) ولا يُستنتج أي تصالب بين الحساسيات. معلومة موجهة إلى الطلبة ومهنيي الصحة ولا تغني عن استشارة الطبيب أو الصيدلي. لا يتم تسجيل ما تدخله.')}</p>
        </div>
      </div></div>
    </>
  )
}

function Verdict({ m, nom, agent }: { m: VerificationAllergie['medicaments'][number]; nom: string; agent: string }) {
  const { t } = useT()
  const { etat, relation } = m.verdict
  const v = m.inconnu ? { cls: 'gris', icone: '?', titre: t('Médicament non reconnu', 'دواء غير معروف'), texte: t('Il ne figure pas dans la nomenclature : il n’a pas été vérifié.', 'غير موجود في المدونة: لم يتم التحقق منه.') }
    : etat === 'concerne' ? {
      cls: 'rouge', icone: '⊗', titre: t('Concerné par cette allergie', 'معني بهذه الحساسية'),
      texte: relation === 'classe' ? t(`Il appartient à la classe visée : ${agent}.`, `ينتمي إلى الصنف المعني: ${agent}.`)
        : relation === 'proche' ? t(`Il contient une substance proche de l’agent (${agent}), rattachement à confirmer.`, `يحتوي على مادة قريبة من العامل المسبب (${agent})، ارتباط قيد التأكيد.`)
          : t(`Il contient la substance en cause : ${agent}.`, `يحتوي على المادة المسببة: ${agent}.`),
    }
    : etat === 'meme_classe' ? {
      cls: 'ambre', icone: '▲', titre: t(`Même classe : ${m.classes[0]}`, `الصنف نفسه: ${m.classes[0]}`),
      texte: t(`L’allergie choisie (${agent}) et ce médicament relèvent de la même classe. La source ne dit rien d’une allergie croisée : à vérifier avant de dispenser.`, `الحساسية المختارة (${agent}) وهذا الدواء من الصنف نفسه. لا يذكر المصدر شيئًا عن التصالب: يجب التحقق قبل الصرف.`),
    }
    : etat === 'non_evalue' ? { cls: 'gris', icone: '?', titre: t('Non évalué', 'غير مقيَّم'), texte: t('La classe d’au moins une de ses substances n’est pas renseignée : on ne peut pas conclure.', 'صنف مادة واحدة على الأقل غير محدد: لا يمكن الاستنتاج.') }
    : { cls: 'gris', icone: '○', titre: t('Rien de signalé', 'لا شيء مذكور'), texte: t('La source ne relie pas ce médicament à cette allergie. Cela ne prouve pas l’absence de risque.', 'لا يربط المصدر هذا الدواء بهذه الحساسية. هذا لا يثبت غياب الخطر.') }
  return (
    <article className={`vf-carte vf-verdict ${v.cls}`}>
      <span className="vf-icone" aria-hidden>{v.icone}</span>
      <div>
        <h2><span dir="ltr">{nom}</span></h2>
        {nom !== m.dci && <small dir="ltr">{m.dci}</small>}
        <p><b>{v.titre}.</b> {v.texte}</p>
      </div>
    </article>
  )
}
