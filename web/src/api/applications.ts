export type ApplicationStage = 'sent'|'ack'|'review'|'reply'|'test'|'interview'|'offer'|'rejected'|'withdrawn'|'closed_unknown'|'pending';
export const PORTAL_LABELS={indeed:'Indeed',linkedin:'LinkedIn',infojobs:'InfoJobs',tecnoempleo:'Tecnoempleo',jooble:'Jooble',kitempleo:'Kit Empleo',hibob:'HiBob',ciklum:'Ciklum',openclaw:'OpenClaw',direct:'Contacto directo',other:'Otro portal',manual:'Manual'} as const;
export type ApplicationPortal=keyof typeof PORTAL_LABELS;

export interface ApplicationCard {
    key:string;
    employer:string;
    title:string;
    url:string|null;
    sources:string[];
    portals:ApplicationPortal[];
    stage:ApplicationStage;
    sent_at:string|null;
    updated_at:string|null;
    review_required:boolean;
    event_count:number;
    legacy_id:number|null;
    rejection_reason:string|null;
    legacy_note?:string|null;
}
const BASE=import.meta.env.VITE_API_URL || 'http://localhost:3000';
export async function fetchApplications(token:string,signal?:AbortSignal):Promise<ApplicationCard[]>{
    const r=await fetch(BASE+'/applications',{headers:{Authorization:'Bearer '+token},cache:'no-store',signal});
    if(!r.ok) throw new Error('No se pudo cargar el registro privado. No se ha modificado nada.');
    const data=await r.json();
    if(!Array.isArray(data.applications)) throw new Error('Respuesta inválida del registro');
    return data.applications;
}
export async function updateApplicationStage(token:string,key:string,stage:ApplicationStage,reason?:string){
    const r=await fetch(BASE+'/applications/'+encodeURIComponent(key)+'/status',{
        method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({stage,reason})
    });
    if(!r.ok) throw new Error('No se confirmó el cambio de fase');
}
export async function createApplication(token:string,employer:string,title:string,url:string,portal:ApplicationPortal='manual',date:string){
    if(!/^\d{4}-\d{2}-\d{2}$/.test(date))throw new Error('Indica la fecha de envío que conoces');
    const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(crypto.randomUUID()));
    const event_key=Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,'0')).join('');
    const r=await fetch(BASE+'/applications/events',{
        method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},
        body:JSON.stringify({events:[{event_key,source:'manual',portal,event_type:'sent',employer,job_title:title,
            job_url:url.trim()||null,occurred_at:date+'T00:00:00Z',review_required:!url.trim()}]})
    });
    if(!r.ok) throw new Error('No se confirmó el registro. Si el enlace no es de un portal compatible, déjalo vacío.');
}

export async function linkApplication(token:string,key:string,employer:string,url:string){
    const r=await fetch(BASE+'/applications/'+encodeURIComponent(key)+'/link',{
        method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},
        body:JSON.stringify({employer,job_url:url,confirmed:true})
    });
    if(!r.ok){const data=await r.json().catch(()=>({}));throw new Error(data.error||'No se confirmó la vinculación');}
}
