import { ExternalLink } from 'lucide-react';
import type { Offer } from '../types/offer';
import { etiquetaModalidad } from '../utils/ofertasMetricas';

interface KanbanBoardProps {
    ofertas: Offer[];
    onCambiarEstado: (id: number, nuevoEstado: Offer['estado_candidatura']) => void | Promise<void>;
}

interface ColumnaConfig {
    id: string;
    titulo: string;
    filtro: (o: Offer) => boolean;
}

const COLUMNAS: readonly ColumnaConfig[] = [
    { id: 'sin_postular', titulo: 'Sin postular', filtro: (o) => !o.estado_candidatura },
    { id: 'enviada', titulo: 'Enviadas', filtro: (o) => o.estado_candidatura === 'enviada' },
    {
        id: 'proceso',
        titulo: 'Respuesta / Entrevista',
        filtro: (o) => o.estado_candidatura === 'respuesta' || o.estado_candidatura === 'entrevista',
    },
    { id: 'oferta', titulo: 'Oferta recibida', filtro: (o) => o.estado_candidatura === 'oferta' },
];

function clasesScore(score: number): string {
    if (score >= 75) return 'bg-score-high-bg text-score-high-ink border-score-high-border';
    if (score >= 60) return 'bg-score-mid-bg text-score-mid-ink border-score-mid-border';
    return 'bg-score-low-bg text-score-low-ink border-score-low-border';
}

export function KanbanBoard({ ofertas, onCambiarEstado }: KanbanBoardProps) {
    return (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3">
            {COLUMNAS.map((col) => {
                const items = ofertas.filter(col.filtro);
                return (
                    <section
                        key={col.id}
                        aria-label={col.titulo}
                        className="rounded-md border border-border bg-surface-subtle flex flex-col min-h-[380px]"
                    >
                        <header className="flex items-center justify-between px-3 py-2.5 border-b border-border bg-surface rounded-t-md">
                            <h2 className="text-xs font-semibold text-ink">{col.titulo}</h2>
                            <span className="text-xs font-mono text-ink-muted tabular-nums">
                                {items.length}
                            </span>
                        </header>

                        <div className="p-2.5 space-y-2 overflow-y-auto max-h-[680px]">
                            {items.length === 0 ? (
                                <p className="text-center py-8 text-xs text-ink-muted">
                                    Sin ofertas en esta fase
                                </p>
                            ) : (
                                items.map((oferta) => (
                                    <article
                                        key={oferta.id}
                                        className="rounded-md border border-border bg-surface p-3 space-y-2"
                                    >
                                        <div className="flex items-start justify-between gap-2">
                                            <h3 className="text-xs font-medium text-ink leading-snug line-clamp-2">
                                                {oferta.titulo_puesto}
                                            </h3>
                                            <span
                                                className={`shrink-0 px-1.5 py-0.5 rounded-sm border font-mono text-xs font-semibold tabular-nums ${clasesScore(oferta.score)}`}
                                            >
                                                {oferta.score}
                                            </span>
                                        </div>

                                        <div className="flex items-center justify-between gap-2 text-xs text-ink-secondary">
                                            <span className="truncate">{oferta.empresa}</span>
                                            <span className="shrink-0 text-ink-muted">
                                                {etiquetaModalidad(oferta.modalidad)}
                                            </span>
                                        </div>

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
                                                className="min-h-9 md:min-h-7 px-2 rounded-sm border border-border-strong bg-surface text-xs text-ink"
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
                                                    className="inline-flex items-center gap-1 text-xs font-medium text-accent hover:text-accent-hover"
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
