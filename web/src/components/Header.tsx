import { useRef, useState } from 'react';
import {
    Download,
    ExternalLink,
    Globe,
    Info,
    Layers,
    LayoutGrid,
    List,
    LogIn,
    LogOut,
    MessageSquarePlus,
    Moon,
    PenLine,
    RefreshCw,
    Sparkles,
    Sun,
    Upload,
    Plus,
} from 'lucide-react';
import { DIAS_VENTANA_PUBLICA } from '../utils/vistaPublica';
import type { ResumenCabecera } from '../utils/ofertasMetricas';
import type { Tema } from '../hooks/useTheme';

const REPO_URL = 'https://github.com/antonio-capel-dev/JobScore-Dashboard';

interface HeaderProps {
    tema: Tema;
    onAlternarTema: () => void;
    onAbrirFeedback: () => void;
    resumen: ResumenCabecera;
    arrancandoServidor: boolean;
    puedeEditar: boolean;
    emailUsuario: string | null;
    verHistorico: boolean;
    ofertasHistoricas: number;
    onToggleHistorico: () => void;
    filtroTopActivo: boolean;
    onToggleFiltroTop: () => void;
    filtroRemotoActivo: boolean;
    onToggleFiltroRemoto: () => void;
    vistaActual: 'lista' | 'kanban' | 'candidaturas';
    onCambiarVista: (vista: 'lista' | 'kanban' | 'candidaturas') => void;
    puedeExportar: boolean;
    onExportarCsv: () => void;
    subiendoCsv: boolean;
    onSubirArchivo: (e: React.ChangeEvent<HTMLInputElement>) => void;
    onAnadirOferta: () => void;
    cargando: boolean;
    onRecargar: () => void;
    onAbrirLogin: () => void;
    onCerrarSesion: () => void;
}

