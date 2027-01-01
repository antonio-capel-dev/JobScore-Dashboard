import {describe,it,expect} from 'vitest';
import {canonicalJobUrl, validateApplicationEvent, foldApplications, syntheticEventKey} from './applicationLedger.service';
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
});
