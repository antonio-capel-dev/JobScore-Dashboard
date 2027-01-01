import { supabase } from './supabaseClient';
import type { ApplicationEvent, LegacyApplication } from '../services/applicationLedger.service';

/** La PK de evento hace que una repetición del lote no genere registros nuevos. */
export async function insertApplicationEvents(events: ApplicationEvent[]): Promise<number> {
    const { data,error } = await supabase.from('application_events')
        .upsert(events,{onConflict:'event_key',ignoreDuplicates:true}).select('event_key');
    if(error) throw new Error('No se confirmó el guardado del registro de candidaturas');
    return data?.length??0;
}
export async function readApplicationEvents(includeReasons=true): Promise<ApplicationEvent[]> {
    const all:ApplicationEvent[]=[];
    for (let offset=0;;offset+=500) {
        const table=supabase.from('application_events');
        const query=includeReasons?table.select('event_key,process_key,source,event_type,employer,job_title,job_url,occurred_at,review_required,portal,rejection_reason'):table.select('event_key,process_key,source,event_type,employer,job_title,job_url,occurred_at,review_required,portal');
        const {data,error}=await query.order('event_key').range(offset,offset+499);
        if(error) throw new Error('No se pudo leer el registro');
        all.push(...((data??[]) as ApplicationEvent[]));
        if((data??[]).length<500) return all;
    }
}
export async function readLegacyApplications(includeNotes=true):Promise<LegacyApplication[]> {
    const all:LegacyApplication[]=[];
    for(let offset=0;;offset+=500){
        const table=supabase.from('offers');
        const query=includeNotes?table.select('id,empresa,titulo_puesto,url_oferta,estado_candidatura,estado_actualizado_en,fuente,notas'):table.select('id,empresa,titulo_puesto,url_oferta,estado_candidatura,estado_actualizado_en,fuente');
        const {data,error}=await query
            .not('estado_candidatura','is',null).order('id').range(offset,offset+499);
        if(error) throw new Error('No se pudieron leer candidaturas existentes');
        all.push(...((data??[]) as LegacyApplication[]));
        if((data??[]).length<500) return all;
    }
}
