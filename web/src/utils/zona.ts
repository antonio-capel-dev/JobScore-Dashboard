import type { Offer } from '../types/offer';

export type Zona = 'malaga' | 'remoto' | 'otra';

// Mismos lugares que api/src/services/zonaPresencial.ts
const ZONA_MALAGA = /m[aá]laga|campanillas|parque tecnol[oó]gico|torremolinos|benalm[aá]dena|rinc[oó]n de la victoria|alhaur[ií]n de la torre/i;

/** Una oferta de Málaga cuenta como Málaga aunque el puesto sea remoto. */
export function zonaDeOferta(oferta: Pick<Offer, 'ubicacion' | 'modalidad' | 'titulo_puesto'>): Zona {
    if (ZONA_MALAGA.test(oferta.ubicacion ?? '') || /\bm[aá]laga\b/i.test(oferta.titulo_puesto ?? '')) return 'malaga';
    if (/remot|teletrabajo/i.test(`${oferta.modalidad ?? ''} ${oferta.ubicacion ?? ''}`)) return 'remoto';
    return 'otra';
}

export const RANGO_ZONA: Record<Zona, number> = { malaga: 0, remoto: 1, otra: 2 };
