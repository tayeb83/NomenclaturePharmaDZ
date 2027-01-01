# DwaDZ (PharmaVeille DZ) — Médicaments & pharmacies de garde en Algérie

**DwaDZ… كلش على دوا البلاد** — moteur de recherche indépendant sur la
Nomenclature Nationale des Produits Pharmaceutiques publiée par le Ministère
de l'Industrie Pharmaceutique (MIPH), et annuaire des **pharmacies de garde**
par wilaya et commune. Interface bilingue **français / arabe** (RTL).

## Ce que fait le site

### 🔍 Recherche de médicaments
- **Recherche globale** (`/recherche`) : par nom commercial (DOLIPRANE), DCI
  (PARACETAMOL), laboratoire, forme ou dosage. Tolère les fautes de frappe
  (`amoxiciline` → AMOXICILLINE), l'arabe (`دوليبران` → PARACETAMOL) et
  l'arabizi (3, 7, 9…).
- **Classement** : une saisie « marque » classe d'abord le nom de marque égal, puis celui qui commence
  par la saisie, puis celui dont un mot commence par elle, puis les autres champs. Une saisie « substance »
  (DCI cliquée dans les suggestions, `?mode=dci`, filtre `substance`, ou mot entier d'une DCI) liste
  toutes les présentations de la DCI par ordre alphabétique.
- **ATC en arabe** : `sql/31_atc_label_ar.sql` ajoute `atc_codes.label_ar`, remplie par
  `python scripts/import_atc_ar.py data/atc/ATC_2026_fr_en_ar.xlsx --apply` (sans `--apply` : simulation).
  Sans la migration, le site retombe sur le libellé français.
- **Noms arabisés** (`lib/arabize.ts`) : en interface arabe, les noms s'affichent « باراسيتامول (PARACETAMOL) ».
  Graphies validées dans `WORD_OVERRIDES`, sinon translittération à règles. La recherche en arabe
  (`ماكسيبلاز`) compare les squelettes consonantiques (`foldSkeleton`). Tests : `npm run test:search`.
- **Catalogue complet** (`/medicaments`) : liste paginée et filtrable
  (type, statut fabriqué/importé, année), nouveautés de version, retraits.
- **Fiches détaillées** (`/medicament/...`) : DCI, forme, dosage, labo, pays,
  statut réglementaire, classe ATC, badge 🚨 pour les médicaments critiques.
- **Substitution générique** (`/substitution`), **comparateur**
  (`/comparateur`), **classes thérapeutiques ATC**
  (`/classes-therapeutiques`), **laboratoires** (`/laboratoires`).
- **Alertes & retraits** (`/alertes`, `/retraits`), **veille réglementaire**
  (`/veille`), **médicaments critiques** (`/medicaments-critiques`).

### 🧭 Administration (`/admin`)
- **Tableau de bord** : audience sur 30 jours comparée aux 30 précédents, file « À traiter » avec ancienneté, plannings de garde des
  58 wilayas, complétude des données. Données : `lib/admin-dashboard.ts` ; règles de calcul : `lib/admin-dashboard-core.ts` (`npm run test:admin`).
- **Menu et recherche rapide** (Ctrl K) : une page s'ajoute dans `app/admin/nav.ts`, elle apparaît aux deux endroits.
- L'admin a son propre layout, sans menu public, Bootstrap ni publicité : entre le site et l'admin, utiliser `<a>` et non `<Link>`.

### 🧪 Page d'une substance (`/dci/<dci>`)
- Onglets Essentiel, Médicaments, Interactions, Allergies (`FicheSecurite`, partagé avec la fiche médicament). Calculs : `lib/dci-core.ts` (`npm run test:dci`).
- **RCP** : les faits viennent des seuls RCP de référence déposés pour la substance, portée « substance ». Un RCP de l'ANPP décrit un produit :
  seul son lien s'affiche, car `rcp_faits.portee` vaut « substance » par défaut sans que personne l'ait décidé.
- **Doublon** : si des interactions ANSM existent, le paragraphe « Interactions » de la monographie n'est pas affiché.
- **Associations** : « A/B » garde sa propre page, liée à celles de A et de B (nom exact, sels non rapprochés).
- Un bloc sans donnée le dit (« Non renseigné ») ; title et description n'annoncent prix, indications et interactions que s'ils sont sur la page.

### ⚠️ Interactions médicamenteuses (Thesaurus ANSM)
- Onglet **Interactions** sur chaque fiche, FR et AR : par gravité (contre-indication,
  association déconseillée, précaution d'emploi, « à prendre en compte » replié),
  avec **Risques** et **Conduite à tenir** tels qu'écrits par l'ANSM, la page du PDF et la
  substance (ou la classe) d'où vient l'interaction.
- Le thésaurus raisonne par substance : une fiche affiche les interactions de ses substances
  et de leurs classes. Textes français non reformulés ; l'arabe retombe sur le français
  d'origine tant que la traduction n'est pas faite (`ar_statut` : absent / brouillon / relu).
- Mise en route :
  `psql "$DATABASE_URL" -f sql/29_interactions_ansm.sql`, puis
  `python scripts/extract_ansm_interactions.py data/ansm/<thesaurus>.pdf data/ansm/interactions_fr.json`
  (déjà fait pour la version de septembre 2023) et
  `DATABASE_URL=... python scripts/import_ansm_interactions.py data/ansm/interactions_fr.json --apply`.
- Arabe : les traductions sont dans `data/ansm/interactions_ar.json`, indexées par le texte
  français (une phrase traduite sert à toutes les lignes qui la portent). Application :
  `DATABASE_URL=... python scripts/import_ansm_traductions_ar.py data/ansm/interactions_ar.json --apply`.
  Elles sont publiées en « brouillon » (mention « ترجمة قيد المراجعة ») ; une ligne relue se marque
  `UPDATE interactions_ansm SET ar_statut = 'relu' WHERE …` et n'est plus jamais écrasée.
- Relecture : `python scripts/export_relecture_ar.py` produit `data/ansm/relecture_ar.xlsx` (textes distincts classés par
  nombre d'interactions concernées, onglet « Vocabulaire » pour les termes récurrents). On y met le statut ou une
  correction, puis `python scripts/import_relecture_ar.py data/ansm/relecture_ar.xlsx --apply` et l'import des
  traductions marquent « relu » les interactions dont le risque et la conduite à tenir sont relus.
- Après un import, les fiches se rafraîchissent seules sous 24 h ; pour aller plus vite, session admin
  puis `POST /api/admin/interactions`.
- Contrôle du rapprochement avec votre nomenclature : `DATABASE_URL=... npx tsx scripts/check_ansm_couverture.mts`.
- **Saisie et sourçage depuis l'admin** (`/admin/interactions`) : liste de toutes les interactions (ANSM + saisies), création,
  correction, mécanisme, arabe, et source obligatoire pour une saisie (RCP, article scientifique, étude, site, ANSM, autre :
  titre ou lien, référence précise). « Créer aussi le sens inverse » ajoute la ligne B + A pour qu'elle figure sur les deux fiches.
  Une saisie (origine `manuelle`) n'est jamais écrasée par les imports du thésaurus. Mise en route :
  `psql "$DATABASE_URL" -f sql/40_interactions_admin.sql` (à appliquer **avant** le prochain import du thésaurus).
- Tests : `npm run test:interactions`.

### 🩺 Allergies documentées (Human Disease Ontology)
- Source : l'extraction HDO « allergie × agent déclencheur » (`data/hdo/hdo_allergies_substances.csv`, en anglais), alignée sur la
  substance ou la classe ATC par `python3 -I scripts/build_hdo_alignement.py` ; elle écrit `data/hdo/hdo_allergies_alignement.{csv,xlsx,json}`
  (relecture : onglets Bilan et Anomalies) et les deux fichiers lus par le site, **`lib/allergies-data.ts`** et **`lib/allergies-choix.ts`**
  (générés, ne pas modifier à la main). Pas de migration SQL : la fiche s'appuie sur la DCI, le code ATC déjà en base et ces fichiers.
- Chaque rattachement porte sa relation, comme l'EDQM : `exact` (la substance), `classe` (⊂, codes ATC de la classe), `proche` (≈, à confirmer).
  Seules 51 des 122 allergies HDO visent une substance de médicament ; aliments, métaux et chimie industrielle restent hors périmètre,
  les excipients (lait, œuf…) sont listés mais non évaluables : la nomenclature ne porte pas la composition. Les codes SNOMED CT et UMLS ne sont pas repris.
- **Fiche — sécurité d'emploi** (`components/drug/FicheSecurite.tsx`, branché dans `MedicamentDetail.tsx`) : un **bandeau** sous le titre (compteurs
  d'interactions par gravité, codes HDO des allergies, « Aperçu » qui s'ouvre sur place), des **onglets collants** sous le menu — Essentiel, Interactions,
  Allergies, plus les raccourcis Génériques et RCP — et, sur téléphone, une **barre basse** fixe. Rien n'est retiré du HTML : les panneaux masqués portent
  `hidden`, et l'impression les déplie tous. Les liens `#interactions`, `#allergies`, `#rcp`, `#meme-dci` (y compris depuis l'extérieur ou la colonne de droite)
  ouvrent le bon onglet ; l'onglet choisi s'écrit dans l'URL (`#allergies`). Sans interactions ni allergies, la fiche reste celle d'avant.
  La section « Allergies documentées » (`AllergiesSection.tsx`) a trois niveaux : la substance, ses classes (par l'ATC : l'amoxicilline remonte aux
  pénicillines puis aux bêta-lactamines), les excipients grisés. Le code HDO est devant chaque allergie et mène à sa fiche. Maquettes : `docs/maquettes/fiche-securite.html`.
- **Fiche d'une allergie** : `/allergies/<code>` (définition HDO, agent, rattachement, codes ATC, DCI et présentations concernées, références).
  Hors de l'index tant que les libellés français sont des brouillons.
- **Recherche** : bouton « Allergie connue » (`?allergie=0060520&allergie_mode=signaler|masquer`, aussi sur `/api/search`). Signaler ajoute un
  badge cliquable sur les présentations concernées ; masquer les retire avant le calcul des facettes. Le choix survit à une nouvelle saisie.
- **Pas d'allergie croisée** : seule la substance de l'allergie choisie, ou sa classe déclarée, est visée (`lib/allergies-core.ts`). Information
  tirée de la littérature, ni contre-indication ni avis médical ; l'absence de signalement ne veut pas dire absence de risque.
- Rapprochement : le nom de chaque substance de la DCI est comparé au nom de l'agent par le moteur des RCP (`lib/rcp-match.ts` : accents, sels,
  synonymes) ; une association fixe (co-trimoxazole) exige ses deux composants ; une classe se juge sur le code ATC niveau 5 de la fiche.
  Limite connue : les associations bronchodilatateur + corticoïde (R03AK, R03AL) ne sont pas signalées pour « corticoïdes ».
- Libellés français : brouillons (`Allergie — amoxicilline`), arabe : titres et notices traduits, noms d'allergies en français avec mention.
- **Article d'explication** : `lib/articles-allergies.ts` (FR + AR, « L'option Allergie connue de DwaDZ… », slug `allergie-connue-medicaments-algerie-mode-emploi`
  et `-ar`), avec QCM de révision. Lié depuis le panneau de recherche, la section de la fiche et la page d'une allergie. À garder aligné sur
  `AllergiesSection.tsx`, `SearchClient.tsx` et `lib/allergies-core.ts` ; ses nombres (122 allergies, 51 / 7 / 1 / 60) viennent de l'onglet Bilan du xlsx et
  sont vérifiés par `npm run test:allergies`.
- Tests : `npm run test:allergies`.

### 🔎 Médicaments recherchés (ruptures, besoins)
Les demandes reçues par email sont saisies à la main, puis relayées chaque jour sur Facebook
et sur une page publique **`/demandes`** (FR/AR), tant qu'elles sont actives.

1. Hors du site, vous passez l'email dans un LLM avec le prompt affiché dans `/admin/demandes`
   (bouton « Prompt pour le LLM »). Il rend un tableau JSON sans nom ni contact. **Aucun LLM n'est
   appelé par l'application.**
2. Dans `/admin/demandes`, vous collez le JSON → **Analyser** (aperçu sans écriture : rapprochement
   avec la nomenclature, fusion avec une demande déjà active, entrées écartées) → **Importer**.
