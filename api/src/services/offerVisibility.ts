type CamposPrivados = 'estado_candidatura' | 'estado_actualizado_en' | 'notas';

/**
 * Vista pública de una oferta: oculta el seguimiento personal de la candidatura
 * (fase, fecha de cambio de estado y notas), que solo debe ver el propietario del dashboard.
 */
export function vistaPublica<T extends object>(oferta: T): Omit<T, CamposPrivados> & Record<CamposPrivados, null> {
    return { ...oferta, estado_candidatura: null, estado_actualizado_en: null, notas: null };
}
