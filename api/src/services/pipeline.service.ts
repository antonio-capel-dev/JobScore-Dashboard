import fs from "node:fs";
import path from "node:path";
import { exec } from "node:child_process";
import { promisify } from "node:util";
import { AnalisisCsv, analizarCsv, ParsedOffer, parseOffersCsvFromText } from "./csvImport.service";
import { claveDeduplicacion, claveUrlOferta, esFuenteInfoJobs, limpiarOferta } from "./offerCleaning.service";
import { scoreOffer, ScoringResult, LimiteProveedorError, extraerAnosExperienciaMinimos } from "./scoring.service";
import { sendOfferNotification } from "./telegram.service";
import { existeOfertaPorUrl, guardarOferta, obtenerOfertasExistentesClaves, obtenerPuestosRecientes } from "../db/offers.repository";
import { guardarEnBandeja, marcarPuntuada, pendientesBandeja } from "../db/offerInbox.repository";
import { registrarIngestas, type OrigenIngesta, type RegistroIngesta } from "../db/ingestionRuns.repository";
import { normalizarPortal } from "./captacionPortales.service";
import { zonaDeOferta } from "./zona.service";
import { RegistroDePuestos, aplicarTopeSinDescripcion } from "./normalizacion.service";

const execAsync = promisify(exec);

export interface ProcessSourceResult {
    total: number;
    puntuadas: number;
    omitidas: number;
    resultados: ScoringResult[];
    duplicates?: number;
    scored?: number;
    discardedByScore?: number;
    errors?: number;
    saved?: number;
    results?: ScoringResult[];
    // Ofertas nuevas que no se puntuaron en esta ejecución (cupo diario); se intentan en la siguiente
    pendientes?: number;
    capturadas?: number;
}

const PALABRAS_PRIORITARIAS = /\b(python|data|datos|ia|ai|ml|llm|llms|rag|genai|machine learning|analyst|analista|bi|etl|automatizaci[oó]n|automation)\b/gi;

// Por encima de cualquier coincidencia técnica: una oferta de Málaga nunca espera detrás de una remota
const PRIORIDAD_MALAGA = 100;

/**
 * Cuánto se parece una oferta al objetivo (IA, datos, Python). Las de Málaga van siempre primero. Las coincidencias en el título valen el doble.
 * Sirve para gastar primero el cupo diario del modelo en las ofertas con más pinta de encajar.
 */
export function prioridadOferta(offer: ParsedOffer): number {
    const contar = (texto: string) => new Set((texto.match(PALABRAS_PRIORITARIAS) ?? []).map(p => p.toLowerCase())).size;
    const titulo = offer.titulo_puesto ?? '';
    const base = contar(titulo) * 2 + contar((offer.stack_tecnologico ?? []).join(' '));
    const local = zonaDeOferta(offer) === 'malaga' ? PRIORIDAD_MALAGA : 0;
    if (base === 0) return local;
    const anos = extraerAnosExperienciaMinimos(offer);
    if ((anos !== null && anos >= 3) || /\b(?:senior|staff|principal|lead)\b/i.test(titulo)) return -1;
    const junior = /\b(?:junior|jr|trainee|graduate|entry[- ]level|becari[oa]|pr[aá]cticas)\b/i.test(titulo);
    return local + base + (junior || (anos !== null && anos <= 1) ? 4 : 0);
}

function leerEntero(nombre: string, porDefecto: number): number {
    const valor = Number(process.env[nombre]);
    return process.env[nombre] !== undefined && process.env[nombre] !== '' && Number.isFinite(valor) && valor >= 0
        ? valor
        : porDefecto;
}

const esperar = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));


export function obtenerRutaCsv(fuente: string): string | null {
    if (fuente === 'tecnoempleo') {
        if (process.env.CSV_PATH_TECNOEMPLEO && fs.existsSync(process.env.CSV_PATH_TECNOEMPLEO)) {
            return process.env.CSV_PATH_TECNOEMPLEO;
        }
        const rutaOpenClaw = 'D:/OPENCLAW-DATOS-IMPORTANTES-GUARDADOS/empleos_tech_ia_web.csv';
        if (fs.existsSync(rutaOpenClaw)) {
            return rutaOpenClaw;
        }
        return '../scraper/data/empleos_tech_ia_web.csv';
    }

    if (fuente === 'adzuna') {
        if (process.env.CSV_PATH_ADZUNA && fs.existsSync(process.env.CSV_PATH_ADZUNA)) {
            return process.env.CSV_PATH_ADZUNA;
        }
        const rutaOpenClaw = 'D:/OPENCLAW-DATOS-IMPORTANTES-GUARDADOS/ofertas_adzuna.csv';
        if (fs.existsSync(rutaOpenClaw)) {
            return rutaOpenClaw;
        }
        const dirOutput = '../scraper/output';
        if (fs.existsSync(dirOutput)) {
            const archivos = fs.readdirSync(dirOutput)
                .filter(f => f.startsWith('ofertas_') && f.endsWith('.csv'))
                .sort()
                .reverse();
            if (archivos.length > 0) {
                return path.join(dirOutput, archivos[0]);
            }
        }
        return '../scraper/output/ofertas_2026-07-01.csv';
    }

    return null;
}