3. Le **lieu est facultatif** (wilaya et commune). Les demandes identiques (même médicament, même
   wilaya, ou sans wilaya) s'additionnent au lieu de créer des doublons, et repoussent l'expiration.
4. Une demande reste **active 14 jours** par défaut (`jours` dans le JSON, 60 maximum), prolongeable
   d'un clic. Les actions : *Trouvée*, *+14 j*, *Clore*, urgence, compteur.
5. Le cron `/api/cron/demandes-daily` (05:00 UTC) dépose un brouillon « Médicaments recherchés » dans
   la file Facebook (rubrique `demande`, FR + AR, visuel Casbah). Vous le validez dans `/admin/social`,
   le cron `social-publish` le publie (un post par jour pour ce flux, indépendant des posts thématiques).
   Les urgentes et les nouvelles (moins de 36 h) y figurent toujours ; les autres places tournent d'un
   jour à l'autre. `DEMANDES_AUTO_APPROVE=1` supprime la validation (déconseillé).

**Garde-fous.** Une entrée avec un email ou un téléphone est refusée. Les psychotropes et stupéfiants
sont écartés (liste de noms dans `lib/demandes-core.ts` + colonne `liste` de la nomenclature) : jamais
enregistrés, jamais relayés. La commune et la note privée ne sont jamais publiées. La page publique
précise que DwaDZ met en relation, ne vend rien et ne garantit aucun stock.

**Mise en place :** appliquer `sql/35_demandes_medicaments.sql` ; optionnel :
`NEXT_PUBLIC_FACEBOOK_PAGE_URL` (bouton « Nous écrire sur Facebook » sur `/demandes`).
Tests : `npm run test:demandes`.

### ✅ Vérification rapide, sans compte (`/verifier-ordonnance`, `/verifier-allergie`)
- **Interactions** : 2 à 6 médicaments (marque ou substance), toutes les paires selon le Thesaurus ANSM, substances en double. Le comparateur détaillé
  (`/outils/comparateur-medicaments`) reste réservé aux comptes validés.
- **Allergie** : allergie connue + médicaments → concerné, même classe, non évalué ou rien de signalé. « Même classe » constate une classe HDO commune
  (amoxicilline / ampicilline) sans conclure à une allergie croisée. Une association est jugée sur le code ATC de chacune de ses substances.
- Une donnée absente (substance hors thésaurus, code ATC manquant, erreur) ne s'affiche jamais « rien de signalé ». Règles : `lib/verifier-core.ts`.
- Adresses préremplies : `?m=IBUPROFENE&m=RAMIPRIL`, `?a=0060520&m=AMOXICILLINE`. Accès : accueil, menu, fiches, page Outils.
- **Usage** (`/admin/outils`) : vues, clics, préremplis, vérifications, par provenance et par jour. Compteurs anonymes, sans médicament ni allergie.
  Mise en route : `psql "$DATABASE_URL" -f sql/54_outils_suivi.sql` (sans elle, les outils marchent mais rien n'est compté).
- **Promotion** : annonce en tête de l'accueil (`AnnonceVerifier`, jusqu'au 28/02/2027, puis Google Play reprend la place) et quatre brouillons Facebook
  (`lib/social-promo-outils.ts`), créés par « Promouvoir les outils » dans `/admin/social`, à valider un par un. Provenances « annonce » et « Facebook » dans `/admin/outils`.
- Tests : `npm run test:verifier`.

### 🧭 Recherche guidée (Lab : `/lab/guide`)
- Parcours DCI → voie → forme → dosage → présentations. Moteur et normalisation dans `lib/guide-core.ts`
  (sans base, testable seul), index en mémoire dans `lib/guide.ts`, route `GET /api/lab/guide`.
- **Onglet Lab** (`/lab`) : regroupe les fonctions à l'essai — terminologies, accès à la recherche guidée. **Réservé aux
  sessions admin** (`lib/lab-access.ts`) : l'onglet n'apparaît pas dans la navigation des autres visiteurs, `/lab`,
  `/terminologies` et `/api/terminologies/atc` leur répondent 404. La **recherche guidée est ouverte à tous** : carte sur
  l'accueil, onglet « Guidée » de `/recherche`, page `/lab/guide`, route `GET /api/lab/guide` (limitée en débit).
  Les facettes de `/recherche` et les codes EDQM/UCUM de la fiche sont publics ; le lien vers `/terminologies` n'est
  affiché qu'à l'admin.
- **Facettes dans la recherche** (`/recherche`, `/api/search`) : voie, forme, dosage et origine, calculés côté serveur
  sur un lot de 300 résultats (`lib/recherche-facettes.ts`, `lib/facettes.ts`), pas seulement sur les 30 ou 60 lignes
  affichées. Le compteur d'un groupe ignore son propre choix ; un choix devenu impossible est retiré. Paramètres
  `?voie=…&forme=…&dosage=…&origine=f|i` (identifiants de la recherche guidée) ; réponse : `facettes`, `selection`,
  `ignores`, `total`, `tronque`. Une nouvelle saisie remet les choix à zéro. Les facettes pays, labo, ATC, année et
  substance existantes restent calculées dans le navigateur sur les lignes affichées.
- **`/recherche`** : deux onglets, Recherche et Guidée (`/recherche?onglet=guide`, la page `/lab/guide` reste disponible).
  La recherche avancée n'est plus un onglet : le bouton « Conditions avancées » ouvre, dans la recherche normale, le
  panneau de conditions ET / OU (`?avancee=1` l'ouvre d'emblée) ; les filtres latéraux s'appliquent aux deux. Filtres :
  voie, forme, dosage, origine, puis pays, labo, statut, année, ATC, substance sous « Plus de filtres » — colonne
  latérale sur ordinateur, tiroir sur téléphone, cases à cocher, blocs repliables, choix actifs en pastilles
  (`components/search/FiltresRecherche.tsx`). Dans la recherche guidée, les codes EDQM (forme, voie) et UCUM (dosage)
  sont toujours affichés.
- **Accueil** (`components/search/SearchBox.tsx`) : hero centré, question « Que cherchez-vous ? » et commutateur en pilule à trois modes : Médicament, Recherche guidée, Pharmacie de garde
  (bouton « Près de moi » vers `/garde`, liste des wilayas vers `/pharmacie-de-garde/<wilaya>`, lien vers les communes).
- **Article d'explication** : `lib/articles-guide.ts` (FR + AR, « La recherche guidée de DwaDZ : trouver un médicament en Algérie pas à pas »), lié
  depuis l'accueil de la recherche guidée. À garder aligné sur `GuideClient.tsx` (libellés) et `lib/guide-core.ts` (règles). Les nombres de
  présentations cités (saisie « amoxici ») datent de la rédaction : à rafraîchir si la nomenclature change.
- **Fiche médicament** : à côté de la forme, de la voie, de la méthode d'administration et du dosage, le code EDQM ou
  UCUM (lien vers `/terminologies` pour l'admin seulement, `nofollow`) ; le code ATC renvoie à la classe. Une correction manuelle de
  `forme_edqm_mapping` et une traduction `relu` de `edqm_termes` priment sur le calcul. Sans la migration 39, la fiche
  affiche le calcul du dépôt.
- **Page Terminologies** (`/terminologies`) : formes, voies, méthodes EDQM, unités UCUM et classification ATC (tous
  niveaux, par pages de 100 via `/api/terminologies/atc`), en français, anglais et arabe, avec l'état de relecture de
  l'arabe et le nombre de médicaments par terme. État dans l'URL (`?onglet=ucum&code=mg`).
- Interface « pastilles » (`app/lab/guide/GuideClient.tsx`, FR/AR) : chaque choix devient une pastille qu'on rouvre ou
  retire ; l'état est l'URL, donc un lien se partage. Case « Codes EDQM et UCUM » pour les professionnels.
  Page réservée à l'admin tant que la fonction est à l'essai.
- **Normalisation** : abréviations de forme développées (« COMP. PELL. » → « Comprimé pelliculé ») et libellés proches
  des Standard Terms EDQM, fautes de frappe courantes comprises (« GELLULE », « SUSPENSSION ») ; voie déduite de la
  forme (orale solide, orale liquide, injectable…) ; dosages ramenés aux unités de base (« 0,5G » = « 500 MG »,
  « 1G/FL. DE PDRE. » = « 1 G »), la première écriture faisant foi (« 10MG/ML (50MG/5ML) » = « 10 MG/ML »). Le volume
  d'un dénominateur est gardé : « 40 MG/0,4 ML » ≠ « 80 MG/0,8 ML » (une seringue n'est pas l'autre). DCI composées
  identiques quel que soit l'ordre ou le séparateur. Un nombre seul entre 0 et 1 (« 0,02 ») est un pourcentage converti
  par l'export Excel : il est lu « 2 % » (mention dans l'audit). Une valeur qui contient un mot inconnu n'est jamais
  rapprochée : elle garde son écriture.
- Route : `?q=amox` (première étape : DCI, substance ou marque), puis `?dci=amoxicilline&voie=orale-liquide&…`
  avec les identifiants renvoyés dans `options`. Une étape à valeur unique est remplie d'office (`auto`), un choix
  incompatible est retiré (`ignores`), aucune option ne mène à zéro résultat. Filtres `statut=f|i`, `labo`, `lang=ar`.
- **Terminologies** : chaque forme porte son Standard Term **EDQM** (`lib/edqm.ts`) avec la nature du lien — `exact`,
  `plus-large` (« comprimé pelliculé sécable » → « Comprimé pelliculé ») ou `proche` (à confirmer) ; jamais de code
  sans terme sûr. Les 426 formes et 82 voies (anglais, français) viennent du paquet FHIR CH-Term :
  `npx tsx scripts/build_edqm_terms.mts <dossier package>` régénère `lib/edqm-data.ts`. Les Standard Terms restent la
  propriété de l'EDQM. L'arabe n'existe pas à la source : `lib/edqm-ar.ts` porte nos traductions par code, en brouillon
  tant que le code n'est pas dans `EDQM_AR_RELUS`. Chaque dosage porte ses quantités en **UCUM** (`lib/ucum.ts`,
  `mg`, `mL`, `[iU]`…) : de quoi produire un `Ratio` FHIR.
- **Référentiel en base** (`sql/39_terminologies.sql`) : `edqm_termes` (426 formes, 82 voies, 19 méthodes
  d'administration ; anglais, français, arabe avec `ar_statut`), `ucum_unites`, `forme_edqm_mapping` (écriture de forme
  → terme EDQM, comme `dci_atc_mapping`) et `medicament_terminologie` (par fiche : forme, voies et méthode EDQM, unités
  UCUM du dosage). Vue de consultation : `v_medicament_terminologie`.
  `DATABASE_URL=... npx tsx scripts/sync_terminologies.mts --apply` (sans `--apply` : simulation) ; un import de
  nomenclature depuis l'admin relance la synchronisation. Une ligne de `forme_edqm_mapping` passée en
  `source = 'manual'` et une traduction passée en `ar_statut = 'relu'` ne sont jamais écrasées. Les voies écrites dans
  la forme (« IV/IM », « S/C ») sont reconnues ; « injectable » sans précision n'en reçoit aucune. La méthode
  d'administration est déduite par nos règles, à valider.
- Audit à relire après chaque import : `DATABASE_URL=... npx tsx scripts/audit_guide_normalisation.mts` produit
  `data/guide/audit_normalisation.xlsx` (formes et dosages non reconnus, regroupements, DCI fusionnées, codes EDQM et
  UCUM, feuille « Anomalies » des corrections à proposer sur la nomenclature, feuille de relecture de l'arabe).
  Les mots manquants s'ajoutent au vocabulaire `MOTS_FORME`. Tests : `npm run test:guide`.

### 🧬 Ontologie produit (Lab : `/lab/ontologie`)
- La nomenclature rangée en concepts de médicament, sur le modèle des niveaux PhPID d'ISO IDMP (équivalents
  RxNorm, dm+d, SNOMED CT) : **C** contient la substance → **N1** substance(s) → **N2** + dosage → **N3** + forme
  → **N4** + dosage + forme → spécialité. Un N4 a deux parents (son N2 et son N3) ; une association « A + B » est
  rangée sous « contient A » et « contient B ».
