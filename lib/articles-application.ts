import type { Article } from './articles'

/**
 * Annonce de l'application DwaDZ (app web installable, servie sous /app/) : FR + AR.
 * À garder aligné sur la page tutoriel app/application/page.tsx et sur l'annonce de
 * l'accueil (components/ui/AnnonceApplication.tsx).
 * Visuels : public/articles/application/ (captures réelles sur iPhone, zone à toucher entourée).
 */
export const ARTICLE_APPLICATION_SLUG = 'application-dwadz-installer-iphone-android'

const W = 924

export const ARTICLES_APPLICATION: Article[] = [
  {
    slug: ARTICLE_APPLICATION_SLUG,
    lang: 'fr',
    audience: 'professionnel',
    title: 'DwaDZ s’installe sur votre téléphone : l’application en 1 minute',
    subtitle: 'Gratuite, sans store, sur iPhone et Android : le pas-à-pas en captures d’écran',
    description:
      'DwaDZ a maintenant son application : médicaments, pharmacies de garde, alertes de retrait, allergies et interactions, directement depuis l’écran d’accueil de votre téléphone. Elle s’installe en une minute depuis le site, sans passer par un store. Le tutoriel complet, captures d’écran à l’appui.',
    seoTitle: 'Application DwaDZ : installer l’appli médicaments Algérie sur iPhone et Android',
    seoKeywords: ['application médicaments Algérie', 'DwaDZ application', 'pharmacie de garde application', 'installer application iPhone', 'écran d’accueil', 'PWA', 'DwaDZ'],
    date: '2026-12-08',
    readingTime: 3,
    tags: ['Nouveauté', 'Application', 'iPhone', 'Android', 'Tutoriel'],
    faq: [
      {
        question: 'L’application est-elle gratuite ?',
        answer: 'Oui. Elle est gratuite et sans inscription. Elle s’installe depuis le site : aucun store, aucun fichier à télécharger.',
      },
      {
        question: 'Et sur Google Play ou l’App Store ?',
        answer: 'DwaDZ est aussi sur Google Play pour Android, dans une version sans allergies ni interactions : les stores réservent ces fonctions de santé aux entreprises. Une version iPhone est en préparation pour l’App Store. En l’installant depuis le site, vous avez toutes les fonctions, y compris les allergies et les interactions, et les mises à jour arrivent sans rien faire.',
      },
      {
        question: 'Comment se fait la mise à jour ?',
        answer: 'Automatiquement : à chaque ouverture avec internet, vous avez la dernière version.',
      },
      {
        question: 'Est-ce que ça marche sans internet ?',
        answer: 'L’application s’ouvre hors connexion, mais la recherche et les pharmacies de garde ont besoin d’internet pour afficher des données à jour.',
      },
      {
        question: 'Mes données sont-elles envoyées quelque part ?',
        answer: 'Non. La langue, l’allergie connue et les recherches récentes restent sur votre téléphone. La position n’est utilisée que si vous demandez un itinéraire vers une pharmacie.',
      },
      {
        question: 'Comment la supprimer ?',
        answer: 'Appui long sur l’icône DwaDZ, puis « Supprimer l’app » (iPhone) ou « Désinstaller » (Android).',
      },
    ],
    content: [
      {
        type: 'intro',
        text: 'Chercher un médicament, trouver la pharmacie de garde la plus proche, vérifier un retrait : avec DwaDZ, c’est désormais **une icône sur l’écran d’accueil de votre téléphone**. L’application est **gratuite**, s’installe **en une minute depuis le site**, sans App Store ni Google Play, et se met à jour toute seule.',
      },
      { type: 'h2', title: 'Ce que vous trouvez dans l’application' },
      {
        type: 'list',
        items: [
          '**Recherche de médicaments** : nom commercial ou DCI, prix, statut, fiche complète avec le RCP.',
          '**Pharmacies de garde** ouvertes maintenant, cette nuit ou vendredi, avec la carte et l’itinéraire.',
          '**Annuaire** de toutes les pharmacies par wilaya.',
          '**Alertes** : retraits et nouveautés de la nomenclature.',
          '**Allergie connue** et **interactions médicamenteuses** entre deux médicaments.',
          'En **français et en arabe**.',
        ],
      },
      { type: 'h2', title: 'Installer DwaDZ sur iPhone : 6 étapes' },
      {
        type: 'paragraph',
        text: 'Captures réalisées sur iPhone. La zone à toucher est **entourée en rouge**.',
      },
      { type: 'h3', title: '1. Touchez « Installer » sur le bandeau bleu' },
      {
        type: 'paragraph',
        text: 'Sur n’importe quelle page de **dzair-pharma.net**, un bandeau bleu est affiché en bas de l’écran. Touchez **Installer**.',
      },
      {
        type: 'image',
        src: '/articles/application/etape-1-bandeau.webp',
        width: W,
        height: 150,
        alt: 'Bandeau bleu en bas du site : « Installez l’application DwaDZ sur votre téléphone », bouton Installer entouré en rouge',
      },
      { type: 'h3', title: '2. Touchez « Ouvrir l’application »' },
      {
        type: 'paragraph',
        text: 'La page **DwaDZ sur votre téléphone** s’ouvre. Touchez le grand bouton blanc **Ouvrir l’application**. Vous pouvez aussi taper directement l’adresse **dzair-pharma.net/app**.',
      },
      {
        type: 'image',
        src: '/articles/application/etape-2-ouvrir.webp',
        width: W,
        height: 590,
        alt: 'Page « DwaDZ sur votre téléphone » avec le bouton « Ouvrir l’application » entouré en rouge',
      },
      { type: 'h3', title: '3. Touchez le bouton Partager' },
      {
        type: 'paragraph',
        text: 'L’application s’affiche. Touchez le bouton **Partager** (un carré avec une flèche vers le haut). Selon le navigateur, il se trouve **dans la barre d’adresse** (comme ici) ou **en bas de l’écran** (Safari).',
      },
      {
        type: 'image',
        src: '/articles/application/etape-3-partager.webp',
        width: W,
        height: 1240,
        alt: 'Accueil de l’application DwaDZ dans le navigateur ; le bouton Partager de la barre d’adresse est entouré en rouge',
      },
      { type: 'h3', title: '4. Faites défiler le menu' },
      {
        type: 'paragraph',
        text: 'Le menu de partage s’ouvre. **Faites-le défiler vers le bas** pour voir toutes les actions.',
      },
      {
        type: 'image',
        src: '/articles/application/etape-4-menu.webp',
        width: W,
        height: 1820,
        alt: 'Menu Partager de l’iPhone : AirDrop, Messages, Notes, puis la liste des actions (Ajouter aux favoris, Créer un QR code…)',
      },
      { type: 'h3', title: '5. Touchez « Sur l’écran d’accueil »' },
      {
        type: 'image',
        src: '/articles/application/etape-5-ecran-accueil.webp',
        width: W,
        height: 980,
        alt: 'Actions du menu Partager ; « Sur l’écran d’accueil » est entouré en rouge',
      },
      { type: 'h3', title: '6. Laissez « Ouvrir comme app web » activé et touchez « Ajouter »' },
      {
        type: 'paragraph',
        text: 'Gardez le nom **DwaDZ** et l’option **Ouvrir comme app web** activée (en vert), puis touchez **Ajouter** en haut à droite.',
      },
      {
        type: 'image',
        src: '/articles/application/etape-6-ajouter.webp',
        width: W,
        height: 830,
        alt: 'Écran « Sur l’écran d’accueil » : nom DwaDZ, icône DwaDZ, option « Ouvrir comme app web » activée et bouton « Ajouter », entourés en rouge',
      },
      {
        type: 'callout',
        variant: 'tip',
        text: '**C’est fait !** L’icône DwaDZ est sur votre écran d’accueil. Elle s’ouvre en plein écran, comme n’importe quelle application.',
      },
      { type: 'h2', title: 'Sur Android : encore plus simple' },
      {
        type: 'list',
        items: [
          'Ouvrez **dzair-pharma.net/app** dans **Chrome** (ou touchez le bandeau bleu du site, puis « Ouvrir l’application »).',
          'Sur l’accueil de DwaDZ, touchez **📲 Installer l’application**, puis **Installer**.',
          'Pas de fenêtre ? Menu **⋮** en haut à droite de Chrome, puis **Installer l’application** ou **Ajouter à l’écran d’accueil**.',
        ],
      },
      {
        type: 'callout',
        variant: 'info',
        text: 'Tous les détails, pour chaque téléphone, sont sur la page **dzair-pharma.net/application**. DwaDZ est un outil d’information : il ne remplace pas l’avis d’un médecin ou d’un pharmacien.',
      },
    ],
  },
  {
    slug: `${ARTICLE_APPLICATION_SLUG}-ar`,
    lang: 'ar',
    audience: 'professionnel',
    title: 'ثبّت DwaDZ على هاتفك: التطبيق في دقيقة واحدة',
    subtitle: 'مجاني، دون متجر، على آيفون وأندرويد: الخطوات بالصور',
    description:
      'أصبح لـ DwaDZ تطبيق: الأدوية، صيدليات المناوبة، تنبيهات السحب، الحساسية والتداخلات، مباشرة من الشاشة الرئيسية لهاتفك. يُثبَّت في دقيقة من الموقع، دون المرور بمتجر. الشرح الكامل بالصور.',
    seoTitle: 'تطبيق DwaDZ: تثبيت تطبيق الأدوية في الجزائر على آيفون وأندرويد',
    seoKeywords: ['تطبيق الأدوية الجزائر', 'تطبيق DwaDZ', 'صيدلية المناوبة', 'تثبيت تطبيق آيفون', 'الشاشة الرئيسية', 'DwaDZ'],
    date: '2026-12-08',
    readingTime: 3,
    tags: ['جديد', 'التطبيق', 'آيفون', 'أندرويد', 'شرح'],
    faq: [
      {
        question: 'هل التطبيق مجاني؟',
        answer: 'نعم، مجاني وبدون تسجيل. يُثبَّت من الموقع: لا متجر ولا ملف للتنزيل.',
      },
      {
        question: 'وماذا عن Google Play وApp Store؟',
        answer: 'DwaDZ متوفّر أيضًا على Google Play لأندرويد، في نسخة دون الحساسية والتداخلات: تحصر المتاجر هذه الخدمات الصحية في الشركات. ونسخة الآيفون قيد التحضير لمتجر App Store. بتثبيته من الموقع تحصل على كل الوظائف، بما فيها الحساسية والتداخلات، وتصلك التحديثات تلقائيًا.',
      },
      {
        question: 'كيف يتم التحديث؟',
        answer: 'تلقائيًا: عند كل فتح مع اتصال بالإنترنت تحصل على آخر إصدار.',
      },
      {
        question: 'هل يعمل دون إنترنت؟',
        answer: 'يفتح التطبيق دون اتصال، لكن البحث وصيدليات المناوبة يحتاجان إلى الإنترنت لعرض بيانات محدّثة.',
      },
      {
        question: 'هل تُرسَل بياناتي إلى جهة ما؟',
        answer: 'لا. اللغة والحساسية المعروفة وعمليات البحث الأخيرة تبقى على هاتفك. لا يُستخدم الموقع إلا إذا طلبت مسارًا إلى صيدلية.',
      },
      {
        question: 'كيف أحذفه؟',
        answer: 'ضغطة مطوّلة على أيقونة DwaDZ ثم « حذف التطبيق » (آيفون) أو « إلغاء التثبيت » (أندرويد).',
      },
    ],
    content: [
      {
        type: 'intro',
        text: 'البحث عن دواء، إيجاد أقرب صيدلية مناوبة، التحقق من سحب دواء: مع DwaDZ أصبح ذلك **أيقونة على الشاشة الرئيسية لهاتفك**. التطبيق **مجاني**، يُثبَّت **في دقيقة من الموقع** دون App Store ولا Google Play، ويتحدّث تلقائيًا.',
      },
      { type: 'h2', title: 'ماذا تجد في التطبيق' },
      {
        type: 'list',
        items: [
          '**البحث عن الأدوية**: الاسم التجاري أو العلمي، السعر، الحالة، البطاقة الكاملة مع RCP.',
          '**صيدليات المناوبة** المفتوحة الآن أو هذه الليلة أو يوم الجمعة، مع الخريطة والمسار.',
          '**دليل** كل الصيدليات حسب الولاية.',
          '**التنبيهات**: السحب والمستجدات في التسمية.',
          '**الحساسية المعروفة** و**التداخلات الدوائية** بين دواءين.',
          'بـ**الفرنسية والعربية**.',
        ],
      },
      { type: 'h2', title: 'تثبيت DwaDZ على آيفون: 6 خطوات' },
      {
        type: 'paragraph',
        text: 'الصور مأخوذة من آيفون (الواجهة بالفرنسية). المكان الذي يجب الضغط عليه **محاط بالأحمر**.',
      },
      { type: 'h3', title: '1. اضغط على « Installer » في الشريط الأزرق' },
      {
        type: 'paragraph',
        text: 'في أي صفحة من **dzair-pharma.net** يظهر شريط أزرق أسفل الشاشة. اضغط على **تثبيت**.',
      },
      {
        type: 'image',
        src: '/articles/application/etape-1-bandeau.webp',
        width: W,
        height: 150,
        alt: 'الشريط الأزرق أسفل الموقع مع زر التثبيت محاطًا بالأحمر',
      },
      { type: 'h3', title: '2. اضغط على « فتح التطبيق »' },
      {
        type: 'paragraph',
        text: 'تُفتح صفحة **DwaDZ على هاتفك**. اضغط على الزر الأبيض الكبير **فتح التطبيق**، أو اكتب مباشرة العنوان **dzair-pharma.net/app**.',
      },
      {
        type: 'image',
        src: '/articles/application/etape-2-ouvrir.webp',
        width: W,
        height: 590,
        alt: 'صفحة « DwaDZ على هاتفك » مع زر « فتح التطبيق » محاطًا بالأحمر',
      },
      { type: 'h3', title: '3. اضغط على زر المشاركة' },
      {
        type: 'paragraph',
        text: 'يظهر التطبيق. اضغط على زر **المشاركة** (مربع بسهم نحو الأعلى). حسب المتصفح، يوجد **في شريط العنوان** (كما هنا) أو **أسفل الشاشة** (Safari).',
      },
      {
        type: 'image',
        src: '/articles/application/etape-3-partager.webp',
        width: W,
        height: 1240,
        alt: 'الصفحة الرئيسية لتطبيق DwaDZ في المتصفح مع زر المشاركة محاطًا بالأحمر',
      },
      { type: 'h3', title: '4. مرّر القائمة' },
      {
        type: 'paragraph',
        text: 'تُفتح قائمة المشاركة. **مرّرها نحو الأسفل** لرؤية كل الخيارات.',
      },
      {
        type: 'image',
        src: '/articles/application/etape-4-menu.webp',
        width: W,
        height: 1820,
        alt: 'قائمة المشاركة في آيفون',
      },
      { type: 'h3', title: '5. اضغط على « Sur l’écran d’accueil » (إضافة إلى الشاشة الرئيسية)' },
      {
        type: 'image',
        src: '/articles/application/etape-5-ecran-accueil.webp',
        width: W,
        height: 980,
        alt: 'خيارات قائمة المشاركة مع « إضافة إلى الشاشة الرئيسية » محاطًا بالأحمر',
      },
      { type: 'h3', title: '6. اترك « Ouvrir comme app web » مفعّلًا واضغط على « Ajouter » (إضافة)' },
      {
        type: 'paragraph',
        text: 'احتفظ بالاسم **DwaDZ** وبخيار **الفتح كتطبيق ويب** مفعّلًا (بالأخضر)، ثم اضغط على **إضافة** في الأعلى.',
      },
      {
        type: 'image',
        src: '/articles/application/etape-6-ajouter.webp',
        width: W,
        height: 830,
        alt: 'شاشة الإضافة إلى الشاشة الرئيسية: الاسم DwaDZ، خيار الفتح كتطبيق ويب مفعّل وزر الإضافة محاطان بالأحمر',
      },
      {
        type: 'callout',
        variant: 'tip',
        text: '**تم!** أيقونة DwaDZ على شاشتك الرئيسية. تُفتح بملء الشاشة مثل أي تطبيق.',
      },
      { type: 'h2', title: 'على أندرويد: أسهل' },
      {
        type: 'list',
        items: [
          'افتح **dzair-pharma.net/app** في **Chrome** (أو اضغط على الشريط الأزرق في الموقع ثم « فتح التطبيق »).',
          'في الصفحة الرئيسية لـ DwaDZ، اضغط على **📲 تثبيت التطبيق** ثم **تثبيت**.',
          'لم تظهر النافذة؟ القائمة **⋮** أعلى يمين Chrome، ثم **تثبيت التطبيق** أو **إضافة إلى الشاشة الرئيسية**.',
        ],
      },
      {
        type: 'callout',
        variant: 'info',
        text: 'كل التفاصيل لكل هاتف في صفحة **dzair-pharma.net/application**. DwaDZ أداة معلومات: لا تعوّض رأي الطبيب أو الصيدلي.',
      },
    ],
  },
]
