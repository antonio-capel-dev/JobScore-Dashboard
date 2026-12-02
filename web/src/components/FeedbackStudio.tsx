import { useEffect, useRef, useState } from 'react';
import {
    AlertTriangle,
    Check,
    PenLine,
    Plus,
    Sparkles,
} from 'lucide-react';
import type { Offer } from '../types/offer';
import { formatearFechaCorta } from '../utils/ofertasMetricas';

interface FeedbackStudioProps {
    oferta: Offer;
    enfocarEditor?: boolean;
    onCambiarEstado: (id: number, nuevoEstado: Offer['estado_candidatura']) => void | Promise<void>;
    onGuardarNotas: (id: number, notas: string) => void | Promise<void>;
}

const FASES: ReadonlyArray<{
    valor: Offer['estado_candidatura'];
    etiqueta: string;
    clasesActiva: string;
}> = [
    {
        valor: null,
        etiqueta: 'Sin postular',
        clasesActiva: 'bg-surface-elevated text-ink border-border-strong',
    },
    {
        valor: 'enviada',
        etiqueta: 'Enviada',
        clasesActiva: 'bg-accent-soft text-accent-ink border-accent-border',
    },
    {
        valor: 'respuesta',
        etiqueta: 'Respuesta',
        clasesActiva: 'bg-sky-soft text-sky-ink border-sky-border',
    },
    {
        valor: 'entrevista',
        etiqueta: 'Entrevista',
        clasesActiva: 'bg-feedback-bg text-feedback-ink border-feedback-border',
    },
    {
        valor: 'oferta',
        etiqueta: 'Oferta',
        clasesActiva: 'bg-match-soft text-match-ink border-match-border',
    },
    {
        valor: 'descartada',
        etiqueta: 'Descartada',
        clasesActiva: 'bg-surface-subtle text-ink-muted border-border-strong',
    },
];

const ATAJOS_FEEDBACK = [
    'CV enviado',
    'Contacté por LinkedIn',
    'Prueba técnica',
    'Entrevista agendada',
    'Buen encaje',
    'Descartada por mí',
] as const;

