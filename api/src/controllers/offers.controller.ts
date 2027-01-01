import { Request, Response } from "express";
import { importJobs } from "../services/importJobs.service";
import { randomUUID } from "node:crypto";
import {
    actualizarEstadoCandidatura,
    existeOfertaPorUrl,
    guardarOfertaManual,
    obtenerIdOfertaPorUrl,
    obtenerOfertaPorId,
    obtenerOfertas,
    purgarOfertasDescartadas,
    type EstadoCandidatura,
    type ManualOfferInput,
} from "../db/offers.repository";
import {
    procesarFuente,
    ejecutarPipelineCompleto,
    capturarOfertas,
    puntuarBandeja,
    construirRegistrosIngesta,
    registrarIngestaSegura,
} from "../services/pipeline.service";
import { leerEntradasDecision } from "../db/offerInbox.repository";
import { leerIngestasRecientes } from "../db/ingestionRuns.repository";
import { construirBandeja } from "../services/decisionOferta.service";
import { construirResumenCaptacion, normalizarNombrePortal } from "../services/captacionPortales.service";
import { claveUrlOferta } from "../services/offerCleaning.service";
import { analizarCsvDesdeTexto, type AnalisisCsv, type ParsedOffer } from "../services/csvImport.service";
import { scoreOffer, type ScoringResult } from "../services/scoring.service";
import { apiKeyValida, identificarSolicitante, type Solicitante } from "../middleware/auth";
import { vistaIngesta } from "../services/offerVisibility";
import { ordenarYFiltrarListado, type FiltroListado } from "../services/zona.service";
import { generarKitCandidatura, MAX_DESCRIPCION } from "../services/kitCandidatura.service";
import { LimiteProveedorError } from "../services/scoring.service";

export const ESTADOS_CANDIDATURA_VALIDOS: readonly EstadoCandidatura[] = [
    'enviada',
    'respuesta',
    'entrevista',
    'oferta',
    'descartada',
];

function esEstadoValido(valor: unknown): valor is EstadoCandidatura {
    return typeof valor === 'string' && ESTADOS_CANDIDATURA_VALIDOS.includes(valor as EstadoCandidatura);
}

export function esUrlHttpValida(url: string): boolean {
    try {
        const parsed = new URL(url);
        return parsed.protocol === 'http:' || parsed.protocol === 'https:';
    } catch {
        return false;
    }
}

export type ResultadoValidacionManual =
    | { ok: true; datos: ManualOfferInput }
    | { ok: false; error: string };

export function validarOfertaManual(body: unknown): ResultadoValidacionManual {
    if (!body || typeof body !== 'object') {
        return { ok: false, error: 'El cuerpo de la petición es obligatorio' };
    }

    const raw = body as Record<string, unknown>;
    const titulo = typeof raw.titulo_puesto === 'string' ? raw.titulo_puesto.trim() : '';
    const empresa = typeof raw.empresa === 'string' ? raw.empresa.trim() : '';
    const url = typeof raw.url_oferta === 'string' ? raw.url_oferta.trim() : '';

    if (!titulo) {
        return { ok: false, error: 'El campo titulo_puesto es obligatorio' };
    }
    if (!empresa) {
        return { ok: false, error: 'El campo empresa es obligatorio' };
    }
    if (!url || !esUrlHttpValida(url)) {
        return { ok: false, error: 'El campo url_oferta es obligatorio y debe ser una URL http(s) válida' };
    }

    let stack: string[] = [];
    if (raw.stack_tecnologico !== undefined) {
        if (!Array.isArray(raw.stack_tecnologico) || !raw.stack_tecnologico.every((item) => typeof item === 'string')) {
            return { ok: false, error: 'El campo stack_tecnologico debe ser un array de textos' };
        }
        stack = raw.stack_tecnologico.map((s) => s.trim()).filter(Boolean);
    }

    let estado: EstadoCandidatura | null = null;
    if (raw.estado_candidatura !== undefined && raw.estado_candidatura !== null && raw.estado_candidatura !== '') {
        if (!esEstadoValido(raw.estado_candidatura)) {
            return {
                ok: false,
                error: 'Estado no válido. Usa: enviada, respuesta, entrevista, oferta o descartada',
            };
        }
        estado = raw.estado_candidatura;
    }

    const ubicacion = typeof raw.ubicacion === 'string' && raw.ubicacion.trim() ? raw.ubicacion.trim() : undefined;
    const modalidad = typeof raw.modalidad === 'string' && raw.modalidad.trim() ? raw.modalidad.trim() : undefined;
    const notas = typeof raw.notas === 'string' ? raw.notas.trim() || null : raw.notas === null ? null : undefined;

    return {
        ok: true,
        datos: {
            titulo_puesto: titulo,
            empresa,
            url_oferta: url,
            ubicacion,
            modalidad,
            stack_tecnologico: stack,
            estado_candidatura: estado,
            notas,
        },
    };
}

