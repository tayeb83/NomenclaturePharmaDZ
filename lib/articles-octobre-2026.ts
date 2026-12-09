import type { Article } from './articles'

/**
 * Nomenclature d'octobre 2026 : nouveautés, fiche comparative août/octobre, suspensions
 * temporaires et bilan de l'année (versions février → octobre 2026).
 * Chiffres calculés sur les fichiers officiels : une « nouvelle présentation » est une ligne
 * dont ni le n° d'enregistrement ni le triplet marque/dosage/titulaire n'existait dans la
 * version précédente (les simples renouvellements ne comptent pas).
 * Visuels (carrousel Facebook 1080×1350) : public/articles/octobre-2026/.
 */
export const ARTICLE_OCTOBRE_2026_SLUG = 'nomenclature-octobre-2026-nouveautes-bilan'

const IMG = { width: 1080, height: 1350 }

/** Isole un texte latin (marque, DCI, dosage) dans un tableau arabe : sans ça, « 300 MG » s'affiche « MG 300 ». */
const ltr = (t: string) => `\u2066${t}\u2069`

/** Les 27 nouvelles présentations d'octobre (marque, DCI, dosage, titulaire, fabrication). */
const NOUVEAUTES_OCTOBRE: { cells: string[] }[] = [
      { cells: ["ABIRATERONE BIOPHARM", "ACETATE D'ABIRATERONE", "500MG", "BIOPHARM", "Algérie"] },
      { cells: ["ALMEROPENEM", "MEROPENEME TRIHYDRATE EXPRIME EN MEROPENEME", "1G/FL DE PDRE", "IMGSA GROUPE INDUSTRIE PHARMACEUTIQUE", "Algérie"] },
      { cells: ["ARFLEYDA", "PEMBROLIZUMAB", "25 MG/ML", "ORION LAB", "Algérie"] },
      { cells: ["BICNU 100MG", "CARMUSTINE", "100MG", "EMCURE PHARMACEUTICALS LIMITED", "Importé"] },
      { cells: ["CAELYX PEGYLATED LIPOSOMAL", "DOXORUBICINE HYDROCHLORIDE", "2MG/ML", "BAXTER HOLDING B.V", "Importé"] },
      { cells: ["CANDIGARD", "CASPOFUNGINE ACETATE EXPRIME EN CASPOFUNGINE", "50MG", "HIKMA PHARMA ALGERIA", "Algérie"] },
      { cells: ["CANDIGARD", "CASPOFUNGINE ACETATE EXPRIME EN CASPOFUNGINE", "70MG", "HIKMA PHARMA ALGERIA", "Algérie"] },
      { cells: ["DENSIBON", "DENOSUMAB", "60MG/ML", "EL KENDI INDUSTRIE DU MEDICAMENT", "Algérie"] },
      { cells: ["DOLIVEST", "PARACETAMOL", "500MG", "PHARMA INVEST PRODUCTION", "Algérie"] },
      { cells: ["EMTRIMONO", "EMTRICITABINE", "200MG", "LABORATOIRES BEKER", "Algérie"] },
      { cells: ["FEXOFAST", "FEXOFENADINE CHLORHYDRATE", "120MG", "GROUPE SAIDAL", "Algérie"] },
      { cells: ["FEXOFAST", "FEXOFENADINE CHLORHYDRATE", "180MG", "GROUPE SAIDAL", "Algérie"] },
      { cells: ["LEUCITANG", "N-ACETYL- DL- LEUCINE", "500MG", "BIOGALENIC", "Algérie"] },
      { cells: ["MOUNJARO", "TIRZEPATIDE", "10MG/0.6ML", "BIOPHARM", "Importé"] },
      { cells: ["MOUNJARO", "TIRZEPATIDE", "2.5MG/0.6ML", "BIOPHARM", "Importé"] },
      { cells: ["MOUNJARO", "TIRZEPATIDE", "5MG/0.6ML", "BIOPHARM", "Importé"] },
      { cells: ["MOUNJARO", "TIRZEPATIDE", "7.5MG/0.6ML", "BIOPHARM", "Importé"] },
      { cells: ["NOVIR", "TENOFOVIR DISOPROXIL FUMARATE", "300 MG", "LABORATOIRES DE DIAGNOSTIC MAGHREBINS-LDM", "Algérie"] },
      { cells: ["OCRAN", "OCTREOTIDE ACETATE", "0,1MG/ML", "EL KENDI INDUSTRIE DU MEDICAMENT", "Importé"] },
      { cells: ["OCRAN", "OCTREOTIDE ACETATE", "0,1MG/ML", "EL KENDI INDUSTRIE DU MEDICAMENT", "Importé"] },
      { cells: ["OCREVUS", "OCRELIZUMAB", "920MG/23ML", "ROCHE PHARMA (SCHWEIZ) AG", "Importé"] },
      { cells: ["STRENSIQ", "ASFOTASE ALFA", "40MG/ML", "ALEXION EUROPE SAS", "Importé"] },
      { cells: ["TECENTRIQ", "ATEZOLIZUMAB", "125MG/ML", "ROCHE PHARMA (SCHWEIZ) AG", "Importé"] },
      { cells: ["VAXNEUVANCE", "VACCIN PNEUMOCOCCIQUE POLYOSIDIQUE CONJUGUE (15-VALENT, ADSORBE)", "/", "MERCK SHARP &DHOME B.V", "Importé"] },
      { cells: ["XODEMA", "DENOSUMAB", "70MG/ML (120MG/1,7ML)", "EL KENDI INDUSTRIE DU MEDICAMENT", "Algérie"] },
      { cells: ["ZERCEPAC", "TRASTUZUMAB", "150MG", "ALFACARE", "Algérie"] },
      { cells: ["ZERCEPAC", "TRASTUZUMAB", "420MG", "ALFACARE", "Algérie"] }
]

