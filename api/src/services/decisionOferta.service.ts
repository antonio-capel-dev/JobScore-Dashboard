import type { ParsedOffer } from './csvImport.service';
import { estaEnZonaPresencial, esTecnologiaFueraDeAlcance } from './csvImport.service';
import { extraerAnosExperienciaMinimos } from './scoring.service';
import { RANGO_ZONA, zonaDeOferta } from './zona.service';
import { claveUrlOferta, esFuenteInfoJobs } from './offerCleaning.service';

export type AccionOferta = 'postular' | 'aclarar' | 'descartar';
type DatosOferta = Pick<ParsedOffer, 'titulo_puesto' | 'empresa' | 'fuente' | 'ubicacion' | 'modalidad' |
    'url_oferta' | 'fecha_publicacion' | 'fecha_scrape' | 'experiencia_requerida' | 'description'>;
export type EntradaDecision = DatosOferta & { estado_candidatura?: string | null; pendiente?: boolean };

interface Decision {
    accion: AccionOferta;
    motivo: string;
    evidencia: string | null;
}

const OBJETIVO = /\b(?:python|fastapi|data|datos|etl|sql|ia|ai|llms?|rag|genai|automatizaci[oó]n|automation|machine learning)\b/i;
const COMPLETA_TARDES = /\b(?:jornada completa|full[ -]time|turnos? (?:de |rotativos? de )?tarde|turnos? rotativos?)\b/i;
const HORARIO_MANIANA = /\b(?:jornada intensiva de ma[nñ]ana|(?:horario|turno|jornada)(?: fijo| fija)? de ma[nñ]ana|morning shift|media jornada de ma[nñ]ana)\b/i;
const HORAS_COMPATIBLES = /(?<![\d–-])\b(?:20\s*(?:[–-]|a)\s*24|2[0-4])\s*(?:h(?:oras?)?\.?\s*(?:a la semana|semanales|\/semana)|hours? per week)\b/i;
const HORAS_MAS = /\b(?:2[5-9]|[3-9]\d)\s*(?:h(?:oras?)?\.?\s*(?:a la semana|semanales|\/semana)|hours? per week)\b/i;
const NIVEL_INICIAL = /\b(?:sin experiencia|no (?:se requiere|es necesaria) experiencia|no experience (?:required|necessary))\b/i;
const FP = /\b(?:fp(?: superior)?|formaci[oó]n profesional|cfgs|daw|dam|ciclo formativo)\b/i;
const CONVENIO = /\b(?:convenio (?:de|con)|pr[aá]cticas curriculares|university agreement)\b/i;
const TITULO_REQUERIDO = /\b(?:grado universitario|titulaci[oó]n universitaria|university degree|bachelor.s degree)\b/i;
const OBLIGATORIO = /\b(?:obligatori[oa]|imprescindible|requisito|requerid[oa]|se requiere|must|required|mandatory)\b/i;
const CIERRE = /\b(?:oferta (?:cerrada|caducada)|ya no (?:se aceptan|admite) (?:m[aá]s )?candidaturas|no longer accepting applications)\b/i;

function frasesDisponibles(descripcion?: string): string[] {
    return (descripcion ?? '').slice(0, 20_000)
        .replace(/<\/(?:p|li|div)\s*>|<br\s*\/?>/gi, '\n')
        .replace(/<[^>]*>/g, ' ')
        .split(/[;\r\n•]|[.!?](?=\s|$)/u)
        .map(s => s.trim().replace(/\s+/g, ' ')).filter(Boolean);
}

function resumen(accion: AccionOferta, motivo: string, evidencia?: string): Decision {
    return { accion, motivo, evidencia: evidencia?.slice(0, 240) ?? null };
}

