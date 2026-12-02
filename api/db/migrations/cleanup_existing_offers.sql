-- Script de limpieza de datos ya guardados en `offers` (ejecución manual).
--
-- Uso recomendado en el SQL Editor de Supabase:
--   1. Ejecuta primero el BLOQUE 1 (solo SELECT) para revisar cuántas filas cambia cada regla.
--   2. Si los números encajan con lo esperado, ejecuta el BLOQUE 2 dentro de la transacción.
--   3. Ninguna oferta con candidatura activa (`estado_candidatura IS NOT NULL`) o `notas` se elimina
--      al deduplicar: siempre se conserva esa fila frente a copias sin seguimiento.

-- ============================================================================
-- BLOQUE 1 · PREVISUALIZACIÓN (solo lectura, no modifica datos)
-- ============================================================================

WITH base_limpia AS (
    SELECT
        id,
        url_oferta,
        empresa,
        titulo_puesto,
        ubicacion,
        modalidad,
        score,
        estado_candidatura,
        notas,
        -- Modalidad inferida desde título y ubicación
        CASE
            WHEN concat_ws(' ', titulo_puesto, ubicacion) ~* '\m(h[ií]brid[oa]|hybrid)\M' THEN 'hibrido'
            WHEN concat_ws(' ', titulo_puesto, ubicacion) ~* '\m(remot[eo]|teletrabajo)\M' THEN 'remoto'
            ELSE modalidad
        END AS modalidad_nueva,
        -- Título sin sufijo de dirección+CP ni etiqueta residual de ciudad+modalidad
        CASE
            WHEN titulo_puesto ~* '\s*([-–—|]\s*)?[^-–—|]*,\s*[^,]+,\s*\d{5}\s*,\s*[A-Z]{2}\s*$' THEN
                trim(regexp_replace(
                    regexp_replace(
                        regexp_replace(
                            titulo_puesto,
                            '\s*([-–—|]\s*)?[^-–—|]*,\s*[^,]+,\s*\d{5}\s*,\s*[A-Z]{2}\s*$',
                            '',
                            'i'
                        ),
                        '\s*([-–—|]\s*)+[A-Za-zÁÉÍÓÚÜÑáéíóúüñ\s]{2,40}?(\||\*\*|\/|[-–—])\s*(h[ií]brid[oa]|hybrid|remot[eo]|presencial|teletrabajo)\s*$',
                        '',
                        'i'
                    ),
                    '\s*[-–—|]+\s*$',
                    ''
                ))
            ELSE titulo_puesto
        END AS titulo_nuevo,
        -- Empresa corregida cuando viene igual al título (fallo InfoJobs)
        CASE
            WHEN trim(coalesce(empresa, '')) = ''
              OR lower(trim(empresa)) = lower(trim(titulo_puesto)) THEN 'No indicada'
            ELSE empresa
        END AS empresa_nueva
    FROM offers
),
duplicados AS (
    SELECT
        id,
        row_number() OVER (
            PARTITION BY
                lower(trim(empresa_nueva)),
                regexp_replace(lower(trim(titulo_nuevo)), '[^a-z0-9áéíóúüñ]+', ' ', 'g')
            ORDER BY
                (estado_candidatura IS NOT NULL OR coalesce(trim(notas), '') <> '') DESC,
                coalesce(score, -1) DESC,
                id ASC
        ) AS orden_dup
    FROM base_limpia
    WHERE lower(trim(empresa_nueva)) NOT IN ('no indicada', 'empresa confidencial', 'confidencial')
)
SELECT
    count(*) FILTER (WHERE modalidad_nueva IS DISTINCT FROM modalidad AND modalidad_nueva = 'hibrido') AS modalidad_a_hibrido,
    count(*) FILTER (WHERE modalidad_nueva IS DISTINCT FROM modalidad AND modalidad_nueva = 'remoto')  AS modalidad_a_remoto,
    count(*) FILTER (WHERE titulo_nuevo IS DISTINCT FROM titulo_puesto)                               AS titulos_a_limpiar,
    count(*) FILTER (WHERE empresa_nueva IS DISTINCT FROM empresa)                                    AS empresas_a_no_indicada,
    count(*) FILTER (WHERE url_oferta ~* 'linkedin\.com/(in|posts|feed)/')                            AS urls_no_oferta,
    (SELECT count(*) FROM duplicados WHERE orden_dup > 1)                                             AS duplicados_a_eliminar