/** Les 87 présentations en suspension temporaire (marque, DCI, dosage, titulaire). */
const SUSPENSIONS: { cells: string[] }[] = [
      { cells: ["ACICLOVIR MYLAN", "ACICLOVIR", "250MG/FL. DE PDRE.", "MYLAN SAS"] },
      { cells: ["AMICINE", "AMIKACINE SOUS FORME DE SULFATE D'AMIKACINE", "500MG/2ML", "MS PHARMA-JORDAN"] },
      { cells: ["LIKACIN", "AMIKACINE SULFATE EXPRIME EN AMIKACINE", "250MG/ML (500MG/2ML)", "ITALIANO BIOCHIMICO FARMACEUTICO LISAPHARMA SPA"] },
      { cells: ["LIKACIN", "AMIKACINE SULFATE EXPRIME EN AMIKACINE", "125MG/ML (250MG/2ML)", "ITALIANO BIOCHIMICO FARMACEUTICO LISAPHARMA SPA"] },
      { cells: ["MIACIN", "AMIKACINE SULFATE EXPRIME EN AMIKACINE", "250MG/ML (500MG/2ML)", "HIKMA PHARMACEUTICALS"] },
      { cells: ["MIACIN", "AMIKACINE SULFATE EXPRIME EN AMIKACINE", "50MG/ML (100MG/2ML)", "HIKMA PHARMACEUTICALS"] },
      { cells: ["HIBOR 2500", "BEMIPARINE SODIQUE", "12 500 UI ANTI XA/ML (OU 2 500UI ANTI XA/0,2ML)", "HIKMA PHARMACEUTICALS"] },
      { cells: ["HIBOR 3500", "BEMIPARINE SODIQUE", "17 500UI ANTI XA/ML", "HIKMA PHARMACEUTICALS"] },
      { cells: ["BENDAMUSTINE HYDROCHLORIDE ACCORD", "BENDAMUSTINE CHLORHYDRATE", "2,5MG/ML (APRES RECONSTITUTION)", "ACCORD HEALTHCARE LIMITED"] },
      { cells: ["RIBOMUSTIN", "BENDAMUSTINE CHLORHYDRATE", "2,5MG/ML (APRES RECONSTITUTION)", "ASTELLAS PHARMA GMBH"] },
      { cells: ["BENTERO 100", "BENDAMUSTINE CHLORHYDRATE MONOHYDRATE EXPERIME EN BENDAMUSTINE CHLORHYDRATE", "100 MG/FL", "HETERO LABS LIMITED"] },
      { cells: ["PHARMATEX", "BENZALKONIUM CHLORURE", "18,9MG", "INNOTECH INTERNATIONAL"] },
      { cells: ["PHARMATEX", "BENZALKONIUM CHLORURE", "1,2%", "INNOTECH INTERNATIONAL"] },
      { cells: ["BUPIVACAINE RAZES", "BUPIVACAINE HYDROCHLORIDE EXPRIME EN BUPIVACAINE HYDROCHLORIDE ANHYDRE", "0,5 % ( 20MG/4ML)", "LES LABORATOIRES FRATER RAZES"] },
      { cells: ["CIMZIA", "CERTOLIZUMAB", "200 MG/ML", "UCB PHARMA SA"] },
      { cells: ["ARTINIBSA 4% AVEC EPINEPHRINE 1: 100.000", "CHLORHYDRATE D'ARTICAINE / TRATRATE D'ADRENALINE", "40MG/0.001MG PAR 1ML", "INIBSA DENTAL. S.L.U."] },
      { cells: ["ORABLOC 1/100000", "CHLORHYDRATE D'ARTICAINE / TRATRATE D'ADRENALINE", "40MG/ML , 0.01MG/ML", "PIERREL SPA"] },
      { cells: ["SEPTANEST ADRENALINE 1/100 000", "CHLORHYDRATE D'ARTICAINE / TRATRATE D'ADRENALINE", "4G/1MG/100ML", "SEPTODONT"] },
      { cells: ["REMIFENTANIL MYLAN", "CHLORHYDRATE DE REMIFENTANIL", "2MG/FLACON", "MYLAN SAS"] },
      { cells: ["REMIFENTANIL MYLAN", "CHLORHYDRATE DE REMIFENTANIL", "5MG/FLACON", "MYLAN SAS"] },
      { cells: ["CYTOPLATIN-10", "CISPLATINE", "0,5MG/ML (OU 10MG/20ML)", "CIPLA LIMITED"] },
      { cells: ["BONEFOS", "CLODRONATE DISODIQUE TETRAHYDRATE", "800MG", "BAYER OY"] },
      { cells: ["CLONA", "CLONAZEPAM", "2MG", "SARL GROUPE SANTE"] },
      { cells: ["NOVATRIL", "CLONAZEPAM", "2MG", "INDUSTRIA FARMACEUTICA NOVA ARGENTIA SPA"] },
      { cells: ["RIVOMED", "CLONAZEPAM", "2MG", "SANAMED"] },
      { cells: ["ARASID 100 - ARASID 500 - ARASID 1000", "CYTARABINE", "100M/ML (500MG/5ML - 1000MG/10ML)", "CHIMIE PHARMACIE COMMERCE MULTIPLE SARL (CPCM)"] },
      { cells: ["CYTABINE", "CYTARABINE", "100M/ML", "BELMEDPREPARATY"] },
      { cells: ["CYTARABINE-BELMED", "CYTARABINE", "1000MG", "BELMEDPREPARATY"] },
      { cells: ["ZECYTE-100", "CYTARABINE", "100MG/ML", "CIPLA LIMITED"] },
      { cells: ["PRADAXA", "DABIGATRAN ETEXILATE MESILATE", "75 MG", "BOEHRINGER INGELHEIM INTERNATIONAL GMBH"] },
      { cells: ["PRADAXA", "DABIGATRAN ETEXILATE MESILATE", "110 MG", "BOEHRINGER INGELHEIM INTERNATIONAL GMBH"] },
      { cells: ["PRADAXA", "DABIGATRAN ETEXILATE MESILATE", "150 MG", "BOEHRINGER INGELHEIM INTERNATIONAL GMBH"] },
      { cells: ["AMASTAN", "DABIGATRAN ETEXILATE MESYLATE", "75MG", "BIOCARE"] },
      { cells: ["AMASTAN", "DABIGATRAN ETEXILATE MESYLATE", "110MG", "BIOCARE"] },
      { cells: ["AMASTAN", "DABIGATRAN ETEXILATE MESYLATE", "150MG", "BIOCARE"] },
      { cells: ["FRAGMINE", "DALTEPARINE SODIQUE", "2 500UI ANTI-XA/0,2ML", "PFIZER HOLDING FRANCE"] },
      { cells: ["FRAGMINE", "DALTEPARINE SODIQUE", "5 000UI ANTI-XA/0,2ML", "PFIZER HOLDING FRANCE"] },
      { cells: ["FRAGMINE", "DALTEPARINE SODIQUE", "7 500 UI ANTI-XA/0,75ML", "PFIZER HOLDING FRANCE"] },
      { cells: ["FRAGMINE", "DALTEPARINE SODIQUE", "10 000UI ANTI-XA/1ML", "PFIZER HOLDING FRANCE"] },
      { cells: ["ARANESP", "DARBEPOETINE ALFA", "25ΜG/ML (10ΜG/0,4ML)", "AMGEN EUROPE B.V."] },
      { cells: ["ARANESP", "DARBEPOETINE ALFA", "40ΜG/ML (20ΜG/0,5ML)", "AMGEN EUROPE B.V."] },
      { cells: ["DERISE 25", "DARBEPOETINE ALFA", "25ΜG/0,42ML", "HETERO LABS LIMITED"] },
      { cells: ["DERISE 40", "DARBEPOETINE ALFA", "40ΜG/0,40ML", "HETERO LABS LIMITED"] },
      { cells: ["KELFER-250", "DEFERIPRONE", "250MG", "CIPLA LIMITED"] },
      { cells: ["KELFER-500", "DEFERIPRONE", "500MG", "CIPLA LIMITED"] },
      { cells: ["POLARAMINE", "DEXCHLORPHENIRAMINE MALEATE", "5MG/ML", "SCHERING PLOUGH"] },
      { cells: ["DIGOXINE", "DIGOXINE", "0,5MG/2ML", "BIOLOGICI ITALIA"] },
      { cells: ["DOCETAX 120", "DOCETAXEL ANHYDRE", "120MG/FL. DE CONC.", "CIPLA LIMITED"] },
      { cells: ["DOPAMINE 200 PIERRE FABRE", "DOPAMINE", "200MG/5ML", "—"] },
      { cells: ["DUROGESIC 12ΜG/HEURE", "FENTANYL", "12ΜG/HEURE", "JANSSEN CILAG S.A."] },
      { cells: ["PECFENT", "FENTANYL", "100MG/PUL", "KYOWA KIRIN HOLDINGGS B.V"] },
      { cells: ["FLUDARA", "FLUDARABINE PHOSPHATE", "50MG/FL. DE PDRE", "GENZYME EUROPE BV"] },
      { cells: ["HALDOL", "HALOPERIDOL", "5MG/ML", "JANSSEN CILAG"] },
      { cells: ["HALOTHANE BP", "HALOTHANE", "100% ( 498 MG/250ML)", "PIRAMAL ENTERPRISES LIMITED"] },
      { cells: ["VOLUVEN 6%", "HYDROXYETHYLAMIDON 130 000/CHLORURE DE SODIUM", "6G/0,9G/100ML", "FRESENIUS KABI"] },
      { cells: ["HOLOXAN", "IFOSFAMIDE", "2G/FL. DE PDRE.", "BAXTER ONCOLOGY GMBH"] },
      { cells: ["AERRANE", "ISOFLURANE", "100ML/100ML - 250ML/250ML", "BAXTER HEALTHCARE COPORATION"] },
      { cells: ["FORENE", "ISOFLURANE", "100ML/100ML", "ABBVIE"] },
      { cells: ["LAMIVIR", "LAMIVUDINE", "10MG/ML", "CIPLA LIMITED"] },
      { cells: ["NOZINAN", "LEVOMEPROMAZINE", "25MG/ML", "RHONE POULENC RORER"] },
      { cells: ["LINCOCINE", "LINCOMYCINE", "600MG/2ML", "PHARMACIA SAS"] },
      { cells: ["LINCOHEM", "LINCOMYCINE", "600MG/2ML", "HEMOFARM"] },
      { cells: ["MEDOGLYCIN", "LINCOMYCINE", "600MG/2ML", "MEDOCHEMIE LTD"] },
      { cells: ["ULTRALINC", "LINCOMYCINE", "600MG", "ARAB PHARMACEUTICAL MANUFACTURING"] },
      { cells: ["SCANDICAINE", "MEPIVACAINE/NORADRENALINE", "0.02", "SEPTODENT"] },
      { cells: ["MILRINONE STRAGEN", "MILRINONE", "10MG/10 ML", "STRAGEN UK LIMITED"] },
      { cells: ["NOVANTRONE", "MITOXANTRONE", "10MG/5ML", "WYETH LEDERLE"] },
      { cells: ["NOVANTRONE", "MITOXANTRONE", "20MG/10ML", "WYETH LEDERLE"] },
      { cells: ["MITOXANTRON EBEWE", "MITOXANTRONE CHLORHYDRATE EXPRIME EN MITOXANTRONE", "2MG/ML (20MG/10ML)", "EBEWE PHARMA GES.M.B.H.NFG KG"] },
      { cells: ["NEVIVIR", "NEVIRAPINE", "200 MG", "HETERO LABS LIMITED"] },
      { cells: ["NONAN", "OLIGOELEMENTS", "", "AGUETTANT"] },
      { cells: ["IPPROTON", "OMEPRAZOLE SODIQUE EXPRIME EN OMEPRAZOLE", "40MG", "MEDIS (LABORATOIRES DES MEDICAMENTS STERILES)"] },
      { cells: ["LOMAC", "OMEPRAZOLE SODIQUE EXPRIME EN OMEPRAZOLE", "40MG", "CIPLA LIMITED"] },
      { cells: ["OPRACIDE", "OMEPRAZOLE SODIQUE EXPRIME EN OMEPRAZOLE", "40MG/FL. DE PDRE.", "HIKMA PHARMA ALGERIA"] },
      { cells: ["RISEK", "OMEPRAZOLE SODIQUE EXPRIME EN OMEPRAZOLE", "40MG/FL. DE PDRE.", "GULF PHARMACEUTICAL INDUSTRIES (JULPHAR)"] },
      { cells: ["PAVULON", "PANCURONIUM BROMURE", "2MG/ML (4MG/2ML)", "ORGANON N.V."] },
      { cells: ["PRANOK", "PROMETHAZINE CHLORHYDRATE EXPRIME EN PROMETHAZINE", "50MG/02ML", "GLOBAL PHARMATECH PRIVATE LIMITED"] },
      { cells: ["RIFAMYCINE CHIBRET", "RIFAMYCINE", "1 000 000 UI/100ML", "THEA"] },
      { cells: ["SALAZOPYRIN EN", "SALAZOSULFAPYRIDINE", "500MG", "PHARMACIA UPJOHN"] },
      { cells: ["SODIUM BICARBONATE", "SODIUM BICARBONATE", "0.084", "RENAUDIN"] },
      { cells: ["SODIUM BICARBONATE", "SODIUM BICARBONATE", "0.084", "RENAUDIN"] },
      { cells: ["TIMONAL", "TIEMONIUM METHYLSULFATE", "5MG/2ML", "GROUPE SAIDAL"] },
      { cells: ["RANCLOVIR", "VALACICLOVIR CHLORHYDRATE", "500 MG", "SUN PHARMACEUTICALS INDUSTRIES LTD"] },
      { cells: ["DEPAKINE", "VALPROATE DE SODIUM", "200MG", "SANOFI SYNTHELABO FRANCE"] },
      { cells: ["ENCORATE", "VALPROATE DE SODIUM", "200MG", "SUN PHARMACEUTICALS INDUSTRIES LTD"] },
      { cells: ["NAVELBINE", "VINORELBINE", "30MG", "PIERRE FABRE MEDICAMENT"] },
      { cells: ["VINORELBIN EBEWE", "VINORELBINE", "10MG/ML (10MG/ML ET 50MG/5ML)", "EBEWE PHARMA GES.M.B.H.NFG.KG"] }
]

