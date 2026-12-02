import { useEffect, useRef, useState } from 'react';
import {
    Briefcase,
    Bug,
    Check,
    Copy,
    ExternalLink,
    Lightbulb,
    MessageSquarePlus,
    Palette,
    X,
} from 'lucide-react';
import type { Tema } from '../hooks/useTheme';

const REPO_ISSUES_URL = 'https://github.com/antonio-capel-dev/JobScore-Dashboard/issues/new';

type CategoriaFeedback = 'sugerencia' | 'bug' | 'diseno' | 'contacto';

interface FeedbackDialogProps {
    tema: Tema;
    puedeEditar: boolean;
    totalVisible: number;
    onClose: () => void;
}

const CATEGORIAS: ReadonlyArray<{
    id: CategoriaFeedback;
    etiqueta: string;
    labelGithub: string;
    icono: typeof Lightbulb;
}> = [
    { id: 'sugerencia', etiqueta: 'Sugerencia', labelGithub: 'enhancement', icono: Lightbulb },
    { id: 'diseno', etiqueta: 'Diseño / UX', labelGithub: 'ui', icono: Palette },
    { id: 'bug', etiqueta: 'Error / Score', labelGithub: 'bug', icono: Bug },
    { id: 'contacto', etiqueta: 'Oportunidad', labelGithub: 'feedback', icono: Briefcase },
];

const VALORACIONES = [1, 2, 3, 4, 5] as const;

