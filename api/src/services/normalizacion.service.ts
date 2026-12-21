import type { ParsedOffer } from './csvImport.service';
import type { ScoringResult } from './scoring.service';

// Normalización y validación de cada oferta al entrar en la API, sea cual sea el portal de origen.
// Los scrapers dejan pasar datos sucios (empresa = título, modalidad o ciudad que solo aparecen en el título,
// nombres de personas como puesto) y aquí se corrigen antes del filtro previo y antes de gastar llamadas al modelo.

/** Minúsculas, sin acentos y sin signos: sirve para comparar textos de portales distintos. */
export function normalizarTexto(texto: string | null | undefined): string {
    return (texto ?? '')
        .normalize('NFD')
        .replace(/[̀-ͯ]/g, '')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, ' ')
        .trim();
}

// Raíces de palabras que aparecen en títulos de puestos. Si un "título" no contiene ninguna y tiene forma
// de nombre propio, es casi seguro una persona (un perfil de LinkedIn colado en el listado de ofertas).
const RAICES_DE_PUESTO = /\b(desarroll|develop|engineer|ingenier|analist|analyst|tecnic|consult|programad|practic|intern|becari|beca|data|dato|ia|ai|ml|python|scien|cientif|manag|special|especial|qa|test|devops|softw|web|full|front|back|junior|trainee|arquitect|architect|soport|support|admin|gestor|respons|coordin|jefe|director|operad|agent|asist|lead|head|cto|ceo|cco|founder|sistem|it|bi|sql|cloud|automat|rpa|product|owner|scrum|design|disen|ux|ui|market|sales|venta|comercial|recruit|reclut|account)/;
const PARTICULAS_DE_NOMBRE = new Set(['de', 'del', 'la', 'las', 'los', 'y', 'i', 'da', 'van', 'von']);
const PALABRA_CAPITALIZADA = /^[A-ZÁÉÍÓÚÑÜ][a-záéíóúñü]+$/;

export function pareceNombreDePersona(titulo: string): boolean {
    const palabras = (titulo ?? '').trim().split(/\s+/).filter(p => !PARTICULAS_DE_NOMBRE.has(p.toLowerCase()));
    if (palabras.length < 2 || palabras.length > 4) return false;
    if (!palabras.every(p => PALABRA_CAPITALIZADA.test(p))) return false;
    return !RAICES_DE_PUESTO.test(normalizarTexto(titulo));
}

/** Modalidad cuando el propio título la dice ("REMOTO", "Híbrido", "100 % remote"); null si no la dice. */
export function modalidadDesdeTitulo(titulo: string): 'remoto' | 'hibrido' | 'presencial' | null {
    const t = normalizarTexto(titulo);
    // "Teletrabajo parcial" es híbrido; "jornada parcial" a secas habla del horario, no de la modalidad
    if (/\b(hibrid|hybrid)|\b(teletrabajo|remoto|remote) parcial/.test(t)) return 'hibrido';
    if (/\b(remoto|remote|teletrabajo|telework)/.test(t)) return 'remoto';
    if (/\bpresencial\b/.test(t)) return 'presencial';
    return null;
}

const CIUDADES: Record<string, string> = {
    madrid: 'Madrid',
    barcelona: 'Barcelona',
    valencia: 'Valencia',
    sevilla: 'Sevilla',
    bilbao: 'Bilbao',
    zaragoza: 'Zaragoza',
    alicante: 'Alicante',
    lleida: 'Lleida',
    granada: 'Granada',
    cordoba: 'Córdoba',
    murcia: 'Murcia',
    valladolid: 'Valladolid',
    coruna: 'A Coruña',
    vigo: 'Vigo',
    palma: 'Palma',
    santander: 'Santander',
    pamplona: 'Pamplona',
    oviedo: 'Oviedo',
    gijon: 'Gijón',
    cadiz: 'Cádiz',
    almeria: 'Almería',
    huelva: 'Huelva',
    jaen: 'Jaén',
    lisboa: 'Lisboa',
    porto: 'Oporto',
};

