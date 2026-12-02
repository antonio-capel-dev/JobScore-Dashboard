import 'dotenv/config';
import { extraerJson, LimiteProveedorError, MODELO_POR_DEFECTO, maxTokensRespuesta } from "./scoring.service";

/**
 * Kit de candidatura: para una oferta concreta, prepara lo que Antonio necesita para aplicar bien.
 * - El cruce de palabras clave es determinista (sin IA): no se puede inventar habilidades.
 * - Los textos (perfil adaptado, carta y mensaje) los redacta el LLM solo con los hechos del CV.
 * Nada se envía: el kit es un borrador que el propietario revisa y usa a mano.
 */

/** Habilidades que Antonio puede defender en una entrevista. Fuente: su CV del 30-nov-2026. */
export const HABILIDADES_CV: string[] = [
    'Python', 'SQL', 'TypeScript', 'JavaScript', 'PHP',
    'ETL', 'Web scraping', 'pandas', 'NumPy', 'PostgreSQL', 'Supabase', 'MySQL', 'SQLAlchemy', 'MongoDB',
    'scikit-learn', 'LLM', 'RAG', 'Embeddings', 'ChromaDB', 'sentence-transformers',
    'FastAPI', 'Pydantic', 'Node.js', 'Express', 'REST', 'JWT', 'Cron',
    'React', 'Astro', 'Tailwind', 'Git', 'GitHub', 'Docker', 'Vitest', 'Vercel', 'Render',
];

/** Hechos del CV que el LLM puede usar. Nada fuera de esta lista. */
export const CV_CANDIDATO = `Antonio Capel Ramírez · Junior AI & Data Engineer · Málaga
- Desarrollador de datos e IA en JobScore (proyecto propio en producción, jul. 2026 – actualidad): pipeline ETL diario de ofertas de empleo (API de Adzuna y scrapers de LinkedIn, InfoJobs y Tecnoempleo en un agente autoalojado), normalización con pandas y regex, deduplicación entre portales, PostgreSQL/Supabase con RLS, scoring 0-100 con LLM (OpenRouter), alertas por Telegram, API Express + TypeScript en Render y dashboard React en Vercel. 69 tests (Vitest). Demo: job-score-dashboard-5wux.vercel.app
- Desarrollador Full Stack en Villalobos Logística (proyecto para cliente, 2026): aplicación de gestión de portes, presupuestos y roles, con dashboard de KPIs y análisis de rentabilidad en SQL (MySQL, PHP, JavaScript, Python).
- Desarrollador Full Stack en prácticas en MUMA Bat Company, Polo Digital de Málaga (mar.–oct. 2026): plataforma web de la idea a producción con Supabase/PostgreSQL, APIs, autenticación, panel de administración y React, TypeScript y Astro.
- Fundador y director de Movilecom, telecomunicaciones y seguridad (sep. 2018 – ene. 2022): operaciones, proveedores, ventas, soporte, configuración de sistemas y scripts de automatización.
- Formación: Curso de Especialización en IA y Big Data (Digitech, en curso hasta jun. 2027: ETL desde APIs, JSON, XML y scraping; SQLAlchemy; MongoDB; embeddings y ChromaDB; recuperación RAG; FastAPI); CFGS DAW (Digitech, 2026); Full Stack Open (Universidad de Helsinki).
- En desarrollo: asistente RAG para documentación técnica (FastAPI, sentence-transformers, ChromaDB).
- Idiomas: inglés C1, francés B2.
- Disponibilidad: mañanas de lunes a jueves y viernes completo hasta jun. 2027; jornada completa desde jun. 2027. Elegible para contrato formativo para la obtención de la práctica profesional.`;

export interface OfertaParaKit {
    titulo_puesto: string;
    empresa: string;
    ubicacion?: string | null;
    modalidad?: string | null;
    experiencia_requerida?: string | null;
    stack_tecnologico?: string[] | null;
    brecha_principal?: string | null;
}

export interface KitCandidatura {
    palabrasClaveQueTienes: string[];
    palabrasClaveQueTeFaltan: string[];
    perfilAdaptado: string;
    carta: string;
    mensajeReclutador: string;
}

/** LinkedIn limita la nota de una invitación a 300 caracteres. */
export const MAX_MENSAJE_RECLUTADOR = 300;
export const MAX_DESCRIPCION = 15000;

