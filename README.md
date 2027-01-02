# JobScore Dashboard

[![CI](https://github.com/antonio-capel-dev/JobScore-Dashboard/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/antonio-capel-dev/JobScore-Dashboard/actions/workflows/ci.yml)

JobScore es un proyecto personal para centralizar ofertas de empleo tecnológico, evaluar su encaje mediante un modelo de lenguaje y seguir candidaturas. Automatiza tareas de búsqueda repetitivas sin decidir ni enviar candidaturas por el usuario.

**[Abrir demo en producción](https://job-score-dashboard-5wux.vercel.app)** · [Decisiones técnicas](docs/DECISIONES.md) · [Guía de desarrollo local](docs/EJECUCION_LOCAL.md)

![Captura real de la demo pública de JobScore: métricas y filtros](docs/dashboard-publico.jpg)

*Captura real de la demo pública, recortada a cabecera, métricas agregadas y filtros; no contiene ofertas individuales ni datos personales. La tarjeta muestra el umbral real disponible en esa ventana.*

## Problema

Las ofertas llegan de varios portales con formatos distintos, registros repetidos y descripciones incompletas. Revisarlas una a una resulta costoso. JobScore consolida la información, elimina duplicados y prioriza oportunidades para que una persona pueda revisarlas desde una sola interfaz.

## Arquitectura

```text
Fuentes de empleo → Python / pandas → CSV → API Express / TypeScript
                                                ├─ PostgreSQL (Supabase)
                                                ├─ LLM (OpenRouter)
                                                └─ Telegram
                                                ↓
                                            React (Vercel)
```

- **[scraper](scraper/)**: extracción y normalización de datos con Python y pandas.
- **[api](api/)**: importación CSV, limpieza, deduplicación, cola de ofertas pendientes y scoring. Express y TypeScript, alojada en Render.
- **[web](web/)**: filtros, tablas, gráficas Recharts y seguimiento mediante React, Vite y TypeScript.
- **[Base de datos](api/db/migrations/)**: PostgreSQL en Supabase con Auth y migraciones para controlar el acceso.

## Tres decisiones

1. **Deduplicar antes del LLM.** Se normalizan URLs y se comparan claves de empresa y título. Evita repetir trabajo y consume menos cuota. [Código](api/src/services/offerCleaning.service.ts).
2. **El modelo propone; el código acota.** Las reglas sobre años mínimos de experiencia, entre otras, se aplican después del scoring. Si el proveedor agota su cuota, las ofertas pendientes permanecen en la cola para otra ejecución. [Scoring](api/src/services/scoring.service.ts) · [Pipeline](api/src/services/pipeline.service.ts).
3. **La API controla la privacidad.** Las escrituras requieren autenticación. La vista pública conserva ofertas y puntuaciones, pero oculta fases, fechas de estado, notas, brechas y recomendaciones. No basta con esconder campos en React. [Visibilidad](api/src/services/offerVisibility.ts) · [Auth](api/src/middleware/auth.ts).

## Cómo ejecutarlo

Consulta primero la [guía local](docs/EJECUCION_LOCAL.md) para crear una base de pruebas, aplicar las migraciones y configurar variables. Los ejemplos no contienen credenciales reales.

```bash
# API: pruebas y comprobación de tipos
cd api && npm ci && npm test && npx tsc --noEmit

# Web (desde la raíz)
cd web && npm ci && npm run lint && npm run build
```

En dos terminales, ejecuta `npm run dev` en `api/` y `web/`, con la configuración local. No ejecutes ingestas contra producción.

La suite de main incluye pruebas de limpieza, puntuación, idempotencia, autorización y privacidad. Consulta [observabilidad](docs/OBSERVABILIDAD.md) para entender los recuentos de ingesta y la [hoja de ruta](docs/HOJA_DE_RUTA.md) para ver el desarrollo por etapas.

## Uso de IA y limitaciones

El producto usa OpenRouter (`openrouter/free` por defecto) para estimar la afinidad de una oferta. El resultado orienta, no sustituye la lectura del anuncio. Los portales pueden cambiar sus formatos, faltar descripciones y limitar las llamadas; la cola conserva pendientes cuando se agota la cuota y la observabilidad distingue errores de ausencia de novedades.

Buena parte del código se ha escrito con asistentes de IA, entre ellos Claude Code. El objetivo, el perfil de búsqueda y las prioridades del producto los marco yo. Las decisiones están documentadas y las reglas automatizadas cuentan con pruebas.
