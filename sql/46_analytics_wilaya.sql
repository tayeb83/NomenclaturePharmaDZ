-- ─────────────────────────────────────────────────────────────
-- Migration 46 — Analytics : wilaya des visiteurs d'Algérie
--
-- wilaya : code à deux chiffres (01 à 58), déduit par l'hébergeur (Vercel,
--          en-tête x-vercel-ip-country-region) de l'adresse IP, au moment de
--          la requête. Renseigné seulement quand le pays est DZ.
--
-- Minimisation (loi n° 18-07) : ni l'adresse IP ni la ville ne sont
-- stockées. La wilaya est une localisation approximative (les opérateurs
-- mobiles font souvent sortir le trafic par Alger) qui ne sert qu'aux
-- statistiques agrégées de la page Admin › Audience.
--
-- Idempotente :  psql "$DATABASE_URL" -f sql/46_analytics_wilaya.sql
-- ─────────────────────────────────────────────────────────────

ALTER TABLE page_visit_events ADD COLUMN IF NOT EXISTS wilaya VARCHAR(2);