export async function importOffers(req: Request, res: Response) {
    const fuente = req.params.fuente as string;

    if (fuente !== 'adzuna' && fuente !== 'tecnoempleo') {
        return res.status(400).json({ error: "Fuente no válida. Usa 'adzuna' o 'tecnoempleo'" });
    }

    const parsedLimit = req.query.limit ? Number(req.query.limit) : NaN;
    const limitParam = !isNaN(parsedLimit) && parsedLimit > 0 ? parsedLimit : undefined;

    try {
        const resultado = await procesarFuente(fuente, limitParam);
        res.json(resultado);
    } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        console.error(`Error importando ofertas de ${fuente}:`, message);
        res.status(500).json({ error: message });
    }
}

export async function uploadOffersCsv(req: Request, res: Response) {
    const { csvText, portal } = req.body;
    const portalDeclarado = normalizarNombrePortal(typeof portal === 'string' ? portal : null);
    if (!csvText || typeof csvText !== 'string' || !csvText.trim()) {
        return res.status(400).json({ error: "El contenido del archivo CSV es obligatorio" });
    }

    let analisis: AnalisisCsv;
    try {
        analisis = analizarCsvDesdeTexto(csvText);
    } catch {
        await registrarIngestaSegura([{
            portal: portalDeclarado ?? 'csv',
            origen: 'importacion_csv',
            estado: 'fallo',
            recibidas: null,
            nuevas: null,
            duplicadas: null,
            descartadas_prefiltro: null,
            error_resumen: 'El CSV no se pudo leer.',
        }]);
        return res.status(400).json({ error: 'El CSV no se pudo leer.' });
    }

    const ofertasFiltradas = analisis.ofertas;
    let lote: Awaited<ReturnType<typeof capturarOfertas>>;
    try {
        // El 202 solo confirma un lote que ya se guardó, no una tarea en memoria.
        lote = await capturarOfertas(ofertasFiltradas);
    } catch (error) {
        console.error('[Upload] No se pudo guardar la captura:', error);
        const portalesFallidos = Object.keys(analisis.porPortal);
        const objetivos = portalesFallidos.length ? portalesFallidos : [portalDeclarado ?? 'csv'];
        await registrarIngestaSegura(objetivos.map(p => ({
            portal: p,
            origen: 'importacion_csv',
            estado: 'fallo',
            recibidas: null,
            nuevas: null,
            duplicadas: null,
            descartadas_prefiltro: null,
            error_resumen: 'No se pudo guardar la captura en base de datos.',
        })));
        return res.status(503).json({ error: 'No se confirmó la captura. Puedes volver a subir el CSV sin duplicar registros.' });
    }

    await registrarIngestaSegura(construirRegistrosIngesta('importacion_csv', analisis, lote, portalDeclarado ?? 'csv'));

    const jobId = randomUUID();

    importJobs.set(jobId, {
        status: 'processing',
        total: ofertasFiltradas.length,
        saved: 0,
        duplicates: 0,
        discarded: 0,
        errors: 0,
        message: 'Captura guardada. Evaluando ofertas con IA.'
    });

    res.status(202).json({
        jobId,
        mensaje: 'Captura guardada. Evaluando ofertas con IA',
        capturadas: lote.capturadas,
        total: ofertasFiltradas.length
    });

    // Procesar en background (la conexión HTTP ya se cerró)
    puntuarBandeja(lote).then(resultado => {
        const job = importJobs.get(jobId);
        if (!job) return;

        job.saved = resultado.saved ?? 0;
        job.captured = resultado.capturadas ?? 0;
        job.duplicates = resultado.omitidas;
        job.discarded = resultado.discardedByScore ?? 0;
        job.errors = resultado.errors ?? 0;
        job.pending = resultado.pendientes ?? 0;
        job.status = 'completed';
        job.message = job.errors > 0
            ? 'Importación finalizada con errores en algunas ofertas.'
            : job.pending > 0
                ? `Importación parcial: quedan ${job.pending} ofertas para la siguiente subida (cupo diario del modelo).`
                : 'Importación finalizada';

        console.log(`[Upload] Finalizado: `, job);
    }).catch(err => {
        const job = importJobs.get(jobId);

        if (job) {
            job.status = 'failed';
            job.message = 'El envío está guardado. La puntuación podrá reanudarse en la siguiente ingesta.';
        }

        console.error('[Upload] Error en procesamiento background:', err);
    });
}

