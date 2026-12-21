import { describe, it, expect } from 'vitest';
import {
    normalizarFechaPublicacion,
    esOfertaSenior,
    esTecnologiaFueraDeAlcance,
    filterOffers,
    parseOffersCsvFromText,
    type ParsedOffer,
} from './csvImport.service';

describe('csvImport.service', () => {
    describe('normalizarFechaPublicacion', () => {
        it('debe normalizar fechas en formato DD/MM/YYYY a ISO YYYY-MM-DD cuando hay fuente especificada (Tecnoempleo)', () => {
            const fechaTecnoempleo = '24/06/2026';
            const resultado = normalizarFechaPublicacion(fechaTecnoempleo, 'Tecnoempleo');
            expect(resultado).toBe('2026-06-24');
        });

        it('debe mantener la fecha tal cual si viene en formato ISO sin fuente (Adzuna)', () => {
            const fechaAdzuna = '2026-07-01';
            const resultado = normalizarFechaPublicacion(fechaAdzuna, undefined);
            expect(resultado).toBe('2026-07-01');
        });

        it('debe manejar correctamente fechas de fin de año', () => {
            const fecha = '31/12/2026';
            const resultado = normalizarFechaPublicacion(fecha, 'Tecnoempleo');
            expect(resultado).toBe('2026-12-31');
        });

        it('debe normalizar fechas relativas de LinkedIn como "Hace 2 semanas"', () => {
            const resultado = normalizarFechaPublicacion('Hace 2 semanas', 'LinkedIn');
            expect(resultado).toMatch(/^\d{4}-\d{2}-\d{2}$/);
            const esperado = new Date();
            esperado.setDate(esperado.getDate() - 14);
            expect(resultado).toBe(esperado.toISOString().split('T')[0]);
        });
    });

    describe('esOfertaSenior (Filtro Anti-Senior)', () => {
        it('debe detectar como senior títulos con Senior, Sr., Lead, Architect o Staff', () => {
            expect(esOfertaSenior('Senior Frontend Developer', null)).toBe(true);
            expect(esOfertaSenior('Sr. Software Engineer', null)).toBe(true);
            expect(esOfertaSenior('Tech Lead React', null)).toBe(true);
            expect(esOfertaSenior('Software Architect', null)).toBe(true);
            expect(esOfertaSenior('Staff Full Stack Developer', null)).toBe(true);
            expect(esOfertaSenior('Engineering Manager', null)).toBe(true);
        });

        it('debe detectar como senior ofertas que exijan 5+ años de experiencia', () => {
            expect(esOfertaSenior('Full Stack Developer', '5+ años de experiencia')).toBe(true);
            expect(esOfertaSenior('Backend Developer', '+4 años')).toBe(true);
        });

        it('NO debe marcar como senior ofertas de nivel Junior, Trainee o Prácticas', () => {
            expect(esOfertaSenior('Junior Full Stack Developer', '0-1 años')).toBe(false);
            expect(esOfertaSenior('Desarrollador Frontend Junior', null)).toBe(false);
            expect(esOfertaSenior('Trainee Web Developer', 'Sin experiencia')).toBe(false);
            expect(esOfertaSenior('Prácticas Desarrollo React', null)).toBe(false);
        });

        it('debe descartar puestos de perfil experimentado o de dirección aunque no digan Senior', () => {
            expect(esOfertaSenior('Experienced Artificial Intelligence Engineer (AI Engineer)', null)).toBe(true);
            expect(esOfertaSenior('Desarrollador Python experimentado', null)).toBe(true);
            expect(esOfertaSenior('AI Research Lab Co-Founder / CCO (100 % remote)', null)).toBe(true);
            expect(esOfertaSenior('Cofundadora técnica', null)).toBe(true);
            // Las siglas solo cuentan en mayúsculas: "cto" dentro de una palabra o en minúsculas no es un cargo
            expect(esOfertaSenior('Técnico de proyectos de IA', null)).toBe(false);
        });

        it('debe descartar 3 años o más, pero no 2 años ni un rango que empieza por debajo', () => {
            expect(esOfertaSenior('Data Engineer', '3 años')).toBe(true);
            expect(esOfertaSenior('Data Engineer', '+3 años')).toBe(true);
            expect(esOfertaSenior('AI Engineer', '3+ years of experience')).toBe(true);
            expect(esOfertaSenior('Python Developer', '4 years')).toBe(true);
            expect(esOfertaSenior('Data Engineer', '2 años')).toBe(false);
            expect(esOfertaSenior('Data Engineer', '1-3 años')).toBe(false);
            expect(esOfertaSenior('Data Engineer', 'entre 1 y 3 años')).toBe(false);
            expect(esOfertaSenior('Data Engineer', 'No indicado')).toBe(false);
        });
    });

    describe('esTecnologiaFueraDeAlcance (Filtro de Stack)', () => {
        it('descarta Java/Spring, .NET/C#, Angular, WordPress, mantenimiento web y soporte/helpdesk puros', () => {
            expect(esTecnologiaFueraDeAlcance('Desarrollador Java')).toBe(true);
            expect(esTecnologiaFueraDeAlcance('Junior Java Backend Developer')).toBe(true);
            expect(esTecnologiaFueraDeAlcance('Spring Boot Developer')).toBe(true);
            expect(esTecnologiaFueraDeAlcance('Programador .Net')).toBe(true);
            expect(esTecnologiaFueraDeAlcance('Desarrollador C# Junior')).toBe(true);
            expect(esTecnologiaFueraDeAlcance('Frontend Angular Developer')).toBe(true);
            expect(esTecnologiaFueraDeAlcance('Desarrollador Web WordPress con conocimientos SEO')).toBe(true);
            expect(esTecnologiaFueraDeAlcance('Técnico de Mantenimiento Web')).toBe(true);
            expect(esTecnologiaFueraDeAlcance('Técnico de Soporte N1')).toBe(true);
            expect(esTecnologiaFueraDeAlcance('IT Helpdesk Junior')).toBe(true);
        });

        it('NO descarta puestos mixtos que también mencionan Python, IA/AI, datos/data, LLM o ML', () => {
            expect(esTecnologiaFueraDeAlcance('Desarrollador Java y Python')).toBe(false);
            expect(esTecnologiaFueraDeAlcance('Backend Spring Boot / AI Integration')).toBe(false);
            expect(esTecnologiaFueraDeAlcance('Ingeniero .NET y Datos')).toBe(false);
            expect(esTecnologiaFueraDeAlcance('Full Stack Angular + LLM')).toBe(false);
            expect(esTecnologiaFueraDeAlcance('Soporte IA y Automatización')).toBe(false);
            expect(esTecnologiaFueraDeAlcance('C# Developer con ML')).toBe(false);
        });

        it('evita falsos positivos: JavaScript no es Java, ASAP no es SAP y Data Engineer no se descarta', () => {
            expect(esTecnologiaFueraDeAlcance('Junior JavaScript Developer')).toBe(false);
            expect(esTecnologiaFueraDeAlcance('Junior AI Engineer - Incorporación ASAP')).toBe(false);
            expect(esTecnologiaFueraDeAlcance('Data Engineer')).toBe(false);
            expect(esTecnologiaFueraDeAlcance('Junior Data Engineer')).toBe(false);
            expect(esTecnologiaFueraDeAlcance('Data Engineer especialista en Databricks')).toBe(false);
            expect(esTecnologiaFueraDeAlcance('Machine Learning Engineer')).toBe(false);
            expect(esTecnologiaFueraDeAlcance('AI Engineer Junior (LLM)')).toBe(false);
        });

        it('debe descartar ofertas de Cobol, SAP y ABAP', () => {
            expect(esTecnologiaFueraDeAlcance('Programador Cobol')).toBe(true);
            expect(esTecnologiaFueraDeAlcance('Consultor SAP')).toBe(true);
            expect(esTecnologiaFueraDeAlcance('Desarrollador ABAP')).toBe(true);
        });

        it('debe descartar Data Science pura e IA muy especializada', () => {
            expect(esTecnologiaFueraDeAlcance('Data Scientist - Song')).toBe(true);
            expect(esTecnologiaFueraDeAlcance('Computer Vision Engineer (IA)')).toBe(true);
        });

        it('debe descartar ofertas de ciberseguridad y pentesting', () => {
            expect(esTecnologiaFueraDeAlcance('Analista Ciberseguridad Junior')).toBe(true);
            expect(esTecnologiaFueraDeAlcance('Cybersecurity Analyst')).toBe(true);
            expect(esTecnologiaFueraDeAlcance('Penetration Tester Junior')).toBe(true);
        });

        it('NO descarta Audit ni DevOps en el prefiltro', () => {
            expect(esTecnologiaFueraDeAlcance('IT&Data Audit&Assurance')).toBe(false);
            expect(esTecnologiaFueraDeAlcance('DevOps Engineer')).toBe(false);
        });

        it('NO debe descartar ofertas de React, TypeScript, PHP, Node, Python o IA', () => {
            expect(esTecnologiaFueraDeAlcance('Junior React Developer')).toBe(false);
            expect(esTecnologiaFueraDeAlcance('Desarrollador/a Front-End (React / Next.js)')).toBe(false);
            expect(esTecnologiaFueraDeAlcance('Programador/a PHP (Laravel / Symfony)')).toBe(false);
            expect(esTecnologiaFueraDeAlcance('Backend NodeJS / NestJS Developer')).toBe(false);
            expect(esTecnologiaFueraDeAlcance('Ingeniero/a de Software Frontend (Junior)')).toBe(false);
            expect(esTecnologiaFueraDeAlcance('IA Developer')).toBe(false);
            expect(esTecnologiaFueraDeAlcance('Frontend React - TV')).toBe(false);
            expect(esTecnologiaFueraDeAlcance('Desarrollador/a QA')).toBe(false);
        });
    });

    describe('filterOffers', () => {
        const baseOffer: ParsedOffer = {
            fecha_scrape: '2026-09-02',
            fecha_publicacion: '2026-09-01',
            fuente: 'Adzuna',
            encaja_perfil: null,
            empresa: 'Acme Corp',
            titulo_puesto: 'Junior React Developer',
            categoria: 'WEB',
            ubicacion: 'Málaga',
            modalidad: 'hibrido',
            salario_min: 20000,
            salario_max: 25000,
            experiencia_requerida: '1 año',
            stack_tecnologico: ['React', 'TypeScript'],
            nivel_ingles: 'B2',
            url_oferta: 'https://ejemplo.com/1'
        };

        it('debe conservar ofertas junior híbridas/presenciales en Málaga', () => {
            const resultado = filterOffers([baseOffer]);
            expect(resultado).toHaveLength(1);
        });

        it('debe descartar ofertas híbridas/presenciales fuera de Málaga', () => {
            const ofertaMadrid = { ...baseOffer, ubicacion: 'Madrid', modalidad: 'hibrido' };
            const resultado = filterOffers([ofertaMadrid]);
            expect(resultado).toHaveLength(0);
        });

        it('debe conservar ofertas remotas en cualquier ubicación de España', () => {
            const ofertaRemota = { ...baseOffer, ubicacion: 'Barcelona', modalidad: 'remoto' };
            const resultado = filterOffers([ofertaRemota]);
            expect(resultado).toHaveLength(1);
        });

        it('debe descartar automáticamente ofertas senior independientemente de la ubicación', () => {
            const ofertaSenior = { ...baseOffer, titulo_puesto: 'Senior Full Stack Lead' };
            const resultado = filterOffers([ofertaSenior]);
            expect(resultado).toHaveLength(0);
        });

        it('debe descartar ofertas con salario mínimo menor a 5.000€', () => {
            const ofertaBajoSalario = { ...baseOffer, salario_min: 4000 };
            const resultado = filterOffers([ofertaBajoSalario]);
            expect(resultado).toHaveLength(0);
        });

        it('debe conservar ofertas con salario mínimo de 5.000€ o más', () => {
            const ofertaSalarioValido = { ...baseOffer, salario_min: 8000 };
            const resultado = filterOffers([ofertaSalarioValido]);
            expect(resultado).toHaveLength(1);
        });

        it('debe descartar ofertas de tecnologías fuera de alcance (Cobol, Data Scientist, Java puro...)', () => {
            const ofertaCobol = { ...baseOffer, titulo_puesto: 'Programador Cobol' };
            const ofertaDS = { ...baseOffer, titulo_puesto: 'Data Scientist' };
            const ofertaJava = { ...baseOffer, titulo_puesto: 'Junior Java Spring Developer' };
            const resultado = filterOffers([ofertaCobol, ofertaDS, ofertaJava]);
            expect(resultado).toHaveLength(0);
        });

        it('debe descartar perfiles personales y posts de LinkedIn que no son ofertas', () => {
            const perfil = {
                ...baseOffer,
                titulo_puesto: 'José Carlos Díaz Torres',
                url_oferta: 'https://www.linkedin.com/in/jose-carlos-diaz',
            };
            const post = {
                ...baseOffer,
                titulo_puesto: 'Post sobre IA',
                url_oferta: 'https://www.linkedin.com/posts/alguien-123',
            };
            expect(filterOffers([perfil, post])).toHaveLength(0);
        });

        it('debe conservar Junior Data Engineer en Málaga', () => {
            const ofertaDE = { ...baseOffer, titulo_puesto: 'Junior Data Engineer', experiencia_requerida: null };
            expect(filterOffers([ofertaDE])).toHaveLength(1);
        });

        it('debe conservar presencial/híbrido en los alrededores de Málaga', () => {
            const ofertaPTA = { ...baseOffer, ubicacion: 'Campanillas, Andalucía, España', modalidad: 'presencial' };
            const ofertaTorremolinos = { ...baseOffer, ubicacion: 'Torremolinos', modalidad: 'hibrido' };
            expect(filterOffers([ofertaPTA, ofertaTorremolinos])).toHaveLength(2);
        });

        it('debe descartar presencial en un pueblo fuera de la zona', () => {
            const ofertaMarbella = { ...baseOffer, ubicacion: 'Marbella, Andalucía, España', modalidad: 'presencial' };
            expect(filterOffers([ofertaMarbella])).toHaveLength(0);
        });
    });

    describe('parseOffersCsvFromText (limpieza + prefiltro + deduplicación)', () => {
        it('conserva una junior de InfoJobs con salario posiblemente mensual y experiencia deseable', () => {
            const cabecera = 'fuente,empresa,titulo_puesto,categoria,ubicacion,modalidad,salario_min,experiencia_requerida,url_oferta,description';
            const candidatos = parseOffersCsvFromText([
                cabecera,
                'InfoJobs,Empresa A,Técnico de IA Junior,IA,Málaga,presencial,1400,3 años valorable,https://www.infojobs.net/malaga/ia-junior/of-iaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa,Python y SQL para un puesto junior.',
                'InfoJobs,Empresa B,Data Engineer,IA,Málaga,presencial,28000,,https://www.infojobs.net/malaga/data-engineer/of-ibbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb,Se requieren 3 años de experiencia.',
            ].join('\n'));
            expect(candidatos.map(o => o.empresa)).toEqual(['Empresa A']);
        });

        it('deduplica InfoJobs por ID aunque cambien el título y el enlace', () => {
            const id = 'a'.repeat(32);
            const cabecera = 'fuente,empresa,titulo_puesto,categoria,ubicacion,modalidad,url_oferta';
            const ofertas = parseOffersCsvFromText([
                cabecera,
                `InfoJobs,Empresa,Técnico de IA Junior,IA,Málaga,hibrido,https://www.infojobs.net/malaga/tecnico-ia/of-i${id}?origin=A`,
                `InfoJobs,Empresa,Desarrollador Python Junior,IA,Málaga,hibrido,https://infojobs.net/malaga/python-junior/of-i${id}?origin=B`,
            ].join('\n'));
            expect(ofertas).toHaveLength(1);
        });

        it('limpia modalidad, título y empresa antes de filtrar y deduplica ofertas repetidas en la misma subida', () => {
            const csv = [
                'fecha_scrape,fecha_publicacion,fuente,empresa,titulo_puesto,categoria,ubicacion,modalidad,salario_min,salario_max,experiencia_requerida,stack_tecnologico,nivel_ingles,url_oferta',
                '2026-11-27,2026-11-26,LinkedIn,Grupo Digital,"Data Engineer (Python & Databricks) - Málaga | Híbrido - Málaga,Málaga,00000,ES",IA,Málaga,presencial,,,1 año,"Python,SQL",B2,https://www.linkedin.com/jobs/view/1',
                '2026-11-27,2026-11-27,LinkedIn,Grupo Digital,"Data Engineer (Python & Databricks) – Málaga | Híbrido - Málaga,Málaga,00000,ES",IA,Málaga,presencial,,,1 año,"Python,SQL",B2,https://www.linkedin.com/jobs/view/2',
                '2026-11-27,2026-11-27,InfoJobs,"Técnico de IA – RAG","Técnico de IA – RAG",IA,Madrid,presencial,,,0-1 años,"Python,RAG",B2,https://www.infojobs.net/oferta/3',
                '2026-11-27,2026-11-27,InfoJobs,"Técnico de IA – Remoto","Técnico de IA – Remoto",IA,Madrid,presencial,,,0-1 años,"Python,RAG",B2,https://www.infojobs.net/oferta/4',
            ].join('\n');

            const ofertas = parseOffersCsvFromText(csv);

            // 1) Las dos de Grupo Digital se limpian y deduplican en una sola (hibrido, título limpio)
            // 2) InfoJobs Madrid presencial se descarta por zona
            // 3) InfoJobs Madrid con "Remoto" en el título pasa a remoto y se conserva con empresa = "No indicada"
            expect(ofertas).toHaveLength(2);
            expect(ofertas[0].titulo_puesto).toBe('Data Engineer (Python & Databricks)');
            expect(ofertas[0].modalidad).toBe('hibrido');
            expect(ofertas[1].empresa).toBe('No indicada');
            expect(ofertas[1].modalidad).toBe('remoto');
        });
    });

    describe('parseOffersCsvFromText con normalización', () => {
        const cabecera = 'fecha_scrape,fecha_publicacion,fuente,empresa,titulo_puesto,categoria,ubicacion,modalidad,url_oferta';
        const fila = (empresa: string, titulo: string, modalidad: string, url: string) =>
            `2026-11-25,2026-11-25,LinkedIn,${empresa},"${titulo}",IA,Málaga,${modalidad},${url}`;

        it('corrige con el título la ciudad y la modalidad antes de filtrar por zona', () => {
            const csv = [cabecera, fila('Experis IT', 'Desarrollador Python/Jenkins Híbrido Barcelona(H/M/X)', 'presencial', 'https://x/1')].join('\n');
            expect(parseOffersCsvFromText(csv)).toHaveLength(0);
        });

        it('descarta en prefiltro una presencial etiquetada como Málaga cuyo enlace de InfoJobs es de Barcelona', () => {
            const csv = [
                'fecha_scrape,fecha_publicacion,fuente,empresa,titulo_puesto,categoria,ubicacion,modalidad,url_oferta,description',
                '2026-12-18,2026-12-18,InfoJobs,Desarrollador/a,Desarrollador/a,IA,Málaga,presencial,https://www.infojobs.net/barcelona/desarrollador/of-i4c41bd8d5b4dcd88f1f3265ff2cb7b,"Trabajo presencial en Barcelona - oficinas centrales."',
            ].join('\n');
            expect(parseOffersCsvFromText(csv)).toHaveLength(0);
        });

        it('pasa a remoto una oferta presencial cuyo título dice REMOTO', () => {
            const csv = [cabecera, fila('METRICA', 'Ingeniero/a de Software para sistemas críticos. REMOTO', 'presencial', 'https://x/2')].join('\n');
            const [oferta] = parseOffersCsvFromText(csv);
            expect(oferta.modalidad).toBe('remoto');
        });

        it('descarta un nombre de persona colado como puesto y marca la empresa que repite el título', () => {
            const csv = [
                cabecera,
                fila('Confidencial', 'José Carlos Díaz Torres', 'presencial', 'https://x/3'),
                fila('Técnico de IA – Sistemas Multiagente y RAG', 'Técnico de IA – Sistemas Multiagente y RAG', 'presencial', 'https://x/4'),
            ].join('\n');
            const ofertas = parseOffersCsvFromText(csv);
            expect(ofertas).toHaveLength(1);
            expect(ofertas[0].empresa).toBe('No indicada');
        });
    });
});
