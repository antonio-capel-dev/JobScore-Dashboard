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

## Fase 2 · Rediseño de la interfaz y modularización (`/web`)

### 2.1 Sistema de tokens en Tailwind 4 (`@theme` en `web/src/index.css`) y tipografía `IBM Plex`
- **Qué se hizo:** Se definieron todos los colores, fuentes y radios en `@theme` dentro de `web/src/index.css` (escala neutra `stone`, un único acento teal petróleo `#0f766e`, escala semántica de score `75+` / `60–74` / `45–59`, radios máximos de `6–8 px`, cero sombras decorativas) y se alojaron en local `@fontsource/ibm-plex-sans` (400/500/600) y `@fontsource/ibm-plex-mono` (400/500). Ningún componente usa clases de color sueltas (`slate`, `blue`, `emerald`).
- **Por qué:** Unificar la paleta en `@theme` evita derivas visuales entre vistas y garantiza contraste AA (≥ 4,5:1) en todos los pares texto/fondo. `IBM Plex Sans` + `IBM Plex Mono` con `tabular-nums` están diseñadas para tablas técnicas densas y diferencian mejor `0/O` y `1/l/I` que la tipografía de sistema o `Inter`, desmarcando el panel de las plantillas genéricas generadas por IA. Alojarlas con `@fontsource` elimina dependencias de Google Fonts en tiempo de carga.
- **Alternativa descartada:** Instalar `shadcn/ui` o mantener `Inter` vía CDN con tarjetas `rounded-2xl` y sombras. Se descartó porque es precisamente el patrón visual que hace indistinguibles a los dashboards autogenerados y dificulta explicar decisiones de diseño propias en una entrevista.

### 2.2 Jerarquía centrada en el dato: tabla densa arriba y analítica a un lado
- **Qué se hizo:** Se eliminaron la fila de 4 tarjetas KPI (incluida la de salario medio, casi siempre vacía) y las gráficas previas (modalidad mal clasificada y distribución de score con una barra `< 45` permanentemente a cero). La cabecera plana resume los datos vivos en una línea (`Actualizado el … · N ofertas activas · M fuentes`), la barra de filtros es `sticky`, el listado pasa a tabla densa expandible en escritorio (2–3 líneas limpias en móvil, visible desde la primera pantalla) y la analítica vive en columna lateral a partir de `1280 px` (`xl`) y debajo del listado en pantallas menores.
- **Por qué:** Antes, ni en 1440×900 ni en 390×844 se veía una sola oferta sin hacer scroll. Un reclutador que abre un proyecto de portfolio evalúa en los primeros 5 segundos si el producto tiene datos reales y criterio visual; ver 8 ofertas en escritorio y 4–5 en móvil nada más entrar convierte el dashboard en una herramienta útil y no en un escaparate de cajas vacías.
- **Alternativa descartada:** Mantener tarjetas individuales por oferta (`OfferCard`) o colapsar las gráficas en pestañas ocultas. Las tarjetas desperdigaban información escaneable (score, empresa, modalidad, fecha) en varias alturas distintas; la tabla alinea columnas con cifras tabulares y las filas expandibles conservan el detalle sin recargar la lectura.

### 2.3 Controles discretos en lugar de slider y filtros plegables en móvil
- **Qué se hizo:** Se sustituyó el slider `0–100` por un control segmentado con los umbrales reales del modelo (`Todas` / `60+` / `75+`), modalidad como control segmentado (`Todas` / `Remoto` / `Híbrido` / `Presencial`), y en móvil (`< 768 px`) los controles secundarios se pliegan tras un botón `Filtros` con contador activo y zonas táctiles mínimas de `40 px`. Se eliminaron todos los emojis y flechas unicode usadas como iconos en favor de `lucide-react`.
- **Por qué:** El slider permitía elegir valores sin significado operativo (como `63` o `71`) cuando el sistema de scoring trabaja por bandas (`60+` Plan cercano, `75+` Plan A). Plegar filtros en móvil permite que el listado arranque en la primera pantalla sin sacrificar funcionalidad.
- **Alternativa descartada:** Mantener un `<select>` para modalidad y el slider para score, o mover los filtros a un modal lateral (drawer). Los controles segmentados reducen de dos clics a uno los filtros más frecuentes en escritorio y el panel inline plegable en móvil evita trampas de foco innecesarias.

### 2.4 Gráficas con señal real: «Tecnologías más pedidas (60+)» y «Ofertas nuevas por semana»
- **Qué se hizo:** Se sustituyeron las dos gráficas anteriores por: (1) barras horizontales de las 10 tecnologías más repetidas en ofertas con `score >= 60`, coloreando en acento las que aparecen en `tecnologias_coincidentes` y en neutro el resto; y (2) volumen semanal de ofertas nuevas para demostrar que el pipeline corre de forma continua. Al verificar contra datos reales se detectó que las ofertas de LinkedIn a menudo dejan vacío `stack_tecnologico` pero sí rellenan `tecnologias_coincidentes`, por lo que `calcularTopTecnologias()` y la fila expandida combinan ambos campos deduplicando por oferta. En vista privada se añade el embudo de candidaturas.
- **Por qué:** Responden a dos preguntas concretas que se hace tanto un candidato como un reclutador: qué pide el mercado que encaja con el perfil (y dónde están las brechas) y si el proyecto está vivo hoy o congelado con datos de demostración.
- **Alternativa descartada:** Conservar las gráficas de modalidad y tramos de score. La gráfica de score enseñaba una barra `< 45` siempre a cero (porque la API no devuelve ofertas `< 45`), y la de modalidad repetía una dimensión que ya se filtra directamente en la barra de herramientas.

