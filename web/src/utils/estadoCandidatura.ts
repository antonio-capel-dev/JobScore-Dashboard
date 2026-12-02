import type { Offer } from '../types/offer';

const ETIQUETAS_ESTADO: Record<NonNullable<Offer['estado_candidatura']>, string> = {
    enviada: 'Enviada',
    respuesta: 'Respuesta',
    entrevista: 'Entrevista',
    oferta: 'Oferta',
    descartada: 'Descartada',
};

/**
 * Formatea el estado actual junto con el tiempo transcurrido desde el último cambio:
 * p. ej. "Enviada hace 3 días", "Enviada hace 1 día", "Enviada hoy".
 */
export function formatearEstadoConAntiguedad(
    estado: Offer['estado_candidatura'],
    estadoActualizadoEn?: string | null,
    ahora: number = Date.now(),
): string | null {
    if (!estado) return null;
    const etiqueta = ETIQUETAS_ESTADO[estado];
    if (!estadoActualizadoEn) return etiqueta;

    const fecha = new Date(estadoActualizadoEn);
    if (Number.isNaN(fecha.getTime())) return etiqueta;

    const diffDias = Math.max(0, Math.floor((ahora - fecha.getTime()) / (1000 * 60 * 60 * 24)));
    if (diffDias === 0) return `${etiqueta} hoy`;
    if (diffDias === 1) return `${etiqueta} hace 1 día`;
    return `${etiqueta} hace ${diffDias} días`;
}
