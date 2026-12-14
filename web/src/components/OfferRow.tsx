import { useState } from 'react';
import { Check, ChevronDown, ChevronRight, ExternalLink, PenLine } from 'lucide-react';
import type { Offer } from '../types/offer';
import { puntuadaConPerfilAnterior } from '../utils/vistaPublica';
import {
    esOfertaNueva,
    etiquetaEstado,
    etiquetaModalidad,
    formatearFechaCompleta,
    formatearFechaRelativa,
} from '../utils/ofertasMetricas';
import { AdzunaSource } from './AdzunaSource';
import { ScoreRing } from './ScoreRing';
import { formatearEstadoConAntiguedad } from '../utils/estadoCandidatura';
import { FeedbackStudio } from './FeedbackStudio';
import { KitCandidatura } from './KitCandidatura';

interface OfferRowProps {
    oferta: Offer;
    editable: boolean;
    onCambiarEstado: (id: number, nuevoEstado: Offer['estado_candidatura']) => void | Promise<void>;
    onGuardarNotas: (id: number, notas: string) => void | Promise<void>;
}

const AVATAR_TONOS = [
    'bg-accent-soft text-accent-ink border-accent-border',
    'bg-match-soft text-match-ink border-match-border',
    'bg-sky-soft text-sky-ink border-sky-border',
    'bg-feedback-bg text-feedback-ink border-feedback-border',
] as const;

function tonoEmpresa(nombre: string): string {
    let hash = 0;
    for (let i = 0; i < nombre.length; i++) {
        hash = (hash * 31 + nombre.charCodeAt(i)) % AVATAR_TONOS.length;
    }
    return AVATAR_TONOS[Math.abs(hash) % AVATAR_TONOS.length];
}

function inicialEmpresa(nombre: string): string {
    const limpio = (nombre || '').trim();
    if (!limpio || limpio.toLowerCase() === 'no indicada' || limpio.toLowerCase() === 'confidencial') {
        return '·';
    }
    return limpio[0].toUpperCase();
}

function puntoModalidad(modalidad: string | null | undefined): string {
    switch ((modalidad || '').toLowerCase()) {
        case 'remoto':
            return 'bg-sky';
        case 'hibrido':
            return 'bg-accent';
        default:
            return 'bg-ink-muted';
    }
}

function badgeEstado(estado: Offer['estado_candidatura']): string {
    switch (estado) {
        case 'enviada':
            return 'bg-accent-soft text-accent-ink border-accent-border';
        case 'respuesta':
            return 'bg-sky-soft text-sky-ink border-sky-border';
        case 'entrevista':
            return 'bg-feedback-bg text-feedback-ink border-feedback-border';
        case 'oferta':
            return 'bg-match-soft text-match-ink border-match-border';
        case 'descartada':
            return 'bg-surface-subtle text-ink-muted border-border line-through';
        default:
            return 'bg-surface-subtle text-ink-secondary border-border';
    }
}

