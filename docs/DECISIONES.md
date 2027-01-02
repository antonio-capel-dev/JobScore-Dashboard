# Decisiones técnicas y de producto — JobScore Dashboard

Registro de las decisiones tomadas en la refactorización del sistema de scoring (Fase 1) y del rediseño de la interfaz (Fase 2). Cada entrada explica qué se hizo, por qué y qué alternativa se descartó.

---

## Fase 1 · Perfil, reglas de scoring y calidad de datos (`/api`)

### 1.1 Perfil del candidato extraído a un módulo versionado (`perfilCandidato.ts`)
- **Qué se hizo:** Se sacó la descripción del perfil que antes vivía incrustada dentro de `construirPrompt()` a `api/src/services/perfilCandidato.ts`, con una constante `VERSION_PERFIL = 'v3-2026-11'`, tipos estrictos (`PerfilCandidato`) y un formateador `formatearPerfilParaPrompt()`.
- **Por qué:** El perfil cambia cada pocos meses conforme se consolidan nuevas tecnologías o cambia el objetivo laboral. Separar los datos del candidato de la lógica de llamada al LLM permite actualizar competencias sin tocar el motor de scoring ni arriesgar regresiones en el parseo del JSON o en los reintentos. Además, tener una versión explícita sienta la base para etiquetar cada oferta en Supabase (`0006_add_perfil_version.sql`).
- **Alternativa descartada:** Guardar el perfil en una tabla de Supabase o en un JSON externo cargado en tiempo de ejecución. Se descartó porque añade latencia, fallos de red/esquema y complejidad operativa innecesaria para un único candidato; un módulo TypeScript versionado en Git ya da trazabilidad completa en cada commit.

### 1.2 Calibración del prompt con anclas y regla de no-oferta (`scoring.service.ts`)
- **Qué se hizo:** Se actualizó el prompt con bandas claras (Plan A `>= 75`, Plan cercano `60–74`, descartes `< 45`, no-oferta `0`), se añadieron 3 anclas de calibración concretas y se conservó la regla 8 (los textos públicos no mencionan datos personales del candidato) junto a la regla del horario de tarde.
- **Por qué:** Con el prompt anterior, 32 de 65 ofertas activas obtenían 75 o más (inflación de notas) y un perfil personal de LinkedIn cuyo título era el nombre de una persona llegó a recibir 85 puntos. Dar ejemplos concretos con score esperado (few-shot ligero) ancla la escala del modelo gratuito mucho mejor que añadir más adjetivos abstractos.
- **Alternativa descartada:** Cambiar a un modelo de pago o hacer dos llamadas al LLM (una para clasificar si es oferta real y otra para puntuar). Se descartó para mantener el coste en 0 € y no dividir por dos el cupo diario gratuito de OpenRouter.

### 1.3 Reglas duras de experiencia en código (`aplicarReglasDuras`)
- **Qué se hizo:** Tras parsear la respuesta del LLM en `scoreOffer()`, se aplica `aplicarReglasDuras()`, que extrae el mínimo de años requeridos (`extraerAnosExperienciaMinimos`) y acota el resultado en código: `>= 3 años` implica `score <= 44` y `veredicto = 'No'`; `2 años` implica `score <= 74` y `veredicto` máximo `'Quizas'`. En rangos como `"1-3 años"` o `"entre 1 y 3 años"` se toma el límite inferior (`1`).
- **Por qué:** Los modelos gratuitos ocasionalmente ignoran una restricción numérica cuando el stack encaja muy bien. El principio es «el LLM propone y el código acota»: lo subjetivo (afinidad técnica, brecha) lo evalúa el modelo, pero las reglas binarias y deterministas se garantizan en código con tests unitarios.
- **Alternativa descartada:** Confiar únicamente en las instrucciones del prompt o lanzar una segunda llamada de verificación. Ambas fallan de forma probabilística y la segunda duplica el consumo de cuota.

