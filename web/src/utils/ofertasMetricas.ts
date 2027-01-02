import type { Offer } from '../types/offer';
import { contarFuentesPortales } from './fuentesOfertas';
import { contarEncajes } from './encajeTarjeta';

const MESES_CORTOS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

export function formatearFechaCorta(fecha: string | null | undefined): string {
    if (!fecha) return '—';
    const d = new Date(fecha);
    if (Number.isNaN(d.getTime())) return fecha;
    return `${d.getDate()} ${MESES_CORTOS[d.getMonth()]}`;
}

export function formatearFechaCompleta(fecha: string | null | undefined): string {
    if (!fecha) return '—';
    const d = new Date(fecha);
    if (Number.isNaN(d.getTime())) return fecha;
    return `${d.getDate()} ${MESES_CORTOS[d.getMonth()]} ${d.getFullYear()}`;
}

export function formatearFechaRelativa(fecha: string | null | undefined, ahora: number = Date.now()): string {
    if (!fecha) return '—';
    const d = new Date(fecha);
    if (Number.isNaN(d.getTime())) return '—';
    const diffDias = Math.max(0, Math.floor((ahora - d.getTime()) / (1000 * 60 * 60 * 24)));
    if (diffDias === 0) return 'hoy';
    if (diffDias === 1) return 'ayer';
    return `hace ${diffDias} d`;
}

export function esOfertaNueva(createdAt: string | undefined, ahora: number = Date.now()): boolean {
    if (!createdAt) return false;
    const t = new Date(createdAt).getTime();
    if (Number.isNaN(t)) return false;
    return ahora - t < 1000 * 60 * 60 * 48;
}

export function etiquetaModalidad(modalidad: string | null | undefined): string {
    switch ((modalidad || '').toLowerCase()) {
        case 'remoto':
            return 'Remoto';
        case 'hibrido':
            return 'Híbrido';
        case 'presencial':
            return 'Presencial';
        default:
            return 'Sin especificar';
    }
}

export function etiquetaEstado(estado: Offer['estado_candidatura']): string {
    switch (estado) {
        case 'enviada':
            return 'Enviada';
        case 'respuesta':
            return 'Respuesta';
        case 'entrevista':
            return 'Entrevista';
        case 'oferta':
            return 'Oferta';
        case 'descartada':
            return 'Descartada';
        default:
            return 'Sin postular';
    }
}

export interface ResumenCabecera {
    ultimaActualizacion: string | null;
    totalActivas: number;
    totalFuentes: number;
    encajeAlto: number;
    encaje60: number;
    remotas: number;
    postuladas: number;
    conFeedback: number;
    topSkill: { tecnologia: string; cantidad: number } | null;
}

export function calcularResumenCabecera(ofertasActivas: Offer[], todasLasOfertas: Offer[]): ResumenCabecera {
    let maxTime = 0;
    for (const o of todasLasOfertas) {
        const ref = o.created_at || o.fecha_scrape || o.fecha_publicacion;
        if (!ref) continue;
        const t = new Date(ref).getTime();
        if (!Number.isNaN(t) && t > maxTime) {
            maxTime = t;
        }
    }

    const { encajeAlto, encaje60 } = contarEncajes(ofertasActivas);
    let remotas = 0;
    let postuladas = 0;
    let conFeedback = 0;
    for (const o of ofertasActivas) {
        if ((o.modalidad || '').toLowerCase() === 'remoto') remotas += 1;
        if (o.estado_candidatura && o.estado_candidatura !== 'descartada') postuladas += 1;
        if (o.notas && o.notas.trim().length > 0) conFeedback += 1;
    }

    const top = calcularTopTecnologias(ofertasActivas, 1)[0] ?? null;

    return {
        ultimaActualizacion: maxTime > 0 ? formatearFechaCorta(new Date(maxTime).toISOString()) : null,
        totalActivas: ofertasActivas.length,
        totalFuentes: contarFuentesPortales(ofertasActivas),
        encajeAlto,
        encaje60,
        remotas,
        postuladas,
        conFeedback,
        topSkill: top ? { tecnologia: top.tecnologia, cantidad: top.cantidad } : null,
    };
}

export interface TecnologiaFrecuencia {
    tecnologia: string;
    cantidad: number;
    dominada: boolean;
}

/**
 * Calcula las tecnologías más pedidas en ofertas con score >= 60 y marca si
 * coinciden con el perfil (`tecnologias_coincidentes`).
 */
