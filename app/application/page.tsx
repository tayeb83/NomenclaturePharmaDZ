'use client'

import { useEffect, useState } from 'react'
import { useLanguage } from '@/components/i18n/LanguageProvider'

/** App web DwaDZ (PWA copiée dans public/app/ par `npm run sync:app`). */
const APP_PATH = '/app/index.html'
const BLUE = '#173f82'
const MUTED = '#5b6474'
const CARD: React.CSSProperties = {
  background: '#fff', border: '1px solid #e3e8ef', borderRadius: 14, padding: 16,
  boxShadow: '0 1px 4px rgba(15, 23, 42, 0.06)', marginBottom: 24,
}
const H2: React.CSSProperties = { fontSize: 22, margin: '0 0 14px' }

type Device = 'android' | 'iphone-safari' | 'iphone-chrome'
type Step = { icon: string; fr: React.ReactNode; ar: React.ReactNode }

/** Touche ou bouton de l'interface du téléphone, mis en évidence dans le texte. */
function Key({ children }: { children: React.ReactNode }) {
  return (
    <span style={{
      display: 'inline-block', padding: '1px 8px', margin: '0 2px', borderRadius: 6,
      border: `1px solid ${BLUE}`, background: '#eef3fb', color: BLUE, fontWeight: 700, whiteSpace: 'nowrap',
    }}>
      {children}
    </span>
  )
}

const OPEN_STEP: Step = {
  icon: '🌐',
  fr: <>Touchez le bouton <Key>Ouvrir l’application</Key> en haut de cette page.</>,
  ar: <>اضغط على زر <Key>فتح التطبيق</Key> في أعلى هذه الصفحة.</>,
}

const TUTOS: Record<Device, { fr: string; ar: string; browserFr: string; browserAr: string; steps: Step[] }> = {
  android: {
    fr: 'Android', ar: 'أندرويد', browserFr: 'avec Chrome', browserAr: 'عبر Chrome',
    steps: [
      OPEN_STEP,
      {
        icon: '📲',
        fr: <>Sur l’accueil de DwaDZ, touchez <Key>📲 Installer l’application</Key>, puis <Key>Installer</Key>.</>,
        ar: <>في الصفحة الرئيسية لـ DwaDZ، اضغط على <Key>📲 تثبيت التطبيق</Key> ثم <Key>تثبيت</Key>.</>,
      },
      {
        icon: '⋮',
        fr: <>Pas de fenêtre ? Touchez le menu <Key>⋮</Key> en haut à droite de Chrome, puis <Key>Installer l’application</Key> ou <Key>Ajouter à l’écran d’accueil</Key>.</>,
        ar: <>لم تظهر النافذة؟ اضغط على القائمة <Key>⋮</Key> أعلى يمين Chrome، ثم <Key>تثبيت التطبيق</Key> أو <Key>إضافة إلى الشاشة الرئيسية</Key>.</>,
      },
      {
        icon: '✅',
        fr: <>L’icône <b>DwaDZ</b> apparaît sur votre écran d’accueil : ouvrez-la comme n’importe quelle application.</>,
        ar: <>تظهر أيقونة <b>DwaDZ</b> على شاشتك الرئيسية: افتحها مثل أي تطبيق آخر.</>,
      },
    ],
  },
  'iphone-safari': {
    fr: 'iPhone', ar: 'آيفون', browserFr: 'avec Safari', browserAr: 'عبر Safari',
    steps: [
      OPEN_STEP,
      {
        icon: '⬆️',
        fr: <>Touchez le bouton <Key>Partager ⬆️</Key> (carré avec une flèche, <b>en bas</b> de l’écran).</>,
        ar: <>اضغط على زر <Key>مشاركة ⬆️</Key> (مربع بسهم، <b>في أسفل</b> الشاشة).</>,
      },
      {
        icon: '➕',
        fr: <>Faites défiler la liste et touchez <Key>Sur l’écran d’accueil ➕</Key>.</>,
        ar: <>مرّر القائمة واضغط على <Key>إضافة إلى الشاشة الرئيسية ➕</Key>.</>,
      },
      {
        icon: '✅',
        fr: <>Touchez <Key>Ajouter</Key> en haut à droite : l’icône <b>DwaDZ</b> apparaît sur votre écran d’accueil.</>,
        ar: <>اضغط على <Key>إضافة</Key> في الأعلى: تظهر أيقونة <b>DwaDZ</b> على شاشتك الرئيسية.</>,
      },
    ],
  },
  'iphone-chrome': {
    fr: 'iPhone', ar: 'آيفون', browserFr: 'avec Chrome', browserAr: 'عبر Chrome',
    steps: [
      OPEN_STEP,
      {
        icon: '⬆️',
        fr: <>Touchez <Key>Partager ⬆️</Key>, <b>à droite de la barre d’adresse</b> (en haut).</>,
        ar: <>اضغط على <Key>مشاركة ⬆️</Key>، <b>يمين شريط العنوان</b> (في الأعلى).</>,
      },
      {
        icon: '➕',
        fr: <>Touchez <Key>Ajouter à l’écran d’accueil</Key> (faites défiler si besoin), puis <Key>Ajouter</Key>.</>,
        ar: <>اضغط على <Key>إضافة إلى الشاشة الرئيسية</Key> (مرّر إذا لزم الأمر)، ثم <Key>إضافة</Key>.</>,
      },
      {
        icon: '💡',
        fr: <>Option absente ? Mettez à jour iOS et Chrome, ou ouvrez <b>dzair-pharma.net/app</b> dans <b>Safari</b> et suivez l’onglet « iPhone avec Safari ».</>,
        ar: <>الخيار غير موجود؟ حدّث iOS وChrome، أو افتح <b>dzair-pharma.net/app</b> في <b>Safari</b> واتبع تبويب « آيفون عبر Safari ».</>,
      },
    ],
  },
}

