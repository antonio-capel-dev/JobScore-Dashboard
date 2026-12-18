import type { EstadoCaptacion, ResumenPortal7d } from '../api/offers';

const ETIQUETA_ESTADO: Record<EstadoCaptacion, string> = {
    fallo: 'Falló',
    no_se_ejecuto: 'No se ejecutó',
    sin_datos_origen: 'Sin datos del origen',
    sin_novedades: 'Sin novedades',
    con_novedades: 'Con novedades',
};

const ESTILO_ESTADO: Record<EstadoCaptacion, string> = {
    fallo: 'border-danger-border bg-danger-bg text-danger-ink',
    no_se_ejecuto: 'border-border-strong bg-surface-subtle text-ink-muted',
    sin_datos_origen: 'border-warn-border bg-warn-bg text-warn-ink',
    sin_novedades: 'border-warn-border bg-warn-bg text-warn-ink',
    con_novedades: 'border-match-border bg-match-soft text-match-ink',
};

function formatearFecha(iso: string | null): string {
    if (!iso) return 'Sin registro en 7 días';
    const fecha = new Date(iso);
    if (Number.isNaN(fecha.getTime())) return iso;
    return fecha.toLocaleString('es-ES', {
        day: '2-digit',
        month: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
    });
}

function cifra(valor: number | null): string {
    return valor === null ? '—' : String(valor);
}

function textoScraper(portal: ResumenPortal7d): string {
    if (portal.estadoScraper === 'ejecutado') return 'Scraper ejecutado';
    if (portal.estadoScraper === 'fallo') return 'Scraper falló';
    return 'Sin datos del scraper';
}

function TarjetaPortal({ portal }: { portal: ResumenPortal7d }) {
    const etiquetaCorrecta = portal.tipoUltimaCorrecta === 'scraper'
        ? 'Última ejecución correcta del scraper'
        : 'Última importación CSV correcta';

    return (
        <div className="rounded-md border border-border bg-surface-subtle px-3 py-2.5 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-semibold text-ink">{portal.etiqueta}</span>
                    <span className={`inline-flex items-center rounded-sm border px-1.5 py-0.5 text-[11px] font-medium ${ESTILO_ESTADO[portal.estado]}`}>
                        {ETIQUETA_ESTADO[portal.estado]}
                    </span>
                </div>
                <span className="text-[11px] text-ink-muted">{textoScraper(portal)}</span>
            </div>

            <div className="text-[11px] text-ink-secondary space-y-0.5">
                <p>
                    {etiquetaCorrecta}:{' '}
                    <span className="font-mono tabular-nums text-ink">{formatearFecha(portal.ultimaCorrectaEn)}</span>
                </p>
                {portal.estado === 'fallo' && (
                    <p className="text-danger-ink">
                        Último intento fallido ({formatearFecha(portal.ultimoFalloEn)}):{' '}
                        {portal.errorUltimoFallo || 'error sin detalle'}. Un fallo no equivale a 0 ofertas.
                    </p>
                )}
            </div>

            <dl className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-[11px]">
                <div>
                    <dt className="text-ink-muted">Recibidas</dt>
                    <dd className="font-mono tabular-nums text-xs font-semibold text-ink">{cifra(portal.recibidas)}</dd>
                </div>
                <div>
                    <dt className="text-ink-muted">Nuevas</dt>
                    <dd className="font-mono tabular-nums text-xs font-semibold text-ink">{cifra(portal.nuevas)}</dd>
                </div>
                <div>
                    <dt className="text-ink-muted">Duplicadas</dt>
                    <dd className="font-mono tabular-nums text-xs font-semibold text-ink">{cifra(portal.duplicadas)}</dd>
                </div>
                <div>
                    <dt className="text-ink-muted">Prefiltro</dt>
                    <dd className="font-mono tabular-nums text-xs font-semibold text-ink">{cifra(portal.descartadasPrefiltro)}</dd>
                </div>
                <div>
                    <dt className="text-ink-muted">Pendientes IA</dt>
                    <dd className={`font-mono tabular-nums text-xs font-semibold ${portal.pendientes > 0 ? 'text-warn-ink' : 'text-ink'}`}>
                        {portal.pendientes}
                    </dd>
                </div>
            </dl>

            <p className="text-[11px] text-ink-secondary font-mono tabular-nums">
                Nuevas evaluables · Postular {portal.decisiones.postular} · Aclarar {portal.decisiones.aclarar} · Descartar {portal.decisiones.descartar}
            </p>
        </div>
    );
}

export function CaptacionPortales({ portales }: { portales: ResumenPortal7d[] }) {
    if (!portales.length) return null;
    return (
        <div className="mt-3 pt-3 border-t border-border space-y-2" aria-label="Captación últimos 7 días por portal">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h3 className="text-xs font-semibold text-feedback-ink">Tu seguimiento · Captación (últimos 7 días)</h3>
                <span className="text-[11px] text-ink-muted">Importación separada del scraper externo</span>
            </div>
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-2.5">
                {portales.map((portal) => (
                    <TarjetaPortal key={portal.portal} portal={portal} />
                ))}
            </div>
        </div>
    );
}
