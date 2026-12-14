import type { ParsedOffer } from "./csvImport.service";

const EMPRESAS_GENERICAS = new Set([
    '',
    'no indicada',
    'empresa confidencial',
    'confidencial',
    'no especificada',
]);

/**
 * Normaliza un texto para comparaciones tolerantes a tildes, mayúsculas, guiones y espacios.
 */
export function normalizarTextoClave(texto: string): string {
    return (texto || '')
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[\u2010-\u2015|/*_.,:;()[\]{}]/g, ' ')
        .replace(/-/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
}

/**
 * Infiere la modalidad real priorizando pistas explícitas en título o ubicación
 * (Hybrid/Híbrido/Remote/Remoto/Teletrabajo) por encima de la columna modalidad.
 * Debe ejecutarse ANTES de `limpiarTitulo` para no perder esas etiquetas.
 */
export function inferirModalidad(modalidadActual: string, titulo: string, ubicacion: string): string {
    const pistas = `${titulo || ''} ${ubicacion || ''}`;

    // Híbrido tiene prioridad sobre remoto por si el texto dice "Híbrido (2 días remoto)"
    if (/\b(h[ií]brid[oa]|hybrid)\b/i.test(pistas)) {
        return 'hibrido';
    }

    if (/\b(remot[eo]|teletrabajo)\b/i.test(pistas)) {
        return 'remoto';
    }

    const normalizada = normalizarTextoClave(modalidadActual);
    if (normalizada.includes('hibrid') || normalizada.includes('hybrid')) return 'hibrido';
    if (normalizada.includes('remot') || normalizada.includes('teletrabajo')) return 'remoto';
    if (normalizada.includes('presencial') || normalizada.includes('on site') || normalizada.includes('onsite')) {
        return 'presencial';
    }

    return modalidadActual?.trim() ? modalidadActual.trim().toLowerCase() : 'no especificado';
}

/**
 * Elimina sufijos de dirección/código postal y etiquetas de ciudad+modalidad pegadas al final del título.
 * Ejemplo:
 *   "Data Engineer (Python & Databricks) - Málaga | Híbrido - Málaga,Málaga,00000,ES"
 *   -> "Data Engineer (Python & Databricks)"
 */
export function limpiarTitulo(titulo: string): string {
    let resultado = (titulo || '').trim();
    if (!resultado) return resultado;

    // 1. Quitar bloque final con dirección + código postal + país (p. ej. "- Málaga,Málaga,00000,ES")
    const sinDireccion = resultado.replace(
        /\s*(?:[-–—|]\s*)?[^-–—|]*,\s*[^,]+,\s*\d{5}\s*,\s*[A-Z]{2}\s*$/i,
        '',
    );
    const teniaDireccionPegada = sinDireccion !== resultado;
    resultado = sinDireccion;

    // 2. Solo si venía con dirección pegada, quitar también la etiqueta residual "ciudad | modalidad"
    //    (evita recortar títulos legítimos como "Data Engineer - EY GDS Spain - Hybrid")
    if (teniaDireccionPegada) {
        resultado = resultado.replace(
            /\s*(?:[-–—|]\s*)+[A-Za-zÁÉÍÓÚÜÑáéíóúüñ\s]{2,40}?(?:\||\*\*|\/|[-–—])\s*(?:h[ií]brid[oa]|hybrid|remot[eo]|presencial|teletrabajo)\s*$/i,
            '',
        );
    }

    // 3. Limpiar separadores colgantes y colapsar espacios dobles
    resultado = resultado
        .replace(/\s*[-–—|]+\s*$/, '')
        .replace(/\s{2,}/g, ' ')
        .trim();

    return resultado;
}

/**
 * Corrige el fallo habitual de InfoJobs en el que el campo empresa llega igual al título del puesto.
 */
export function limpiarEmpresa(empresa: string, tituloOriginal: string, tituloLimpio?: string): string {
    const empresaTrim = (empresa || '').trim();
    if (!empresaTrim) return 'No indicada';

    const empNorm = normalizarTextoClave(empresaTrim);
    const titOrigNorm = normalizarTextoClave(tituloOriginal);
    const titLimpioNorm = normalizarTextoClave(tituloLimpio ?? tituloOriginal);

    if (empNorm === titOrigNorm || (titLimpioNorm && empNorm === titLimpioNorm)) {
        return 'No indicada';
    }

    return empresaTrim;
}

/**
 * Genera una clave estable de deduplicación por empresa + título normalizado.
 * Si la empresa no está identificada ("No indicada" / "Empresa confidencial"), incorpora ubicación
 * y fuente para evitar colapsar ofertas distintas con títulos genéricos.
 */
export function claveDeduplicacion(
    empresa: string,
    titulo: string,
    ubicacion?: string,
    fuente?: string | null,
): string | null {
    const tituloLimpio = limpiarTitulo(titulo);
    const tituloNorm = normalizarTextoClave(tituloLimpio);
    if (!tituloNorm) return null;

    const empresaNorm = normalizarTextoClave(limpiarEmpresa(empresa, titulo, tituloLimpio));

    if (EMPRESAS_GENERICAS.has(empresaNorm)) {
        const ubicacionNorm = normalizarTextoClave(ubicacion ?? '');
        const fuenteNorm = normalizarTextoClave(fuente ?? '');
        return `sin-empresa::${tituloNorm}::${ubicacionNorm}::${fuenteNorm}`;
    }

    return `${empresaNorm}::${tituloNorm}`;
}

/**
 * Aplica toda la limpieza de una oferta en el orden correcto:
 * 1) inferirModalidad (antes de recortar el título), 2) limpiarTitulo, 3) limpiarEmpresa.
 */
export function limpiarOferta(offer: ParsedOffer): ParsedOffer {
    const modalidad = inferirModalidad(offer.modalidad, offer.titulo_puesto, offer.ubicacion);
    const tituloLimpio = limpiarTitulo(offer.titulo_puesto);
    const empresaLimpia = limpiarEmpresa(offer.empresa, offer.titulo_puesto, tituloLimpio);

    return {
        ...offer,
        modalidad,
        titulo_puesto: tituloLimpio || offer.titulo_puesto,
        empresa: empresaLimpia,
    };
}

/** Prioridad de origen sin depender de que el CSV rellene bien la etiqueta. */
export function esFuenteInfoJobs(oferta: Pick<ParsedOffer, 'fuente' | 'url_oferta'>): boolean {
    if (oferta.fuente?.trim().toLowerCase() === 'infojobs') return true;
    try {
        return /^(?:[a-z0-9-]+\.)*infojobs\.net$/i.test(new URL(oferta.url_oferta).hostname);
    } catch {
        return false;
    }
}

/** Un mismo anuncio conserva el ID aunque cambie el título o los parámetros del enlace. */
export function claveUrlOferta(enlace: string): string {
    try {
        const { hostname, pathname } = new URL(enlace);
        if (/^(?:[a-z0-9-]+\.)*infojobs\.net$/i.test(hostname)) {
            const id = pathname.match(/\/of-i([a-f0-9]{32})\/?$/i)?.[1];
            if (id) return `infojobs:${id.toLowerCase()}`;
        }
        if (/^(?:[a-z0-9-]+\.)*linkedin\.com$/i.test(hostname)) {
            const id = pathname.match(/\/jobs\/view\/(?:[^/]*-)?(\d+)\/?$/i)?.[1];
            if (id) return `linkedin:${id}`;
        }
    } catch {
        // Mantiene el comportamiento anterior para enlaces sin un ID verificable.
    }
    return enlace;
}

/**
 * Deduplica un lote de ofertas en memoria por URL y por clave empresa + título normalizado.
 * Conserva la primera aparición de cada oferta.
 */
export function deduplicarOfertas(offers: ParsedOffer[]): ParsedOffer[] {
    const resultado: ParsedOffer[] = [];
    const urlsVistas = new Set<string>();
    const clavesVistas = new Set<string>();

    for (const offer of offers) {
        const urlClave = claveUrlOferta(offer.url_oferta);
        if (urlClave && urlsVistas.has(urlClave)) {
            continue;
        }

        const clave = claveDeduplicacion(offer.empresa, offer.titulo_puesto, offer.ubicacion, offer.fuente);
        if (clave && clavesVistas.has(clave)) {
            continue;
        }

        if (urlClave) urlsVistas.add(urlClave);
        if (clave) clavesVistas.add(clave);
        resultado.push(offer);
    }

    return resultado;
}