export function FeedbackDialog({
    tema,
    puedeEditar,
    totalVisible,
    onClose,
}: FeedbackDialogProps) {
    const [categoria, setCategoria] = useState<CategoriaFeedback>('sugerencia');
    const [valoracion, setValoracion] = useState<number | null>(null);
    const [mensaje, setMensaje] = useState('');
    const [copiado, setCopiado] = useState(false);
    const [enviado, setEnviado] = useState(false);
    const textareaRef = useRef<HTMLTextAreaElement>(null);

    useEffect(() => {
        textareaRef.current?.focus();
        const onKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'Escape') onClose();
        };
        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
    }, [onClose]);

    const categoriaActual = CATEGORIAS.find((c) => c.id === categoria) ?? CATEGORIAS[0];
    const viewportTexto =
        typeof window !== 'undefined' ? `${window.innerWidth}×${window.innerHeight}` : 'desconocido';

    const construirCuerpoMarkdown = () => {
        const lineas = [
            `### ${categoriaActual.etiqueta}`,
            '',
            mensaje.trim() || '(Sin comentario adicional)',
            '',
            '---',
            '**Contexto capturado automáticamente:**',
            `- Valoración: ${valoracion ? `${valoracion}/5` : 'No indicada'}`,
            `- Vista: ${puedeEditar ? 'Privada (propietario)' : 'Pública'}`,
            `- Tema: ${tema === 'dark' ? 'Oscuro' : 'Claro'}`,
            `- Ofertas visibles: ${totalVisible}`,
            `- Viewport: ${viewportTexto}`,
            `- URL: ${typeof window !== 'undefined' ? window.location.href : ''}`,
        ];
        return lineas.join('\n');
    };

    const abrirEnGitHub = () => {
        const resumenTitulo = mensaje.trim().slice(0, 60) || `Feedback (${categoriaActual.etiqueta})`;
        const params = new URLSearchParams({
            title: `[Feedback · ${categoriaActual.etiqueta}] ${resumenTitulo}`,
            body: construirCuerpoMarkdown(),
            labels: `feedback,${categoriaActual.labelGithub}`,
        });
        window.open(`${REPO_ISSUES_URL}?${params.toString()}`, '_blank', 'noopener,noreferrer');
        setEnviado(true);
    };

    const copiarResumen = async () => {
        try {
            await navigator.clipboard.writeText(construirCuerpoMarkdown());
            setCopiado(true);
            window.setTimeout(() => setCopiado(false), 2500);
        } catch {
            // Fallback silencioso si el navegador bloquea el portapapeles
        }
    };

    const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
        if ((e.ctrlKey || e.metaKey) && e.key === 'Enter' && mensaje.trim()) {
            e.preventDefault();
            abrirEnGitHub();
        }
    };

    return (
        <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="feedback-dialog-title"
            className="fixed inset-0 bg-canvas/75 backdrop-blur-xs flex items-center justify-center p-4 z-50"
            onClick={(e) => {
                if (e.target === e.currentTarget) onClose();
            }}
        >
            <div className="bg-surface-elevated rounded-lg border border-feedback-border border-t-[3px] border-t-feedback p-5 sm:p-6 max-w-lg w-full space-y-4 relative">
                <button
                    type="button"
                    onClick={onClose}
                    aria-label="Cerrar ventana de feedback"
                    className="absolute top-3.5 right-3.5 w-9 h-9 rounded-md inline-flex items-center justify-center text-ink-muted hover:text-ink hover:bg-surface-hover transition-colors"
                >
                    <X className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                </button>

                <div className="flex items-start gap-3 pr-8">
                    <span className="w-9 h-9 rounded-md bg-feedback text-feedback-on-solid inline-flex items-center justify-center shrink-0">
                        <MessageSquarePlus className="w-4 h-4" strokeWidth={2} aria-hidden="true" />
                    </span>
                    <div className="space-y-0.5">
                        <h2 id="feedback-dialog-title" className="text-base font-semibold text-ink">
                            Reportar feedback
                        </h2>
                        <p className="text-xs text-ink-secondary">
                            Cuéntame qué mejorarías del diseño, si ves algún fallo en un score o si quieres contactar por una oportunidad.
                        </p>
                    </div>
                </div>

                {/* Categoría */}
                <div className="space-y-1.5">
                    <span className="block text-xs font-medium text-ink-secondary">Tipo de feedback</span>
                    <div role="group" aria-label="Tipo de feedback" className="grid grid-cols-2 gap-2">
                        {CATEGORIAS.map((item) => {
                            const Icono = item.icono;
                            const activa = categoria === item.id;
                            return (
                                <button
                                    key={item.id}
                                    type="button"
                                    onClick={() => setCategoria(item.id)}
                                    aria-pressed={activa}
                                    className={`h-9 px-2.5 rounded-md border text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors ${
                                        activa
                                            ? 'border-feedback bg-feedback-bg text-feedback-ink'
                                            : 'border-border bg-surface text-ink-secondary hover:text-ink hover:border-border-strong'
                                    }`}
                                >
                                    <Icono className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                                    <span className="truncate">{item.etiqueta}</span>
                                </button>
                            );
                        })}
                    </div>
                </div>

                {/* Valoración rápida 1-5 */}
                <div className="flex items-center justify-between gap-3">
                    <span className="text-xs font-medium text-ink-secondary">
                        Impresión general <span className="text-ink-muted font-normal">(opcional)</span>
                    </span>
                    <div role="group" aria-label="Valoración de 1 a 5" className="inline-flex items-center gap-1">
                        {VALORACIONES.map((n) => {
                            const activa = valoracion === n;
                            return (
                                <button
                                    key={n}
                                    type="button"
                                    onClick={() => setValoracion((actual) => (actual === n ? null : n))}
                                    aria-pressed={activa}
                                    aria-label={`Valorar con ${n} sobre 5`}
                                    className={`w-8 h-8 rounded-md border font-mono text-xs font-semibold tabular-nums transition-colors ${
                                        activa
                                            ? 'border-feedback bg-feedback text-feedback-on-solid'
                                            : 'border-border bg-surface text-ink-secondary hover:text-ink hover:border-border-strong'
                                    }`}
                                >
                                    {n}
                                </button>
                            );
                        })}
                    </div>
                </div>

                {/* Comentario */}
                <div className="space-y-1.5">
                    <label htmlFor="feedback-mensaje" className="block text-xs font-medium text-ink-secondary">
                        Tu comentario
                    </label>
                    <textarea
                        ref={textareaRef}
                        id="feedback-mensaje"
                        value={mensaje}
                        onChange={(e) => {
                            setMensaje(e.target.value);
                            setEnviado(false);
                        }}
                        onKeyDown={handleKeyDown}
                        rows={4}
                        placeholder="Ej.: Me gustaría poder filtrar por salario, o la oferta X tiene mal detectada la modalidad…"
                        className="w-full p-3 rounded-md border border-feedback-border bg-feedback-surface text-sm text-ink placeholder:text-ink-muted resize-y"
                    />
                </div>

                {/* Contexto técnico capturado estilo Vercel */}
                <p className="text-xs font-mono text-ink-muted bg-surface rounded-md border border-border px-3 py-2 tabular-nums">
                    Contexto adjunto: vista {puedeEditar ? 'privada' : 'pública'} · tema {tema} · {totalVisible} ofertas · {viewportTexto}
                </p>

                {enviado && (
                    <p role="status" className="text-xs text-match-ink inline-flex items-center gap-1.5">
                        <Check className="w-3.5 h-3.5" strokeWidth={2} aria-hidden="true" />
                        <span>Se abrió el borrador en GitHub Issues con todo el contexto listo para enviar.</span>
                    </p>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <button
                        type="button"
                        onClick={() => void copiarResumen()}
                        disabled={!mensaje.trim()}
                        className="inline-flex items-center gap-1.5 h-10 sm:h-9 px-3 rounded-md border border-border-strong bg-surface text-xs font-medium text-ink-secondary hover:text-ink transition-colors disabled:opacity-40"
                    >
                        {copiado ? (
                            <>
                                <Check className="w-3.5 h-3.5 text-match-ink" strokeWidth={2} aria-hidden="true" />
                                <span className="text-match-ink">Copiado</span>
                            </>
                        ) : (
                            <>
                                <Copy className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                                <span>Copiar texto</span>
                            </>
                        )}
                    </button>

                    <button
                        type="button"
                        onClick={abrirEnGitHub}
                        disabled={!mensaje.trim()}
                        className="inline-flex items-center gap-1.5 h-10 sm:h-9 px-4 rounded-md bg-feedback hover:bg-feedback-hover text-feedback-on-solid text-xs font-semibold transition-colors disabled:opacity-40"
                    >
                        <span>Enviar feedback en GitHub</span>
                        <ExternalLink className="w-3.5 h-3.5" strokeWidth={2} aria-hidden="true" />
                    </button>
                </div>
            </div>
        </div>
    );
}

export function FeedbackLauncher({
    abierto,
    onAbrir,
    onCerrar,
    tema,
    puedeEditar,
    totalVisible,
}: {
    abierto: boolean;
    onAbrir: () => void;
    onCerrar: () => void;
    tema: Tema;
    puedeEditar: boolean;
    totalVisible: number;
}) {
    useEffect(() => {
        const onKeyDown = (e: KeyboardEvent) => {
            const tag = (e.target as HTMLElement | null)?.tagName;
            if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
            if (e.shiftKey && e.key.toLowerCase() === 'f') {
                e.preventDefault();
                onAbrir();
            }
        };
        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
    }, [onAbrir]);

    return (
        <>
            <footer className="border-t border-border bg-surface/60 mt-4">
                <div className="max-w-[1400px] mx-auto px-4 sm:px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                    <p className="text-ink-secondary">
                        ¿Has visto un fallo en el scoring, una mejora de diseño o quieres dejar feedback del proyecto?
                    </p>
                    <button
                        type="button"
                        onClick={onAbrir}
                        className="inline-flex items-center justify-center gap-2 h-9 px-3.5 rounded-md border border-feedback-border bg-feedback-bg text-feedback-ink hover:border-feedback transition-colors font-medium shrink-0 self-start sm:self-auto"
                    >
                        <MessageSquarePlus className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                        <span>Reportar feedback</span>
                        <kbd className="hidden sm:inline font-mono text-xs px-1.5 py-0.5 rounded-sm border border-feedback-border/70 bg-surface text-ink-muted">
                            ⇧F
                        </kbd>
                    </button>
                </div>
            </footer>
            {abierto && (
                <FeedbackDialog
                    tema={tema}
                    puedeEditar={puedeEditar}
                    totalVisible={totalVisible}
                    onClose={onCerrar}
                />
            )}
        </>
    );
}

