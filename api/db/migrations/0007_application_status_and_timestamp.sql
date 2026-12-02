-- Migración 0007: añadir estado 'descartada' y fecha del último cambio de estado
--
-- 1. Amplía el CHECK de estado_candidatura para permitir 'descartada'.
-- 2. Añade estado_actualizado_en (TIMESTAMPTZ NULL) para registrar cuándo cambió
--    por última vez el estado de la candidatura (sin tocarse si solo cambian notas).
--
-- NOTA: Ejecutar manualmente en el SQL Editor de Supabase.

ALTER TABLE offers
    DROP CONSTRAINT IF EXISTS offers_estado_candidatura_check;

ALTER TABLE offers
    ADD CONSTRAINT offers_estado_candidatura_check
    CHECK (estado_candidatura IN ('enviada', 'respuesta', 'entrevista', 'oferta', 'descartada'));

ALTER TABLE offers
    ADD COLUMN IF NOT EXISTS estado_actualizado_en TIMESTAMPTZ NULL;
