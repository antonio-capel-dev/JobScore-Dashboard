import type { ParsedOffer } from './csvImport.service';
import type { FilaBandeja } from '../db/offerInbox.repository';
import type { FilaIngesta, OrigenIngesta } from '../db/ingestionRuns.repository';
import { decidirOferta } from './decisionOferta.service';
import { esFuenteInfoJobs } from './offerCleaning.service';

export type EstadoCaptacion =
    | 'fallo'
    | 'no_se_ejecuto'
    | 'sin_datos_origen'
    | 'sin_novedades'
    | 'con_novedades';

export type EstadoScraper = 'ejecutado' | 'fallo' | 'sin_datos_scraper';

export interface ResumenPortal7d {
    portal: string;
    etiqueta: string;
    estado: EstadoCaptacion;
    estadoScraper: EstadoScraper;
    tipoUltimaCorrecta: OrigenIngesta | null;
    ultimaCorrectaEn: string | null;
    ultimoFalloEn: string | null;
    errorUltimoFallo: string | null;
    recibidas: number | null;
    nuevas: number | null;
    duplicadas: number | null;
    descartadasPrefiltro: number | null;
    pendientes: number;
    decisiones: {
        postular: number;
        aclarar: number;
        descartar: number;
    };
}

const ETIQUETAS: Record<string, string> = {
    infojobs: 'InfoJobs',
    adzuna: 'Adzuna',
    tecnoempleo: 'Tecnoempleo',
    linkedin: 'LinkedIn',
    csv: 'CSV sin portal',
};

export function normalizarNombrePortal(nombre?: string | null): string | null {
    const limpio = (nombre ?? '').trim().toLowerCase();
    if (!limpio) return null;
    if (limpio.includes('infojobs')) return 'infojobs';
    if (limpio.includes('linkedin')) return 'linkedin';
    if (limpio.includes('adzuna')) return 'adzuna';
    if (limpio.includes('tecnoempleo')) return 'tecnoempleo';
    return limpio;
}

export function normalizarPortal(oferta: Pick<ParsedOffer, 'fuente' | 'url_oferta'>): string {
    if (esFuenteInfoJobs(oferta)) return 'infojobs';
    const porFuente = normalizarNombrePortal(oferta.fuente);
    if (porFuente && porFuente !== 'csv subido') return porFuente;
    try {
        const host = new URL(oferta.url_oferta).hostname.toLowerCase();
        if (host.includes('linkedin.')) return 'linkedin';
        if (host.includes('adzuna.')) return 'adzuna';
        if (host.includes('tecnoempleo.')) return 'tecnoempleo';
    } catch {
        // Sin URL válida; cae al valor por defecto.
    }
    return porFuente ?? 'csv';
}

function etiquetaPortal(portal: string): string {
    return ETIQUETAS[portal] ?? portal.charAt(0).toUpperCase() + portal.slice(1);
}

function enVentana(fechaIso: string | undefined, corteMs: number): boolean {
    if (!fechaIso) return false;
    const ms = Date.parse(fechaIso);
    return Number.isFinite(ms) && ms >= corteMs;
}

function sumar(valores: Array<number | null>): number | null {
    const validos = valores.filter((v): v is number => typeof v === 'number');
    return validos.length ? validos.reduce((acc, n) => acc + n, 0) : null;
}

export function construirResumenCaptacion(
    ingestas: FilaIngesta[],
    capturas: FilaBandeja[],
    ahora = Date.now(),
    dias = 7,
): ResumenPortal7d[] {
    const corteMs = ahora - dias * 86_400_000;
    const ingestas7d = ingestas
        .filter(r => enVentana(r.ejecutada_en, corteMs))
        .sort((a, b) => b.ejecutada_en.localeCompare(a.ejecutada_en));

    const capturas7d = capturas.filter(f => enVentana(f.recibida_en, corteMs));

    const portales = new Set<string>(['infojobs']);
    for (const r of ingestas7d) portales.add(normalizarNombrePortal(r.portal) ?? 'csv');
    for (const f of capturas7d) portales.add(normalizarPortal(f.oferta));

    const ordenados = [...portales].sort((a, b) =>
        a === 'infojobs' ? -1 : b === 'infojobs' ? 1 : a.localeCompare(b),
    );

    return ordenados.map((portal) => {
        const delPortal = ingestas7d.filter(r => (normalizarNombrePortal(r.portal) ?? 'csv') === portal);
        const capturasPortal = capturas7d.filter(f => normalizarPortal(f.oferta) === portal);

        const pendientes = capturasPortal.filter(f => f.puntuada_en === null).length;
        const decisiones = { postular: 0, aclarar: 0, descartar: 0 };
        for (const fila of capturasPortal) {
            decisiones[decidirOferta(fila.oferta).accion]++;
        }

        const ultimo = delPortal[0] ?? null;
        const correctas = delPortal.filter(r => r.estado === 'ok');
        const ultimaCorrecta = correctas[0] ?? null;
        const ultimoFallo = delPortal.find(r => r.estado === 'fallo') ?? null;

        const ultimoScraper = delPortal.find(r => r.origen === 'scraper') ?? null;
        const estadoScraper: EstadoScraper = !ultimoScraper
            ? 'sin_datos_scraper'
            : ultimoScraper.estado === 'fallo'
                ? 'fallo'
                : 'ejecutado';

        let estado: EstadoCaptacion;
        let recibidas: number | null = null;
        let nuevas: number | null = null;
        let duplicadas: number | null = null;
        let descartadasPrefiltro: number | null = null;

        if (!delPortal.length && !capturasPortal.length) {
            estado = 'no_se_ejecuto';
        } else if (!delPortal.length) {
            estado = 'sin_datos_origen';
            nuevas = capturasPortal.length;
        } else if (ultimo?.estado === 'fallo') {
            estado = 'fallo';
            if (correctas.length) {
                recibidas = sumar(correctas.map(r => r.recibidas));
                nuevas = sumar(correctas.map(r => r.nuevas));
                duplicadas = sumar(correctas.map(r => r.duplicadas));
                descartadasPrefiltro = sumar(correctas.map(r => r.descartadas_prefiltro));
            }
        } else {
            recibidas = sumar(correctas.map(r => r.recibidas));
            nuevas = sumar(correctas.map(r => r.nuevas));
            duplicadas = sumar(correctas.map(r => r.duplicadas));
            descartadasPrefiltro = sumar(correctas.map(r => r.descartadas_prefiltro));
            estado = (nuevas ?? 0) > 0 || capturasPortal.length > 0 ? 'con_novedades' : 'sin_novedades';
        }

        return {
            portal,
            etiqueta: etiquetaPortal(portal),
            estado,
            estadoScraper,
            tipoUltimaCorrecta: ultimaCorrecta?.origen ?? null,
            ultimaCorrectaEn: ultimaCorrecta?.ejecutada_en ?? null,
            ultimoFalloEn: ultimoFallo?.ejecutada_en ?? null,
            errorUltimoFallo: ultimoFallo?.error_resumen ?? null,
            recibidas,
            nuevas,
            duplicadas,
            descartadasPrefiltro,
            pendientes,
            decisiones,
        };
    });
}
