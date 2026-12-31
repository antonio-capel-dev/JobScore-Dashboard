import { useState } from 'react';
import { RotateCcw, Search, SlidersHorizontal, X } from 'lucide-react';
import type {
    EstadoFiltro,
    ModalidadFiltro,
    OrdenOfertas,
    ScoreFiltro,
    ZonaFiltro,
} from '../hooks/useFiltrosOfertas';

interface FilterBarProps {
    busquedaTexto: string;
    onBusquedaChange: (valor: string) => void;
    modalidadSeleccionada: ModalidadFiltro;
    onModalidadChange: (valor: ModalidadFiltro) => void;
    zonaSeleccionada: ZonaFiltro;
    onZonaChange: (valor: ZonaFiltro) => void;
    scoreMinimo: ScoreFiltro;
    onScoreMinimoChange: (valor: ScoreFiltro) => void;
    fuenteSeleccionada: string;
    onFuenteChange: (valor: string) => void;
    fuentesDisponibles: string[];
    ordenEfectivo: OrdenOfertas;
    onOrdenChange: (valor: OrdenOfertas) => void;
    puedeEditar: boolean;
    estadoSeleccionado: EstadoFiltro;
    onEstadoChange: (valor: EstadoFiltro) => void;
    totalFiltradas: number;
    totalBase: number;
    conteoFiltrosActivos: number;
    hayFiltrosActivos: boolean;
    onRestablecer: () => void;
}

const MODALIDADES: ReadonlyArray<{ valor: ModalidadFiltro; etiqueta: string }> = [
    { valor: 'todas', etiqueta: 'Todas' },
    { valor: 'remoto', etiqueta: 'Remoto' },
    { valor: 'hibrido', etiqueta: 'Híbrido' },
    { valor: 'presencial', etiqueta: 'Presencial' },
];

const SCORES: ReadonlyArray<{ valor: ScoreFiltro; etiqueta: string }> = [
    { valor: 0, etiqueta: 'Todas' },
    { valor: 60, etiqueta: '60+' },
    { valor: 75, etiqueta: '75+' },
];

const CLASES_SELECT =
    'w-full md:w-auto h-10 md:h-8 px-2.5 rounded-md border border-border bg-surface text-xs text-ink hover:border-border-strong transition-colors cursor-pointer';