### 1.4 Prefiltro ampliado con excepción para puestos mixtos (`csvImport.service.ts`)
- **Qué se hizo:** Se añadieron al descarte por título `Java/Spring`, `.NET/C#`, `Angular`, `WordPress`, `mantenimiento web` y `soporte/helpdesk`, pero solo cuando el título no menciona también `Python`, `IA/AI`, `datos/data`, `LLM` o `ML`. Además se filtran URLs de perfiles personales (`/in/`) y posts (`/posts/`, `/feed/`) de LinkedIn.
- **Por qué:** Cada oferta descartada antes de `scoreOffer()` ahorra una llamada del cupo diario gratuito de OpenRouter y evita ruido en base de datos. Mantener la excepción de puestos mixtos evita falsos negativos en roles híbridos (p. ej. *Backend Spring Boot / AI Integration* o *Soporte IA y Automatización*), donde el LLM sí aporta criterio.
- **Alternativa descartada:** Descartar siempre por palabra clave sin excepción de mixtos, o delegar todo el descarte al LLM. Lo primero perdería ofertas válidas de transición hacia IA; lo segundo quemaría cuota diaria en vacantes de Java o WordPress puras.

### 1.5 Limpieza pura y deduplicación en dos capas (`offerCleaning.service.ts`, `offers.repository.ts`, `pipeline.service.ts`)
- **Qué se hizo:** Se crearon funciones puras testeadas (`inferirModalidad`, `limpiarTitulo`, `limpiarEmpresa`, `claveDeduplicacion`, `limpiarOferta`, `deduplicarOfertas`) que se ejecutan en orden estricto al importar:
  1. `inferirModalidad` antes de recortar el título, para no perder etiquetas como `Híbrido` o `Remoto`.
  2. `limpiarTitulo` quita bloques finales de dirección y código postal (`- Málaga,Málaga,00000,ES`) y solo recorta la etiqueta residual `ciudad | modalidad` cuando había dirección pegada, evitando cortar títulos legítimos como `Data Engineer - Big Query - EY GDS Spain - Hybrid`.
  3. `limpiarEmpresa` sustituye el fallo de InfoJobs (`empresa === título`) por `'No indicada'`.
  4. Deduplicación por `url_oferta` y por `empresa + título normalizado` tanto dentro de cada CSV como contra lo ya guardado en Supabase (precargado en una única consulta `obtenerOfertasExistentesClaves()`). Cuando la empresa es `'No indicada'` o confidencial, la clave incluye ubicación y fuente para no fusionar vacantes distintas con títulos genéricos.
- **Por qué:** Ejecutar la limpieza antes de `filterOffers()` corrige un bug silencioso: una oferta marcada erróneamente como `presencial` en Madrid pero con `"Remoto"` en el título antes se descartaba por zona y ahora se recupera correctamente. Precargar claves existentes en una consulta evita 2N lecturas a Supabase por cada subida.
- **Alternativa descartada:** Añadir una restricción `UNIQUE(empresa, titulo_puesto)` en PostgreSQL. Se descartó porque cambiaría el esquema de producción sin migración previa, fallaría con datos sucios existentes y colisionaría con empresas `'No indicada'` en puestos genéricos.

### 1.6 Migración `perfil_version`, script de limpieza y evaluación manual sin ejecutar contra producción
- **Qué se hizo:**
  - `api/db/migrations/0006_add_perfil_version.sql` añade `perfil_version` y clasifica el histórico (`v1-web` / `v2-2026-11`), pero `guardarOferta()` todavía no inserta esa columna hasta que se aplique la migración en Supabase.
  - `api/db/migrations/cleanup_existing_offers.sql` separa un `SELECT` previo de conteo de impacto del bloque transaccional `BEGIN ... COMMIT`, protegiendo siempre ofertas con candidatura activa o notas.
  - `api/src/scripts/evalScoring.ts` (`npm run eval:scoring`) evalúa 12 ofertas sintéticas con sus rangos esperados fuera de la CI.
- **Por qué:** Proteger producción y el cupo diario de OpenRouter. Insertar una columna que aún no existe en Supabase rompería la ingesta de las 07:30, y ejecutar llamadas reales al LLM en CI fallaría en cuanto se agote el tier gratuito.
- **Alternativa descartada:** Ejecutar migraciones automáticamente al arrancar Express o meter `eval:scoring` en `npm test`. Ambas opciones mezclan despliegue/tests deterministas con efectos secundarios irreversibles o no deterministas.

---

## Fase 2 · Interfaz y modularización (`/web`)

