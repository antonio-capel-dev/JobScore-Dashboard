# Desarrollo local e ingesta

Usa un proyecto de Supabase de pruebas independiente. No copies credenciales de producción, no ejecutes scripts de limpieza sobre datos reales y no actives notificaciones ni ingestas externas durante las pruebas.

## Configuración

- En Supabase, aplica las migraciones numeradas de [api/db/migrations](../api/db/migrations) en orden y después las de [supabase/migrations](../supabase/migrations) por fecha. **No ejecutes** `cleanup_existing_offers.sql`: es un procedimiento de limpieza separado. Crea una cuenta propietaria de pruebas mediante Supabase Auth.
- Copia [api/.env.example](../api/.env.example) a `api/.env`; configura `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `OWNER_EMAILS`, `INGEST_API_KEY` y `OPENROUTER_API_KEY` solo para el entorno de pruebas. El proveedor del modelo se puede configurar con `OPENROUTER_MODEL`, que por defecto es `openrouter/free`.
- Copia [web/.env.example](../web/.env.example) a `web/.env`; configura `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` y `VITE_API_URL=http://localhost:3000`.
- Si vas a realizar una ingesta real con Adzuna, el scraper necesita `ADZUNA_APP_ID` y `ADZUNA_APP_KEY`. No es necesario para los tests unitarios.
- La subida externa emplea `JOBSCORE_API_KEY`, con el mismo valor que `INGEST_API_KEY` del servidor de destino. El script [enviar_ofertas_render.js](../scraper/enviar_ofertas_render.js) apunta a producción: **no lo ejecutes en desarrollo**.
- `TELEGRAM_BOT_TOKEN` y `TELEGRAM_CHAT_ID` son opcionales para la notificación; déjalos sin configurar en pruebas. Configura `CRON_SCHEDULE` solo para el servicio aislado; el valor por defecto es `0 8 * * *`.

## Comprobar el backend sin servicios externos

```bash
cd api
npm ci
npm test
npx tsc --noEmit
```

En otra terminal, desde la raíz, ejecuta las pruebas Python:

```bash
python -m pip install -r scraper/requirements.txt
python -m unittest discover -s scraper/tests
```

## Arranque local

Desde `api`, ejecuta `npm run dev` y comprueba `http://localhost:3000/health`. El servidor crea una tarea programada al arrancar: usa una base de pruebas y no mantengas el proceso activo innecesariamente.

Desde `web`, ejecuta `npm ci`, `npm run dev`, `npm run lint` y `npm run build`.

## Ejecución opcional del pipeline

Solo con las credenciales de un entorno aislado, y cuando quieras hacer una prueba de integración con fuentes externas, puedes lanzar `python scraper/src/pipeline.py` desde la raíz. El pipeline completo incluye ingesta, scoring y alertas si están configuradas.

Rutas autenticadas de la API local: `POST /pipeline/run`, `POST /offers/import/adzuna`, `POST /offers/import/tecnoempleo` y `POST /offers/upload`. Usa la cabecera `x-api-key` con la clave local. No llames a estas rutas para comprobar que la web solo lee datos.
