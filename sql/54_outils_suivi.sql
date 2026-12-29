-- ============================================================
-- DwaDZ — Suivi des outils : les visiteurs s'en servent-ils ? (/admin/outils)
--
-- Compteurs par jour, outil, action et emplacement. Ni visiteur, ni IP, ni médicament, ni allergie.
--   vu        l'accès (carte, bouton) est apparu à l'écran        clic      il a été cliqué
--   exemple   résultat affiché sans rien saisir (exemple, lien)   verif     résultat obtenu après une saisie du visiteur
--
-- Application : psql "$DATABASE_URL" -f sql/54_outils_suivi.sql   (relançable sans effet)
-- ============================================================

CREATE TABLE IF NOT EXISTS outils_suivi (
  jour         DATE NOT NULL,                    -- jour d'Alger
  outil        TEXT NOT NULL CHECK (char_length(outil) <= 20),
  action       TEXT NOT NULL CHECK (action IN ('vu', 'clic', 'exemple', 'verif')),
  emplacement  TEXT NOT NULL CHECK (char_length(emplacement) <= 20),
  n            INTEGER NOT NULL DEFAULT 1,
  PRIMARY KEY (jour, outil, action, emplacement)
);