export function calcularTopTecnologias(ofertas: Offer[], limite = 10): TecnologiaFrecuencia[] {
    const elegibles = ofertas.filter((o) => (o.score ?? -1) >= 60);

    const dominadasNorm = new Set<string>();
    for (const o of elegibles) {
        for (const tech of o.tecnologias_coincidentes ?? []) {
            const k = tech.trim().toLowerCase();
            if (k) dominadasNorm.add(k);
        }
    }

    const conteo = new Map<string, { etiqueta: string; cantidad: number }>();

    for (const o of elegibles) {
        const vistasEnOferta = new Set<string>();
        // Combinamos stack_tecnologico y tecnologias_coincidentes: en portales como LinkedIn
        // el scraper a veces deja stack_tecnologico vacío pero el LLM sí extrae las tecnologías.
        const fuentesStack = [...(o.stack_tecnologico ?? []), ...(o.tecnologias_coincidentes ?? [])];
        for (const raw of fuentesStack) {
            const limpia = raw.trim();
            if (!limpia) continue;
            const clave = limpia.toLowerCase();
            if (vistasEnOferta.has(clave)) continue;
            vistasEnOferta.add(clave);

            const actual = conteo.get(clave);
            if (actual) {
                actual.cantidad += 1;
            } else {
                conteo.set(clave, { etiqueta: limpia, cantidad: 1 });
            }
        }
    }

    return Array.from(conteo.entries())
        .map(([clave, info]) => ({
            tecnologia: info.etiqueta,
            cantidad: info.cantidad,
            dominada: dominadasNorm.has(clave),
        }))
        .sort((a, b) => b.cantidad - a.cantidad || a.tecnologia.localeCompare(b.tecnologia, 'es'))
        .slice(0, limite);
}

export interface VolumenSemanal {
    semanaKey: string;
    etiqueta: string;
    cantidad: number;
}

function inicioSemanaLunes(fecha: Date): Date {
    const copia = new Date(Date.UTC(fecha.getUTCFullYear(), fecha.getUTCMonth(), fecha.getUTCDate()));
    const dia = copia.getUTCDay();
    const ajuste = dia === 0 ? -6 : 1 - dia;
    copia.setUTCDate(copia.getUTCDate() + ajuste);
    return copia;
}

/**
 * Agrupa las ofertas por semana (lunes de cada semana) para mostrar la actividad real del pipeline.
 */
export function calcularOfertasPorSemana(ofertas: Offer[], maxSemanas = 8): VolumenSemanal[] {
    const mapa = new Map<string, { inicio: Date; cantidad: number }>();

    for (const o of ofertas) {
        const raw = o.fecha_publicacion || o.fecha_scrape || o.created_at;
        if (!raw) continue;
        const d = new Date(raw);
        if (Number.isNaN(d.getTime())) continue;

        const lunes = inicioSemanaLunes(d);
        const key = lunes.toISOString().slice(0, 10);
        const actual = mapa.get(key);
        if (actual) {
            actual.cantidad += 1;
        } else {
            mapa.set(key, { inicio: lunes, cantidad: 1 });
        }
    }

    return Array.from(mapa.entries())
        .sort(([a], [b]) => a.localeCompare(b))
        .slice(-maxSemanas)
        .map(([semanaKey, { inicio, cantidad }]) => ({
            semanaKey,
            etiqueta: `${inicio.getUTCDate()} ${MESES_CORTOS[inicio.getUTCMonth()]}`,
            cantidad,
        }));
}

export function exportarOfertasACsv(ofertas: Offer[], incluirPrivados: boolean): void {
    const escapar = (texto: string | null | undefined) => `"${(texto || '').replace(/"/g, '""').replace(/\r?\n/g, ' ')}"`;

    const cabeceras = incluirPrivados
        ? ['Puesto', 'Empresa', 'Score', 'Fase', 'Modalidad', 'Ubicación', 'Salario', 'Notas', 'Enlace']
        : ['Puesto', 'Empresa', 'Score', 'Modalidad', 'Ubicación', 'Publicada', 'Fuente', 'Enlace'];

    const filas = ofertas.map((o) => {
        const salario = `${o.salario_min ? `${o.salario_min}€` : ''}${o.salario_min && o.salario_max ? ' - ' : ''}${o.salario_max ? `${o.salario_max}€` : ''}`;
        if (incluirPrivados) {
            return [
                escapar(o.titulo_puesto),
                escapar(o.empresa),
                String(o.score),
                escapar(etiquetaEstado(o.estado_candidatura)),
                escapar(etiquetaModalidad(o.modalidad)),
                escapar(o.ubicacion),
                escapar(salario),
                escapar(o.notas),
                escapar(o.url_oferta),
            ];
        }
        return [
            escapar(o.titulo_puesto),
            escapar(o.empresa),
            String(o.score),
            escapar(etiquetaModalidad(o.modalidad)),
            escapar(o.ubicacion),
            escapar(o.fecha_publicacion),
            escapar(o.fuente),
            escapar(o.url_oferta),
        ];
    });

    const contenidoCsv = [cabeceras.join(','), ...filas.map((f) => f.join(','))].join('\n');
    const blob = new Blob(['\uFEFF' + contenidoCsv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute(
        'download',
        `${incluirPrivados ? 'mis_candidaturas' : 'ofertas_jobscore'}_${new Date().toISOString().split('T')[0]}.csv`,
    );
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
}
