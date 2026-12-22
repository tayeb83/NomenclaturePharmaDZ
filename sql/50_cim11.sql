-- ============================================================
-- DwaDZ — Codes CIM-11 (MMS) des indications et contre-indications des RCP.
--
-- cim11_codes    : titres officiels de l'OMS (fr, ar), copiés sans modification par
--                  scripts/import_cim11.py. Licence CC BY-ND 3.0 IGO : afficher le code, le titre
--                  et l'URI, citer l'OMS, ne pas adapter les titres.
-- rcp_fait_codes : association faite par DwaDZ entre un fait et un code. « propose » ne s'affiche
--                  que dans l'admin ; « valide » exige un nom et s'affiche sur la fiche.
-- cim10_*        : table de passage de l'OMS, pour l'admin seulement (usage public non autorisé à ce jour).
--
-- Prérequis : sql/27 (et sql/49 pour les indications)
-- Application : psql "$DATABASE_URL" -f sql/50_cim11.sql
--               puis DATABASE_URL=... python scripts/import_cim11.py --apply
-- ============================================================

BEGIN;
CREATE TABLE IF NOT EXISTS cim11_codes (
  code         VARCHAR(20) PRIMARY KEY,
  uri          TEXT NOT NULL,
  titre_fr     TEXT NOT NULL,
  titre_ar     TEXT,
  chapitre     VARCHAR(4) NOT NULL,
  residuel     BOOLEAN NOT NULL DEFAULT FALSE,
  cim10_code   VARCHAR(20),
  cim10_titre  TEXT,
  version      VARCHAR(10) NOT NULL,
  -- absent de la dernière version importée : gardé pour les associations, jamais affiché ni proposé
  retire       BOOLEAN NOT NULL DEFAULT FALSE,
  -- titres normalisés (normaliserCim11 dans lib/cim11.ts, normaliser dans le script)
  recherche    TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS rcp_fait_codes (
  fait_id     BIGINT NOT NULL REFERENCES rcp_faits(id) ON DELETE CASCADE,
  code        VARCHAR(20) NOT NULL REFERENCES cim11_codes(code),
  relation    VARCHAR(8) NOT NULL CHECK (relation IN ('exact', 'large', 'proche')),
  statut      VARCHAR(8) NOT NULL DEFAULT 'propose' CHECK (statut IN ('propose', 'valide')),
  valide_par  TEXT,
  valide_le   TIMESTAMPTZ,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (fait_id, code),
  CHECK (statut <> 'valide' OR (valide_par IS NOT NULL AND btrim(valide_par) <> '' AND valide_le IS NOT NULL))
);
CREATE INDEX IF NOT EXISTS idx_rcp_fait_codes_code ON rcp_fait_codes (code) WHERE statut = 'valide';
COMMIT;