export function Header({
    tema,
    onAlternarTema,
    onAbrirFeedback,
    resumen,
    arrancandoServidor,
    puedeEditar,
    emailUsuario,
    verHistorico,
    ofertasHistoricas,
    onToggleHistorico,
    filtroTopActivo,
    onToggleFiltroTop,
    filtroRemotoActivo,
    onToggleFiltroRemoto,
    vistaActual,
    onCambiarVista,
    puedeExportar,
    onExportarCsv,
    subiendoCsv,
    onSubirArchivo,
    onAnadirOferta,
    cargando,
    onRecargar,
    onAbrirLogin,
    onCerrarSesion,
}: HeaderProps) {
    const [mostrarPipeline, setMostrarPipeline] = useState(false);
    const fileInputRef = useRef<HTMLInputElement>(null);

    return (
        <header className="ambient-header border-b border-border">
            {/* Línea de espectro superior (2px): indigo -> sky -> esmeralda */}
            <div className="header-spectrum-bar w-full" aria-hidden="true" />

            <div className="max-w-[1400px] mx-auto px-4 sm:px-6 py-4 space-y-4">
                {/* Fila superior: identidad de marca elevada + barra de acciones */}
                <div className="flex flex-col gap-3.5 lg:flex-row lg:items-start lg:justify-between">
                    <div className="flex items-start gap-3.5 min-w-0">
                        <div
                            aria-hidden="true"
                            className="brand-monogram w-11 h-11 rounded-lg border border-accent-border text-ink font-mono text-sm font-semibold flex items-center justify-center shrink-0 mt-0.5 tracking-tight"
                        >
                            AC
                        </div>
                        <div className="space-y-1 min-w-0">
                            {/* Eyebrow en vivo estilo Stripe / Raycast */}
                            <div className="inline-flex items-center gap-2 px-2 py-0.5 rounded-sm border border-border-strong/80 bg-surface-subtle/90 text-xs font-mono tabular-nums">
                                <span
                                    className={`w-1.5 h-1.5 rounded-full bg-match ${arrancandoServidor ? 'animate-pulse' : ''}`}
                                    aria-hidden="true"
                                />
                                <span className="text-match-ink">
                                    {!puedeEditar
                                        ? 'Demo pública · datos ficticios'
                                        : arrancandoServidor
                                        ? 'Despertando API…'
                                        : resumen.ultimaActualizacion
                                          ? `Actualizado ${resumen.ultimaActualizacion}`
                                          : 'Pipeline en vivo'}
                                </span>
                                <span className="text-border-strong" aria-hidden="true">·</span>
                                <span className="text-ink-muted">AI &amp; Data Engineer</span>
                            </div>

                            <div className="flex items-baseline gap-2.5 flex-wrap">
                                <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-ink leading-tight">
                                    Antonio Capel
                                </h1>
                                <span className="brand-gradient-text font-mono text-sm sm:text-base font-semibold tracking-tight">
                                    JobScore
                                </span>
                            </div>

                            <p className="text-sm text-ink-secondary max-w-2xl leading-snug">
                                {puedeEditar?'Radar diario de ofertas de IA, datos y Python, filtradas por reglas y evaluadas con LLM sobre tu perfil.':'Demostración interactiva del pipeline ETL y del scoring de ofertas tecnológicas. Los ejemplos, las puntuaciones y las gráficas son ficticios; no muestran candidaturas reales.'}
                            </p>
                        </div>
                    </div>

                    <nav
                        aria-label="Acciones principales"
                        className="flex flex-wrap items-center gap-x-2 gap-y-2 text-xs font-medium text-ink-secondary shrink-0 lg:pt-1"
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

                                <button
                                    type="button"
                                    onClick={onAnadirOferta}
                                    title="Registrar una oferta encontrada fuera del radar"
                                    className="inline-flex items-center gap-1.5 h-10 md:h-8 px-3 rounded-md border border-border bg-surface text-ink hover:border-accent-border hover:text-accent-ink transition-colors"
                                >
                                    <Plus className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                                    <span>Añadir oferta</span>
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
                                                ? 'bg-surface-elevated text-ink font-medium border border-border-strong'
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
                                                ? 'bg-surface-elevated text-ink font-medium border border-border-strong'
                                                : 'text-ink-secondary hover:text-ink'
                                        }`}
                                    >
                                        <LayoutGrid className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                                        <span>Kanban ofertas</span>
                                    </button>
                                    <button type="button" onClick={() => onCambiarVista('candidaturas')}
                                        aria-pressed={vistaActual === 'candidaturas'}
                                        className={`inline-flex items-center gap-1 h-9 md:h-7 px-2.5 rounded-sm transition-colors ${vistaActual === 'candidaturas' ? 'bg-surface-elevated text-ink font-medium border border-border-strong' : 'text-ink-secondary hover:text-ink'}`}>
                                        <span>Mis candidaturas</span>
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

                        {/* Botón destacado para reportar feedback (estilo Vercel + Linear) */}
                        <button
                            type="button"
                            onClick={onAbrirFeedback}
                            title="Reportar feedback (atajo: Shift + F)"
                            className="inline-flex items-center gap-1.5 h-10 md:h-8 px-2.5 rounded-md border border-feedback-border bg-feedback-bg text-feedback-ink hover:border-feedback transition-colors"
                        >
                            <MessageSquarePlus className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                            <span>Feedback</span>
                        </button>

                        <a
                            href={REPO_URL}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 h-10 md:h-8 px-2 hover:text-ink transition-colors"
                        >
                            <span>GitHub</span>
                            <ExternalLink className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                        </a>

                        <button
                            type="button"
                            onClick={() => setMostrarPipeline((v) => !v)}
                            aria-expanded={mostrarPipeline}
                            aria-controls="panel-como-funciona"
                            className={`inline-flex items-center gap-1 h-10 md:h-8 px-2 transition-colors ${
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
                            className="inline-flex items-center gap-1 h-10 md:h-8 px-2 hover:text-ink transition-colors disabled:opacity-40"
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
                                    <span className="text-ink-muted hidden sm:inline truncate max-w-[170px]">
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
                                className="inline-flex items-center gap-1.5 h-10 md:h-8 px-3 rounded-md bg-accent hover:bg-accent-hover text-accent-on-solid transition-colors"
                            >
                                <LogIn className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                                <span>Acceso propietario</span>
                            </button>
                        )}
                    </nav>
                </div>

                {/* Franja bento compacta (4 señales reales con psicología del color) */}
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 tabular-nums">
                    {/* 1. Volumen activo + enlace histórico */}
                    <div className="rounded-md border border-border bg-surface-subtle/90 px-3 py-2 flex items-center justify-between gap-2">
                        <div className="min-w-0">
                            <span className="text-xs text-ink-muted block truncate">
                                {!puedeEditar?'Ejemplos de demo':verHistorico ? 'Catálogo total' : `Últimos ${DIAS_VENTANA_PUBLICA} d`}
                            </span>
                            <div className="flex items-baseline gap-1.5">
                                <span className="font-mono text-base font-semibold text-ink">
                                    {arrancandoServidor ? '—' : resumen.totalActivas}
                                </span>
                                <span className="hidden sm:inline text-xs text-ink-secondary truncate">
                                    {resumen.totalFuentes > 0 ? `${resumen.totalFuentes} fuentes` : 'ofertas'}
                                </span>
                            </div>
                        </div>
                        {!puedeEditar && ofertasHistoricas > 0 ? (
                            <button
                                type="button"
                                onClick={onToggleHistorico}
                                className="text-xs font-medium text-accent-ink hover:underline shrink-0"
                            >
                                {verHistorico ? 'Solo 30 d' : `+${ofertasHistoricas} hist.`}
                            </button>
                        ) : (
                            <Layers className="w-4 h-4 text-ink-muted shrink-0" strokeWidth={1.75} aria-hidden="true" />
                        )}
                    </div>

                    {/* 2. Top Match 75+ (esmeralda · clicable) */}
                    <button
                        type="button"
                        onClick={onToggleFiltroTop}
                        aria-pressed={filtroTopActivo}
                        className={`text-left rounded-md border px-3 py-2 flex items-center justify-between gap-2 transition-colors ${
                            filtroTopActivo
                                ? 'border-match bg-match-soft'
                                : 'border-match-border/70 bg-match-soft/45 hover:border-match'
                        }`}
                    >
                        <div className="min-w-0">
                            <span className="text-xs text-match-ink block">Encaje alto (75+)</span>
                            <div className="flex items-baseline gap-2">
                                <span className="font-mono text-base font-semibold text-match-ink">
                                    {arrancandoServidor ? '—' : resumen.encajeAlto}
                                </span>
                                <span className="text-xs text-ink-secondary truncate">
                                    {filtroTopActivo ? 'Filtro activo' : 'Clic para filtrar'}
                                </span>
                            </div>
                        </div>
                        <Sparkles className="w-4 h-4 text-match-ink shrink-0" strokeWidth={1.75} aria-hidden="true" />
                    </button>

                    {/* 3. Remoto (sky cyan · clicable) */}
                    <button
                        type="button"
                        onClick={onToggleFiltroRemoto}
                        aria-pressed={filtroRemotoActivo}
                        className={`hidden lg:flex text-left rounded-md border px-3 py-2 items-center justify-between gap-2 transition-colors ${
                            filtroRemotoActivo
                                ? 'border-sky bg-sky-soft'
                                : 'border-sky-border/70 bg-sky-soft/45 hover:border-sky'
                        }`}
                    >
                        <div className="min-w-0">
                            <span className="text-xs text-sky-ink block">100% Remoto</span>
                            <div className="flex items-baseline gap-2">
                                <span className="font-mono text-base font-semibold text-sky-ink">
                                    {arrancandoServidor ? '—' : resumen.remotas}
                                </span>
                                <span className="text-xs text-ink-secondary truncate">
                                    {filtroRemotoActivo ? 'Filtro activo' : 'España'}
                                </span>
                            </div>
                        </div>
                        <Globe className="w-4 h-4 text-sky-ink shrink-0" strokeWidth={1.75} aria-hidden="true" />
                    </button>

                    {/* 4. Pública: Skill #1 (indigo) · Privada: Tu seguimiento (ámbar cálido) */}
                    {puedeEditar ? (
                        <div className="hidden lg:flex rounded-md border border-feedback-border bg-feedback-bg px-3 py-2 items-center justify-between gap-2">
                            <div className="min-w-0">
                                <span className="text-xs text-feedback-ink block">Tu seguimiento</span>
                                <div className="flex items-baseline gap-2">
                                    <span className="font-mono text-base font-semibold text-feedback-ink">
                                        {resumen.postuladas}
                                    </span>
                                    <span className="text-xs text-ink-secondary truncate">
                                        {resumen.conFeedback} con feedback
                                    </span>
                                </div>
                            </div>
                            <PenLine className="w-4 h-4 text-feedback-ink shrink-0" strokeWidth={1.75} aria-hidden="true" />
                        </div>
                    ) : (
                        <div className="hidden lg:flex rounded-md border border-accent-border/70 bg-accent-soft/45 px-3 py-2 items-center justify-between gap-2">
                            <div className="min-w-0">
                                <span className="text-xs text-accent-ink block">Skill #1 en ofertas 60+</span>
                                <div className="flex items-baseline gap-2">
                                    <span className="font-mono text-base font-semibold text-ink truncate">
                                        {arrancandoServidor || !resumen.topSkill ? '—' : resumen.topSkill.tecnologia}
                                    </span>
                                    {resumen.topSkill && (
                                        <span className="text-xs text-ink-secondary shrink-0">
                                            {resumen.topSkill.cantidad} ofertas
                                        </span>
                                    )}
                                </div>
                            </div>
                            <span className="font-mono text-xs text-accent-ink shrink-0">#1</span>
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
                            Cada mañana se ingieren ofertas de varios portales y se descartan las inviables antes de llamar al modelo. El catálogo real, las valoraciones personales, las candidaturas y las notas solo están disponibles con sesión propietaria. La demo pública funciona con ejemplos ficticios.
                        </p>
                    </div>
                </div>
            )}
        </header>
    );
}
