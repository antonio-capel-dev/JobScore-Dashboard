import { useRef, useState } from 'react';
import {
    Download,
    ExternalLink,
    Info,
    LayoutGrid,
    List,
    LogIn,
    LogOut,
    Moon,
    RefreshCw,
    Sun,
    Upload,
} from 'lucide-react';
import { DIAS_VENTANA_PUBLICA } from '../utils/vistaPublica';
import type { ResumenCabecera } from '../utils/ofertasMetricas';
import type { Tema } from '../hooks/useTheme';

const REPO_URL = 'https://github.com/antonio-capel-dev/JobScore-Dashboard';

interface HeaderProps {
    tema: Tema;
    onAlternarTema: () => void;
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
    tema,
    onAlternarTema,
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

    return (
        <header className="ambient-header border-b border-border">
            <div className="max-w-[1400px] mx-auto px-4 sm:px-6 py-4 space-y-3">
                <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                    <div className="space-y-1 min-w-0">
                        <div className="flex items-center gap-2.5 flex-wrap">
                            <h1 className="text-lg font-semibold tracking-tight text-ink">
                                Antonio Capel
                            </h1>
                            <span className="h-3.5 w-px bg-border-strong" aria-hidden="true" />
                            <span className="text-xs font-mono text-accent-ink tracking-tight">
                                JobScore
                            </span>
                            <span className="hidden sm:inline text-xs font-mono text-ink-muted">
                                AI &amp; Data Engineer
                            </span>
                        </div>
                        <p className="text-sm text-ink-secondary max-w-2xl leading-snug">
                            Ofertas de IA, datos y Python en España, filtradas por reglas y puntuadas cada día con un LLM sobre mi perfil junior.
                        </p>
                    </div>

                    <nav
                        aria-label="Acciones principales"
                        className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5 text-xs font-medium text-ink-secondary shrink-0"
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
                                    className="inline-flex items-center gap-1.5 h-10 md:h-8 px-3 rounded-md bg-accent text-accent-on-solid hover:bg-accent-hover transition-colors disabled:opacity-50"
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
                                        className={`inline-flex items-center gap-1 h-9 md:h-7 px-2.5 rounded-sm transition-colors ${
                                            vistaActual === 'lista'
                                                ? 'bg-surface text-ink font-medium border border-border-strong'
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
                                        className={`inline-flex items-center gap-1 h-9 md:h-7 px-2.5 rounded-sm transition-colors ${
                                            vistaActual === 'kanban'
                                                ? 'bg-surface text-ink font-medium border border-border-strong'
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
                                    className="inline-flex items-center gap-1.5 h-10 md:h-8 px-2 text-ink-secondary hover:text-ink transition-colors disabled:opacity-50"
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
                            className="inline-flex items-center gap-1 h-10 md:h-8 px-1.5 hover:text-ink transition-colors"
                        >
                            <span>GitHub</span>
                            <ExternalLink className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                        </a>

                        <button
                            type="button"
                            onClick={() => setMostrarPipeline((v) => !v)}
                            aria-expanded={mostrarPipeline}
                            aria-controls="panel-como-funciona"
                            className={`inline-flex items-center gap-1 h-10 md:h-8 px-1.5 transition-colors ${
                                mostrarPipeline ? 'text-accent-ink' : 'hover:text-ink'
                            }`}
                        >
                            <Info className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                            <span>Cómo funciona</span>
                        </button>

                        <button
                            type="button"
                            onClick={onExportarCsv}
                            disabled={!puedeExportar}
                            className="inline-flex items-center gap-1 h-10 md:h-8 px-1.5 hover:text-ink transition-colors disabled:opacity-40"
                        >
                            <Download className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                            <span>Exportar CSV</span>
                        </button>

                        <span className="hidden sm:inline-block h-4 w-px bg-border" aria-hidden="true" />

                        <button
                            type="button"
                            onClick={onAlternarTema}
                            aria-label={tema === 'dark' ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'}
                            title={tema === 'dark' ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'}
                            className="inline-flex items-center justify-center w-10 h-10 md:w-8 md:h-8 rounded-md border border-border bg-surface-subtle text-ink-secondary hover:text-ink hover:border-border-strong transition-colors"
                        >
                            {tema === 'dark' ? (
                                <Sun className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                            ) : (
                                <Moon className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                            )}
                        </button>

                        {puedeEditar ? (
                            <div className="inline-flex items-center gap-2">
                                {emailUsuario && (
                                    <span className="text-ink-muted hidden sm:inline truncate max-w-[180px]">
                                        {emailUsuario}
                                    </span>
                                )}
                                <button
                                    type="button"
                                    onClick={onCerrarSesion}
                                    className="inline-flex items-center gap-1 h-10 md:h-8 px-2.5 rounded-md border border-border text-ink-secondary hover:text-danger-ink hover:border-danger-border transition-colors"
                                >
                                    <LogOut className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                                    <span>Salir</span>
                                </button>
                            </div>
                        ) : (
                            <button
                                type="button"
                                onClick={onAbrirLogin}
                                className="inline-flex items-center gap-1.5 h-10 md:h-8 px-2.5 rounded-md border border-border-strong bg-surface-subtle text-ink hover:bg-surface-hover transition-colors"
                            >
                                <LogIn className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                                <span>Iniciar sesión</span>
                            </button>
                        )}
                    </nav>
                </div>

                {/* Franja compacta de datos vivos con señal de pipeline activo */}
                <div className="pt-2.5 border-t border-border/80 flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 text-xs tabular-nums">
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-ink-secondary">
                        <span className="inline-flex items-center gap-2 text-ink">
                            <span
                                className={`w-2 h-2 rounded-full bg-accent ${arrancandoServidor ? 'animate-pulse' : ''}`}
                                aria-hidden="true"
                            />
                            <span className="font-medium">
                                {arrancandoServidor
                                    ? 'Despertando API en Render…'
                                    : resumen.ultimaActualizacion
                                      ? `Actualizado el ${resumen.ultimaActualizacion}`
                                      : 'Pipeline activo'}
                            </span>
                        </span>

                        {!arrancandoServidor && (
                            <>
                                <span className="text-border-strong" aria-hidden="true">·</span>
                                <span>
                                    <strong className="font-mono font-medium text-ink">{resumen.totalActivas}</strong>{' '}
                                    {resumen.totalActivas === 1 ? 'oferta activa' : 'ofertas activas'}
                                </span>
                                <span className="text-border-strong" aria-hidden="true">·</span>
                                <span>
                                    <strong className="font-mono font-medium text-accent-ink">{resumen.encajeAlto}</strong>{' '}
                                    con score 75+
                                </span>
                                <span className="hidden sm:inline text-border-strong" aria-hidden="true">·</span>
                                <span className="hidden sm:inline">
                                    <strong className="font-mono font-medium text-ink">{resumen.remotas}</strong>{' '}
                                    en remoto
                                </span>
                                {resumen.totalFuentes > 0 && (
                                    <>
                                        <span className="text-border-strong" aria-hidden="true">·</span>
                                        <span>
                                            <strong className="font-mono font-medium text-ink">{resumen.totalFuentes}</strong>{' '}
                                            {resumen.totalFuentes === 1 ? 'fuente' : 'fuentes'}
                                        </span>
                                    </>
                                )}
                            </>
                        )}
                    </div>

                    {!puedeEditar && ofertasHistoricas > 0 && (
                        <div className="flex items-center gap-2 text-ink-muted">
                            <span>
                                {verHistorico
                                    ? 'Histórico completo'
                                    : `Últimos ${DIAS_VENTANA_PUBLICA} días`}
                            </span>
                            <span className="text-border-strong" aria-hidden="true">·</span>
                            <button
                                type="button"
                                onClick={onToggleHistorico}
                                className="text-accent-ink hover:underline underline-offset-2 font-medium"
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
                        <p className="font-mono text-accent-ink font-medium tracking-tight overflow-x-auto whitespace-nowrap">
                            Scraping diario → Filtro por reglas → Puntuación con LLM → Supabase → Este panel
                        </p>
                        <p className="text-ink-secondary">
                            Cada mañana se ingestan ofertas de varios portales, se descartan las inviables antes de llamar al modelo y se publican las de puntuación 45 o superior. En la vista pública solo se muestra el catálogo y el encaje técnico; el estado de candidatura, las notas, la brecha y la recomendación son privados.
                        </p>
                    </div>
                </div>
            )}
        </header>
    );
}