export const ARTICLES_OCTOBRE_2026: Article[] = [
  {
    slug: ARTICLE_OCTOBRE_2026_SLUG,
    lang: 'fr',
    audience: 'professionnel',
    title: 'Nomenclature octobre 2026 : Mounjaro, 27 nouveautés, 87 suspensions et le bilan de l’année',
    subtitle: 'Ce qui change par rapport à août, la fiche comparative et les tendances du médicament en Algérie en 2026',
    description:
      'La nomenclature nationale d’octobre 2026 est en ligne : 27 nouvelles présentations dont Mounjaro (tirzépatide), une nouvelle liste de 87 présentations en suspension temporaire, la fiche comparative août/octobre et le bilan de l’année 2026 : 162 nouvelles présentations, 61 % fabriquées en Algérie, l’oncologie en tête.',
    seoTitle: 'Nomenclature médicaments Algérie octobre 2026 : nouveautés, suspensions, bilan 2026',
    seoKeywords: ['nomenclature octobre 2026', 'nouveaux médicaments Algérie', 'Mounjaro Algérie', 'tirzépatide Algérie', 'suspension temporaire médicaments', 'bilan médicaments 2026', 'nomenclature nationale produits pharmaceutiques', 'DwaDZ'],
    date: '2026-12-09',
    readingTime: 7,
    tags: ['Nomenclature', 'Nouveautés', 'Bilan 2026', 'Suspensions', 'Tendances'],
    faq: [
      {
        question: 'Combien de nouveaux médicaments dans la nomenclature d’octobre 2026 ?',
        answer: '27 nouvelles présentations, soit 20 médicaments différents, par rapport à la version d’août 2026. 15 de ces présentations sont fabriquées en Algérie.',
      },
      {
        question: 'Mounjaro est-il enregistré en Algérie ?',
        answer: 'Oui : Mounjaro (tirzépatide), solution injectable en stylo prérempli KwikPen, figure dans la nomenclature d’octobre 2026 en 4 dosages (2,5, 5, 7,5 et 10 mg), avec Biopharm comme titulaire de la décision d’enregistrement. Enregistrement ne veut pas dire disponibilité immédiate en officine.',
      },
      {
        question: 'Que signifie « suspension temporaire » ?',
        answer: 'La nomenclature d’octobre 2026 comporte pour la première fois une liste à part des présentations en suspension temporaire : 87 présentations (73 marques, 50 substances actives). Ce n’est pas un retrait définitif. Vérifiez la fiche du médicament et les communications officielles avant toute décision.',
      },
      {
        question: 'Pourquoi le nombre total de médicaments baisse-t-il ?',
        answer: 'Parce que 55 présentations de la liste d’août sont passées dans la liste des suspensions temporaires, alors que 27 nouvelles présentations sont entrées : 5 425 en août, 5 397 en octobre.',
      },
    ],
    content: [
      {
        type: 'intro',
        text: 'La **nomenclature nationale d’octobre 2026** est intégrée à DwaDZ. Au programme : **27 nouvelles présentations** (dont l’arrivée de **Mounjaro**), une **nouvelle liste de 87 présentations en suspension temporaire**, et un total qui passe de 5 425 à **5 397 présentations**. Voici ce qui change par rapport à août, la fiche comparative à garder sous la main, puis le **bilan de l’année 2026** et ses tendances.',
      },
      { type: 'image', src: '/articles/octobre-2026/visuel-1.webp', ...IMG, alt: 'Nomenclature octobre 2026 : 27 nouvelles présentations, 87 présentations suspendues, 5 397 présentations enregistrées dont 74,8 % fabriquées en Algérie' },

      { type: 'h2', title: 'Les nouveautés d’octobre 2026' },
      {
        type: 'paragraph',
        text: 'L’entrée la plus remarquée est celle de **Mounjaro (tirzépatide)**, en stylo prérempli KwikPen, en 4 dosages de 2,5 à 10 mg, avec **Biopharm** comme titulaire. Octobre confirme aussi la montée des **biothérapies fabriquées en Algérie** : trastuzumab (**Zercepac**, Alfacare), dénosumab (**Densibon** et **Xodema**, El Kendi) et pembrolizumab (**Arfleyda**, Orion Lab).',
      },
      {
        type: 'list',
        items: [
          '**Oncologie** : Ocrevus (ocrélizumab) et Tecentriq (atézolizumab) en **injection sous-cutanée**, Caelyx (doxorubicine liposomale pégylée), BiCNU (carmustine), Abiratérone Biopharm.',
          '**Anti-infectieux** : Candigard (caspofungine, Hikma Pharma Algeria), Almeropenem (méropénème), Novir (ténofovir) et Emtrimono (emtricitabine), le vaccin **Vaxneuvance** (pneumocoque, 15-valent).',
          '**Maladie rare** : Strensiq (asfotase alfa) dans l’hypophosphatasie.',
          '**Au quotidien** : Fexofast (fexofénadine 120 et 180 mg, Saidal), Dolivest (paracétamol 500 mg), Leucitang (acétylleucine).',
        ],
      },
      { type: 'image', src: '/articles/octobre-2026/visuel-2.webp', ...IMG, alt: 'Les nouveautés d’octobre 2026 : Mounjaro, Zercepac, Densibon et Xodema, Ocrevus et Tecentriq sous-cutanés, Vaxneuvance, Strensiq, Candigard' },
      { type: 'h3', title: 'La liste complète des 27 nouvelles présentations' },
      {
        type: 'table',
        headers: ['Marque', 'DCI', 'Dosage', 'Titulaire', 'Fabrication'],
        rows: NOUVEAUTES_OCTOBRE,
      },

      { type: 'h2', title: 'Fiche comparative : août vs octobre 2026' },
      {
        type: 'table',
        headers: ['Indicateur', 'Août 2026', 'Octobre 2026', 'Écart'],
        rows: [
          { cells: ['Présentations enregistrées', '5 425', '5 397', '−28'] },
          { cells: ['Nouvelles présentations', '44', '27', '—'] },
          { cells: ['Part fabriquée en Algérie', '74,2 %', '74,8 %', '+0,6 point'] },
          { cells: ['Substances actives (DCI)', '1 413', '1 395', '−18'] },
          { cells: ['Laboratoires titulaires', '536', '532', '−4'] },
          { cells: ['Biomédicaments (type BIO)', '58', '58', '='] },
          { cells: ['Présentations en suspension temporaire', '—', '87', 'nouvelle liste'] },
        ],
      },
      {
        type: 'callout',
        variant: 'info',
        text: '**Pourquoi le total baisse ?** 55 présentations de la liste d’août sont passées dans la nouvelle liste des suspensions temporaires. Les 27 nouveautés ne compensent pas ces sorties.',
      },
      { type: 'image', src: '/articles/octobre-2026/visuel-3.webp', ...IMG, alt: 'Fiche comparative août contre octobre 2026 : présentations, nouveautés, part fabriquée en Algérie, DCI, laboratoires, biomédicaments, suspensions' },

      { type: 'h2', title: '87 présentations en suspension temporaire' },
      {
        type: 'paragraph',
        text: 'C’est la vraie nouveauté de cette version : une **liste à part des présentations en suspension temporaire**. Elle compte **87 présentations** (73 marques, 50 substances actives), surtout des **formes injectables hospitalières** : cancérologie (17), hématologie (17), infectiologie (13) et anesthésie (11).',
      },
      {
        type: 'list',
        items: [
          '**Héparines de bas poids moléculaire** : Fragmine (daltéparine), Hibor (bémiparine).',
          '**Dabigatran** : Pradaxa et Amastan, en 75, 110 et 150 mg.',
          '**Chimiothérapies injectables** : cytarabine, vinorelbine, bendamustine, mitoxantrone, docétaxel, cisplatine.',
          '**Anesthésie** : anesthésiques dentaires à l’articaïne, halothane, isoflurane, rémifentanil.',
          '**Neurologie et psychiatrie** : Dépakine 200 mg, clonazépam 2 mg, Haldol et Nozinan injectables.',
        ],
      },
      {
        type: 'callout',
        variant: 'warning',
        text: 'Une suspension temporaire n’est pas un retrait définitif. Avant de modifier un traitement, vérifiez la fiche du médicament et les communications officielles, et parlez-en au médecin ou au pharmacien.',
      },
      { type: 'h3', title: 'La liste complète des suspensions temporaires' },
      {
        type: 'table',
        headers: ['Marque', 'DCI', 'Dosage', 'Titulaire'],
        rows: SUSPENSIONS,
      },

      { type: 'h2', title: 'Bilan 2026 : 162 nouvelles présentations en un an' },
      {
        type: 'paragraph',
        text: 'Entre la version de **février** et celle d’**octobre 2026**, **162 nouvelles présentations** (125 médicaments) sont entrées dans la nomenclature : 46 en avril, 45 en juin, 44 en août et 27 en octobre.',
      },
      {
        type: 'table',
        headers: ['Version 2026', 'Présentations', 'Nouvelles', 'Fabriquées en Algérie', 'DCI'],
        rows: [
          { cells: ['Février', '5 298', '—', '74,6 %', '1 388'] },
          { cells: ['Avril', '5 337', '46', '74,6 %', '1 388'] },
          { cells: ['Juin', '5 381', '45', '74,4 %', '1 400'] },
          { cells: ['Août', '5 425', '44', '74,2 %', '1 413'] },
          { cells: ['Octobre', '5 397', '27', '74,8 %', '1 395'] },
        ],
      },
      {
        type: 'list',
        items: [
          '**61 %** des nouvelles présentations de l’année sont **fabriquées en Algérie** (99 sur 162).',
          '**Une sur quatre concerne la cancérologie** (42), devant le métabolisme et le diabète (18) et l’infectiologie (16).',
          '**Laboratoires les plus actifs** : Groupe Saidal (19 nouvelles présentations), Biopharm (9), El Kendi (9), Hikma Pharma Algeria (8), Inpha-Medis (8).',
          '**Types** : 110 génériques, 44 produits de référence et 8 biomédicaments.',
        ],
      },
      { type: 'image', src: '/articles/octobre-2026/visuel-5.webp', ...IMG, alt: 'Bilan 2026 : 162 nouvelles présentations, 46 en avril, 45 en juin, 44 en août, 27 en octobre ; 61 % fabriquées en Algérie' },

      { type: 'h2', title: 'Les tendances 2026' },
      { type: 'h3', title: '1. L’oncologie innovante arrive' },
      {
        type: 'paragraph',
        text: '**Enhertu** (trastuzumab déruxtécan), **Lorbrena** (lorlatinib), **Nubeqa** (darolutamide), **Imdylltra** (tarlatamab), **Koselugo** (sélumétinib) : des molécules récentes entrent dans la nomenclature, et des formes **sous-cutanées** (Ocrevus, Tecentriq) simplifient l’administration.',
      },
      { type: 'h3', title: '2. Les biothérapies se fabriquent en Algérie' },
      {
        type: 'paragraph',
        text: 'Trastuzumab, dénosumab, pembrolizumab, mais aussi un **facteur VIII de coagulation recombinant** (Octofactor, Groupe Saidal) et le **fluorodésoxyglucose (18F-FDG)** pour la TEP (Biopharm) : la production locale ne se limite plus aux formes orales classiques.',
      },
      { type: 'h3', title: '3. Les maladies rares font leur entrée' },
      {
        type: 'paragraph',
        text: '**Oxlumo** (lumasiran, hyperoxalurie primitive), **Bylvay** (odévixibat), **Kanuma** (sébélipase alfa), **Strensiq** (asfotase alfa), **Carbaglu** (acide carglumique) : 2026 marque l’arrivée de traitements de maladies rares.',
      },
      { type: 'h3', title: '4. Métabolisme, cardio-rénal et migraine' },
      {
        type: 'paragraph',
        text: '**Mounjaro** (tirzépatide), **Firialta** (finérénone), **Anoro Ellipta** (uméclidinium/vilantérol) dans la BPCO, **Vydura** (rimégépant) dans la migraine, **Metalyse** (ténectéplase) dans l’infarctus.',
      },
      { type: 'image', src: '/articles/octobre-2026/visuel-6.webp', ...IMG, alt: 'Les tendances 2026 : oncologie innovante, biothérapies fabriquées en Algérie, maladies rares, métabolisme et cardio-rénal' },

      { type: 'h2', title: 'Retrouvez tout sur DwaDZ' },
      {
        type: 'list',
        items: [
          'Chaque médicament de la liste a sa **fiche** : prix, équivalents, RCP. Tapez son nom dans la [recherche](/recherche).',
          'Les **nouveautés** et les **retraits** sont suivis à chaque nouvelle version : [voir les alertes](/alertes).',
          'Partagez cet article ou les visuels à vos collègues : tout est gratuit.',
        ],
      },
      {
        type: 'callout',
        variant: 'tip',
        text: '**Méthode** : chiffres calculés par DwaDZ sur la nomenclature nationale des produits pharmaceutiques à usage humain, versions février à octobre 2026. Une nouvelle présentation est une ligne absente de la version précédente (les renouvellements ne comptent pas). « Fabriquée en Algérie » correspond au statut F de la nomenclature. Information documentaire, qui ne remplace pas l’avis d’un professionnel de santé.',
      },
    ],
  },
  {
    slug: `${ARTICLE_OCTOBRE_2026_SLUG}-ar`,
    lang: 'ar',
    audience: 'professionnel',
    title: 'مدونة أكتوبر 2026: مونجارو، 27 جديدًا، 87 تعليقًا مؤقتًا وحصيلة السنة',
    subtitle: 'ما الذي تغيّر مقارنة بأوت، بطاقة المقارنة وتوجهات الدواء في الجزائر لسنة 2026',
    description:
      'المدونة الوطنية للمواد الصيدلانية لشهر أكتوبر 2026 متاحة: 27 عرضًا صيدلانيًا جديدًا منها مونجارو (تيرزيباتيد)، قائمة جديدة لـ 87 عرضًا في تعليق مؤقت، بطاقة المقارنة بين أوت وأكتوبر وحصيلة سنة 2026: 162 عرضًا جديدًا، 61 % منها مصنّعة في الجزائر، والأورام في الصدارة.',
    seoTitle: 'مدونة الأدوية في الجزائر أكتوبر 2026: الجديد، التعليق المؤقت وحصيلة 2026',
    seoKeywords: ['مدونة الأدوية أكتوبر 2026', 'أدوية جديدة الجزائر', 'مونجارو الجزائر', 'تيرزيباتيد', 'تعليق مؤقت للأدوية', 'حصيلة الأدوية 2026', 'DwaDZ'],
    date: '2026-12-09',
    readingTime: 7,
    tags: ['المدونة', 'الجديد', 'حصيلة 2026', 'التعليق المؤقت', 'التوجهات'],
    faq: [
      {
        question: 'كم عدد الأدوية الجديدة في مدونة أكتوبر 2026؟',
        answer: '27 عرضًا صيدلانيًا جديدًا، أي 20 دواءً مختلفًا، مقارنة بنسخة أوت 2026. 15 من هذه العروض مصنّعة في الجزائر.',
      },
      {
        question: 'هل مونجارو مسجّل في الجزائر؟',
        answer: 'نعم: مونجارو (تيرزيباتيد)، محلول للحقن في قلم معبّأ مسبقًا KwikPen، مُدرج في مدونة أكتوبر 2026 بأربع جرعات (2,5 و5 و7,5 و10 ملغ)، وصاحب مقرر التسجيل هو Biopharm. التسجيل لا يعني توفره الفوري في الصيدليات.',
      },
      {
        question: 'ماذا يعني «التعليق المؤقت»؟',
        answer: 'تتضمن مدونة أكتوبر 2026 لأول مرة قائمة منفصلة للعروض في تعليق مؤقت: 87 عرضًا (73 علامة تجارية، 50 مادة فعالة). هذا ليس سحبًا نهائيًا. تحقّقوا من بطاقة الدواء ومن البلاغات الرسمية قبل أي قرار.',
      },
      {
        question: 'لماذا انخفض العدد الإجمالي للأدوية؟',
        answer: 'لأن 55 عرضًا من قائمة أوت انتقلت إلى قائمة التعليق المؤقت، بينما دخل 27 عرضًا جديدًا: 5425 في أوت مقابل 5397 في أكتوبر.',
      },
    ],
    content: [
      {
        type: 'intro',
        text: '**المدونة الوطنية لشهر أكتوبر 2026** مُدمجة الآن في DwaDZ. أبرز ما فيها: **27 عرضًا صيدلانيًا جديدًا** (منها وصول **مونجارو**)، **قائمة جديدة لـ 87 عرضًا في تعليق مؤقت**، وعدد إجمالي ينتقل من 5425 إلى **5397 عرضًا**. إليكم ما تغيّر مقارنة بأوت، وبطاقة المقارنة التي يُستحسن الاحتفاظ بها، ثم **حصيلة سنة 2026** وتوجهاتها.',
      },
      { type: 'image', src: '/articles/octobre-2026/visuel-ar-1.webp', ...IMG, alt: 'مدونة أكتوبر 2026: 27 عرضًا جديدًا، 87 عرضًا في تعليق مؤقت، 5397 عرضًا مسجّلًا منها 74,8 % مصنّعة في الجزائر' },

      { type: 'h2', title: 'جديد أكتوبر 2026' },
      {
        type: 'paragraph',
        text: 'أبرز الوافدين هو **مونجارو (تيرزيباتيد)** في قلم معبّأ مسبقًا KwikPen، بأربع جرعات من 2,5 إلى 10 ملغ، وصاحب مقرر تسجيله **Biopharm**. ويؤكد أكتوبر أيضًا صعود **العلاجات الحيوية المصنّعة في الجزائر**: تراستوزوماب (**Zercepac**، Alfacare)، دينوسوماب (**Densibon** و**Xodema**، El Kendi) وبيمبروليزوماب (**Arfleyda**، Orion Lab).',
      },
      {
        type: 'list',
        items: [
          '**الأورام**: Ocrevus (أوكريليزوماب) وTecentriq (أتيزوليزوماب) **حقنًا تحت الجلد**، Caelyx (دوكسوروبيسين الليبوزومي المُبَغْيَل)، BiCNU (كارموستين)، Abiratérone Biopharm.',
          '**مضادات العدوى**: Candigard (كاسبوفونجين، Hikma Pharma Algeria)، Almeropenem (ميروبينيم)، Novir (تينوفوفير) وEmtrimono (إمتريسيتابين)، ولقاح **Vaxneuvance** (المكورات الرئوية، 15 تكافؤًا).',
          '**مرض نادر**: Strensiq (أسفوتاز ألفا) في نقص الفوسفاتاز.',
          '**الاستعمال اليومي**: Fexofast (فيكسوفينادين 120 و180 ملغ، Saidal)، Dolivest (باراسيتامول 500 ملغ)، Leucitang (أسيتيل لوسين).',
        ],
      },
      { type: 'image', src: '/articles/octobre-2026/visuel-ar-2.webp', ...IMG, alt: 'جديد أكتوبر 2026: مونجارو، Zercepac، Densibon وXodema، Ocrevus وTecentriq تحت الجلد، Vaxneuvance، Strensiq، Candigard' },
      { type: 'h3', title: 'القائمة الكاملة للعروض الـ27 الجديدة' },
      {
        type: 'table',
        headers: ['العلامة التجارية', 'DCI', 'الجرعة', 'صاحب المقرر', 'التصنيع'],
        rows: NOUVEAUTES_OCTOBRE.map(r => ({ cells: [...r.cells.slice(0, 4).map(ltr), r.cells[4] === 'Algérie' ? 'الجزائر' : 'مستورد'] })),
      },

      { type: 'h2', title: 'بطاقة المقارنة: أوت مقابل أكتوبر 2026' },
      {
        type: 'table',
        headers: ['المؤشر', 'أوت 2026', 'أكتوبر 2026', 'الفرق'],
        rows: [
          { cells: ['العروض المسجّلة', '5425', '5397', '−28'] },
          { cells: ['العروض الجديدة', '44', '27', '—'] },
          { cells: ['الحصة المصنّعة في الجزائر', '74,2 %', '74,8 %', '+0,6 نقطة'] },
          { cells: ['المواد الفعالة (DCI)', '1413', '1395', '−18'] },
          { cells: ['المخابر أصحاب مقررات التسجيل', '536', '532', '−4'] },
          { cells: ['الأدوية الحيوية (BIO)', '58', '58', '='] },
          { cells: ['العروض في تعليق مؤقت', '—', '87', 'قائمة جديدة'] },
        ],
      },
      {
        type: 'callout',
        variant: 'info',
        text: '**لماذا انخفض العدد الإجمالي؟** انتقل 55 عرضًا من قائمة أوت إلى القائمة الجديدة للتعليق المؤقت، ولم تعوّض العروض الـ27 الجديدة هذا الخروج.',
      },
      { type: 'image', src: '/articles/octobre-2026/visuel-ar-3.webp', ...IMG, alt: 'بطاقة المقارنة بين أوت وأكتوبر 2026: العروض، الجديد، الحصة المصنّعة في الجزائر، المواد الفعالة، المخابر، الأدوية الحيوية، التعليق المؤقت' },

      { type: 'h2', title: '87 عرضًا في تعليق مؤقت' },
      {
        type: 'paragraph',
        text: 'هذه هي المستجدة الحقيقية في هذه النسخة: **قائمة منفصلة للعروض في تعليق مؤقت**، تضم **87 عرضًا** (73 علامة تجارية، 50 مادة فعالة)، أغلبها **أشكال قابلة للحقن للاستعمال الاستشفائي**: الأورام (17)، أمراض الدم (17)، الأمراض المعدية (13) والتخدير (11).',
      },
      {
        type: 'list',
        items: [
          '**الهيبارينات منخفضة الوزن الجزيئي**: Fragmine (دالتيبارين)، Hibor (بيميبارين).',
          '**دابيغاتران**: Pradaxa وAmastan، بجرعات 75 و110 و150 ملغ.',
          '**العلاج الكيميائي بالحقن**: سيتارابين، فينوريلبين، بنداموستين، ميتوكسانترون، دوسيتاكسيل، سيسبلاتين.',
          '**التخدير**: مخدرات موضعية لطب الأسنان بالأرتيكائين، هالوثان، إيزوفلوران، ريميفنتانيل.',
          '**الأعصاب والطب العقلي**: Dépakine 200 ملغ، كلونازيبام 2 ملغ، Haldol وNozinan حقنًا.',
        ],
      },
      {
        type: 'callout',
        variant: 'warning',
        text: 'التعليق المؤقت ليس سحبًا نهائيًا. قبل تعديل أي علاج، تحقّقوا من بطاقة الدواء ومن البلاغات الرسمية، واستشيروا الطبيب أو الصيدلي.',
      },
      { type: 'image', src: '/articles/octobre-2026/visuel-ar-4.webp', ...IMG, alt: '87 عرضًا في تعليق مؤقت: الأورام، أمراض الدم، الأمراض المعدية، التخدير' },
      { type: 'h3', title: 'القائمة الكاملة للعروض في تعليق مؤقت' },
      {
        type: 'table',
        headers: ['العلامة التجارية', 'DCI', 'الجرعة', 'صاحب المقرر'],
        rows: SUSPENSIONS.map(r => ({ cells: r.cells.map(ltr) })),
      },

      { type: 'h2', title: 'حصيلة 2026: 162 عرضًا جديدًا في سنة' },
      {
        type: 'paragraph',
        text: 'بين نسخة **فيفري** ونسخة **أكتوبر 2026**، دخل المدونة **162 عرضًا صيدلانيًا جديدًا** (125 دواءً): 46 في أفريل، 45 في جوان، 44 في أوت و27 في أكتوبر.',
      },
      {
        type: 'table',
        headers: ['نسخة 2026', 'العروض', 'الجديدة', 'المصنّعة في الجزائر', 'DCI'],
        rows: [
          { cells: ['فيفري', '5298', '—', '74,6 %', '1388'] },
          { cells: ['أفريل', '5337', '46', '74,6 %', '1388'] },
          { cells: ['جوان', '5381', '45', '74,4 %', '1400'] },
          { cells: ['أوت', '5425', '44', '74,2 %', '1413'] },
          { cells: ['أكتوبر', '5397', '27', '74,8 %', '1395'] },
        ],
      },
      {
        type: 'list',
        items: [
          '**61 %** من العروض الجديدة لهذه السنة **مصنّعة في الجزائر** (99 من 162).',
          '**عرض من كل أربعة يخص الأورام** (42)، يليه الاستقلاب والسكري (18) ثم الأمراض المعدية (16).',
          '**المخابر الأكثر نشاطًا**: مجمع صيدال (19 عرضًا جديدًا)، Biopharm (9)، El Kendi (9)، Hikma Pharma Algeria (8)، Inpha-Medis (8).',
          '**الأنواع**: 110 أدوية جنيسة، 44 دواءً مرجعيًا و8 أدوية حيوية.',
        ],
      },
      { type: 'image', src: '/articles/octobre-2026/visuel-ar-5.webp', ...IMG, alt: 'حصيلة 2026: 162 عرضًا جديدًا، 46 في أفريل، 45 في جوان، 44 في أوت، 27 في أكتوبر؛ 61 % مصنّعة في الجزائر' },

      { type: 'h2', title: 'توجهات 2026' },
      { type: 'h3', title: '1. علاج الأورام المبتكر يصل' },
      {
        type: 'paragraph',
        text: '**Enhertu** (تراستوزوماب ديروكستيكان)، **Lorbrena** (لورلاتينيب)، **Nubeqa** (دارولوتاميد)، **Imdylltra** (تارلاتاماب)، **Koselugo** (سيلوميتينيب): جزيئات حديثة تدخل المدونة، وأشكال **تحت الجلد** (Ocrevus، Tecentriq) تُبسّط طريقة الإعطاء.',
      },
      { type: 'h3', title: '2. العلاجات الحيوية تُصنَّع في الجزائر' },
      {
        type: 'paragraph',
        text: 'تراستوزوماب، دينوسوماب، بيمبروليزوماب، وكذلك **العامل الثامن المؤتلف للتخثر** (Octofactor، مجمع صيدال) و**فلوروديوكسي غلوكوز (FDG-18F)** للتصوير المقطعي بالإصدار البوزيتروني (Biopharm): لم يعد الإنتاج المحلي مقتصرًا على الأشكال الفموية التقليدية.',
      },
      { type: 'h3', title: '3. الأمراض النادرة تدخل المدونة' },
      {
        type: 'paragraph',
        text: '**Oxlumo** (لوماسيران، فرط أوكسالات البول الأولي)، **Bylvay** (أوديفيكسيبات)، **Kanuma** (سيبيليباز ألفا)، **Strensiq** (أسفوتاز ألفا)، **Carbaglu** (حمض الكارغلوميك): 2026 سنة وصول علاجات لأمراض نادرة.',
      },
      { type: 'h3', title: '4. الاستقلاب، القلب والكلى، والشقيقة' },
      {
        type: 'paragraph',
        text: '**Mounjaro** (تيرزيباتيد)، **Firialta** (فينيرينون)، **Anoro Ellipta** (يوميكليدينيوم/فيلانتيرول) في الانسداد الرئوي المزمن، **Vydura** (ريميجيبانت) في الشقيقة، **Metalyse** (تينيكتيبلاز) في احتشاء عضلة القلب.',
      },
      { type: 'image', src: '/articles/octobre-2026/visuel-ar-6.webp', ...IMG, alt: 'توجهات 2026: علاج الأورام المبتكر، العلاجات الحيوية المصنّعة في الجزائر، الأمراض النادرة، الاستقلاب والقلب والكلى' },

      { type: 'h2', title: 'كل شيء على DwaDZ' },
      {
        type: 'list',
        items: [
          'لكل دواء في هذه القوائم **بطاقة**: السعر، البدائل، الملخص الرسمي لخصائص المنتج (RCP). اكتبوا اسمه في [البحث](/recherche).',
          '**الجديد** و**السحب** متابَعان مع كل نسخة جديدة: [التنبيهات](/alertes).',
          'شاركوا هذا المقال أو الصور مع زملائكم: كل شيء مجاني.',
        ],
      },
      {
        type: 'callout',
        variant: 'tip',
        text: '**المنهجية**: أرقام حسبتها DwaDZ انطلاقًا من المدونة الوطنية للمواد الصيدلانية للاستعمال البشري، نسخ فيفري إلى أكتوبر 2026. العرض الجديد هو سطر غير موجود في النسخة السابقة (التجديدات لا تُحتسب). «مصنّع في الجزائر» يوافق الحالة F في المدونة. معلومات توثيقية لا تعوّض رأي مهني الصحة.',
      },
    ],
  },
]
