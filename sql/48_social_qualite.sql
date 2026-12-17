-- ============================================================
-- DwaDZ — Qualité des publications Facebook
--   - lien_commentaire : le lien part en premier commentaire plutôt que dans
--                        la légende (la photo reste propre, la portée meilleure)
--   - variantes        : légendes proposées par la rédaction assistée (Claude),
--                        conservées pour pouvoir changer d'avis
--   - fb_stats         : réactions, commentaires, partages, portée, clics
--                        relevés sur Facebook après publication
--
-- Application : psql "$DATABASE_URL" -f sql/48_social_qualite.sql
-- ============================================================

ALTER TABLE social_content_queue
  ADD COLUMN IF NOT EXISTS lien_commentaire BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS variantes        JSONB,
  ADD COLUMN IF NOT EXISTS fb_stats         JSONB,
  ADD COLUMN IF NOT EXISTS fb_stats_at      TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS idx_social_content_queue_stats
  ON social_content_queue(published_at DESC)
  WHERE statut = 'publie' AND fb_post_id IS NOT NULL;

COMMENT ON COLUMN social_content_queue.lien_commentaire IS
  'Vrai : le lien est publié en premier commentaire, pas dans la légende.';
COMMENT ON COLUMN social_content_queue.variantes IS
  'Légendes proposées par la rédaction assistée : [{ton, langue, corps, alertes[]}].';
COMMENT ON COLUMN social_content_queue.fb_stats IS
  'Dernier relevé Facebook : {reactions, commentaires, partages, portee, clics}.';
