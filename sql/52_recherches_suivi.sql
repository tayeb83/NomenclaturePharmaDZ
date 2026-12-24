-- ============================================================
-- DwaDZ — Suivi des recherches : ce que les visiteurs ne trouvent pas (/admin/recherches)
--
-- Compteurs par jour et par terme. Aucun identifiant de visiteur, ni IP, ni appareil. Une recherche qui aboutit
-- n'ajoute qu'une unité au total du jour (terme vide) : son texte n'est pas enregistré ici.
-- Conservation : 12 mois, et 30 jours pour un terme saisi une seule fois. Purge par /api/cron/training-purge.
-- Les synonymes ajoutés depuis la page vont dans search_synonyms (sql/11_search_synonyms.sql).
--
-- Application : psql "$DATABASE_URL" -f sql/52_recherches_suivi.sql   (relançable sans effet)
-- ============================================================

CREATE TABLE IF NOT EXISTS recherches_suivi (
  jour     DATE NOT NULL,                        -- jour d'Alger
  motif    TEXT NOT NULL CHECK (motif IN ('trouvee', 'introuvable', 'corrigee', 'presentation')),
  terme    TEXT NOT NULL DEFAULT '' CHECK (char_length(terme) <= 80),   -- le ou les mots en cause
  exemple  TEXT CHECK (char_length(exemple) <= 80),                     -- dernière saisie complète
  n        INTEGER NOT NULL DEFAULT 1,
  PRIMARY KEY (jour, motif, terme)
);

-- Termes écartés de la liste par un administrateur (hors sujet, médicament absent d'Algérie…)
CREATE TABLE IF NOT EXISTS recherches_ignorees (
  terme       TEXT PRIMARY KEY,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