FROM base_limpia;

-- ============================================================================
-- BLOQUE 2 · APLICACIÓN DE CAMBIOS (ejecutar solo tras revisar el BLOQUE 1)
-- ============================================================================

BEGIN;

-- 1. Corregir modalidad ANTES de limpiar títulos (para no perder las pistas del título)
UPDATE offers
SET modalidad = 'hibrido'
WHERE concat_ws(' ', titulo_puesto, ubicacion) ~* '\m(h[ií]brid[oa]|hybrid)\M'
  AND coalesce(modalidad, '') <> 'hibrido';

UPDATE offers
SET modalidad = 'remoto'
WHERE concat_ws(' ', titulo_puesto, ubicacion) !~* '\m(h[ií]brid[oa]|hybrid)\M'
  AND concat_ws(' ', titulo_puesto, ubicacion) ~* '\m(remot[eo]|teletrabajo)\M'
  AND coalesce(modalidad, '') <> 'remoto';

-- 2. Corregir empresa cuando coincide con el título original (fallo InfoJobs)
UPDATE offers
SET empresa = 'No indicada'
WHERE trim(coalesce(empresa, '')) = ''
   OR lower(trim(empresa)) = lower(trim(titulo_puesto));

-- 3. Limpiar sufijos de dirección + código postal + etiqueta residual de ciudad/modalidad en el título
UPDATE offers
SET titulo_puesto = regexp_replace(
    trim(regexp_replace(
        regexp_replace(
            regexp_replace(
                titulo_puesto,
                '\s*([-–—|]\s*)?[^-–—|]*,\s*[^,]+,\s*\d{5}\s*,\s*[A-Z]{2}\s*$',
                '',
                'i'
            ),
            '\s*([-–—|]\s*)+[A-Za-zÁÉÍÓÚÜÑáéíóúüñ\s]{2,40}?(\||\*\*|\/|[-–—])\s*(h[ií]brid[oa]|hybrid|remot[eo]|presencial|teletrabajo)\s*$',
            '',
            'i'
        ),
        '\s*[-–—|]+\s*$',
        ''
    )),
    '\s{2,}',
    ' ',
    'g'
)
WHERE titulo_puesto ~* '\s*([-–—|]\s*)?[^-–—|]*,\s*[^,]+,\s*\d{5}\s*,\s*[A-Z]{2}\s*$';

-- 4. Marcar como descartadas (score = 0, encaja_perfil = 'No') las URLs de perfiles/posts de LinkedIn
--    (No se borran para que la URL siga existiendo y el pipeline no vuelva a puntuarlas)
UPDATE offers
SET score = 0,
    encaja_perfil = 'No'
WHERE url_oferta ~* 'linkedin\.com/(in|posts|feed)/'
  AND estado_candidatura IS NULL;

-- 5. Eliminar duplicados con URL distinta pero misma empresa real + título normalizado,
--    conservando siempre la fila con candidatura/notas o, en su defecto, la de mayor score.
WITH duplicados AS (
    SELECT
        id,
        row_number() OVER (
            PARTITION BY
                lower(trim(empresa)),
                regexp_replace(lower(trim(titulo_puesto)), '[^a-z0-9áéíóúüñ]+', ' ', 'g')
            ORDER BY
                (estado_candidatura IS NOT NULL OR coalesce(trim(notas), '') <> '') DESC,
                coalesce(score, -1) DESC,
                id ASC
        ) AS orden_dup
    FROM offers
    WHERE lower(trim(empresa)) NOT IN ('no indicada', 'empresa confidencial', 'confidencial')
)
DELETE FROM offers
WHERE id IN (
    SELECT id FROM duplicados WHERE orden_dup > 1
)
AND estado_candidatura IS NULL
AND coalesce(trim(notas), '') = '';

COMMIT;
