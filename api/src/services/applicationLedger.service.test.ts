import {describe,it,expect} from 'vitest';
import {canonicalJobUrl, createLinkEvent, validateApplicationEvent, foldApplications, syntheticEventKey} from './applicationLedger.service';
const input=(id:string,event_type='ack',job_url:string|null='https://es.indeed.com/viewjob?jk=0123456789abcdef&tracking=x',date='2026-12-30T09:00:00Z')=>({
 event_key:syntheticEventKey(id),source:'indeed',event_type,employer:'Empresa ficticia',job_title:'Python developer',
 job_url,occurred_at:date,review_required:false
});
describe('registro privado de candidatura',()=>{
 it('mismo ID LinkedIn con y sin slug y parámetros',()=>{
  expect(canonicalJobUrl('https://es.linkedin.com/jobs/view/software-builder-4486581671?token=secreto')).toEqual(canonicalJobUrl('https://www.linkedin.com/comm/jobs/view/4486581671/'));
 });
 it('descarta dominios engañosos, credenciales, links externos y perfiles',()=>{
  for(const u of ['https://linkedin.com.evil.example/jobs/view/4486581671','https://user:pw@linkedin.com/jobs/view/4486581671','https://www.linkedin.com/in/persona','https://evil.example/','http://es.indeed.com/viewjob?jk=0123456789abcdef']) expect(canonicalJobUrl(u)).toBeNull();
 });
 it('elimina tokens y fusiona dos acuses con ID igual',()=>{
  const a=validateApplicationEvent(input('a'))!,b=validateApplicationEvent(input('b'))!;
  expect(a.job_url).toBe('https://es.indeed.com/viewjob?jk=0123456789abcdef');
  const cards=foldApplications([a,b,a]);
  expect(cards).toHaveLength(1);expect(cards[0].event_count).toBe(2);expect(cards[0].stage).toBe('sent');
 });
 it('rechaza dos identificadores Indeed en el mismo enlace',()=>{
  expect(canonicalJobUrl('https://es.indeed.com/viewjob?jk=0123456789abcdef&jk=abcdef1234567890')).toBeNull();
  expect(validateApplicationEvent(input('a','ack','https://es.indeed.com/viewjob?jk=0123456789abcdef&jk=abcdef1234567890'))).toBeNull();
 });
 it('un aviso de completar candidatura no cuenta como envío',()=>{
  const pending=validateApplicationEvent(input('pending','pending'))!;
  const card=foldApplications([pending])[0];
  expect(card.stage).toBe('pending');expect(card.sent_at).toBeNull();expect(card.review_required).toBe(true);
 });
 it('acuse tardío no convierte entrevista en enviada',()=>{
  const a=validateApplicationEvent(input('i','interview'))!;
  const b=validateApplicationEvent(input('a','ack',undefined,'2026-12-31T08:00:00Z'))!;
  expect(foldApplications([a,b])[0].stage).toBe('interview');
 });
 it('no fusiona ofertas distintas solo por nombre',()=>{
  const a=validateApplicationEvent(input('a'))!;
  const b=validateApplicationEvent(input('b','ack','https://es.indeed.com/viewjob?jk=abcdef1234567890'))!;
  expect(foldApplications([a,b])).toHaveLength(2);
 });
 it('sin URL conserva el acuse separado y marcado para revisar',()=>{
  const a=validateApplicationEvent(input('a','ack',null))!;
  const b=validateApplicationEvent(input('b','ack',null))!;
  expect(foldApplications([a,b])).toHaveLength(2);expect(foldApplications([a])[0].review_required).toBe(true);
 });
 it('vinculación confirmada de acuse sin URL conserva un solo historial y la fase avanzada',()=>{
  const original=validateApplicationEvent(input('unlinked','ack',null))!;
  const existing=validateApplicationEvent(input('existing','interview'))!;
  const card=foldApplications([original])[0];
  const link=createLinkEvent(card,{confirmed:true,job_url:existing.job_url,employer:existing.employer})!;
  const cards=foldApplications([original,existing,link,link]);
  expect(cards).toHaveLength(1);expect(cards[0]).toMatchObject({stage:'interview',event_count:2,review_required:false,employer:existing.employer});
  expect(createLinkEvent(card,{confirmed:false,job_url:existing.job_url,employer:existing.employer})).toBeNull();
  expect(createLinkEvent(cards[0],{confirmed:true,job_url:'https://es.indeed.com/viewjob?jk=abcdef1234567890',employer:existing.employer})).toBeNull();
 });
 it('verificar una identidad no convierte un pendiente en enviado',()=>{
  const e=validateApplicationEvent(input('pending-link','pending',null))!;
  const link=createLinkEvent(foldApplications([e])[0],{confirmed:true,job_url:'https://es.indeed.com/viewjob?jk=0123456789abcdef',employer:'Demo'})!;
  expect(foldApplications([e,link])[0]).toMatchObject({stage:'pending',review_required:true,sent_at:null});
 });
 it('registro manual conserva el portal y motivo declarado de descarte',()=>{
  const sent=validateApplicationEvent({...input('from-other','sent',null),source:'manual',portal:'infojobs'})!;
  const rejected={...sent,event_key:syntheticEventKey('declared-rejection'),event_type:'rejected' as const,occurred_at:'2026-12-31T12:00:00.000Z',rejection_reason:'Motivo comunicado de prueba'};
  expect(foldApplications([sent,rejected])[0]).toMatchObject({stage:'rejected',portals:['infojobs'],rejection_reason:'Motivo comunicado de prueba'});
  expect(validateApplicationEvent({...input('no-portal'),portal:'openclaw'})).toBeNull();
  expect(validateApplicationEvent({...input('no-fake-link'),source:'manual',event_type:'linked'})).toBeNull();
 });
 it('identifica enlaces de InfoJobs y Tecnoempleo sin los parámetros',()=>{
  expect(canonicalJobUrl('https://www.infojobs.net/malaga/desarrollador/of-i'+'a'.repeat(32)+'?tracking=private')).toMatchObject({key:'infojobs:'+'a'.repeat(32),url:'https://www.infojobs.net/malaga/desarrollador/of-i'+'a'.repeat(32)});
  expect(canonicalJobUrl('https://www.tecnoempleo.com/python-demo/apis/rf-'+'b'.repeat(20)+'?utm=private')).toMatchObject({key:'tecnoempleo:'+'b'.repeat(20)});
 });
 it('rechaza correo bruto, fecha no válida y URL privada',()=>{
  expect(validateApplicationEvent({...input('a'),raw_email:'privado'})).toBeNull();
  expect(validateApplicationEvent({...input('b'),occurred_at:'sin fecha'})).toBeNull();
  expect(validateApplicationEvent(input('c','ack','https://mail.google.com/mail/u/0/#inbox'))).toBeNull();
 });
 it('reutiliza una ficha antigua por ID exacto y no inventa la fecha del envío',()=>{
  const a=validateApplicationEvent(input('a'))!;
  const legacy={id:1,empresa:'Empresa ficticia',titulo_puesto:'Python developer',url_oferta:a.job_url,estado_candidatura:'entrevista',estado_actualizado_en:'2026-12-31T08:00:00Z'};
  expect(foldApplications([], [legacy])[0].sent_at).toBeNull();
  const c=foldApplications([a],[legacy]);
  expect(c).toHaveLength(1);expect(c[0].stage).toBe('interview');expect(c[0].legacy_id).toBe(1);
 });
 it('un descarte anterior no acredita un rechazo de empresa',()=>{
  const legacy={id:1,empresa:'Empresa ficticia',titulo_puesto:'Python developer',url_oferta:null,estado_candidatura:'descartada',estado_actualizado_en:null,fuente:'InfoJobs',notas:'Nota antigua ficticia'};
  expect(foldApplications([],[legacy])[0]).toMatchObject({stage:'closed_unknown',sent_at:null,rejection_reason:null,portals:['infojobs'],legacy_note:'Nota antigua ficticia'});
 });
});
