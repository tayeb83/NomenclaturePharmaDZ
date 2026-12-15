-- ============================================================
-- DwaDZ — Substances de l'EMA (SMS, Substance Management Services) et leur lien
-- avec les substances de la nomenclature.
--
-- sms_substances : les substances SMS utiles au site (celles que la nomenclature cite,
--                  et leur substance parente) : nom, formule brute, masse molaire, InChIKey,
--                  codes EV (xEVMPD) et UNII. Pas de copie intégrale des 73 000 substances SMS.
-- dci_sms        : une substance de la nomenclature (libellé de la DCI découpé sur « + »,
--                  en majuscules, espaces simples) → la substance SMS correspondante.
--                    relation = 'exact'           : même nom, à l'écriture près (accents, ordre des mots,
--                                                  « chlorhydrate de » / « chlorhydrate »)
--                               'approche'        : même nom une fois le français rapproché de l'anglais
--                                                  (calcique → calcium, -ine → -in) : à relire
--                               'fraction-active' : seule la fraction active a été trouvée (sel ou hydrate absent de SMS)
--                    fraction_sms_id : la fraction active (substance parente SMS, ou la partie « exprimé en … »)
--                    source = 'auto' : calculé par scripts/import_sms_substances.py
--                             'manual' : corrigé à la main, jamais écrasé par l'import
--
-- Alimentation : DATABASE_URL=... python scripts/import_sms_substances.py --csv ema_sms_substance.csv --apply
-- Source : EMA, SPOR Substance Management Services (https://spor.ema.europa.eu/smswi)
--
-- Application : psql "$DATABASE_URL" -f sql/47_sms_substances.sql
-- ============================================================

CREATE TABLE IF NOT EXISTS sms_substances (
  sms_id          TEXT PRIMARY KEY,              -- 100000092798
  nom             TEXT NOT NULL,                 -- nom préféré SMS (anglais) : « Diclofenac potassium »
  nom_fr          TEXT,                          -- premier nom français SMS, s'il existe
  type_substance  TEXT,                          -- Chemical, Protein, Specified Substance Group 1…
  formule         TEXT,                          -- C14H10Cl2NO2.K
  masse_molaire   NUMERIC,                       -- g/mol
  inchikey        TEXT,                          -- KXZOIWWTXOCYKR-UHFFFAOYSA-M
  ev_code         TEXT,                          -- SUB…
  unii            TEXT,
  parent_sms_id   TEXT,                          -- substance parente (fraction active d'un sel)
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_sms_substances_inchikey ON sms_substances(inchikey);

CREATE TABLE IF NOT EXISTS dci_sms (
  substance         TEXT PRIMARY KEY,            -- « DICLOFENAC POTASSIQUE »
  sms_id            TEXT NOT NULL REFERENCES sms_substances(sms_id),
  relation          TEXT NOT NULL CHECK (relation IN ('exact', 'approche', 'fraction-active')),
  fraction_sms_id   TEXT REFERENCES sms_substances(sms_id),
  source            TEXT NOT NULL DEFAULT 'auto' CHECK (source IN ('auto', 'manual')),
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
