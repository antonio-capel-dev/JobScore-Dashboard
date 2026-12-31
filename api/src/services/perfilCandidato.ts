export const VERSION_PERFIL = 'v4-2026-12';

export interface PerfilCandidato {
    version: string;
    nombre: string;
    resumen: string;
    puestosObjetivo: {
        planA: readonly string[];
        planCercano: readonly string[];
    };
    domina: {
        backendYDatos: readonly string[];
        webFullStack: readonly string[];
        herramientas: readonly string[];
        idiomas: readonly string[];
    };
    enConsolidacion: {
        iaYDatos: readonly string[];
        infraestructura: readonly string[];
    };
    especializacion: readonly string[];
    formacion: readonly string[];
    experiencia: readonly string[];
    disponibilidad: {
        zona: string;
        horario: string;
    };
}

export const PERFIL_CANDIDATO: PerfilCandidato = {
    version: VERSION_PERFIL,
    nombre: 'Antonio Capel',
    resumen: 'desarrollador de software junior (Python, full stack e IA aplicada) que automatiza procesos e integra sistemas con Python, SQL y APIs, con visión de negocio',
    puestosObjetivo: {
        planA: [
            'Junior AI Engineer',
            'Junior Data Engineer',
            'Python Developer con datos o APIs',
            'GenAI Developer',
            'puestos con LLM o RAG',
            'integraciones y automatización de procesos con Python y APIs',
        ],
        planCercano: [
            'Data Analyst con SQL/Python',
            'QA de datos con SQL/Python',
            'Full Stack solo si tiene componente directo de IA',
        ],
    },
    domina: {
        backendYDatos: ['Python', 'SQL', 'ETL', 'PostgreSQL', 'MySQL', 'pandas', 'NumPy', 'APIs REST', 'integración de LLM por API'],
        webFullStack: ['TypeScript', 'JavaScript', 'React', 'Astro', 'Tailwind', 'PHP', 'Node.js', 'Express', 'Supabase'],
        herramientas: ['Git', 'GitHub', 'Vitest', 'Vercel', 'Render'],
        idiomas: ['inglés C1 profesional', 'francés B2'],
    },
    enConsolidacion: {
        iaYDatos: ['FastAPI (prácticas del curso)', 'scikit-learn', 'SQLAlchemy', 'MongoDB'],
        infraestructura: ['Docker básico'],
    },
    especializacion: [
        'integración de LLM en un proyecto propio desplegado (JobScore)',
        'RAG, embeddings, bases vectoriales y agentes: en formación, sin experiencia acreditada',
    ],
    formacion: [
        'CFGS Desarrollo de Aplicaciones Web (Digitech, 2024-2026)',
        'Curso de Especialización en Inteligencia Artificial y Big Data (Digitech, 2026-2027, teoría hasta el 30/04/2027)',
        'Full Stack Open (Universidad de Helsinki)',
    ],
    experiencia: [
        'JobScore, proyecto propio (2026-actualidad): ETL de 4 fuentes con Python, pandas y PostgreSQL, API Express/TypeScript y dashboard React',
        'Villalobos Logística, proyecto final de DAW (2026): React, PHP y MySQL, con cierre mensual en Python y SQL',
        'prácticas Full Stack en Murciélagos Málaga (2026): React, TypeScript, Astro, PostgreSQL y Supabase Auth',
        'fundador y director de Movilecom, telecomunicaciones y seguridad (sept. 2018 - ene. 2022): clientes, proveedores e incidencias',
    ],
    disponibilidad: {
        zona: 'preferencia clara por Málaga (capital, PTA y alrededores), presencial o híbrido; remoto en España como segunda opción',
        horario: 'clase de lunes a jueves por la tarde; incorporación inmediata y horario negociable',
    },
};

export function formatearPerfilParaPrompt(perfil: PerfilCandidato = PERFIL_CANDIDATO): string {
    return [
        `Perfil del candidato (${perfil.version}):`,
        `- Puesto objetivo (Plan A): ${perfil.puestosObjetivo.planA.join(', ')}.`,
        `- Plan cercano: ${perfil.puestosObjetivo.planCercano.join(', ')}.`,
        `- Lo que domina (nivel junior, base para entrar):`,
        `  * Backend y datos: ${perfil.domina.backendYDatos.join(', ')}.`,
        `  * Web full stack (DAW + prácticas): ${perfil.domina.webFullStack.join(', ')}.`,
        `  * Herramientas: ${perfil.domina.herramientas.join(', ')}.`,
        `  * Idiomas: ${perfil.domina.idiomas.join(', ')}.`,
        `- En consolidación (curso de especialización + proyectos, no en producción):`,
        `  * IA y datos: ${perfil.enConsolidacion.iaYDatos.join(', ')}.`,
        `  * Infraestructura ligera: ${perfil.enConsolidacion.infraestructura.join(', ')}.`,
        `- Especialización (diferenciador): ${perfil.especializacion.join(', ')}.`,
        `- Formación: ${perfil.formacion.join('; ')}.`,
        `- Experiencia: ${perfil.experiencia.join('; ')}.`,
        `- Disponibilidad: ${perfil.disponibilidad.zona}. Tiene ${perfil.disponibilidad.horario}.`,
    ].join('\n');
}
