import { ExternalLink, PenLine } from 'lucide-react';
import type { Offer } from '../types/offer';
import { etiquetaModalidad } from '../utils/ofertasMetricas';
import { AdzunaSource } from './AdzunaSource';
import { ScoreRing } from './ScoreRing';
import { formatearEstadoConAntiguedad } from '../utils/estadoCandidatura';

interface KanbanBoardProps {
    ofertas: Offer[];
    onCambiarEstado: (id: number, nuevoEstado: Offer['estado_candidatura']) => void | Promise<void>;
}

interface ColumnaConfig {
    id: string;
    titulo: string;
    punto: string;
    filtro: (o: Offer) => boolean;
}

const COLUMNAS: readonly ColumnaConfig[] = [
    { id: 'sin_postular', titulo: 'Sin postular', punto: 'bg-ink-muted', filtro: (o) => !o.estado_candidatura },
    { id: 'enviada', titulo: 'Enviadas', punto: 'bg-accent', filtro: (o) => o.estado_candidatura === 'enviada' },
    {
        id: 'proceso',
        titulo: 'Respuesta / Entrevista',
        punto: 'bg-feedback',
        filtro: (o) => o.estado_candidatura === 'respuesta' || o.estado_candidatura === 'entrevista',
    },
    { id: 'oferta', titulo: 'Oferta recibida', punto: 'bg-match', filtro: (o) => o.estado_candidatura === 'oferta' },
    { id: 'descartada', titulo: 'Descartadas', punto: 'bg-ink-muted', filtro: (o) => o.estado_candidatura === 'descartada' },
];

export function KanbanBoard({ ofertas, onCambiarEstado }: KanbanBoardProps) {
    return (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-5 gap-3">
            {COLUMNAS.map((col) => {
                const items = ofertas.filter(col.filtro);
                return (
                    <section
                        key={col.id}
                        aria-label={col.titulo}
                        className="rounded-lg border border-border bg-surface-subtle flex flex-col min-h-[380px]"
                    >
                        <header className="flex items-center justify-between px-3 py-2.5 border-b border-border bg-surface rounded-t-lg">
                            <div className="flex items-center gap-2">
                                <span className={`w-2 h-2 rounded-full ${col.punto}`} aria-hidden="true" />
                                <h2 className="text-xs font-semibold text-ink">{col.titulo}</h2>
                            </div>
                            <span className="text-xs font-mono text-ink-muted tabular-nums">
                                {items.length}
                            </span>
                        </header>

                        <div className="p-2.5 space-y-2.5 overflow-y-auto max-h-[680px]">
                            {items.length === 0 ? (
                                <p className="text-center py-8 text-xs text-ink-muted">
                                    Sin ofertas en esta fase
                                </p>
                            ) : (
                                items.map((oferta) => (
                                    <article
                                        key={oferta.id}
                                        className="rounded-md border border-border bg-surface p-3 space-y-2.5 hover:border-border-strong transition-colors"
                                    >
                                        <div className="flex items-start justify-between gap-2.5">
                                            <div className="min-w-0 space-y-0.5">
                                                <h3 className="text-xs font-medium text-ink leading-snug line-clamp-2">
                                                    {oferta.titulo_puesto}
                                                </h3>
                                                <p className="text-xs text-ink-secondary truncate">
                                                    {oferta.empresa} · {etiquetaModalidad(oferta.modalidad)}
                                                </p>
                                            </div>
                                            <ScoreRing score={oferta.score} size={36} />
                                        </div>

                                        <AdzunaSource oferta={oferta} />

                                        {oferta.estado_candidatura && (
                                            <p className="text-xs text-ink-muted tabular-nums">
                                                {formatearEstadoConAntiguedad(oferta.estado_candidatura, oferta.estado_actualizado_en)}
                                            </p>
                                        )}

                                        {/* Tu feedback propio destacado en ámbar */}
                                        {oferta.notas && oferta.notas.trim() && (
                                            <div className="rounded-sm border border-feedback-border bg-feedback-bg px-2.5 py-1.5 text-xs text-feedback-ink flex items-start gap-1.5">
                                                <PenLine className="w-3.5 h-3.5 shrink-0 mt-0.5" strokeWidth={1.75} aria-hidden="true" />
                                                <p className="line-clamp-2 leading-snug">{oferta.notas}</p>
                                            </div>
                                        )}

                                        {oferta.brecha_principal && (
                                            <p className="text-xs text-ink-secondary border-t border-border pt-2 line-clamp-2">
                                                <span className="font-medium text-ink">Brecha: </span>
                                                {oferta.brecha_principal}
                                            </p>
                                        )}

                                        <div className="pt-2 border-t border-border flex items-center justify-between gap-2">
                                            <select
                                                aria-label={`Cambiar fase de ${oferta.titulo_puesto}`}
                                                value={oferta.estado_candidatura ?? ''}
                                                onChange={(e) => {
                                                    const nuevo =
                                                        e.target.value === ''
                                                            ? null
                                                            : (e.target.value as Offer['estado_candidatura']);
                                                    void onCambiarEstado(oferta.id, nuevo);
                                                }}
                                                className="h-9 md:h-7 px-2 rounded-sm border border-border-strong bg-surface-subtle text-xs text-ink"
                                            >
                                                <option value="">Sin postular</option>
                                                <option value="enviada">Enviada</option>
                                                <option value="respuesta">Respuesta</option>
                                                <option value="entrevista">Entrevista</option>
                                                <option value="oferta">Oferta</option>
                                            </select>

                                            {oferta.url_oferta && (
                                                <a
                                                    href={oferta.url_oferta}
                                                    target="_blank"
                                                    rel="noopener noreferrer"
                                                    aria-label={`Abrir oferta ${oferta.titulo_puesto}`}
                                                    className="inline-flex items-center gap-1 text-xs font-medium text-accent-ink hover:underline"
                                                >
                                                    <span>Abrir</span>
                                                    <ExternalLink className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                                                </a>
                                            )}
                                        </div>
                                    </article>
                                ))
                            )}
                        </div>
                    </section>
                );
            })}
        </div>
    );
}
