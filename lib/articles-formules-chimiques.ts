import type { Article } from './articles'

/**
 * Article « pour les amoureux des formules chimiques » (FR + AR) : le bloc « Substance active — référentiel EMA »
 * des fiches (structure, formule brute, masse molaire, InChIKey, fraction active).
 * À garder aligné sur : components/drug/SubstancesSms.tsx (libellés du bloc), lib/sms-core.ts,
 * scripts/import_sms_substances.py (niveaux de rapprochement) et sql/47_sms_substances.sql.
 * Les valeurs citées (formules, masses, InChIKeys) sont celles de l'export EMA SMS chargé sur le site ;
 * les structures des visuels ont été dessinées avec RDKit et leurs InChIKeys recalculées : elles sont identiques.
 * Visuels : public/articles/formules/ ; vignette de partage : assets/articles/formules-chimiques.png.
 */
export const ARTICLE_FORMULES_CHIMIQUES_SLUG = 'formule-chimique-inchikey-substance-active-medicament-algerie'

export const ARTICLES_FORMULES_CHIMIQUES: Article[] = [
  // ─────────────────────────────── FR ───────────────────────────────
  {
    slug: ARTICLE_FORMULES_CHIMIQUES_SLUG,
    lang: 'fr',
    audience: 'professionnel',
    title: 'Pour les amoureux des formules chimiques : la molécule de chaque médicament, sur sa fiche',
    subtitle: 'Structure, formule brute, masse molaire et InChIKey, tirées du référentiel européen des substances (EMA SMS)',
    description:
      'Les fiches DwaDZ affichent désormais la substance active telle que la décrit le référentiel SMS de l’Agence européenne du médicament : structure 2D, formule brute, masse molaire, InChIKey et fraction active des sels. Comment lire une InChIKey, pourquoi le sel change tout, et ce que l’on peut en faire.',
    seoTitle: 'Formule chimique et InChIKey des médicaments en Algérie : la substance active sur chaque fiche',
    seoKeywords: ['formule chimique médicament', 'InChIKey', 'structure chimique paracétamol', 'masse molaire médicament', 'EMA SMS substance', 'fraction active sel', 'formule brute', 'chimie pharmaceutique'],
    date: '2026-12-15',
    readingTime: 7,
    tags: ['Chimie', 'InChIKey', 'Substances', 'EMA', 'Nouveauté'],
    image: 'formules-chimiques.png',
    faq: [
      {
        question: 'D’où viennent les formules et les InChIKeys affichées ?',
        answer: 'Du référentiel SMS (Substance Management Services) de l’Agence européenne du médicament, qui fait partie des services SPOR. Il décrit plus de 73 000 substances, dont un peu plus de 21 000 avec une InChIKey. Le dessin de la structure est fourni par PubChem à partir de cette InChIKey.',
      },
      {
        question: 'Peut-on retrouver la molécule à partir de son InChIKey ?',
        answer: 'Pas par calcul : l’InChIKey est une empreinte (un « hash ») de l’InChI, on ne peut pas la décoder. On la cherche dans une base qui l’a déjà calculée, comme PubChem : c’est ce que fait la fiche pour afficher la structure, et ce que fait le lien sur la clé.',
      },
      {
        question: 'Pourquoi certaines fiches n’ont-elles pas de structure ?',
        answer: 'Les substances biologiques (insulines, vaccins, anticorps, héparines) et les mélanges n’ont pas d’InChIKey : leur structure ne se résume pas à une petite molécule. Le rapprochement avec SMS est aussi automatique et peut encore manquer des libellés de la nomenclature écrits de façon inhabituelle.',
      },
      {
        question: 'Que signifie le badge « fraction active » ?',
        answer: 'Que le sel ou l’ester écrit dans la nomenclature (par exemple « clopidogrel hydrogénosulfate exprimé en clopidogrel ») n’a pas été trouvé tel quel dans SMS : la fiche montre alors la fraction active, la molécule qui porte l’effet. Quand le sel existe dans SMS, la fiche montre les deux : le sel enregistré et sa fraction active.',
      },
    ],
    content: [
      {
        type: 'intro',
        text: 'Derrière chaque DCI, il y a une molécule. On l’apprend en cours de chimie organique, on la retrouve dans les monographies, puis on l’oublie au comptoir. Les fiches DwaDZ la remettent sous les yeux : un nouveau bloc **« Substance active — référentiel EMA »** affiche la structure, la formule brute, la masse molaire et l’identifiant chimique international de la substance. Cet article montre comment le lire, et pourquoi la chimie aide aussi à ne pas confondre deux médicaments.',
      },
      { type: 'h2', title: '1. Ce que montre le nouveau bloc' },
      {
        type: 'image',
        src: '/articles/formules/fiche-diclofenac.png',
        width: 716,
        height: 1084,
        alt: 'Bloc « Substance active — référentiel EMA » pour le diclofénac potassique : structure avec l’ion K+, formule brute C14H10Cl2NO2·K, masse molaire 334,24 g/mol, InChIKey KXZOIWWTXOCYKR-UHFFFAOYSA-M, fraction active diclofénac C14H11Cl2NO2 et codes SMS, EV et UNII',
        caption: 'Le bloc tel qu’il apparaît sur une fiche de diclofénac potassique, sur téléphone.',
      },
      {
        type: 'list',
        items: [
          '**La structure 2D** : le dessin de la molécule, avec ses contre-ions quand c’est un sel (ici K⁺).',
          '**La formule brute** : C₁₄H₁₀Cl₂NO₂·K. Le point sépare les composants d’un sel ou d’un hydrate.',
          '**La masse molaire** : 334,24 g/mol, celle de la substance telle qu’elle est enregistrée.',
          '**L’InChIKey** : l’identifiant chimique standard, cliquable vers PubChem.',
          '**La fraction active** : la molécule qui porte l’effet, sans son sel (ici le diclofénac, C₁₄H₁₁Cl₂NO₂).',
          '**Les codes** : SMS (EMA), EV (EudraVigilance) et UNII (FDA), pour retrouver la même substance dans d’autres bases.',
        ],
      },
      { type: 'h2', title: '2. L’InChIKey, la carte d’identité d’une molécule' },
      {
        type: 'paragraph',
        text: 'L’**InChI** (IUPAC International Chemical Identifier) décrit une molécule couche par couche : formule, liaisons entre atomes, hydrogènes, charge, stéréochimie. Il est unique, mais long et illisible. L’**InChIKey** en est une empreinte de 27 caractères, faite pour la recherche : on la colle dans un moteur ou une base, et l’on tombe sur la bonne molécule, quel que soit son nom dans la langue ou le pays.',
      },
      {
        type: 'image',
        src: '/articles/formules/inchikey-blocs.png',
        width: 1400,
        height: 560,
        alt: 'Le paracétamol et son InChIKey RZVAJINKPMORJF-UHFFFAOYSA-N découpée en trois blocs colorés numérotés 1, 2 et 3',
        caption: 'L’InChIKey du paracétamol, en trois blocs.',
      },
      {
        type: 'table',
        headers: ['Bloc', 'Longueur', 'Ce qu’il code', 'Paracétamol'],
        rows: [
          { cells: ['① squelette', '14 lettres', 'Les atomes et leurs liaisons (la connectivité)', 'RZVAJINKPMORJF'] },
          { cells: ['② le reste', '8 + 2 lettres', 'Stéréochimie et isotopes, puis S (InChI standard) et A (version 1)', 'UHFFFAOY · SA'] },
          { cells: ['③ protonation', '1 lettre', 'N : neutre ; M : un proton en moins ; L : deux en moins ; O : un en plus', 'N'] },
        ],
      },
      {
        type: 'callout',
        variant: 'tip',
        text: '**UHFFFAOY** revient très souvent : c’est l’empreinte d’une couche vide. Quand vous le voyez, la molécule n’a pas de stéréochimie décrite (pas de centre chiral précisé, pas de double liaison Z/E).',
      },
      { type: 'h2', title: '3. Même formule, mêmes liaisons… mais pas le même médicament' },
      {
        type: 'paragraph',
        text: 'L’ofloxacine et la lévofloxacine ont la même formule brute (C₁₈H₂₀FN₃O₄), la même masse molaire (361,37 g/mol) et le même premier bloc d’InChIKey. Seul le deuxième bloc change : la lévofloxacine est l’énantiomère (S) pur, l’ofloxacine le mélange racémique. Le premier bloc dit « même squelette », le deuxième dit « pas la même forme dans l’espace ».',
      },
      {
        type: 'image',
        src: '/articles/formules/ofloxacine-levofloxacine.png',
        width: 1400,
        height: 620,
        alt: 'Ofloxacine (GSDSWSVVBLHKDQ-UHFFFAOYSA-N) et lévofloxacine (GSDSWSVVBLHKDQ-JTQLQIEISA-N) : même premier bloc, deuxième bloc différent, la lévofloxacine porte une liaison en coin hachuré sur le carbone chiral',
        caption: 'Seule la liaison hachurée du méthyle distingue les deux dessins ; l’InChIKey le voit dans son deuxième bloc.',
      },
      {
        type: 'paragraph',
        text: 'Même logique pour l’oméprazole et l’ésoméprazole, ou la cétirizine et la lévocétirizine. Pour un logiciel, ces paires sont faciles à rapprocher (premier bloc) sans jamais les confondre (deuxième bloc).',
      },
      { type: 'h2', title: '4. Le sel change tout, sauf la fraction active' },
      {
        type: 'paragraph',
        text: 'L’InChI standard décrit **tous** les composants de la substance, contre-ions compris. Le diclofénac potassique et le diclofénac sodique n’ont donc ni la même InChIKey ni la même masse que le diclofénac acide : le premier bloc lui-même change. C’est pour cela que la fiche affiche aussi la **fraction active**, la molécule commune qui porte l’effet.',
      },
      {
        type: 'table',
        headers: ['Substance (SMS)', 'Formule brute', 'Masse molaire', 'InChIKey'],
        rows: [
          { cells: ['Diclofénac (fraction active)', 'C₁₄H₁₁Cl₂NO₂', '296,15 g/mol', 'DCOPUUMXTXDBNB-UHFFFAOYSA-N'] },
          { cells: ['Diclofénac potassique', 'C₁₄H₁₀Cl₂NO₂·K', '334,24 g/mol', 'KXZOIWWTXOCYKR-UHFFFAOYSA-M'] },
          { cells: ['Diclofénac sodique', 'C₁₄H₁₀Cl₂NO₂·Na', '318,13 g/mol', 'KPHWPUGNDIVLNH-UHFFFAOYSA-M'] },
          { cells: ['Atorvastatine (fraction active)', 'C₃₃H₃₅FN₂O₅', '558,64 g/mol', 'XUKUURHRXDUEBC-KAYWLYCHSA-N'] },
          { cells: ['Atorvastatine calcique trihydratée', '2C₃₃H₃₄FN₂O₅·Ca·3H₂O', '1 209,39 g/mol', 'SHZPNDRIDUBNMH-NIJVSVLQSA-L'] },
        ],
      },
      {
        type: 'paragraph',
        text: 'Regardez la dernière lettre : **M** pour les sels de diclofénac (le carboxylate a perdu un proton au profit de K⁺ ou Na⁺), **L** pour l’atorvastatine calcique (deux carboxylates, un seul Ca²⁺). Et la masse : 1 209,39 g/mol pour deux molécules d’atorvastatine, un calcium et trois molécules d’eau. C’est exactement ce qui sépare un dosage « exprimé en sel » d’un dosage « exprimé en base ».',
      },
      {
        type: 'callout',
        variant: 'info',
        text: 'Un petit exercice : 10 mg d’atorvastatine correspondent à 10 × 1 209,39 / (2 × 558,64) ≈ 10,8 mg d’atorvastatine calcique trihydratée. La fiche donne les deux masses molaires : le calcul est à portée de main.',
      },
      { type: 'h2', title: '5. Comment la nomenclature est reliée à SMS' },
      {
        type: 'paragraph',
        text: 'La nomenclature algérienne écrit les DCI en français, en majuscules, avec des variantes (« PARACETAMOL (SOUS FORME DE PROPACETAMOL CHLORHYDRATE) », « ACIDE CLAVULANIQUE POTASSIQUE »). SMS les écrit en anglais. Un programme découpe donc chaque DCI en substances, les normalise (accents, ordre des mots, noms de sels) et les cherche dans les noms de SMS. Un badge signale les rapprochements moins sûrs :',
      },
      {
        type: 'table',
        headers: ['Badge', 'Signification', 'Exemple'],
        rows: [
          { cells: ['(aucun)', 'Exact : la substance correspond à un nom de SMS (anglais ou français), à l’écriture près', 'DICLOFENAC POTASSIQUE → Diclofenac potassium'] },
          { cells: ['approché', 'Correspondance trouvée après traduction du sel ou de la terminaison : à confirmer', 'PIZOTIFENE (SOUS FORME DE MALEATE) → Pizotifen maleate'] },
          { cells: ['fraction active', 'Le sel ou l’ester n’est pas dans SMS : la fiche montre sa fraction active', 'CLOPIDOGREL HYDROGENOSULFATE EXPRIME EN CLOPIDOGREL → Clopidogrel'] },
        ],
      },
      {
        type: 'callout',
        variant: 'warning',
        text: 'Ce rapprochement est automatique : c’est une aide de lecture et d’apprentissage, pas une donnée réglementaire. Le RCP et la décision d’enregistrement font foi.',
      },
      { type: 'h2', title: '6. Ce que l’on peut en faire' },
      {
        type: 'list',
        items: [
          '**Réviser** : revoir la structure d’une classe entière en parcourant ses fiches (les β-lactamines et leur cycle, les « -prazoles » et leur benzimidazole).',
          '**Vérifier un dosage** : comparer la masse du sel et celle de la fraction active.',
          '**Chercher plus loin** : copier l’InChIKey dans PubChem, ChEMBL ou DrugBank, ou dans un moteur de recherche, pour trouver propriétés, cibles et publications.',
          '**Enseigner** : partir d’un médicament que les étudiants connaissent pour parler chiralité, sels, hydrates et pKa.',
        ],
      },
      { type: 'h2', title: 'À retenir' },
      {
        type: 'list',
        items: [
          'Chaque fiche montre la molécule : structure, formule brute, masse molaire, InChIKey, fraction active.',
          'Premier bloc de l’InChIKey : le squelette ; deuxième : la stéréochimie ; dernière lettre : la charge.',
          'Un sel change la clé et la masse ; la fraction active reste la même.',
          'Source : EMA, SPOR Substance Management Services (SMS) ; structures : PubChem.',
        ],
      },
    ],
  },

  // ─────────────────────────────── AR ───────────────────────────────
  {
    slug: `${ARTICLE_FORMULES_CHIMIQUES_SLUG}-ar`,
    lang: 'ar',
    audience: 'professionnel',
    title: 'لعشّاق الكيمياء: الصيغة الكيميائية لكل دواء في بطاقته',
    subtitle: 'البنية والصيغة الكيميائية والكتلة المولية ومفتاح InChIKey، من المرجع الأوروبي للمواد (EMA SMS)',
    description:
      'تعرض بطاقات DwaDZ الآن المادة الفعالة كما يصفها مرجع SMS التابع للوكالة الأوروبية للأدوية: البنية ثنائية الأبعاد، الصيغة الكيميائية، الكتلة المولية، مفتاح InChIKey والجزء الفعال من الأملاح. كيف نقرأ InChIKey، ولماذا يغيّر الملح كل شيء، وماذا نفعل بهذه المعلومات.',
    seoTitle: 'الصيغة الكيميائية وInChIKey للأدوية في الجزائر: المادة الفعالة على كل بطاقة',
    seoKeywords: ['الصيغة الكيميائية للدواء', 'InChIKey', 'البنية الكيميائية للباراسيتامول', 'الكتلة المولية', 'EMA SMS', 'الجزء الفعال', 'الكيمياء الصيدلانية'],
    date: '2026-12-15',
    readingTime: 7,
    tags: ['كيمياء', 'InChIKey', 'المواد الفعالة', 'EMA', 'جديد'],
    image: 'formules-chimiques.png',
    faq: [
      {
        question: 'من أين تأتي الصيغ ومفاتيح InChIKey المعروضة؟',
        answer: 'من مرجع SMS (Substance Management Services) التابع للوكالة الأوروبية للأدوية، وهو جزء من خدمات SPOR. يصف أكثر من 73 000 مادة، منها ما يزيد قليلًا على 21 000 مادة لها InChIKey. أما رسم البنية فيوفّره PubChem انطلاقًا من هذا المفتاح.',
      },
      {
        question: 'هل يمكن استرجاع الجزيء من مفتاح InChIKey؟',
        answer: 'ليس بالحساب: المفتاح بصمة (hash) لسلسلة InChI ولا يمكن فكّها. نبحث عنه في قاعدة بيانات حسبته مسبقًا مثل PubChem، وهذا ما تفعله البطاقة لعرض البنية، وما يفعله الرابط الموضوع على المفتاح.',
      },
      {
        question: 'لماذا لا تظهر البنية في بعض البطاقات؟',
        answer: 'المواد البيولوجية (الأنسولين، اللقاحات، الأجسام المضادة، الهيبارين) والمزائج ليس لها InChIKey، لأن بنيتها لا تختزل في جزيء صغير. كما أن الربط مع SMS آلي وقد يفوته بعض أسماء التسمية المكتوبة بطريقة غير مألوفة.',
      },
      {
        question: 'ماذا تعني شارة «الجزء الفعال»؟',
        answer: 'أن الملح أو الإستر المكتوب في القائمة الوطنية (مثل «كلوبيدوغريل هيدروجين سلفات معبَّرًا عنه بالكلوبيدوغريل») لم يوجد كما هو في SMS: تعرض البطاقة حينها الجزء الفعال، أي الجزيء الذي يحمل الأثر. وعندما يوجد الملح في SMS تعرض البطاقة الاثنين: الملح المسجل وجزأه الفعال.',
      },
    ],
    content: [
      {
        type: 'intro',
        text: 'وراء كل تسمية دولية مشتركة جزيء. نتعلمه في دروس الكيمياء العضوية، ونجده في الدراسات الوصفية، ثم ننساه خلف الشبّاك. بطاقات DwaDZ تعيده أمام أعيننا: قسم جديد بعنوان **«المادة الفعالة — مرجع EMA»** يعرض البنية والصيغة الكيميائية والكتلة المولية والمعرّف الكيميائي الدولي للمادة. يشرح هذا المقال كيف نقرؤه، ولماذا تساعد الكيمياء أيضًا على عدم الخلط بين دواءين.',
      },
      { type: 'h2', title: '1. ماذا يعرض القسم الجديد' },
      {
        type: 'image',
        src: '/articles/formules/fiche-diclofenac.png',
        width: 716,
        height: 1084,
        alt: 'قسم المادة الفعالة لديكلوفيناك البوتاسيوم: البنية مع أيون K+، الصيغة C14H10Cl2NO2·K، الكتلة المولية 334,24 غ/مول، المفتاح KXZOIWWTXOCYKR-UHFFFAOYSA-M، الجزء الفعال ديكلوفيناك والرموز SMS وEV وUNII',
        caption: 'القسم كما يظهر على بطاقة ديكلوفيناك البوتاسيوم في الهاتف (الواجهة بالفرنسية).',
      },
      {
        type: 'list',
        items: [
          '**البنية ثنائية الأبعاد**: رسم الجزيء، مع الأيونات المقابلة إن كان ملحًا (هنا K⁺).',
          '**الصيغة الكيميائية**: C₁₄H₁₀Cl₂NO₂·K. النقطة تفصل بين مكونات الملح أو الهيدرات.',
          '**الكتلة المولية**: 334,24 غ/مول، وهي كتلة المادة كما هي مسجلة.',
          '**InChIKey**: المعرّف الكيميائي المعياري، وهو رابط نحو PubChem.',
          '**الجزء الفعال**: الجزيء الذي يحمل الأثر دون ملحه (هنا الديكلوفيناك، C₁₄H₁₁Cl₂NO₂).',
          '**الرموز**: SMS (الوكالة الأوروبية) وEV (EudraVigilance) وUNII (الإدارة الأمريكية FDA)، للعثور على المادة نفسها في قواعد أخرى.',
        ],
      },
      { type: 'h2', title: '2. InChIKey: بطاقة هوية الجزيء' },
      {
        type: 'paragraph',
        text: 'يصف **InChI** (المعرّف الكيميائي الدولي للاتحاد الدولي للكيمياء البحتة والتطبيقية IUPAC) الجزيء طبقة بعد طبقة: الصيغة، الروابط بين الذرات، الهيدروجينات، الشحنة، الكيمياء الفراغية. هو فريد لكنه طويل وصعب القراءة. أما **InChIKey** فبصمة منه من 27 حرفًا، صُممت للبحث: نلصقها في محرك أو قاعدة بيانات فنصل إلى الجزيء الصحيح، أيًّا كان اسمه في اللغة أو البلد.',
      },
      {
        type: 'image',
        src: '/articles/formules/inchikey-blocs.png',
        width: 1400,
        height: 560,
        alt: 'الباراسيتامول ومفتاحه RZVAJINKPMORJF-UHFFFAOYSA-N مقسّمًا إلى ثلاث كتل ملونة مرقّمة 1 و2 و3',
        caption: 'مفتاح InChIKey للباراسيتامول في ثلاث كتل.',
      },
      {
        type: 'table',
        headers: ['الكتلة', 'الطول', 'ما ترمز إليه', 'الباراسيتامول'],
        rows: [
          { cells: ['① الهيكل', '14 حرفًا', 'الذرات والروابط بينها (الاتصالية)', 'RZVAJINKPMORJF'] },
          { cells: ['② البقية', '8 + 2 أحرف', 'الكيمياء الفراغية والنظائر، ثم S (معيار InChI) وA (الإصدار 1)', 'UHFFFAOY · SA'] },
          { cells: ['③ البروتونات', 'حرف واحد', 'N: متعادل؛ M: بروتون أقل؛ L: بروتونان أقل؛ O: بروتون زائد', 'N'] },
        ],
      },
      {
        type: 'callout',
        variant: 'tip',
        text: 'تتكرر **UHFFFAOY** كثيرًا: هي بصمة طبقة فارغة. عندما تراها، فالجزيء لا يحمل كيمياء فراغية موصوفة (لا مركز كيرالي محدد ولا رابطة مزدوجة Z/E).',
      },
      { type: 'h2', title: '3. الصيغة نفسها والروابط نفسها… لكن ليس الدواء نفسه' },
      {
        type: 'paragraph',
        text: 'للأوفلوكساسين والليفوفلوكساسين الصيغة الكيميائية نفسها (C₁₈H₂₀FN₃O₄) والكتلة المولية نفسها (361,37 غ/مول) والكتلة الأولى نفسها من المفتاح. الكتلة الثانية وحدها تتغير: الليفوفلوكساسين هو المتماكب الضوئي (S) النقي، والأوفلوكساسين هو المزيج الراسيمي. الكتلة الأولى تقول «الهيكل نفسه»، والثانية تقول «ليس الشكل نفسه في الفراغ».',
      },
      {
        type: 'image',
        src: '/articles/formules/ofloxacine-levofloxacine.png',
        width: 1400,
        height: 620,
        alt: 'أوفلوكساسين (GSDSWSVVBLHKDQ-UHFFFAOYSA-N) وليفوفلوكساسين (GSDSWSVVBLHKDQ-JTQLQIEISA-N): الكتلة الأولى نفسها والثانية مختلفة',
        caption: 'يسارًا الأوفلوكساسين ويمينًا الليفوفلوكساسين: الرابطة المخططة لمجموعة الميثيل وحدها تفرّق بين الرسمين، ويلتقطها المفتاح في كتلته الثانية.',
      },
      {
        type: 'paragraph',
        text: 'المنطق نفسه ينطبق على الأوميبرازول والإيزوميبرازول، أو السيتيريزين والليفوسيتيريزين. بالنسبة للبرمجيات، يسهل التقريب بين هذه الأزواج (الكتلة الأولى) دون الخلط بينها أبدًا (الكتلة الثانية).',
      },
      { type: 'h2', title: '4. الملح يغيّر كل شيء، إلا الجزء الفعال' },
      {
        type: 'paragraph',
        text: 'يصف InChI المعياري **كل** مكونات المادة، بما فيها الأيونات المقابلة. لذلك لا يملك ديكلوفيناك البوتاسيوم ولا ديكلوفيناك الصوديوم المفتاح نفسه ولا الكتلة نفسها التي للديكلوفيناك الحمضي: حتى الكتلة الأولى تتغير. ولهذا تعرض البطاقة أيضًا **الجزء الفعال**، أي الجزيء المشترك الذي يحمل الأثر.',
      },
      {
        type: 'table',
        headers: ['المادة (SMS)', 'الصيغة الكيميائية', 'الكتلة المولية', 'InChIKey'],
        rows: [
          { cells: ['ديكلوفيناك (الجزء الفعال)', 'C₁₄H₁₁Cl₂NO₂', '296,15 غ/مول', 'DCOPUUMXTXDBNB-UHFFFAOYSA-N'] },
          { cells: ['ديكلوفيناك البوتاسيوم', 'C₁₄H₁₀Cl₂NO₂·K', '334,24 غ/مول', 'KXZOIWWTXOCYKR-UHFFFAOYSA-M'] },
          { cells: ['ديكلوفيناك الصوديوم', 'C₁₄H₁₀Cl₂NO₂·Na', '318,13 غ/مول', 'KPHWPUGNDIVLNH-UHFFFAOYSA-M'] },
          { cells: ['أتورفاستاتين (الجزء الفعال)', 'C₃₃H₃₅FN₂O₅', '558,64 غ/مول', 'XUKUURHRXDUEBC-KAYWLYCHSA-N'] },
          { cells: ['أتورفاستاتين الكالسيوم ثلاثي الهيدرات', '2C₃₃H₃₄FN₂O₅·Ca·3H₂O', '1 209,39 غ/مول', 'SHZPNDRIDUBNMH-NIJVSVLQSA-L'] },
        ],
      },
      {
        type: 'paragraph',
        text: 'انظر إلى الحرف الأخير: **M** لأملاح الديكلوفيناك (فقد الكربوكسيلات بروتونًا لصالح K⁺ أو Na⁺)، و**L** لأتورفاستاتين الكالسيوم (مجموعتا كربوكسيلات مقابل أيون Ca²⁺ واحد). وانظر إلى الكتلة: 1 209,39 غ/مول لجزيئين من الأتورفاستاتين وذرة كالسيوم وثلاث جزيئات ماء. هذا بالضبط ما يفصل جرعة «معبّرًا عنها بالملح» عن جرعة «معبّرًا عنها بالقاعدة».',
      },
      {
        type: 'callout',
        variant: 'info',
        text: 'تمرين صغير: 10 ملغ من الأتورفاستاتين تقابل 10 × 1 209,39 / (2 × 558,64) ≈ 10,8 ملغ من أتورفاستاتين الكالسيوم ثلاثي الهيدرات. البطاقة تعطي الكتلتين المولتين: الحساب في متناول اليد.',
      },
      { type: 'h2', title: '5. كيف رُبطت القائمة الوطنية بمرجع SMS' },
      {
        type: 'paragraph',
        text: 'تكتب القائمة الجزائرية التسميات الدولية بالفرنسية وبأحرف كبيرة، مع اختلافات في الكتابة («PARACETAMOL (SOUS FORME DE PROPACETAMOL CHLORHYDRATE)»، «ACIDE CLAVULANIQUE POTASSIQUE»). أما SMS فيكتبها بالإنجليزية. لذلك يقسّم برنامج كل تسمية إلى مواد، ويوحّد كتابتها (النبرات، ترتيب الكلمات، أسماء الأملاح) ثم يبحث عنها في أسماء SMS. وتشير شارة إلى حالات الربط الأقل يقينًا:',
      },
      {
        type: 'table',
        headers: ['الشارة', 'المعنى', 'مثال'],
        rows: [
          { cells: ['(بدون شارة)', 'مطابق: المادة تطابق اسمًا في SMS (بالإنجليزية أو الفرنسية)، مع اختلاف الكتابة فقط', 'DICLOFENAC POTASSIQUE → Diclofenac potassium'] },
          { cells: ['تقريبي', 'تطابق بعد ترجمة اسم الملح أو اللاحقة، قيد التأكيد', 'PIZOTIFENE (SOUS FORME DE MALEATE) → Pizotifen maleate'] },
          { cells: ['الجزء الفعال', 'الملح أو الإستر غير موجود في SMS: تعرض البطاقة جزأه الفعال', 'CLOPIDOGREL HYDROGENOSULFATE EXPRIME EN CLOPIDOGREL → Clopidogrel'] },
        ],
      },
      {
        type: 'callout',
        variant: 'warning',
        text: 'هذا الربط آلي: هو أداة للقراءة والتعلم، وليس معطى تنظيميًا. ملخص خصائص المنتج وقرار التسجيل هما المرجع.',
      },
      { type: 'h2', title: '6. ماذا نفعل بذلك' },
      {
        type: 'list',
        items: [
          '**المراجعة**: استعراض بنية صنف كامل بتصفح بطاقاته (البيتا لاكتامات وحلقتها، و«البرازولات» وحلقة البنزيميدازول).',
          '**التحقق من جرعة**: مقارنة كتلة الملح بكتلة الجزء الفعال.',
          '**البحث أبعد**: نسخ المفتاح في PubChem أو ChEMBL أو DrugBank أو في محرك بحث، للوصول إلى الخصائص والأهداف والمنشورات.',
          '**التدريس**: الانطلاق من دواء يعرفه الطلبة للحديث عن الكيرالية والأملاح والهيدرات وثابت التفكك pKa.',
        ],
      },
      { type: 'h2', title: 'للتذكّر' },
      {
        type: 'list',
        items: [
          'كل بطاقة تعرض الجزيء: البنية، الصيغة الكيميائية، الكتلة المولية، InChIKey، الجزء الفعال.',
          'الكتلة الأولى من المفتاح: الهيكل؛ الثانية: الكيمياء الفراغية؛ الحرف الأخير: الشحنة.',
          'الملح يغيّر المفتاح والكتلة؛ ويبقى الجزء الفعال نفسه.',
          'المصدر: الوكالة الأوروبية للأدوية، خدمات SPOR لإدارة المواد (SMS)؛ البنى: PubChem.',
        ],
      },
    ],
  },
]
