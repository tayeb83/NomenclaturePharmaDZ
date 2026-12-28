-- ============================================================
-- DwaDZ — Agent SEO (/admin/seo, cron /api/cron/seo-weekly)
--
-- seo_releves / seo_pages : performances Google par page sur une période (API Search Console ou fichier exporté).
-- seo_actions             : les pages à améliorer, avec le texte proposé et la décision de l'administrateur.
-- seo_textes              : titres et descriptions acceptés, servis à la place du texte automatique de la page.
--
-- Application : psql "$DATABASE_URL" -f sql/53_seo_agent.sql   (relançable sans effet)
-- ============================================================

CREATE TABLE IF NOT EXISTS seo_releves (
  id          SERIAL PRIMARY KEY,
  source      TEXT NOT NULL CHECK (source IN ('api', 'fichier')),
  debut       DATE NOT NULL,
  fin         DATE NOT NULL CHECK (fin >= debut),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (source, debut, fin)
);

CREATE TABLE IF NOT EXISTS seo_pages (
  releve_id    INTEGER NOT NULL REFERENCES seo_releves(id) ON DELETE CASCADE,
  chemin       TEXT NOT NULL,
  clics        INTEGER NOT NULL,
  impressions  INTEGER NOT NULL,
  position     DOUBLE PRECISION NOT NULL,
  PRIMARY KEY (releve_id, chemin)
);

CREATE TABLE IF NOT EXISTS seo_actions (
  id                    SERIAL PRIMARY KEY,
  chemin                TEXT NOT NULL,
  type                  TEXT NOT NULL CHECK (type IN ('ctr', 'position')),
  gain                  INTEGER NOT NULL,          -- clics supplémentaires estimés sur la période
  -- situation de départ, pour mesurer l'effet ensuite
  debut                 DATE NOT NULL,
  fin                   DATE NOT NULL,
  clics                 INTEGER NOT NULL,
  impressions           INTEGER NOT NULL,
  position              DOUBLE PRECISION NOT NULL,
  requetes              JSONB NOT NULL DEFAULT '[]',
  titre_actuel          TEXT,
  description_actuelle  TEXT,                      -- le prix y est remplacé par {prix}
  -- proposition (NULL : garder le texte automatique)
  titre                 TEXT,
  description           TEXT,
  raison                TEXT,
  conseil               TEXT,
  alertes               JSONB NOT NULL DEFAULT '[]',
  redigee_le            TIMESTAMPTZ,
  statut                TEXT NOT NULL DEFAULT 'proposee' CHECK (statut IN ('proposee', 'appliquee', 'faite', 'refusee', 'annulee')),
  traitee_le            TIMESTAMPTZ,
  created_at            TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
-- Une seule proposition en attente par page
CREATE UNIQUE INDEX IF NOT EXISTS seo_actions_en_attente ON seo_actions (chemin) WHERE statut = 'proposee';

CREATE TABLE IF NOT EXISTS seo_textes (
  chemin       TEXT PRIMARY KEY,
  titre        TEXT,
  description  TEXT,
  action_id    INTEGER REFERENCES seo_actions(id) ON DELETE SET NULL,
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (titre IS NOT NULL OR description IS NOT NULL)
);