- **Diseño:** tokens Tailwind 4 en `web/src/index.css`, fuentes IBM Plex locales y cifras tabulares. La paleta Midnight Slate distingue acciones, encaje y seguimiento privado. `useTheme()` alterna tema sin transiciones durante el cambio.
- **Jerarquía:** tabla densa expandible en escritorio y listado compacto en móvil; cabecera con métricas reales, filtros segmentados y analítica lateral en escritorio. La tarjeta de encaje usa 75+ si hay resultados, o 60+ con su cifra real; el filtro aplica el mismo umbral, sin alterar la puntuación ni el límite 74.
- **Filtros:** bandas reales (`Todas`, `60+`, `75+`) en lugar de un slider arbitrario; modalidad segmentada y panel plegable en móvil. Se prioriza la lectura rápida sin esconder funcionalidades.
- **Analítica:** tecnologías más pedidas en ofertas de `score >= 60` y volumen semanal. `calcularTopTecnologias()` combina `stack_tecnologico` y `tecnologias_coincidentes`, deduplicando por oferta incluso cuando LinkedIn deja un campo vacío. El embudo de candidaturas es privado.
- **Arquitectura:** `useFiltrosOfertas.ts` concentra filtros, ventana y orden; `ofertasMetricas.ts` concentra cálculos y exportación. `App.tsx` orquesta componentes especializados; no se necesita un almacén global de estado.
- **Privacidad:** el CSV público excluye fase y notas; el feedback y seguimiento personal están reservados a la vista privada. `GET /offers` omite valores de estado, notas, brecha principal y recomendación en vista pública. Los permisos se aplican en servidor, no únicamente en el diseño.
- **Feedback:** el reporte técnico global abre un borrador de GitHub Issues con contexto técnico y permite copiarlo; evita crear un endpoint público o guardar feedback en la base de datos. El seguimiento personal es distinto y usa `FeedbackStudio.tsx`.

## Bandeja privada de decisiones y captura duradera (diciembre de 2026)

- El lote válido se escribe en `offer_inbox` antes de confirmar la subida por HTTP.
  La clave es el identificador de InfoJobs/LinkedIn cuando existe o, si no, la URL.
- El scoring sigue siendo por cupo, pero las ofertas pendientes y los errores
  transitorios quedan guardados y se reintentan con la siguiente ingesta.
  A igual prioridad técnica se procesa primero InfoJobs. No se repuntúan ofertas
  ya guardadas tras un reinicio entre la escritura y la confirmación de la cola.
- La bandeja clasifica Postular/Aclarar/Descartar sin usar el número del modelo.
  No considera que «remoto», «junior» o una fecha reciente confirmen jornada,
  experiencia o vigencia. No propone volver a postular si existe un estado.
- Las descripciones se mantienen en el servidor; solo la sesión verificada de
  propietario puede leer la decisión y su evidencia breve. El contrato de
  `GET /offers` público no cambia. Aplica la migración `offer_inbox` antes del
  despliegue de la API. Sincronizar la fuente de InfoJobs sigue siendo un proceso
  aparte: la bandeja no crea nuevos scrapers ni cambia las alertas.

## Málaga primero y perfil del CV de diciembre (31 de diciembre de 2026)

- **La zona se aplica en código (`zona.service.ts`), no en el prompt.** El modelo valora
  el encaje técnico y después se suman 10 puntos a Málaga y se restan 10 al resto. Los
  topes por años de experiencia se aplican al final, así que Málaga no los salta.
- **La zona ordena, no descarta.** Una remota válida nunca baja de 45 (el umbral de
  visibilidad) por este ajuste, y un descarte técnico de Málaga sigue siéndolo.
- **Málaga va delante** en la cola de puntuación, la bandeja, la tabla web y `GET /offers`,
  que además admite `?zona=malaga|remoto|otra&dias=14&limite=25`. Los campos no cambian.
- **La bandeja muestra también las ofertas «Aclarar».** Antes solo se veían las «Postular»,
  que exigen datos que casi ningún anuncio publica, y parecía vacía.
- **Perfil `v4-2026-12`:** solo afirma lo que dice el CV. RAG, embeddings y agentes constan
  como formación. Las notas anteriores no se recalculan.
- **Adzuna:** la mitad de las 40 peticiones diarias se dedica a Málaga (antes, 5).
