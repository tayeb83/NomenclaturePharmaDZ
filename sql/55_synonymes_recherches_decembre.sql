-- ============================================================
-- DwaDZ — Synonymes tirés des recherches sans résultat de décembre 2026 (/admin/recherches)
-- Chaque cible figure dans la nomenclature du 31 octobre 2026.
--
-- Application : psql "$DATABASE_URL" -f sql/55_synonymes_recherches_decembre.sql   (relançable sans effet)
-- ============================================================

INSERT INTO search_synonyms (term, term_norm, target, kind) VALUES
  ('simethicone', 'simethikon', 'SIMETICONE', 'populaire'),
  ('hyaluronique', 'hialuroniku', 'HYALURONATE', 'populaire'),
  ('acide hyaluronique', 'asidehialuroniku', 'HYALURONATE', 'populaire'),
  ('threxamique', 'threksamiku', 'TRANEXAMIQUE', 'populaire'),
  ('lyrica beker', 'lirikabeker', 'PREGABALINE BEKER', 'populaire'),
  ('lyrica bekker', 'lirikabeker', 'PREGABALINE BEKER', 'populaire')
ON CONFLICT (term, target) DO NOTHING;
