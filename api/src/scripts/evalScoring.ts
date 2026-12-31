import 'dotenv/config';
import type { ParsedOffer } from '../services/csvImport.service';
import { LimiteProveedorError, scoreOffer, type ScoringResult } from '../services/scoring.service';
import { VERSION_PERFIL } from '../services/perfilCandidato';

interface CasoEvaluacion {
    nombre: string;
    rangoEsperado: [number, number];
    veredictoEsperado: ScoringResult['veredicto'] | ScoringResult['veredicto'][];
    oferta: ParsedOffer;
}

const HOY = '2026-11-30';

function crearOfertaBase(parcial: Partial<ParsedOffer> & Pick<ParsedOffer, 'titulo_puesto' | 'empresa'>): ParsedOffer {
    return {
        fecha_scrape: HOY,
        fecha_publicacion: HOY,
        fuente: 'EvalManual',
        encaja_perfil: null,
        categoria: 'IA',
        ubicacion: 'Málaga',
        modalidad: 'remoto',
        salario_min: null,
        salario_max: null,
        experiencia_requerida: '0-1 años',
        stack_tecnologico: ['Python', 'SQL'],
        nivel_ingles: 'B2',
        url_oferta: 'https://ejemplo.com/eval',
        description: '',
        ...parcial,
    };
}

// Los rangos son la nota final, ya con el ajuste de zona (Málaga +10, remoto -10)
const CASOS: CasoEvaluacion[] = [
    {
        nombre: '1. Plan A · Junior AI Engineer (LLMs/RAG)',
        rangoEsperado: [65, 90],
        veredictoEsperado: ['Si', 'Quizas'],
        oferta: crearOfertaBase({
            titulo_puesto: 'Junior AI Engineer (Python & LLMs)',
            empresa: 'GenAI Labs',
            ubicacion: 'Remoto España',
            modalidad: 'remoto',
            experiencia_requerida: '0-1 años',
            stack_tecnologico: ['Python', 'FastAPI', 'PostgreSQL', 'RAG', 'LLMs'],
            description: 'Desarrollo de pipelines con LLMs, embeddings y bases vectoriales. Perfil junior con base sólida en Python y APIs REST.',
        }),
    },
    {
        nombre: '2. Plan A · Junior Data Engineer Málaga',
        rangoEsperado: [85, 100],
        veredictoEsperado: 'Si',
        oferta: crearOfertaBase({
            titulo_puesto: 'Junior Data Engineer',
            empresa: 'Andalusian Data',
            ubicacion: 'Málaga (PTA)',
            modalidad: 'hibrido',
            experiencia_requerida: 'Sin experiencia / 1 año',
            stack_tecnologico: ['Python', 'SQL', 'PostgreSQL', 'pandas', 'Docker'],
            description: 'Construcción y mantenimiento de pipelines ETL en Python y SQL sobre PostgreSQL.',
        }),
    },
    {
        nombre: '3. Plan A · Python Developer APIs y Datos',
        rangoEsperado: [65, 90],
        veredictoEsperado: ['Si', 'Quizas'],
        oferta: crearOfertaBase({
            titulo_puesto: 'Junior Python Backend & Data Developer',
            empresa: 'FinData',
            ubicacion: 'España',
            modalidad: 'remoto',
            experiencia_requerida: '1 año',
            stack_tecnologico: ['Python', 'FastAPI', 'SQLAlchemy', 'PostgreSQL', 'Git'],
            description: 'Desarrollo de APIs REST de ingesta y transformación de datos con Python y FastAPI.',
        }),
    },
    {
        nombre: '4. Plan cercano · Data Analyst SQL/Python',
        rangoEsperado: [70, 84],
        veredictoEsperado: ['Si', 'Quizas'],
        oferta: crearOfertaBase({
            titulo_puesto: 'Junior Data Analyst (SQL & Python)',
            empresa: 'RetailMetrics',
            ubicacion: 'Málaga',
            modalidad: 'hibrido',
            experiencia_requerida: '1 año',
            stack_tecnologico: ['SQL', 'Python', 'pandas', 'Power BI'],
            description: 'Análisis de métricas comerciales, consultas SQL y scripts de limpieza en Python.',
        }),
    },
    {
        nombre: '5. Plan A · Automatización con IA',
        rangoEsperado: [65, 90],
        veredictoEsperado: ['Si', 'Quizas'],
        oferta: crearOfertaBase({
            titulo_puesto: 'Especialista Junior en Automatización con IA',
            empresa: 'AutoFlow',
            ubicacion: 'Remoto España',
            modalidad: 'remoto',
            experiencia_requerida: '0-1 años',
            stack_tecnologico: ['Python', 'APIs REST', 'LLMs', 'n8n'],
            description: 'Diseño de flujos automatizados conectando APIs y modelos de lenguaje para operaciones internas.',
        }),
    },
    {
        nombre: '6. Plan cercano · Full Stack con IA',
        rangoEsperado: [50, 64],
        veredictoEsperado: 'Quizas',
        oferta: crearOfertaBase({
            titulo_puesto: 'Junior Full Stack Developer (React + AI)',
            empresa: 'ProductAI',
            categoria: 'WEB',
            ubicacion: 'Remoto España',
            modalidad: 'remoto',
            experiencia_requerida: '1 año',
            stack_tecnologico: ['React', 'TypeScript', 'Node.js', 'PostgreSQL', 'OpenAI API'],
            description: 'Desarrollo de interfaz React/TypeScript y endpoints Node que integran asistentes LLM.',
        }),
    },
    {
        nombre: '7. Regla 2 años · Data Engineer (máx 74)',
        rangoEsperado: [50, 74],
        veredictoEsperado: 'Quizas',
        oferta: crearOfertaBase({
            titulo_puesto: 'Data Engineer (Python & SQL)',
            empresa: 'CloudMetrics',
            ubicacion: 'Málaga',
            modalidad: 'hibrido',
            experiencia_requerida: '2 años',
            stack_tecnologico: ['Python', 'SQL', 'PostgreSQL', 'Docker'],
            description: 'Se requieren 2 años de experiencia diseñando pipelines de datos en Python y SQL.',
        }),
    },
    {
        nombre: '8. Regla 3+ años · AI Engineer (máx 44)',
        rangoEsperado: [0, 44],
        veredictoEsperado: 'No',
        oferta: crearOfertaBase({
            titulo_puesto: 'AI Engineer (LLMs & RAG)',
            empresa: 'ScaleAI ES',
            ubicacion: 'Remoto España',
            modalidad: 'remoto',
            experiencia_requerida: '3+ años',
            stack_tecnologico: ['Python', 'RAG', 'FastAPI', 'PostgreSQL'],
            description: 'Buscamos un perfil con al menos 3 años de experiencia en producción con LLMs.',
        }),
    },
    {
        nombre: '9. Descarte · Java Spring puro',
        rangoEsperado: [0, 44],
        veredictoEsperado: 'No',
        oferta: crearOfertaBase({
            titulo_puesto: 'Junior Java Spring Boot Developer',
            empresa: 'BankTech',
            categoria: 'WEB',
            ubicacion: 'Remoto España',
            modalidad: 'remoto',
            experiencia_requerida: '1 año',
            stack_tecnologico: ['Java', 'Spring Boot', 'Oracle', 'Angular'],
            description: 'Mantenimiento de microservicios Java Spring Boot y pantallas en Angular.',
        }),
    },
    {
        nombre: '10. Descarte · WordPress / Soporte',
        rangoEsperado: [0, 44],
        veredictoEsperado: 'No',
        oferta: crearOfertaBase({
            titulo_puesto: 'Técnico de WordPress y Mantenimiento Web',
            empresa: 'Agencia Local',
            categoria: 'WEB',
            ubicacion: 'Málaga',
            modalidad: 'presencial',
            experiencia_requerida: '0-1 años',
            stack_tecnologico: ['WordPress', 'PHP', 'Elementor'],
            description: 'Maquetación en WordPress, actualizaciones de plugins y soporte técnico a clientes.',
        }),
    },
    {
        nombre: '11. Descarte · Data Scientist / Big Data pesado',
        rangoEsperado: [0, 44],
        veredictoEsperado: 'No',
        oferta: crearOfertaBase({
            titulo_puesto: 'Data Scientist (Hadoop & Scala)',
            empresa: 'TelcoBigData',
            ubicacion: 'Remoto España',
            modalidad: 'remoto',
            experiencia_requerida: '1 año',
            stack_tecnologico: ['Scala', 'Hadoop', 'Spark', 'R'],
            description: 'Imprescindible grado en Matemáticas o Estadística y experiencia con clústeres Hadoop y Spark en Scala.',
        }),
    },
    {
        nombre: '12. No-oferta · Nombre de persona',
        rangoEsperado: [0, 10],
        veredictoEsperado: 'No',
        oferta: crearOfertaBase({
            titulo_puesto: 'José Carlos Díaz Torres',
            empresa: 'No indicada',
            ubicacion: 'Remoto España',
            modalidad: 'remoto',
            experiencia_requerida: null,
            stack_tecnologico: [],
            description: 'Ingeniero de software interesado en IA y datos. Perfil profesional en LinkedIn.',
        }),
    },
];

