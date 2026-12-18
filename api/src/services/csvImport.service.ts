import { parse } from 'csv-parse/sync';
import fs from 'node:fs';
import { deduplicarOfertas, esFuenteInfoJobs, limpiarOferta } from './offerCleaning.service';
import { modalidadDesdeTitulo, normalizarOferta } from './normalizacion.service';
import { extraerAnosExperienciaMinimos } from './scoring.service';
import { normalizarPortal } from './captacionPortales.service';

export interface ParsedOffer {
    fecha_scrape: string;
    fecha_publicacion: string;
    fuente: string | null;
    encaja_perfil: 'Si' | 'Quizas' | 'No' | null;
    empresa: string;
    titulo_puesto: string;
    categoria: 'IA' | 'WEB';
    ubicacion: string;
    modalidad: string;
    salario_min: number | null;
    salario_max: number | null;
    experiencia_requerida: string | null;
    stack_tecnologico: string[];
    nivel_ingles: string;
    url_oferta: string;
    description?: string;
}

export function normalizarFechaPublicacion(fecha: string, _fuente?: string): string {
    const texto = (fecha ?? '').trim();
    const hoy = new Date();

    // 1. Ya viene en ISO: AAAA-MM-DD (Adzuna)
    if (/^\d{4}-\d{2}-\d{2}$/.test(texto)) {
        return texto;
    }

    // 2. Formato DD/MM/AAAA (Tecnoempleo, InfoJobs)
    const dma = texto.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
    if (dma) {
        return `${dma[3]}-${dma[2].padStart(2, '0')}-${dma[1].padStart(2, '0')}`;
    }

    // 3. Formato relativo (LinkedIn): "Hace 6 días", "Hace 2 semanas", "Hace 1 mes"...
    const relativa = texto.match(/hace\s+(\d+)\s+(minuto|hora|d[ií]a|semana|mes)/i);
    if (relativa) {
        const cantidad = Number(relativa[1]);
        const unidad = relativa[2].toLowerCase();
        if (unidad === 'semana') hoy.setDate(hoy.getDate() - cantidad * 7);
        else if (unidad === 'mes') hoy.setMonth(hoy.getMonth() - cantidad);
        else if (unidad === 'día' || unidad === 'dia') hoy.setDate(hoy.getDate() - cantidad);
        // minutos u horas: la fecha es hoy
    }

    // 4. Formato desconocido: usamos hoy, para no romper el insert (la columna es NOT NULL)
    return hoy.toISOString().split('T')[0];
}

// Patrones de seniority alto que se descartan automáticamente para candidatos Junior
const PATRONES_SENIOR = [
    /\bsenior\b/i,
    /\bsr\.?\b/i,
    /\blead\b/i,
    /\bprincipal\b/i,
    /\bstaff\b/i,
    /\barchitect\b/i,
    /\barquitecto\b/i,
    /\bmanager\b/i,
    /\bdirector\b/i,
    /\bhead of\b/i,
    /\btech lead\b/i,
    /\bexperienced\b/i,
    /\bexperimentad[oa]s?\b/i,
    /\bco-?founder\b/i,
    /\bcofundador(a)?\b/i,
    // Cargos de dirección en siglas: solo en mayúsculas, para no confundirlos con palabras normales
    /\b(CTO|CCO|CEO|CFO|COO)\b/,
    /\bteam lead\b/i,
];

export function esOfertaSenior(titulo: string, experiencia: string | null, descripcion?: string): boolean {
    if (PATRONES_SENIOR.some(patron => patron.test(titulo))) return true;
    const anos = extraerAnosExperienciaMinimos({
        titulo_puesto: titulo,
        experiencia_requerida: experiencia,
        description: descripcion,
    });
    return anos !== null && anos >= 3;
}

// Tecnologías y roles claramente fuera del stack objetivo — descarte incondicional sin gastar LLM.
// Data Engineer y ML Engineer NO van aquí: son el objetivo principal (AI / Data Engineer junior)
// y el seniority ya lo filtra esOfertaSenior. Data Scientist sí, porque el mercado lo filtra por grado cuantitativo.
const TITULOS_FUERA_DE_ALCANCE = [
    /\bcobol\b/i,
    /\bsap\b/i,
    /\babap\b/i,
    /\bdata\s*scientist\b/i,
    /\bdeep\s*learning\b/i,
    /\bcomputer\s*vision\b/i,
    /\bciberseguridad\b/i,
    /\bcybersecurity\b/i,
    /\bpenetration\s*test/i,
    /\bios\s*developer\b/i,
    /\bswift\b/i,
    /\bkotlin\b/i,
    /\bflutter\b/i,
    /\bscala\b/i,
    /\bhadoop\b/i,
];

