import { createHash } from 'node:crypto';

export const EVENT_TYPES = ['sent','ack','review','reply','test','interview','offer','rejected','withdrawn','closed_unknown','pending'] as const;
export type EventType = typeof EVENT_TYPES[number];
type StoredEventType = EventType|'linked';
export const SOURCES = ['indeed','linkedin','kitempleo','hibob','ciklum','manual'] as const;
type Source = typeof SOURCES[number];
export const PORTALS=['indeed','linkedin','infojobs','tecnoempleo','jooble','kitempleo','hibob','ciklum','openclaw','direct','other','manual'] as const;
export type Portal=typeof PORTALS[number];

export interface ApplicationEvent {
    event_key: string;
    process_key: string;
    source: Source;
    event_type: StoredEventType;
    employer: string;
    job_title: string;
    job_url: string | null;
    occurred_at: string;
    review_required: boolean;
    portal?:Portal|null;
    rejection_reason?:string|null;
}
export interface LegacyApplication {
    id: number;
    empresa: string;
    titulo_puesto: string;
    url_oferta: string | null;
    estado_candidatura: string;
    estado_actualizado_en: string | null;
    fuente?:string|null;
    notas?:string|null;
}
export interface ApplicationCard {
    key: string;
    employer: string;
    title: string;
    url: string | null;
    sources: Source[];
    portals:Portal[];
    stage: EventType;
    sent_at: string | null;
    updated_at: string | null;
    review_required: boolean;
    event_count: number;
    legacy_id: number | null;
    rejection_reason:string|null;
    legacy_note:string|null;
}
const sha = (s: string) => createHash('sha256').update(s).digest('hex');

/** Solo referencias de ofertas reconocibles, nunca conserva tokens ni URLs de correos. */
export function canonicalJobUrl(value: unknown): { key: string; url: string } | null {
    if (typeof value !== 'string' || value.length > 2000) return null;
    try {
        const u = new URL(value);
        if (u.protocol !== 'https:' || u.username || u.password || u.port) return null;
        const host = u.hostname.toLowerCase();
        if (/(^|\.)linkedin\.com$/.test(host)) {
            const id = u.pathname.match(/^\/(?:comm\/)?jobs\/view\/(?:[a-z0-9-]+-)?(\d{6,20})\/?$/i)?.[1];
            if (id) return { key: 'linkedin:' + id, url: 'https://www.linkedin.com/jobs/view/' + id + '/' };
        }
        if (/(^|\.)indeed\.com$/.test(host) && u.pathname.replace(/\/$/, '') === '/viewjob') {
            const ids = u.searchParams.getAll('jk');
            const id = ids[0];
            if (ids.length === 1 && id && /^[a-f0-9]{16}$/i.test(id)) return { key: 'indeed:' + id.toLowerCase(), url: 'https://es.indeed.com/viewjob?jk=' + id.toLowerCase() };
        }
        if (/(^|\.)kitempleo\.es$/.test(host)) {
            const id = u.pathname.match(/^\/empleo\/(\d{5,20})(?:\/[^/]+)?\/?$/)?.[1];
            if (id) return {key: 'kitempleo:' + id, url: 'https://www.kitempleo.es/empleo/' + id + '/'};
        }
        if (host === 'explore-jobs.ciklum.com') {
            const id = u.pathname.match(/^\/en\/sites\/ciklum-career\/job\/(\d{2,12})\/?$/)?.[1];
            if (id) return {key: 'ciklum:' + id, url: 'https://explore-jobs.ciklum.com/en/sites/ciklum-career/job/' + id};
        }
        if (/(^|\.)infojobs\.net$/.test(host)) {
            const id=u.pathname.match(/\/of-i([a-f0-9]{32})\/?$/i)?.[1];
            if(id&&/^\/[a-z0-9/_-]+$/i.test(u.pathname))return {key:'infojobs:'+id.toLowerCase(),url:'https://www.infojobs.net'+u.pathname};
        }
        if (/(^|\.)tecnoempleo\.com$/.test(host)) {
            const id=u.pathname.match(/\/rf-([a-f0-9]{20,32})\/?$/i)?.[1];
            if(id&&/^\/[a-z0-9/_-]+$/i.test(u.pathname))return {key:'tecnoempleo:'+id.toLowerCase(),url:'https://www.tecnoempleo.com'+u.pathname};
        }
        return null;
    } catch { return null; }
}

const eventSet = new Set<string>(EVENT_TYPES), sourceSet = new Set<string>(SOURCES);
const texto = (value: unknown, limit: number): string | null =>
    typeof value === 'string' && value.trim() && value.length <= limit && !/[\r\n\x00-\x1f]/.test(value)
        ? value.trim() : null;