- Regroupements : « 1 G » = « 1000 MG », « 250 MG/5 ML » = « 50 MG/ML », « A/B » = « A + B », formes EDQM.
  Dosage ou forme non reconnus : nœud gardé et marqué « à relire » (case « À relire » de la page).
- **Ne touche pas la recherche** : calcul en mémoire (`lib/ontologie-core.ts`, sans base, testable seul ;
  `lib/ontologie.ts` pour le cache), lecture seule de `enregistrements`, aucune table, aucune migration.
  Recalculé après chaque import (`invaliderOntologie()` dans la route d'upload), sinon toutes les 6 h.
- Réservé au Lab (session admin, 404 sinon, hors index) : page `/lab/ontologie`, route `GET /api/lab/ontologie`
  (`?q=`, `?id=`, `?relire=1`, `?export=ttl|json`).
- Identifiants (`N4-bd3b372713`) : empreintes de la clé canonique, stables d'un import à l'autre tant que la
  composition ne change pas ; **provisoires**, ce ne sont pas des PhPID officiels.
- Export hors site : `DATABASE_URL=... node scripts/ontologie_produit.mts --db --out data/ontologie`.
  Maquettes des étapes suivantes (bloc sur la fiche, onglet de la page substance) : `docs/maquettes/ontologie-produit.html`.
- Tests : `npm run test:ontologie`.

### 🕸️ Graphe de connaissances (recherche)
- `scripts/kg_export.py` exporte la nomenclature en **RDF/Turtle** (spécialités, substances, ATC en SKOS fr/en/ar,
  laboratoires, pays, retraits, interactions ANSM réifiées) et calcule des **indicateurs** (dépendance à
  l'importation, concentration par classe ATC avec indice HHI, redondance, centralité des interactions,
  substances retirées encore enregistrées).
- Les textes du thésaurus ANSM (risque, conduite à tenir) ne sont pas exportés : seules les relations et la gravité le sont.
- `DATABASE_URL=... python scripts/kg_export.py --db --out data/kg` (vraie base) ou
  `python scripts/kg_export.py --json scripts/fixtures/nomenclature_synthetique.json --out data/kg` (test, chiffres fictifs).
- Tests : `python3 -m unittest scripts.tests.test_kg_export`.

### ✍️ Articles publiés depuis l'admin (`/admin/articles`, FR / AR)
- Les articles historiques restent dans `lib/articles*.ts` ; ceux de la base (`sql/41_articles_admin.sql`) s'y ajoutent :
  liste `/articles`, page de l'article, sitemap, visuel de partage 1200×630 (avec l'image de couverture), lien « version arabe / française ».
- Un article = une langue (`fr` ou `ar`) ; on relie les deux versions avec « Version dans l'autre langue ». Brouillon ou publié ;
  un brouillon s'ouvre en aperçu pour l'administrateur connecté, jamais pour le public.
- Texte en Markdown simple (`##`, listes, `> [!warning]`, tableaux, images https). Aide intégrée au formulaire.
- **Import depuis une autre source** : adresse d'une page web (titre, résumé, image, langue et texte récupérés ; adresses internes refusées)
  ou fichier `.md` / `.txt` / `.html`. La source d'origine (nom + lien) s'affiche sous l'article ; respectez les droits du texte repris.
- Facebook : bloc de partage (Facebook, X, WhatsApp, copie du texte et des hashtags) sous chaque article publié, et bouton
  « Publier sur Facebook » dans l'admin (`FACEBOOK_PAGE_ID` + `FACEBOOK_PAGE_ACCESS_TOKEN`).
- Image de couverture : envoi (`BLOB_READ_WRITE_TOKEN`) ou adresse https. Tests : `npm run test:articles`.
- Mise en route : `psql "$DATABASE_URL" -f sql/41_articles_admin.sql`.

- **Article d'explication** : `lib/articles-cim11.ts` (FR + AR, indications du RCP et codes CIM-11). Visuels dans `public/articles/cim11/`.
- Langue d'une page : `langueDuChemin` (`lib/i18n.ts`) ; un article arabe a un slug terminé par `-ar`.

### 🔎 Recherche libre et suivi (`sql/52_recherches_suivi.sql`)

- Moteur : `lib/moteur-recherche.ts`, nomenclature gardée en mémoire (`lib/recherche-index.ts`). Une recherche décevante s'ajoute à `tests/search/temoins.test.ts`.
- Une DCI de la classification ATC (`atc_codes`) absente de la nomenclature n'est jamais « corrigée » vers une autre substance (`valaciclovir` ≠ `valganciclovir`) ; les marques dans ce cas s'ajoutent à `MARQUES_ABSENTES`. Synonymes de décembre 2026 : `sql/55_synonymes_recherches_decembre.sql`.
- `/admin/recherches` : termes sans résultat, fautes corrigées, dosages ou formes absents ; ajout de synonymes (`search_synonyms`). Site seulement, aucun identifiant de visiteur, purge à 12 mois (30 jours pour un terme saisi une fois).
- Mise en route : `psql "$DATABASE_URL" -f sql/52_recherches_suivi.sql`. Tests : `npm run test:search` (partie base : `TEST_DATABASE_URL`).

### 📈 Agent SEO (`/admin/seo`, `sql/53_seo_agent.sql`)

- **Ce qu'il fait** : chaque mardi (`/api/cron/seo-weekly`), il relève 28 jours de performances Google, choisit jusqu'à 10 pages (peu cliquées pour leur
  rang, ou entre le 5e et le 20e rang) et Claude propose un titre, une description et un conseil de lien ou de contenu. Règles : `lib/seo-core.ts`.
- **Toujours une proposition** : chaque carte est préremplie par un modèle (`lib/seo-modele.ts`), puis par Claude, qui lit aussi les sections et tableaux de la page.
- **Rien n'est en ligne sans accord.** « Mettre en ligne » écrit dans `seo_textes`, que les pages lisent par `avecTexteSeo()` (fiches FR/AR, DCI, marque,
  substitution, classe, laboratoire, forme). « Annuler » rend le texte automatique. Les autres pages (articles, gardes…) se corrigent à la main.
- **Garde-fous** : un chiffre ou une promesse (prix, notice, indications…) absents de la page actuelle font écarter la proposition ; un montant est toujours
  refusé, `{prix}` étant remplacé par le PPA du jour à l'affichage.
- **Suivi** : avant / après, sur le dernier relevé commencé après la décision (un mois environ). Une page traitée repose 60 jours.
- **Sans l'API Google** : import de l'export Search Console (`.xlsx` ou `Pages.csv`) dans la page.
- Mise en route : `psql "$DATABASE_URL" -f sql/53_seo_agent.sql` ; `ANTHROPIC_API_KEY` pour la rédaction. Relevé automatique : créer un compte de service
  Google Cloud, activer l'API « Google Search Console », ajouter l'adresse du compte comme utilisateur (accès restreint) de la propriété, puis définir
  `GSC_SERVICE_ACCOUNT_JSON` et `GSC_SITE_URL`. Tests : `npm run test:seo` (partie base : `TEST_DATABASE_URL`).

### 💬 Messages des visiteurs (`sql/51_avis.sql`)
- Accès : menu du haut, encadré avant le pied de page (`AvisAcces.tsx`) et bouton « Votre avis » au bord de l'écran (`components/avis/`, toutes les pages sauf l'admin ; dans la barre du bas sur les fiches en mobile) et page `/contact` :
  idée, erreur, critique ou autre, e-mail facultatif, page et titre de la fiche joints. Lecture dans `/admin/avis`, compteur dans le menu et le tableau de bord.
- Protection : champ piège, même origine, 10 envois par heure et par IP (IP jamais enregistrée). Effacement après 12 mois (cron `training-purge`).
- Mise en route : `psql "$DATABASE_URL" -f sql/51_avis.sql`. Tests : `npm run test:avis`.

### 📰 Partage d'un article
- `visuelPartage` (facultatif) : PNG 1200×630 déjà prêt sous `/public`, servi en `og:image` à la place du visuel calculé.
- Barre de partage en bas de chaque article (`components/drug/ShareBar.tsx`, `lib/article-share.ts`) : Facebook, X, WhatsApp, copier le lien, **copier le texte**,
  partage natif du téléphone, et « Suivre la page » (Facebook). Les hashtags viennent de `#DwaDZ #Pharmacie #Algérie` (`#DwaDZ #صيدلة #الجزائر` en arabe)
  puis des étiquettes de l'article, 6 au plus.
- Limites de Facebook : un lien de partage ignore le texte et n'accepte qu'**un** hashtag (le premier, `#DwaDZ`). X et WhatsApp reprennent message et
  hashtags ; WhatsApp ajoute l'invitation à suivre la page. « Copier le texte » donne le message complet (titre, lien, hashtags, adresse de la page
  Facebook) à coller dans la publication. Une mention `@page` ne peut pas être préremplie par un lien : l'adresse de la page, ajoutée au texte, devient
  cliquable sur Facebook.
- **Image de partage** : chaque article a son visuel 1200×630 (`/partage/article/<slug>`, `lib/article-share-image.tsx`, style Casbah : titre, sous-titre,
  étiquettes) déclaré en `og:image` et `twitter:image`. Un article peut ajouter une vignette (champ `image` = PNG sous `assets/articles/`) ; c'est le cas des
  articles sur les graphes. Après un changement, forcer Facebook à relire la page : `developers.facebook.com/tools/debug/` → « Scrape Again ».
- Tests : `node --test tests/partage/*.test.ts`.

### 🕸️ Graphes dans le site (`/graphe`, démos gratuites + explorateur payant)
- **Démos** (`/graphe/demo/<id>`) : ouvertes à tous, sans compte, plafonnées à 8 nœuds par type, rafraîchies une fois par jour.
  Elles sont regroupées par **cas d'usage** (interactions, importation, concentration du marché, retraits) dans
  `lib/graphe/demos.ts` : **pour ajouter une démo, ajouter une entrée dans `demos` du cas d'usage voulu** (substance ou
  classe ATC, couches affichées au départ, textes FR et AR). Elle apparaît seule dans `/graphe`, dans sa page et dans le sitemap.
- **Définitions** (une seule fois, dans `lib/graphe/data.ts`) : l'unité est l'**enregistrement** (une ligne de `enregistrements`) ; production locale =
  `statut` « F » comme le comparateur du marché (pays = Algérie seulement si le statut manque) ; part de marché d'un laboratoire = ses
  enregistrements / ceux de la classe ; HHI = somme des carrés des parts en % (< 1 500 peu concentré, > 2 500 très concentré).
  Dans la vue concentration, la taille d'un nœud et son pourcentage donnent la part, l'anneau doré marque la plus grande part, et les cinq
  chiffres clés donnent HHI, plus grande part et part des trois premiers. Une démo qui écrit « AMIODARONE » retrouve « AMIODARONE CHLORHYDRATE »
  si c'est la DCI de la nomenclature.
- **Requêtes de l'explorateur** : une vue (substance, classe ATC ou laboratoire) + un laboratoire facultatif, puis « Lancer la requête ».
  Substance + laboratoire ne garde que les enregistrements de ce laboratoire pour cette substance (les interactions restent celles de la substance) ;
  classe + laboratoire (mode importation) montre ce que ce laboratoire couvre dans la classe ; laboratoire seul montre ses substances, classes ATC,
  marques, pays d'origine et retraits. Le laboratoire se saisit en partie : « saidal » retrouve « GROUPE SAIDAL » (le plus riche en enregistrements).
- **Médicaments (marques) dans les graphes** : nœuds orange reliés à leur substance (3 par substance en démo, 6 pour un abonné, jusqu'à 30 dans la vue
  d'une seule substance), détail = présentations et laboratoires, lien vers `/marque/<slug>`. Couche « Médicaments » activable comme les autres.
- **Article d'explication** : `lib/articles-graphes.ts` (FR + AR, « Graphes de connaissances du médicament en Algérie : cas d'usage et comment y accéder »),
  lié depuis `/graphe` et depuis l'offre. À garder aligné sur `lib/graphe/demos.ts`.
- **Captures dans les articles** : 4 images (`public/articles/graphes/*.png`) insérées par des sections `type: 'image'` (src, alt, légende, dimensions) dans
  `lib/articles-graphes.ts`. Elles ont été produites sur la base de test : leur légende dit « données fictives ». Pour les refaire sur le site réel :
  `BASE_URL=https://www.dzair-pharma.net node scripts/capture_graphes.mjs` (playwright requis), puis retirer la mention « données fictives » des légendes.
