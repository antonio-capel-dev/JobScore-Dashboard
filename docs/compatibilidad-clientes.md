# Cooperación de clientes de JobScore mediante interfaces limitadas

JobScore separa tres responsabilidades. Las credenciales de servidor/usuarios nunca se copian al frontend público ni a un bot de captación.

| Cliente | Endpoint | Credencial | Datos / acciones |
|---|---|---|---|
| Demo pública | Fixtures del frontend | Ninguna | Datos ficticios, solo demostración |
| Propietario | `/offers`, `/applications` y acciones manuales | Sesión propietaria Supabase | Catálogo, valoración, notas, fases, vínculos y motivos completos |
| Radar / scraper | `GET /offers`, `POST /offers/upload`, `GET /offers/import-jobs/:id` | `x-api-key` (`INGEST_API_KEY`) | Hechos de ofertas, carga y progreso de importación |
| Lector de acuses | `POST /applications/events` | `x-api-key` (`INGEST_API_KEY`) | Eventos automáticos admitidos y validados, no edición manual |
| Asistente de seguimiento | `GET /applications/summary` | `x-tracking-key` (`TRACKING_API_KEY`, distinta) | Empresa, título, portales, fase, fechas, enlace canónico y revisión; sin notas, razones, cuerpo de correo ni escrituras |

## Adaptación de los clientes antes de la fusión

1. Las tareas del radar que usaban `GET /offers` sin credenciales deben usar la clave de ingesta que ya se encuentra en su entorno. No mostrar ni reenviar valores de claves. No depender de `score` ni de notas al leer el catálogo con esta clave.
2. Las tareas de seguimiento que antes utilizaban fases de `GET /offers` deben consultar el nuevo resumen privado. En el entorno del agente, usar `JOBSCORE_TRACKING_KEY`; en el backend, una nueva variable `TRACKING_API_KEY` con el mismo valor, **diferente** de `INGEST_API_KEY`. Si falta o coincide con la clave de ingesta, el endpoint devuelve 401. Configurar de forma segura tras aprobación y comprobar con datos ficticios antes de cambiar tareas activas.
3. No modificar notas ni estados históricos a ciegas: `PATCH /offers/:id/status`, alta manual, purga, kit y vínculo de candidaturas requieren sesión de propietario. El asistente puede sugerir acciones a partir del resumen; los acuses auténticos del lector de correo se registran mediante el contrato de eventos. Un mensaje solicitando aplicar no es un acuse.
4. Los scripts de carga y seguimiento de trabajos de importación no cambian de contrato y mantienen la clave de ingesta. Ejecutar su prueba de contrato en un entorno aislado con fixtures, no enviar ofertas reales durante la revisión.
5. Mantener el estado de cualquier tarea dependiente de la API anterior hasta desplegar y verificar el nuevo contrato. No quitar fuentes ni programaciones por error. Después, actualizar los consumidores auditados y verificar mediante una lectura autorizada; si falla, conservar la conciliación privada independiente.

## Ejemplos (solo en el entorno autorizado)

```powershell
# Variables de entorno configuradas de forma segura, nunca imprimir sus valores.
$catalogo = Invoke-RestMethod "$env:JOBSCORE_API_URL/offers" -Headers @{'x-api-key' = $env:JOBSCORE_API_KEY}
$resumen = Invoke-RestMethod "$env:JOBSCORE_API_URL/applications/summary" -Headers @{'x-tracking-key' = $env:JOBSCORE_TRACKING_KEY}
```

La separación permite coordinar varios asistentes sin que el fallo de uno impida consultar el historial o manejar el panel privado. La base de JobScore es la fuente de verdad, no las listas internas de un bot.
