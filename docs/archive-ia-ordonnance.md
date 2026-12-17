# Archive — IA et lecture d'ordonnance (décembre 2026)

**Statut : mis en pause, non fusionné.** Tout est conservé sur la branche
`claude/relaxed-euler-2kmv63`. La branche principale n'a pas été modifiée.

## Ce qui est sur cette branche

- `/outils/ordonnance` : photo ou saisie d'une ordonnance → médicaments de la nomenclature
  (voir `docs/ordonnance.md`).
- Lecture (OCR) sur l'appareil avec Tesseract.js (open source, gratuit) ; la photo n'est pas envoyée.
- `POST /api/outils/ordonnance { texte }` : même API pour le site et l'application mobile.
- Rapprochement : recherche tolérante existante, classement nom/dosage/forme/statut,
  verdicts identifié / proche / à vérifier / introuvable.
- Tests : `npm run test:ordonnance` (14 tests).

## Résultats des essais

- Ordonnance **imprimée** (fictive, 4 lignes) : 4/4 retrouvés sur ordinateur et sur photo mobile.
- Ordonnances **manuscrites** réelles (2, médecine générale et neurochirurgie) : OCR inutilisable
  (confiance 37 % et 41 %, aucun médicament retrouvé).

## Décisions prises

- Pas d'IA payante (Claude ou autre) : ni le site ni les utilisateurs ne peuvent en assumer le coût.
- Outils gratuits et open source uniquement.

## Pistes pour la reprise

1. **Saisie assistée** pour les manuscrites : photo affichée à côté, l'utilisateur tape les premières
   lettres, suggestions limitées à la nomenclature (`/api/search/suggest`).
2. OCR automatique gardé pour les ordonnances imprimées ; bascule vers la saisie assistée si la
   confiance est basse (< 60 %).
3. **Banc de test** avant tout lancement : 30 à 50 ordonnances anonymisées, transcrites par un
   pharmacien, et un script qui mesure le taux de lignes retrouvées.
4. Suites possibles sans IA : équivalents génériques, interactions ANSM, pharmacie de garde et
   alertes de retrait à partir des lignes identifiées ; intégration dans l'app mobile (même API).
5. Plus tard, si besoin : modèles open source de lecture manuscrite (TrOCR, PaddleOCR, Qwen-VL),
   gratuits mais nécessitant un serveur puissant ; à mesurer d'abord sur le banc de test.
