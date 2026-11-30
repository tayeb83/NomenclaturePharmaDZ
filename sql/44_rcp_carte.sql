-- ============================================================
-- DwaDZ — Carte RCP « l'essentiel + sections repliées » :
-- faits épinglés dans « L'essentiel » et libellés traduits en arabe.
--
--   epingle     le fait figure dans l'encadré « L'essentiel » de la carte.
--               Sans fait épinglé publié, l'encadré est composé automatiquement
--               (doses maximales, contre-indications, interactions contre-indiquées
--               ou déconseillées, premier conseil).
--   libelle_ar  libellé en arabe, relu comme le libellé français ; affiché sur le
--               site en arabe. Vide : le libellé français s'affiche.
--
-- Prérequis : sql/26, sql/27, sql/43
-- Application : psql "$DATABASE_URL" -f sql/44_rcp_carte.sql
-- ============================================================

ALTER TABLE rcp_faits ADD COLUMN IF NOT EXISTS epingle    BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE rcp_faits ADD COLUMN IF NOT EXISTS libelle_ar TEXT;

ALTER TABLE rcp_faits DROP CONSTRAINT IF EXISTS rcp_faits_libelle_ar_check;
ALTER TABLE rcp_faits ADD CONSTRAINT rcp_faits_libelle_ar_check
  CHECK (libelle_ar IS NULL OR char_length(libelle_ar) BETWEEN 1 AND 200);
