-- Migración 0006: versionar el perfil con el que se puntuó cada oferta
--
-- Motivo:
-- Hasta ahora la web distinguía "perfil anterior" comparando created_at contra una
-- fecha fija (2026-11-20T07:36:00Z en web/src/utils/vistaPublica.ts). Ese enfoque
-- no escala cuando entra una tercera versión de perfil (v3-2026-11) ni permite
-- auditar qué versión generó cada score.
--
-- NOTA: Ejecutar manualmente en el SQL Editor de Supabase cuando se apruebe.
-- Después de aplicarla, se podrá activar el guardado de `perfil_version` en
-- `api/src/db/offers.repository.ts`.

ALTER TABLE offers
    ADD COLUMN IF NOT EXISTS perfil_version text;

-- Backfill opcional para clasificar las ofertas ya existentes:
--   - Anteriores al cambio de perfil web -> IA/datos (20-nov-2026): 'v1-web'
--   - Desde el 20-nov-2026 en adelante (antes de v3):               'v2-2026-11'
UPDATE offers
SET perfil_version = CASE
    WHEN created_at < '2026-11-20T07:36:00Z'::timestamptz THEN 'v1-web'
    ELSE 'v2-2026-11'
END
WHERE perfil_version IS NULL;

CREATE INDEX IF NOT EXISTS idx_offers_perfil_version
    ON offers (perfil_version);
