# Import des faits d'un RCP préparés par une IA

Dans **/admin/rcp**, choisissez un RCP puis **🤖 Préparer les faits avec une IA** :

1. Choisissez **Tous les faits**, ou **Indications seules (4.1), fr + ar** pour compléter un RCP déjà traité
   (visible quand `sql/49` est appliqué ; les anciens faits automatiques ne sont alors jamais rejetés).
   **Copier le prompt** : il est déjà rempli avec le produit, le laboratoire, la version et la substance du RCP choisi.
2. Donnez le prompt et le PDF du RCP à l'IA (Claude, ChatGPT…), puis collez sa réponse dans l'admin.
3. L'admin contrôle chaque fait (type, rubrique, page, libellé de 140 caractères au plus, valeurs autorisées) et affiche un aperçu.
   Les faits invalides sont listés et écartés.
4. **Importer en brouillon** : rien n'est publié. Chaque fait se relit avec son lien vers la page du PDF.
   La « citation » est gardée comme phrase d'origine, visible seulement dans l'admin.
   « libelle_ar » est la traduction arabe (relue comme le reste ; une traduction invalide est ignorée, le fait est gardé),
   « essentiel » épingle le fait dans l'encadré « L'essentiel » de la carte.
5. Option cochée par défaut : rejeter les faits extraits automatiquement de ce RCP (scripts), qui doublent souvent ceux de l'IA.

Un ré-import du même JSON n'ajoute pas de doublon (même type, rubrique, population et libellé).
Il faut avoir appliqué `sql/43_rcp_reference.sql`. Sans `sql/49_rcp_indications.sql`, les indications sont écartées avec un message et le reste est importé.

## Le prompt « Indications seules »

Généré par `promptIndications()` dans `lib/rcp-reference.ts`.

## Le prompt (modèle)

Ce texte est généré par `promptIa()` dans `lib/rcp-reference.ts` : l'admin le remplit pour chaque RCP.

```text
Tu es pharmacien et tu prépares une synthèse courte d'un RCP (Résumé des Caractéristiques du Produit).
Le PDF joint est le RCP de : <NOM DU PRODUIT> · laboratoire <LABORATOIRE> · version <VERSION> · substance(s) : <DCI>.

Extrais des FAITS COURTS, chacun avec sa rubrique et sa page, et réponds UNIQUEMENT par un JSON valide, sans texte autour, au format :

{
  "faits": [
    {
      "type": "dose",
      "section": "4.2",
      "page": 2,
      "libelle": "500 ou 850 mg × 2–3/j",
      "population": "adulte",
      "portee": "substance",
      "essentiel": true,
      "libelle_ar": "500 أو 850 ملغ × 2–3 مرات يوميًا",
      "citation": "phrase exacte du RCP d'où vient le fait"
    }
  ]
}

CHAMPS (tous les faits) :
- "type" : indication | dose | rein | contre_indication | grossesse | conduite | interaction | effet | conseil
- "section" : rubrique du RCP (4.1, 4.2, 4.3, 4.4, 4.5, 4.6, 4.7, 4.8, 4.9, 6.1, 6.4…)
- "page" : numéro de page DANS LE FICHIER PDF (1 = première page du fichier), pas le numéro imprimé
- "libelle" : 140 caractères au plus, reformulé et télégraphique ; ne recopie pas la phrase du RCP
- "portee" : "substance" (vaut pour tous les produits de la substance) ou "produit" (propre à ce produit : excipients, conservation, sachet, sécabilité, dosage précis)
- "citation" : la phrase exacte du RCP qui justifie le fait (sert à la relecture, jamais publiée)
- "libelle_ar" : le même libellé traduit en arabe (arabe standard, termes médicaux usuels au Maghreb), 200 caractères au plus ;
  garde les chiffres, les unités (mg, ml, kg) et les noms de substances en caractères latins si c'est l'usage. Omets-le en cas de doute.
- "essentiel" : true pour 3 à 6 faits AU TOTAL, les plus utiles au comptoir (dose maximale, contre-indication majeure,
  interaction déconseillée, conseil qui évite un accident) ; false ou absent pour les autres.

CHAMPS SELON LE TYPE :
- indication (4.1) : une indication par fait. Le libellé GARDE toutes les limites du RCP : sévérité, âge, traitement
  ou prévention, 2e intention, association (« Migraine légère à modérée, traitement de la crise »,
  « Hypertension artérielle, en 2e intention, en association »). Jamais d'usage hors RCP.
  "population" = adulte | enfant | personne_agee | non_precisee ; "portee" = "produit" ; pas de "essentiel".
- dose (4.2) : "population" = adulte | enfant | personne_agee | non_precisee.
  Un fait par information chiffrée : « 1,5 mg/kg par prise, 3 prises/j », « max 3 g/j », « dès 6 ans ».
- rein (4.2, 4.4) : un fait par seuil, libellé « DFG 30–44 : max 1 000 mg/j » ou « ClCr < 30 : contre-indiqué » ;
  "feu" = vert (pas d'adaptation) | orange (dose à adapter, prudence) | rouge (contre-indiqué).
- contre_indication (4.3) : une contre-indication par fait, en quelques mots (« Insuffisance hépatique sévère »).
- grossesse (4.6) : deux faits au plus, un pour la grossesse, un pour l'allaitement.
  Le libellé COMMENCE par « Grossesse » ou « Allaitement », précision éventuelle après deux-points (« Grossesse : relais insuline »).
  "gravite" = contre_indiquee | deconseillee | precaution | a_prendre_en_compte | non_precisee ;
  "feu" = vert (possible) | orange (déconseillé, prudence) | rouge (contre-indiqué).
- conduite (4.7) : un fait ; libellé court (« Pas d'effet », « Somnolence : prudence ») ;
  "feu" = vert (pas d'effet ou négligeable) | orange (prudence) | rouge (conduite déconseillée).
- interaction (4.5) : une substance ou une classe par fait (« Méthotrexate », « AINS ») ;
  "gravite" = contre_indiquee | deconseillee | precaution | a_prendre_en_compte | non_precisee ;
  facultatif : "cible_type" = dci | classe et "cible" = nom de la substance en DCI ou code ATC de la classe.
- effet (4.8) : "frequence" = tres_frequent | frequent | peu_frequent | rare | tres_rare | indeterminee.
  Garde les effets très fréquents et fréquents, et les effets rares mais graves ; regroupe par appareil (« Troubles digestifs (nausées, diarrhée) »).
- conseil : 3 à 6 conseils pratiques à dire au patient au comptoir, tirés du RCP
  (moment de prise, mode d'administration, conservation, signes qui doivent faire consulter).

RÈGLES :
- N'invente rien : si une information est absente du RCP, n'écris pas de fait.
- Pas de doublon ; pas de phrase longue ; garde les unités du RCP (mg, mg/kg, UI…).
- Les feux et gravités reflètent ce que dit le RCP, pas un avis personnel.
- Réponds par le JSON seul.
```

