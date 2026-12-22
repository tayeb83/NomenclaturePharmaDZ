-- ============================================================
-- DwaDZ — Messages des visiteurs : idées, erreurs, critiques (bouton « Votre avis » et page /contact)
--
-- Lecture dans /admin/avis. L'e-mail est facultatif et ne sert qu'à répondre. L'adresse IP n'est jamais enregistrée.
-- Conservation : 12 mois après le dernier changement, purge par le cron quotidien /api/cron/training-purge.
--
-- Application : psql "$DATABASE_URL" -f sql/51_avis.sql   (relançable sans effet)
-- ============================================================

CREATE TABLE IF NOT EXISTS avis_messages (
  id          SERIAL PRIMARY KEY,
  type        TEXT NOT NULL CHECK (type IN ('idee', 'erreur', 'critique', 'autre')),
  message     TEXT NOT NULL CHECK (char_length(message) BETWEEN 5 AND 2000),
  email       TEXT,                                -- facultatif
  page        TEXT,                                -- chemin seul (« /medicament/… »), sans les termes de recherche
  sujet       TEXT,                                -- titre de la fiche, si le visiteur l'a laissé
  lang        TEXT NOT NULL DEFAULT 'fr' CHECK (lang IN ('fr', 'ar')),
  statut      TEXT NOT NULL DEFAULT 'nouveau' CHECK (statut IN ('nouveau', 'en_cours', 'traite', 'indesirable')),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_avis_messages_statut ON avis_messages (statut, created_at DESC);
