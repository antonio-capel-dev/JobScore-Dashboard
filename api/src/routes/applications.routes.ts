import { Router } from 'express';
import { createHash, randomUUID } from 'node:crypto';
import { apiKeyValida, requireOwner, requireOwnerSession } from '../middleware/auth';
import { foldApplications, validateApplicationEvent, EVENT_TYPES, type ApplicationEvent, type EventType } from '../services/applicationLedger.service';
import { insertApplicationEvents, readApplicationEvents, readLegacyApplications } from '../db/applicationLedger.repository';

const router = Router();
// La clave de ingesta permite registrar, pero no leer el historial privado.
router.get('/applications',requireOwnerSession,async (_req,res)=>{
    try{
        const [events,legacy]=await Promise.all([readApplicationEvents(),readLegacyApplications()]);
        return res.set('Cache-Control','private, no-store').json({applications:foldApplications(events,legacy)});
    }catch{
        return res.status(503).json({error:'Registro de candidaturas no disponible'});
    }
});
router.post('/applications/events',requireOwner,async (req,res)=>{
    const rows: unknown=req.body?.events;
    if (!Array.isArray(rows)||rows.length===0||rows.length>100) return res.status(400).json({error:'Envía entre 1 y 100 eventos'});
    const valid:ApplicationEvent[]=[];
    const ingestionKey = apiKeyValida(req.get('x-api-key'));
    for(const row of rows){
        const event=validateApplicationEvent(row);
        if(!event) return res.status(400).json({error:'Evento inválido; ningún registro guardado'});
        // La automatización solo registra resultados que el lector de acuses
        // puede producir. Los cambios manuales requieren sesión de propietario.
        if(ingestionKey && (event.source==='manual' || !['ack','pending','test','interview','rejected'].includes(event.event_type)))
            return res.status(403).json({error:'La clave de ingesta no permite registrar cambios manuales'});
        valid.push(event);
    }
    const unique=[...new Map(valid.map(e=>[e.event_key,e])).values()];
    try{
        const saved=await insertApplicationEvents(unique);
        return res.status(200).json({received:rows.length,saved,duplicates:rows.length-saved});
    }catch{
        return res.status(503).json({error:'Guardado no confirmado; se puede revisar el lote por event_key'});
    }
});

// Corrección manual de un proceso concreto, incluso si no tiene URL. Nunca envía solicitudes.
router.post('/applications/:key/status',requireOwnerSession,async(req,res)=>{
    const stage = req.body?.stage;
    if (typeof stage !== 'string' || !EVENT_TYPES.includes(stage as EventType) || stage === 'ack')
        return res.status(400).json({error:'Fase no válida'});
    try{
        const [events,legacy]=await Promise.all([readApplicationEvents(),readLegacyApplications()]);
        const card=foldApplications(events,legacy).find(c=>c.key===req.params.key);
        if(!card) return res.status(404).json({error:'Candidatura no encontrada'});
        const e:ApplicationEvent={
            event_key:createHash('sha256').update(randomUUID()).digest('hex'),
            process_key:card.key, source:'manual', event_type:stage as EventType,
            employer:card.employer, job_title:card.title, job_url:card.url,
            occurred_at:new Date().toISOString(), review_required:card.review_required,
        };
        await insertApplicationEvents([e]);
        return res.json({saved:true});
    }catch{
        return res.status(503).json({error:'No se pudo confirmar la fase'});
    }
});

export default router;
