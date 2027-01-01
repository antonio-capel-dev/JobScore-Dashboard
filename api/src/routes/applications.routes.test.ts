import {afterEach,beforeEach,describe,it,expect,vi} from 'vitest';
import express from 'express';
import type {Server} from 'node:http';
import type {AddressInfo} from 'node:net';
import {syntheticEventKey,validateApplicationEvent,foldApplications} from '../services/applicationLedger.service';
const {getUser,readEvents,readLegacy,insert}=vi.hoisted(()=>({getUser:vi.fn(),readEvents:vi.fn(),readLegacy:vi.fn(),insert:vi.fn()}));
vi.mock('../db/supabaseClient',()=>({supabase:{auth:{getUser}}}));
vi.mock('../db/applicationLedger.repository',()=>({readApplicationEvents:readEvents,readLegacyApplications:readLegacy,insertApplicationEvents:insert}));
import router from './applications.routes';

let server:Server,base:string;
const fixture={event_key:syntheticEventKey('sample'),source:'indeed',event_type:'ack',employer:'Demo',job_title:'Python developer',
    job_url:'https://es.indeed.com/viewjob?jk=0123456789abcdef&token=sensitive',occurred_at:'2026-12-30T09:30:00Z'};

describe('rutas privadas con HTTP y repositorio simulado',()=>{
 beforeEach(async()=>{
    vi.stubEnv('OWNER_EMAILS','owner@example.invalid');
    vi.stubEnv('INGEST_API_KEY','fake-fixture-only');
    vi.stubEnv('TRACKING_API_KEY','fake-tracking-only');
    getUser.mockImplementation(async (token:string)=>({data:{user:{email:token==='owner'?'owner@example.invalid':'other@example.invalid'}},error:null}));
    readEvents.mockResolvedValue([]);readLegacy.mockResolvedValue([]);insert.mockResolvedValue(1);
    const app=express();app.use(express.json());app.use(router);
    await new Promise<void>(resolve=>{server=app.listen(0,'127.0.0.1',()=>resolve());});
    base='http://127.0.0.1:'+(server.address() as AddressInfo).port;
 });
 afterEach(async()=>{
    await new Promise<void>(resolve=>{server.close(()=>resolve());});
    vi.clearAllMocks();vi.unstubAllEnvs();
 });
 it('no publica historial al visitante ni a la clave de ingesta',async()=>{
    expect((await fetch(base+'/applications')).status).toBe(401);
    expect((await fetch(base+'/applications',{headers:{'x-api-key':'fake-fixture-only'}})).status).toBe(401);
    expect((await fetch(base+'/applications',{headers:{Authorization:'Bearer other'}})).status).toBe(403);
    expect(readEvents).not.toHaveBeenCalled();
 });
 it('resumen: solo la credencial separada recibe campos mínimos sin notas ni razones y no escribe',async()=>{
    const event=validateApplicationEvent({...fixture,event_type:'rejected'})!;
    readEvents.mockResolvedValue([{...event,rejection_reason:'PRIVATE_FIXTURE'}]);
    readLegacy.mockResolvedValue([{id:1,empresa:'Demo',titulo_puesto:'Prueba',url_oferta:fixture.job_url,estado_candidatura:'descartada',estado_actualizado_en:null,fuente:'Indeed',notas:'PRIVATE_FIXTURE'}]);
    for(const headers of [{},{'x-api-key':'fake-fixture-only'},{'x-tracking-key':'invalid'},{Authorization:'Bearer owner'}] as Record<string,string>[]){
        expect((await fetch(base+'/applications/summary',{headers})).status).toBe(401);
    }
    expect(readEvents).not.toHaveBeenCalled();
    const headers={'x-tracking-key':'fake-tracking-only'};
    const r=await fetch(base+'/applications/summary',{headers});expect(r.status).toBe(200);expect(r.headers.get('cache-control')).toBe('private, no-store');
    const data=await r.json();expect(data.applications).toHaveLength(1);
    expect(Object.keys(data.applications[0]).sort()).toEqual(['key','employer','title','portals','stage','sent_at','updated_at','review_required','url'].sort());
    expect(JSON.stringify(data)).not.toContain('PRIVATE_FIXTURE');expect(readEvents).toHaveBeenCalledWith(false);expect(readLegacy).toHaveBeenCalledWith(false);
    expect((await fetch(base+'/applications',{headers})).status).toBe(401);
    expect((await fetch(base+'/applications/events',{method:'POST',headers:{...headers,'Content-Type':'application/json'},body:JSON.stringify({events:[fixture]})})).status).toBe(401);
    expect(insert).not.toHaveBeenCalled();
 });
 it('no permite que la clave de seguimiento coincida con la de ingesta ni que falte configuración',async()=>{
    vi.stubEnv('TRACKING_API_KEY','fake-fixture-only');
    expect((await fetch(base+'/applications/summary',{headers:{'x-tracking-key':'fake-fixture-only'}})).status).toBe(401);
    vi.stubEnv('TRACKING_API_KEY','');
    expect((await fetch(base+'/applications/summary',{headers:{'x-tracking-key':'fake-tracking-only'}})).status).toBe(401);
    expect(readEvents).not.toHaveBeenCalled();
 });
 it('propietario puede leer, no-cache',async()=>{
    const r=await fetch(base+'/applications',{headers:{Authorization:'Bearer owner'}});
    expect(r.status).toBe(200);expect(await r.json()).toEqual({applications:[]});
    expect(r.headers.get('cache-control')).toBe('private, no-store');
 });
 it('lote no autenticado o inválido no escribe',async()=>{
    const body=JSON.stringify({events:[fixture]});
    expect((await fetch(base+'/applications/events',{method:'POST',headers:{'Content-Type':'application/json'},body})).status).toBe(401);
    const bad=await fetch(base+'/applications/events',{method:'POST',headers:{'Content-Type':'application/json','x-api-key':'fake-fixture-only'},body:JSON.stringify({events:[fixture,{...fixture,raw_email:'privado'}]})});
    expect(bad.status).toBe(400);expect(insert).not.toHaveBeenCalled();
 });
 it('normaliza enlaces y deduplica lote antes de persistir',async()=>{
    const r=await fetch(base+'/applications/events',{method:'POST',headers:{'Content-Type':'application/json','x-api-key':'fake-fixture-only'},body:JSON.stringify({events:[fixture,fixture]})});
    expect(await r.json()).toEqual({received:2,saved:1,duplicates:1});
    expect(insert).toHaveBeenCalledOnce();
    expect(insert.mock.calls[0][0][0].job_url).toBe('https://es.indeed.com/viewjob?jk=0123456789abcdef');
 });
 it('la clave de ingesta no registra eventos manuales y no escribe un lote parcial',async()=>{
    const manual={...fixture,event_key:syntheticEventKey('manual'),source:'manual',event_type:'sent'};
    const r=await fetch(base+'/applications/events',{method:'POST',headers:{'Content-Type':'application/json','x-api-key':'fake-fixture-only'},body:JSON.stringify({events:[fixture,manual]})});
    expect(r.status).toBe(403);expect(insert).not.toHaveBeenCalled();
    const owner=await fetch(base+'/applications/events',{method:'POST',headers:{Authorization:'Bearer owner','Content-Type':'application/json'},body:JSON.stringify({events:[manual]})});
    expect(owner.status).toBe(200);expect(insert).toHaveBeenCalledOnce();
 });
 it('una clave de ingesta tampoco puede crear un evento de oferta recibida',async()=>{
    const r=await fetch(base+'/applications/events',{method:'POST',headers:{'Content-Type':'application/json','x-api-key':'fake-fixture-only'},body:JSON.stringify({events:[{...fixture,event_type:'offer'}]})});
    expect(r.status).toBe(403);expect(insert).not.toHaveBeenCalled();
 });
 it('corregir un acuse sin enlace conserva un solo proceso y exige sesión propietaria',async()=>{
    const pending=validateApplicationEvent({...fixture,event_type:'pending',job_url:null})!;
    readEvents.mockResolvedValue([pending]);
    const url=base+'/applications/'+encodeURIComponent(pending.process_key)+'/status';
    const body=JSON.stringify({stage:'sent'});
    expect((await fetch(url,{method:'POST',headers:{'Content-Type':'application/json','x-api-key':'fake-fixture-only'},body})).status).toBe(401);
    expect((await fetch(url,{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer other'},body})).status).toBe(403);
    expect(insert).not.toHaveBeenCalled();
    const r=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer owner'},body});
    expect(r.status).toBe(200);
    const events=[pending,...insert.mock.calls[0][0]];
    expect(foldApplications(events)).toMatchObject([{key:pending.process_key,event_count:2,stage:'sent',review_required:true}]);
 });
 it('una fase inválida o un proceso ausente no crea eventos',async()=>{
    const url=base+'/applications/'+encodeURIComponent('unlinked:'+syntheticEventKey('missing'))+'/status';
    const send=(stage:string)=>fetch(url,{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer owner'},body:JSON.stringify({stage})});
    expect((await send('ack')).status).toBe(400);
    expect((await send('interview')).status).toBe(404);
    expect(insert).not.toHaveBeenCalled();
 });
 it('vincula un acuse sin enlace con la sesión del propietario y mantiene el historial',async()=>{
    const event=validateApplicationEvent({...fixture,job_url:null})!;readEvents.mockResolvedValue([event]);
    const u=base+'/applications/'+encodeURIComponent(event.process_key)+'/link';
    const body={job_url:fixture.job_url,employer:'Demo',confirmed:true};
    const send=(b:unknown,headers:Record<string,string>)=>fetch(u,{method:'POST',headers:{...headers,'Content-Type':'application/json'},body:JSON.stringify(b)});
    expect((await send(body,{'x-api-key':'fake-fixture-only'})).status).toBe(401);
    expect((await send({...body,confirmed:false},{Authorization:'Bearer owner'})).status).toBe(400);expect(insert).not.toHaveBeenCalled();
    expect((await send(body,{Authorization:'Bearer owner'})).status).toBe(200);
    const link=insert.mock.calls[0][0][0];expect(link.event_type).toBe('linked');expect(link.job_url).toBe('https://es.indeed.com/viewjob?jk=0123456789abcdef');
    readEvents.mockResolvedValue([event,link]);expect((await send(body,{Authorization:'Bearer owner'})).status).toBe(200);expect(insert).toHaveBeenCalledOnce();
    expect((await send({...body,job_url:'https://es.indeed.com/viewjob?jk=abcdef1234567890'},{Authorization:'Bearer owner'})).status).toBe(409);
    expect(foldApplications([event,link])).toMatchObject([{stage:'sent',event_count:1,review_required:false}]);
 });
 it('permite motivo de rechazo solo en fase cerrada',async()=>{
    const event=validateApplicationEvent(fixture)!;readEvents.mockResolvedValue([event]);
    const u=base+'/applications/'+encodeURIComponent(event.process_key)+'/status';const headers={Authorization:'Bearer owner','Content-Type':'application/json'};
    expect((await fetch(u,{method:'POST',headers,body:JSON.stringify({stage:'sent',reason:'No aplica'})})).status).toBe(400);expect(insert).not.toHaveBeenCalled();
    expect((await fetch(u,{method:'POST',headers,body:JSON.stringify({stage:'rejected',reason:'Motivo de prueba'})})).status).toBe(200);
    expect(foldApplications([event,...insert.mock.calls[0][0]])[0]).toMatchObject({stage:'rejected',rejection_reason:'Motivo de prueba'});
 });
});
