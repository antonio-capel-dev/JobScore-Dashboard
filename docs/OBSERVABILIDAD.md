# Observabilidad de la ingesta (últimos 7 días)

En la vista privada (**Tu seguimiento**, servida por `GET /offers/decision-inbox` solo para la sesión del propietario y con `Cache-Control: private, no-store`), JobScore muestra un resumen por portal (empezando por **InfoJobs**) para responder por qué no aparecen ofertas junior nuevas:

| Cifra / campo | De dónde sale |
| :--- | :--- |
| **Última importación CSV / ejecución del scraper** | `public.ingestion_runs` (`estado = 'ok'`, filtrado por `portal` en los últimos 7 días). El campo `origen` distingue `importacion_csv` (subida externa por `POST /offers/upload`) de `scraper` (ingesta ejecutada por la API). Si solo hay CSV importados, se muestra **Sin datos del scraper**. |
| **Estado del portal** | Derivado en `captacionPortales.service.ts` desde `ingestion_runs` + `offer_inbox`: distingue **Falló** (último intento con `estado = 'fallo'`, nunca mostrado como 0 ofertas), **No se ejecutó**, **Sin novedades**, **Sin datos del origen** y **Con novedades**. |
| **Recibidas** | Filas leídas del CSV para ese portal antes del prefiltro (`analizarCsvDesdeTexto`), sumadas en `ingestion_runs` (`estado = 'ok'`). Es `—` si solo hubo fallos. |
| **Nuevas** | Filas insertadas realmente por primera vez en `public.offer_inbox` (`upsert` con `ignoreDuplicates: true`). Reenviar el mismo CSV suma `0` nuevas y las cuenta en duplicadas. |
| **Duplicadas** | Repetidas dentro del propio CSV + ya existentes en `offers` (por URL, `empresa + título` o agregador) + ya presentes en `offer_inbox`. |
| **Prefiltro** | Filas descartadas antes de entrar en la cola por las reglas existentes de `prepararOfertas` / `filterOffers` (seniority, stack fuera de alcance, presencial fuera de zona, etc.). |
| **Pendientes IA** | Filas de ese portal en `public.offer_inbox` (últimos 7 días) con `puntuada_en IS NULL`. Si se agota la cuota del modelo (`429`), permanecen aquí hasta la siguiente ejecución. |
| **Postular / Aclarar / Descartar** | Clasificación determinista de `decidirOferta()` sobre las capturas de los últimos 7 días en `offer_inbox`, sin llamadas adicionales al LLM. |

*(Aplicar la migración `supabase/migrations/20261218080000_ingestion_runs.sql` antes de desplegar la API.)*

