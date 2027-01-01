# JobScore: registro privado de candidaturas (prototipo de revisión)
**Fecha:** 1 de enero de 2027 · **Base de trabajo:** commit `6ef953d` de main.
**Estado:** PR #26 en revisión. Esta rama contiene correcciones posteriores a la validación real de Gmail; no se ha fusionado a main, migrado la base real ni cargado candidaturas. No contiene acuses ni claves reales.

## Qué problema resuelve
Un radar de ofertas no equivale a un historial de candidaturas. Una oferta puede estar cerrada, ausente de un scraper o tener score bajo y, aun así, haberse solicitado. El registro privado es independiente de la clasificación, por lo que OpenClaw y el LLM pueden estar fuera de servicio sin impedir el seguimiento.

```text
Gmail (acuse laboral, solo lectura) / registro manual confirmado
  → Python: extraer y canonizar datos mínimos
  → API privada: validar, registrar eventos sin duplicados
  → Supabase: tabla privada application_events
  → React: Mis candidaturas (Kanban y estados independientes)
```

**Regla de oro:** guardar una candidatura no envía una candidatura. El acuse automático no es una respuesta humana. Sin identificador exacto queda por vincular; no forzamos una unión por empresa y título. Una oferta no verificada se conserva como pendiente, no se inventa el enlace.

## Archivos nuevos y modificados (rutas relativas al repositorio)

| Fichero | Qué hace y por qué |
|---|---|
| `scraper/src/conciliar_candidaturas.py` | Lector y parser de acuses, diferente al lector de alertas de Claude. Valida remitente y autenticación de Gmail, reconoce confirmaciones explícitas, conserva URL canónica e identificador hash, elimina parámetros personales y no guarda el MIME. Simulación por defecto; Gmail real y envío requieren flags diferentes. |
| `scraper/tests/test_conciliar_candidaturas.py` | Prueba emails ficticios, reenvíos, borradores, acuses, correos falsificados, links ambiguos, reintentos y casos de entrevista con/sin ID. |
| `scraper/tests/fixtures/candidatura_demo.eml` | Un correo completamente inventado para reproducir la simulación sin red. |
| `api/src/services/applicationLedger.service.ts` | Tipos y reglas de negocio. `canonicalJobUrl` identifica ofertas, `validateApplicationEvent` valida sin conservar propiedades privadas, `foldApplications` construye la fase que ve el propietario a partir de eventos y datos antiguos. |
| `api/src/services/applicationLedger.service.test.ts` | Pruebas de identidad, duplicados, cronología, datos inválidos y recuperación de registros anteriores por enlace exacto. |
| `api/src/db/applicationLedger.repository.ts` | Persiste y lee solo eventos mínimos; lote con idempotencia por clave, paginación y errores explícitos. Lee también estados existentes de offers, sin modificarlos. |
| `api/src/routes/applications.routes.ts` | GET privado (solo sesión del propietario), POST de eventos autorizado y POST de corrección manual de fase. El token de ingesta no sirve para leer candidaturas ni simular cambios manuales. |
| `api/src/routes/applications.routes.test.ts` | Prueba HTTP real local con base simulada: propietario permitido, ajeno/anónimo y clave de ingesta sin lectura, lote inválido rechazado y deduplicación. |
| `api/src/index.ts` | **Modificado:** monta las nuevas rutas, sin alterar los scrapers existentes. |
| `supabase/migrations/20270101210000_application_events.sql` | Tabla SQL separada con clave única y RLS; revoca acceso de anon y authenticated, de modo que únicamente el backend autorizado puede acceder. **No ejecutada.** |
| `web/src/api/applications.ts` | Funciones de cliente para leer y registrar procesos y cambiar una fase; todas con sesión autenticada. |
| `web/src/components/ApplicationBoard.tsx` | Panel privado: por verificar, enviadas, respuesta/prueba, entrevistas, ofertas y cerradas. No depende del score ni del filtro del radar. |
| `web/src/components/Header.tsx` | **Modificado:** añade el botón privado Mis candidaturas. |
| `web/src/App.tsx` | **Modificado:** muestra el panel solo con sesión y oculta los filtros de ofertas al abrirlo. |
| `docs/registro-candidaturas.md` | Esta explicación, límites y procedimiento de revisión. |

