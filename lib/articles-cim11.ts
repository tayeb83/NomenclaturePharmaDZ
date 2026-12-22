import type { Article } from './articles'

/**
 * Indications et codes CIM-11 sur la carte RCP (FR + AR), article à partager sur Facebook.
 * À garder aligné sur components/drug/RcpSection.tsx (blocs Indications et CodesCim11) et lib/cim11.ts (relations).
 * Titres CIM-11 : textes de l'OMS (version 2026-01), à ne pas reformuler (licence CC BY-ND 3.0 IGO).
 * Visuels : public/articles/cim11/. /rcp-exemple redirige vers la fiche du DOLIPRANE 1000 mg.
 */
export const ARTICLES_CIM11: Article[] = [
  {
    slug: 'indications-medicament-codes-cim-11-algerie',
    lang: 'fr',
    audience: 'professionnel',
    title: 'À quoi sert votre médicament ? Les indications et les codes CIM-11 arrivent sur DwaDZ',
    subtitle: 'Les indications du RCP en quelques mots, reliées à la classification internationale des maladies de l’OMS',
    description:
      'DwaDZ affiche sur ses premières fiches les indications du RCP, en français et en arabe, avec la page du document source, et les relie à des codes CIM-11 de l’Organisation mondiale de la Santé. À quoi servent ces codes, comment les lire et pourquoi un patient peut les ignorer : exemple avec le DOLIPRANE 1000 mg.',
    seoTitle: 'Indications d’un médicament et codes CIM-11 : comment les lire (Algérie)',
    seoKeywords: ['indications médicament', 'CIM-11', 'code CIM-11', 'classification internationale des maladies', 'RCP médicament Algérie', 'DOLIPRANE indications', 'DwaDZ'],
    date: '2026-12-22',
    readingTime: 3,
    tags: ['Nouveauté', 'CIM-11', 'Indications', 'RCP', 'Terminologie'],
    faq: [
      {
        question: 'Qu’est-ce que la CIM-11 ?',
        answer: 'La onzième révision de la Classification internationale des maladies, publiée par l’Organisation mondiale de la Santé (OMS). Elle donne un code aux maladies, aux symptômes et à d’autres problèmes de santé. Le code est le même quelle que soit la langue.',
      },
      {
        question: 'Dois-je connaître ces codes pour prendre mon médicament ?',
        answer: 'Non. Ils sont destinés aux professionnels et aux logiciels. Pour un patient, seul le texte des indications compte, et l’avis du médecin ou du pharmacien reste indispensable.',
      },
      {
        question: 'Qui choisit les codes ?',
        answer: 'DwaDZ. Chaque code est validé par un relecteur avant d’être affiché. Les codes et leurs titres viennent de l’OMS, mais ni l’OMS ni l’ANPP n’ont fait ou validé le lien avec le médicament.',
      },
      {
        question: 'Un code peut-il élargir l’indication d’un médicament ?',
        answer: 'Non. Si le code couvre plus que le texte du RCP, la fiche l’indique par « code plus large que le RCP ». C’est toujours le RCP qui fixe l’indication.',
      },
    ],
    content: [
      {
        type: 'intro',
        text: 'Chaque médicament a une carte d’identité officielle : le **RCP** (résumé des caractéristiques du produit). C’est lui qui dit à quoi le médicament sert. Mais c’est un document long, écrit pour les professionnels. DwaDZ commence à en afficher les **indications** en quelques mots, et à les relier à la **CIM-11**, la classification internationale des maladies de l’OMS.',
      },
      {
        type: 'image',
        src: '/articles/cim11/indications-cim11-fr.png',
        width: 892,
        height: 674,
        alt: 'Bloc Indications du DOLIPRANE 1000 mg : douleurs légères à modérées et fièvre, adulte et enfant dès 50 kg, puis les codes CIM-11 MG3Z (Douleur, sans précision, code plus large que le RCP) et MG26 (Fièvre d’origine autre ou inconnue, code voisin)',
        caption: 'Les indications du DOLIPRANE 1000 mg et leurs codes CIM-11. Le « p.1 » ouvre le RCP à la bonne page.',
      },
      { type: 'h2', title: '1. D’abord, le texte : à quoi sert le médicament' },
      {
        type: 'paragraph',
        text: 'En haut de la carte RCP, un bloc vert liste les indications. Elles sont reformulées en une ligne, mais gardent les limites du RCP : la sévérité, l’âge, le poids. Chaque ligne est relue avant publication et renvoie à sa page dans le document source.',
      },
      { type: 'h2', title: '2. Ensuite, le code : un langage commun' },
      {
        type: 'paragraph',
        text: '« Fièvre », « états fébriles », « الحمى » : on peut dire la même chose de plusieurs façons. Un logiciel, lui, a besoin d’un repère unique. La CIM-11 donne ce repère : **un code qui ne change pas d’une langue à l’autre**. Les codes sont repliés sous les indications ; un clic les ouvre, et chaque code mène à sa page sur le site de l’OMS.',
      },
      { type: 'h2', title: '3. Un exemple : le DOLIPRANE 1000 mg' },
      {
        type: 'table',
        headers: ['Ce que dit le RCP', 'Code CIM-11', 'Titre de l’OMS', 'Relation'],
        rows: [
          { cells: ['Douleurs légères à modérées', 'MG3Z', 'Douleur, sans précision', '⊃ Plus large'] },
          { cells: ['Fièvre', 'MG26', 'Fièvre d’origine autre ou inconnue', '≈ Code voisin'] },
        ],
      },
      {
        type: 'paragraph',
        text: 'Une classification ne dit pas toujours exactement la même chose qu’un RCP. Nous préférons le montrer :',
      },
      {
        type: 'list',
        items: [
          '**≡ Même notion** : le code et le RCP disent la même chose.',
          '**⊃ Plus large** : le code couvre plus que le RCP. Ici, MG3Z vaut pour toute douleur, pas seulement légère à modérée.',
          '**≈ Code voisin** : le plus proche, sans être équivalent.',
        ],
      },
      { type: 'h2', title: '4. À qui cela sert-il ?' },
      {
        type: 'list',
        items: [
          '**Aux patients** : le texte des indications, clair et sourcé. Les codes, vous pouvez les ignorer.',
          '**Aux pharmaciens et aux médecins** : une information rapide à vérifier, et un vocabulaire partagé.',
          '**Aux étudiants** : un exemple concret de ce qu’est une classification médicale.',
          '**Aux informaticiens de santé** : un identifiant stable pour relier un médicament à une affection.',
        ],
      },
      {
        type: 'callout',
        variant: 'warning',
        text: 'Ces informations ne remplacent pas l’avis de votre médecin ou de votre pharmacien. Seul le RCP complet fait foi : un code ne crée ni n’élargit jamais une indication.',
      },
      { type: 'h2', title: 'Voir sur une fiche' },
      {
        type: 'paragraph',
        text: 'Ouvrez [la fiche du DOLIPRANE 1000 mg](/rcp-exemple), puis « Codes CIM-11 » sous les indications. Pour découvrir le reste de la carte, lisez [Le RCP en 30 secondes](/articles/rcp-en-30-secondes-notice-medicament-algerie).',
      },
      {
        type: 'callout',
        variant: 'tip',
        text: 'Les indications et les codes s’ajoutent fiche par fiche. Un médicament à traiter en priorité, ou un code à discuter ? [Écrivez-nous](/contact).',
      },
      {
        type: 'paragraph',
        text: 'Source des codes et des titres : CIM-11 MMS, Organisation mondiale de la Santé, version 2026-01, licence CC BY-ND 3.0 IGO. URI : http://id.who.int/icd/release/11/mms/661232217/unspecified (MG3Z) et http://id.who.int/icd/release/11/mms/915343154 (MG26).',
      },
    ],
  },
  {
    slug: 'indications-medicament-codes-cim-11-algerie-ar',
    lang: 'ar',
    audience: 'professionnel',
    title: 'لماذا يُستعمل دواؤك؟ دواعي الاستعمال ورموز ICD-11 على DwaDZ',
    subtitle: 'دواعي الاستعمال من RCP في كلمات قليلة، مرتبطة بالتصنيف الدولي للأمراض لمنظمة الصحة العالمية',
    description:
      'يعرض DwaDZ على أولى بطاقاته دواعي الاستعمال المذكورة في RCP، بالفرنسية والعربية، مع رقم الصفحة في المستند المصدر، ويربطها برموز ICD-11 لمنظمة الصحة العالمية. ما فائدة هذه الرموز، وكيف نقرؤها، ولماذا يمكن للمريض تجاهلها: مثال DOLIPRANE 1000 ملغ.',
    seoTitle: 'دواعي استعمال الدواء ورموز ICD-11: كيف نقرؤها (الجزائر)',
    seoKeywords: ['دواعي استعمال الدواء', 'ICD-11', 'التصنيف الدولي للأمراض', 'RCP الجزائر', 'دواعي استعمال دوليبران', 'DwaDZ'],
    date: '2026-12-22',
    readingTime: 3,
    visuelPartage: '/articles/cim11/partage-ar.png',
    tags: ['جديد', 'ICD-11', 'دواعي الاستعمال', 'RCP', 'مصطلحات'],
    faq: [
      {
        question: 'ما هو ICD-11؟',
        answer: 'المراجعة الحادية عشرة للتصنيف الدولي للأمراض، تنشرها منظمة الصحة العالمية. تعطي رمزًا للأمراض والأعراض ومشاكل صحية أخرى. ويبقى الرمز نفسه مهما كانت اللغة.',
      },
      {
        question: 'هل يجب أن أعرف هذه الرموز لتناول دوائي؟',
        answer: 'لا. هي موجهة للمهنيين وللبرمجيات. بالنسبة للمريض، المهم هو نص دواعي الاستعمال، ويبقى رأي الطبيب أو الصيدلي ضروريًا.',
      },
      {
        question: 'من يختار الرموز؟',
        answer: 'DwaDZ. يصادق مراجع على كل رمز قبل عرضه. الرموز وعناوينها من منظمة الصحة العالمية، لكن لا المنظمة ولا الوكالة الوطنية للمنتجات الصيدلانية (ANPP) وضعت الرابط مع الدواء أو صادقت عليه.',
      },
      {
        question: 'هل يمكن لرمز أن يوسّع دواعي استعمال دواء؟',
        answer: 'لا. إذا كان الرمز أوسع من نص RCP، تذكر البطاقة ذلك بعبارة «رمز أوسع من نص RCP». يبقى RCP وحده هو الذي يحدد دواعي الاستعمال.',
      },
    ],
    content: [
      {
        type: 'intro',
        text: 'لكل دواء بطاقة تعريف رسمية: **RCP** (ملخص خصائص المنتوج). هو الذي يحدد لماذا يُستعمل الدواء. لكنه مستند طويل موجّه للمهنيين. بدأ DwaDZ يعرض **دواعي الاستعمال** في كلمات قليلة، ويربطها بـ **ICD-11**، التصنيف الدولي للأمراض لمنظمة الصحة العالمية.',
      },
      {
        type: 'image',
        src: '/articles/cim11/indications-cim11-ar.png',
        width: 892,
        height: 630,
        alt: 'دواعي استعمال DOLIPRANE 1000 ملغ: الآلام الخفيفة إلى المتوسطة والحمى، البالغ والطفل ابتداءً من 50 kg، ثم رمزا ICD-11: MG3Z (رمز أوسع من نص RCP) وMG26 (رمز قريب)',
        caption: 'دواعي استعمال DOLIPRANE 1000 ملغ ورموز ICD-11. الضغط على «ص.1» يفتح RCP في الصفحة المناسبة.',
      },
      { type: 'h2', title: '1. أولًا النص: لماذا يُستعمل الدواء' },
      {
        type: 'paragraph',
        text: 'في أعلى بطاقة RCP، إطار أخضر يذكر دواعي الاستعمال. كل واحدة مختصرة في سطر، لكنها تحتفظ بحدود RCP: الشدة والسن والوزن. يُراجَع كل سطر قبل نشره، ويحيل إلى صفحته في المستند المصدر.',
      },
      { type: 'h2', title: '2. ثم الرمز: لغة مشتركة' },
      {
        type: 'paragraph',
        text: '«الحمى»، «ارتفاع الحرارة»، «Fièvre»: يمكن أن نقول الشيء نفسه بعدة طرق. أما البرنامج فيحتاج إلى مرجع واحد. هذا ما يقدمه ICD-11: **رمز لا يتغير من لغة إلى أخرى**. الرموز مطوية تحت دواعي الاستعمال، تُفتح بضغطة، وكل رمز يحيل إلى صفحته على موقع منظمة الصحة العالمية.',
      },
      { type: 'h2', title: '3. مثال: DOLIPRANE 1000 ملغ' },
      {
        type: 'table',
        headers: ['ما يقوله RCP', 'رمز ICD-11', 'عنوان المنظمة', 'العلاقة'],
        rows: [
          { cells: ['الآلام الخفيفة إلى المتوسطة', 'MG3Z', 'آلم، لم يتم تعيينه', 'أوسع'] },
          { cells: ['الحمى', 'MG26', 'حمى مصدرها غير معروف أو من مصدر آخر', 'قريب'] },
        ],
      },
      {
        type: 'paragraph',
        text: 'لا يقول التصنيف دائمًا ما يقوله RCP بالضبط. نفضّل أن نوضح ذلك:',
      },
      {
        type: 'list',
        items: [
          '**المفهوم نفسه**: الرمز وRCP يقولان الشيء نفسه.',
          '**رمز أوسع**: يشمل الرمز أكثر مما يذكره RCP. هنا، يخص MG3Z كل ألم، وليس الخفيف إلى المتوسط فقط.',
          '**رمز قريب**: الأقرب، دون أن يكون مطابقًا.',
        ],
      },
      { type: 'h2', title: '4. من يستفيد من ذلك؟' },
      {
        type: 'list',
        items: [
          '**المرضى**: نص واضح لدواعي الاستعمال مع مصدره. أما الرموز فيمكنكم تجاهلها.',
          '**الصيادلة والأطباء**: معلومة سريعة التحقق ومفردات مشتركة.',
          '**الطلبة**: مثال ملموس عن معنى التصنيف الطبي.',
          '**مختصو المعلوماتية الصحية**: معرّف ثابت لربط دواء بحالة مرضية.',
        ],
      },
      {
        type: 'callout',
        variant: 'warning',
        text: 'هذه المعلومات لا تعوّض رأي الطبيب أو الصيدلي. المرجع الوحيد هو RCP الكامل: الرمز لا يضيف دواعي استعمال جديدة ولا يوسّعها.',
      },
      { type: 'h2', title: 'شاهدوا ذلك على بطاقة' },
      {
        type: 'paragraph',
        text: 'افتحوا [بطاقة DOLIPRANE 1000 ملغ](/rcp-exemple?lang=ar)، ثم «رموز ICD-11» تحت دواعي الاستعمال. ولاكتشاف بقية البطاقة، اقرؤوا [RCP في 30 ثانية](/articles/rcp-en-30-secondes-notice-medicament-algerie-ar).',
      },
      {
        type: 'callout',
        variant: 'tip',
        text: 'تُضاف دواعي الاستعمال والرموز بطاقة بعد أخرى. هل من دواء نعالجه أولًا، أو رمز تودون مناقشته؟ [راسلونا](/contact).',
      },
      {
        type: 'paragraph',
        text: 'مصدر الرموز والعناوين: ICD-11 MMS، منظمة الصحة العالمية، إصدار 2026-01، رخصة CC BY-ND 3.0 IGO. المعرّفات: http://id.who.int/icd/release/11/mms/661232217/unspecified (MG3Z) و http://id.who.int/icd/release/11/mms/915343154 (MG26).',
      },
    ],
  },
]
