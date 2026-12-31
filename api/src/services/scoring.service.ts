import 'dotenv/config';
import type { ParsedOffer } from "./csvImport.service";
import { PERFIL_CANDIDATO, formatearPerfilParaPrompt } from "./perfilCandidato";
import { ajustarScorePorZona } from "./zona.service";

// Router de OpenRouter que elige entre los modelos gratuitos disponibles (la lista cambia a menudo).
// Se puede fijar otro modelo con la variable OPENROUTER_MODEL.
export const MODELO_POR_DEFECTO = 'openrouter/free';

export const MAX_TOKENS_POR_DEFECTO = 4000;

export function maxTokensRespuesta(): number {
    const valor = Number(process.env.SCORING_MAX_TOKENS);
    return Number.isInteger(valor) && valor > 0 ? valor : MAX_TOKENS_POR_DEFECTO;
}

// Cupo agotado (429) o sin saldo (402): no tiene sentido seguir llamando en esta ejecución,
// porque los intentos fallidos también cuentan para el límite diario.
export class LimiteProveedorError extends Error {
    constructor(message: string, public readonly status: number) {
        super(message);
        this.name = 'LimiteProveedorError';
    }
}

export function extraerJson(content: string): string {
    const limpio = content.trim();

    if (limpio.startsWith('```')) {
        const finPrimeraLinea = limpio.indexOf('\n');
        const sinApertura = limpio.slice(finPrimeraLinea + 1);
        const inicioCierre = sinApertura.lastIndexOf('```');
        const sinCierre = sinApertura.slice(0, inicioCierre);
        return sinCierre.trim();
    }

    if (limpio.startsWith('{')) {
        return limpio;
    }

    // Algunos modelos gratuitos añaden texto antes o después del JSON
    const inicio = limpio.indexOf('{');
    const fin = limpio.lastIndexOf('}');
    if (inicio !== -1 && fin > inicio) {
        return limpio.slice(inicio, fin + 1);
    }

    return limpio;
}

export interface ScoringResult {
    score: number;
    veredicto: 'Si' | 'Quizas' | 'No';
    tecnologiasCoincidentes: string[];
    brechaPrincipal: string;
    recomendacion: string;
}

/**
 * Extrae el mínimo de años de experiencia exigidos en un texto estructurado
 * (campo experiencia_requerida o título). En rangos como "1-3 años" o
 * "entre 1 y 3 años" devuelve el límite inferior (1), no el superior (3).
 */
function extraerAnosEnCampoEstructurado(texto: string): number | null {
    const limpio = texto.trim().toLowerCase();
    if (!limpio) return null;

    // Rangos explícitos: "1-3 años", "entre 1 y 3 años", "de 2 a 4 years"
    const rango = limpio.match(/(?:entre\s+|de\s+)?(\d{1,2})\s*(?:[-–]|y|a|to)\s*(\d{1,2})\s*(?:a[ñn]os?|years?)\b/i);
    if (rango) {
        const min = Number(rango[1]);
        if (Number.isInteger(min) && min >= 0 && min <= 20) return min;
    }

    // Cantidad directa: "3 años", "+3 años", "3+ years", "mínimo 2 años"
    const directo = limpio.match(/(?:[+>]?\s*|m[ií]nimo\s+|al\s+menos\s+|at\s+least\s+)?(\d{1,2})\s*\+?\s*(?:a[ñn]os?|years?)\b/i);
    if (directo) {
        const anos = Number(directo[1]);
        if (Number.isInteger(anos) && anos >= 0 && anos <= 20) return anos;
    }

    return null;
}

