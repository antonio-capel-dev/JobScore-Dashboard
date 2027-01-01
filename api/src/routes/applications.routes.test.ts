import {afterEach,beforeEach,describe,it,expect,vi} from 'vitest';
import express from 'express';
import type {Server} from 'node:http';
import type {AddressInfo} from 'node:net';
import {syntheticEventKey} from '../services/applicationLedger.service';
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
});
