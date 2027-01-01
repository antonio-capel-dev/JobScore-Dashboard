import type { Offer } from '../types/offer';

// Datos escritos para la demostración. Nunca se generan a partir de Supabase, Gmail,
// candidaturas reales ni del perfil privado. No representan vacantes existentes.
const ejemplos: Array<Pick<Offer,'titulo_puesto'|'categoria'|'modalidad'|'ubicacion'|'fuente'|'stack_tecnologico'|'score'|'salario_min'|'salario_max'|'experiencia_requerida'>> = [
    {titulo_puesto:'Python Developer Junior',categoria:'IA',modalidad:'hibrido',ubicacion:'Málaga',fuente:'Portal A (demo)',stack_tecnologico:['Python','SQL','FastAPI','Git'],score:91,salario_min:23000,salario_max:28000,experiencia_requerida:'0–1 años'},
    {titulo_puesto:'Data Engineer Junior',categoria:'IA',modalidad:'presencial',ubicacion:'Málaga',fuente:'Portal B (demo)',stack_tecnologico:['Python','PostgreSQL','ETL','pandas'],score:88,salario_min:24000,salario_max:29000,experiencia_requerida:'0–2 años'},
    {titulo_puesto:'Especialista de automatización',categoria:'IA',modalidad:'remoto',ubicacion:'España',fuente:'Portal C (demo)',stack_tecnologico:['Python','API REST','n8n','SQL'],score:83,salario_min:25000,salario_max:31000,experiencia_requerida:'1 año'},
    {titulo_puesto:'Desarrollador Full Stack',categoria:'WEB',modalidad:'hibrido',ubicacion:'Málaga',fuente:'Portal D (demo)',stack_tecnologico:['React','TypeScript','Node.js','PostgreSQL'],score:76,salario_min:22000,salario_max:27000,experiencia_requerida:'1–2 años'},
    {titulo_puesto:'Analista de datos',categoria:'IA',modalidad:'presencial',ubicacion:'Málaga',fuente:'Portal B (demo)',stack_tecnologico:['SQL','pandas','Power BI'],score:72,salario_min:21000,salario_max:26000,experiencia_requerida:'0–2 años'},
    {titulo_puesto:'Ingeniero de integración',categoria:'WEB',modalidad:'remoto',ubicacion:'España',fuente:'Portal A (demo)',stack_tecnologico:['TypeScript','API REST','Docker'],score:66,salario_min:26000,salario_max:32000,experiencia_requerida:'2 años'},
    {titulo_puesto:'Desarrollador de plataformas',categoria:'WEB',modalidad:'hibrido',ubicacion:'Málaga',fuente:'Portal C (demo)',stack_tecnologico:['Java','Spring','SQL'],score:55,salario_min:25000,salario_max:30000,experiencia_requerida:'2 años'},
    {titulo_puesto:'Técnico de IA aplicada',categoria:'IA',modalidad:'presencial',ubicacion:'Málaga',fuente:'Portal D (demo)',stack_tecnologico:['Python','LLM','API REST','Git'],score:94,salario_min:24000,salario_max:32000,experiencia_requerida:'0–1 años'},
];
const skillsSimuladas = new Set(['Python','SQL','FastAPI','Git','React','TypeScript','API REST','pandas']);
export function crearOfertasDemo(ahora=Date.now()): Offer[] {
    return ejemplos.map((o,i)=>{
        const fecha=new Date(ahora-i*86400000).toISOString();
        const score=o.score??0;
        return {...o,id:-(i+1),empresa:`Empresa ficticia ${String.fromCharCode(65+i)}`,
            fecha_scrape:fecha,fecha_publicacion:fecha,created_at:fecha,encaja_perfil:score>=75?'Si':score>=60?'Quizas':'No',
            nivel_ingles:'B2 (ejemplo)',url_oferta:'',tecnologias_coincidentes:o.stack_tecnologico.filter(t=>skillsSimuladas.has(t)),
            brecha_principal:null,recomendacion:null,estado_candidatura:null,estado_actualizado_en:null,notas:null};
    });
}