// No convertir preferencias, negaciones ni trayectoria empresarial en un descarte.
const EXPERIENCIA_OPCIONAL = /\b(?:se valor(?:a|ará|an|arán)|valorable|deseable|preferible|prefer(?:red|ably)|nice.to.have|a plus|no (?:se requieren?|es (?:necesari[oa]|obligatori[oa])|imprescindible)|(?:not|without) (?:required|mandatory|essential|experience))(?=$|[^\p{L}])/iu;
const TRAYECTORIA_EMPRESA = /\b(?:somos|llevamos|contamos con|nuestra empresa|nuestra trayectoria|our company|our track record|we (?:are|have)|(?:empresa|consultora|compañía|company|consultancy) con)\b/iu;
const EXPERIENCIA_OBLIGATORIA = /\b(?:se requiere[n]?|requerimos|buscamos (?:un |una )?[^:;]{0,60}\bcon|imprescindible|obligatori[oa]|requerid[oa]|m[ií]nim[oa]|al menos|must(?: have)?|required|mandatory|essential|at least|minimum)\b/iu;

/** En texto libre solo usamos requisitos con evidencia explícita. */
function extraerAnosEnDescripcion(descripcion: string): number | null {
    const encontrados: number[] = [];
    let seccion: 'requisitos' | 'opcional' | 'otra' = 'otra';

    for (const fragmento of descripcion.split(/\r?\n|;|[.!?](?=\s|$)/u)) {
        const texto = fragmento.trim().replace(/^[-–—•*]\s*/u, '');
        if (!texto) continue;

        const encabezado = texto.match(/^(requisitos(?: mínimos| obligatorios| deseables)?|(?:minimum |mandatory )?requirements|what you bring|se valorará|deseables|valorable|nice.to.have|preferred(?: qualifications)?|sobre nosotros|about us|responsabilidades|responsibilities|beneficios|benefits|qué ofrecemos|what we offer)(?:\s*:\s*|$)/iu);
        if (encabezado) {
            const etiqueta = encabezado[1]!;
            seccion = /deseable|valor|nice|preferred/iu.test(etiqueta) ? 'opcional'
                : /requisitos|requirements|what you bring/iu.test(etiqueta) ? 'requisitos' : 'otra';
        }
        const contenido = encabezado ? texto.slice(encabezado[0].length) : texto;
        // Una línea puede mezclar un mínimo y una preferencia separados por coma.
        for (const clausula of contenido.split(/,|\b(?:pero|but|aunque|however)\b/iu)) {
            if (EXPERIENCIA_OPCIONAL.test(clausula) || TRAYECTORIA_EMPRESA.test(clausula)) continue;
            if (seccion === 'opcional') continue;
            const explicito = EXPERIENCIA_OBLIGATORIA.test(clausula);
            if (!explicito && seccion !== 'requisitos') continue;
            if (!/\b(?:experiencia|experience)\b/iu.test(clausula)) continue;

            const anos = extraerAnosEnCampoEstructurado(clausula);
            if (anos !== null) encontrados.push(anos);
        }
    }

    return encontrados.length ? Math.max(...encontrados) : null;
}

export function extraerAnosExperienciaMinimos(offer: Pick<ParsedOffer, 'experiencia_requerida' | 'titulo_puesto' | 'description'>): number | null {
    const campo = offer.experiencia_requerida ?? '';
    // El portal puede etiquetar como «experiencia requerida» un dato marcado como deseable.
    if (!EXPERIENCIA_OPCIONAL.test(campo) && !TRAYECTORIA_EMPRESA.test(campo)) {
        const enCampo = extraerAnosEnCampoEstructurado(campo);
        if (enCampo !== null) return enCampo;
    }
    const enTitulo = extraerAnosEnDescripcion(offer.titulo_puesto || '');
    return enTitulo ?? extraerAnosEnDescripcion(offer.description ?? '');
}

export function veredictoDesdeScore(score: number): 'Si' | 'Quizas' | 'No' {
    if (score >= 75) return 'Si';
    if (score >= 45) return 'Quizas';
    return 'No';
}

/**
 * Aplica los límites duros en código sobre la respuesta del LLM:
 * - 3 años o más de experiencia requerida: score máximo 44 y veredicto "No".
 * - 2 años de experiencia requerida: score máximo 74 y veredicto máximo "Quizas".
 * El LLM propone y el código acota.
 */