/** Los identificadores de evento ya vienen con hash; URL canónica o registro separado por revisar. */
export function validateApplicationEvent(raw: unknown): ApplicationEvent | null {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
    const r = raw as Record<string, unknown>;
    // Lista cerrada de campos: no se aceptan cuerpos de correo, destinatarios ni encabezados.
    if (Object.keys(r).some(k => !['event_key','source','event_type','employer','job_title','job_url','occurred_at','review_required','portal'].includes(k))) return null;
    const employer = texto(r.employer, 200), title = texto(r.job_title, 300);
    if (!employer || !title || typeof r.event_key !== 'string' || !/^[0-9a-f]{64}$/.test(r.event_key)) return null;
    if (typeof r.source !== 'string' || !sourceSet.has(r.source) || typeof r.event_type !== 'string' || !eventSet.has(r.event_type)) return null;
    if(r.portal!=null&&(r.source!=='manual'||!PORTALS.includes(r.portal as Portal)))return null;
    if (typeof r.occurred_at !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/.test(r.occurred_at)) return null;
    const ms = Date.parse(r.occurred_at);
    if (!Number.isFinite(ms) || ms > Date.now() + 300000) return null;
    const job = canonicalJobUrl(r.job_url);
    if (r.job_url != null && !job) return null;
    const review = r.review_required === true || !job || employer === 'No verificada' || r.event_type === 'pending';
    return {
        event_key: r.event_key, process_key: job?.key ?? 'unlinked:' + r.event_key,
        source: r.source as Source, event_type: r.event_type as EventType, employer, job_title: title,
        job_url: job?.url ?? null, occurred_at: new Date(ms).toISOString(), review_required: review,
        portal:r.portal as Portal|null??null,
    };
}