export async function ejecutarScraperPython(): Promise<{ success: boolean; output: string }> {
    try {
        console.log("[Pipeline] Ejecutando scraper de Python para Adzuna...");
        const scraperPath = path.resolve(process.cwd(), '../scraper/src/pipeline.py');
        const cwd = path.resolve(process.cwd(), '../scraper');
        
        const { stdout, stderr } = await execAsync(`python "${scraperPath}"`, { cwd });
        console.log("[Pipeline] Scraper terminado:\n", stdout);
        if (stderr) console.warn("[Pipeline] Advertencias del scraper:", stderr);
        return { success: true, output: stdout };
    } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        console.error("[Pipeline] Error ejecutando scraper de Python:", message);
        return { success: false, output: message };
    }
}

export interface LoteCapturado {
    total: number;
    capturadas: number;
    omitidas: number;
    duplicates: number;
    nuevas: Set<string>;
    porPortal: Record<string, { nuevas: number; duplicadas: number }>;
}

function sumarPortalLote(
    mapa: Record<string, { nuevas: number; duplicadas: number }>,
    portal: string,
) {
    return (mapa[portal] ??= { nuevas: 0, duplicadas: 0 });
}

export async function capturarOfertas(ofertas: ParsedOffer[]): Promise<LoteCapturado> {
    if (!ofertas.length) return { total: 0, capturadas: 0, omitidas: 0, duplicates: 0, nuevas: new Set(), porPortal: {} };
    let omitidas = 0;

    // Precarga en una sola consulta las URLs y claves (empresa + título normalizado) ya guardadas
    const existentes = await obtenerOfertasExistentesClaves();
    const urlsGuardadas = new Set<string>();
    const clavesGuardadas = new Set<string>();
    for (const item of existentes) {
        if (item.url_oferta) urlsGuardadas.add(claveUrlOferta(item.url_oferta));
        const clave = claveDeduplicacion(item.empresa, item.titulo_puesto, item.ubicacion ?? '', item.fuente);
        if (clave) clavesGuardadas.add(clave);
    }

    // Puestos recientes, para detectar la misma oferta publicada en otro portal (incluidos agregadores)
    const puestosVistos = new RegistroDePuestos();
    for (const puesto of await obtenerPuestosRecientes()) {
        puestosVistos.anadir(puesto.titulo_puesto, puesto.empresa);
    }
    let duplicadasEntrePortales = 0;

    // 1. Fuera las que ya están en la base de datos (por URL, por empresa+título o publicadas en otro portal)
    //    y las repetidas dentro del mismo lote, sin gastar llamadas al modelo
    const nuevas: ParsedOffer[] = [];
    const urlsVistas = new Set<string>();
    const clavesVistas = new Set<string>();
    const porPortal: Record<string, { nuevas: number; duplicadas: number }> = {};

    for (const rawOffer of ofertas) {
        const offer = limpiarOferta(rawOffer);
        const portal = normalizarPortal(offer);

        const urlClave = claveUrlOferta(offer.url_oferta);
        if (urlsVistas.has(urlClave) || urlsGuardadas.has(urlClave)) {
            omitidas++;
            sumarPortalLote(porPortal, portal).duplicadas++;
            continue;
        }

        const clave = claveDeduplicacion(offer.empresa, offer.titulo_puesto, offer.ubicacion, offer.fuente);
        if (clave && (clavesVistas.has(clave) || clavesGuardadas.has(clave))) {
            omitidas++;
            sumarPortalLote(porPortal, portal).duplicadas++;
            continue;
        }

        if (await existeOfertaPorUrl(offer.url_oferta)) {
            omitidas++;
            sumarPortalLote(porPortal, portal).duplicadas++;
            continue;
        }

        // La misma oferta publicada en otro portal con otra URL (mismo puesto y empresa, o agregador)
        if (puestosVistos.contiene(offer.titulo_puesto, offer.empresa)) {
            omitidas++;
            duplicadasEntrePortales++;
            sumarPortalLote(porPortal, portal).duplicadas++;
            continue;
        }

        urlsVistas.add(urlClave);
        if (clave) clavesVistas.add(clave);
        puestosVistos.anadir(offer.titulo_puesto, offer.empresa);
        nuevas.push(offer);
    }

    const filasPorPortal = new Map<string, Array<{
        clave: string;
        oferta: ParsedOffer;
        prioridad: number;
        preferida: boolean;
    }>>();
    for (const offer of nuevas) {
        const portal = normalizarPortal(offer);
        const grupo = filasPorPortal.get(portal) ?? [];
        grupo.push({
            clave: claveUrlOferta(offer.url_oferta),
            oferta: { ...offer, description: offer.description?.slice(0, 20_000) },
            prioridad: prioridadOferta(offer),
            preferida: esFuenteInfoJobs(offer),
        });
        filasPorPortal.set(portal, grupo);
    }

    let capturadas = 0;
    const clavesNuevas = new Set<string>();
    for (const [portal, filas] of filasPorPortal) {
        const insertadas = await guardarEnBandeja(filas);
        capturadas += insertadas;
        const contadores = sumarPortalLote(porPortal, portal);
        contadores.nuevas += insertadas;
        contadores.duplicadas += filas.length - insertadas;
        for (const f of filas) clavesNuevas.add(f.clave);
    }

    return {
        total: ofertas.length,
        capturadas,
        omitidas: omitidas + nuevas.length - capturadas,
        duplicates: duplicadasEntrePortales,
        nuevas: clavesNuevas,
        porPortal,
    };
}

