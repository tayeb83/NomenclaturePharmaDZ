-- ============================================================
-- DwaDZ — RCP « de référence » déposés dans l'admin, et faits de la carte
-- « RCP en 30 s » (feux grossesse, allaitement, conduite, rein ; effets
-- indésirables par fréquence ; conseils au comptoir).
--
-- Un RCP de référence n'est pas publié par l'ANPP : il vient de l'ANSM (BDPM),
-- de l'EMA (EPAR), d'un laboratoire… Il est déposé pour une SUBSTANCE (rcp_dci)
-- et s'affiche sur toutes les fiches de cette DCI qui n'ont pas de RCP ANPP.
-- Portée restreinte : s'il a des lignes dans rcp_fiches (statut 'confirme'),
-- il ne s'affiche que sur ces fiches.
--
-- Même règle que pour l'ANPP : rien n'est recopié ni stocké. pdf_url est le lien
-- OFFICIEL de l'éditeur (BDPM, EPAR, site du laboratoire…), qui sert toujours la
-- version en vigueur ; une copie hébergée (Vercel Blob, Drive…) est refusée à la
-- saisie et n'est pas affichée. On garde la source, la version et des faits relus.
--
-- Faits :
--   feu       vert | orange | rouge : le feu affiché (grossesse, conduite, rein).
--             Vide pour un fait « grossesse » importé : il se déduit de la gravité.
--   frequence effets indésirables (rubrique 4.8), convention MedDRA.
--   portee    substance : vaut pour toutes les fiches de la DCI ;
--             produit   : excipients, conservation, dosage… seulement sur les
--                         fiches rattachées au document (rcp_fiches).
--
-- Prérequis : sql/26_rcp_anpp.sql, sql/27_rcp_faits.sql
-- Application : psql "$DATABASE_URL" -f sql/43_rcp_reference.sql
-- ============================================================

ALTER TABLE rcp_documents ADD COLUMN IF NOT EXISTS origine     VARCHAR(10) NOT NULL DEFAULT 'anpp';
ALTER TABLE rcp_documents ADD COLUMN IF NOT EXISTS source_type VARCHAR(12);   -- ansm | ema | anpp | laboratoire | autre
ALTER TABLE rcp_documents ADD COLUMN IF NOT EXISTS source_url  TEXT;          -- page officielle du document (facultatif)
ALTER TABLE rcp_documents ADD COLUMN IF NOT EXISTS depose_par  TEXT;

ALTER TABLE rcp_documents DROP CONSTRAINT IF EXISTS rcp_documents_origine_check;
ALTER TABLE rcp_documents ADD CONSTRAINT rcp_documents_origine_check CHECK (origine IN ('anpp', 'reference'));
ALTER TABLE rcp_documents DROP CONSTRAINT IF EXISTS rcp_documents_source_type_check;
ALTER TABLE rcp_documents ADD CONSTRAINT rcp_documents_source_type_check
  CHECK (source_type IS NULL OR source_type IN ('ansm', 'ema', 'anpp', 'laboratoire', 'autre'));

ALTER TABLE rcp_faits ADD COLUMN IF NOT EXISTS feu       VARCHAR(6);
ALTER TABLE rcp_faits ADD COLUMN IF NOT EXISTS frequence VARCHAR(14);
ALTER TABLE rcp_faits ADD COLUMN IF NOT EXISTS portee    VARCHAR(9) NOT NULL DEFAULT 'substance';

ALTER TABLE rcp_faits DROP CONSTRAINT IF EXISTS rcp_faits_feu_check;
ALTER TABLE rcp_faits ADD CONSTRAINT rcp_faits_feu_check CHECK (feu IS NULL OR feu IN ('vert', 'orange', 'rouge'));
ALTER TABLE rcp_faits DROP CONSTRAINT IF EXISTS rcp_faits_frequence_check;
ALTER TABLE rcp_faits ADD CONSTRAINT rcp_faits_frequence_check
  CHECK (frequence IS NULL OR frequence IN ('tres_frequent', 'frequent', 'peu_frequent', 'rare', 'tres_rare', 'indeterminee'));
ALTER TABLE rcp_faits DROP CONSTRAINT IF EXISTS rcp_faits_portee_check;
ALTER TABLE rcp_faits ADD CONSTRAINT rcp_faits_portee_check CHECK (portee IN ('substance', 'produit'));

ALTER TABLE rcp_faits ALTER COLUMN type TYPE VARCHAR(18);
-- Rejouer ce fichier après sql/49 (type 'indication') ne doit pas restreindre la liste.
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'rcp_faits_type_check' AND conrelid = 'rcp_faits'::regclass
      AND pg_get_constraintdef(oid) LIKE '%''indication''%'
  ) THEN
    ALTER TABLE rcp_faits DROP CONSTRAINT IF EXISTS rcp_faits_type_check;
    ALTER TABLE rcp_faits ADD CONSTRAINT rcp_faits_type_check
      CHECK (type IN ('dose', 'interaction', 'contre_indication', 'grossesse', 'conduite', 'rein', 'effet', 'conseil'));
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_rcp_documents_reference ON rcp_documents (rcp_id) WHERE origine = 'reference';
