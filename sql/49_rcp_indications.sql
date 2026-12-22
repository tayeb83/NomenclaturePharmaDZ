-- ============================================================
-- DwaDZ — Indications des RCP (rubrique 4.1) : nouveau type de fait « indication ».
--
-- Même règle que les autres faits : court, avec sa page, brouillon puis publié par un
-- relecteur. Portée « produit » par défaut (choisie par l'application) : une indication
-- change avec le dosage, la forme ou le pays, elle ne vaut pas pour toute la substance.
-- population (déjà présente pour les doses) sert aussi aux indications.
--
-- Prérequis : sql/43_rcp_reference.sql (et sql/44 pour l'arabe)
-- Application : psql "$DATABASE_URL" -f sql/49_rcp_indications.sql
-- ============================================================

BEGIN;
ALTER TABLE rcp_faits DROP CONSTRAINT IF EXISTS rcp_faits_type_check;
ALTER TABLE rcp_faits ADD CONSTRAINT rcp_faits_type_check
  CHECK (type IN ('dose', 'interaction', 'contre_indication', 'grossesse', 'conduite', 'rein', 'effet', 'conseil', 'indication'));
COMMIT;
