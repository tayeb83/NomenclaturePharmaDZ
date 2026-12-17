# Lecture d'ordonnance (`/outils/ordonnance`)

Photo d'ordonnance → médicaments de la nomenclature. **Gratuit et sans IA payante.**

1. **Lecture sur l'appareil** : Tesseract.js (OCR open source, Apache 2.0) tourne dans le
   navigateur ou la WebView de l'application. La photo ne quitte jamais le téléphone.
   Les fichiers de Tesseract sont servis par le site (`public/tesseract/`, copiés par
   `scripts/copy-tesseract.mjs` avant `dev` et `build`) : aucun CDN extérieur.
2. **Relecture** : le texte lu est affiché et modifiable (indispensable sur une écriture manuscrite).
   On peut aussi saisir le texte à la main.
3. **Envoi du texte seul**, sans l'en-tête (médecin, patient, date, cachet), à
   `POST /api/outils/ordonnance` `{ "texte": "…" }`.
4. **Rapprochement** (`lib/ordonnance-core.ts`) : repérage des lignes (dosage, forme, posologie),
   recherche tolérante existante par nom puis par DCI, classement par nom, dosage, forme et statut.
   Verdicts : identifié, proche, à vérifier, introuvable. Seule la base décide qu'un médicament existe.

Application mobile : même API (`apiPost('/api/outils/ordonnance', { texte })`) ; l'OCR peut
tourner avec Tesseract.js dans la WebView, ou avec un plugin OCR natif.

Limites : bon sur une ordonnance imprimée, faible sur l'écriture manuscrite (d'où la relecture).

Tests : `npm run test:ordonnance`.