const SLUGS_INFOJOBS: Record<string, string> = {
    malaga: 'Málaga',
    barcelona: 'Barcelona',
    madrid: 'Madrid',
    valencia: 'Valencia',
    sevilla: 'Sevilla',
    bilbao: 'Bilbao',
    zaragoza: 'Zaragoza',
    alicante: 'Alicante',
    'a-coruna': 'A Coruña',
    almeria: 'Almería',
    avila: 'Ávila',
    caceres: 'Cáceres',
    cadiz: 'Cádiz',
    'castellon-de-la-plana': 'Castellón',
    cordoba: 'Córdoba',
    'donostia-san-sebastian': 'San Sebastián',
    'san-sebastian-donostia': 'San Sebastián',
    gijon: 'Gijón',
    granada: 'Granada',
    huelva: 'Huelva',
    jaen: 'Jaén',
    leon: 'León',
    lleida: 'Lleida',
    logrono: 'Logroño',
    merida: 'Mérida',
    murcia: 'Murcia',
    oviedo: 'Oviedo',
    palma: 'Palma',
    'palma-de-mallorca': 'Palma',
    pamplona: 'Pamplona',
    santander: 'Santander',
    valladolid: 'Valladolid',
    vigo: 'Vigo',
    'vitoria-gasteiz': 'Vitoria-Gasteiz',
    benalmadena: 'Benalmádena',
    'rincon-de-la-victoria': 'Rincón de la Victoria',
    'alhaurin-de-la-torre': 'Alhaurín de la Torre',
    'sant-cugat-del-valles': 'Sant Cugat del Vallès',
};

const PARTICULAS_MUNICIPIO = new Set(['de', 'del', 'la', 'las', 'los', 'el', 'en', 'i']);

function formatearSlugMunicipio(slug: string): string {
    if (SLUGS_INFOJOBS[slug]) return SLUGS_INFOJOBS[slug];
    return slug
        .split('-')
        .filter(Boolean)
        .map((p, idx) => (idx > 0 && PARTICULAS_MUNICIPIO.has(p) ? p : p[0].toUpperCase() + p.slice(1)))
        .join(' ');
}

/** InfoJobs codifica el municipio oficial en `/<municipio>/<puesto>/of-i<hex>`. */
export function ubicacionDesdeUrl(url: string): { ubicacion: string; modalidad?: 'remoto' } | null {
    try {
        const { hostname, pathname } = new URL(url);
        if (!/^(?:[a-z0-9-]+\.)*infojobs\.net$/i.test(hostname)) return null;
        const slug = pathname.match(/^\/([a-z0-9-]+)\/[^/]+\/of-i[a-f0-9]{16,40}\/?$/i)?.[1]?.toLowerCase();
        if (!slug) return null;
        if (slug === 'teletrabajo') return { ubicacion: '100% remoto', modalidad: 'remoto' };
        return { ubicacion: formatearSlugMunicipio(slug) };
    } catch {
        return null;
    }
}

/** Ciudad que nombra el título si no es Málaga; null si no nombra ninguna o si también nombra Málaga. */
export function ciudadDesdeTitulo(titulo: string): string | null {
    const t = normalizarTexto(titulo);
    if (/\bmalaga\b/.test(t)) return null;
    for (const [clave, nombre] of Object.entries(CIUDADES)) {
        if (new RegExp(`\\b${clave}\\b`).test(t)) return nombre;
    }
    return null;
}

const PATRON_ZONA_MALAGA = /\b(malaga|campanillas|torremolinos|benalmadena|rincon de la victoria|alhaurin de la torre)\b/;
const PATRON_CIUDAD_DESCRIPCION = new RegExp(
    `\\b(?:trabajo presencial|presencialmente|modalidad presencial|puesto presencial|oficinas?(?: centrales)?|centro de trabajo) en (?:el centro de )?(${Object.keys(CIUDADES).join('|')})\\b`,
);

