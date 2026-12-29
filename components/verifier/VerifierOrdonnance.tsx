'use client'

import { useState } from 'react'
import { NIVEAU } from '@/components/drug/InteractionsAnsmSection'
import type { VerificationInteractions } from '@/lib/verifier'
import type { Paire } from '@/lib/verifier-core'
import { ChoixMedicaments, type Medicament } from './ChoixMedicaments'
import { EXEMPLES_INTERACTIONS } from './exemples'
import { Entete, Etat, enMedicament, lienOutil, useT, useVerification } from './commun'
import { LienOutil } from './suivi'

export function VerifierOrdonnance({ initiaux }: { initiaux: string[] }) {
  const { lang, t } = useT()
  const [meds, setMeds] = useState<Medicament[]>(() => initiaux.map(enMedicament))
  const [saisi, setSaisi] = useState(false)
  const dcis = [...new Set(meds.map(m => m.dci))]
  // deux marques de la même substance : l'API ne reçoit que des substances distinctes, le doublon se voit ici
  const doublons = dcis.map(d => meds.filter(m => m.dci === d)).filter(l => l.length > 1)
  const url = dcis.length >= 2 ? `/api/verifier/interactions?${new URLSearchParams([...dcis.map(d => ['m', d]), ['lang', lang]])}` : null
  const { data, erreur, enCours, reessayer } = useVerification<VerificationInteractions>('interactions', url, url && [...dcis].sort().join('|'), saisi)

  const nom = (i: number) => { const d = data!.medicaments[i].dci; return meds.filter(m => m.dci === d).map(m => m.nom).join(' / ') }
  const signalees = data?.paires.filter(p => p.etat === 'interaction' || p.etat === 'doublon') ?? []
  const autres = data?.paires.filter(p => p.etat === 'non_evalue' || p.etat === 'rien') ?? []
  const nonEvaluees = autres.filter(p => p.etat === 'non_evalue').length
  const inconnus = data?.medicaments.filter(m => m.inconnu) ?? []
  const pire = data?.paires[0]?.niveau ?? null
  const nbInter = signalees.filter(p => p.etat === 'interaction').length

  return (
    <>
      <Entete page="interactions" titre={t('Ces médicaments vont-ils ensemble ?', 'هل يمكن الجمع بين هذه الأدوية؟')}
        chapeau={t('Ajoutez les médicaments d’une ordonnance : les interactions du Thesaurus ANSM s’affichent aussitôt. Sans compte.', 'أضف أدوية الوصفة فتظهر فورًا التداخلات حسب دليل ANSM. دون حساب.')} />
      <div className="page-body"><div className="container vf-page vf-pile">
        <div className="vf-carte">
          <ChoixMedicaments id="vf-meds" lang={lang} choisis={meds} onChange={m => { setSaisi(true); setMeds(m) }}
            label={t('Médicaments à vérifier (2 à 6)', 'الأدوية المراد التحقق منها (2 إلى 6)')} />
          {meds.length === 0 && (
            <div className="vf-exemples">
              <span>{t('Voir un exemple :', 'شاهد مثالًا:')}</span>
              {EXEMPLES_INTERACTIONS.map(e => (
                <button key={e.fr} type="button" className="vf-puce" onClick={() => setMeds(e.dcis.map(enMedicament))}>{t(e.fr, e.ar)}</button>
              ))}
            </div>
          )}
          {dcis.length === 1 && doublons.length === 0 && <p className="vf-aide">{t('Ajoutez un second médicament pour lancer la vérification.', 'أضف دواءً ثانيًا لبدء التحقق.')}</p>}
        </div>

        {doublons.map(l => (
          <div key={l[0].dci} className="vf-carte vf-alerte">
            <b>{t('Même substance en double', 'المادة نفسها مكررة')} : <span dir="ltr">{l[0].dci}</span></b>
            <p dir="auto">{t(`${l.map(m => m.nom).join(' et ')} contiennent la même substance : attention au cumul des doses.`, `${l.map(m => m.nom).join(' و')}: المادة نفسها، انتبه إلى تراكم الجرعات.`)}</p>
          </div>
        ))}

        <Etat enCours={enCours} erreur={erreur} reessayer={reessayer} />

        <div aria-live="polite" className="vf-pile">
          {data && (
            <>
              {data.paires.length > 0 && (
                <div className="vf-bilan" style={pire ? { background: NIVEAU[pire].solid, color: '#fff' } : undefined}>
                  <b>
                    {nbInter > 0
                      ? t(`${nbInter} association${nbInter > 1 ? 's' : ''} avec interaction signalée`, `عدد حالات الجمع ذات التداخل المذكور: ${nbInter}`)
                      : signalees.length > 0 ? t('Substance en double', 'مادة مكررة')
                        : nonEvaluees > 0 ? t('Vérification incomplète', 'تحقق غير مكتمل')
                          : t('Aucune interaction signalée par le Thesaurus ANSM', 'لا يذكر دليل ANSM أي تداخل')}
                  </b>
                  <span>
                    {pire ? <>{t('La plus grave :', 'الأشد خطورة:')} {NIVEAU[pire].icon} {NIVEAU[pire][lang]}</>
                      : signalees.length > 0 ? t('Pas d’interaction signalée, mais une même substance figure dans plusieurs médicaments.', 'لا تداخل مذكور، لكن المادة نفسها موجودة في أكثر من دواء.')
                        : nonEvaluees > 0 ? t('Au moins une substance ne figure pas dans le thésaurus : on ne peut pas conclure.', 'مادة واحدة على الأقل غير واردة في الدليل: لا يمكن الاستنتاج.')
                          : t('Cela ne prouve pas l’absence de risque.', 'هذا لا يثبت غياب الخطر.')}
                  </span>
                </div>
              )}
              {inconnus.map(m => <p key={m.dci} className="vf-carte vf-alerte"><span dir="ltr">{m.dci}</span> : {t('médicament non reconnu, il n’a pas été vérifié.', 'دواء غير معروف، لم يتم التحقق منه.')}</p>)}
              {signalees.map(p => <CartePaire key={`${p.a}-${p.b}`} p={p} a={nom(p.a)} b={nom(p.b)} />)}
              {autres.length > 0 && (
                <div className="vf-carte">
                  <b>{t('Autres associations', 'حالات الجمع الأخرى')}</b>
                  <ul className="vf-lignes">
                    {autres.map(p => (
                      <li key={`${p.a}-${p.b}`}>
                        <span dir="ltr">{nom(p.a)} + {nom(p.b)}</span>
                        <small>{p.etat === 'rien' ? t('Rien de signalé', 'لا شيء مذكور') : <>{t('Non évalué, absent du thésaurus :', 'غير مقيَّم، غير وارد في الدليل:')} <span dir="ltr">{p.absentes.join(', ')}</span></>}</small>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              <div className="vf-suite">
                <LienOutil outil="allergie" de="verifier" href={lienOutil('allergie', dcis)} className="vf-btn">🩺 {t('Patient allergique ? Vérifier ces médicaments', 'مريض لديه حساسية؟ تحقق من هذه الأدوية')}</LienOutil>
                <LienOutil outil="comparateur" de="verifier" href="/outils/comparateur-medicaments" className="vf-btn clair">⚖️ {t('Comparateur détaillé (avec compte)', 'المقارنة المفصلة (بحساب)')}</LienOutil>
              </div>
            </>
          )}
          <p className="vf-note">{t('Source : Thesaurus des interactions médicamenteuses, ANSM (France). Information destinée aux étudiants et professionnels de santé : elle ne remplace pas l’avis d’un médecin ou d’un pharmacien. Vos saisies ne sont pas enregistrées.', 'المصدر: دليل التداخلات الدوائية، ANSM (فرنسا). معلومة موجهة إلى الطلبة ومهنيي الصحة ولا تغني عن استشارة الطبيب أو الصيدلي. لا يتم تسجيل ما تدخله.')}</p>
        </div>
      </div></div>
    </>
  )
}

function CartePaire({ p, a, b }: { p: Paire; a: string; b: string }) {
  const { lang, t } = useT()
  const n = p.niveau ? NIVEAU[p.niveau] : null
  return (
    <article className={`vf-carte${n ? ' vf-paire' : ' vf-alerte'}`} style={n ? { borderInlineStartColor: n.solid } : undefined}>
      <h2 dir="ltr">{a} <span>+</span> {b}</h2>
      {p.communes.length > 0 && (
        <p><b>{t('Même substance dans les deux :', 'المادة نفسها في الدواءين:')}</b> <span dir="ltr">{p.communes.join(', ')}</span>. {t('Attention au cumul des doses.', 'انتبه إلى تراكم الجرعات.')}</p>
      )}
      {p.items.map(it => {
        const texte = { dir: it.langue === 'ar' ? 'rtl' : 'ltr', lang: it.langue }
        const s = NIVEAU[it.niveau]
        return (
          <section key={it.id}>
            <span className="fs-sev" style={{ background: s.solid }}>{s.icon} {it.niveaux.map(k => NIVEAU[k][lang]).join(' / ')}</span>
            <p {...texte} className="vf-texte">{it.risque}</p>
            {it.conduite && <><b>{t('Conduite à tenir', 'السلوك الواجب اتباعه')}</b><p {...texte} className="vf-texte">{it.conduite}</p></>}
            <small>
              <span dir="ltr">{it.substance} + {it.partenaire_origine ?? it.partenaire}</span>
              {it.source && it.source.type !== 'ansm' ? ` · ${t('Source', 'المصدر')} : ${it.source.titre || it.source.url || ''}` : it.page ? ` · ANSM, p. ${it.page}` : ' · ANSM'}
              {it.relue === false && ' · ترجمة قيد المراجعة'}
            </small>
          </section>
        )
      })}
      {p.absentes.length > 0 && <p className="vf-aide">{t('Absent du thésaurus, non évalué :', 'غير وارد في الدليل، غير مقيَّم:')} <span dir="ltr">{p.absentes.join(', ')}</span></p>}
    </article>
  )
}