export async function getDecisionInbox(_req: Request, res: Response) {
    try {
        const [{ capturas, ofertas, pendientes }, ingestas] = await Promise.all([
            leerEntradasDecision(),
            leerIngestasRecientes(7),
        ]);
        const evidencia = new Map(capturas.map(f => [f.clave, f]));
        const urls = new Set(ofertas.map(o => claveUrlOferta(o.url_oferta)));
        const entradas = [
            ...ofertas.map(o => {
                const f = evidencia.get(claveUrlOferta(o.url_oferta));
                return { ...o, description: f?.oferta.description };
            }),
            ...capturas.filter(f => !urls.has(f.clave)).map(f => ({
                ...f.oferta, pendiente: f.puntuada_en === null,
            })),
        ];
        return res.set('Cache-Control', 'private, no-store').json({
            ...construirBandeja(entradas),
            pendientes,
            captacion: construirResumenCaptacion(ingestas, capturas),
        });
    } catch (error) {
        console.error('[Bandeja] No se pudo cargar:', error);
        return res.status(503).json({ error: 'No se pudo cargar la bandeja. Inténtalo de nuevo.' });
    }
}

export async function createManualOffer(req: Request, res: Response) {
    const validacion = validarOfertaManual(req.body);
    if (!validacion.ok) {
        return res.status(400).json({ error: validacion.error });
    }

    const { datos } = validacion;

    const yaExiste = await existeOfertaPorUrl(datos.url_oferta);
    if (yaExiste) {
        const idExistente = await obtenerIdOfertaPorUrl(datos.url_oferta);
        return res.status(409).json({
            error: 'Ya existe una oferta registrada con esa URL',
            id: idExistente,
        });
    }

    let scoring: ScoringResult | null = null;
    if (req.query.puntuar === 'true') {
        const hoy = new Date().toISOString().split('T')[0];
        const ofertaParaScoring: ParsedOffer = {
            fecha_scrape: hoy,
            fecha_publicacion: hoy,
            fuente: 'manual',
            encaja_perfil: null,
            empresa: datos.empresa,
            titulo_puesto: datos.titulo_puesto,
            categoria: 'IA',
            ubicacion: datos.ubicacion || 'No especificada',
            modalidad: datos.modalidad || 'no especificado',
            salario_min: null,
            salario_max: null,
            experiencia_requerida: null,
            stack_tecnologico: datos.stack_tecnologico ?? [],
            nivel_ingles: 'no especificado',
            url_oferta: datos.url_oferta,
        };
        try {
            scoring = await scoreOffer(ofertaParaScoring);
        } catch (error) {
            const message = error instanceof Error ? error.message : 'Error puntuando la oferta con IA';
            return res.status(502).json({ error: message });
        }
    }

    try {
        const creada = await guardarOfertaManual(datos, scoring);
        return res.status(201).json(creada);
    } catch (error) {
        const message = error instanceof Error ? error.message : 'Error guardando la oferta manual';
        return res.status(500).json({ error: message });
    }
}

export async function triggerPipeline(req: Request, res: Response) {
    try {
        const resultado = await ejecutarPipelineCompleto();
        res.json({ mensaje: "Pipeline completado", resultado });
    } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        console.error("Error ejecutando pipeline:", error);
        res.status(500).json({ error: message });
    }
}

export async function purgeLowScoreOffers(req: Request, res: Response) {
    try {
        const eliminadas = await purgarOfertasDescartadas();
        res.json({ mensaje: `Se eliminaron ${eliminadas} ofertas descartadas de Supabase`, eliminadas });
    } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        res.status(500).json({ error: message });
    }
}

/** Filtros opcionales de lectura: ?zona=malaga|remoto|otra&dias=14&limite=25. Un valor no válido se ignora. */
export function leerFiltroListado(query: Request['query'] = {}): FiltroListado {
    const entero = (valor: unknown) => typeof valor === 'string' && /^[1-9]\d{0,3}$/.test(valor) ? Number(valor) : undefined;
    const { zona } = query;
    return {
        zona: zona === 'malaga' || zona === 'remoto' || zona === 'otra' ? zona : undefined,
        dias: entero(query.dias),
        limite: entero(query.limite),
    };
}

