'use client'

import type { Emplacement } from '@/lib/outils-suivi-core'
import { ALLERGIES_COURANTES, EXEMPLES_INTERACTIONS } from './exemples'
import { lienOutil, useT } from './commun'
import { LienOutil, VuOutil } from './suivi'

/** Accueil et page Outils : deux questions, une réponse en un clic. Les exemples ouvrent l'outil déjà rempli. */
export function AccueilVerifier({ de = 'accueil' }: { de?: Emplacement }) {
  const { t } = useT()
  return (
    <section className="home-block" aria-labelledby="home-verifier">
      <div className="home-block-head">
        <div>
          <h2 className="section-title" id="home-verifier">{t('Vérifier avant de dispenser', 'تحقق قبل الصرف')}</h2>
          <div className="section-sub">{t('Pour les étudiants et les pharmaciens. Gratuit, sans compte.', 'للطلبة والصيادلة. مجانًا ودون حساب.')}</div>
        </div>
      </div>
      <div className="vf-accueil">
        <VuOutil outil="interactions" de={de} className="home-card">
          <h3>💊 {t('Ces médicaments vont-ils ensemble ?', 'هل يمكن الجمع بين هذه الأدوية؟')}</h3>
          <p className="home-card-sub">{t('2 à 6 médicaments, par marque ou substance.', 'من 2 إلى 6 أدوية، بالاسم التجاري أو المادة الفعالة.')}</p>
          <div className="vf-exemples">
            {EXEMPLES_INTERACTIONS.map(e => <LienOutil key={e.fr} outil="interactions" de={de} prefetch={false} href={lienOutil('interactions', e.dcis)} rel="nofollow" className="vf-puce">{t(e.fr, e.ar)}</LienOutil>)}
          </div>
          <LienOutil outil="interactions" de={de} href={lienOutil('interactions')} className="vf-btn">{t('Vérifier une ordonnance', 'تحقق من وصفة')}</LienOutil>
        </VuOutil>
        <VuOutil outil="allergie" de={de} className="home-card">
          <h3>🩺 {t('Patient allergique : que faut-il éviter ?', 'مريض لديه حساسية: ما الذي يجب تجنبه؟')}</h3>
          <p className="home-card-sub">{t('Choisissez l’allergie, voyez les substances visées.', 'اختر الحساسية لتظهر المواد المعنية.')}</p>
          <div className="vf-exemples">
            {ALLERGIES_COURANTES.slice(0, 4).map(a => <LienOutil key={a.code} outil="allergie" de={de} prefetch={false} href={lienOutil('allergie', [], a.code)} rel="nofollow" className="vf-puce">{t(a.fr, a.ar)}</LienOutil>)}
          </div>
          <LienOutil outil="allergie" de={de} href={lienOutil('allergie')} className="vf-btn">{t('Vérifier une allergie', 'تحقق من حساسية')}</LienOutil>
        </VuOutil>
      </div>
    </section>
  )
}
