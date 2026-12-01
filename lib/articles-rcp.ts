import type { Article } from './articles'

/**
 * Annonce de la carte « RCP en 30 secondes » sur les fiches (FR + AR).
 * À garder aligné sur components/drug/RcpSection.tsx (feux, « L'essentiel », sections repliées,
 * conseils au comptoir) et sur l'annonce de l'accueil (components/ui/AnnonceRcp.tsx).
 * Visuels : public/articles/rcp/ (captures de la carte du DOLIPRANE 1000 mg comprimé).
 * Le lien /rcp-exemple redirige vers la fiche du DOLIPRANE 1000 mg (ses id changent à chaque import).
 */
export const ARTICLES_RCP: Article[] = [
  {
    slug: 'rcp-en-30-secondes-notice-medicament-algerie',
    lang: 'fr',
    audience: 'professionnel',
    title: 'Le RCP en 30 secondes : l’essentiel de la notice officielle sur chaque fiche',
    subtitle: 'Posologie, contre-indications, grossesse, conduite, rein : relu par un pharmacien, avec la page du PDF officiel',
    description:
      'DwaDZ affiche désormais sur les fiches médicaments l’essentiel du RCP (résumé des caractéristiques du produit) : quatre feux (grossesse, allaitement, conduite, rein), un encadré « L’essentiel », puis posologie, contre-indications, interactions et effets indésirables. Chaque repère est relu et renvoie à sa page dans le PDF officiel. Exemple avec le DOLIPRANE 1000 mg.',
    seoTitle: 'RCP en 30 secondes : posologie, contre-indications et grossesse d’un médicament en Algérie',
    seoKeywords: ['RCP médicament Algérie', 'notice médicament', 'posologie', 'contre-indications', 'médicament grossesse', 'insuffisance rénale posologie', 'ANPP RCP', 'DwaDZ'],
    date: '2026-12-01',
    readingTime: 5,
    tags: ['Nouveauté', 'RCP', 'Posologie', 'Contre-indications', 'Grossesse', 'Fiche médicament'],
    faq: [
      {
        question: 'Qu’est-ce qu’un RCP ?',
        answer: 'Le résumé des caractéristiques du produit : le document officiel qui accompagne l’autorisation d’un médicament. Il donne les indications, la posologie, les contre-indications, les interactions, l’usage pendant la grossesse, les effets indésirables… En Algérie, l’ANPP publie les RCP sur rcp.anpp.dz.',
      },
      {
        question: 'DwaDZ recopie-t-il le RCP ?',
        answer: 'Non. La carte reprend des repères courts, reformulés, chacun avec sa rubrique et sa page. Le document complet s’ouvre sur sa source (portail de l’ANPP ou référence citée). C’est lui qui fait foi.',
      },
      {
        question: 'Qui vérifie les informations ?',
        answer: 'Chaque repère est relu par un pharmacien avant publication ; le nom du relecteur et la date figurent en bas de la carte. Une information non relue n’est jamais affichée.',
      },
      {
        question: 'Pourquoi certaines fiches n’ont-elles pas encore de carte ?',
        answer: 'Les RCP sont traités progressivement. En attendant, la fiche propose un lien vers le RCP officiel quand il existe, ou vers le portail de l’ANPP.',
      },
      {
        question: 'Que signifie « RCP de référence » ?',
        answer: 'Quand aucun RCP algérien n’est disponible, DwaDZ peut afficher celui d’un produit de même substance publié par une autre autorité (ANSM, EMA). Un bandeau orange le signale : le dosage, la forme ou les indications peuvent différer de l’AMM algérienne.',
      },
    ],
    content: [
      {
        type: 'intro',
        text: 'Un RCP, c’est souvent dix pages de PDF. Au comptoir ou en consultation, on cherche trois choses : combien, à qui ne pas le donner, et à quoi faire attention. Depuis aujourd’hui, les fiches DwaDZ affichent **l’essentiel du RCP en une carte**, lisible en trente secondes. Chaque repère est relu par un pharmacien et renvoie à sa page dans le document officiel.',
      },
      {
        type: 'image',
        src: '/articles/rcp/carte-rcp-feux-essentiel.webp',
        width: 1648,
        height: 490,
        alt: 'Carte RCP du DOLIPRANE 1000 mg comprimé : quatre feux (grossesse avec précaution, allaitement à prendre en compte, conduite sans effet, rein : ClCr 10–50, intervalle d’au moins 6 h, max 3 g/j), puis l’encadré « L’essentiel » : max 3 g/j, adulte de moins de 50 kg max 60 mg/kg/j, contre-indications, alcool, avaler le comprimé entier avec un verre d’eau',
        caption: 'Les feux et l’encadré « L’essentiel » du DOLIPRANE 1000 mg comprimé. Chaque « p.2 » ouvre le PDF à la bonne page.',
      },
      { type: 'h2', title: '1. Les quatre feux : un coup d’œil avant de délivrer' },
      {
        type: 'paragraph',
        text: 'En haut de la carte, quatre cases de couleur répondent aux questions les plus fréquentes au comptoir : **grossesse**, **allaitement**, **conduite** et **rein**. La couleur donne le niveau, le texte le précise.',
      },
      {
        type: 'table',
        headers: ['Couleur', 'Ce qu’elle veut dire'],
        rows: [
          { cells: ['🟢 Vert', 'Possible, ou sans effet notable, selon le RCP (parfois avec une précaution écrite dessous).'] },
          { cells: ['🟠 Orange', 'Prudence : déconseillé, à éviter, ou dose à adapter (par exemple selon la clairance de la créatinine).'] },
          { cells: ['🔴 Rouge', 'Contre-indiqué.'] },
          { cells: ['⚪ Gris', 'Information présente dans le RCP, sans niveau tranché : ouvrez la page indiquée.'] },
        ],
      },
      { type: 'h2', title: '2. « L’essentiel » : quatre à six lignes' },
      {
        type: 'paragraph',
        text: 'Sous les feux, un encadré résume ce qu’il faut retenir : la **dose maximale**, les **contre-indications** majeures, l’**interaction** à éviter et un **conseil** pratique. Ces lignes sont choisies par le pharmacien relecteur ; à défaut, elles sont prises automatiquement parmi les doses maximales, les contre-indications et les interactions déconseillées.',
      },
      { type: 'h2', title: '3. Le détail, replié' },
      {
        type: 'paragraph',
        text: 'Le reste est rangé dans des sections fermées, avec un résumé sur la ligne : on n’ouvre que ce dont on a besoin.',
      },
      {
        type: 'list',
        items: [
          '**Posologie** : un tableau par population (adulte, enfant, personne âgée) et l’adaptation à la **fonction rénale**.',
          '**Contre-indications** : la liste, sans doublon.',
          '**Interactions** : classées par gravité (contre-indiquée, déconseillée, précaution d’emploi) ; les substances de la base sont cliquables.',
          '**Effets indésirables** : groupés par fréquence, des plus fréquents aux plus rares.',
        ],
      },
      {
        type: 'image',
        src: '/articles/rcp/carte-rcp-posologie.webp',
        width: 1648,
        height: 625,
        alt: 'Section Posologie ouverte pour le DOLIPRANE 1000 mg : adulte, 1 comprimé de 1 000 mg par prise, jamais 2 à la fois, intervalle d’au moins 4 h, max 3 g/j, jusqu’à 4 g/j sur avis médical seulement ; personne âgée ; autres situations',
        caption: 'La posologie, ligne par ligne, avec la page du RCP en exposant.',
      },
      { type: 'h2', title: '4. Des conseils à envoyer au patient' },
      {
        type: 'paragraph',
        text: 'La carte se termine par les **conseils au comptoir** : moment de prise, mode d’administration, conservation, signes qui doivent faire consulter. Un bouton les envoie au patient sur **WhatsApp**, en français ou en arabe, avec la source citée.',
      },
      { type: 'h2', title: '5. D’où viennent les informations ?' },
      {
        type: 'paragraph',
        text: 'Du **RCP officiel publié par l’ANPP** quand il existe. Pour une substance sans RCP algérien disponible, DwaDZ peut s’appuyer sur un **RCP de référence** (ANSM, EMA) : un bandeau orange le signale, car le dosage, la forme ou les indications peuvent différer de l’AMM algérienne. Dans tous les cas, DwaDZ ne recopie pas le document : il en extrait des repères courts, relus avant publication, et chaque repère renvoie à sa page.',
      },
      {
        type: 'callout',
        variant: 'warning',
        text: 'La carte est une aide à la lecture. Seul le RCP complet fait foi, et elle ne remplace ni l’avis du médecin ni celui du pharmacien.',
      },
      { type: 'h2', title: 'Essayez avec le DOLIPRANE 1000 mg' },
      {
        type: 'paragraph',
        text: 'Ouvrez [la carte RCP du DOLIPRANE 1000 mg comprimé](/rcp-exemple) : maximum **3 g par jour** (3 comprimés), **60 mg/kg/j** sans dépasser 3 g/j chez l’adulte de moins de 50 kg, contre-indiqué en cas d’**insuffisance hépatique sévère**, alcool déconseillé, et un intervalle d’au moins 6 heures quand la clairance de la créatinine est entre 10 et 50 ml/min. Cliquez sur un « p.2 » : le PDF s’ouvre à la page qui le dit.',
      },
      {
        type: 'callout',
        variant: 'tip',
        text: 'Les cartes s’ajoutent au fil des semaines. Si un médicament que vous délivrez souvent n’en a pas encore, [écrivez-nous](/contact) : nous le traiterons en priorité.',
      },
    ],
  },
  {
    slug: 'rcp-en-30-secondes-notice-medicament-algerie-ar',
    lang: 'ar',
    audience: 'professionnel',
    title: 'RCP في 30 ثانية: أهم ما في النشرة الرسمية على بطاقة كل دواء',
    subtitle: 'الجرعات، موانع الاستعمال، الحمل، السياقة، الكلى: يراجعها صيدلي، مع رقم الصفحة في المستند الرسمي',
    description:
      'يعرض DwaDZ الآن على بطاقات الأدوية أهم ما في RCP (ملخص خصائص المنتوج): أربع إشارات (الحمل، الرضاعة، السياقة، الكلى)، وإطار «الأهم»، ثم الجرعات وموانع الاستعمال والتداخلات والآثار الجانبية. كل معلومة مُراجَعة وتحيل إلى صفحتها في المستند الرسمي. مثال: DOLIPRANE 1000 ملغ.',
    seoTitle: 'RCP في 30 ثانية: جرعات الدواء وموانعه واستعماله أثناء الحمل في الجزائر',
    seoKeywords: ['نشرة الدواء', 'RCP الجزائر', 'جرعة الدواء', 'موانع الاستعمال', 'الدواء أثناء الحمل', 'القصور الكلوي', 'DwaDZ'],
    date: '2026-12-01',
    readingTime: 5,
    tags: ['جديد', 'RCP', 'الجرعات', 'موانع الاستعمال', 'الحمل', 'بطاقة الدواء'],
    faq: [
      {
        question: 'ما هو RCP؟',
        answer: 'ملخص خصائص المنتوج: الوثيقة الرسمية المرافقة لرخصة الدواء. يذكر دواعي الاستعمال والجرعات وموانع الاستعمال والتداخلات والاستعمال أثناء الحمل والآثار الجانبية… في الجزائر، تنشر الوكالة الوطنية للمنتجات الصيدلانية (ANPP) هذه الوثائق على rcp.anpp.dz.',
      },
      {
        question: 'هل ينسخ DwaDZ نشرة RCP؟',
        answer: 'لا. تعرض البطاقة معالم قصيرة بصياغة مختصرة، لكل منها رقم الفقرة والصفحة. أما المستند الكامل فيُفتح من مصدره (موقع الوكالة أو المرجع المذكور)، وهو المرجع الوحيد.',
      },
      {
        question: 'من يراجع المعلومات؟',
        answer: 'يراجع صيدلي كل معلومة قبل نشرها، ويظهر اسمه وتاريخ المراجعة أسفل البطاقة. لا تُعرض أي معلومة لم تُراجَع.',
      },
      {
        question: 'لماذا لا تحتوي بعض البطاقات على هذا الملخص بعد؟',
        answer: 'تُعالَج النشرات تدريجيًا. وفي انتظار ذلك، تقترح البطاقة رابطًا إلى RCP الرسمي إن وُجد، أو إلى موقع الوكالة.',
      },
      {
        question: 'ماذا يعني «RCP مرجعي»؟',
        answer: 'عندما لا تتوفر نشرة جزائرية، قد يعرض DwaDZ نشرة منتوج آخر يحتوي على المادة نفسها، صادرة عن هيئة أخرى (ANSM أو EMA). يشير إلى ذلك شريط برتقالي: قد تختلف الجرعة أو الشكل أو دواعي الاستعمال عن الرخصة الجزائرية.',
      },
    ],
    content: [
      {
        type: 'intro',
        text: 'نشرة RCP غالبًا عشر صفحات. وعند الصرف نبحث عن ثلاثة أشياء: كم الجرعة، ولمن يُمنع الدواء، وما الذي يجب الانتباه إليه. ابتداءً من اليوم، تعرض بطاقات DwaDZ **أهم ما في النشرة في بطاقة واحدة** تُقرأ في ثلاثين ثانية. كل معلومة يراجعها صيدلي وتحيل إلى صفحتها في المستند الرسمي.',
      },
      {
        type: 'image',
        src: '/articles/rcp/carte-rcp-feux-essentiel.webp',
        width: 1648,
        height: 490,
        alt: 'بطاقة RCP لدواء DOLIPRANE 1000 ملغ أقراص: أربع إشارات (الحمل، الرضاعة، السياقة، الكلى) ثم إطار «الأهم»: 3 غ يوميًا كحد أقصى، موانع الاستعمال، الكحول، بلع القرص كاملًا مع كأس ماء',
        caption: 'الإشارات وإطار «الأهم» لدواء DOLIPRANE 1000 ملغ أقراص (لقطة من الواجهة الفرنسية). كل «p.2» يفتح المستند في الصفحة المعنية.',
      },
      { type: 'h2', title: '1. أربع إشارات: نظرة قبل الصرف' },
      {
        type: 'paragraph',
        text: 'في أعلى البطاقة، أربع خانات ملوّنة تجيب عن أكثر الأسئلة شيوعًا: **الحمل** و**الرضاعة** و**السياقة** و**الكلى**. اللون يعطي المستوى، والنص يوضّحه.',
      },
      {
        type: 'table',
        headers: ['اللون', 'معناه'],
        rows: [
          { cells: ['🟢 أخضر', 'ممكن، أو دون تأثير يُذكر، حسب النشرة (أحيانًا مع احتياط مكتوب تحته).'] },
          { cells: ['🟠 برتقالي', 'حذر: غير مستحسن، أو يُتجنَّب، أو تُعدَّل الجرعة (مثلًا حسب تصفية الكرياتينين).'] },
          { cells: ['🔴 أحمر', 'ممنوع.'] },
          { cells: ['⚪ رمادي', 'المعلومة موجودة في النشرة دون مستوى محدد: افتح الصفحة المشار إليها.'] },
        ],
      },
      { type: 'h2', title: '2. «الأهم»: من أربعة إلى ستة أسطر' },
      {
        type: 'paragraph',
        text: 'تحت الإشارات، إطار يلخّص ما يجب تذكّره: **الجرعة القصوى**، و**موانع الاستعمال** الرئيسية، و**التداخل** الواجب تجنّبه، و**نصيحة** عملية. يختار الصيدلي المراجِع هذه الأسطر، وإلا تُؤخذ آليًا من الجرعات القصوى وموانع الاستعمال والتداخلات غير المستحسنة.',
      },
      { type: 'h2', title: '3. التفاصيل مطويّة' },
      {
        type: 'paragraph',
        text: 'الباقي مرتّب في أقسام مغلقة مع ملخص على سطرها: لا تفتح إلا ما تحتاجه.',
      },
      {
        type: 'list',
        items: [
          '**الجرعات**: جدول حسب الفئة (البالغ، الطفل، المسن) وتعديلها حسب **وظيفة الكلى**.',
          '**موانع الاستعمال**: القائمة دون تكرار.',
          '**التداخلات**: مرتّبة حسب الخطورة (ممنوعة، غير مستحسنة، احتياطات الاستعمال)؛ المواد الموجودة في القاعدة قابلة للنقر.',
          '**الآثار الجانبية**: مجمّعة حسب التواتر، من الأكثر شيوعًا إلى الأندر.',
        ],
      },
      { type: 'h2', title: '4. نصائح ترسلها للمريض' },
      {
        type: 'paragraph',
        text: 'تنتهي البطاقة بـ**نصائح عند الصرف**: وقت تناول الدواء، طريقة الاستعمال، الحفظ، والعلامات التي تستدعي استشارة الطبيب. زرّ واحد يرسلها للمريض عبر **واتساب** بالعربية أو بالفرنسية، مع ذكر المصدر.',
      },
      { type: 'h2', title: '5. من أين تأتي المعلومات؟' },
      {
        type: 'paragraph',
        text: 'من **النشرة الرسمية التي تنشرها الوكالة الوطنية للمنتجات الصيدلانية** عند توفرها. وإذا لم تتوفر نشرة جزائرية لمادة ما، قد يعتمد DwaDZ على **RCP مرجعي** (ANSM أو EMA) مع شريط برتقالي ينبّه إلى أن الجرعة أو الشكل أو دواعي الاستعمال قد تختلف عن الرخصة الجزائرية. وفي كل الحالات، لا ينسخ DwaDZ المستند: يستخرج منه معالم قصيرة تُراجَع قبل النشر، ولكل معلم صفحته.',
      },
      {
        type: 'callout',
        variant: 'warning',
        text: 'البطاقة أداة مساعدة على القراءة. المرجع الوحيد هو النشرة الكاملة، ولا تغني عن رأي الطبيب أو الصيدلي.',
      },
      { type: 'h2', title: 'جرّبها مع DOLIPRANE 1000 ملغ' },
      {
        type: 'paragraph',
        text: 'افتح [بطاقة RCP لدواء DOLIPRANE 1000 ملغ أقراص](/rcp-exemple?lang=ar): **3 غ يوميًا** كحد أقصى (3 أقراص)، و**60 ملغ/كغ يوميًا** دون تجاوز 3 غ للبالغ الذي يقل وزنه عن 50 كغ، وهو ممنوع في حالة **القصور الكبدي الحاد**، والكحول غير مستحسن، ومدة لا تقل عن 6 ساعات بين جرعتين عندما تكون تصفية الكرياتينين بين 10 و50 مل/دقيقة. انقر على «p.2»: يُفتح المستند في الصفحة التي تذكر ذلك.',
      },
      {
        type: 'callout',
        variant: 'tip',
        text: 'تُضاف البطاقات أسبوعًا بعد أسبوع. إذا كان دواء تصرفه كثيرًا لا يحتوي عليها بعد، [راسلنا](/contact) وسنعالجه بالأولوية.',
      },
    ],
  },
]