export function FilterBar({
    busquedaTexto,
    onBusquedaChange,
    modalidadSeleccionada,
    onModalidadChange,
    zonaSeleccionada,
    onZonaChange,
    scoreMinimo,
    onScoreMinimoChange,
    fuenteSeleccionada,
    onFuenteChange,
    fuentesDisponibles,
    ordenEfectivo,
    onOrdenChange,
    puedeEditar,
    estadoSeleccionado,
    onEstadoChange,
    totalFiltradas,
    totalBase,
    conteoFiltrosActivos,
    hayFiltrosActivos,
    onRestablecer,
}: FilterBarProps) {
    const [filtrosMovilAbiertos, setFiltrosMovilAbiertos] = useState(false);

    const textoResultados =
        totalFiltradas === totalBase
            ? `${totalFiltradas} ${totalFiltradas === 1 ? 'oferta' : 'ofertas'}`
            : `${totalFiltradas} de ${totalBase} ofertas`;

    const controlesSecundarios = (
        <>
            {/* Modalidad como control segmentado */}
            <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:gap-2">
                <span className="text-xs text-ink-muted md:sr-only">Modalidad</span>
                <div
                    role="group"
                    aria-label="Modalidad"
                    className="inline-flex items-center h-10 md:h-8 rounded-md border border-border bg-surface-subtle p-0.5 w-full sm:w-auto"
                >
                    {MODALIDADES.map((opcion) => {
                        const activa = modalidadSeleccionada === opcion.valor;
                        return (
                            <button
                                key={opcion.valor}
                                type="button"
                                onClick={() => onModalidadChange(opcion.valor)}
                                aria-pressed={activa}
                                className={`flex-1 sm:flex-none h-full px-2.5 text-xs rounded-sm transition-colors ${
                                    activa
                                        ? 'bg-surface text-ink font-medium border border-border-strong'
                                        : 'text-ink-secondary hover:text-ink border border-transparent'
                                }`}
                            >
                                {opcion.etiqueta}
                            </button>
                        );
                    })}
                </div>
            </div>

            {/* Score como opciones discretas */}
            <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:gap-2">
                <span className="text-xs text-ink-muted">Score</span>
                <div
                    role="group"
                    aria-label="Score mínimo"
                    className="inline-flex items-center h-10 md:h-8 rounded-md border border-border bg-surface-subtle p-0.5 w-full sm:w-auto"
                >
                    {SCORES.map((opcion) => {
                        const activa = scoreMinimo === opcion.valor;
                        return (
                            <button
                                key={opcion.valor}
                                type="button"
                                onClick={() => onScoreMinimoChange(opcion.valor)}
                                aria-pressed={activa}
                                className={`flex-1 sm:flex-none h-full px-2.5 text-xs font-mono tabular-nums rounded-sm transition-colors ${
                                    activa
                                        ? 'bg-surface text-ink font-medium border border-border-strong'
                                        : 'text-ink-secondary hover:text-ink border border-transparent'
                                }`}
                            >
                                {opcion.etiqueta}
                            </button>
                        );
                    })}
                </div>
            </div>

            {/* Zona */}
            <div className="flex flex-col gap-1 sm:flex-row sm:items-center">
                <label htmlFor="filtro-zona" className="text-xs text-ink-muted md:sr-only">
                    Zona
                </label>
                <select
                    id="filtro-zona"
                    aria-label="Zona"
                    value={zonaSeleccionada}
                    onChange={(e) => onZonaChange(e.target.value as ZonaFiltro)}
                    className={CLASES_SELECT}
                >
                    <option value="todas">Todas las zonas</option>
                    <option value="malaga">Solo Málaga</option>
                    <option value="remoto">Remoto fuera de Málaga</option>
                </select>
            </div>

            {/* Fuente */}
            <div className="flex flex-col gap-1 sm:flex-row sm:items-center">
                <label htmlFor="filtro-fuente" className="text-xs text-ink-muted md:sr-only">
                    Fuente
                </label>
                <select
                    id="filtro-fuente"
                    aria-label="Fuente"
                    value={fuenteSeleccionada}
                    onChange={(e) => onFuenteChange(e.target.value)}
                    className={CLASES_SELECT}
                >
                    <option value="todas">Todas las fuentes</option>
                    {fuentesDisponibles.map((fuente) => (
                        <option key={fuente} value={fuente}>
                            {fuente}
                        </option>
                    ))}
                </select>
            </div>

            {/* Fase (solo en vista privada) */}
            {puedeEditar && (
                <div className="flex flex-col gap-1 sm:flex-row sm:items-center">
                    <label htmlFor="filtro-fase" className="text-xs text-ink-muted md:sr-only">
                        Fase de candidatura
                    </label>
                    <select
                        id="filtro-fase"
                        aria-label="Fase de candidatura"
                        value={estadoSeleccionado}
                        onChange={(e) => onEstadoChange(e.target.value as EstadoFiltro)}
                        className={CLASES_SELECT}
                    >
                        <option value="todos">Todas las fases</option>
                        <option value="sin_postular">Sin postular</option>
                        <option value="enviada">Enviada</option>
                        <option value="respuesta">Con respuesta</option>
                        <option value="entrevista">En entrevista</option>
                        <option value="oferta">Oferta</option>
                        <option value="descartada">Descartada</option>
                    </select>
                </div>
            )}

            {/* Orden */}
            <div className="flex flex-col gap-1 sm:flex-row sm:items-center">
                <label htmlFor="filtro-orden" className="text-xs text-ink-muted md:sr-only">
                    Ordenar por
                </label>
                <select
                    id="filtro-orden"
                    aria-label="Ordenar por"
                    value={ordenEfectivo}
                    onChange={(e) => onOrdenChange(e.target.value as OrdenOfertas)}
                    className={CLASES_SELECT}
                >
                    <option value="malaga">Orden: Málaga primero</option>
                    <option value="score">Orden: mayor score</option>
                    <option value="recientes">Orden: más recientes</option>
                    <option value="antiguas">Orden: más antiguas</option>
                </select>
            </div>

            {hayFiltrosActivos && (
                <button
                    type="button"
                    onClick={onRestablecer}
                    className="inline-flex items-center justify-center gap-1 h-10 md:h-8 px-2 text-xs text-ink-secondary hover:text-ink transition-colors"
                >
                    <RotateCcw className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                    <span>Restablecer</span>
                </button>
            )}
        </>
    );

    return (
        <section
            aria-label="Filtros de ofertas"
            className="sticky top-0 z-20 border-b border-border bg-canvas/90 backdrop-blur-md"
        >
            <div className="max-w-[1400px] mx-auto px-4 sm:px-6 py-2.5 space-y-2.5">
                <div className="flex items-center gap-2 flex-wrap">
                    <div className="relative flex-1 min-w-[170px] md:max-w-xs">
                        <Search
                            className="w-3.5 h-3.5 text-ink-muted absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
                            strokeWidth={1.75}
                            aria-hidden="true"
                        />
                        <input
                            type="search"
                            aria-label="Buscar ofertas"
                            placeholder="Buscar puesto, empresa o stack…"
                            value={busquedaTexto}
                            onChange={(e) => onBusquedaChange(e.target.value)}
                            className="w-full h-10 md:h-8 pl-8 pr-8 rounded-md border border-border bg-surface text-xs text-ink placeholder:text-ink-muted hover:border-border-strong transition-colors"
                        />
                        {busquedaTexto && (
                            <button
                                type="button"
                                onClick={() => onBusquedaChange('')}
                                aria-label="Limpiar búsqueda"
                                className="absolute right-1 top-1/2 -translate-y-1/2 w-8 h-8 md:w-6 md:h-6 inline-flex items-center justify-center text-ink-muted hover:text-ink rounded-sm"
                            >
                                <X className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                            </button>
                        )}
                    </div>

                    <button
                        type="button"
                        onClick={() => setFiltrosMovilAbiertos((v) => !v)}
                        aria-expanded={filtrosMovilAbiertos}
                        aria-controls="filtros-movil"
                        className={`md:hidden inline-flex items-center gap-1.5 h-10 px-3 rounded-md border text-xs font-medium transition-colors ${
                            filtrosMovilAbiertos || conteoFiltrosActivos > 0
                                ? 'border-accent-border bg-accent-soft text-accent-ink'
                                : 'border-border bg-surface text-ink'
                        }`}
                    >
                        <SlidersHorizontal className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                        <span>Filtros</span>
                        {conteoFiltrosActivos > 0 && (
                            <span className="font-mono tabular-nums">({conteoFiltrosActivos})</span>
                        )}
                    </button>

                    <div className="hidden md:flex md:flex-wrap md:items-center md:gap-2 flex-1">
                        {controlesSecundarios}
                    </div>

                    <p
                        aria-live="polite"
                        className="text-xs font-mono text-ink-muted tabular-nums ml-auto shrink-0"
                    >
                        {textoResultados}
                    </p>
                </div>

                {filtrosMovilAbiertos && (
                    <div
                        id="filtros-movil"
                        className="md:hidden pt-2 border-t border-border grid grid-cols-1 gap-2.5"
                    >
                        {controlesSecundarios}
                    </div>
                )}
            </div>
        </section>
    );
}