export function aplicarReglasDuras(
    offer: Pick<ParsedOffer, 'experiencia_requerida' | 'titulo_puesto' | 'description'>,
    result: ScoringResult,
): ScoringResult {
    const anos = extraerAnosExperienciaMinimos(offer);
    let score = Math.max(0, Math.min(100, Math.round(result.score)));

    if (anos !== null && anos >= 3) {
        score = Math.min(score, 44);
        return {
            ...result,
            score,
            veredicto: 'No',
        };
    }

    if (anos !== null && anos === 2) {
        score = Math.min(score, 74);
        return {
            ...result,
            score,
            veredicto: veredictoDesdeScore(score),
        };
    }

    return {
        ...result,
        score,
        veredicto: veredictoDesdeScore(score),
    };
}

export function construirPrompt(offer: ParsedOffer): string {
    return `Eres un evaluador técnico experto en reclutamiento IT. Evalúas ofertas de empleo para ${PERFIL_CANDIDATO.nombre}, ${PERFIL_CANDIDATO.resumen} (objetivo principal: Junior AI / Data Engineer).

${formatearPerfilParaPrompt(PERFIL_CANDIDATO)}

Reglas estrictas de evaluación:
1. No es una oferta de empleo: si el texto no corresponde a una vacante real (por ejemplo, el título es el nombre de una persona, un perfil personal o un post), devuelve score 0 y veredicto "No".
2. Plan A (score 75 o más si es junior, 0-1 años): Junior AI Engineer, Junior Data Engineer, Python Developer con datos o APIs, GenAI Developer, puestos con LLM o RAG, e integraciones o automatización de procesos con Python y APIs. Reserva 85 o más solo para encajes muy claros (junior + stack principal + zona válida).
3. Plan cercano (score 60-74, veredicto "Quizas"): Data Analyst con SQL/Python, QA de datos, y Full Stack solo si tiene componente directo de IA. Desarrollo web sin componente de IA → máximo 55.
4. Experiencia y seniority:
   - 0-1 años, junior, trainee o prácticas: encaja sin penalización. Los años de trayectoria de la empresa y las preferencias no son mínimos del candidato.
   - 2 años de experiencia: score máximo 74 ("Quizas"), aunque todo lo demás encaje.
   - 3 años o más, o seniority Senior/Lead/Staff/Principal/Architect: score menor de 45 y veredicto "No".
5. Zona: Málaga (capital, PTA y alrededores) en presencial o híbrido, o remoto en España. Si exige presencial o híbrido fuera de esa zona, score menor de 45 y veredicto "No". Entre Málaga y remoto no subas ni bajes la nota: esa preferencia la aplica el sistema después.
6. Descarte (score menor de 45 y veredicto "No"): Java/Spring, Angular, .NET/C#, SAP/ABAP/Cobol, WordPress, mantenimiento web, soporte técnico básico/helpdesk, Data Scientist puro (exige grado cuantitativo o investigación) y Big Data de infraestructura pesada (Hadoop, Spark con Scala como núcleo).
7. Horario: si la oferta exige presencia las tardes de lunes a jueves, escribe en "brechaPrincipal" solo "Horario de tarde incompatible" (no bajes el score solo por eso).
8. "brechaPrincipal" y "recomendacion" se muestran en público: habla de la oferta y de las habilidades. No menciones clases, estudios en curso, horarios personales, ubicación ni disponibilidad del candidato, salvo la frase de la regla 7. No supongas experiencia que no está en el perfil.

Anclas de calibración (úsalas para no inflar notas):
- Ejemplo A (Plan A junior): "Junior AI / Python Developer (FastAPI, SQL, LLMs/RAG, remoto España, 0-1 años)" → score ~82, veredicto "Si".
- Ejemplo B (Plan cercano / 2 años): "Data Analyst con SQL y Python (Málaga híbrido, 2 años de experiencia)" → score ~66, veredicto "Quizas".
- Ejemplo C (Descarte / no-oferta): "Desarrollador Java Spring (remoto, 1 año)" → score ~25, veredicto "No"; "Carlos García López" (nombre de persona / perfil, no es una vacante) → score 0, veredicto "No".

OFERTA A EVALUAR:
- Puesto: ${offer.titulo_puesto}
- Empresa: ${offer.empresa}
- Tecnologías requeridas: ${offer.stack_tecnologico.join(', ')}
- Experiencia requerida: ${offer.experiencia_requerida ?? 'No especificada'}
- Modalidad: ${offer.modalidad}
- Ubicación: ${offer.ubicacion}
- Salario: ${offer.salario_min ?? 'N/A'} - ${offer.salario_max ?? 'N/A'}
- Nivel de inglés requerido: ${offer.nivel_ingles}
- Descripción completa:
${offer.description ? offer.description : 'No proporcionada'}

Responde ÚNICAMENTE con un JSON con esta forma exacta, sin texto adicional antes ni después:
{
  "score": <número entero de 0 a 100>,
  "veredicto": "<'Si' si score >= 75, 'Quizas' si score está entre 45 y 74, 'No' si score < 45>",
  "tecnologiasCoincidentes": [<tecnologías de la oferta que el candidato domina>],
  "brechaPrincipal": "<la carencia o brecha más relevante>",
  "recomendacion": "<una frase concisa recomendando aplicar o no, y por qué>"
}`;
}

