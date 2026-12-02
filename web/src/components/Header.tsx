import { useRef, useState } from 'react';
import {
    Download,
    ExternalLink,
    Info,
    LayoutGrid,
    List,
    LogIn,
    LogOut,
    RefreshCw,
    Upload,
} from 'lucide-react';
import { DIAS_VENTANA_PUBLICA } from '../utils/vistaPublica';
import type { ResumenCabecera } from '../utils/ofertasMetricas';

const REPO_URL = 'https://github.com/antonio-capel-dev/JobScore-Dashboard';

interface HeaderProps {
    resumen: ResumenCabecera;
    arrancandoServidor: boolean;
    puedeEditar: boolean;
    emailUsuario: string | null;
    verHistorico: boolean;
    ofertasHistoricas: number;
    onToggleHistorico: () => void;
    vistaActual: 'lista' | 'kanban';
    onCambiarVista: (vista: 'lista' | 'kanban') => void;
    puedeExportar: boolean;
    onExportarCsv: () => void;
    subiendoCsv: boolean;
    onSubirArchivo: (e: React.ChangeEvent<HTMLInputElement>) => void;
    cargando: boolean;
    onRecargar: () => void;
    onAbrirLogin: () => void;
    onCerrarSesion: () => void;
}

export function Header({
    resumen,
    arrancandoServidor,
    puedeEditar,
    emailUsuario,
    verHistorico,
    ofertasHistoricas,
    onToggleHistorico,
    vistaActual,
    onCambiarVista,
    puedeExportar,
    onExportarCsv,
    subiendoCsv,
    onSubirArchivo,
    cargando,
    onRecargar,
    onAbrirLogin,
    onCerrarSesion,
}: HeaderProps) {
    const [mostrarPipeline, setMostrarPipeline] = useState(false);
    const fileInputRef = useRef<HTMLInputElement>(null);

    const lineaDatosVivos = arrancandoServidor
        ? 'Despertando el servidor en Render…'
        : [
              resumen.ultimaActualizacion ? `Actualizado el ${resumen.ultimaActualizacion}` : null,
              `${resumen.totalActivas} ${resumen.totalActivas === 1 ? 'oferta activa' : 'ofertas activas'}`,
              resumen.totalFuentes > 0
                  ? `${resumen.totalFuentes} ${resumen.totalFuentes === 1 ? 'fuente' : 'fuentes'}`
                  : null,
          ]
              .filter(Boolean)
              .join(' · ');

    return (
        <header className="border-b border-border bg-surface">
            <div className="max-w-[1400px] mx-auto px-4 sm:px-6 py-4 space-y-2.5">
                <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                    <div className="space-y-1 min-w-0">
                        <div className="flex items-baseline gap-2.5 flex-wrap">
                            <h1 className="text-lg font-semibold tracking-tight text-ink">
                                Antonio Capel
                            </h1>
                            <span className="text-xs font-mono text-ink-muted">
                                JobScore
                            </span>
                        </div>
                        <p className="text-sm text-ink-secondary max-w-2xl leading-snug">
                            Ofertas de IA, datos y Python en España, filtradas por reglas y puntuadas cada día con un LLM sobre mi perfil junior.
                        </p>
                    </div>

                    <nav
                        aria-label="Acciones principales"
                        className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs font-medium text-ink-secondary shrink-0"
                    >
                        {puedeEditar && (
                            <>
                                <input
                                    type="file"
                                    accept=".csv"
                                    ref={fileInputRef}
                                    onChange={onSubirArchivo}
                                    className="hidden"
                                />
                                <button
                                    type="button"
                                    onClick={() => fileInputRef.current?.click()}
                                    disabled={subiendoCsv}
                                    className="inline-flex items-center gap-1.5 min-h-10 md:min-h-8 px-2.5 rounded-md bg-accent text-surface hover:bg-accent-hover transition-colors disabled:opacity-50"
                                >
                                    <Upload className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                                    <span>{subiendoCsv ? 'Procesando…' : 'Subir CSV'}</span>
                                </button>

                                <div
                                    role="group"
                                    aria-label="Tipo de vista"
                                    className="inline-flex rounded-md border border-border bg-surface-subtle p-0.5"
                                >
                                    <button
                                        type="button"
                                        onClick={() => onCambiarVista('lista')}
                                        aria-pressed={vistaActual === 'lista'}
                                        className={`inline-flex items-center gap-1 min-h-9 md:min-h-7 px-2.5 rounded-sm transition-colors ${
                                            vistaActual === 'lista'
                                                ? 'bg-surface text-ink font-medium border border-border'
                                                : 'text-ink-secondary hover:text-ink'
                                        }`}
                                    >
                                        <List className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                                        <span>Tabla</span>
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => onCambiarVista('kanban')}
                                        aria-pressed={vistaActual === 'kanban'}
                                        className={`inline-flex items-center gap-1 min-h-9 md:min-h-7 px-2.5 rounded-sm transition-colors ${
                                            vistaActual === 'kanban'
                                                ? 'bg-surface text-ink font-medium border border-border'
                                                : 'text-ink-secondary hover:text-ink'
                                        }`}
                                    >
                                        <LayoutGrid className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                                        <span>Kanban</span>
                                    </button>
                                </div>

                                <button
                                    type="button"
                                    onClick={onRecargar}
                                    disabled={cargando}
                                    className="inline-flex items-center gap-1.5 min-h-10 md:min-h-8 px-2 text-ink-secondary hover:text-ink transition-colors disabled:opacity-50"
                                >
                                    <RefreshCw
                                        className={`w-3.5 h-3.5 ${cargando ? 'animate-spin' : ''}`}
                                        strokeWidth={1.75}
                                        aria-hidden="true"
                                    />
                                    <span>Sincronizar</span>
                                </button>
                            </>
                        )}

                        <a
                            href={REPO_URL}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 min-h-10 md:min-h-8 px-1.5 hover:text-accent transition-colors"
                        >
                            <span>GitHub</span>
                            <ExternalLink className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                        </a>

                        <button
                            type="button"
                            onClick={() => setMostrarPipeline((v) => !v)}
                            aria-expanded={mostrarPipeline}
                            aria-controls="panel-como-funciona"
                            className={`inline-flex items-center gap-1 min-h-10 md:min-h-8 px-1.5 transition-colors ${
                                mostrarPipeline ? 'text-accent' : 'hover:text-ink'
                            }`}
                        >
                            <Info className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                            <span>Cómo funciona</span>
                        </button>

                        <button
                            type="button"
                            onClick={onExportarCsv}
                            disabled={!puedeExportar}
                            className="inline-flex items-center gap-1 min-h-10 md:min-h-8 px-1.5 hover:text-ink transition-colors disabled:opacity-40"
                        >
                            <Download className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                            <span>Exportar CSV</span>
                        </button>

                        <span className="hidden sm:inline-block h-4 w-px bg-border" aria-hidden="true" />

                        {puedeEditar ? (
                            <div className="inline-flex items-center gap-2.5">
                                {emailUsuario && (
                                    <span className="text-ink-muted hidden sm:inline truncate max-w-[180px]">
                                        {emailUsuario}
                                    </span>
                                )}
                                <button
                                    type="button"
                                    onClick={onCerrarSesion}
                                    className="inline-flex items-center gap-1 min-h-10 md:min-h-8 px-2.5 rounded-md border border-border text-ink-secondary hover:text-danger-ink hover:border-danger-border transition-colors"
                                >
                                    <LogOut className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                                    <span>Salir</span>
                                </button>
                            </div>
                        ) : (
                            <button
                                type="button"
                                onClick={onAbrirLogin}
                                className="inline-flex items-center gap-1.5 min-h-10 md:min-h-8 px-2.5 rounded-md border border-border-strong text-ink hover:border-ink transition-colors"
                            >
                                <LogIn className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                                <span>Iniciar sesión</span>
                            </button>
                        )}
                    </nav>
                </div>

                {/* Línea de datos vivos + control de ventana histórica */}
                <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-xs text-ink-muted tabular-nums">
                    <p>{lineaDatosVivos}</p>

                    {!puedeEditar && ofertasHistoricas > 0 && (
                        <div className="flex items-center gap-2">
                            <span>
                                {verHistorico
                                    ? 'Mostrando histórico completo'
                                    : `Últimos ${DIAS_VENTANA_PUBLICA} días`}
                            </span>
                            <span aria-hidden="true">·</span>
                            <button
                                type="button"
                                onClick={onToggleHistorico}
                                className="text-accent hover:text-accent-hover font-medium underline underline-offset-2"
                            >
                                {verHistorico
                                    ? `Ver solo ${DIAS_VENTANA_PUBLICA} d`
                                    : `Ver histórico (+${ofertasHistoricas})`}
                            </button>
                        </div>
                    )}
                </div>
            </div>

            {/* Cómo funciona: línea mínima del pipeline sin tarjetas ni iconos */}
            {mostrarPipeline && (
                <div
                    id="panel-como-funciona"
                    className="border-t border-border bg-surface-subtle"
                >
                    <div className="max-w-[1400px] mx-auto px-4 sm:px-6 py-3 space-y-1.5 text-xs">
                        <p className="font-mono text-ink font-medium tracking-tight overflow-x-auto whitespace-nowrap">
                            Scraping diario → Filtro por reglas → Puntuación con LLM → Supabase → Este panel
                        </p>
                        <p className="text-ink-secondary">
                            Cada mañana se ingestan ofertas de varios portales, se descartan las inviables antes de llamar al modelo y se guardan las de puntuación 45 o superior. En esta vista pública solo se muestra el catálogo y el encaje técnico; el estado de candidatura, las notas, la brecha y la recomendación son privados.
                        </p>
                    </div>
                </div>
            )}
        </header>
    );
}
