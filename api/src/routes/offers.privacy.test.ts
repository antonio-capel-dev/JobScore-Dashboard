import {afterEach,beforeEach,describe,it,expect,vi} from 'vitest';
import express from 'express';
import type {Server} from 'node:http';
import type {AddressInfo} from 'node:net';
const {getUser,readOffers}=vi.hoisted(()=>({getUser:vi.fn(),readOffers:vi.fn()}));
vi.mock('../db/supabaseClient',()=>({supabase:{auth:{getUser}}}));
vi.mock('../db/offers.repository',async(importOriginal)=>({...(await importOriginal<typeof import('../db/offers.repository')>()),obtenerOfertas:readOffers}));
import router from './offers.routes';
let server:Server,base:string;
const row={id:1,titulo_puesto:'Demo developer',empresa:'Empresa de ejemplo',url_oferta:'https://example.invalid/oferta',score:85,
    notas:'PRIVATE_FIXTURE',estado_candidatura:'entrevista',recomendacion:'PRIVATE_FIXTURE',brecha_principal:'PRIVATE_FIXTURE',columna_futura:'PRIVATE_FIXTURE'};
describe('catálogo real y rol: pruebas HTTP sin contacto externo',()=>{
    beforeEach(async()=>{
        vi.stubEnv('OWNER_EMAILS','owner@example.invalid');vi.stubEnv('INGEST_API_KEY','fixture-ingest');
        getUser.mockImplementation(async (token:string)=>token==='expired'?{data:{user:null},error:'expired'}:{data:{user:{email:token==='owner'?'owner@example.invalid':'other@example.invalid'}},error:null});
        readOffers.mockResolvedValue([row]);const app=express();app.use(router);
        await new Promise<void>(resolve=>{server=app.listen(0,'127.0.0.1',()=>resolve());});base='http://127.0.0.1:'+(server.address() as AddressInfo).port;
    });
    afterEach(async()=>{await new Promise<void>(resolve=>{server.close(()=>resolve());});vi.clearAllMocks();vi.unstubAllEnvs();});
    it('visitante, cuenta ajena y token caducado no pueden consultar el catálogo real',async()=>{
        for(const [headers,status] of [[{},401],[{Authorization:'Bearer other'},403],[{Authorization:'Bearer expired'},401]] as Array<[Record<string,string>,number]>) {
            const r=await fetch(base+'/offers?limite=1',{headers});expect(r.status).toBe(status);expect(await r.text()).not.toContain('PRIVATE_FIXTURE');expect(r.headers.get('cache-control')).toBe('private, no-store');
        }
        expect(readOffers).not.toHaveBeenCalled();
    });
    it('la clave de ingesta solo accede a campos de oferta; no consigue rol propietario',async()=>{
        const headers={'x-api-key':'fixture-ingest'};
        expect(await (await fetch(base+'/auth/role',{headers})).json()).toEqual({role:'visitor'});
        const r=await fetch(base+'/offers',{headers});expect(r.status).toBe(200);
        expect(await r.json()).toEqual([{id:1,titulo_puesto:'Demo developer',empresa:'Empresa de ejemplo',url_oferta:'https://example.invalid/oferta'}]);
    });
    it('la sesión propietaria puede consultar datos reales y verificar rol sin caché',async()=>{
        const headers={Authorization:'Bearer owner'};const role=await fetch(base+'/auth/role',{headers});expect(await role.json()).toEqual({role:'owner'});expect(role.headers.get('cache-control')).toBe('private, no-store');
        const offers=await fetch(base+'/offers',{headers});expect(offers.status).toBe(200);expect(await offers.json()).toEqual([row]);expect(offers.headers.get('cache-control')).toBe('private, no-store');
    });
    it('una caída de autenticación impide leer el catálogo',async()=>{
        getUser.mockRejectedValue(new Error('simulated outage'));const headers={Authorization:'Bearer owner'};
        expect((await fetch(base+'/auth/role',{headers})).status).toBe(503);expect((await fetch(base+'/offers',{headers})).status).toBe(503);expect(readOffers).not.toHaveBeenCalled();
    });
    it('una clave de ingesta no convierte al radar en administrador de notas, purga o kits',async()=>{
        const headers={'x-api-key':'fixture-ingest','Content-Type':'application/json'};
        for(const [method,path] of [['PATCH','/offers/1/status'],['POST','/offers/manual'],['DELETE','/offers/purge'],['POST','/offers/1/kit']]){
            const r=await fetch(base+path,{method,headers,body:'{}'});expect(r.status).toBe(401);
        }
    });
});
