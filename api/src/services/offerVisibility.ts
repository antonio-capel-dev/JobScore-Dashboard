type CamposPrivados = 'estado_candidatura' | 'estado_actualizado_en' | 'notas' | 'brecha_principal' | 'recomendacion';

/**
 * Vista pública de una oferta: oculta el seguimiento personal de la candidatura
 * (fase, fecha de cambio de estado, notas y valoración personal), que solo debe ver el propietario del dashboard.
 */
export function vistaPublica<T extends object>(oferta: T): Omit<T, CamposPrivados> & Record<CamposPrivados, null> {
    return { ...oferta, estado_candidatura: null, estado_actualizado_en: null, notas: null, brecha_principal: null, recomendacion: null };
}