export function construirRegistrosIngesta(
    origen: OrigenIngesta,
    analisis: AnalisisCsv,
    lote: LoteCapturado,
    portalPorDefecto?: string | null,
): RegistroIngesta[] {
    const portales = new Set<string>([
        ...Object.keys(analisis.porPortal),
        ...Object.keys(lote.porPortal),
    ]);
    if (!portales.size && portalPorDefecto) portales.add(portalPorDefecto);

    return [...portales].map((portal) => {
        const parseo = analisis.porPortal[portal];
        const captura = lote.porPortal[portal];
        const nuevas = captura?.nuevas ?? 0;
        const duplicadas = (parseo?.duplicadasLote ?? 0) + (captura?.duplicadas ?? 0);
        const descartadas = parseo?.descartadasPrefiltro ?? 0;
        return {
            portal,
            origen,
            estado: 'ok',
            recibidas: parseo?.recibidas ?? (nuevas + duplicadas + descartadas),
            nuevas,
            duplicadas,
            descartadas_prefiltro: descartadas,
        };
    });
}

export async function registrarIngestaSegura(registros: RegistroIngesta[]): Promise<void> {
    try {
        await registrarIngestas(registros);
    } catch (error) {
        console.error('[Ingesta] No se pudo guardar la auditoría de ejecución:', error);
    }
}

let puntuacionEnCurso: Promise<unknown> = Promise.resolve();

export function puntuarBandeja(lote: LoteCapturado): Promise<ProcessSourceResult> {
    const tarea = puntuacionEnCurso.then(() => puntuarPendientes(lote));
    puntuacionEnCurso = tarea.catch(() => undefined);
    return tarea;
}

async function puntuarPendientes(lote: LoteCapturado): Promise<ProcessSourceResult> {
    const resultados: ScoringResult[] = [];
    let guardadas = 0;
    let descartadasPorScore = 0;
    let fallidas = 0;
    const maxLlamadas = Math.min(100, Math.floor(leerEntero('SCORING_MAX_POR_EJECUCION', 40)));
    const esperaMs = leerEntero('SCORING_DELAY_MS', 3500);
    const { filas: aPuntuar, total } = await pendientesBandeja(maxLlamadas);
    let pendientes = total;

    for (let i = 0; i < aPuntuar.length; i++) {
        const entrada = aPuntuar[i];
        const offer = entrada.oferta;
        try {
            // Si el proceso anterior se reinició entre guardar y marcar, no vuelve a gastar cuota.
            if (!lote.nuevas.has(entrada.clave) && await existeOfertaPorUrl(offer.url_oferta)) {
                await marcarPuntuada(entrada.clave);
                pendientes--;
                continue;
            }
            // Sin descripción la nota no puede pasar de 74: el modelo solo ha visto el título
            const ofertaScored = aplicarTopeSinDescripcion(offer, await scoreOffer(offer));
            // Se guarda también la descartada para no volver a puntuarla mañana; la vista solo muestra score >= 45
            await guardarOferta(offer, ofertaScored);
            await marcarPuntuada(entrada.clave);
            resultados.push(ofertaScored);
            pendientes--;

            if (ofertaScored.score >= 45 && ofertaScored.veredicto !== 'No') {
                guardadas++;
                try {
                    await sendOfferNotification(offer, ofertaScored);
                } catch (error) {
                    console.error('Oferta guardada, pero falló la notificación de Telegram', error);
                }
            } else {
                descartadasPorScore++;
                console.log(`[Pipeline] Oferta descartada por afinidad insuficiente (${ofertaScored.score} pts): ${offer.titulo_puesto}`);
            }
        } catch (error) {
            if (error instanceof LimiteProveedorError) {
                console.warn(`[Pipeline] Límite de OpenRouter alcanzado (${error.status}). Quedan ${pendientes} ofertas para la siguiente ejecución.`);
                break;
            }
            fallidas++;
            console.log(`[Pipeline] Error procesando oferta:`, error);
        }

        if (i < aPuntuar.length - 1) {
            await esperar(esperaMs);
        }
    }

    return {
        total: lote.total,
        puntuadas: resultados.length,
        omitidas: lote.omitidas,
        capturadas: lote.capturadas,
        resultados,
        saved: guardadas,
        duplicates: lote.duplicates,
        discardedByScore: descartadasPorScore,
        errors: fallidas,
        pendientes
    };
}