- **Déplacer les nœuds** : glisser-déposer (souris ou doigt) ou flèches du clavier (Maj = grand pas) ; les liens et les étiquettes suivent,
  « Réinitialiser la disposition » remet l'étoile. Le survol n'ouvre jamais de page : il faut cliquer une première fois, puis une seconde.
- **Contrôle des démos** : `/admin/graphe` → « Vérifier les démos » construit chaque démo sur la vraie base et signale substance introuvable,
  classe vide, aucun retrait, aucune interaction, etc.
- **Nœuds cliquables** : substance → `/dci/…`, laboratoire → `/laboratoire/…`, classe ATC → `/classes-therapeutiques/…`, retrait → `/retraits/<année>`,
  partenaire d'interaction présent dans la nomenclature → sa fiche DCI. Un nœud marqué ↗ s'ouvre par un second clic ou par le lien du panneau de détail.
- **Explorateur** (`/graphe/explorer`, payant) : n'importe quelle substance ou classe ATC (mode importation ou concentration),
  30 nœuds par type, filtres par couche, « Explorer ce nœud » (recentre le graphe), export CSV des liens et **fiche PDF d'une substance**
  (`/api/graphe/pdf?substance=…` : chiffres clés, graphe, laboratoires, interactions par gravité sans les textes ANSM, retraits ; en français).
  API : `/api/graphe/explorer` et `/api/graphe/pdf` (401 sans connexion, 403 sans abonnement).