## Explicación técnica de tres decisiones

### 1. Identidad antes de puntuar
Un enlace de Indeed identifica el anuncio con `jk` y LinkedIn con el número de la oferta. Los parámetros de rastreo no forman parte del ID. Se valida el dominio y se crea una URL limpia. Los enlaces no reconocidos no se siguen: si el acuse no contiene una referencia inequívoca queda visible para revisión; la aplicación puede existir aunque no haya una oferta en el radar.

### 2. Idempotencia y estados
Al repetir el mismo correo se obtiene el mismo hash de evento. La clave primaria de PostgreSQL evita insertar el evento otra vez. Para agrupar se usa el ID canónico y no coincidencias blandas de nombre. El tablero conserva una secuencia y la fase más avanzada conocida; un acuse tardío no cambia una entrevista a enviada. Los estados de procesos antiguos se leen aparte y se fusionan por identificador exacto. El propietario puede corregir manualmente la fase. No se inventa fecha de envío en entradas antiguas cuyo único dato es la fecha del último cambio.

### 3. Privacidad y funcionamiento
El GET exige sesión del propietario y evita caché. Los eventos no guardan cuerpo, cabeceras, direcciones personales, contraseñas ni tokens. La clave del lector se mantiene local, no en GitHub. La tabla no forma parte del endpoint público de ofertas. La prueba se puede ejecutar sin OpenClaw, Gemini, ni OpenRouter.

## Cómo probarlo sin tocar producción

1. Trabajar en una copia de revisión, no en el checkout que usa el radar de las 7:30.
2. En la raíz de la copia: `python scraper/src/conciliar_candidaturas.py --fixture scraper/tests/fixtures/candidatura_demo.eml` (0 conexiones reales).
3. `python -m unittest discover -s scraper/tests` (instalar solo dependencias del archivo requirements.txt en un entorno virtual).
4. `cd api && npm ci && npm test && npx tsc --noEmit`.
5. En `web`: `npm ci && npm run lint && npm run build`.
6. Para una revisión real, primero levantar base de pruebas aislada, aplicar SQL ahí y conectar un backend de pruebas únicamente con credenciales de pruebas; verificar propietario/visitante, simultaneidad, recuperación y cambios de fase. No levantar la API original con entorno de producción por accidente: su entrada inicia cron existentes.

**Pruebas de esta copia realizadas:** 227 pruebas de API, 20 pruebas de Python y 5 pruebas de demo, TypeScript del backend correcto, lint y build de React correctos. El SQL se validó en un PostgreSQL embebido aislado. Cinco comprobaciones de integración adicionales (arnés local, transporte Supabase y autenticación simulados) conectaron las rutas y el repositorio reales a PostgreSQL: permisos/RLS, peticiones concurrentes, atomicidad del lote inválido, cambio de fase y acuse tardío. La prueba real de Gmail con la primera versión reveló casos no cubiertos por fixtures. En esta revisión se añadieron pruebas de regresión de búsqueda ASCII (incluye «Resumen»), solicitud externa pendiente, cabecera de autenticación inyectada, adjunto con mensaje reenviado, lectura IMAP PEEK e interrupción de lote, múltiples IDs, permisos y cambio de fase. Se comprobaron también dos acuses reales con el parser corregido en una cuenta conectada sin modificar los mensajes. Dos lecturas de la muestra del buzón profesional con el lector corregido dieron los mismos eventos y no modificaron los mensajes. El esquema se comprobó también en un proyecto Supabase de pruebas independiente, con datos ficticios. La autenticación real también se comprobó en staging con dos usuarios ficticios (3 pruebas HTTP con el servicio Auth real y repositorio simulado), y se ejecutó el repositorio de candidaturas exacto contra PostgREST staging en una función temporal autenticada: anónimo 401, usuario ajeno 403, propietario 200, primera inserción 1 y repetición 0. Se retiraron la función y las cuentas temporales después de comprobarlo. Falta validar compatibilidad de los clientes externos y el despliegue integrado en Render/Vercel. El build advierte del tamaño del bundle; la compilación terminó bien.

