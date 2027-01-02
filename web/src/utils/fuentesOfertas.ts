import type { Offer } from '../types/offer';

type DatosFuente = Pick<Offer, 'fuente' | 'url_oferta'>;
const CSV_GENERICO = 'csv subido';
const IMPORTACION_MANUAL = 'Importación manual';

export function esUrlAdzuna(url: string): boolean {
    try {
        const { protocol, hostname, username, password } = new URL(url);
        return (protocol === 'https:' || protocol === 'http:') &&
            !username && !password &&
            /(^|\.)adzuna\.(?:es|com|co\.uk)$/i.test(hostname);
    } catch {
        return false;
    }
}

/** Corrige únicamente la etiqueta genérica de importaciones antiguas, sin alterar el origen explícito. */
export function fuenteMostrada(oferta: DatosFuente): string | null {
    if (oferta.fuente?.trim().toLowerCase() !== CSV_GENERICO) return oferta.fuente;
    return esUrlAdzuna(oferta.url_oferta) ? 'Adzuna' : IMPORTACION_MANUAL;
}

/** La corrección es de lectura en el cliente, no modifica registros ni fechas en la API. */
export function normalizarFuenteOferta(oferta: Offer): Offer {
    const fuente = fuenteMostrada(oferta);
    return fuente === oferta.fuente ? oferta : { ...oferta, fuente };
}

export function esFuenteAdzuna(oferta: DatosFuente): boolean {
    return fuenteMostrada(oferta)?.trim().toLowerCase() === 'adzuna';
}

/** Tanto el desplegable como el filtro usan la misma etiqueta, también al ver el histórico. */
export function listarFuentesDisponibles(ofertas: readonly DatosFuente[]): string[] {
    const fuentes = new Map<string, string>();
    for (const oferta of ofertas) {
        const etiqueta = fuenteMostrada(oferta)?.trim();
        if (etiqueta && !fuentes.has(etiqueta.toLowerCase())) fuentes.set(etiqueta.toLowerCase(), etiqueta);
    }
    return [...fuentes.values()].sort((a, b) => a.localeCompare(b, 'es'));
}

/** Si se oculta el histórico, un filtro que ya no existe no debe dejar la lista vacía. */
export function resolverFuenteFiltro(seleccion: string, disponibles: readonly string[]): string {
    if (seleccion === 'todas') return seleccion;
    return disponibles.find(fuente => fuente.toLowerCase() === seleccion.trim().toLowerCase()) ?? 'todas';
}

export function coincideFuente(oferta: DatosFuente, seleccion: string): boolean {
    return seleccion === 'todas' ||
        (fuenteMostrada(oferta) ?? '').trim().toLowerCase() === seleccion.trim().toLowerCase();
}

/** Recibe las ofertas de la ventana visible; los registros manuales no son un portal identificado. */
export function contarFuentesPortales(ofertas: readonly DatosFuente[]): number {
    return listarFuentesDisponibles(ofertas).filter(fuente =>
        !['manual', IMPORTACION_MANUAL.toLowerCase()].includes(fuente.toLowerCase()),
    ).length;
}
