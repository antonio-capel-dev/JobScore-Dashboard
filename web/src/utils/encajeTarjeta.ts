import type { Offer } from '../types/offer';

export interface ConteosEncaje {
    encajeAlto: number;
    encaje60: number;
}

/** Cuenta valores reales; no modifica ni reclasifica el score de ninguna oferta. */
export function contarEncajes(ofertas: readonly Pick<Offer, 'score'>[]): ConteosEncaje {
    let encajeAlto = 0;
    let encaje60 = 0;
    for (const { score } of ofertas) {
        if (score !== null && score >= 60) encaje60 += 1;
        if (score !== null && score >= 75) encajeAlto += 1;
    }
    return { encajeAlto, encaje60 };
}

export interface TarjetaEncaje {
    umbral: 60 | 75;
    etiqueta: string;
    cantidad: number;
}

/** Umbral, etiqueta y cifra son inseparables: el clic usa exactamente el umbral mostrado. */
export function seleccionarTarjetaEncaje(conteos: ConteosEncaje, cargando: boolean): TarjetaEncaje {
    return conteos.encajeAlto > 0 || cargando
        ? { umbral: 75, etiqueta: 'Encaje alto (75+)', cantidad: conteos.encajeAlto }
        : { umbral: 60, etiqueta: 'Encaje 60+', cantidad: conteos.encaje60 };
}

export function alternarFiltroEncaje(actual: 0 | 60 | 75, umbral: 60 | 75): 0 | 60 | 75 {
    return actual === umbral ? 0 : umbral;
}
