# Checklist de despliegue (PR #26, revisión)

**No aplicar cambios a producción hasta revisar y autorizar explícitamente la migración y el merge.**

## Validación antes de publicar

- [x] Tests API y TypeScript, unitarios Python, web `test:demo`, lint y build.
- [x] Pruebas HTTP del control de acceso, repetición, enlace de una candidatura y motivo de cierre.
- [x] Dos lecturas reales del conector de acuses en modo de solo lectura y sin importación.
- [x] Migraciones en Supabase Staging independiente y con datos ficticios. RLS con acceso directo denegado a visitantes y autenticados. Repositorio real y usuario autenticado comprobados mediante test temporal con servicio de Supabase; eliminación posterior de las cuentas y la función temporales.
- [ ] Verificar clientes externos de `GET /offers`: la sesión de propietario tiene acceso completo, una clave de ingesta solo recibe hechos de las ofertas; el catálogo real ya no se ofrece de forma anónima. El seguimiento automatizado debe usar `GET /applications/summary` con una credencial separada de solo lectura. No enviar claves ni cambiar tareas activas durante la revisión. El frontend público (demo) no depende del endpoint real.
- [x] Comprobación previa en solo lectura: `application_events` aún no existe en producción y `offers` conserva los ocho campos legacy esperados. Repetir la verificación inmediatamente antes de migrar.
- [ ] Confirmar plan de despliegue del backend en Render y frontend en Vercel, variables y permisos ya configurados. No activar servicios de pago.

## Publicación, solo tras aprobación

1. Conservar referencia del último `main` estable y comprobar la versión desplegada de API/front. Registrar el método de vuelta a esa versión.
2. Aplicar primero la migración aditiva `supabase/migrations/20270101210000_application_events.sql` **una vez en producción** mediante un mecanismo de migración autorizado. Verificar esquema y RLS: propietario accede por backend, `anon`/`authenticated` no directamente, `service_role` solo `SELECT` + `INSERT` en el registro. No cargar acuses todavía.
3. Revisar la diferencia completa de la PR, estado de checks, cambios inesperados y compatibilidad. Confirmar con el propietario la fusión a `main`; no ejecutar el merge si falla un control. La automatización de plataforma puede iniciar despliegues al fusionar, por lo que la migración debe estar lista de antemano.
4. Verificar despliegues efectivos y `/health`, salida pública de demo sin datos reales, rechazo de `/offers` y `/applications` sin autorización, sesión del propietario y lectura de sus candidaturas anteriores. Probar una sola lectura controlada de Gmail sin `--enviar` y confirmar los cambios de forma privada.
5. Preparar conciliación inicial de candidaturas con evidencia de envío, deduplicación y vínculos exactos. Autorizar la carga real de afectación controlada por separado; después, programar la sincronización independiente del radar. No asignar motivos de rechazo sin evidencia.

## Si hay un fallo

- No fusionar si la prueba/migración falla.
- Si falla el despliegue tras la fusión, detener cualquier envío automatizado de eventos y volver a la versión estable del frontend y backend mediante rollback de plataforma o un revert revisado de la PR (sin force-push a `main`).
- Mantener la tabla aditiva intacta: el código anterior no la usa y así no se pierden eventos que ya se hubieran guardado. No revertir una migración eliminando datos.
- Documentar el fallo, comprobar las rutas y reintentar únicamente tras corregirlo en una nueva revisión.