### 2.5 Descomposición de `App.tsx` (de 923 a 190 líneas) y separación pública/privada
- **Qué se hizo:** Se extrajo la lógica de estado, ventana de 30 días, filtrado y ordenación a `web/src/hooks/useFiltrosOfertas.ts`, los cálculos puros y exportación CSV a `web/src/utils/ofertasMetricas.ts`, y la interfaz a componentes enfocados (`Header`, `FilterBar`, `OffersTable`, `OfferRow`, `AnalyticsPanel`, `KanbanBoard`, `AuthModal`), eliminando `OfferCard.tsx`. Además, `exportarOfertasACsv()` omite las columnas privadas (`Fase`, `Notas`) cuando se exporta desde la vista pública.
- **Por qué:** Un componente raíz de 923 líneas mezclaba autenticación, estado de filtros, exportación, gráficas, tabla y Kanban, haciendo arriesgado cualquier cambio. Dejar `App.tsx` en 190 líneas como orquestador puro y separar las métricas puras facilita testear y mantener cada pieza por separado.
- **Alternativa descartada:** Introducir Redux o Zustand para los filtros. Todo el estado de filtros pertenece a una única pantalla y se comparte con dos componentes hijos directos; un custom hook (`useFiltrosOfertas`) resuelve el problema sin añadir dependencias ni boilerplate.

### 2.6 Psicología del color (Midnight Slate + tríada semántica) y protagonismo del Feedback personal (`index.css`, `ScoreRing.tsx`, `FeedbackStudio.tsx`)
- **Qué se hizo:** Se evolucionó la paleta oscura de negro plano a **Midnight Slate** (`#0B0F19` / `#111827` / `#172033`, con alternativa clara perla fría) aplicando psicología del color por rol funcional:
  - **Indigo eléctrico (`#6366F1`):** identidad IA, acciones primarias y velocidad semanal del pipeline.
  - **Esmeralda → Cyan (`#10B981` → `#38BDF8`):** encaje alto (`75+`), skills coincidentes y anillos radiales SVG (`ScoreRing`), además de modalidad remota (`Sky`).
  - **Ámbar dorado cálido (`#F59E0B`):** reservado exclusivamente para **el espacio de feedback y seguimiento personal** (`FeedbackStudio.tsx`), con botón directo `Feedback` / `Notas` en cada fila privada, vista previa de notas sin expandir, selector interactivo de fase en 1 clic, atajos fechados (`CV enviado`, `Prueba técnica`, `Entrevista agendada`…) y guardado rápido con `Ctrl+Enter`.
  - Se añadieron una franja bento compacta clicable en cabecera (Top Match `75+`, Remoto, Skill #1 / Tu seguimiento), monogramas de empresa y preview de las 3 tecnologías principales directamente en cada fila.
  - `useTheme()` alterna `data-theme="dark" | "light"` desactivando transiciones CSS durante dos frames (`.theme-switching`) para un cambio instantáneo sin parpadeos.
- **Por qué:** Una paleta monocroma sobre negro puro resultaba demasiado árida para un producto de portfolio. Midnight Slate aporta profundidad y reduce fatiga visual, la tríada semántica permite leer el estado de un vistazo en menos de 3 segundos y reservar el color cálido (ámbar) únicamente para el feedback humano dirige inmediatamente la atención al área donde el candidato toma decisiones diarias.
- **Alternativa descartada:** Usar un único color de acento para todo o enterrar el cuadro de notas dentro de un acordeón neutro. Lo primero aplanaba la jerarquía visual y lo segundo añadía fricción al flujo principal del propietario (escribir feedback y avanzar fases).

### 2.7 Cabecera de marca estilo Neo-SaaS y sistema global de reporte de feedback (`Header.tsx`, `FeedbackDialog.tsx`)
- **Qué se hizo:** Se elevó la cabecera con línea de espectro superior de 2 px (`indigo → sky → esmeralda`), malla arquitectónica sutil, monograma `AC` con brillo interior, pill de estado en vivo y *wordmark* `JobScore` con degradado coherente con las gráficas. Además se añadió un canal global de reporte de feedback accesible desde la cabecera (`Feedback`), el pie de página y el atajo `Shift + F`, que captura automáticamente contexto técnico (vista, tema, ofertas visibles, viewport y URL) y genera un borrador pre-rellenado en GitHub Issues (con botón alternativo de copiar al portapapeles).
- **Por qué:** Refuerza el primer impacto del portfolio frente a reclutadores (inspirado en Linear, Raycast y Vercel) y ofrece un punto visible y funcional para recoger feedback real sin introducir nuevas tablas en Supabase ni exponer un endpoint público susceptible de spam.
- **Alternativa descartada:** Crear una tabla `feedback` y un endpoint `POST /feedback` sin autenticación. Se descartó para no alterar el esquema de producción (línea roja) y evitar vectores de spam sin captcha; GitHub Issues actúa como bandeja de triaje nativa del proyecto con autenticación incluida.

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
