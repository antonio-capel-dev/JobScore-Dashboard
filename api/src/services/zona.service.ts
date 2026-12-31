import type { ParsedOffer } from './csvImport.service';
import type { ScoringResult } from './scoring.service';
import { estaEnZonaPresencial } from './zonaPresencial';

export type Zona = 'malaga' | 'remoto' | 'otra';

type DatosZona = Partial<Pick<ParsedOffer, 'ubicacion' | 'modalidad' | 'titulo_puesto'>>;

/**
 * Málaga manda aunque el puesto sea remoto: una empresa de aquí permite entrevista y trato en persona.
 * «otra» recoge lo que no confirma ni Málaga ni remoto (p. ej. Adzuna sin modalidad).
 */
export function zonaDeOferta(oferta: DatosZona): Zona {
    if (estaEnZonaPresencial(oferta.ubicacion ?? '') || /\bm[aá]laga\b/i.test(oferta.titulo_puesto ?? '')) return 'malaga';
    if (/remot|teletrabajo/i.test(`${oferta.modalidad ?? ''} ${oferta.ubicacion ?? ''}`)) return 'remoto';
    return 'otra';
}

/** Menor = antes. */
export const RANGO_ZONA: Record<Zona, number> = { malaga: 0, remoto: 1, otra: 2 };

export const AJUSTE_ZONA: Record<Zona, number> = { malaga: 10, remoto: -10, otra: -10 };

const SCORE_MINIMO_VISIBLE = 45;

/**
 * Inclina la nota hacia Málaga. La zona ordena, pero no decide si un puesto encaja:
 * ni rescata un descarte técnico (< 45) ni oculta por sí sola una oferta válida.
 */
export function ajustarScorePorZona(oferta: DatosZona, resultado: ScoringResult): ScoringResult {
    if (resultado.score < SCORE_MINIMO_VISIBLE) return resultado;
    const score = resultado.score + AJUSTE_ZONA[zonaDeOferta(oferta)];
    return { ...resultado, score: Math.max(SCORE_MINIMO_VISIBLE, Math.min(100, score)) };
}

export interface FiltroListado {
    zona?: Zona;
    /** Antigüedad máxima de la publicación, en días. */
    dias?: number;
    limite?: number;
}

const DIAS_RECIENTE = 30;
const DIA_MS = 86_400_000;

type FilaListado = DatosZona & { fecha_publicacion?: string | null; fecha_scrape?: string | null };

function publicadaDesde(fila: FilaListado, corte: number): boolean {
    const fecha = Date.parse(fila.fecha_publicacion || fila.fecha_scrape || '');
    return Number.isFinite(fecha) && fecha >= corte;
}

/** Recientes de Málaga, recientes en remoto, resto de recientes y, al final, el histórico. */
export function ordenarYFiltrarListado<T extends FilaListado>(filas: T[], filtro: FiltroListado = {}, ahora = Date.now()): T[] {
    const { zona, dias, limite } = filtro;
    const rango = (fila: T) => publicadaDesde(fila, ahora - DIAS_RECIENTE * DIA_MS) ? RANGO_ZONA[zonaDeOferta(fila)] : 3;
    const resultado = filas
        .filter(f => !zona || zonaDeOferta(f) === zona)
        .filter(f => dias === undefined || publicadaDesde(f, ahora - dias * DIA_MS))
        .sort((a, b) => rango(a) - rango(b));
    return limite === undefined ? resultado : resultado.slice(0, limite);
}