- **Abonnement sur devis** : pas de formulaire ni de paiement en ligne. L'offre (`/graphe`, bloc « Explorateur complet ») et l'article proposent un
  bouton « Demander un devis par e-mail » (`mailto:` prérempli : cas d'usage, substances ou laboratoires, utilisateurs, durée) ; vous répondez par un devis.
  Une fois le devis accepté et le règlement reçu : **Admin → Abonnements → Graphes & PDF** (`/admin/graphe`, propriétaire et administrateurs) pour activer ou
  renouveler (date de fin, moyen de règlement CCP / PayPal / autre, référence, montant), prévenir l'abonné par e-mail, suspendre, réactiver ou supprimer.
  L'abonné se connecte avec le lien e-mail de Training (même compte). L'équipe (propriétaire, `ADMIN_EMAILS`, comptes admin) y accède d'office.
- **Prix et adresse de contact** (variables publiques lues au build, `lib/graphe/offre.ts`) : `NEXT_PUBLIC_GRAPHE_PRIX_FR` (ex. « À partir de 6 000 DZD par an »),
  `NEXT_PUBLIC_GRAPHE_PRIX_AR` (à défaut, le texte français), `NEXT_PUBLIC_GRAPHE_CONTACT_EMAIL` (défaut : l'adresse du site). Sans prix, l'offre et l'article
  disent « sur devis ».
- À activer : `psql "$DATABASE_URL" -f sql/36_graphe.sql` (après `sql/13`, `23`). Sans cette migration, les démos fonctionnent
  et l'explorateur reste fermé.
- Tests : `npm run test:graphe`.

### 🔗 Partage d'une fiche (Facebook, X, WhatsApp)
- Barre de partage en haut de chaque fiche (FR/AR) : Facebook, X, WhatsApp, copie du lien et partage natif du téléphone.
  Le message est prêt à poster (nom, substance, forme, dosage, laboratoire).
- Aperçu « parlant » : `/partage/medicament/<source>/<id>` (`?lang=ar`) génère un visuel 1200×630 au style Casbah
  (nom, substance, présentation, laboratoire, prix, nombre d'interactions). Il est servi hors `/api` exprès :
  le middleware n'admet les robots d'aperçu (facebookexternalhit, Twitterbot, WhatsApp…) que sur les pages.
- Tests : `node --test tests/partage/`.

### ⚖️ Comparateur de deux médicaments (Outils, accès limité)
- `/outils/comparateur-medicaments` : chaque côté est un **nom de marque ou une substance**. Deux marques : fiches côte à côte
  (substance, forme, dosage, laboratoire, prix, ATC). Dans tous les cas : interactions du Thesaurus ANSM **entre les deux**,
  dans les deux sens, avec les mêmes niveaux repliables.
- Outil pédagogique : chaque carte d'interaction montre **quelle substance de chaque médicament est en jeu** (les autres
  substances d'une association sont atténuées), si le rapprochement est substance ↔ substance, substance ↔ classe ou
  classe ↔ classe, et une phrase d'explication. Un bloc « Comprendre l'interaction » détaille les substances et classes de
  chaque côté, une matrice substance par substance (associations) et la définition des quatre gravités.
  Logique dans `lib/interactions-core.ts` (`composantsDeDci`, `interactionsVisantDetail`, `matriceSubstances`).
- Un seul côté choisi : le panneau « Ce qui interagit avec … » liste tous les partenaires du thésaurus (par gravité, filtrables),
  et permet de choisir l'autre côté en un clic : une substance, ou une marque de la nomenclature qui la contient ;
  une classe se déplie en ses substances. API : `/api/outils/comparateur-medicaments/partenaires` et `/substances`.
- Références envoyées aux API : `enregistrement:12` (marque) ou `dci:AMIODARONE` (substance).
- Accès limité comme Training : demande d'accès par e-mail, validation à la main dans `/admin/training`
  (colonne Source : « Comparateur »), lien de connexion à usage unique envoyé par e-mail. Un seul compte pour les deux.
- À activer : `psql "$DATABASE_URL" -f sql/30_acces_origine.sql` (après `sql/23`, `24`, `25`).
  Sans cette migration la demande Training continue de marcher ; la demande du comparateur la requiert.

### 📊 NAQESS — accès aux médicaments (participatif)
- Sous chaque fiche : le visiteur signale anonymement « introuvable » / « prix
  inattendu » / « trouvé », sa wilaya et le nombre de pharmacies consultées
  (prévisualisation avant envoi). Aucune donnée personnelle ; hash d'IP salé
  pour dédoublonner (24 h) et limiter les abus.
- `/admin/acces` : tendances période × wilaya × médicament, export CSV.
  Signalements (déclarations) et consultations (clics de recherche, national)
  sont des colonnes distinctes ; « fiable » = au moins 3 déclarants distincts.
- À activer avec `psql "$DATABASE_URL" -f sql/21_acces_signalements.sql`.

### 🌙 Pharmacies de garde
- `/pharmacie-de-garde` : plannings de garde officiels par **wilaya puis
  commune**, avec vues « Maintenant », « Cette nuit », « Vendredi » et
  « Vue du mois ».
- Tri par distance et carte si l'utilisateur autorise la géolocalisation ;
  téléphone cliquable et itinéraire Google Maps.
- Version arabe indexable sur `/ar/pharmacie-de-garde`.
- Crowdsourcing : confirmation d'ouverture, signalement d'erreur,
  revendication de fiche par le pharmacien.
- Annuaire général : `/pharmacies` (voir ci-dessous).

### 📒 Annuaire des pharmacies
- **Pages par zone**, FR et AR, avec un titre qui suit la zone :
  `/pharmacies` → « Annuaire des pharmacies d'Algérie », `/pharmacies/saida`
  → « … de Saïda », `/pharmacies/mascara/maoussa` → « … de Maoussa (Mascara) »
  (`/ar/pharmacies/…` pour la version arabe). Les titres se corrigent en admin
  (table `annuaire_places`).
- **Fiche par pharmacie** : `/pharmacie/<id>-<slug>`. Lien stable : seul l'`id`
  compte, un slug absent ou périmé est redirigé (308) vers l'adresse canonique.
  Version arabe : `/ar/pharmacie/<id>-<slug>`.
- **Recherche** par nom, quartier, commune ; filtres « ouvertes maintenant »,
  « de garde », « vérifiées », « près de moi ». Les filtres sont dans l'URL
  (`?q=…&garde=1`), donc partageables.
- **Statut** : de garde (planning DSP) > jour de repos > horaires de la fiche >
  10h–19h par défaut. Calculé à l'heure du visiteur (Algérie = UTC+1).
- **Numéros** : toujours en chiffres occidentaux et isolés en LTR, même dans
  une page arabe ; les saisies en chiffres arabo-indiens sont normalisées.
- **Admin** (`/admin/garde`) : par pharmacie, badge « Vérifiée », horaires, jours
  de repos, mobile, masquage ; par zone, titre de l'annuaire. À activer avec
  `psql "$DATABASE_URL" -f sql/17_annuaire.sql` (l'annuaire fonctionne aussi
  sans, avec les valeurs par défaut).

### 🗂️ Spécialités (dentisterie, …)
- `/specialites` et `/specialites/<slug>` : une spécialité regroupe des **classes
  ATC** (ou des substances isolées) pour retrouver vite « les médicaments du
  dentiste ». Chaque classe renvoie vers `/classes-therapeutiques/<code>`.
- **Aucune donnée médicale n'est saisie** : seuls le titre, la présentation
  (FR/AR) et la liste de codes sont éditables ; les compteurs (substances,
  fiches) sont calculés à partir de la nomenclature. La page rappelle que c'est
  un repère de navigation, pas une recommandation de prescription.
- **Admin** (`/admin/specialites`) : créer une spécialité, éditer titre et
  présentation FR/AR, **ajouter ou retirer une classe ATC ou une substance**
  (avec suggestions ; un code ou une DCI inexistants sont refusés) et saisir le
  libellé arabe de chaque classe (la table ATC n'existe qu'en FR/EN).
- À activer avec `psql "$DATABASE_URL" -f sql/28_specialites.sql`. Sans la
  migration, le site sert une Dentisterie par défaut en lecture seule.
- `sql/32_specialites_medicales.sql` (après la 28) ajoute 17 spécialités
  (cardiologie, diabétologie, pneumologie, gastro-entérologie, infectiologie,
  neurologie, psychiatrie, rhumatologie, dermatologie, ophtalmologie, ORL,
  gynécologie, urologie-néphrologie, oncologie, hématologie, anesthésie-réanimation,
  imagerie) définies par leurs classes ATC ; idempotent, n'écrase pas l'admin.

### ⬅️ Bouton « Retour »
`components/layout/BackBar.tsx` + `lib/nav-history.ts` : l'historique des pages
vues **sur le site** est gardé dans l'onglet (sessionStorage). « Retour » revient
à la page précédente du site, ou à la page parente logique (fiche → recherche,
commune → wilaya) quand le visiteur arrive de Google ou de Facebook : il ne quitte
plus DwaDZ. `BackButton` utilise la même logique.

### 📲 Application web (PWA)
Le site s'installe comme une application (bannière « Installer DwaDZ », ou
« Ajouter à l'écran d'accueil ») et fonctionne hors-ligne. Guide
d'installation et documentation complète des pages : **`/help`**
(section « Installer l'application » : `/help#application`).

## Sécurité & anti-scraping

- **Secrets** : aucun secret dans le repo — copier `env.local.example` vers
  `.env.local` (jamais committé). En production, définir les variables dans
  Vercel. `ADMIN_PASSWORD` et `ADMIN_SESSION_SECRET` doivent être longs et
  aléatoires (`openssl rand -hex 32`).
- **Headers** (`vercel.json`) : HSTS, `X-Frame-Options: DENY`,
  `X-Content-Type-Options`, `Permissions-Policy`, `Referrer-Policy` ;
  CORS ouvert uniquement sur les endpoints de l'app mobile
  (`/api/actualites`, `/api/push/register`).
- **Anti-bots** (`middleware.ts`) : blocage par User-Agent des bots
  d'entraînement IA (GPTBot, CCBot, ClaudeBot…), aspirateurs SEO
  (Semrush, Ahrefs, MJ12…) et clients HTTP génériques (curl, wget,
  python-requests, Scrapy…) ; `robots.txt` les interdit aussi et exclut
  `/api/` de l'indexation. Les moteurs de recherche légitimes (Googlebot,
  Bingbot) restent autorisés sur les pages.
- **Rate limiting** : middleware edge (90 req/min sur les API, 300 pages/min
  par IP+UA) + limites dédiées sur le login admin (5 tentatives / 15 min)
  et la newsletter. Pour un rate limiting distribué plus strict, activer le
  pare-feu Vercel (WAF) en complément.

## Indexation (règles à ne pas casser)

Le catalogue représente ~11 000 URLs de fiches (FR + AR) pour un site sans
grande autorité : Google n'explore qu'une fraction de ce volume à chaque
passage. Tout ce qui gaspille ce budget se paye en pages « Détectée,
actuellement non indexée ». D'où les invariants suivants.

- **Un seul chemin par fiche.** L'URL canonique porte le segment descriptif
  (`/medicament/enregistrement/1020/molsidomine-beker-2mg-comprime-secable`).
  Tout lien interne passe par `medicamentPath()` — **jamais**
  `` `/medicament/${source}/${id}` `` écrit à la main : l'URL nue déclenche
  une redirection, et faire explorer 11 000 redirections revient à diviser
  par deux le budget utile. Les fiches atteintes sans slug répondent en
  **308** (permanent) et non en 307 : un 307 demande aux moteurs de garder
  l'ancienne URL dans l'index, où elle concurrence la forme canonique.
- **Pas de `alternates` dans `app/layout.tsx`.** Les métadonnées Next sont
  héritées : un canonical déclaré à la racine s'applique à toute page qui
  n'en définit pas, et lui fait déclarer l'accueil comme version de
  référence. Toute nouvelle page publique déclare son propre
  `alternates.canonical` — y compris les composants clients, via un
  `layout.tsx` frère (cf. `app/help/layout.tsx`).
- **Les pages `/ar/*` doivent différer de leurs jumelles FR.** Les données
  (nom de marque, DCI, dosage) restent en caractères latins : si l'habillage
  éditorial reste français lui aussi, les deux versions sont identiques à
  quelques mots près et Google les traite comme des doublons. Tout libellé
  visible passe par `pickLang()`, et chaque fiche porte un résumé rédigé
  (`buildResume()`) dans la langue de sa route.
- **`lastmod` honnête dans le sitemap.** Dater toutes les URLs de l'instant
  de génération revient à annoncer 20 000 modifications quotidiennes ; Google
  le constate et cesse d'accorder du crédit au signal. Les pages du catalogue
  portent la date de la nomenclature en vigueur (`getLastVersionDate()`),
  les gardes la date du jour, les pages figées aucune date.
- **Fiches servies depuis le cache de données** (`lib/medicament-cache.ts`) :
  le layout racine lit cookies et en-têtes, donc tout est rendu
  dynamiquement — sans ce cache, chaque fiche coûterait une demi-douzaine
  d'allers-retours PostgreSQL à chaque visite de Googlebot. L'ingestion
  d'une nomenclature ou d'une liste de médicaments critiques appelle
  `revalidateTag(NOMENCLATURE_TAG)` : toute nouvelle route d'import qui
  modifie ces tables doit faire de même.

---

# Guide de déploiement (Recherche • Alertes • Substitution)

## Architecture

```
Next.js 14 (App Router) + TypeScript
       ↓
Supabase (PostgreSQL + API REST auto) 
       ↓
Vercel (hosting + cron jobs)
       ↓
Brevo  (newsletter)
Facebook Graph API  (posts auto)
Twitter/X API v2    (tweets auto)
```

---

## Étape 1 — Supabase (base de données)

### 1.1 Créer un projet
1. Va sur **https://supabase.com** → New Project
2. Nom : `pharmaveille-dz`, région : EU (West) ou EU Central
3. Note le **Project URL** et les **API Keys** (Settings > API)

### 1.2 Initialiser le schéma
1. Ouvre le **SQL Editor** dans Supabase
2. Copie-colle le contenu de `sql/01_schema.sql`
3. Clique **Run**

### 1.3 Ingérer les données
```bash
# Dans le terminal
cd pharmaveille
pip install psycopg2-binary pandas openpyxl

# Copier tes XLSX dans le dossier data/
mkdir data
cp /chemin/vers/nomenclature_decembre_2025.xlsx data/
cp /chemin/vers/nomenclature_aout_2025.xlsx data/

# Lancer l'ingestion (comparaison automatique vs version précédente)
export DATABASE_URL="postgresql://postgres:[PASSWORD]@db.[REF].supabase.co:5432/postgres"
python scripts/ingest_to_supabase.py \
  --current data/nomenclature_decembre_2025.xlsx \
  --previous data/nomenclature_aout_2025.xlsx
```

---

## Étape 2 — Variables d'environnement

Copie `env.local.example` → `.env.local` et remplis :

```bash
cp env.local.example .env.local
```

⚠️ Ne jamais committer `.env.local` / `env.local` (ignorés par `.gitignore`).
Si un secret a été committé par le passé, il doit être **révoqué et régénéré**
(mot de passe DB Supabase, clé API, mot de passe d'application Gmail…).

**Obligatoires :**
- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`
- `SUPABASE_SERVICE_ROLE_KEY`
- `DATABASE_URL`
- `API_SECRET_KEY` (une chaîne aléatoire de 64 caractères)

**Pour la newsletter (Brevo) :**
1. Créer un compte sur **https://brevo.com**
2. SMTP & API > API Keys > Créer une clé
3. Contacts > Listes > Créer une liste "PharmaVeille DZ"
4. Remplir `BREVO_API_KEY` et `BREVO_LIST_ID`

**Pour Facebook :**
1. **https://developers.facebook.com** → My Apps → Create App
2. Ajouter le produit "Facebook Login" et "Pages"
3. Récupérer le **Page Access Token** permanent
4. Remplir `FACEBOOK_PAGE_ACCESS_TOKEN` et `FACEBOOK_PAGE_ID`

**Pour Twitter/X :**
1. **https://developer.twitter.com** → Projects & Apps
2. Créer une app avec "Read and Write" permissions
3. User Authentication Settings → OAuth 1.0a
4. Récupérer les 4 tokens/secrets
5. Remplir les 4 variables `TWITTER_*`

---

## Étape 3 — Lancer en local

```bash
npm install
npm run dev
# → http://localhost:3000
```

---

## Étape 4 — Déploiement Vercel

### 4.1 Pousser sur GitHub
```bash
git init
git add .
git commit -m "init PharmaVeille DZ"
git remote add origin https://github.com/TON_USER/pharmaveille-dz.git
git push -u origin main
```

### 4.2 Connecter Vercel
1. **https://vercel.com** → New Project → Import depuis GitHub
2. Framework : **Next.js** (auto-détecté)
3. Environment Variables → coller toutes les variables de `.env.local`
4. Deploy !

### 4.3 Domaine personnalisé (optionnel)
- Vercel Dashboard > Domains > Add `pharmaveille-dz.com`
- Chez ton registrar DNS : CNAME → `cname.vercel-dns.com`

---

## Étape 5 — Publication automatique

### Publier un retrait manuellement
```bash
curl -X POST https://ton-site.vercel.app/api/publish \
  -H "Content-Type: application/json" \
  -d '{
    "type": "retrait",
    "id": 42,
    "platforms": ["facebook", "twitter"],
    "sendNewsletter": true,
    "secret": "TON_API_SECRET_KEY"
  }'
```

### Publier une nouveauté
```bash
curl -X POST https://ton-site.vercel.app/api/publish \
  -H "Content-Type: application/json" \
  -d '{"type": "nouveaute", "id": 123, "secret": "TON_API_SECRET_KEY"}'
```

### Récap hebdomadaire (automatique via Vercel Cron)
Le fichier `vercel.json` configure l'envoi automatique **chaque lundi à 8h** :
```json
{ "path": "/api/cron/weekly", "schedule": "0 7 * * 1" }
```

### Publications thématiques Facebook (rubriques nomenclature)

Tous les 2-3 jours, un post thématique est publié sur la Page Facebook avec
un **lien vers le site** (l'aperçu du lien ramène le trafic — pas d'image à
générer). Quatre rubriques alimentées automatiquement depuis la base :

- **💊 Classe thérapeutique** : « Les antidépresseurs / antidiabétiques…
  disponibles en Algérie » (regroupement par code ATC niveau 3) → lien
  `/classes-therapeutiques/{code}`.
- **🇩🇿 Fabriqué en Algérie** : focus sur une classe où la production locale
  est forte, avec les laboratoires concernés.
- **⚠️ Retrait** : alerte sur le dernier retrait du marché (avec motif) →
  lien `/retraits`.
- **🆕 Nouveautés & chiffres** : nouveautés de la version en cours ou
  instantané chiffré de la nomenclature.

**Fonctionnement (« auto + validation ») :**

1. Le cron `/api/cron/social-prepare` (chaque nuit) maintient ~5 brouillons
   d'avance dans la table `social_content_queue`, avec des dates de
   publication échelonnées (`SOCIAL_POST_INTERVAL_DAYS`, défaut 3 jours).
2. L'admin relit / modifie / **approuve** les brouillons depuis
   `/admin/social` (ou publie immédiatement).
3. Le cron `/api/cron/social-publish` (chaque jour) publie le prochain post
   **approuvé** dont l'échéance est arrivée. Un brouillon non validé n'est
   **jamais** publié → contrôle éditorial garanti.

La rotation évite de reproposer un sujet déjà couvert (clé `dedup_key`).
Génération manuelle possible depuis l'admin (« Générer un brouillon »).

**Image et légende.** Chaque post part avec un visuel « Casbah » (même style
que les gardes : zellige, arc outrepassé, laiton) — chiffres clés en grand,
exemples, motif d'un retrait, bouton d'appel à l'action — généré par
`lib/social-visual.tsx` à partir des données du brouillon (colonne `visuel`,
migration `sql/22_social_visuel.sql` ; sans elle, l'image est déduite du
texte). La légende suit le schéma accroche → chiffre → appel à l'action →
lien → hashtags. L'aperçu de l'image s'affiche dans `/admin/social` ; en cas
d'échec de l'image, le post part en texte + aperçu de lien.
`SOCIAL_POST_IMAGES=0` désactive les images.

```json
{ "path": "/api/cron/social-prepare", "schedule": "0 3 * * *" }
{ "path": "/api/cron/demandes-daily", "schedule": "0 5 * * *" }
{ "path": "/api/cron/social-publish", "schedule": "0 8 * * *" }
```

#### Jeton Facebook : diagnostic et erreur « on behalf of user »

L'erreur `Cannot call API for app <app_id> on behalf of user <user_id>` ne
vient pas du code : elle dit que **l'application ne peut plus agir pour le
compte Facebook qui a émis le jeton**. Le jeton est mort côté Meta, quelle
que soit sa valeur dans les variables d'environnement. Cinq causes possibles,
que le **sous-code** de l'erreur distingue (`error_subcode`, désormais affiché
avec le message) :

| Sous-code | Cause | Correction |
|---|---|---|
| 458 | L'application a été retirée du compte, **ou** l'app est en mode *Développement* et le compte n'y a plus de rôle | Rendre le compte administrateur/développeur/testeur de l'app, ou repasser l'app en Live ; puis regénérer le jeton |
| 460 | Mot de passe Facebook changé / déconnexion de toutes les sessions | Regénérer le jeton |
| 463 | Jeton expiré (un jeton utilisateur court vit ~1 h, un long 60 j) | Générer un **jeton de Page**, qui lui n'expire pas |
| 467 | Jeton révoqué par Meta | Regénérer le jeton |
| 492 | Le compte n'a plus de rôle sur la Page | Le remettre administrateur de la Page (Meta Business Suite) |
| 493 | Accès aux données expiré (90 j après la dernière autorisation, même sur un jeton « permanent ») | Ré-autoriser l'app dans l'explorateur Graph et regénérer le jeton |

À vérifier dans cet ordre quand la publication tombe en panne :

1. **Diagnostic** : bouton « Vérifier la configuration » sur `/admin/social`
   (route `GET /api/admin/social/diagnostic`) — validité et type du jeton,
   application émettrice, utilisateur émetteur, autorisations, expiration,
   **liste des Pages réellement accessibles** et concordance avec
   `FACEBOOK_PAGE_ID`. Renseigner `FACEBOOK_APP_ID` et `FACEBOOK_APP_SECRET`
   active l'inspection complète du jeton (`debug_token`) : sans elles, le
   diagnostic ne peut pas dire *pourquoi* un jeton est refusé.
2. **Mode de l'application** : une app en Développement ne publie que pour les
   comptes qui y ont un rôle. Une app en Live doit avoir `pages_manage_posts`
   approuvée (App Review).
3. **Regénérer un jeton de Page longue durée** :
   `node scripts/facebook_page_token.mjs <jeton>` (avec `FACEBOOK_APP_ID` /
   `FACEBOOK_APP_SECRET` dans l'environnement). Le script accepte aussi bien
   un **jeton utilisateur** — qu'il échange contre un jeton longue durée
   avant de dériver les jetons de Page via `/me/accounts` — qu'un **jeton de
   Page** déjà généré, dont il retrouve alors l'identifiant via `/me` (une
   Page n'ayant pas d'edge `accounts`). Dans les deux cas il vérifie les
   autorisations et affiche le couple `FACEBOOK_PAGE_ID` /
   `FACEBOOK_PAGE_ACCESS_TOKEN` à copier, son expiration et la date de fin
   d'accès aux données. Sur Vercel, mettre à jour la variable **et
   redéployer** (les variables ne sont lues qu'au démarrage).

   ⚠️ Un jeton de Page dérivé d'un jeton utilisateur *court* expire lui aussi
   en ~1 h : partir d'un jeton **utilisateur** est le seul moyen d'obtenir un
   jeton de Page permanent.

Ce que fait l'application de son côté :

- **Dérivation automatique du jeton de Page** : avant chaque publication,
  `GET /{page-id}?fields=access_token`, et à défaut `GET /me/accounts`
  (qui rattrape aussi un `FACEBOOK_PAGE_ID` erroné). Un jeton utilisateur
  *valide* suffit donc à publier. Résultat mis en cache 30 min en cas de
  succès, 2 min en cas d'échec.
- **Erreurs explicites** : les échecs de publication sont enregistrés et
  affichés avec le code, le sous-code et la piste de correction
  correspondante.

### Pharmacies de garde — publication Facebook (automatique + manuelle)

Pour chaque wilaya (et chaque commune) couverte en base, le site publie
sur la Page Facebook une image générée automatiquement (rendu `next/og`)
accompagnée de la liste détaillée en légende (adresse, téléphone,
vacation jour/nuit) et du lien vers `/pharmacie-de-garde`.

**Trois périodes**, servies par le même moteur (`lib/garde-social.tsx`) :

| Période  | Contenu                                | Cron Vercel                                  |
|----------|----------------------------------------|----------------------------------------------|
| `day`    | Les officines de garde du jour         | `/api/cron/garde-daily` — tous les jours 7h   |
| `friday` | Le **vendredi suivant**, posté en amont (badge « À venir ») | `…?period=friday` — jeudi 16h |
| `month`  | Le planning du mois, une ligne par jour, vendredis surlignés | `…?period=month` — le 1er du mois 6h |

**Publication manuelle** — `/admin/garde/publication` : on choisit la
wilaya, éventuellement la commune, les langues, puis on clique sur le
visuel à publier (aperçu réel, encadré aux couleurs du drapeau). Une case
« Simuler sans publier » permet de vérifier légende et visuel sans rien
envoyer. La page liste aussi les dernières publications et leur statut.

- **Wilaya ou commune** : `granularity` = `wilaya` (un post pour toute la
  wilaya, défaut, réglable via `GARDE_PUBLISH_GRANULARITY`) ou `commune`
  (un post par commune — recommandé pour les grandes wilayas). Le planning
  mensuel est toujours publié par commune, sinon le visuel est illisible.
- **Logo de la wilaya** : déposable depuis `/admin/garde/publication`
  (PNG/JPEG ≤ 400 Ko, stocké en base — `sql/16_garde_wilaya_logos.sql`).
  Il s'affiche en tête du visuel, à côté du logo DwaDZ ; sans logo
  enregistré, le visuel se rend simplement sans.
- **Bilingue** : par défaut deux posts distincts par cible — un en
  français (image LTR, lien `/pharmacie-de-garde`) et un en arabe
  (« صيدليات المناوبة », image RTL, lien `/ar/pharmacie-de-garde`).
  Réglable via `GARDE_PUBLISH_LOCALES` (`fr`, `ar`, `fr,ar`…).
- Configuration : mêmes variables `FACEBOOK_PAGE_ID` +
  `FACEBOOK_PAGE_ACCESS_TOKEN` que les alertes (token de Page longue durée
  avec `pages_manage_posts`).
- Le lien en légende pointe vers la page directe de la commune quand la
  publication ne concerne qu'elle, sinon vers le hub ancré sur la wilaya.
- Idempotent : chaque publication (par langue) est journalisée dans
  `social_posts` (`type='garde'`) ; relancer le cron ou recliquer sur
  « Publier » le même jour ne crée pas de doublon.
- **Publications espacées** : par défaut 8 s entre chaque post (réglable
  via `GARDE_POST_DELAY_MS`) pour ne pas saturer le fil ni l'API Graph.
  Un budget de temps interne (`GARDE_TIME_BUDGET_MS`, ~50 s) borne la durée
  totale sous la limite d'exécution Vercel : au-delà, les posts restants
  sont publiés sans attente plutôt que coupés.
- Aperçu du visuel sans publier (`&lang=ar` pour l'arabe) :
  `GET /api/garde/social-image?wilaya=16&period=day`
  `…?wilaya=20&commune=2001&period=month&month=2026-08`
- Test à blanc (aucune publication) :
  `curl -H "Authorization: Bearer $CRON_SECRET" "https://www.dzair-pharma.net/api/cron/garde-daily?dry=1"`
- Déclenchement manuel ciblé :
  `POST /api/publish` avec `{"type": "garde_daily", "wilaya": "16"}`
  (header `x-api-secret`), ou `POST /api/admin/garde/publish` avec
  `{"period":"friday","wilaya":"16","commune":"1601"}` (session admin).

> ⚠️ `vercel.json` déclare 6 crons (dont `period=friday` et `period=month`).
> Le plan Hobby en autorise 2, déclenchés une fois par jour : au-delà, les
> crons supplémentaires ne se déclenchent pas — le bouton « Publier » de
> `/admin/garde/publication` reste alors la voie manuelle, et le plan Pro
> lève la limite.
> Le domaine apex (`dzair-pharma.net`) redirige vers `www` : pour les tests
> `curl` manuels, viser `www.dzair-pharma.net` ou ajouter
> `--location-trusted` (le cron interne Vercel n'est pas concerné).

---

## Étape 6 — Mise à jour des données

Quand le MIPH publie un nouveau fichier nomenclature (3 feuilles : Nomenclature, Non Renouvelés, Retraits) :
```bash
python scripts/ingest_to_supabase.py \
  --current data/nomenclature_decembre_2025.xlsx \
  --previous data/nomenclature_version_precedente.xlsx
```
Le script calcule automatiquement les **nouveautés** par comparaison avec la version précédente.

---

## Modèles de posts réseaux sociaux

### Retrait urgent (Facebook)
```
🚨 ALERTE RETRAIT — Marché Pharmaceutique Algérien

📋 Médicament : VIRLIX®
🧪 DCI : Cétirizine dichlorhydrate
💊 Dosage : 10mg
🏭 Laboratoire : SANOFI SYNTHELABO (FRANCE)

💼 Motif : Retrait par le détenteur pour motif commercial

⚠️ Chers pharmaciens, ce produit ne doit plus être délivré.
🔗 www.pharmaveille-dz.com/alertes

#PharmaVeilleDZ #Pharmacie #Algérie #Retrait #MIPH
```

### Tweet (280 chars max)
```
🚨 RETRAIT | VIRLIX® (Cétirizine 10mg)
💼 Motif commercial — SANOFI SYNTHELABO
⚠️ Ne plus délivrer

🔗 pharmaveille-dz.com
#PharmaVeilleDZ #Pharmacie #Algérie
```

---

## Stack des coûts (estimation mensuelle)

| Service | Plan | Coût |
|---|---|---|
| Vercel | Hobby (Free) | 0€ |
| Supabase | Free tier (500MB, 50k req/mois) | 0€ |
| Brevo | Free (300 emails/jour) | 0€ |
| Domaine .com | — | ~10€/an |
| **Total** | | **~0€/mois** |

⚡ Tout est dans le free tier pour commencer !

---

## Checklist de lancement

- [ ] Schéma SQL créé dans Supabase
- [ ] Données ingérées (4 706 médicaments)
- [ ] Variables d'environnement configurées
- [ ] Tests en local OK (`npm run dev`)
- [ ] Déployé sur Vercel
- [ ] Domaine configuré
- [ ] Page Facebook créée + Token récupéré
- [ ] Compte Twitter créé + App developer configurée
- [ ] Compte Brevo + liste newsletter créée
- [ ] Premier post de lancement publié 🎉


### Dépannage ingestion

Si tu as l'erreur `value too long for type character varying(30)`, exécute la migration :

```bash
psql "$DATABASE_URL" -f sql/02_fix_varchar.sql
```

Puis relance l'ingestion.

---

## Médicaments critiques (DCI + forme + dosage)

1. Exécuter la migration:
```bash
psql "$DATABASE_URL" -f sql/06_critical_medicaments.sql
```

2. Exporter la feuille Google en CSV puis importer:
```bash
python scripts/import_critical_medicaments.py \
  --csv data/medicaments_critiques.csv \
  --published-at 2026-03-24
```

Après import:
- la page `/medicaments-critiques` affiche la liste complète,
- les résultats de recherche et fiches médicaments affichent un badge **🚨 Critique** si `DCI + forme + dosage` correspondent.

### Import direct depuis Vercel (sans terminal)

1. Ouvre `/admin` sur ton site déployé (ex: `https://ton-site.vercel.app/admin`).
2. Connecte-toi en admin.
3. Dans l’onglet **Importer un fichier**, utilise le bloc **Importer la liste des médicaments critiques (CSV/XLSX)**.
4. Sélectionne ton export Google Sheets (`.csv`), puis clique **Importer la liste critique**.

L’API `/api/admin/upload-critical` crée automatiquement la table `critical_medicaments` si nécessaire puis fait un upsert des lignes.

---

## Actualités & notifications push (app mobile DwaDZ)

L'app mobile (Capacitor, repo `dwadz-mobile`) a un écran "Actualités" qui consomme :

```
GET /api/actualites?type=<amm|retrait>&page=<n>&limit=<n>
```

Implémentation : `app/api/actualites/route.ts`. Le flux est construit directement à partir des tables existantes, sans nouvelle ingestion :
- `type=retrait` → table `retraits` (historique complet, déjà présent)
- `type=amm` → `enregistrements WHERE is_new_vs_previous = TRUE` (nouveautés de la dernière version ingérée), daté avec `reference_date` de `nomenclature_versions`

**`type=prix` renvoie toujours une liste vide** : le fichier nomenclature MIPH ingéré (`scripts/ingest_to_supabase.py`) ne contient aucune colonne prix ni remboursement CNAS — voir section dédiée ci-dessous.

### Notifications push

1. Exécuter la migration :
```bash
psql "$DATABASE_URL" -f sql/09_push_tokens.sql
```
2. Créer un projet Firebase (FCM), générer une clé de compte de service (Firebase Console → Paramètres du projet → Comptes de service → Générer une nouvelle clé privée), puis définir dans les variables d'environnement Vercel :
```
FIREBASE_SERVICE_ACCOUNT_JSON={"type":"service_account", ...}   # le JSON complet, sur une seule ligne
```
3. Sans cette variable, `lib/push.ts` renvoie simplement `{ success: false }` (comme Facebook/Twitter dans `lib/social.ts`) — `/api/publish` continue de fonctionner normalement, juste sans envoi push.

Une fois configuré, `POST /api/publish` (`type: "retrait"` ou `"nouveaute"`) envoie automatiquement une notif push à tous les tokens actifs, en plus de Facebook/Twitter/newsletter. Un tap sur la notif ouvre l'app directement sur l'écran Actualités.

---

## Recherche tolérante et phonétique (fautes de frappe, arabe/darija, synonymes)

La recherche (`/api/search`, page `/recherche`, accueil) applique un repli intelligent quand la recherche stricte ne renvoie rien :

1. **Synonymie** (`search_synonyms`) : noms commerciaux étrangers, appellations populaires et graphies arabes → terme officiel de la nomenclature. Ex : `doliprane`, `دوليبران` → `PARACETAMOL`.
2. **Recherche floue trigram + phonétique** (`pg_trgm` + repli phonétique dans `lib/search-normalize.ts` / `lib/queries.ts`) : `amoxiciline` → AMOXICILLINE, `parasetamol` → PARACETAMOL, translittération arabe → latin, arabizi (`3`, `7`, `9`…).

Activation de la synonymie (facultative — le flou trigram fonctionne sans) :
```bash
psql "$DATABASE_URL" -f sql/11_search_synonyms.sql
```
Pour enrichir la synonymie, insérer dans `search_synonyms` (`term`, `term_norm` = forme latine normalisée, `target` = terme à rechercher). L'UI signale à l'utilisateur quand les résultats proviennent du repli (« résultats approchés » / substance résolue via synonyme).

⚠️ `foldPhonetic()` (lib/search-normalize.ts) et `phoneticFoldSql()` (lib/queries.ts) doivent rester strictement équivalents : toute nouvelle règle doit être ajoutée des deux côtés.

---

## RCP de l'ANPP (rcp.anpp.dz)

Chaque fiche peut afficher un lien vers le **RCP officiel** publié par l'ANPP, et des
**faits courts relus** (doses chiffrées, contre-indications, grossesse et allaitement, associations) avec leur rubrique,
leur page et la source. DwaDZ ne copie aucun RCP : seule l'adresse du PDF est conservée.

```bash
# 0. Relever la liste du portail et télécharger tous les PDF (reprend où il s'est arrêté ; dossier ignoré par git)
python scripts/lister_rcp_anpp.py --pdfs
# 1. Rapprocher la liste du portail de la nomenclature (essai : rien n'est écrit en base)
DATABASE_URL=... python scripts/match_rcp_anpp.py rcp_rapprochement/resultats.json --db
# 2. Importer les rattachements (sql/26 d'abord) ; sans --apply : essai à blanc
psql "$DATABASE_URL" -f sql/26_rcp_anpp.sql
DATABASE_URL=... python scripts/import_rcp_links.py rcp_rapprochement/rapprochement.csv --apply
# 3. Proposer des faits (brouillons) puis les importer (sql/27 d'abord)
python scripts/extract_rcp_faits.py rcp_rapprochement/pdfs --out rcp_rapprochement/faits_brouillon.json
psql "$DATABASE_URL" -f sql/27_rcp_faits.sql
DATABASE_URL=... python scripts/import_rcp_faits.py rcp_rapprochement/faits_brouillon.json --apply
```

Un fait ne s'affiche qu'après relecture dans **/admin/rcp** (relecteur obligatoire, contrôlé aussi par
la base). La même page porte les **interrupteurs d'urgence** : couper les faits, couper tout le bloc RCP,
ou retirer un laboratoire ou un document, avec effet immédiat. Un ré-import des rattachements ne rétablit jamais un RCP retiré. Tests : `npm run test:rcp`
(avec `TEST_DATABASE_URL` pour la partie base) et `python3 -m unittest discover -s scripts/tests`.

### RCP de référence et carte « RCP en 30 s » (`sql/43_rcp_reference.sql`)

Pour une substance **sans RCP ANPP**, l'admin dépose un **RCP de référence** (ANSM/BDPM, EMA/EPAR, laboratoire…) :
**/admin/rcp → Ajouter un RCP de référence**. On choisit la ou les DCI de la nomenclature, le produit de référence,
la source, la date de révision, et le **lien officiel** du RCP. Aucun PDF n'est stocké (ni Vercel Blob ni ailleurs) : le lien
pointe chez l'éditeur (page RCP de la BDPM, « product information » de l'EPAR, site du laboratoire…), qui sert toujours la
version en vigueur. Une copie hébergée (Vercel Blob, Drive, Dropbox…) est refusée à la saisie et n'est pas affichée sur le site ;
un ancien RCP déposé ainsi est marqué « ⚠️ copie » dans l'admin, où « Changer le lien officiel » le rétablit.
**Rattacher à** : un ou des **médicaments** (recherche dans l'admin par nom commercial, DCI ou n° d'enregistrement ;
les substances se déduisent des fiches), ou une **substance** entière. Le rattachement se change après coup dans la fiche
du RCP (panneau « Rattaché à »). Un médicament retiré passe en « rejeté », jamais supprimé, pour qu'un ré-import ANPP ne le
rétablisse pas. Seul un RCP de référence peut valoir pour toute une substance ; un RCP de l'ANPP reste attaché à des médicaments.

Les faits se saisissent à la main en brouillon (ou s'importent avec `extract_rcp_faits.py` / `import_rcp_faits.py`,
en nommant le PDF `<rcp_id>.pdf`), puis passent par la même relecture. Nouveaux types : `rein`, `conduite`, `effet`
(avec fréquence) et `conseil`. Les champs ajoutés sont `feu` (vert, orange ou rouge) et `portee` : un fait `produit`
(excipients, conservation) ne s'affiche que sur les fiches rattachées au document.

Sur la fiche, le RCP ANPP passe toujours en premier. Si la fiche n'en a pas, on affiche le RCP de référence de sa DCI,
avec un avertissement « autre produit, même substance ». La carte montre la source, la version, le PDF et le relecteur.
Viennent ensuite quatre feux (grossesse, allaitement, conduite, rein), puis la posologie, les contre-indications,
les interactions et les effets par fréquence. Les conseils au comptoir s'envoient sur WhatsApp. Chaque repère renvoie
à sa page dans le PDF. Un feu prend la couleur du fait le plus sévère et liste les autres faits du même thème.
L'impression déplie toutes les sections. Les résultats de recherche affichent une pastille 📄 RCP et les feux.

```bash
psql "$DATABASE_URL" -f sql/43_rcp_reference.sql
```

**Trouver les RCP de référence** (`scripts/match_rcp_reference.mts`) : rapproche la nomenclature des RCP de la BDPM (France) et de l'EMA.
Rien n'est écrit en base et aucun RCP n'est téléchargé : seulement les listes officielles, gardées 7 jours dans `rcp_reference/sources/`.

```bash
DATABASE_URL=... npx tsx scripts/match_rcp_reference.mts --db
# ou sans base : colonnes dci, nom_marque, forme, dosage (facultatives : id, n_enreg, code, labo, code_atc)
npx tsx scripts/match_rcp_reference.mts --csv nomenclature.csv
```

Sorties dans `rcp_reference/` : `documents.csv` (un RCP par ligne, le plus utile d'abord, avec ses fiches : la liste à relire), `fiches.csv`,
`non_trouvees.csv` et `bilan.json`. Statuts : `auto` (substance, sel, voie, forme, libération et dosage concordent), `probable` (un critère diffère ou
manque, la colonne `remarques` dit lequel), `substance_seule` (autre voie ou autre libération : rien de proposé), `aucune`. Même `auto`, le RCP est
celui d'un produit étranger : indications et excipients peuvent différer. Les fiches qui ont déjà un RCP de l'ANPP sont exclues de `documents.csv` (mode `--db`).
Un produit à AMM européenne pointe vers le PDF français de l'EMA. S'il manque dans la BDPM, il n'est relié que par le code ATC, toujours en `probable`.
Formes et dosages sont lus par `lib/guide-core.ts`, règles de rapprochement dans `lib/rcp-sources-core.ts`. Mentions à afficher : « Base de données
publique des médicaments » avec la date de mise à jour, et « Source : European Medicines Agency ».

**Importer les RCP relus** (`scripts/import_rcp_reference.mts`) : dans `documents.csv`, remplir la colonne `decision` avec Excel
(`oui` : fiches `auto` ; `tout` : aussi les `probable` ; `non` : refusé ; vide : pas encore relu), enregistrer en `.csv` ou `.xlsx`, puis :

```bash
DATABASE_URL=... npx tsx scripts/import_rcp_reference.mts rcp_reference/documents.csv --relecteur "Nom"          # essai à blanc
DATABASE_URL=... npx tsx scripts/import_rcp_reference.mts rcp_reference/documents.csv --relecteur "Nom" --apply  # écrit
```

L'import ne touche jamais à une décision de l'admin (fiche rejetée, document retiré) et laisse les fiches qui ont déjà un RCP (ANPP, autre
référence, ou référence posée pour la substance). Une seule erreur dans le fichier bloque tout l'import. On peut le relancer sans créer de doublon.
Relancer le rapprochement reprend les décisions des lignes inchangées ; l'ancien fichier est gardé dans `documents.precedent.csv`.

**Import par une IA externe** : dans la fiche d'un RCP de l'admin (ANPP ou de référence), **🤖 Préparer les faits avec une IA**.
L'admin fournit un prompt déjà rempli (produit, laboratoire, version, DCI). On le donne à l'IA avec le PDF, on colle sa
réponse JSON, l'admin contrôle chaque fait et en montre un aperçu, puis les importe **en brouillon**. Les doublons sont
ignorés et la relecture reste obligatoire. Le modèle du prompt et un exemple de JSON sont dans `docs/rcp-import-ia.md`.

**Carte « l'essentiel + sections repliées »** (`sql/44_rcp_carte.sql`) : sous les feux, un encadré « L'essentiel ».
Il reprend les faits épinglés (📌 dans l'admin, ou `"essentiel": true` dans le JSON de l'IA). Sans fait épinglé, il est
composé automatiquement : doses maximales (à défaut, la première de chaque population), contre-indications, interactions
contre-indiquées ou déconseillées, premier conseil. Ce qui n'y tient pas est annoncé (« + 2 autres ci-dessous »). Posologie (une ligne par fait, groupée par population puis rein), contre-indications, interactions (groupées
par gravité) et effets indésirables sont repliés, avec un résumé sur la ligne fermée. Les doublons sont écartés, et chaque
renvoi de page est un petit exposant. Chaque fait peut avoir un **libellé arabe** (`libelle_ar`), saisi dans l'admin ou
fourni par l'IA, affiché sur le site en arabe ; sans traduction, le libellé français s'affiche.

```bash
psql "$DATABASE_URL" -f sql/44_rcp_carte.sql
```

**Indications** (`sql/49_rcp_indications.sql`) : type de fait `indication` (rubrique 4.1), saisi dans l'admin ou fourni par
l'IA, relu comme les autres. Elles s'affichent en tête de carte, toujours visibles, avec la population si le RCP la précise.
Portée `produit` par défaut : une indication change avec le dosage, la forme ou le pays. Sur un RCP rattaché à une substance
entière, elle ne s'affiche donc que si l'admin choisit la portée `substance`. Dans l'app mobile, la ligne commence par
« Indiqué : ». Les scripts d'extraction automatique ne lisent pas la rubrique 4.1.

```bash
psql "$DATABASE_URL" -f sql/49_rcp_indications.sql
```

**Codes CIM-11** (`sql/50_cim11.sql`) : dans `/admin/rcp`, chaque indication ou contre-indication peut recevoir un ou
plusieurs codes, avec une relation (≡ exacte, ⊃ plus large, ≈ proche). On cherche par mots, ou on saisit un code connu, même absent des propositions. Un code proposé reste dans l'admin ; il ne s'affiche
sur la fiche qu'une fois validé avec un nom. Corriger le libellé d'un fait remet ses codes à valider. Titres fr et ar de l'OMS,
non modifiés (CC BY-ND 3.0 IGO). La CIM-10 (table de passage de l'OMS) n'est visible que dans l'admin.

```bash
psql "$DATABASE_URL" -f sql/50_cim11.sql
pip install psycopg2-binary
DATABASE_URL=... python scripts/import_cim11.py --apply   # télécharge et importe la version 2026-01
```

## Navigation par classe thérapeutique (ATC)

Pages `/classes-therapeutiques` (les 14 groupes anatomiques) et `/classes-therapeutiques/[code]` (drill-down niveau 1 → 5, avec fil d'Ariane, sous-classes et DCI de la nomenclature mappées). Les codes ATC des fiches médicaments sont cliquables vers ces pages.

Prérequis : la classification ATC et le mapping DCI doivent être chargés (tables `atc_codes` + `dci_atc_mapping`, migration `sql/04_atc_codes.sql`, import via `scripts/import_atc.py` / `scripts/restore_atc_dump.py`). Sans données, les pages affichent un message explicite.

---

## Import des plannings de garde (DSP)

Les listes de garde publiées par les DSP (photo Facebook → extraction
vision-LLM → JSON `garde_officines`) sont chargées avec :

```bash
# Toujours simuler d'abord : tout est joué puis annulé, le rapport est identique
python scripts/import_garde.py --json data/garde_saida_202608.json --dry-run
python scripts/import_garde.py --json data/garde_saida_202608.json
```

**Un fichier peut couvrir plusieurs communes.** Si `meta` ne porte pas de
commune, chaque pharmacie déclare la sienne (`commune_name_fr`, ou
simplement `commune`) et un roster `garde_rosters` est créé par commune,
avec la tranche correspondante du fichier en `raw_payload`. Les codes et
noms arabes peuvent être déclarés dans `meta.communes[]` :

```json
"communes": [
  { "code": "2001", "name_fr": "Saïda", "name_ar": "سعيدة" },
  { "code": "2002", "name_fr": "Aïn El Hadjar", "name_ar": "عين الحجر" }
]
```

Si une commune existe déjà en base sous un autre `commune_code`, c'est le
code existant qui est conservé (sinon la même commune apparaîtrait deux
fois dans la couverture) — `--no-reuse-commune-codes` pour forcer celui du
fichier. Cas particulier des imports anciens faits **sans** code : les
lignes de la commune (fiches, rosters, gardes, signalements,
revendications) sont reprises sous le code du fichier, sinon la page
publique — qui résout par `commune_code` — ne verrait que la moitié des
données.

**Les données saisies à la main sont préservées.** Adresses (FR/AR),
téléphones et points posés dans `/admin/garde`
(`geocode_status = 'manual'`) ne sont jamais écrasés par une nouvelle
extraction : celle-ci ne remplit que les champs vides.

Corriger une fiche se fait dans `/admin/garde` : le filtre **« Toutes »**
(au lieu de « À géocoder ») plus la recherche par nom/adresse/commune
donnent accès à n'importe quelle pharmacie, y compris déjà pointée. Tous
les champs y sont éditables (noms FR/AR, adresses FR/AR, téléphone,
commune, type), une fiche absente du document peut être **ajoutée** et une
fiche erronée **supprimée** — avec le nombre de gardes qui partiraient
avec elle en confirmation. Utile quand l'extraction du document DSP décale
une ligne et attribue à une pharmacie l'adresse de sa voisine.

Le téléphone se saisit comme sur le document (`07.91.90.96.97`) : le
format E.164 (`+213791909697`), seul utilisable pour un lien d'appel, en
est déduit — mobiles et fixes. Comme les `id`
d'extraction ne sont pas stables d'un mois à l'autre, une pharmacie non
retrouvée par son `external_id` est rapprochée par son nom normalisé
(casse, accents, préfixe « Pharmacie ») dans la même commune, et c'est la
fiche existante qui est mise à jour — adresse, géoloc, signalements et
revendication suivent. Le rapprochement par nom est refusé en cas
d'homonymes dans la commune : une nouvelle fiche est créée plutôt que de
recopier l'adresse d'une autre pharmacie. Beaucoup de fiches DSP n'ont
qu'un nom arabe (`name_fr` à `null`) : le rapprochement se fait alors sur
`name_ar`, et une extraction sans `name_fr` n'efface pas un nom français
saisi entre-temps.

Le rapport indique, avant chaque commune, le nombre de fiches déjà en base
pour ce `commune_code`. **Si tout ressort en « nouvelles » alors que le
mois précédent est chargé, c'est ce compteur qu'il faut lire** : à 0 sur
une commune déjà importée, le `commune_code` (ou le `wilaya_code`) a changé
d'une extraction à l'autre. Le script tente alors un rapprochement à
l'échelle de la wilaya, accepté seulement si le nom y est unique.

Pour laisser le fichier reprendre la main : `--overwrite-addresses`
(adresses + téléphones) et `--overwrite-geo` (points manuels).

Après import, géocoder les nouvelles fiches (`geocode_status = 'none'`) :
`python scripts/geocode_garde.py`.

---

## Crowdsourcing pharmacies de garde

```bash
psql "$DATABASE_URL" -f sql/12_garde_crowdsourcing.sql
```

Sur chaque pharmacie des pages `/pharmacie-de-garde/[wilaya]/[commune]` (FR + AR) :
- **✔ Ouverte, je confirme** — confirmation en un clic (`POST /api/garde/report`, type `confirme_ouverte`)
- **⚠ Signaler une erreur** — formulaire (horaire, adresse, téléphone, fermée…)
- **🏪 C'est ma pharmacie** — revendication de fiche par le pharmacien (`POST /api/garde/claim` : nom, téléphone, WhatsApp, email). Après vérification manuelle, il devient contributeur de sa fiche (et prospect naturel de la fiche premium).

Modération : `/admin/garde/signalements` (liste + changement de statut). Anti-abus : rate-limit par hash d'IP salé (pas d'IP en clair).

---

## Fiche Pharmacie Premium (offre `/pro`, 500 DZD/mois)

```bash
psql "$DATABASE_URL" -f sql/15_garde_premium.sql
```

Concrétise l'offre annoncée sur `/pro`. L'abonnement vit dans
`garde_pharmacy_premium`, **table séparée de `garde_pharmacies`** : les
fiches sont réécrites à chaque import DSP, l'abonnement ne doit dépendre
d'aucune colonne que l'import touche. Il est rattaché à l'`id` interne, pas
à l'`external_id` d'extraction — il survit donc à un réimport qui change
les identifiants.

Gestion dans `/admin/garde`, panneau **⭐ Fiche premium** d'une pharmacie :
activation, badge « Vérifiée », dates d'abonnement, WhatsApp, horaires
détaillés (FR/AR), accroche (FR/AR), jusqu'à 6 photos (URL https), note
interne jamais affichée, et le compteur de consultations.

Côté public (`/pharmacie-de-garde/…` FR et AR), une fiche premium active
affiche le badge « Vérifiée », son accroche, ses horaires, ses photos et un
bouton WhatsApp, sur une carte mise en avant. **La mise en avant ne joue
qu'à service égal** : une officine ouverte maintenant, ou plus proche du
visiteur, passe toujours devant une fiche premium — l'ordre d'affichage
n'est pas à vendre.

Les consultations (`garde_pharmacy_views`) sont comptées une fois par
session et par pharmacie, sans aucun identifiant visiteur : seulement un
compteur par jour. C'est la statistique remontée au pharmacien.

Tant que la migration n'est pas appliquée, tout continue de fonctionner :
les pages de garde s'affichent sans les extras, `/api/garde/view` ne compte
rien, et l'admin indique quelle migration lancer.

---

## Espace Pro (monétisation B2B) — page `/pro`

```bash
psql "$DATABASE_URL" -f sql/13_pro_leads.sql
```

Trois offres présentées avec capture de leads (`POST /api/pro/lead`, consultation admin via `GET /api/admin/pro/leads`) :
1. **Veille réglementaire Premium** (labos/importateurs) — alertes ciblées par classe ATC, retraits, AMM non renouvelées, exports. À partir de 8 000 DZD/mois.
2. **API Nomenclature structurée** (éditeurs logiciels d'officine, startups santé, assurances) — données nettoyées, versionnées, enrichies ATC + synonymie. À partir de 20 000 DZD/mois.
3. **Fiche Pharmacie Premium** — badge vérifié, WhatsApp cliquable, mise en avant locale dans les pages de garde. À partir de 500 DZD/mois.

Suivi commercial : statut du lead (`nouveau` → `contacte` → `converti`).

---

## Prix officiel / remboursement CNAS — état de l'investigation

Aucune donnée de prix ni de remboursement n'est disponible dans ce projet à ce jour. Deux pistes officielles distinctes ont été identifiées, ni l'une ni l'autre encore intégrée :

1. **Fichier nomenclature MIPH actuel** (`scripts/ingest_to_supabase.py`) : les colonnes lues sont n° enregistrement, code, DCI, nom de marque, forme, dosage, conditionnement, liste, prescription, obs, labo, pays, dates, type, statut, stabilité — **pas de prix ni de remboursement**. Une ancienne version du fichier source (2019, `sante.gov.dz`) semble en avoir contenu par le passé d'après un projet tiers ([mahmoudBens/Nomenclature-des-medicaments-en-algerie](https://github.com/mahmoudBens/Nomenclature-des-medicaments-en-algerie)), mais ce n'est pas le cas du fichier actuellement utilisé ici. À vérifier à chaque nouvelle version MIPH reçue : si ces colonnes réapparaissent, l'ajout au schéma est peu coûteux (2 colonnes sur `enregistrements`).
2. **Liste CNAS des médicaments remboursables** — document officiel distinct, publié en PDF (voir [version 2023 relayée par l'OMS](https://www.who.int/publications/m/item/algeria--la-liste-des-m-dicaments-remboursables-par-la-s-curit--sociale-2023-(french))), avec conditions de remboursement et prix de référence. Pas de format structuré public connu : nécessiterait un parsing PDF + un rapprochement DCI/forme/dosage avec la nomenclature, avec un risque d'erreurs de correspondance à valider manuellement avant tout affichage (donnée sensible pour le patient).

Recommandation : ne pas afficher de prix tant que l'une de ces deux sources n'est pas confirmée et vérifiée manuellement — un prix erroné dans une app médicale est pire que l'absence de prix.

---

## Analytics internes & top 10 des pages sur l'accueil

Le site enregistre son propre trafic, sans outil tiers, dans trois tables : `page_visit_events` (visites, alimentée par `components/analytics/PageVisitTracker.tsx`), `search_click_events` (clic sur un résultat de recherche) et `api_exec_events` (appels API). Elles alimentent deux surfaces :

- **`/admin` → onglet 📊 Analytics** — pages les plus visitées, requêtes et résultats les plus cliqués, appels API.
- **La page d'accueil** — section « 🔥 Top 10 des pages les plus recherchées » (classement sur 30 jours) et puces « Recherches populaires ».

### Créer les tables sur une base existante

Ces tables ne figuraient que dans `sql/01_schema.sql` : **une base créée avant leur ajout ne les possède pas**, et `sql/01_schema.sql` ne peut pas être rejoué tel quel (ses `CREATE INDEX` ne sont pas idempotents). D'où une migration dédiée :

```bash
psql "$DATABASE_URL" -f sql/16_analytics_events.sql
```

Elle est intégralement idempotente (`IF NOT EXISTS` partout) : sans risque même si les tables existent déjà.

### Si le classement n'apparaît pas sur l'accueil

La section est volontairement masquée quand il n'y a rien à classer — elle ne s'affiche jamais vide. Dans l'ordre :

1. **Les tables existent-elles ?**
   ```bash
   psql "$DATABASE_URL" -c "SELECT COUNT(*) FROM page_visit_events"
   ```
   Erreur `relation ... does not exist` → lancer la migration ci-dessus. Le code teste la présence de chaque table avant de l'interroger (`hasTable`), donc leur absence ne remonte aucune erreur : le classement reste simplement vide.
2. **Y a-t-il des données ?** Même requête : `0` signifie qu'aucune visite n'a encore été enregistrée. Ouvrir une page du site (autre que l'accueil), puis vérifier à nouveau.
3. **Reste-t-il quelque chose après filtrage ?** Le classement exclut l'accueil (`/`, `/ar`), l'admin et les routes API :
   ```sql
   SELECT page_path, COUNT(*) FROM page_visit_events
   WHERE created_at >= NOW() - INTERVAL '30 days'
     AND page_path NOT IN ('/', '/ar', '/admin', '/ar/admin')
     AND page_path NOT LIKE '/admin/%' AND page_path NOT LIKE '/api/%'
   GROUP BY page_path ORDER BY 2 DESC LIMIT 10;
   ```
4. **Cache** : l'accueil est en ISR (`revalidate = 3600`), le classement peut mettre jusqu'à une heure à refléter les nouvelles données.


## App web DwaDZ (`/app/`) et bandeau d'installation

`public/app/` contient l'app web DwaDZ (PWA installable), copiée depuis le dépôt
`dwadz-mobile` (dossier `www/`) — ne pas la modifier ici :

```bash
npm run sync:app   # attend ../dwadz-mobile à côté de ce dépôt
```

- Adresse : `/app/index.html` (`/app` y redirige). Elle a son propre service worker,
  que `public/sw.js` laisse passer.
- `components/pwa/PWAManager.tsx` affiche en permanence, en bas de chaque page, un
  bandeau « Installez l'application DwaDZ » qui y mène.