export function OfferRow({ oferta, editable, onCambiarEstado, onGuardarNotas }: OfferRowProps) {
    const [expandido, setExpandido] = useState(false);
    const [enfocarFeedback, setEnfocarFeedback] = useState(false);

    const coincidentesNorm = new Set(
        (oferta.tecnologias_coincidentes ?? []).map((t) => t.trim().toLowerCase()),
    );

    const stackAMostrar = (() => {
        const vistas = new Set<string>();
        const lista: Array<{ nombre: string; coincide: boolean }> = [];
        for (const raw of [...(oferta.tecnologias_coincidentes ?? []), ...(oferta.stack_tecnologico ?? [])]) {
            const limpia = raw.trim();
            if (!limpia) continue;
            const clave = limpia.toLowerCase();
            if (vistas.has(clave)) continue;
            vistas.add(clave);
            lista.push({ nombre: limpia, coincide: coincidentesNorm.has(clave) });
        }
        return lista;
    })();

    const previewStack = stackAMostrar.slice(0, 3);
    const nueva = esOfertaNueva(oferta.created_at);
    const perfilAnterior = puntuadaConPerfilAnterior(oferta);
    const modalidadTexto = etiquetaModalidad(oferta.modalidad);
    const fechaRelativa = formatearFechaRelativa(oferta.fecha_publicacion || oferta.fecha_scrape);
    const fechaExacta = formatearFechaCompleta(oferta.fecha_publicacion || oferta.fecha_scrape);
    const tieneNotas = Boolean(oferta.notas && oferta.notas.trim().length > 0);
    const panelId = `detalle-oferta-${oferta.id}`;

    const abrirDirectoAFeedback = () => {
        setExpandido(true);
        setEnfocarFeedback(true);
    };

    const toggleExpandido = () => {
        setEnfocarFeedback(false);
        setExpandido((v) => !v);
    };

    const gridCols = editable
        ? 'grid-cols-[48px_minmax(0,1fr)_auto] md:grid-cols-[58px_minmax(0,2.1fr)_minmax(0,1fr)_minmax(0,1.05fr)_76px_132px]'
        : 'grid-cols-[48px_minmax(0,1fr)_40px] md:grid-cols-[58px_minmax(0,2.1fr)_minmax(0,1fr)_minmax(0,1.05fr)_76px_44px]';

    return (
        <div
            className={`border-b border-border bg-surface transition-colors ${
                expandido ? 'border-l-[3px] border-l-accent bg-surface-elevated/40' : ''
            }`}
        >
            {/* Fila principal */}
            <div
                className={`grid ${gridCols} items-center gap-x-3 px-3 sm:px-4 py-3 hover:bg-surface-hover/85 transition-colors`}
            >
                {/* 1. Score como anillo radial SVG */}
                <div className="flex items-center">
                    <ScoreRing score={oferta.score} size={42} />
                </div>

                {/* 2. Puesto + chips inline de stack + preview de tu feedback (solo privada) */}
                <button
                    type="button"
                    onClick={toggleExpandido}
                    aria-expanded={expandido}
                    aria-controls={panelId}
                    className="text-left min-w-0 py-0.5 group focus-visible:rounded-sm"
                >
                    <div className="flex items-start gap-1.5 min-w-0">
                        {expandido ? (
                            <ChevronDown
                                className="w-4 h-4 text-accent-ink shrink-0 mt-0.5"
                                strokeWidth={1.75}
                                aria-hidden="true"
                            />
                        ) : (
                            <ChevronRight
                                className="w-4 h-4 text-ink-muted shrink-0 mt-0.5 group-hover:text-accent-ink transition-colors"
                                strokeWidth={1.75}
                                aria-hidden="true"
                            />
                        )}
                        <div className="min-w-0 flex-1 space-y-1">
                            <div className="flex items-center gap-2 min-w-0">
                                <span className="text-sm font-medium text-ink group-hover:text-accent-ink transition-colors line-clamp-2 md:line-clamp-none md:truncate min-w-0">
                                    {oferta.titulo_puesto}
                                </span>
                                {nueva && (
                                    <span className="text-xs font-mono px-1.5 rounded-sm border border-match-border bg-match-soft text-match-ink shrink-0">
                                        Nueva
                                    </span>
                                )}
                                {perfilAnterior && (
                                    <span
                                        className="text-xs text-ink-muted shrink-0"
                                        title="Puntuada con el perfil anterior (desarrollo web), antes del 20 nov 2026"
                                    >
                                        Perfil ant.
                                    </span>
                                )}
                                {editable && oferta.estado_candidatura && (
                                    <span
                                        className={`text-xs font-medium px-1.5 rounded-sm border shrink-0 ${badgeEstado(oferta.estado_candidatura)}`}
                                    >
                                        {formatearEstadoConAntiguedad(oferta.estado_candidatura, oferta.estado_actualizado_en) ?? etiquetaEstado(oferta.estado_candidatura)}
                                    </span>
                                )}
                            </div>

                            {/* Chips inline de stack en escritorio (escaneable sin expandir) */}
                            {previewStack.length > 0 && (
                                <div className="hidden md:flex items-center gap-1.5 flex-wrap">
                                    {previewStack.map((item) => (
                                        <span
                                            key={item.nombre}
                                            className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-sm text-xs leading-none border ${
                                                item.coincide
                                                    ? 'bg-match-soft/75 text-match-ink border-match-border/80'
                                                    : 'bg-surface-subtle text-ink-muted border-border'
                                            }`}
                                        >
                                            {item.nombre}
                                        </span>
                                    ))}
                                    {stackAMostrar.length > 3 && (
                                        <span className="text-xs font-mono text-ink-muted">
                                            +{stackAMostrar.length - 3}
                                        </span>
                                    )}
                                </div>
                            )}

                            {/* Vista previa de tu feedback propio en vista privada */}
                            {editable && tieneNotas && !expandido && (
                                <p className="hidden md:flex items-center gap-1.5 text-xs text-feedback-ink truncate">
                                    <PenLine className="w-3 h-3 shrink-0" strokeWidth={2} aria-hidden="true" />
                                    <span className="truncate">{oferta.notas}</span>
                                </p>
                            )}

                            {/* Segunda línea en móvil */}
                            <div className="md:hidden flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-ink-secondary tabular-nums">
                                <span className="font-medium truncate max-w-[140px]">{oferta.empresa}</span>
                                <span className="text-border-strong" aria-hidden="true">·</span>
                                <span className="inline-flex items-center gap-1">
                                    <span
                                        className={`w-1.5 h-1.5 rounded-full ${puntoModalidad(oferta.modalidad)}`}
                                        aria-hidden="true"
                                    />
                                    <span>{modalidadTexto}</span>
                                </span>
                                <span className="text-border-strong" aria-hidden="true">·</span>
                                <span className="font-mono text-ink-muted">{fechaRelativa}</span>
                            </div>
                        </div>
                    </div>
                </button>

                {/* 3. Empresa con monograma sutil (escritorio) */}
                <div className="hidden md:flex items-center gap-2 min-w-0" title={oferta.empresa}>
                    <span
                        aria-hidden="true"
                        className={`w-6 h-6 rounded-sm border font-mono text-xs font-medium inline-flex items-center justify-center shrink-0 ${tonoEmpresa(oferta.empresa)}`}
                    >
                        {inicialEmpresa(oferta.empresa)}
                    </span>
                    <span className="text-xs text-ink-secondary truncate">{oferta.empresa}</span>
                </div>

                {/* 4. Lugar y modalidad con indicador de color (escritorio) */}
                <div
                    className="hidden md:flex items-center gap-1.5 text-xs text-ink-secondary min-w-0"
                    title={`${oferta.ubicacion || ''} · ${modalidadTexto}`}
                >
                    <span
                        className={`w-1.5 h-1.5 rounded-full shrink-0 ${puntoModalidad(oferta.modalidad)}`}
                        aria-hidden="true"
                    />
                    <span className="truncate">
                        {oferta.ubicacion ? `${oferta.ubicacion} · ${modalidadTexto}` : modalidadTexto}
                    </span>
                </div>

                {/* 5. Publicada relativa (escritorio) */}
                <div
                    className="hidden md:block font-mono text-xs text-ink-muted tabular-nums text-right"
                    title={`Publicada el ${fechaExacta}`}
                >
                    {fechaRelativa}
                </div>

                {/* 6. Acciones: botón protagonista de Feedback en privada + abrir oferta */}
                <div className="flex items-center justify-end gap-1.5">
                    {editable && (
                        <button
                            type="button"
                            onClick={abrirDirectoAFeedback}
                            aria-label={`Escribir feedback para ${oferta.titulo_puesto}`}
                            className={`inline-flex items-center gap-1 h-9 md:h-8 px-2.5 rounded-md border text-xs font-medium transition-colors ${
                                tieneNotas
                                    ? 'bg-feedback text-feedback-on-solid border-feedback hover:bg-feedback-hover'
                                    : 'bg-feedback-bg text-feedback-ink border-feedback-border hover:border-feedback'
                            }`}
                        >
                            <PenLine className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                            <span className="hidden sm:inline">{tieneNotas ? 'Notas' : 'Feedback'}</span>
                        </button>
                    )}

                    {oferta.url_oferta && (
                        <a
                            href={oferta.url_oferta}
                            target="_blank"
                            rel="noopener noreferrer"
                            aria-label={`Abrir oferta ${oferta.titulo_puesto}`}
                            title="Abrir oferta original"
                            className="inline-flex items-center justify-center w-10 h-10 md:w-8 md:h-8 rounded-md text-ink-muted hover:text-accent-ink hover:bg-accent-soft transition-colors"
                        >
                            <ExternalLink className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                        </a>
                    )}
                </div>
                <AdzunaSource oferta={oferta} />
            </div>

            {/* Panel expandido */}
            {expandido && (
                <div
                    id={panelId}
                    className="border-t border-border bg-surface-subtle/90 px-4 py-4 md:pl-[74px] space-y-3.5"
                >
                    {stackAMostrar.length > 0 && (
                        <div className="space-y-1.5">
                            <p className="text-xs font-medium text-ink-secondary">
                                Stack detectado en la oferta
                            </p>
                            <div className="flex flex-wrap gap-1.5">
                                {stackAMostrar.map((item, idx) => (
                                    <span
                                        key={`${item.nombre}-${idx}`}
                                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-sm border text-xs ${
                                            item.coincide
                                                ? 'bg-match-soft text-match-ink border-match-border font-medium'
                                                : 'bg-surface text-ink-secondary border-border'
                                        }`}
                                    >
                                        {item.coincide && (
                                            <Check className="w-3 h-3" strokeWidth={2} aria-hidden="true" />
                                        )}
                                        <span>{item.nombre}</span>
                                    </span>
                                ))}
                            </div>
                        </div>
                    )}

                    <dl className="flex flex-wrap gap-x-5 gap-y-1.5 text-xs text-ink-secondary tabular-nums">
                        <div>
                            <dt className="inline text-ink-muted">Publicada: </dt>
                            <dd className="inline text-ink">{fechaExacta}</dd>
                        </div>
                        {oferta.fecha_scrape && (
                            <div>
                                <dt className="inline text-ink-muted">Extraída: </dt>
                                <dd className="inline text-ink">{formatearFechaCompleta(oferta.fecha_scrape)}</dd>
                            </div>
                        )}
                        {oferta.fuente && (
                            <div>
                                <dt className="inline text-ink-muted">Fuente: </dt>
                                <dd className="inline text-ink">{oferta.fuente}</dd>
                            </div>
                        )}
                        {oferta.experiencia_requerida && (
                            <div>
                                <dt className="inline text-ink-muted">Experiencia: </dt>
                                <dd className="inline text-ink">{oferta.experiencia_requerida}</dd>
                            </div>
                        )}
                        {oferta.nivel_ingles && oferta.nivel_ingles.toLowerCase() !== 'no especificado' && (
                            <div>
                                <dt className="inline text-ink-muted">Inglés: </dt>
                                <dd className="inline text-ink">{oferta.nivel_ingles}</dd>
                            </div>
                        )}
                        {(oferta.salario_min || oferta.salario_max) && (
                            <div>
                                <dt className="inline text-ink-muted">Salario: </dt>
                                <dd className="inline text-match-ink font-mono font-medium">
                                    {oferta.salario_min ? `${oferta.salario_min.toLocaleString('es-ES')} €` : ''}
                                    {oferta.salario_min && oferta.salario_max ? ' – ' : ''}
                                    {oferta.salario_max ? `${oferta.salario_max.toLocaleString('es-ES')} €` : ''}
                                </dd>
                            </div>
                        )}
                    </dl>

                    {editable && <KitCandidatura oferta={oferta} />}

                    {editable && (
                        <FeedbackStudio
                            oferta={oferta}
                            enfocarEditor={enfocarFeedback}
                            onCambiarEstado={onCambiarEstado}
                            onGuardarNotas={onGuardarNotas}
                        />
                    )}
                </div>
            )}
        </div>
    );
}
