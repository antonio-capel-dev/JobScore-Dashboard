# JobScore Dashboard

Pipeline Full-Stack e inteligente que extrae ofertas de empleo tech, evalúa su compatibilidad con perfil de desarrollador mediante IA (LLM), gestiona el embudo de candidaturas y notifica alertas en tiempo real a Telegram.

Despliegue en producción: [https://job-score-dashboard-5wux.vercel.app](https://job-score-dashboard-5wux.vercel.app)

---

## Arquitectura del Sistema

```text
 [Scraper Python] ➔ [API Node/Express] ➔ [OpenRouter IA (modelos gratuitos)]
                         │
                         ├─➔ [Supabase PostgreSQL + Auth]
                         ├─➔ [Telegram Bot API (Alertas)]
                         ├─➔ [node-cron (Ejecución Diaria 08:00 AM)]
                         └─➔ [Dashboard React (Vercel)]
```

1. **Scraper (`/scraper`)**: Script Python (API Adzuna + Integración OpenClaw/Tecnoempleo) que extrae ofertas tech en tiempo real, normalizando fechas, modalidad, stack y nivel de inglés a CSV.
2. **API Backend (`/api`)**: Servidor Express con TypeScript:
   - **Ingesta e Idempotencia:** Parseo de CSV con validación por `url_oferta` única en Supabase para evitar duplicados y ahorrar llamadas a la IA.
   - **Scoring IA:** Evaluación técnica del candidato (Score 0-100, tecnologías coincidentes, brecha principal y recomendación) usando OpenRouter (`openrouter/free` por defecto, configurable con `OPENROUTER_MODEL`).
   - **Telegram Notifier:** Alertas con formato HTML a Telegram para ofertas que superan el corte de afinidad ($\ge 45$ pts).
   - **Automatización (Cron):** Tarea programada con `node-cron` que se ejecuta diariamente a las 08:00 AM y endpoint manual `POST /pipeline/run`.
3. **Web Frontend (`/web`)**: Dashboard interactivo en React 19 + TypeScript + Vite + Tailwind CSS:
   - **KPIs Ejecutivos:** Total de ofertas, Top Matches ($\ge 75$), candidaturas en curso y salario medio del mercado.
   - **Buscador Universal:** Filtrado simultáneo por puesto, empresa, stack tecnológico o ciudad.
   - **Vista Dual:** Listado detallado colapsable y Tablero Kanban de seguimiento (*Sin postular*, *Enviada*, *Entrevista*, *Oferta*).
   - **Métricas con Recharts:** Gráficas de distribución por modalidad y embudo de selección.
   - **Vista pública de solo lectura:** cualquiera ve las ofertas, sus puntuaciones y las gráficas; las fases de candidatura, las notas y la edición quedan reservadas al propietario (Supabase Auth).

---

## Acceso y seguridad

| Quién | Qué puede hacer |
| :--- | :--- |
| Cualquier visitante | Ver ofertas, puntuaciones de la IA y gráficas. La API oculta las fases de candidatura y las notas. |
| Propietario (sesión de Supabase con un email de `OWNER_EMAILS`) | Ver todo, editar fases y notas, subir CSV, purgar ofertas y lanzar el pipeline. |
| Ingesta automatizada (cabecera `x-api-key` con `INGEST_API_KEY`) | Lo mismo que el propietario, para scripts y agentes sin sesión de navegador. |

- La API valida el token de Supabase en cada escritura (`api/src/middleware/auth.ts`) y falla en cerrado: si `OWNER_EMAILS` e `INGEST_API_KEY` no están configuradas, rechaza todas las escrituras.
- La tabla `offers` tiene Row Level Security activado y sin políticas (`api/db/migrations/0005_enable_rls_offers.sql`): la clave pública de Supabase no da acceso directo a los datos. La API usa la `service_role` key y el frontend nunca consulta la tabla.
- La interfaz no permite registrarse: solo iniciar sesión.

---

## Observabilidad de la ingesta (últimos 7 días)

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

---

## Stack Tecnológico

| Capa | Tecnologías |
| :--- | :--- |
| **Frontend** | React 19, TypeScript, Vite, Tailwind CSS v4, Recharts, `@supabase/supabase-js` |
| **Backend** | Node.js, Express, TypeScript, `node-cron`, `csv-parse`, `dotenv`, `cors` |
| **Testing** | Vitest (tests unitarios de servicios y del control de acceso del backend) |
| **Base de Datos & Auth** | Supabase (PostgreSQL) + Supabase Auth |
| **IA / LLM** | OpenRouter (`openrouter/free`, selector de modelos gratuitos) |
| **Alertas** | Telegram Bot API (Node.js `fetch` nativo) |
| **Despliegue** | **Vercel** (Frontend) + **Render** (API Backend) |

---

## Cómo uso la IA en este proyecto

La IA aparece en dos sitios distintos:

- **En el producto:** un LLM puntúa cada oferta. Las reglas que no deben depender del modelo, como los topes por años de experiencia, están en código (`aplicarReglasDuras`).
- **En el desarrollo:** buena parte del código se ha escrito con asistentes de IA, entre ellos Claude Code. Muchos de esos commits llevan su firma.

El objetivo, el perfil de búsqueda y las prioridades del producto los marco yo. Las decisiones técnicas, con su motivo y la alternativa descartada, están en [`docs/DECISIONES.md`](docs/DECISIONES.md). Las reglas de scoring, la limpieza de datos y el control de acceso tienen tests en Vitest.

---

## Variables de Entorno

### Backend (`api/.env`)
```env
PORT=3000
SUPABASE_URL=https://tu-proyecto.supabase.co
SUPABASE_SERVICE_ROLE_KEY=tu_service_role_key
OPENROUTER_API_KEY=sk-or-v1-tu_openrouter_key
TELEGRAM_BOT_TOKEN=tu_telegram_bot_token
TELEGRAM_CHAT_ID=tu_telegram_chat_id
CRON_SCHEDULE="0 8 * * *"
# Acceso de escritura: sin estas dos variables la API rechaza todas las escrituras
OWNER_EMAILS=tu_email_de_login@ejemplo.com
INGEST_API_KEY=clave_aleatoria_larga
```

### Scraper (`scraper/.env`)
```env
ADZUNA_APP_ID=tu_app_id
ADZUNA_APP_KEY=tu_app_key
```

### Script de subida (`scraper/enviar_ofertas_render.js`)
```env
# La misma clave que INGEST_API_KEY en la API
JOBSCORE_API_KEY=clave_aleatoria_larga
```

### Frontend (`web/.env`)
```env
VITE_SUPABASE_URL=https://tu-proyecto.supabase.co
VITE_SUPABASE_ANON_KEY=tu_anon_key_publica
VITE_API_URL=https://tu-api.onrender.com
```

---

## Tests Unitarios

El proyecto cuenta con suite de pruebas automatizadas con **Vitest**:

```bash
cd api
npm test
```

Cubre:
- Normalización de fechas de Tecnoempleo (`DD/MM/YYYY`) a formato ISO (`YYYY-MM-DD`).
- Extracción y saneamiento de JSON desde respuestas de LLM con bloques Markdown.
- Sanitización y escape HTML para prevención de inyecciones en mensajes de Telegram.
- Resolución dinámica de rutas de archivos CSV e idempotencia.
- Control de acceso: API key, token de Supabase, propietario frente a otros usuarios y vista pública sin datos privados.

---

## Ejecución del Pipeline

```bash
# Ejecutar scraper de Adzuna manualmente
python scraper/src/pipeline.py

# Disparar pipeline completo (Scraper + Ingesta + Scoring + Telegram)
curl.exe -X POST "http://localhost:3000/pipeline/run" -H "x-api-key: TU_INGEST_API_KEY"

# Importar fuente específica
curl.exe -X POST "http://localhost:3000/offers/import/adzuna" -H "x-api-key: TU_INGEST_API_KEY"
curl.exe -X POST "http://localhost:3000/offers/import/tecnoempleo" -H "x-api-key: TU_INGEST_API_KEY"
```

---

## Estado de la Hoja de Ruta

- [x] **Semana 1:** Tabla `offers` en Supabase, esqueleto API (`/health`), scaffold web con Tailwind CSS.
- [x] **Semana 2:** Ingesta CSV (Adzuna + Tecnoempleo), idempotencia por URL, scoring con IA a través de OpenRouter.
- [x] **Semana 3:** Dashboard con filtros (score, ubicación, modalidad), gráficas Recharts y tarjetas interactivas.
- [x] **Semana 4:** Embudo de candidaturas, Autenticación con Supabase Auth y Deploy continuo en Vercel y Render.
- [x] **Semana 5:** Notificaciones de Telegram y absorción de OpenClaw.
- [x] **Semana 6:** Automatización diaria con `node-cron`, testing unitario con Vitest y rediseño minimalista del Dashboard con Kanban.
- [x] **Semana 7:** Dashboard público de solo lectura y control de acceso en la API: escrituras solo del propietario y RLS en Supabase.
