'use client'

import { useId, useState } from 'react'
import { useLanguage } from '@/components/i18n/LanguageProvider'
import { AVIS_TYPES, MESSAGE_MAX, MESSAGE_MIN, type AvisType } from '@/lib/avis-core'

export type AvisContexte = { page: string; sujet: string | null }

const TYPES: Record<AvisType, { icone: string; fr: string; ar: string; aideFr: string; aideAr: string }> = {
  idee: { icone: '💡', fr: 'Une idée', ar: 'فكرة', aideFr: 'Que voudriez-vous trouver sur DwaDZ ?', aideAr: 'ماذا تودّون أن تجدوا على DwaDZ؟' },
  erreur: { icone: '🛠️', fr: 'Une erreur', ar: 'خطأ', aideFr: 'Qu’est-ce qui est faux, et où ?', aideAr: 'ما الخطأ، وأين؟' },
  critique: { icone: '💬', fr: 'Une critique', ar: 'نقد', aideFr: 'Qu’est-ce qui vous gêne ? Dites-le franchement.', aideAr: 'ما الذي يزعجكم؟ قولوه بصراحة.' },
  autre: { icone: '✉️', fr: 'Autre', ar: 'أمر آخر', aideFr: 'Une question, un partenariat…', aideAr: 'سؤال، شراكة…' },
}

/** Formulaire commun au bouton « Votre avis » et à la page /contact. */
export function AvisForm({ contexte }: { contexte?: AvisContexte }) {
  const { lang } = useLanguage()
  const t = (fr: string, ar: string) => (lang === 'ar' ? ar : fr)
  const id = useId()
  const [type, setType] = useState<AvisType>('idee')
  const [message, setMessage] = useState('')
  const [email, setEmail] = useState('')
  const [website, setWebsite] = useState('')
  const [avecContexte, setAvecContexte] = useState(true)
  const [erreur, setErreur] = useState<{ champ?: 'message' | 'email'; texte: string } | null>(null)
  const [envoi, setEnvoi] = useState(false)
  const [fini, setFini] = useState<{ reponse: boolean } | null>(null)

  const texteErreur = (code: string): { champ?: 'message' | 'email'; texte: string } => {
    if (code === 'message') return { champ: 'message', texte: t('Écrivez votre message (5 à 2 000 caractères).', 'اكتبوا رسالتكم (من 5 إلى 2000 حرف).') }
    if (code === 'email') return { champ: 'email', texte: t('Cette adresse e-mail semble incomplète.', 'يبدو أن البريد الإلكتروني غير مكتمل.') }
    if (code === 'rate') return { texte: t('Trop de messages envoyés. Réessayez dans une heure.', 'أُرسلت رسائل كثيرة. أعيدوا المحاولة بعد ساعة.') }
    return { texte: t('Le message n’est pas parti. Votre texte est gardé : réessayez dans un instant.', 'لم تُرسل الرسالة. نصكم محفوظ: أعيدوا المحاولة بعد قليل.') }
  }

  async function envoyer(e: React.FormEvent) {
    e.preventDefault()
    if (envoi) return
    const refuser = (code: string) => {
      const err = texteErreur(code)
      setErreur(err)
      if (err.champ) document.getElementById(`${id}-${err.champ}`)?.focus()
    }
    if (message.trim().length < MESSAGE_MIN) return refuser('message')
    setEnvoi(true); setErreur(null)
    try {
      const res = await fetch('/api/avis', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type, message, email, website, lang,
          page: avecContexte ? contexte?.page : undefined, sujet: avecContexte ? contexte?.sujet : undefined,
        }),
      })
      if (res.ok) { setFini({ reponse: !!email.trim() }); setMessage('') }
      else refuser((await res.json().catch(() => ({}))).error || 'serveur')
    } catch { refuser('reseau') } finally { setEnvoi(false) }
  }

  if (fini) {
    return (
      <div className="av-ok" role="status">
        <i aria-hidden="true">✓</i>
        <h3>{t('Message envoyé, merci !', 'تم إرسال الرسالة، شكرًا!')}</h3>
        <p>{fini.reponse
          ? t('Il sera lu. Si une réponse est utile, elle arrivera par e-mail.', 'ستُقرأ رسالتكم. وإذا لزم الرد، فسيصلكم عبر البريد الإلكتروني.')
          : t('Il sera lu, même sans adresse e-mail.', 'ستُقرأ رسالتكم حتى بدون بريد إلكتروني.')}</p>
        <button type="button" className="av-lien" onClick={() => setFini(null)}>{t('Écrire un autre message', 'كتابة رسالة أخرى')}</button>
      </div>
    )
  }

  return (
    <form className="av-form" onSubmit={envoyer} noValidate>
      <fieldset className="av-types">
        <legend>{t('Votre message concerne', 'رسالتكم تخص')}</legend>
        {AVIS_TYPES.map(k => (
          <label key={k} className={k === type ? 'on' : undefined}>
            <input type="radio" name={`${id}-type`} value={k} checked={k === type} onChange={() => setType(k)} />
            <span aria-hidden="true">{TYPES[k].icone}</span> {t(TYPES[k].fr, TYPES[k].ar)}
          </label>
        ))}
      </fieldset>
      {contexte && avecContexte && (
        <div className="av-ctx">
          <span>{t('À propos de :', 'بخصوص:')} <b><bdi>{contexte.sujet || t('cette page', 'هذه الصفحة')}</bdi></b></span>
          <button type="button" className="av-lien" onClick={() => setAvecContexte(false)}>{t('Retirer', 'حذف')}</button>
        </div>
      )}
      <label className="av-champ" htmlFor={`${id}-message`}>{t('Votre message', 'رسالتكم')}
        <textarea id={`${id}-message`} value={message} maxLength={MESSAGE_MAX} rows={4} required
          aria-invalid={erreur?.champ === 'message' || undefined} aria-describedby={erreur ? `${id}-err` : undefined}
          placeholder={t(TYPES[type].aideFr, TYPES[type].aideAr)} onChange={e => { setMessage(e.target.value); setErreur(null) }} />
      </label>
      <label className="av-champ" htmlFor={`${id}-email`}>{t('Votre e-mail (facultatif)', 'بريدكم الإلكتروني (اختياري)')}
        <input id={`${id}-email`} type="email" dir="ltr" autoComplete="email" value={email}
          aria-invalid={erreur?.champ === 'email' || undefined} aria-describedby={erreur ? `${id}-err` : undefined}
          onChange={e => { setEmail(e.target.value); setErreur(null) }} />
        <small>{t('Seulement pour vous répondre.', 'فقط للرد عليكم.')}</small>
      </label>
      {/* piège à robots : invisible et hors tabulation */}
      <div className="av-piege" aria-hidden="true">
        <input type="text" name="website" tabIndex={-1} autoComplete="off" value={website} onChange={e => setWebsite(e.target.value)} />
      </div>
      {erreur && <p className="av-err" id={`${id}-err`} role="alert">{erreur.texte}</p>}
      <button className="av-envoi" disabled={envoi}>{envoi ? t('Envoi…', 'جارٍ الإرسال…') : t('Envoyer mon message', 'إرسال رسالتي')}</button>
      <p className="av-note">
        {t('N’indiquez aucune information de santé personnelle. Pour un conseil médical, voyez votre médecin ou pharmacien.',
          'لا تذكروا أي معلومة صحية شخصية. للحصول على نصيحة طبية، استشيروا الطبيب أو الصيدلي.')}{' '}
        <a href="/privacy">{t('Confidentialité', 'الخصوصية')}</a>
      </p>
    </form>
  )
}