export async function procesarOfertas(ofertas: ParsedOffer[]): Promise<ProcessSourceResult> {
    return puntuarBandeja(await capturarOfertas(ofertas));
}

export async function procesarFuente(fuente: 'adzuna' | 'tecnoempleo', limit?: number): Promise<ProcessSourceResult> {
    const ruta = obtenerRutaCsv(fuente);
    if (!ruta || !fs.existsSync(ruta)) {
        const mensaje = `Archivo CSV no encontrado para ${fuente} en la ruta esperada: ${ruta}`;
        await registrarIngestaSegura([{
            portal: fuente,
            origen: 'scraper',
            estado: 'fallo',
            recibidas: null,
            nuevas: null,
            duplicadas: null,
            descartadas_prefiltro: null,
            error_resumen: mensaje.slice(0, 240),
        }]);
        throw new Error(mensaje);
    }

    console.log(`[Pipeline] Procesando ${fuente} desde archivo: ${ruta}`);
    try {
        const analisis = analizarCsv(ruta);
        const ofertasAProcesar = limit ? analisis.ofertas.slice(0, limit) : analisis.ofertas;
        const lote = await capturarOfertas(ofertasAProcesar);
        await registrarIngestaSegura(construirRegistrosIngesta('scraper', analisis, lote, fuente));
        return puntuarBandeja(lote);
    } catch (error) {
        await registrarIngestaSegura([{
            portal: fuente,
            origen: 'scraper',
            estado: 'fallo',
            recibidas: null,
            nuevas: null,
            duplicadas: null,
            descartadas_prefiltro: null,
            error_resumen: (error instanceof Error ? error.message : String(error)).slice(0, 240),
        }]);
        throw error;
    }
}

export async function ejecutarPipelineCompleto() {
    console.log("[Pipeline] === Iniciando ciclo completo de ingesta diaria ===");
    
    // 1. Extraer ofertas frescas de Adzuna con Python
    await ejecutarScraperPython();

    // 2. Procesar Adzuna
    let resAdzuna: ProcessSourceResult | null = null;
    try {
        resAdzuna = await procesarFuente('adzuna');
    } catch (e) {
        console.error("[Pipeline] Error procesando Adzuna:", e instanceof Error ? e.message : String(e));
    }

    // 3. Procesar Tecnoempleo (OpenClaw)
    let resTecnoempleo: ProcessSourceResult | null = null;
    try {
        resTecnoempleo = await procesarFuente('tecnoempleo');
    } catch (e) {
        console.error("[Pipeline] Error procesando Tecnoempleo:", e instanceof Error ? e.message : String(e));
    }

    // Si una fuente no entregó CSV, la cola de días anteriores sigue siendo procesable.
    const reanudacion = !resAdzuna && !resTecnoempleo ? await procesarOfertas([]) : null;
    console.log("[Pipeline] === Ciclo de ingesta finalizado ===");
    return {
        reanudacion,
        adzuna: resAdzuna,
        tecnoempleo: resTecnoempleo,
        timestamp: new Date().toISOString()
    };
}

export async function procesarTextoCsv(contenidoCsv: string): Promise<ProcessSourceResult> {
    const ofertasAProcesar = parseOffersCsvFromText(contenidoCsv);
    console.log(`[Pipeline] Procesando ${ofertasAProcesar.length} ofertas recibidas por subida directa CSV`);

    return procesarOfertas(ofertasAProcesar);
}