## Exemple de réponse attendue

Valeurs illustratives : l'exemple montre la forme attendue, pas le contenu d'un RCP réel.

```json
{
  "faits": [
    {
      "type": "dose",
      "section": "4.2",
      "page": 1,
      "libelle": "1,5 mg/kg par prise, 3 prises/j",
      "population": "enfant",
      "portee": "substance",
      "citation": "La posologie usuelle journalière est établie en fonction du poids corporel sur la base de 1,5 mg/kg par prise, jusqu'à un maximum de trois prises…"
    },
    {
      "type": "dose",
      "section": "4.2",
      "page": 1,
      "libelle": "13–27 kg : 1 sachet de 30 mg × 3/j",
      "population": "enfant",
      "portee": "produit",
      "citation": "Pour un enfant de 13 à 27 kg : 1 sachet de 30 mg 3 fois par jour"
    },
    {
      "type": "contre_indication",
      "section": "4.3",
      "page": 2,
      "libelle": "Enfant de moins de 30 mois",
      "libelle_ar": "الطفل دون 30 شهرًا",
      "essentiel": true,
      "portee": "substance",
      "citation": "…"
    },
    {
      "type": "grossesse",
      "section": "4.6",
      "page": 3,
      "libelle": "Grossesse : à éviter par prudence",
      "gravite": "deconseillee",
      "feu": "orange",
      "portee": "substance",
      "citation": "…"
    },
    {
      "type": "conduite",
      "section": "4.7",
      "page": 3,
      "libelle": "Somnolence possible : prudence",
      "feu": "orange",
      "portee": "substance",
      "citation": "…"
    },
    {
      "type": "interaction",
      "section": "4.5",
      "page": 2,
      "libelle": "Alcool",
      "gravite": "deconseillee",
      "cible_type": "dci",
      "cible": "ALCOOL",
      "portee": "substance",
      "citation": "…"
    },
    {
      "type": "effet",
      "section": "4.8",
      "page": 3,
      "libelle": "Somnolence",
      "frequence": "frequent",
      "portee": "substance",
      "citation": "…"
    },
    {
      "type": "conseil",
      "section": "4.2",
      "page": 1,
      "libelle": "Poudre à mélanger à un aliment ou une boisson",
      "portee": "produit",
      "citation": "…"
    }
  ]
}
```

## Traduire en arabe les faits déjà importés

Un ré-import ne modifie pas les faits déjà présents. Pour traduire ceux d'un RCP, ouvrez-le dans **/admin/rcp**, puis
**🌐 Traduire les faits en arabe avec une IA** :

1. **Copier le prompt** : il contient les faits du RCP (identifiant, type, libellé français), par défaut seulement ceux
   qui n'ont pas encore de traduction. Les faits rejetés ne sont pas proposés. Le PDF n'est pas nécessaire.
2. Collez la réponse de l'IA : `{ "traductions": [ { "id": 123, "libelle_ar": "…" } ] }`.
3. L'aperçu montre chaque fait en français et en arabe (et l'ancienne traduction qu'il remplace). Une traduction sans
   lettre arabe, un identifiant inconnu pour ce RCP ou un doublon sont écartés.
4. **Appliquer** : seul le libellé arabe change, le statut de relecture reste le même. Sur un fait déjà publié, la
   traduction s'affiche aussitôt sur le site en arabe : vérifiez avec l'**aperçu public en arabe**.

Une traduction se corrige aussi à la main, sous le libellé français de chaque fait.