export function ciudadDesdeDescripcion(descripcion?: string): string | null {
    if (!descripcion) return null;
    const t = normalizarTexto(descripcion.slice(0, 10_000));
    if (!t || PATRON_ZONA_MALAGA.test(t)) return null;
    const clave = t.match(PATRON_CIUDAD_DESCRIPCION)?.[1];
    return clave ? CIUDADES[clave] ?? null : null;
}

/**
 * Corrige una oferta con lo que dicen su URL canónica, su título o su descripción.
 * Devuelve null si no es una oferta de empleo (un nombre de persona como título).
 */
export function normalizarOferta(offer: ParsedOffer): ParsedOffer | null {
    if (pareceNombreDePersona(offer.titulo_puesto)) return null;

    const corregida: ParsedOffer = { ...offer };

    const empresa = normalizarTexto(offer.empresa);
    if (!empresa || empresa === normalizarTexto(offer.titulo_puesto)) {
        corregida.empresa = 'No indicada';
    }

    const desdeUrl = ubicacionDesdeUrl(offer.url_oferta);
    const modalidadTitulo = modalidadDesdeTitulo(offer.titulo_puesto);
    if (modalidadTitulo) {
        corregida.modalidad = modalidadTitulo;
    } else if (desdeUrl?.modalidad) {
        corregida.modalidad = desdeUrl.modalidad;
    }

    const ciudad = desdeUrl?.ubicacion ?? ciudadDesdeTitulo(offer.titulo_puesto) ?? ciudadDesdeDescripcion(offer.description);
    if (ciudad) corregida.ubicacion = ciudad;

    return corregida;
}

// Sin descripción el modelo solo ve el título: puede intuir el encaje, pero no confirmarlo
export const SCORE_MAX_SIN_DESCRIPCION = 74;
const LONGITUD_MINIMA_DESCRIPCION = 80;

export function aplicarTopeSinDescripcion(offer: ParsedOffer, resultado: ScoringResult): ScoringResult {
    const tieneDescripcion = (offer.description ?? '').trim().length >= LONGITUD_MINIMA_DESCRIPCION;
    if (tieneDescripcion || resultado.score <= SCORE_MAX_SIN_DESCRIPCION) return resultado;

    return {
        ...resultado,
        score: SCORE_MAX_SIN_DESCRIPCION,
        veredicto: 'Quizas',
        brechaPrincipal: `Sin descripción: nota limitada a ${SCORE_MAX_SIN_DESCRIPCION} porque solo se ha evaluado el título. ${resultado.brechaPrincipal}`.trim(),
    };
}

// Portales que republican ofertas de otras empresas: su "empresa" no identifica el puesto
const AGREGADORES = ['universia', 'jobted', 'jooble', 'talent com', 'indeed', 'trabajos com', 'empleo es', 'jobatus'];

export function esAgregador(empresa: string | null | undefined): boolean {
    const e = normalizarTexto(empresa);
    return AGREGADORES.some(a => e.includes(a));
}

/**
 * Puestos ya vistos, para no puntuar dos veces la misma oferta publicada en dos portales.
 * Mismo título normalizado y misma empresa = duplicado. Si una de las dos es un agregador, basta con el título.
 */
export class RegistroDePuestos {
    private readonly empresasPorTitulo = new Map<string, Set<string>>();

    anadir(titulo: string, empresa: string | null | undefined): void {
        const clave = normalizarTexto(titulo);
        if (!clave) return;
        const empresas = this.empresasPorTitulo.get(clave) ?? new Set<string>();
        empresas.add(esAgregador(empresa) ? '*' : normalizarTexto(empresa));
        this.empresasPorTitulo.set(clave, empresas);
    }

    contiene(titulo: string, empresa: string | null | undefined): boolean {
        const empresas = this.empresasPorTitulo.get(normalizarTexto(titulo));
        if (!empresas) return false;
        if (esAgregador(empresa) || empresas.has('*')) return true;
        return empresas.has(normalizarTexto(empresa));
    }
}
