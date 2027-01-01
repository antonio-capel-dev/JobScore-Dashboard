import { createHash } from 'node:crypto';

export const EVENT_TYPES = ['sent','ack','review','reply','test','interview','offer','rejected','withdrawn','pending'] as const;
export type EventType = typeof EVENT_TYPES[number];
export const SOURCES = ['indeed','linkedin','kitempleo','hibob','ciklum','manual'] as const;
type Source = typeof SOURCES[number];

export interface ApplicationEvent {
    event_key: string;
    process_key: string;
    source: Source;
    event_type: EventType;
    employer: string;
    job_title: string;
    job_url: string | null;
    occurred_at: string;
    review_required: boolean;
}
export interface LegacyApplication {
    id: number;
    empresa: string;
    titulo_puesto: string;
    url_oferta: string | null;
    estado_candidatura: string;
    estado_actualizado_en: string | null;
}
export interface ApplicationCard {
    key: string;
    employer: string;
    title: string;
    url: string | null;
    sources: Source[];
    stage: EventType;
    sent_at: string | null;
    updated_at: string | null;
    review_required: boolean;
    event_count: number;
    legacy_id: number | null;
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
    if (Object.keys(r).some(k => !['event_key','source','event_type','employer','job_title','job_url','occurred_at','review_required'].includes(k))) return null;
    const employer = texto(r.employer, 200), title = texto(r.job_title, 300);
    if (!employer || !title || typeof r.event_key !== 'string' || !/^[0-9a-f]{64}$/.test(r.event_key)) return null;
    if (typeof r.source !== 'string' || !sourceSet.has(r.source) || typeof r.event_type !== 'string' || !eventSet.has(r.event_type)) return null;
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
    };
}
const STAGE_PRIORITY: Record<EventType, number> = {
    pending: 0, sent: 1, ack: 1, review: 2, reply: 3, test: 4, interview: 5, offer: 6, rejected: 7, withdrawn: 7,
};
const LEGACY_STATES: Record<string,EventType> = {
    enviada:'sent', respuesta:'reply', entrevista:'interview', oferta:'offer', descartada:'rejected',
};

/** No se fusiona nunca por empresa/título. Un acuse tardío no hace retroceder un proceso. */
export function foldApplications(events: ApplicationEvent[], legacy: LegacyApplication[] = []): ApplicationCard[] {
    const cards = new Map<string,ApplicationCard>();
    for (const row of legacy) {
        const stage = LEGACY_STATES[row.estado_candidatura];
        if (!stage) continue;
        const canonical = canonicalJobUrl(row.url_oferta);
        const key = canonical?.key ?? 'legacy:' + row.id;
        // La fecha antigua indica último cambio, no necesariamente cuándo se postuló.
        cards.set(key,{ key, employer:row.empresa,title:row.titulo_puesto,url:canonical?.url??null,
            sources:['manual'],stage,sent_at:null,
            updated_at:row.estado_actualizado_en,review_required:!canonical,event_count:0,legacy_id:row.id });
    }
    const seen = new Set<string>();
    for (const e of [...events].sort((a,b)=>a.occurred_at.localeCompare(b.occurred_at)||a.event_key.localeCompare(b.event_key))) {
        if (seen.has(e.event_key)) continue;
        seen.add(e.event_key);
        const stage = e.event_type === 'ack' ? 'sent' : e.event_type;
        let c = cards.get(e.process_key);
        if (!c) {
            c = {key:e.process_key,employer:e.employer,title:e.job_title,url:e.job_url,sources:[],stage:'pending',sent_at:null,updated_at:null,review_required:false,event_count:0,legacy_id:null};
            cards.set(e.process_key,c);
        }
        if (c.employer === 'No verificada' && e.employer !== 'No verificada') c.employer=e.employer;
        if (!c.sources.includes(e.source)) c.sources.push(e.source);
        if ((e.source === 'manual' && (!c.updated_at || e.occurred_at >= c.updated_at)) ||
            (e.source !== 'manual' && STAGE_PRIORITY[stage] >= STAGE_PRIORITY[c.stage])) c.stage=stage;
        if ((e.event_type === 'sent' || e.event_type === 'ack') && (!c.sent_at || e.occurred_at<c.sent_at)) c.sent_at=e.occurred_at;
        if (!c.updated_at || e.occurred_at>c.updated_at) c.updated_at=e.occurred_at;
        c.review_required ||= e.review_required;
        c.event_count++;
    }
    return [...cards.values()].sort((a,b)=>(b.updated_at??'').localeCompare(a.updated_at??'')||a.key.localeCompare(b.key));
}

/** Crea una observación reproducible para fixtures sin información personal. */
export function syntheticEventKey(value:string):string {return sha(value);}
