import {useEffect,useState} from 'react';
import {ExternalLink,RefreshCw,Plus} from 'lucide-react';
import {fetchApplications,updateApplicationStage,createApplication,type ApplicationCard,type ApplicationStage} from '../api/applications';

const LABELS:Record<ApplicationStage,string>={
    sent:'Enviada',ack:'Acuse',review:'En revisión',reply:'Respuesta humana',test:'Prueba técnica',
    interview:'Entrevista',offer:'Oferta recibida',rejected:'Rechazada',withdrawn:'Retirada',pending:'Sin confirmar',
};
const GROUPS:{name:string;stages:ApplicationStage[];color:string}[]=[
    {name:'Por verificar',stages:['pending'],color:'bg-ink-muted'},
    {name:'Enviadas',stages:['sent','ack','review'],color:'bg-accent'},
    {name:'Respuesta / prueba',stages:['reply','test'],color:'bg-feedback'},
    {name:'Entrevistas',stages:['interview'],color:'bg-match'},
    {name:'Ofertas',stages:['offer'],color:'bg-match'},
    {name:'Cerradas',stages:['rejected','withdrawn'],color:'bg-ink-muted'},
];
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
    async function changeStage(key:string,stage:ApplicationStage){
        setSaving(true);setError(null);
        try{await updateApplicationStage(token,key,stage);setReload(x=>x+1);}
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
    const sent=cards.filter(c=>c.stage!=='pending').length;
    const human=cards.filter(c=>['reply','test','interview','offer'].includes(c.stage)).length;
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
            try{await createApplication(token,employer,title,url);setEmployer('');setTitle('');setUrl('');setAdding(false);setReload(x=>x+1);}
            catch(e){setError(e instanceof Error?e.message:'No guardado');}
            finally{setSaving(false);}
        }} className="rounded-md border border-border bg-surface p-3 grid md:grid-cols-4 gap-3 items-end">
            <label className="text-xs text-ink-secondary">Empresa<input required maxLength={200} value={employer} onChange={e=>setEmployer(e.target.value)} className="block border border-border rounded-md w-full p-2 text-ink" /></label>
            <label className="text-xs text-ink-secondary">Puesto<input required maxLength={300} value={title} onChange={e=>setTitle(e.target.value)} className="block border border-border rounded-md w-full p-2 text-ink" /></label>
            <label className="text-xs text-ink-secondary">Enlace original (opcional)<input type="url" value={url} onChange={e=>setUrl(e.target.value)} className="block border border-border rounded-md w-full p-2 text-ink"/></label>
            <button type="submit" disabled={saving} className="rounded-md bg-accent text-accent-on-solid px-3 py-2">Registrar envío ya realizado</button>
        </form>}
        <div className="grid grid-cols-3 gap-3">
            {[['Procesos registrados',sent],['Con avance',human],['Por revisar',cards.filter(c=>c.review_required||c.stage==='pending').length]].map(([label,count])=><div key={label} className="rounded-lg border border-border bg-surface p-3"><p className="text-xs text-ink-secondary">{label}</p><p className="text-xl font-semibold text-ink">{loading?'…':count}</p></div>)}
        </div>
        {error&&<p role="alert" className="rounded-md border border-warn-border bg-warn-bg p-3 text-warn-ink">{error}</p>}
        {loading?<p role="status" className="text-ink-muted">Cargando registro privado…</p>:
            <div className="grid grid-cols-1 md:grid-cols-2 2xl:grid-cols-3 gap-3">
                {GROUPS.map(g=>{
                    const items=cards.filter(c=>g.stages.includes(c.stage));
                    return <section key={g.name} className="rounded-lg border border-border bg-surface-subtle min-h-[200px]">
                        <header className="border-b border-border bg-surface rounded-t-lg p-3 flex items-center justify-between">
                            <h3 className="font-semibold text-sm text-ink flex gap-2 items-center"><span className={'rounded-full w-2 h-2 '+g.color}/>{g.name}</h3>
                            <span className="text-xs text-ink-muted">{items.length}</span>
                        </header>
                        <div className="p-3 space-y-3">
                            {!items.length&&<p className="text-xs text-ink-muted">Sin procesos</p>}
                            {items.map(c=><article key={c.key} className="rounded-lg border border-border bg-surface p-3 space-y-2">
                                <h4 className="font-semibold text-sm text-ink">{c.title}</h4>
                                <p className="text-xs text-ink-secondary">{c.employer} · {c.sources.join(', ')}</p>
                                <p className="text-xs text-ink-muted">Envío: {dateLabel(c.sent_at)} · Último cambio: {dateLabel(c.updated_at)}</p>
                                <p className="text-xs text-ink-secondary">{LABELS[c.stage]}{c.review_required?' · Vinculación por revisar':''}</p>
                                {c.review_required&&<p className="text-xs text-feedback-ink">Falta verificar empresa, evidencia o enlace. No se fusiona por intuición.</p>}
                                <div className="flex items-center justify-between gap-2">
                                    <select aria-label={'Cambiar fase de '+c.title} disabled={saving} value={c.stage==='ack'?'sent':c.stage} onChange={e=>void changeStage(c.key,e.target.value as ApplicationStage)} className="text-xs border border-border rounded-md p-1.5 bg-surface text-ink">
                                        {Object.entries(LABELS).filter(([k])=>k!=='ack').map(([key,label])=><option key={key} value={key}>{label}</option>)}
                                    </select>
                                    {c.url&&<a href={c.url} target="_blank" rel="noopener noreferrer" className="text-xs text-accent-ink flex gap-1 items-center">Oferta <ExternalLink size={12}/></a>}
                                </div>
                            </article>)}
                        </div>
                    </section>;
                })}
            </div>}
    </section>;
}