const FAQ: { qFr: string; qAr: string; aFr: string; aAr: string }[] = [
  {
    qFr: 'Est-ce gratuit ? Faut-il un compte ?',
    qAr: 'هل التطبيق مجاني؟ هل يلزم حساب؟',
    aFr: 'Oui, c’est gratuit, sans inscription et sans passer par un store. Aucun fichier n’est téléchargé : l’application est installée par votre navigateur.',
    aAr: 'نعم، مجاني وبدون تسجيل ودون المرور بمتجر. لا يتم تنزيل أي ملف: المتصفح هو من يثبّت التطبيق.',
  },
  {
    qFr: 'Comment se fait la mise à jour ?',
    qAr: 'كيف يتم التحديث؟',
    aFr: 'Automatiquement : à chaque ouverture avec internet, vous avez la dernière version.',
    aAr: 'تلقائيًا: عند كل فتح مع اتصال بالإنترنت تحصل على آخر إصدار.',
  },
  {
    qFr: 'Est-ce que ça marche sans internet ?',
    qAr: 'هل يعمل دون إنترنت؟',
    aFr: 'L’application s’ouvre hors connexion, mais la recherche et les pharmacies de garde ont besoin d’internet pour afficher des données à jour.',
    aAr: 'يفتح التطبيق دون اتصال، لكن البحث وصيدليات المناوبة يحتاجان إلى الإنترنت لعرض بيانات محدّثة.',
  },
  {
    qFr: 'Et mes données personnelles ?',
    qAr: 'وماذا عن بياناتي الشخصية؟',
    aFr: 'Vos réglages (langue, allergie connue, recherches récentes) restent uniquement sur votre téléphone. La position n’est utilisée que si vous demandez un itinéraire.',
    aAr: 'إعداداتك (اللغة، الحساسية المعروفة، عمليات البحث الأخيرة) تبقى على هاتفك فقط. لا يُستخدم الموقع إلا إذا طلبت مسارًا.',
  },
  {
    qFr: 'Comment la supprimer ?',
    qAr: 'كيف أحذفه؟',
    aFr: 'Appui long sur l’icône DwaDZ, puis « Supprimer » ou « Désinstaller », comme pour toute application.',
    aAr: 'ضغطة مطوّلة على أيقونة DwaDZ ثم « حذف » أو « إلغاء التثبيت »، مثل أي تطبيق.',
  },
]

function detectDevice(): Device | null {
  const ua = navigator.userAgent
  const ios = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  if (ios) return /CriOS|FxiOS|EdgiOS/.test(ua) ? 'iphone-chrome' : 'iphone-safari'
  if (/Android/i.test(ua)) return 'android'
  return null
}

