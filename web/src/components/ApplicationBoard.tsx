import {useEffect,useState} from 'react';
import {ExternalLink,RefreshCw,Plus} from 'lucide-react';
import {fetchApplications,updateApplicationStage,createApplication,linkApplication,PORTAL_LABELS,type ApplicationPortal,type ApplicationCard,type ApplicationStage} from '../api/applications';

const LABELS:Record<ApplicationStage,string>={
    sent:'Enviada',ack:'Acuse',review:'En revisión',reply:'Respuesta humana',test:'Prueba técnica',
    interview:'Entrevista',offer:'Oferta recibida',rejected:'Rechazada por empresa',withdrawn:'Retirada / descartada por mí',closed_unknown:'Cerrada (sin confirmar motivo)',pending:'Sin confirmar',
};
const GROUPS:{name:string;stages:ApplicationStage[];color:string}[]=[
    {name:'Por verificar',stages:['pending'],color:'bg-ink-muted'},
    {name:'Enviadas',stages:['sent','ack','review'],color:'bg-accent'},
    {name:'Respuesta / prueba',stages:['reply','test'],color:'bg-feedback'},
    {name:'Entrevistas',stages:['interview'],color:'bg-match'},
    {name:'Ofertas',stages:['offer'],color:'bg-match'},
    {name:'Cerradas',stages:['rejected','withdrawn','closed_unknown'],color:'bg-ink-muted'},
];
const isClosed=(stage:ApplicationStage)=>stage==='rejected'||stage==='withdrawn'||stage==='closed_unknown';
const isActive=(stage:ApplicationStage)=>stage!=='pending'&&!isClosed(stage);
type Scope='activas'|'cerradas'|'pendientes'|'todas';
const SCOPES:Record<Scope,string>={activas:'Activas',cerradas:'Cerradas / descartadas',pendientes:'Por verificar',todas:'Todas'};
function dateLabel(date:string|null){
    if(!date)return 'Fecha no confirmada';
    return new Intl.DateTimeFormat('es-ES',{dateStyle:'medium',timeZone:'Europe/Madrid'}).format(new Date(date));
}
export function ApplicationBoard({token}:{token:string}){
    const [cards,setCards]=useState<ApplicationCard[]>([]);
    const [loading,setLoading]=useState(true);
    const [error,setError]=useState<string|null>(null);
    const [reload,setReload]=useState(0);
    const [saving,setSaving]=useState(false);
    const [adding,setAdding]=useState(false);
    const [employer,setEmployer]=useState('');
    const [title,setTitle]=useState('');
    const [url,setUrl]=useState('');
    const [portal,setPortal]=useState<ApplicationPortal>('manual');
    const [sentDate,setSentDate]=useState('');
    const [scope,setScope]=useState<Scope>('activas');
    const [layout,setLayout]=useState<'lista'|'kanban'>('lista');
    const [portalFilter,setPortalFilter]=useState<ApplicationPortal|'todos'>('todos');
    const [linkKey,setLinkKey]=useState<string|null>(null);
    const [linkEmployer,setLinkEmployer]=useState('');
    const [linkUrl,setLinkUrl]=useState('');
    const [linkConfirmed,setLinkConfirmed]=useState(false);
    const [closing,setClosing]=useState<{key:string;stage:ApplicationStage}|null>(null);
    const [reason,setReason]=useState('');
    async function changeStage(key:string,stage:ApplicationStage,reason?:string){
        setSaving(true);setError(null);
        try{await updateApplicationStage(token,key,stage,reason);setClosing(null);setReason('');setReload(x=>x+1);}
        catch(e){setError(e instanceof Error?e.message:'No se guardó');}
        finally{setSaving(false);}
    }
    useEffect(()=>{
        const controller=new AbortController();
        // La respuesta autenticada se mantiene solo en memoria de la sesión.
        void fetchApplications(token,controller.signal).then(result=>{
            if(!controller.signal.aborted){setCards(result);setError(null);setLoading(false);}
        }).catch(e=>{if(!controller.signal.aborted){setError(e instanceof Error?e.message:'No disponible');setLoading(false);}});
        return ()=>controller.abort();
    },[token,reload]);
    const active=cards.filter(c=>isActive(c.stage)).length;
    const closed=cards.filter(c=>isClosed(c.stage)).length;
    const human=cards.filter(c=>['reply','test','interview','offer'].includes(c.stage)).length;
    const pending=cards.filter(c=>c.review_required||c.stage==='pending').length;
    const portalNames=(c:ApplicationCard)=>c.portals??c.sources.filter(s=>s in PORTAL_LABELS) as ApplicationPortal[];
    const filters=Object.keys(PORTAL_LABELS) as ApplicationPortal[];
    const visible=cards.filter(c=>(scope==='todas'||(scope==='activas'&&isActive(c.stage))||(scope==='cerradas'&&isClosed(c.stage))||(scope==='pendientes'&&(c.review_required||c.stage==='pending')))&&(portalFilter==='todos'||portalNames(c).includes(portalFilter)));
    const closedCards=visible.filter(c=>isClosed(c.stage));
    const reasons=new Map<string,number>();
    for(const c of closedCards){const label=c.rejection_reason||'Motivo no acreditado';reasons.set(label,(reasons.get(label)??0)+1);}
    const displayGroups=layout==='lista'?[{name:SCOPES[scope],stages:Object.keys(LABELS) as ApplicationStage[],color:'bg-accent'}]:GROUPS;
    return <section aria-label="Mis candidaturas privadas" className="space-y-4">
        <header className="rounded-lg border border-border bg-surface p-4 flex flex-wrap items-center justify-between gap-3">
            <div>
                <h2 className="text-xl font-semibold text-ink">Mis candidaturas</h2>
                <p className="text-sm text-ink-secondary">Tu seguimiento privado, independiente del radar y de OpenClaw.</p>
                <p className="text-xs text-ink-muted">El acuse acredita el envío, no una entrevista. Los registros sin enlace se conservan para revisar.</p>
            </div>
            <div className="flex items-center gap-2">
                <button type="button" onClick={()=>setAdding(x=>!x)} className="px-3 py-2 rounded-md border border-border bg-surface text-ink text-sm flex gap-1 items-center"><Plus size={14}/> Registrar envío</button>
                <button type="button" onClick={()=>setReload(x=>x+1)} className="px-3 py-2 rounded-md border border-border text-sm text-ink flex gap-1 items-center"><RefreshCw size={14}/> Actualizar</button>
            </div>
        </header>
        {adding&&<form onSubmit={async e=>{
            e.preventDefault();setSaving(true);setError(null);
            try{await createApplication(token,employer,title,url,portal,sentDate);setEmployer('');setTitle('');setUrl('');setPortal('manual');setSentDate('');setAdding(false);setReload(x=>x+1);}
            catch(e){setError(e instanceof Error?e.message:'No guardado');}
            finally{setSaving(false);}
        }} className="rounded-md border border-border bg-surface p-3 grid md:grid-cols-3 gap-3 items-end">
            <label className="text-xs text-ink-secondary">Empresa<input required maxLength={200} value={employer} onChange={e=>setEmployer(e.target.value)} className="block border border-border rounded-md w-full p-2 text-ink" /></label>
            <label className="text-xs text-ink-secondary">Puesto<input required maxLength={300} value={title} onChange={e=>setTitle(e.target.value)} className="block border border-border rounded-md w-full p-2 text-ink" /></label>
            <label className="text-xs text-ink-secondary">Enlace original (opcional)<input type="url" value={url} onChange={e=>setUrl(e.target.value)} className="block border border-border rounded-md w-full p-2 text-ink"/></label>
            <label className="text-xs text-ink-secondary">Origen<select value={portal} onChange={e=>setPortal(e.target.value as ApplicationPortal)} className="block border border-border rounded-md w-full p-2 text-ink bg-surface">{filters.map(p=><option key={p} value={p}>{PORTAL_LABELS[p]}</option>)}</select></label>
            <label className="text-xs text-ink-secondary">Fecha de envío confirmada<input type="date" required value={sentDate} onChange={e=>setSentDate(e.target.value)} className="block border border-border rounded-md w-full p-2 text-ink"/></label>
            <button type="submit" disabled={saving} className="rounded-md bg-accent text-accent-on-solid px-3 py-2">Registrar envío ya realizado</button>
        </form>}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            {[['Activas',active],['Con avance',human],['Cerradas',closed],['Por revisar',pending]].map(([label,count])=><div key={label} className="rounded-lg border border-border bg-surface p-3"><p className="text-xs text-ink-secondary">{label}</p><p className="text-xl font-semibold text-ink">{loading?'…':count}</p></div>)}
        </div>
        <div className="flex flex-wrap items-center gap-2 rounded-md border border-border bg-surface p-3">
            {(Object.keys(SCOPES) as Scope[]).map(s=><button type="button" key={s} onClick={()=>setScope(s)} aria-pressed={scope===s} className={'px-3 py-2 text-xs rounded-md border '+(scope===s?'bg-accent text-accent-on-solid border-accent':'border-border text-ink')}>{SCOPES[s]} ({s==='activas'?active:s==='cerradas'?closed:s==='pendientes'?pending:cards.length})</button>)}
            <label className="text-xs text-ink-secondary">Origen <select value={portalFilter} onChange={e=>setPortalFilter(e.target.value as ApplicationPortal|'todos')} className="rounded border border-border bg-surface text-ink p-2"><option value="todos">Todos</option>{filters.map(p=><option key={p} value={p}>{PORTAL_LABELS[p]}</option>)}</select></label>
            <button type="button" onClick={()=>setLayout(l=>l==='lista'?'kanban':'lista')} className="border border-border rounded-md px-3 py-2 text-xs text-ink">Vista {layout==='lista'?'Kanban':'lista'}</button>
        </div>
        {scope==='cerradas'&&<section aria-label="Análisis de descartes" className="rounded-lg border border-border bg-surface p-3"><h3 className="font-semibold text-sm text-ink">Motivos de cierre anotados</h3><p className="text-xs text-ink-muted">Rechazos de empresa: {closedCards.filter(c=>c.stage==='rejected').length} · Retiradas propias: {closedCards.filter(c=>c.stage==='withdrawn').length} · Sin clasificar: {closedCards.filter(c=>c.stage==='closed_unknown').length}. No se atribuyen causas sin evidencia.</p>{reasons.size===0?<p className="text-xs text-ink-muted mt-2">Sin cierres registrados</p>:<ul className="mt-2 text-sm text-ink-secondary">{[...reasons].sort((a,b)=>b[1]-a[1]).map(([label,count])=><li key={label}>{label} ({count})</li>)}</ul>}</section>}
        {error&&<p role="alert" className="rounded-md border border-warn-border bg-warn-bg p-3 text-warn-ink">{error}</p>}
        {loading?<p role="status" className="text-ink-muted">Cargando registro privado…</p>:
            <div className={'grid grid-cols-1 gap-3 '+(layout==='kanban'?'md:grid-cols-2 2xl:grid-cols-3':'')}>
                {displayGroups.map(g=>{
                    const items=visible.filter(c=>g.stages.includes(c.stage));
                    return <section key={g.name} className="rounded-lg border border-border bg-surface-subtle min-h-[200px]">
                        <header className="border-b border-border bg-surface rounded-t-lg p-3 flex items-center justify-between">
                            <h3 className="font-semibold text-sm text-ink flex gap-2 items-center"><span className={'rounded-full w-2 h-2 '+g.color}/>{g.name}</h3>
                            <span className="text-xs text-ink-muted">{items.length}</span>
                        </header>
                        <div className="p-3 space-y-3">
                            {!items.length&&<p className="text-xs text-ink-muted">Sin procesos</p>}
                            {items.map(c=><article key={c.key} className="rounded-lg border border-border bg-surface p-3 space-y-2">
                                <h4 className="font-semibold text-sm text-ink">{c.title}</h4>
                                <p className="text-xs text-ink-secondary">{c.employer} · {portalNames(c).map(p=>PORTAL_LABELS[p]).join(', ')}</p>
                                <p className="text-xs text-ink-muted">Envío: {dateLabel(c.sent_at)} · Último cambio: {dateLabel(c.updated_at)}</p>
                                <p className="text-xs text-ink-secondary">{LABELS[c.stage]}{c.review_required?' · Vinculación por revisar':''}</p>
                                {c.review_required&&<p className="text-xs text-feedback-ink">Falta verificar empresa, evidencia o enlace. No se fusiona por intuición.</p>}
                                {isClosed(c.stage)&&<p className="text-xs text-ink-secondary">Motivo: {c.rejection_reason||'No comunicado'}</p>}
                                {c.legacy_note&&<details className="text-xs text-ink-secondary"><summary className="cursor-pointer">Notas anteriores (privadas, no clasificadas)</summary><p className="mt-1 whitespace-pre-wrap break-words">{c.legacy_note}</p></details>}
                                <div className="flex items-center justify-between gap-2">
                                    <select aria-label={'Cambiar fase de '+c.title} disabled={saving} value={c.stage==='ack'?'sent':c.stage} onChange={e=>{const stage=e.target.value as ApplicationStage;if(isClosed(stage)){setClosing({key:c.key,stage});setReason(c.rejection_reason??'');}else void changeStage(c.key,stage);}} className="text-xs border border-border rounded-md p-1.5 bg-surface text-ink">
                                        {Object.entries(LABELS).filter(([k])=>k!=='ack').map(([key,label])=><option key={key} value={key}>{label}</option>)}
                                    </select>
                                    {c.url&&<a href={c.url} target="_blank" rel="noopener noreferrer" className="text-xs text-accent-ink flex gap-1 items-center">Oferta <ExternalLink size={12}/></a>}
                                </div>
                                {c.review_required&&<button type="button" className="text-xs text-accent-ink underline" onClick={()=>{setLinkKey(c.key);setLinkEmployer(c.employer==='No verificada'?'':c.employer);setLinkUrl(c.url??'');setLinkConfirmed(false);}}>Vincular oferta exacta</button>}
                                {isClosed(c.stage)&&<button type="button" className="text-xs text-accent-ink underline" onClick={()=>{setClosing({key:c.key,stage:c.stage});setReason(c.rejection_reason??'');}}>Anotar motivo</button>}
                                {linkKey===c.key&&<form className="space-y-2 border-t border-border pt-2" onSubmit={async e=>{e.preventDefault();if(!linkConfirmed)return;setSaving(true);setError(null);try{await linkApplication(token,c.key,linkEmployer,linkUrl);setLinkKey(null);setReload(x=>x+1);}catch(err){setError(err instanceof Error?err.message:'No guardado');}finally{setSaving(false);}}}>
                                    <label className="block text-xs">Empresa verificada<input required value={linkEmployer} maxLength={200} onChange={e=>setLinkEmployer(e.target.value)} className="block w-full border border-border p-2 bg-surface"/></label>
                                    <label className="block text-xs">Enlace original de la oferta<input required type="url" value={linkUrl} onChange={e=>setLinkUrl(e.target.value)} className="block w-full border border-border p-2 bg-surface"/></label>
                                    <label className="flex gap-2 text-xs"><input type="checkbox" required checked={linkConfirmed} onChange={e=>setLinkConfirmed(e.target.checked)}/>Confirmo que es exactamente la misma vacante.</label>
                                    <button type="submit" disabled={saving||!linkConfirmed} className="text-xs bg-accent text-accent-on-solid p-2 rounded">Confirmar vínculo</button> <button type="button" onClick={()=>setLinkKey(null)} className="text-xs underline">Cancelar</button>
                                </form>}
                                {closing?.key===c.key&&<form className="space-y-2 border-t border-border pt-2" onSubmit={e=>{e.preventDefault();void changeStage(c.key,closing.stage,reason);}}>
                                    <label className="block text-xs">Motivo comunicado (si se conoce)<textarea value={reason} maxLength={300} onChange={e=>setReason(e.target.value)} placeholder="Déjalo vacío si no te indicaron el motivo" className="block w-full border border-border p-2 bg-surface"/></label>
                                    <button type="submit" disabled={saving} className="text-xs bg-accent text-accent-on-solid p-2 rounded">Guardar cierre</button> <button type="button" onClick={()=>setClosing(null)} className="text-xs underline">Cancelar</button>
                                </form>}
                            </article>)}
                        </div>
                    </section>;
                })}
            </div>}
    </section>;
}
