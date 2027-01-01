import { Router } from 'express';
import { createHash, randomUUID } from 'node:crypto';
import { apiKeyValida, requireOwner, requireOwnerSession, requireTracking } from '../middleware/auth';
import { canonicalJobUrl, createLinkEvent, foldApplications, trackingSummary, validateApplicationEvent, EVENT_TYPES, type ApplicationEvent, type EventType } from '../services/applicationLedger.service';
import { insertApplicationEvents, readApplicationEvents, readLegacyApplications } from '../db/applicationLedger.repository';

const router = Router();
router.get('/applications/summary',requireTracking,async(_req,res)=>{
    try{
        const [events,legacy]=await Promise.all([readApplicationEvents(false),readLegacyApplications(false)]);
        return res.json({applications:trackingSummary(foldApplications(events,legacy))});
    }catch{return res.status(503).json({error:'Resumen no disponible'});}
});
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
    const reason=req.body?.reason;
    if(reason!=null&&(typeof reason!=='string'||reason.length>300||!['rejected','withdrawn','closed_unknown'].includes(stage)))
        return res.status(400).json({error:'Motivo no válido'});
    try{
        const [events,legacy]=await Promise.all([readApplicationEvents(),readLegacyApplications()]);
        const card=foldApplications(events,legacy).find(c=>c.key===req.params.key);
        if(!card) return res.status(404).json({error:'Candidatura no encontrada'});
        const e:ApplicationEvent={
            event_key:createHash('sha256').update(randomUUID()).digest('hex'),
            process_key:card.key, source:'manual', event_type:stage as EventType,
            employer:card.employer, job_title:card.title, job_url:card.url,
            occurred_at:new Date().toISOString(), review_required:card.review_required,
            rejection_reason:typeof reason==='string'?reason.trim()||null:null,
        };
        await insertApplicationEvents([e]);
        return res.json({saved:true});
    }catch{
        return res.status(503).json({error:'No se pudo confirmar la fase'});
    }
});

// Vinculación explícita de un acuse ambiguo con su oferta exacta. La llave
// determinista por proceso impide reasignaciones y carreras entre dos peticiones.
router.post('/applications/:key/link',requireOwnerSession,async(req,res)=>{
    try{
        const [events,legacy]=await Promise.all([readApplicationEvents(),readLegacyApplications()]);
        const existing=events.find(e=>e.process_key===req.params.key&&e.event_type==='linked');
        if(existing){
            const same=canonicalJobUrl(req.body?.job_url)?.key===canonicalJobUrl(existing.job_url)?.key&&typeof req.body?.employer==='string'&&req.body.employer.trim()===existing.employer&&req.body?.confirmed===true;
            return same?res.json({saved:true}):res.status(409).json({error:'Este proceso ya tiene una vinculación confirmada'});
        }
        const cards=foldApplications(events,legacy);
        const card=cards.find(c=>c.key===req.params.key);
        if(!card)return res.status(404).json({error:'Candidatura no encontrada'});
        const e=createLinkEvent(card,req.body);
        if(!e)return res.status(400).json({error:'Confirma la misma oferta e indica empresa y enlace original válido'});
        const target=cards.find(c=>c.key===canonicalJobUrl(e.job_url)?.key&&c.key!==card.key);
        if(target&&target.employer!=='No verificada'&&target.employer.trim().toLowerCase()!==e.employer.toLowerCase())
            return res.status(409).json({error:'El enlace pertenece a una candidatura con otra empresa. Comprueba los datos.'});
        const saved=await insertApplicationEvents([e]);
        return saved?res.json({saved:true}):res.status(409).json({error:'Vinculación ya registrada. Actualiza el tablero antes de continuar.'});
    }catch{
        return res.status(503).json({error:'No se pudo confirmar la vinculación'});
    }
});

export default router;