export async function getOffers(req: Request, res: Response) {
    // El visitante únicamente utiliza datos ficticios en la web. Nunca llega a la consulta real.
    res.setHeader('Vary', 'Authorization, x-api-key');
    res.setHeader('Cache-Control', 'private, no-store');
    const claveIngesta = apiKeyValida(req.get('x-api-key'));
    let solicitante: Solicitante;
    try { solicitante = await identificarSolicitante(req, false); }
    catch { return res.status(503).json({error:'No se pudo verificar el acceso'}); }
    if (solicitante !== 'propietario' && !claveIngesta) {
        return res.status(solicitante==='otro'?403:401).json({error:'El catálogo real requiere acceso autorizado'});
    }
    const data=await obtenerOfertas();
    const ofertas=ordenarYFiltrarListado(data,leerFiltroListado(req.query));
    return res.json(solicitante==='propietario'?ofertas:ofertas.map(vistaIngesta));
}

/** La UI pregunta al servidor, no deduce el rol por tener una sesión. */
export async function getRole(req: Request,res: Response) {
    res.setHeader('Vary','Authorization');
    res.setHeader('Cache-Control','private, no-store');
    try {
        const role=await identificarSolicitante(req,false);
        return res.json({role:role==='propietario'?'owner':'visitor'});
    } catch { return res.status(503).json({error:'No se pudo verificar el acceso'}); }
}

export async function updateOfferStatus(req: Request, res: Response) {
    const id = Number(req.params.id);
    if (isNaN(id) || id <= 0) {
        return res.status(400).json({ error: "ID de oferta no válido" });
    }

    const estado = req.body.estado_candidatura;
    const notas = req.body.notas;

    // La clave de ingesta ya no puede leer notas antiguas. No permitimos que
    // una automatización las sobrescriba a ciegas ni las borre con null.
    if(notas!==undefined&&apiKeyValida(req.get('x-api-key'))){
        return res.status(403).json({error:'Las notas solo se editan mediante la sesión del propietario'});
    }

    const estadoAceptado = estado === undefined || estado === null || estado === '' || esEstadoValido(estado);
    if (!estadoAceptado) {
        return res.status(400).json({
            error: "Estado no válido. Usa: enviada, respuesta, entrevista, oferta o descartada",
        });
    }

    const estadoFinal = estado === '' ? null : estado;
    const estadoActualizadoEn = await actualizarEstadoCandidatura(id, estadoFinal, notas);
    res.json({
        mensaje: 'Oferta actualizada con éxito',
        ...(estadoFinal !== undefined ? { estado_actualizado_en: estadoActualizadoEn } : {}),
    });
}

/**
 * Prepara el kit de candidatura de una oferta (solo propietario).
 * Body opcional: { descripcion } con el texto de la oferta pegado a mano, porque no se guarda en la BD.
 * No escribe nada en la base de datos.
 */
export async function createApplicationKit(req: Request, res: Response) {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({ error: "ID de oferta no válido" });
    }

    const descripcion = req.body?.descripcion;
    if (descripcion !== undefined && typeof descripcion !== 'string') {
        return res.status(400).json({ error: "La descripción debe ser texto" });
    }
    if (typeof descripcion === 'string' && descripcion.length > MAX_DESCRIPCION) {
        return res.status(400).json({ error: `La descripción no puede pasar de ${MAX_DESCRIPCION} caracteres` });
    }

    try {
        const oferta = await obtenerOfertaPorId(id);
        if (!oferta) {
            return res.status(404).json({ error: "Oferta no encontrada" });
        }
        res.json(await generarKitCandidatura(oferta, descripcion));
    } catch (error: any) {
        if (error instanceof LimiteProveedorError) {
            return res.status(429).json({ error: "El modelo gratuito ha llegado a su límite. Prueba en unos minutos." });
        }
        console.error('[Kit] Error generando el kit de candidatura:', error.message);
        res.status(502).json({ error: "No se pudo generar el kit. Inténtalo de nuevo." });
    }
}

export function getImport(req: Request, res:Response) {
    const jobId = req.params.jobId;

    if (typeof jobId !== 'string') {
        return res.status(400).json({
            error: 'El identificador de importación no es válido'
        });
    }

    const job = importJobs.get(jobId);

    if (!job) {
        return res.status(404).json({
            error: 'No se encuentra el seguimiento de esta importación, el servidor puede haberse reiniciado'
        });
    }

    return res.json(job);
}