export default function ApplicationPage() {
  const { lang } = useLanguage()
  const ar = lang === 'ar'
  const t = (fr: string, arText: string) => (ar ? arText : fr)
  const [device, setDevice] = useState<Device>('android')
  const [detected, setDetected] = useState<Device | null>(null)

  useEffect(() => {
    const d = detectDevice()
    setDetected(d)
    if (d) setDevice(d)
  }, [])

  const tuto = TUTOS[device]

  return (
    <div className="page-body">
      <div className="container" style={{ maxWidth: 820 }}>
        {/* En-tête : ouvrir l'application */}
        <section style={{
          textAlign: 'center', marginBottom: 24, background: BLUE, color: '#fff', borderRadius: 18, padding: '28px 20px',
        }}>
          <div style={{ fontSize: 48 }} aria-hidden="true">📲</div>
          <h1 style={{ color: '#fff', margin: '0 0 8px' }}>
            {t('DwaDZ sur votre téléphone', 'DwaDZ على هاتفك')}
          </h1>
          <p style={{ color: 'rgba(255,255,255,0.88)', margin: '0 0 18px', lineHeight: 1.6 }}>
            {t(
              'Médicaments, pharmacies de garde, alertes : toutes les fonctions de DwaDZ dans une application installée sur votre écran d’accueil. Gratuite, sans store, en 30 secondes.',
              'الأدوية، صيدليات المناوبة، التنبيهات: كل وظائف DwaDZ في تطبيق على شاشتك الرئيسية. مجاني، دون متجر، في 30 ثانية.'
            )}
          </p>
          <a href={APP_PATH} style={{
            display: 'inline-block', background: '#fff', color: BLUE, fontWeight: 800, fontSize: 18,
            padding: '12px 28px', borderRadius: 999, textDecoration: 'none',
          }}>
            {t('Ouvrir l’application', 'فتح التطبيق')}
          </a>
          <div style={{ marginTop: 8, fontSize: 13, color: 'rgba(255,255,255,0.75)' }}>
            dzair-pharma.net/app
          </div>
        </section>

        {/* Sur ordinateur : QR code à scanner avec le téléphone */}
        {detected === null && (
          <section style={CARD}>
            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 16 }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/app-qr.svg" alt="QR code dzair-pharma.net/app" width={132} height={132} />
              <div style={{ flex: 1, minWidth: 220 }}>
                <h2 style={{ fontSize: 18, margin: '0 0 4px' }}>{t('Vous êtes sur ordinateur ?', 'أنت على الحاسوب؟')}</h2>
                <p style={{ margin: 0, color: MUTED }}>
                  {t(
                    'Scannez ce code avec l’appareil photo de votre téléphone, ou tapez dzair-pharma.net/app dans son navigateur, puis suivez le tutoriel ci-dessous.',
                    'امسح هذا الرمز بكاميرا هاتفك، أو اكتب dzair-pharma.net/app في متصفحه، ثم اتبع الشرح أدناه.'
                  )}
                </p>
              </div>
            </div>
          </section>
        )}

        {/* Tutoriel */}
        <h2 style={H2}>{t('Comment installer l’application', 'كيفية تثبيت التطبيق')}</h2>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 16 }} role="tablist">
          {(Object.keys(TUTOS) as Device[]).map((d) => {
            const active = d === device
            return (
              <button
                key={d}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setDevice(d)}
                style={{
                  borderRadius: 999, padding: '8px 16px', fontWeight: 700, cursor: 'pointer',
                  border: `2px solid ${BLUE}`, background: active ? BLUE : '#fff', color: active ? '#fff' : BLUE,
                }}
              >
                {d === 'android' ? '🤖' : '🍎'} {ar ? TUTOS[d].ar : TUTOS[d].fr} {ar ? TUTOS[d].browserAr : TUTOS[d].browserFr}
                {detected === d ? ` · ${t('votre téléphone', 'هاتفك')}` : ''}
              </button>
            )
          })}
        </div>

        <ol style={{ listStyle: 'none', padding: 0, margin: '0 0 32px' }}>
          {tuto.steps.map((s, i) => (
            <li key={i} style={{ ...CARD, marginBottom: 10 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                <span style={{
                  flexShrink: 0, width: 36, height: 36, borderRadius: '50%', background: BLUE, color: '#fff',
                  display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 800,
                }}>
                  {i + 1}
                </span>
                <span style={{ fontSize: 30, flexShrink: 0, width: 40, textAlign: 'center' }} aria-hidden="true">{s.icon}</span>
                <span style={{ lineHeight: 1.6 }}>{ar ? s.ar : s.fr}</span>
              </div>
            </li>
          ))}
        </ol>

        {/* Questions fréquentes */}
        <h2 style={H2}>{t('Questions fréquentes', 'أسئلة شائعة')}</h2>
        <div style={{ marginBottom: 24 }}>
          {FAQ.map((f) => (
            <details key={f.qFr} style={{ ...CARD, padding: 0, marginBottom: 8 }}>
              <summary style={{ cursor: 'pointer', fontWeight: 700, padding: '14px 16px' }}>{ar ? f.qAr : f.qFr}</summary>
              <div style={{ padding: '0 16px 14px', color: MUTED, lineHeight: 1.6 }}>{ar ? f.aAr : f.aFr}</div>
            </details>
          ))}
        </div>

        <p style={{ color: MUTED, fontSize: 13, margin: 0 }}>
          {t(
            'DwaDZ est un outil d’information : il ne remplace pas l’avis d’un médecin ou d’un pharmacien.',
            'DwaDZ أداة معلومات: لا تعوّض رأي الطبيب أو الصيدلي.'
          )}
        </p>
      </div>
    </div>
  )
}