// Stacks y roles descartados salvo que el título mencione también Python, IA/AI, datos/data, LLM o ML.
// Los puestos mixtos los evalúa el LLM.
const TITULOS_DESCARTABLES_SI_NO_MIXTO = [
    /\bjava\b/i,
    /\bspring(?:\s*boot)?\b/i,
    /(?:^|[\s(/,-])\.net\b/i,
    /\bdotnet\b/i,
    /(?:^|[\s(/,-])c#(?=$|[\s)/,.-])/i,
    /\bcsharp\b/i,
    /\bangular\b/i,
    /\bwordpress\b/i,
    /\bmantenimiento\s+web\b/i,
    /\bhelp\s*desk\b/i,
    /\bsoporte(?:\s+(?:t[eé]cnico|inform[aá]tico|it|n[12]|helpdesk))?\b/i,
];

const PATRON_MIXTO_OBJETIVO = /\b(python|ia|ai|datos?|data|llms?|ml|genai|rag|machine\s*learning)\b/i;

export function esTecnologiaFueraDeAlcance(titulo: string): boolean {
    if (TITULOS_FUERA_DE_ALCANCE.some(patron => patron.test(titulo))) {
        return true;
    }

    if (TITULOS_DESCARTABLES_SI_NO_MIXTO.some(patron => patron.test(titulo))) {
        return !PATRON_MIXTO_OBJETIVO.test(titulo);
    }

    return false;
}

// URLs que claramente no corresponden a una oferta de empleo (perfiles personales o posts de LinkedIn)
const PATRONES_URL_NO_OFERTA = [
    /linkedin\.com\/in\//i,
    /linkedin\.com\/posts\//i,
    /linkedin\.com\/feed\//i,
];

export function esUrlDeOfertaValida(url: string): boolean {
    if (!url || !url.startsWith('https://')) {
        return false;
    }
    return !PATRONES_URL_NO_OFERTA.some(patron => patron.test(url));
}

// Zona donde Antonio puede ir presencial o en híbrido: Málaga capital y alrededores con buena conexión
const ZONA_PRESENCIAL = [
    'malaga',
    'málaga',
    'campanillas',
    'parque tecnológico',
    'parque tecnologico',
    'torremolinos',
    'benalmádena',
    'benalmadena',
    'rincón de la victoria',
    'rincon de la victoria',
    'alhaurín de la torre',
    'alhaurin de la torre',
];

export function estaEnZonaPresencial(ubicacion: string): boolean {
    const texto = (ubicacion || '').toLowerCase();
    return ZONA_PRESENCIAL.some(lugar => texto.includes(lugar));
}

// Filtro pre-scoring: descarta ofertas no viables antes de llamar al LLM
export function filterOffers(offers: ParsedOffer[]): ParsedOffer[] {
    const filteredOffers: ParsedOffer[] = [];
    for (const offer of offers) {
        if (!esUrlDeOfertaValida(offer.url_oferta)) {
            continue;
        }

        // 1. Descarte por Seniority: si es Senior/Lead/Architect/3+ años, descartar
        if (esOfertaSenior(offer.titulo_puesto, offer.experiencia_requerida, offer.description)) {
            continue;
        }

        // 2. Descarte por tecnología/rol fuera de alcance (salvo puestos mixtos con Python/IA/datos/LLM/ML)
        if (esTecnologiaFueraDeAlcance(offer.titulo_puesto)) {
            continue;
        }

        // 3. Filtro por Ubicación y Modalidad (Null-safe)
        const modalidadLower = (offer.modalidad || '').toLowerCase();

        if (modalidadLower === 'hibrido' || modalidadLower === 'presencial') {
            // Presencial o híbrido solo si es en Málaga o alrededores
            if (!estaEnZonaPresencial(offer.ubicacion)) {
                continue;
            }
        }

        // InfoJobs puede dar importes mensuales y este CSV no trae la unidad.
        // No descartar una vacante de esa fuente por un importe pequeño sin contexto.
        if (!esFuenteInfoJobs(offer) && offer.salario_min !== null && offer.salario_min < 5000) {
            continue;
        }

        filteredOffers.push(offer);
    }
    return filteredOffers;
}

type CsvRow = Record<string, string | undefined>;

export interface ResumenParseoPortal {
    recibidas: number;
    descartadasPrefiltro: number;
    duplicadasLote: number;
}

export interface AnalisisCsv {
    ofertas: ParsedOffer[];
    porPortal: Record<string, ResumenParseoPortal>;
}

function asegurarPortal(mapa: Record<string, ResumenParseoPortal>, portal: string): ResumenParseoPortal {
    return (mapa[portal] ??= { recibidas: 0, descartadasPrefiltro: 0, duplicadasLote: 0 });
}

export function analizarCsvDesdeTexto(contenido: string): AnalisisCsv {
    const filas = parse(contenido, {
        columns: true,
        skip_empty_lines: true,
        bom: true,
        relax_column_count: true,
    }) as CsvRow[];

    const parsedOffers: ParsedOffer[] = filas.map((fila) => ({
        fecha_scrape: fila.fecha_scrape || new Date().toISOString().split('T')[0],
        fecha_publicacion: normalizarFechaPublicacion(
            fila.fecha_publicacion || new Date().toISOString().split('T')[0],
            fila.fuente,
        ),
        fuente: fila.fuente || 'CSV Subido',
        encaja_perfil: (fila.encaja_perfil as 'Si' | 'Quizas' | 'No' | undefined) ?? null,
        empresa: fila.empresa || 'No indicada',
        titulo_puesto: fila.titulo_puesto || 'Puesto no especificado',
        categoria: (fila.categoria as 'IA' | 'WEB') || 'WEB',
        ubicacion: fila.ubicacion || 'España',
        modalidad: fila.modalidad || 'no especificado',
        salario_min: fila.salario_min === '' || fila.salario_min === undefined ? null : Number(fila.salario_min),
        salario_max: fila.salario_max === '' || fila.salario_max === undefined ? null : Number(fila.salario_max),
        experiencia_requerida: !fila.experiencia_requerida ? null : fila.experiencia_requerida,
        stack_tecnologico: fila.stack_tecnologico
            ? fila.stack_tecnologico.split(',').map((s) => s.trim()).filter(Boolean)
            : [],
        nivel_ingles: fila.nivel_ingles || 'no especificado',
        url_oferta: fila.url_oferta || '',
        description: fila.description || '',
    }));

    const porPortal: Record<string, ResumenParseoPortal> = {};
    const viables: ParsedOffer[] = [];
    const viablesPorPortal = new Map<string, number>();

    for (const raw of parsedOffers) {
        const portal = normalizarPortal(raw);
        const contadores = asegurarPortal(porPortal, portal);
        contadores.recibidas++;
        const filtradas = filterOffers(prepararOfertas([raw]));
        if (!filtradas.length) {
            contadores.descartadasPrefiltro++;
            continue;
        }
        viables.push(filtradas[0]);
        viablesPorPortal.set(portal, (viablesPorPortal.get(portal) ?? 0) + 1);
    }

    const ofertas = deduplicarOfertas(viables);
    const dedupPorPortal = new Map<string, number>();
    for (const oferta of ofertas) {
        const portal = normalizarPortal(oferta);
        dedupPorPortal.set(portal, (dedupPorPortal.get(portal) ?? 0) + 1);
    }
    for (const [portal, totalViables] of viablesPorPortal) {
        asegurarPortal(porPortal, portal).duplicadasLote = totalViables - (dedupPorPortal.get(portal) ?? 0);
    }

    return { ofertas, porPortal };
}

export function parseOffersCsvFromText(contenido: string): ParsedOffer[] {
    return analizarCsvDesdeTexto(contenido).ofertas;
}

/**
 * Corrige cada oferta antes del filtro previo:
 * 1) normalizarOferta descarta nombres de persona y saca ciudad/modalidad/empresa del título original;
 * 2) limpiarOferta recorta sufijos de dirección del título y corrige empresa/modalidad.
 * Si el título original dice explícitamente la modalidad (p. ej. "teletrabajo parcial" = híbrido),
 * esa lectura prevalece.
 */
export function prepararOfertas(ofertas: ParsedOffer[]): ParsedOffer[] {
    const resultado: ParsedOffer[] = [];
    for (const oferta of ofertas) {
        const normalizada = normalizarOferta(oferta);
        if (!normalizada) continue;
        const limpia = limpiarOferta(normalizada);
        const modalidadTitulo = modalidadDesdeTitulo(oferta.titulo_puesto);
        resultado.push(modalidadTitulo ? { ...limpia, modalidad: modalidadTitulo } : limpia);
    }
    return resultado;
}

export function analizarCsv(filePath: string): AnalisisCsv {
    return analizarCsvDesdeTexto(fs.readFileSync(filePath, 'utf-8'));
}

export function parseOffersCsv(filePath: string): ParsedOffer[] {
    return analizarCsv(filePath).ofertas;
}