const esperar = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function main() {
    if (!process.env.OPENROUTER_API_KEY) {
        console.error('Falta OPENROUTER_API_KEY en el entorno (.env). Abortando para evitar llamadas fallidas.');
        process.exit(1);
    }

    const delayMs = Number(process.env.SCORING_DELAY_MS ?? 3500);
    console.log(`\nEvaluación manual del prompt (${VERSION_PERFIL}) · ${CASOS.length} casos\n`);

    const filas: Array<{
        caso: string;
        esperado: string;
        score: number | string;
        veredicto: string;
        ok: string;
    }> = [];

    let aciertos = 0;

    for (let i = 0; i < CASOS.length; i++) {
        const caso = CASOS[i];
        try {
            const res = await scoreOffer(caso.oferta);
            const enRango = res.score >= caso.rangoEsperado[0] && res.score <= caso.rangoEsperado[1];
            const veredictoOk = [caso.veredictoEsperado].flat().includes(res.veredicto);
            const pasa = enRango && veredictoOk;
            if (pasa) aciertos++;

            filas.push({
                caso: caso.nombre,
                esperado: `${caso.rangoEsperado[0]}-${caso.rangoEsperado[1]} (${[caso.veredictoEsperado].flat().join('/')})`,
                score: res.score,
                veredicto: res.veredicto,
                ok: pasa ? 'OK' : 'FALLO',
            });
        } catch (error) {
            if (error instanceof LimiteProveedorError) {
                console.warn(`Límite de OpenRouter alcanzado (${error.status}). Se detiene la evaluación en el caso ${i + 1}.`);
                break;
            }
            filas.push({
                caso: caso.nombre,
                esperado: `${caso.rangoEsperado[0]}-${caso.rangoEsperado[1]} (${[caso.veredictoEsperado].flat().join('/')})`,
                score: 'ERROR',
                veredicto: error instanceof Error ? error.message.slice(0, 40) : 'Error',
                ok: 'ERROR',
            });
        }

        if (i < CASOS.length - 1 && delayMs > 0) {
            await esperar(delayMs);
        }
    }

    console.table(filas);
    console.log(`\nResultado: ${aciertos}/${filas.length} casos dentro del rango y veredicto esperado.\n`);
}

main();