## Próximo paso: revisión y activación controlada
- Repetir la rutina corregida de correo de candidaturas en **solo lectura** usando la cuenta profesional autorizada, revisar firmas y formatos reales y ampliar plantillas (InfoJobs/Tecnoempleo/correos directos deben verificarse antes de automatizarlos). El lector actual reconoce seis emisores/canales y unas pocas plantillas; no garantiza capturar todos los procesos sin acuse. Una inscripción que exige completarse en otro portal queda por verificar.
- Las solicitudes hoy ausentes en JobScore se registrarán con evidencia ya confirmada, tras autorizar la primera importación real. El mecanismo de vinculación explícita permite al propietario confirmar empresa y URL exacta antes de agrupar procesos. No se fusiona por nombre; las fuentes sin enlace comprobable permanecen separadas.
- Revisar la migración y el endpoint en una base no productiva; solo después aprobar la publicación. No existe aún ninguna tarea activa para este lector.
- Para ejecución automática futura, una tarea independiente del radar en Windows (programador de tareas, no OpenClaw) con modo de simulación al principio, dos cuentas solo si ambas están autorizadas y credenciales locales. Si falla la torre, el resumen de Dot seguirá conciliando en lectura. Tras primer lote controlado y revisión, habilitar carga y métricas de capturadas/enviadas/duplicadas/pendientes. No se deben copiar secretos a GitHub.
- El conector de Claude de ofertas nuevas permanece aparte: `alertas_correo.py`, `alertas_ofertas.py`, `ingesta_alertas.py` en su copia local. No lo reescribimos ni rompemos lo que ya funciona.

## Vista privada y demo: comprobaciones de permisos
- `web/src/data/demoOffers.ts`: ocho ejemplos ficticios, sin enlaces ni acuses reales. No usa Supabase ni la API.
- `web/src/App.tsx` y `web/src/utils/accessRole.ts`: la sesión solo habilita el modo propietario si `GET /auth/role` lo verifica para el token actual. Al salir se desmonta el árbol privado.
- `api/src/controllers/offers.controller.ts`: `GET /offers` rechaza visitantes y cuentas ajenas antes de consultar la base. La clave de ingesta tiene una proyección explícita de campos de ofertas (`offerVisibility.ts`), no notas, estados, puntuaciones ni recomendaciones.
- `web/src/components/ApplicationBoard.tsx`: lista activa, cerradas/descartadas, por verificar y todas; filtro de origen, alternativa Kanban, vinculación explícita y motivo de cierre. No inventa motivos de rechazo. El antiguo estado «descartada» no acredita por sí solo un rechazo de empresa.
- `POST /applications/:key/link`: solo propietario, exige confirmar identidad y enlace canónico, usa hash idempotente y no cambia el estado de envío.
- `POST /applications/:key/status`: registra la fase y un motivo de cierre opcional (máx. 300 caracteres), solo propietario.
- `npm run test:demo` dentro de `web`: fixtures y verificación del rol. Pruebas API incluyen visitantes, cuentas ajenas, tokens inválidos, ingesta y propietario.
- Antes de desplegar: revisar clientes externos que utilicen `GET /offers` sin autenticación; deberán usar una clave existente con los permisos limitados. Probar autenticación y datos ficticios aislados, aplicar y comprobar migración compatible antes de fusionar. Nunca publicar credenciales ni datos de pruebas reales.

Los estados históricos conservan también el origen guardado y las notas antiguas bajo sesión propietaria. Las notas no se consideran automáticamente motivos de rechazo. Véase [lista de despliegue y retorno](despliegue-registro-candidaturas.md).

La coordinación entre asistentes se especifica en [compatibilidad de clientes](compatibilidad-clientes.md): credencial de ingesta separada de la credencial de seguimiento mínimo, acciones manuales reservadas a la sesión del propietario. El resumen no consulta notas históricas ni motivos de rechazo.