export function FeedbackStudio({
    oferta,
    enfocarEditor = false,
    onCambiarEstado,
    onGuardarNotas,
}: FeedbackStudioProps) {
    const [textoNotas, setTextoNotas] = useState(oferta.notas ?? '');
    const [guardando, setGuardando] = useState(false);
    const [estadoGuardado, setEstadoGuardado] = useState<'idle' | 'saved'>('idle');
    const textareaRef = useRef<HTMLTextAreaElement>(null);

    const hayCambiosSinGuardar = textoNotas !== (oferta.notas ?? '');

    useEffect(() => {
        if (enfocarEditor && textareaRef.current) {
            textareaRef.current.focus();
        }
    }, [enfocarEditor]);

    const handleGuardar = async () => {
        setGuardando(true);
        setEstadoGuardado('idle');
        try {
            await onGuardarNotas(oferta.id, textoNotas);
            setEstadoGuardado('saved');
        } finally {
            setGuardando(false);
        }
    };

    const insertarAtajo = (etiqueta: string) => {
        const sello = formatearFechaCorta(new Date().toISOString());
        const linea = `[${sello}] ${etiqueta}: `;
        setTextoNotas((prev) => (prev.trim() ? `${prev.trimEnd()}\n${linea}` : linea));
        setEstadoGuardado('idle');
        textareaRef.current?.focus();
    };

    const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
        if ((e.ctrlKey || e.metaKey) && e.key === 'Enter' && !guardando) {
            e.preventDefault();
            void handleGuardar();
        }
    };

    return (
        <div className="pt-3 border-t border-border space-y-3">
            {/* BLOQUE PROTAGONISTA: Tu Feedback y Seguimiento (ámbar cálido para llamar la atención) */}
            <section
                aria-label="Tu feedback y seguimiento"
                className="rounded-lg border border-feedback-border border-l-[3px] border-l-feedback bg-feedback-bg p-3.5 sm:p-4 space-y-3"
            >
                <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                        <span className="inline-flex items-center justify-center w-6 h-6 rounded-sm bg-feedback text-feedback-on-solid">
                            <PenLine className="w-3.5 h-3.5" strokeWidth={2} aria-hidden="true" />
                        </span>
                        <div>
                            <h3 className="text-xs font-semibold text-feedback-ink">
                                Tu feedback y seguimiento
                            </h3>
                            <p className="text-xs text-ink-secondary">
                                Anota impresiones, contactos, pruebas técnicas o motivos de descarte
                            </p>
                        </div>
                    </div>

                    <span className="text-xs font-mono tabular-nums">
                        {hayCambiosSinGuardar ? (
                            <span className="text-feedback-ink font-medium">Cambios sin guardar</span>
                        ) : estadoGuardado === 'saved' ? (
                            <span className="inline-flex items-center gap-1 text-match-ink font-medium">
                                <Check className="w-3.5 h-3.5" strokeWidth={2} aria-hidden="true" />
                                <span>Guardado en Supabase</span>
                            </span>
                        ) : oferta.notas ? (
                            <span className="text-ink-muted">Feedback registrado</span>
                        ) : (
                            <span className="text-ink-muted">Sin notas todavía</span>
                        )}
                    </span>
                </div>

                {/* Selector interactivo de fase en 1 clic */}
                <div className="space-y-1.5">
                    <span className="block text-xs font-medium text-ink-secondary">
                        Fase de la candidatura
                    </span>
                    <div
                        role="group"
                        aria-label="Cambiar fase de la candidatura"
                        className="flex flex-wrap gap-1.5"
                    >
                        {FASES.map((fase) => {
                            const activa = (oferta.estado_candidatura ?? null) === fase.valor;
                            return (
                                <button
                                    key={fase.etiqueta}
                                    type="button"
                                    onClick={() => void onCambiarEstado(oferta.id, fase.valor)}
                                    aria-pressed={activa}
                                    className={`h-9 sm:h-8 px-3 rounded-md border text-xs font-medium transition-colors ${
                                        activa
                                            ? fase.clasesActiva
                                            : 'border-border bg-surface text-ink-secondary hover:text-ink hover:border-border-strong'
                                    }`}
                                >
                                    {fase.etiqueta}
                                </button>
                            );
                        })}
                    </div>
                </div>

                {/* Atajos rápidos con fecha para escribir feedback en 2 segundos */}
                <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-xs text-ink-muted mr-1">Insertar rápido:</span>
                        {ATAJOS_FEEDBACK.map((atajo) => (
                            <button
                                key={atajo}
                                type="button"
                                onClick={() => insertarAtajo(atajo)}
                                className="inline-flex items-center gap-1 h-7 px-2 rounded-sm border border-feedback-border/70 bg-feedback-surface text-xs text-ink-secondary hover:text-feedback-ink hover:border-feedback transition-colors"
                            >
                                <Plus className="w-3 h-3" strokeWidth={2} aria-hidden="true" />
                                <span>{atajo}</span>
                            </button>
                        ))}
                    </div>

                    <label htmlFor={`notas-${oferta.id}`} className="sr-only">
                        Escribe tu feedback sobre esta oferta
                    </label>
                    <textarea
                        ref={textareaRef}
                        id={`notas-${oferta.id}`}
                        value={textoNotas}
                        onChange={(e) => {
                            setTextoNotas(e.target.value);
                            setEstadoGuardado('idle');
                        }}
                        onKeyDown={handleKeyDown}
                        rows={3}
                        placeholder="Escribe aquí tu feedback: sensaciones de la oferta, persona de RRHH, preguntas técnicas, salario comentado…"
                        className="w-full min-h-[92px] p-3 rounded-md border border-feedback-border bg-feedback-surface text-sm text-ink placeholder:text-ink-muted resize-y focus-visible:outline-feedback"
                    />

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                        <span className="text-xs text-ink-muted hidden sm:inline">
                            Atajo: <kbd className="font-mono px-1.5 py-0.5 rounded-sm border border-border bg-surface text-ink-secondary">Ctrl</kbd> +{' '}
                            <kbd className="font-mono px-1.5 py-0.5 rounded-sm border border-border bg-surface text-ink-secondary">Enter</kbd> para guardar
                        </span>
                        <button
                            type="button"
                            disabled={guardando || (!hayCambiosSinGuardar && estadoGuardado === 'saved')}
                            onClick={() => void handleGuardar()}
                            className="h-10 sm:h-8 px-4 rounded-md bg-feedback hover:bg-feedback-hover text-feedback-on-solid text-xs font-semibold transition-colors disabled:opacity-50 ml-auto"
                        >
                            {guardando ? 'Guardando…' : 'Guardar feedback'}
                        </button>
                    </div>
                </div>
            </section>

            {/* Análisis del LLM (Brecha y Recomendación) emparejados debajo */}
            {(oferta.brecha_principal || oferta.recomendacion) && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {oferta.brecha_principal && (
                        <div className="rounded-md border border-danger-border bg-danger-bg p-3 space-y-1">
                            <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-danger-ink">
                                <AlertTriangle className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                                <span>Brecha detectada por IA</span>
                            </p>
                            <p className="text-xs text-ink-secondary leading-relaxed">
                                {oferta.brecha_principal}
                            </p>
                        </div>
                    )}
                    {oferta.recomendacion && (
                        <div className="rounded-md border border-accent-border bg-accent-soft p-3 space-y-1">
                            <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-accent-ink">
                                <Sparkles className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                                <span>Recomendación IA</span>
                            </p>
                            <p className="text-xs text-ink-secondary leading-relaxed">
                                {oferta.recomendacion}
                            </p>
                        </div>
                    )}
                </div>
            )}
        </div>
    );
}