/** Solo se construye después de una confirmación expresa del propietario. */
export function createLinkEvent(card:ApplicationCard,raw:unknown):ApplicationEvent|null {
    if(!raw||typeof raw!=='object'||Array.isArray(raw))return null;
    const r=raw as Record<string,unknown>;
    if(Object.keys(r).some(k=>!['job_url','employer','confirmed'].includes(k))||r.confirmed!==true)return null;
    const job=canonicalJobUrl(r.job_url),employer=texto(r.employer,200);
    if(!job||!employer||employer==='No verificada'||employer.includes('@')||/https?:\/\//i.test(employer))return null;
    // No se reasigna nunca un identificador canónico existente a otra vacante.
    if(!/^(?:unlinked:[0-9a-f]{64}|legacy:\d+)$/.test(card.key)&&card.key!==job.key)return null;
    return {event_key:sha('link|'+card.key),process_key:card.key,source:'manual',event_type:'linked',
        employer,job_title:card.title,job_url:job.url,occurred_at:new Date().toISOString(),review_required:false};
}
const STAGE_PRIORITY: Record<EventType, number> = {
    pending: 0, sent: 1, ack: 1, review: 2, reply: 3, test: 4, interview: 5, offer: 6, rejected: 7, withdrawn: 7, closed_unknown:7,
};
const LEGACY_STATES: Record<string,EventType> = {
    enviada:'sent', respuesta:'reply', entrevista:'interview', oferta:'offer', descartada:'closed_unknown',
};
function originPortal(key:string):Portal|null {
    const portal=key.split(':')[0] as Portal;return PORTALS.includes(portal)?portal:null;
}
function legacyPortal(source:string|null|undefined):Portal|null {
    const simple=(source??'').toLowerCase().trim().replace(/\s+/g,'');
    return PORTALS.includes(simple as Portal)?simple as Portal:null;
}

/** No se fusiona nunca por empresa/título. Un acuse tardío no hace retroceder un proceso. */
export function foldApplications(events: ApplicationEvent[], legacy: LegacyApplication[] = []): ApplicationCard[] {
    const cards = new Map<string,ApplicationCard>();
    const links=new Map<string,{key:string;url:string;employer:string}>();
    const verifiedTargets=new Map<string,{key:string;url:string;employer:string}>();
    const conflictingTargets=new Set<string>();
    for(const e of events){
        if(e.event_type!=='linked'||e.source!=='manual')continue;
        const job=canonicalJobUrl(e.job_url);
        if(job&&(/^(?:unlinked:[0-9a-f]{64}|legacy:\d+)$/.test(e.process_key)||e.process_key===job.key)){
            const link={...job,employer:e.employer};
            const prev=verifiedTargets.get(job.key);
            if(prev&&prev.employer.toLowerCase()!==link.employer.toLowerCase())conflictingTargets.add(job.key);
            links.set(e.process_key,link);verifiedTargets.set(job.key,link);
        }
    }
    for (const row of legacy) {
        const stage = LEGACY_STATES[row.estado_candidatura];
        if (!stage) continue;
        const canonical = canonicalJobUrl(row.url_oferta);
        const originalKey = canonical?.key ?? 'legacy:' + row.id;
        const link=links.get(originalKey)??verifiedTargets.get(originalKey);
        const key=link?.key??originalKey;
        const previous=cards.get(key);
        const portals=[legacyPortal(row.fuente),originPortal(key)].filter((value):value is Portal=>value!==null);
        if(previous&&(STAGE_PRIORITY[previous.stage]>STAGE_PRIORITY[stage]||
            (STAGE_PRIORITY[previous.stage]===STAGE_PRIORITY[stage]&&(previous.updated_at??'')>=(row.estado_actualizado_en??'')))){
            previous.portals=[...new Set([...previous.portals,...portals])];
            if(!previous.legacy_note&&row.notas)previous.legacy_note=row.notas;
            continue;
        }
        // La fecha antigua indica último cambio, no necesariamente cuándo se postuló.
        cards.set(key,{ key, employer:link?.employer??row.empresa,title:row.titulo_puesto,url:link?.url??canonical?.url??null,
            sources:['manual'],portals:[...new Set([...(previous?.portals??[]),...(portals.length?portals:['manual' as Portal])])],stage,sent_at:null,
            updated_at:row.estado_actualizado_en,review_required:!link&&!canonical,event_count:0,legacy_id:row.id,rejection_reason:null,legacy_note:row.notas??previous?.legacy_note??null });
    }
    const seen = new Set<string>();
    for (const e of [...events].sort((a,b)=>a.occurred_at.localeCompare(b.occurred_at)||a.event_key.localeCompare(b.event_key))) {
        if (seen.has(e.event_key)||e.event_type==='linked') continue;
        seen.add(e.event_key);
        const stage = e.event_type === 'ack' ? 'sent' : e.event_type;
        const link=links.get(e.process_key)??verifiedTargets.get(e.process_key);
        const key=link?.key??e.process_key;
        let c = cards.get(key);
        if (!c) {
            c = {key,employer:link?.employer??e.employer,title:e.job_title,url:link?.url??e.job_url,sources:[],portals:[],stage:'pending',sent_at:null,updated_at:null,review_required:false,event_count:0,legacy_id:null,rejection_reason:null,legacy_note:null};
            cards.set(key,c);
        }
        if(link){c.employer=link.employer;c.url=link.url;}
        if (c.employer === 'No verificada' && e.employer !== 'No verificada') c.employer=e.employer;
        if (!c.sources.includes(e.source)) c.sources.push(e.source);
        const portals:Portal[]=e.source==='manual'&&!e.portal&&c.portals.length?[]:[e.portal??e.source];
        const canonicalPortal=originPortal(key);if(canonicalPortal)portals.push(canonicalPortal);
        for(const portal of portals)if(!c.portals.includes(portal))c.portals.push(portal);
        if ((e.source === 'manual' && (!c.updated_at || e.occurred_at >= c.updated_at)) ||
            (e.source !== 'manual' && STAGE_PRIORITY[stage] >= STAGE_PRIORITY[c.stage])){
            const previous=c.stage;c.stage=stage;
            c.rejection_reason=['rejected','withdrawn','closed_unknown'].includes(stage)?e.rejection_reason??(previous===stage?c.rejection_reason:null):null;
        }
        if ((e.event_type === 'sent' || e.event_type === 'ack') && (!c.sent_at || e.occurred_at<c.sent_at)) c.sent_at=e.occurred_at;
        if (!c.updated_at || e.occurred_at>c.updated_at) c.updated_at=e.occurred_at;
        c.review_required ||= e.review_required&&!link;
        c.event_count++;
    }
    return [...cards.values()].map(c=>({...c,employer:conflictingTargets.has(c.key)?'No verificada':c.employer,review_required:c.review_required||!c.url||c.employer==='No verificada'||c.stage==='pending'||conflictingTargets.has(c.key)})).sort((a,b)=>(b.updated_at??'').localeCompare(a.updated_at??'')||a.key.localeCompare(b.key));
}

/** Contrato mínimo para asistentes: no exporta notas, motivos ni detalles de correo. */
export function trackingSummary(cards:ApplicationCard[]){
    return cards.map(c=>({key:c.key,employer:c.employer,title:c.title,portals:c.portals,stage:c.stage,
        sent_at:c.sent_at,updated_at:c.updated_at,review_required:c.review_required,url:c.url}));
}

/** Crea una observación reproducible para fixtures sin información personal. */
export function syntheticEventKey(value:string):string {return sha(value);}