export async function scoreOffer(offer: ParsedOffer): Promise<ScoringResult> {
    const prompt = construirPrompt(offer);

    const respuesta = await fetch('https://openrouter.ai/api/v1/chat/completions', {
        method: 'POST',
        headers: {
            'Authorization': `Bearer ${process.env.OPENROUTER_API_KEY}`,
            'Content-Type': 'application/json',
        },
        body: JSON.stringify({
            model: process.env.OPENROUTER_MODEL || MODELO_POR_DEFECTO,
            messages: [{ role: 'user', content: prompt }],
            // Los modelos gratuitos no cobran por token: margen de sobra para que un modelo que razona
            // no se quede sin espacio para el JSON (si lo agota todo, la respuesta llega vacía)
            max_tokens: maxTokensRespuesta(),
            // Razonamiento corto (~20 % de max_tokens) y sin devolverlo: solo interesa el JSON
            reasoning: { effort: 'low', exclude: true },
        }),
    });

    const data = await respuesta.json().catch(() => ({}));

    if (respuesta.status === 429 || respuesta.status === 402) {
        console.error("Límite de OpenRouter alcanzado:", data?.error?.message);
        throw new LimiteProveedorError(data?.error?.message || 'Límite de OpenRouter alcanzado', respuesta.status);
    }

    if (!respuesta.ok || !data.choices) {
        console.error("Respuesta de error de OpenRouter:", data);
        throw new Error(data.error?.message || "Error en la llamada a OpenRouter");
    }

    const content = data.choices[0]?.message?.content;
    if (typeof content !== 'string' || !content.trim()) {
        const motivo = data.choices[0]?.finish_reason ?? 'desconocido';
        throw new Error(`El modelo devolvió una respuesta vacía (finish_reason: ${motivo}, modelo: ${data.model ?? 'desconocido'})`);
    }
    const contenidoExtraido = extraerJson(content);
    const parsed = JSON.parse(contenidoExtraido);

    // Clamping estricto de score entre 0 y 100
    const rawScore = Number(parsed.score);
    const score = isNaN(rawScore) ? 0 : Math.max(0, Math.min(100, Math.round(rawScore)));

    const resultadoBase: ScoringResult = {
        score,
        veredicto: veredictoDesdeScore(score),
        tecnologiasCoincidentes: Array.isArray(parsed.tecnologiasCoincidentes) ? parsed.tecnologiasCoincidentes : [],
        brechaPrincipal: typeof parsed.brechaPrincipal === 'string' ? parsed.brechaPrincipal : '',
        recomendacion: typeof parsed.recomendacion === 'string' ? parsed.recomendacion : '',
    };

    // La zona se ajusta antes de los topes: Málaga no puede saltarse el límite por años de experiencia
    return aplicarReglasDuras(offer, ajustarScorePorZona(offer, resultadoBase));
}
