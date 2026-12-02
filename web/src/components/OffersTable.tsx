import { AlertCircle, RefreshCw } from 'lucide-react';
import type { Offer } from '../types/offer';
import { DIAS_VENTANA_PUBLICA } from '../utils/vistaPublica';
import { OfferRow } from './OfferRow';

interface OffersTableProps {
    ofertas: Offer[];
    totalBase: number;
    ofertasHistoricas: number;
    verHistorico: boolean;
    onVerHistorico: () => void;
    cargando: boolean;
    error: string | null;
    editable: boolean;
    onRecargar: () => void;
    onRestablecerFiltros: () => void;
    onCambiarEstado: (id: number, nuevoEstado: Offer['estado_candidatura']) => void | Promise<void>;
    onGuardarNotas: (id: number, notas: string) => void | Promise<void>;
}

function SkeletonRows() {
    return (
        <div role="status" aria-label="Cargando ofertas" className="divide-y divide-border">
            {Array.from({ length: 8 }).map((_, idx) => (
                <div
                    key={idx}
                    className="grid grid-cols-[56px_minmax(0,1fr)_40px] md:grid-cols-[68px_minmax(0,2fr)_minmax(0,1fr)_minmax(0,1.15fr)_86px_44px] items-center gap-x-3 px-3 sm:px-4 py-3 animate-pulse"
                >
                    <div className="h-5 w-10 rounded-sm bg-surface-subtle" />
                    <div className="space-y-1.5">
                        <div className="h-4 w-3/4 rounded-sm bg-surface-subtle" />
                        <div className="h-3 w-1/2 rounded-sm bg-surface-subtle md:hidden" />
                    </div>
                    <div className="hidden md:block h-3.5 w-2/3 rounded-sm bg-surface-subtle" />
                    <div className="hidden md:block h-3.5 w-3/4 rounded-sm bg-surface-subtle" />
                    <div className="hidden md:block h-3.5 w-12 ml-auto rounded-sm bg-surface-subtle" />
                    <div className="h-5 w-5 ml-auto rounded-sm bg-surface-subtle" />
                </div>
            ))}
        </div>
    );
}

export function OffersTable({
    ofertas,
    totalBase,
    ofertasHistoricas,
    verHistorico,
    onVerHistorico,
    cargando,
    error,
    editable,
    onRecargar,
    onRestablecerFiltros,
    onCambiarEstado,
    onGuardarNotas,
}: OffersTableProps) {
    if (error) {
        return (
            <div
                role="alert"
                className="rounded-md border border-danger-border bg-danger-bg px-5 py-6 text-center space-y-3"
            >
                <AlertCircle
                    className="w-5 h-5 text-danger-ink mx-auto"
                    strokeWidth={1.75}
                    aria-hidden="true"
                />
                <div className="space-y-1">
                    <h2 className="text-sm font-semibold text-danger-ink">
                        No se pudo conectar con la API
                    </h2>
                    <p className="text-xs text-danger-ink/90 max-w-md mx-auto">
                        {error}. La API corre en el plan gratuito de Render y puede tardar hasta un minuto en despertar tras estar inactiva.
                    </p>
                </div>
                <button
                    type="button"
                    onClick={onRecargar}
                    className="inline-flex items-center gap-1.5 min-h-10 md:min-h-8 px-3.5 rounded-md border border-danger-border bg-surface text-xs font-medium text-danger-ink hover:bg-danger-bg transition-colors"
                >
                    <RefreshCw className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                    <span>Reintentar conexión</span>
                </button>
            </div>
        );
    }

    return (
        <div className="rounded-md border border-border bg-surface overflow-hidden">
            {/* Cabecera de columnas en escritorio */}
            <div
                aria-hidden="true"
                className="hidden md:grid md:grid-cols-[68px_minmax(0,2fr)_minmax(0,1fr)_minmax(0,1.15fr)_86px_44px] items-center gap-x-3 px-4 py-2 border-b border-border bg-surface-subtle text-xs font-medium text-ink-secondary"
            >
                <span>Score</span>
                <span>Puesto</span>
                <span>Empresa</span>
                <span>Lugar y modalidad</span>
                <span className="text-right">Publicada</span>
                <span className="sr-only">Enlace</span>
            </div>

            {cargando ? (
                <SkeletonRows />
            ) : ofertas.length > 0 ? (
                <div>
                    {ofertas.map((oferta) => (
                        <OfferRow
                            key={oferta.id}
                            oferta={oferta}
                            editable={editable}
                            onCambiarEstado={onCambiarEstado}
                            onGuardarNotas={onGuardarNotas}
                        />
                    ))}
                </div>
            ) : totalBase === 0 ? (
                <div className="px-5 py-10 text-center space-y-2.5">
                    <h2 className="text-sm font-semibold text-ink">
                        {ofertasHistoricas > 0 && !verHistorico
                            ? `Sin ofertas publicadas en los últimos ${DIAS_VENTANA_PUBLICA} días`
                            : 'Todavía no hay ofertas registradas'}
                    </h2>
                    <p className="text-xs text-ink-secondary max-w-md mx-auto">
                        {editable
                            ? 'Usa «Subir CSV» en la cabecera para importar un lote nuevo o ejecuta el scraper diario.'
                            : 'El pipeline se ejecuta cada mañana y publica aquí las ofertas evaluadas.'}
                    </p>
                    {ofertasHistoricas > 0 && !verHistorico && (
                        <button
                            type="button"
                            onClick={onVerHistorico}
                            className="min-h-10 md:min-h-8 px-3.5 rounded-md bg-accent hover:bg-accent-hover text-surface text-xs font-medium transition-colors"
                        >
                            Ver histórico ({ofertasHistoricas})
                        </button>
                    )}
                </div>
            ) : (
                <div className="px-5 py-10 text-center space-y-2.5">
                    <h2 className="text-sm font-semibold text-ink">
                        Ninguna oferta coincide con los filtros actuales
                    </h2>
                    <p className="text-xs text-ink-secondary max-w-md mx-auto">
                        Prueba a ampliar el filtro de modalidad, bajar el umbral de score o limpiar la búsqueda.
                    </p>
                    <button
                        type="button"
                        onClick={onRestablecerFiltros}
                        className="min-h-10 md:min-h-8 px-3.5 rounded-md border border-border-strong bg-surface hover:bg-surface-subtle text-xs font-medium text-ink transition-colors"
                    >
                        Restablecer filtros
                    </button>
                </div>
            )}
        </div>
    );
}