export function normalizarTermino(termino: string): string {
    return termino
        .toLowerCase()
        .normalize('NFD').replace(/[̀-ͯ]/g, '')
        .replace(/\.js$/, 'js')
        .replace(/[^a-z0-9+#]/g, '');
}

/** Equivalencias habituales en las ofertas (clave y valor ya normalizados). */
const SINONIMOS: Record<string, string> = {
    postgres: 'postgresql',
    node: 'nodejs',
    reactjs: 'react',
    js: 'javascript',
    ts: 'typescript',
    sklearn: 'scikitlearn',
    llms: 'llm',
    apirest: 'rest',
    restapi: 'rest',
    restapis: 'rest',
    apisrest: 'rest',
    scraping: 'webscraping',
    tailwindcss: 'tailwind',
    git: 'git',
};

function clave(termino: string): string {
    const n = normalizarTermino(termino);
    return SINONIMOS[n] ?? n;
}

/**
 * Cruza el stack de la oferta con las habilidades del CV, sin IA.
 * Devuelve las palabras tal como las escribe la oferta, para que el CV use las mismas.
 */
export function cruzarPalabrasClave(
    stackOferta: string[] | null | undefined,
    habilidades: string[] = HABILIDADES_CV,
): Pick<KitCandidatura, 'palabrasClaveQueTienes' | 'palabrasClaveQueTeFaltan'> {
    const propias = new Set(habilidades.map(clave));
    const vistas = new Set<string>();
    const tienes: string[] = [];
    const faltan: string[] = [];

    for (const termino of stackOferta ?? []) {
        const texto = termino?.trim();
        if (!texto) continue;
        const k = clave(texto);
        if (!k || vistas.has(k)) continue;
        vistas.add(k);
        (propias.has(k) ? tienes : faltan).push(texto);
    }

    return { palabrasClaveQueTienes: tienes, palabrasClaveQueTeFaltan: faltan };
}

export function construirPromptKit(oferta: OfertaParaKit, descripcion?: string): string {
    const textoOferta = descripcion?.trim()
        ? descripcion.trim().slice(0, MAX_DESCRIPCION)
        : 'No proporcionada: usa solo los datos de arriba.';

    return `Eres un orientador laboral técnico. Preparas el material para que Antonio aplique a una oferta concreta.

CV DE ANTONIO (los únicos hechos que puedes usar):
${CV_CANDIDATO}

OFERTA:
- Puesto: ${oferta.titulo_puesto}
- Empresa: ${oferta.empresa}
- Ubicación y modalidad: ${oferta.ubicacion ?? 'No indicada'} · ${oferta.modalidad ?? 'No indicada'}
- Experiencia requerida: ${oferta.experiencia_requerida ?? 'No especificada'}
- Tecnologías: ${(oferta.stack_tecnologico ?? []).join(', ') || 'No indicadas'}
- Brecha detectada al puntuarla: ${oferta.brecha_principal || 'Ninguna'}
- Descripción:
${textoOferta}

Reglas estrictas:
1. No inventes experiencia, cifras, empresas, títulos ni tecnologías que no estén en el CV. Si la oferta pide algo que no tiene, no lo afirmes: si encaja, di que lo está aprendiendo solo cuando el CV lo diga.
2. Elige los 2 o 3 hechos del CV que más se acercan a lo que pide la oferta y céntrate en ellos.
3. Usa las mismas palabras que la oferta para las tecnologías que Antonio sí tiene.
4. Escribe en el idioma de la descripción de la oferta (español si no hay descripción).
5. Tono directo y profesional, sin adjetivos vacíos ("apasionado", "proactivo", "dinámico").
6. Menciona la disponibilidad y el contrato formativo solo en la carta, en una frase.

Devuelve ÚNICAMENTE este JSON, sin texto antes ni después:
{
  "perfilAdaptado": "<3 líneas para la cabecera del CV adaptadas a esta oferta>",
  "carta": "<carta de presentación de 5 líneas como máximo>",
  "mensajeReclutador": "<mensaje para la persona que publica la oferta, de ${MAX_MENSAJE_RECLUTADOR} caracteres como máximo, con el enlace job-score-dashboard-5wux.vercel.app>"
}`;
}

function texto(valor: unknown): string {
    return typeof valor === 'string' ? valor.trim() : '';
}

/** Recorta sin partir palabras y añade "…" si hace falta. */
export function recortar(textoLargo: string, maximo: number): string {
    if (textoLargo.length <= maximo) return textoLargo;
    const corte = textoLargo.slice(0, maximo - 1);
    const ultimoEspacio = corte.lastIndexOf(' ');
    return `${(ultimoEspacio > maximo * 0.6 ? corte.slice(0, ultimoEspacio) : corte).trimEnd()}…`;
}

export function validarTextosKit(parsed: unknown): Pick<KitCandidatura, 'perfilAdaptado' | 'carta' | 'mensajeReclutador'> {
    const datos = (parsed && typeof parsed === 'object' ? parsed : {}) as Record<string, unknown>;
    const resultado = {
        perfilAdaptado: texto(datos.perfilAdaptado),
        carta: texto(datos.carta),
        mensajeReclutador: recortar(texto(datos.mensajeReclutador), MAX_MENSAJE_RECLUTADOR),
    };

    if (!resultado.perfilAdaptado && !resultado.carta && !resultado.mensajeReclutador) {
        throw new Error('El modelo no devolvió ningún texto para el kit');
    }
    return resultado;
}

export async function generarKitCandidatura(oferta: OfertaParaKit, descripcion?: string): Promise<KitCandidatura> {
    const palabras = cruzarPalabrasClave(oferta.stack_tecnologico);

    const respuesta = await fetch('https://openrouter.ai/api/v1/chat/completions', {
        method: 'POST',
        headers: {
            'Authorization': `Bearer ${process.env.OPENROUTER_API_KEY}`,
            'Content-Type': 'application/json',
        },
        body: JSON.stringify({
            model: process.env.OPENROUTER_MODEL || MODELO_POR_DEFECTO,
            messages: [{ role: 'user', content: construirPromptKit(oferta, descripcion) }],
            max_tokens: maxTokensRespuesta(),
            reasoning: { effort: 'low', exclude: true },
        }),
    });

    const data = await respuesta.json().catch(() => ({}));

    if (respuesta.status === 429 || respuesta.status === 402) {
        throw new LimiteProveedorError(data?.error?.message || 'Límite de OpenRouter alcanzado', respuesta.status);
    }
    if (!respuesta.ok || !data.choices) {
        throw new Error(data?.error?.message || 'Error en la llamada a OpenRouter');
    }

    const content = data.choices[0]?.message?.content;
    if (typeof content !== 'string' || !content.trim()) {
        throw new Error('El modelo devolvió una respuesta vacía');
    }

    return { ...palabras, ...validarTextosKit(JSON.parse(extraerJson(content))) };
}
