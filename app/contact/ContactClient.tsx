'use client'

import { useLanguage } from '@/components/i18n/LanguageProvider'
import { AvisForm } from '@/components/avis/AvisForm'

const EMAIL = 'admin@nomenclature-pharma.org'

export function ContactClient() {
  const { lang } = useLanguage()
  const t = (fr: string, ar: string) => (lang === 'ar' ? ar : fr)

  return (
    <div className="av-page">
      <h1>{t('Écrivez-nous', 'راسلونا')}</h1>
      <p>{t('Une idée, une erreur, une critique : chaque message aide à améliorer DwaDZ.', 'فكرة أو خطأ أو نقد: كل رسالة تساعد على تحسين DwaDZ.')}</p>
      <div className="av-carte"><AvisForm /></div>
      <p className="av-mail">{t('Vous préférez l’e-mail ?', 'تفضلون البريد الإلكتروني؟')} <a href={`mailto:${EMAIL}`}><bdi>{EMAIL}</bdi></a></p>
      <p className="av-miph">
        <strong>{t('Important :', 'مهم:')} </strong>
        {t('DwaDZ est une plateforme indépendante qui diffuse les données officielles du MIPH. Pour toute question réglementaire officielle, contactez directement le',
          'DwaDZ منصة مستقلة تنشر البيانات الرسمية للـ MIPH. لأي استفسار رسمي تنظيمي، تواصل مباشرة مع')}{' '}
        <a href="https://www.industrie.gov.dz" target="_blank" rel="noopener noreferrer">{t('Ministère de l’Industrie Pharmaceutique', 'وزارة الصناعة الصيدلانية')}</a>.
      </p>
    </div>
  )
}
