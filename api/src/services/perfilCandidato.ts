export const VERSION_PERFIL = 'v3-2026-11';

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
    resumen: 'perfil junior de IA aplicada y datos con base de desarrollo web full stack y visión de negocio',
    puestosObjetivo: {
        planA: [
            'Junior AI Engineer',
            'Junior Data Engineer',
            'Python Developer con datos o APIs',
            'GenAI Developer',
            'puestos con LLM o RAG',
        ],
        planCercano: [
            'Data Analyst con SQL/Python',
            'automatización con IA',
            'Full Stack solo si tiene componente directo de IA',
        ],
    },
    domina: {
        backendYDatos: ['Python', 'SQL', 'PostgreSQL', 'pandas', 'APIs REST'],
        webFullStack: ['TypeScript', 'JavaScript', 'React', 'Node.js', 'Express', 'Supabase'],
        herramientas: ['Git', 'GitHub'],
        idiomas: ['inglés C1 (EF SET C2)', 'francés B2'],
    },
    enConsolidacion: {
        iaYDatos: ['scikit-learn', 'FastAPI', 'SQLAlchemy', 'MongoDB'],
        infraestructura: ['Docker básico'],
    },
    especializacion: [
        'GenAI/LLMs: integración de LLMs en producción (este mismo proyecto)',
        'RAG',
        'embeddings',
        'bases vectoriales',
        'agentes',
    ],
    formacion: [
        'CFGS Desarrollo de Aplicaciones Web (Digitech, 2026)',
        'Curso de Especialización en Inteligencia Artificial y Big Data (Digitech, en curso hasta junio de 2027)',
        'Full Stack Open (Universidad de Helsinki)',
    ],
    experiencia: [
        'prácticas de desarrollo Full Stack en MUMA Bat Company (4 meses, 2026)',
        'fundador y director de Movilecom, empresa de telecomunicaciones y seguridad (2018-2022)',
    ],
    disponibilidad: {
        zona: 'remoto en España, o presencial/híbrido en Málaga (capital, PTA y alrededores)',
        horario: 'clase de lunes a jueves por la tarde hasta junio de 2027',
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
