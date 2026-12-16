import type { Article } from './articles'
import { ARTICLE_APPLICATION_SLUG } from './articles-application'

/**
 * Annonce « DwaDZ est disponible sur Google Play » (FR + AR) : app Android native (dépôt dwadz-mobile,
 * identifiant dz.dwadz.app), version du Play Store sans allergies ni interactions (exigences Google Play
 * pour les comptes développeur personnels). À garder aligné sur l'annonce de l'accueil
 * (components/ui/AnnonceGooglePlay.tsx) et sur la FAQ de lib/articles-application.ts.
 */
export const ARTICLE_GOOGLE_PLAY_SLUG = 'application-dwadz-disponible-google-play-android'
export const GOOGLE_PLAY_URL = 'https://play.google.com/store/apps/details?id=dz.dwadz.app'

export const ARTICLES_GOOGLE_PLAY: Article[] = [
  // ─────────────────────────────── FR ───────────────────────────────
  {
    slug: ARTICLE_GOOGLE_PLAY_SLUG,
    lang: 'fr',
    audience: 'professionnel',
    title: 'DwaDZ est disponible sur Google Play',
    subtitle: 'L’application Android est en ligne : recherche de médicaments et pharmacies de garde, à tester dès aujourd’hui',
    description:
      'L’application DwaDZ Médicaments Algérie est disponible sur le Google Play Store pour les téléphones et tablettes Android : recherche dans la nomenclature officielle, prix, génériques, RCP et pharmacies de garde avec carte. Une version iPhone est en préparation.',
    seoTitle: 'Application DwaDZ sur Google Play : médicaments et pharmacies de garde en Algérie (Android)',
    seoKeywords: ['DwaDZ Google Play', 'application médicaments Algérie', 'application pharmacie de garde Algérie', 'nomenclature médicaments Android', 'DwaDZ Android', 'DwaDZ'],
    date: '2026-12-16',
    readingTime: 2,
    tags: ['Nouveauté', 'Application', 'Android', 'Google Play'],
    faq: [
      {
        question: 'L’application est-elle gratuite ?',
        answer: 'Oui. Elle est gratuite et sans inscription. Elle contient des annonces publicitaires.',
      },
      {
        question: 'Pourquoi n’y a-t-il pas les interactions ni les allergies ?',
        answer: 'Google Play réserve certaines fonctions de santé aux comptes développeur d’organisations. La version du Play Store ne propose donc ni la vérification des interactions médicamenteuses ni le filtre « allergie connue ». Ces deux fonctions restent disponibles sur la version web, sur dzair-pharma.net/application.',
      },
      {
        question: 'Et sur iPhone ?',
        answer: 'Une version iPhone est en préparation pour l’App Store. En attendant, l’application web s’installe sur iPhone depuis dzair-pharma.net/application.',
      },
      {
        question: 'Comment donner mon avis ?',
        answer: 'Laissez une note et un commentaire sur Google Play, ou écrivez-nous depuis la page Contact du site.',
      },
    ],
    content: [
      {
        type: 'intro',
        text: 'L’application **DwaDZ Médicaments Algérie** est désormais disponible sur le **Google Play Store**, pour les téléphones et tablettes **Android**. Vous pouvez l’installer gratuitement dès aujourd’hui et la tester.',
      },
      {
        type: 'callout',
        variant: 'tip',
        text: `👉 **Télécharger sur Google Play** : [DwaDZ Médicaments Algérie](${GOOGLE_PLAY_URL})`,
      },
      { type: 'h2', title: 'Ce que vous trouverez dans l’application' },
      { type: 'h3', title: '🔎 Recherche de médicaments' },
      {
        type: 'list',
        items: [
          'La **nomenclature officielle** des médicaments enregistrés en Algérie.',
          'Une recherche par **nom commercial ou par DCI**, avec filtres (forme, dosage, voie, origine).',
          'Pour chaque médicament, une fiche avec le **prix (PPA)**, le **RCP** et les **alternatives de même DCI** (génériques).',
          'Les **nouvelles AMM**, les **retraits** et les **médicaments critiques**.',
        ],
      },
      { type: 'h3', title: '🏥 Pharmacies de garde' },
      {
        type: 'list',
        items: [
          'Les pharmacies de garde de votre wilaya et de votre commune : **maintenant, cette nuit, le vendredi**, ou le planning du mois.',
          'Une **carte** pour trouver la pharmacie la plus proche.',
          'Le **partage** d’une pharmacie de garde en un clic sur WhatsApp.',
        ],
      },
      { type: 'h2', title: 'Une version adaptée aux règles de Google Play' },
      {
        type: 'paragraph',
        text: 'Pour respecter les exigences de Google Play, qui réservent certaines fonctions de santé aux comptes développeur d’organisations, la version du Play Store **ne comprend pas la vérification des interactions médicamenteuses ni le filtre « allergie connue »**.',
      },
      {
        type: 'paragraph',
        text: 'Ces deux fonctions restent disponibles sur la **version web** de DwaDZ, qui s’installe aussi sur l’écran d’accueil : [dzair-pharma.net/application](/application).',
      },
      { type: 'h2', title: '📱 Version iPhone en préparation' },
      {
        type: 'paragraph',
        text: `L’application est pour le moment disponible uniquement sur Android. Une **version iPhone** est en préparation et sera bientôt disponible sur l’App Store. En attendant, les utilisateurs d’iPhone peuvent installer la version web : [le tuto en images](/articles/${ARTICLE_APPLICATION_SLUG}).`,
      },
      { type: 'h2', title: 'Votre avis compte' },
      {
        type: 'paragraph',
        text: 'Cette première version publique est une version de test : vos retours nous aideront à l’améliorer. N’hésitez pas à laisser une **note et un commentaire sur Google Play**, ou à nous écrire depuis la page [Contact](/contact).',
      },
      {
        type: 'callout',
        variant: 'info',
        text: 'DwaDZ est un outil d’information : il ne remplace pas l’avis de votre médecin ou de votre pharmacien.',
      },
    ],
  },
  // ─────────────────────────────── AR ───────────────────────────────
  {
    slug: `${ARTICLE_GOOGLE_PLAY_SLUG}-ar`,
    lang: 'ar',
    audience: 'professionnel',
    title: 'تطبيق DwaDZ متوفّر الآن على Google Play',
    subtitle: 'تطبيق أندرويد متاح: البحث عن الأدوية وصيدليات الحراسة، جرّبوه ابتداءً من اليوم',
    description:
      'أصبح تطبيق DwaDZ Médicaments Algérie متوفّرًا على متجر Google Play للهواتف واللوحات العاملة بنظام أندرويد: البحث في القائمة الرسمية للأدوية، الأسعار، الأدوية الجنيسة، RCP وصيدليات الحراسة مع الخريطة. نسخة الآيفون قيد التحضير.',
    seoTitle: 'تطبيق DwaDZ على Google Play: الأدوية وصيدليات الحراسة في الجزائر (أندرويد)',
    seoKeywords: ['DwaDZ Google Play', 'تطبيق الأدوية الجزائر', 'تطبيق صيدليات الحراسة', 'قائمة الأدوية أندرويد', 'DwaDZ'],
    date: '2026-12-16',
    readingTime: 2,
    tags: ['جديد', 'التطبيق', 'أندرويد', 'Google Play'],
    faq: [
      {
        question: 'هل التطبيق مجاني؟',
        answer: 'نعم، مجاني وبدون تسجيل، ويتضمّن إعلانات.',
      },
      {
        question: 'لماذا لا يتضمّن التداخلات الدوائية والحساسية؟',
        answer: 'يحصر Google Play بعض الخدمات الصحية في حسابات المطوّرين التابعة للمؤسسات، لذلك لا تتضمّن نسخة المتجر التحقّق من التداخلات الدوائية ولا مرشّح "الحساسية المعروفة". تبقى هاتان الخاصيتان متاحتين في النسخة الإلكترونية على dzair-pharma.net/application.',
      },
      {
        question: 'وماذا عن الآيفون؟',
        answer: 'نسخة الآيفون قيد التحضير لمتجر App Store. وإلى ذلك الحين، يمكن تثبيت النسخة الإلكترونية على الآيفون من dzair-pharma.net/application.',
      },
      {
        question: 'كيف أشارك رأيي؟',
        answer: 'قيّموا التطبيق واتركوا تعليقًا على Google Play، أو راسلونا من صفحة الاتصال في الموقع.',
      },
    ],
    content: [
      {
        type: 'intro',
        text: 'أصبح تطبيق **DwaDZ Médicaments Algérie** متوفّرًا على متجر **Google Play** للهواتف واللوحات الإلكترونية العاملة بنظام **أندرويد**. يمكنكم تحميله مجّانًا وتجربته ابتداءً من اليوم.',
      },
      {
        type: 'callout',
        variant: 'tip',
        text: `👉 **التحميل من Google Play**: [DwaDZ Médicaments Algérie](${GOOGLE_PLAY_URL})`,
      },
      { type: 'h2', title: 'ماذا ستجدون في التطبيق؟' },
      { type: 'h3', title: '🔎 البحث عن الأدوية' },
      {
        type: 'list',
        items: [
          '**القائمة الرسمية** للأدوية المسجّلة في الجزائر.',
          'البحث **بالاسم التجاري أو بالاسم الدولي (DCI)**، مع مرشّحات حسب الشكل والجرعة وطريقة الاستعمال والمنشأ.',
          'لكل دواء بطاقة تتضمّن **السعر (PPA)** و**ملخّص خصائص المنتج (RCP)** و**البدائل ذات المادة الفعّالة نفسها** (الأدوية الجنيسة).',
          '**التراخيص الجديدة** و**الأدوية المسحوبة** و**الأدوية الحرجة**.',
        ],
      },
      { type: 'h3', title: '🏥 صيدليات الحراسة' },
      {
        type: 'list',
        items: [
          'صيدليات الحراسة في ولايتكم وبلديتكم: **الآن، الليلة، يوم الجمعة**، أو برنامج الشهر كاملًا.',
          '**خريطة** لإيجاد أقرب صيدلية إليكم.',
          '**مشاركة** صيدلية الحراسة بنقرة واحدة عبر واتساب.',
        ],
      },
      { type: 'h2', title: 'نسخة مكيّفة مع قواعد Google Play' },
      {
        type: 'paragraph',
        text: 'احترامًا لشروط Google Play، التي تحصر بعض الخدمات الصحية في حسابات المطوّرين التابعة للمؤسسات، **لا تتضمّن نسخة المتجر خاصية التحقّق من التداخلات الدوائية ولا مرشّح "الحساسية المعروفة"**.',
      },
      {
        type: 'paragraph',
        text: 'تبقى هاتان الخاصيتان متاحتين في **النسخة الإلكترونية** من DwaDZ، التي يمكن تثبيتها أيضًا على الشاشة الرئيسية: [dzair-pharma.net/application](/application).',
      },
      { type: 'h2', title: '📱 نسخة الآيفون قيد التحضير' },
      {
        type: 'paragraph',
        text: `التطبيق متوفّر حاليًا على أندرويد فقط، ونعمل على تحضير **نسخة خاصة بالآيفون** ستُتاح قريبًا على متجر App Store. وإلى ذلك الحين، يمكن لمستخدمي الآيفون تثبيت النسخة الإلكترونية: [الشرح بالصور](/articles/${ARTICLE_APPLICATION_SLUG}-ar).`,
      },
      { type: 'h2', title: 'رأيكم يهمّنا' },
      {
        type: 'paragraph',
        text: 'هذه أول نسخة عامة من التطبيق، وهي نسخة تجريبية: ملاحظاتكم ستساعدنا على تحسينه. لا تتردّدوا في **تقييم التطبيق وترك تعليق على Google Play**، أو مراسلتنا من صفحة [الاتصال](/contact).',
      },
      {
        type: 'callout',
        variant: 'info',
        text: 'DwaDZ أداة للإعلام فقط، ولا يُغني عن استشارة الطبيب أو الصيدلي.',
      },
    ],
  },
]
