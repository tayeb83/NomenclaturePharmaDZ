-- ─────────────────────────────────────────────────────────────
-- Migration 45 — Analytics : visiteurs uniques, sessions, appareils, pays
--
-- Jusqu'ici page_visit_events ne stockait qu'un chemin, un titre et un
-- referrer : impossible de distinguer « 100 pages vues » de « 100 personnes ».
-- Cette migration ajoute de quoi produire un dashboard d'audience complet
-- (visiteurs uniques, sessions, taux de rebond, durée, appareils, sources)
-- SANS cookie ni identifiant persistant :
--
--   visitor_hash : empreinte anonyme calculée côté serveur, à la manière de
--                  Plausible : SHA-256(sel secret + jour + IP + user-agent),
--                  tronquée. Le sel change chaque jour : un même visiteur
--                  n'est pas reconnaissable d'un jour à l'autre et l'IP n'est
--                  jamais stockée. Les « visiteurs uniques » sont donc
--                  comptés par jour (puis sommés sur une période).
--   device       : mobile | tablette | ordinateur (dérivé du user-agent)
--   browser, os  : famille du navigateur / système (Chrome, Android…)
--   country      : code pays ISO-2 fourni par l'hébergeur (en-tête Vercel)
--   source       : domaine du referrer externe, normalisé (google, facebook…)
--
-- Les lignes anciennes gardent ces colonnes à NULL : elles comptent toujours
-- comme pages vues, mais pas dans les visiteurs ni les sessions.
--
-- Idempotente :  psql "$DATABASE_URL" -f sql/45_analytics_visiteurs.sql
-- ─────────────────────────────────────────────────────────────

ALTER TABLE page_visit_events ADD COLUMN IF NOT EXISTS visitor_hash VARCHAR(24);
ALTER TABLE page_visit_events ADD COLUMN IF NOT EXISTS device       VARCHAR(12);
ALTER TABLE page_visit_events ADD COLUMN IF NOT EXISTS browser      VARCHAR(20);
ALTER TABLE page_visit_events ADD COLUMN IF NOT EXISTS os           VARCHAR(20);
ALTER TABLE page_visit_events ADD COLUMN IF NOT EXISTS country      VARCHAR(2);
ALTER TABLE page_visit_events ADD COLUMN IF NOT EXISTS source       VARCHAR(80);

-- Reconstitution des sessions (visiteur, ordre chronologique).
CREATE INDEX IF NOT EXISTS idx_page_visit_events_visitor
  ON page_visit_events(visitor_hash, created_at)
  WHERE visitor_hash IS NOT NULL;

SELECT column_name, data_type
FROM information_schema.columns
WHERE table_schema = 'public' AND table_name = 'page_visit_events'
ORDER BY ordinal_position;
