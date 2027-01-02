# Fuentes del catálogo y recencia

El scraper de Adzuna asigna `fuente: "Adzuna"` explícitamente. En CSV antiguos sin columna de origen, el importador asignaba `CSV Subido`. El dashboard normaliza únicamente esa etiqueta genérica al leer ofertas: un hostname de Adzuna con protocolo HTTP(S), sin credenciales y con dominio delimitado (adzuna.es, adzuna.com o adzuna.co.uk y sus subdominios) muestra Adzuna; el resto muestra Importación manual. Se conservan las fuentes explícitas y los campos originales de fecha.

La normalización está en `web/src/utils/fuentesOfertas.ts`. El lector web aplica la función sin escribir en la API ni en la base de datos. El filtro y el resumen cuentan las mismas etiquetas. Las entradas manuales siguen siendo filtrables, pero no se contabilizan como portales identificados.

La tarjeta de fuentes del dashboard público se calcula por defecto sobre las **ofertas publicadas en los últimos 30 días**, con la misma ventana temporal existente. Ampliar el histórico, o entrar como propietario, muestra el catálogo total y sus portales de anuncios más antiguos; la cabecera indica ese alcance. La cantidad de fuentes recientes no demuestra cuántos procesos de ingesta se ejecutaron: un proceso correcto puede haber recibido solo duplicados, anuncios antiguos o descartes por prefiltro. No debe alterarse una fecha para que aparezca una fuente en la ventana reciente.

Las ejecuciones de ingesta y su resultado se observan por separado en la [documentación de observabilidad](OBSERVABILIDAD.md). No se consulta la base de datos desde el navegador ni se modifica el origen histórico guardado.

Pruebas: `cd web && npm run test:fuentes`.