export function decidirOferta(o: DatosOferta): Decision {
    const frases = frasesDisponibles(o.description);
    const buscar = (re: RegExp) => frases.find(x => re.test(x));
    const cierre = buscar(CIERRE);
    if (cierre) return resumen('descartar', 'El anuncio indica que no admite candidaturas.', cierre);
    if (esTecnologiaFueraDeAlcance(o.titulo_puesto) || /\b(?:senior|lead|staff|principal)\b/i.test(o.titulo_puesto)) {
        return resumen('descartar', 'El puesto no coincide con tu objetivo junior de Python, datos o IA.', o.titulo_puesto);
    }
    const modalidad = (o.modalidad ?? '').toLowerCase();
    const local = estaEnZonaPresencial(o.ubicacion);
    if (/presencial|h[ií]brid/.test(modalidad) && !local && /madrid|barcelona|valencia|bilbao|getafe|lleida|sevilla|zaragoza|m[uú]rcia|alicante|vigo|terrassa/i.test(o.ubicacion)) {
        return resumen('descartar', 'El anuncio indica presencialidad fuera de Málaga.', `${o.ubicacion} · ${o.modalidad}`);
    }

    const experiencia = extraerAnosExperienciaMinimos({ ...o, description: o.description });
    const fraseRequisito = experiencia === null ? undefined : frases.find(x =>
        extraerAnosExperienciaMinimos({ titulo_puesto: '', experiencia_requerida: null, description: x }) === experiencia);
    const expEvidencia = fraseRequisito || (experiencia !== null ? o.experiencia_requerida ?? undefined : undefined);
    if (experiencia !== null && experiencia >= 3) {
        return resumen('descartar', `El anuncio exige al menos ${experiencia} años de experiencia.`, expEvidencia);
    }
    if (experiencia === 2) {
        return resumen('aclarar', 'Piden 2 años. Comprueba si cuentan proyectos y prácticas.', expEvidencia);
    }
    const convenio = buscar(CONVENIO);
    const titulo = frases.find(x => TITULO_REQUERIDO.test(x) && OBLIGATORIO.test(x) &&
        !/\b(?:no se requiere|no es|not required|valorable|preferred)\b/i.test(x));
    if (titulo && !buscar(FP)) return resumen('descartar', 'El anuncio exige titulación universitaria.', titulo);
    if (convenio) return resumen('aclarar', 'Confirma si aceptan FP y si Digitech puede firmar el convenio.', convenio);

    const buenaTecnologia = OBJETIVO.test(o.titulo_puesto) || !!buscar(OBJETIVO);
    const jornadaNoCompatible = buscar(COMPLETA_TARDES) || buscar(HORAS_MAS) ||
        frases.find(x => /\b(?:horario|jornada|lunes|de)\b/i.test(x) && /\b(?:hasta (?:las )?|a (?:las )?)(?:16[:.]30|1[7-9][:.][0-5]\d|20[:.][0-5]\d)\b/i.test(x));
    if (jornadaNoCompatible) {
        return resumen('aclarar', 'La jornada o el turno puede solaparse con clase. Si el encaje es alto, pregunta por mañanas.', jornadaNoCompatible);
    }
    const inicial = buscar(NIVEL_INICIAL);
    if (experiencia === null && !inicial) {
        return resumen('aclarar', 'No consta un mínimo de experiencia verificable. Abre el anuncio antes de enviar el CV.');
    }
    const horarioCompatible = frases.find(x => HORARIO_MANIANA.test(x) && HORAS_COMPATIBLES.test(x)) ||
        (buscar(HORARIO_MANIANA) && buscar(HORAS_COMPATIBLES) ? `${buscar(HORARIO_MANIANA)} · ${buscar(HORAS_COMPATIBLES)}` : undefined);
    if (!horarioCompatible) {
        return resumen('aclarar', 'No consta una jornada de 20–24 h compatible con tus mañanas.');
    }
    const remoto = /remoto|teletrabajo/.test(modalidad);
    const remotoEspana = remoto && (/espa[nñ]a|spain/i.test(o.ubicacion) || !!buscar(/remoto[^.]{0,40}espa[nñ]a|remote[^.]{0,40}spain/i));
    if (!local && !remotoEspana) return resumen('aclarar', 'Comprueba que se puede trabajar desde Málaga.');
    if (!buenaTecnologia) return resumen('aclarar', 'No está claro el encaje con Python, datos o automatización.');
    return resumen('postular', 'Encaje junior y horario indicado. Confirma que el anuncio siga abierto antes de postular.', horarioCompatible);
}

export function construirBandeja(entradas: EntradaDecision[], ahora = Date.now()) {
    const vistas = new Set<string>();
    const rango: Record<AccionOferta, number> = { postular: 0, aclarar: 1, descartar: 2 };
    const cuarentaDias = ahora - 40 * 86_400_000;
    // Un estado de seguimiento prevalece si hay varios registros del mismo anuncio.
    const orden = [...entradas].sort((a, b) => Number(!!b.estado_candidatura) - Number(!!a.estado_candidatura) ||
        Number(!!b.description) - Number(!!a.description));
    const filas = orden.flatMap(o => {
        if (!/^https?:\/\//i.test(o.url_oferta)) return [];
        const clave = claveUrlOferta(o.url_oferta);
        if (vistas.has(clave)) return [];
        vistas.add(clave);
        if (o.estado_candidatura) return [];
        const fecha = Date.parse(o.fecha_publicacion || o.fecha_scrape);
        if (!Number.isFinite(fecha) || fecha < cuarentaDias) return [];
        const decision = decidirOferta(o);
        return [{
            clave, puesto: o.titulo_puesto, empresa: o.empresa, fuente: o.fuente,
            url: o.url_oferta, fecha: o.fecha_publicacion, pendiente: !!o.pendiente,
            zona: zonaDeOferta(o), infojobs: esFuenteInfoJobs(o), relevante: OBJETIVO.test(o.titulo_puesto),
            ...decision,
        }];
    }).sort((a, b) => rango[a.accion] - rango[b.accion] ||
        RANGO_ZONA[a.zona] - RANGO_ZONA[b.zona] || Number(b.relevante) - Number(a.relevante) ||
        Number(b.infojobs) - Number(a.infojobs) || (b.fecha || '').localeCompare(a.fecha || ''));
    return {
        prioritarias: filas.filter(f => f.accion !== 'descartar').slice(0, 8),
        descartes: filas.filter(f => f.accion === 'descartar').slice(0, 5),
    };
}
