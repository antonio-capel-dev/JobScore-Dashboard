import { Request, Response } from "express";
import { importJobs } from "../services/importJobs.service";
import { randomUUID } from "node:crypto";
import { 
    actualizarEstadoCandidatura, 
    obtenerOfertaPorId,
    obtenerOfertas,
    purgarOfertasDescartadas 
} from "../db/offers.repository";
import { procesarFuente, ejecutarPipelineCompleto, procesarTextoCsv } from "../services/pipeline.service";
import { parseOffersCsvFromText } from "../services/csvImport.service";
import { identificarSolicitante, type Solicitante } from "../middleware/auth";
import { vistaPublica } from "../services/offerVisibility";
import { generarKitCandidatura, MAX_DESCRIPCION } from "../services/kitCandidatura.service";
import { LimiteProveedorError } from "../services/scoring.service";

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
    } catch (error: any) {
        console.error(`Error importando ofertas de ${fuente}:`, error.message);
        res.status(500).json({ error: error.message });
    }
}

export async function uploadOffersCsv(req: Request, res: Response) {
    const { csvText } = req.body;
    if (!csvText || typeof csvText !== 'string' || !csvText.trim()) {
        return res.status(400).json({ error: "El contenido del archivo CSV es obligatorio" });
    }

    // Parsear y filtrar es instantáneo — lo hacemos antes de responder para dar el conteo real
    const ofertasFiltradas = parseOffersCsvFromText(csvText);

    const jobId = randomUUID();

    importJobs.set(jobId, {
        status: 'processing',
        total: ofertasFiltradas.length,
        saved: 0,
        duplicates: 0,
        discarded: 0,
        errors: 0,
        message: 'Evaluando ofertas con IA.'
    });

    res.status(202).json({
        jobId,
        mensaje: 'Archivo recibido. Evaluando ofertas con IA',
        total: ofertasFiltradas.length
    });
    

    // Procesar en background (la conexión HTTP ya se cerró)
    procesarTextoCsv(csvText).then(resultado => {
        const job = importJobs.get(jobId);
        if (!job) return;

        job.saved = resultado.saved ?? 0;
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
        
    }).catch(err=> {
        const job = importJobs.get(jobId);

        if (job) {
            job.status = 'failed';
            job.message = ' La importación se interrumpió, no se pudo completar el proceso';

        }

        console.error('[Upload] Error en procesamiento background:', err);
    })
    
}

export async function triggerPipeline(req: Request, res: Response) {
    try {
        const resultado = await ejecutarPipelineCompleto();
        res.json({ mensaje: "Pipeline completado", resultado });
    } catch (error: any) {
        console.error("Error ejecutando pipeline:", error);
        res.status(500).json({ error: error.message });
    }
}

export async function purgeLowScoreOffers(req: Request, res: Response) {
    try {
        const eliminadas = await purgarOfertasDescartadas();
        res.json({ mensaje: `Se eliminaron ${eliminadas} ofertas descartadas de Supabase`, eliminadas });
    } catch (error: any) {
        res.status(500).json({ error: error.message });
    }
}

export async function getOffers(req: Request, res: Response) {
    const [data, solicitante] = await Promise.all([
        obtenerOfertas(),
        // Si no se puede verificar la identidad, se sirve la vista pública
        identificarSolicitante(req).catch((): Solicitante => 'anonimo'),
    ]);

    // La respuesta cambia según las credenciales: que ninguna caché mezcle la vista pública con la privada
    res.setHeader('Vary', 'Authorization, x-api-key');
    res.json(solicitante === 'propietario' ? data : data.map(vistaPublica));
}

export async function updateOfferStatus(req: Request, res: Response) {
    const id = Number(req.params.id);
    if (isNaN(id) || id <= 0) {
        return res.status(400).json({ error: "ID de oferta no válido" });
    }

    const estado = req.body.estado_candidatura;
    const notas = req.body.notas;

    const estadosValidos = [undefined, null, '', 'enviada', 'respuesta', 'entrevista', 'oferta'];
    if (!estadosValidos.includes(estado)) {
        return res.status(400).json({ error: "Estado no válido. Usa: enviada, respuesta, entrevista u oferta" });
    }

    const estadoFinal = estado === '' ? null : estado;
    await actualizarEstadoCandidatura(id, estadoFinal, notas);
    res.json({ mensaje: 'Oferta actualizada con éxito' });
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

    if(typeof jobId !== 'string') {
        return res.status(400).json({
            error: 'El identificador de importación no es válido'
        });
    }

    const job = importJobs.get(jobId);

    if (!job) {
        return res.status(404).json({
            error: 'No se encuentra el seguimiento de esta importación, el servidor puede haberse reiniciado'
        })
    } 

    return res.json(job);
}

