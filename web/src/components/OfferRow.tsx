import { useState } from 'react';
import { Check, ChevronDown, ChevronRight, ExternalLink, StickyNote } from 'lucide-react';
import type { Offer } from '../types/offer';
import { puntuadaConPerfilAnterior } from '../utils/vistaPublica';
import {
    esOfertaNueva,
    etiquetaEstado,
    etiquetaModalidad,
    formatearFechaCompleta,
    formatearFechaRelativa,
} from '../utils/ofertasMetricas';

interface OfferRowProps {
    oferta: Offer;
    editable: boolean;
    onCambiarEstado: (id: number, nuevoEstado: Offer['estado_candidatura']) => void | Promise<void>;
    onGuardarNotas: (id: number, notas: string) => void | Promise<void>;
}

function estilosScore(score: number) {
    if (score >= 75) {
        return {
            caja: 'bg-score-high-bg text-score-high-ink border-score-high-border',
            barra: 'bg-score-high-bar',
            etiqueta: 'Encaje alto',
        };
    }
    if (score >= 60) {
        return {
            caja: 'bg-score-mid-bg text-score-mid-ink border-score-mid-border',
            barra: 'bg-score-mid-bar',
            etiqueta: 'Plan cercano',
        };
    }
    return {
        caja: 'bg-score-low-bg text-score-low-ink border-score-low-border',
        barra: 'bg-score-low-bar',
        etiqueta: 'Encaje parcial',
    };
}

export function OfferRow({ oferta, editable, onCambiarEstado, onGuardarNotas }: OfferRowProps) {
    const [expandido, setExpandido] = useState(false);
    const [textoNotas, setTextoNotas] = useState(oferta.notas ?? '');
    const [guardandoNotas, setGuardandoNotas] = useState(false);
    const [notaGuardada, setNotaGuardada] = useState(false);

    const coincidentesNorm = new Set(
        (oferta.tecnologias_coincidentes ?? []).map((t) => t.trim().toLowerCase()),
    );
    const stackAMostrar = (() => {
        const vistas = new Set<string>();
        const lista: string[] = [];
        for (const raw of [...(oferta.stack_tecnologico ?? []), ...(oferta.tecnologias_coincidentes ?? [])]) {
            const limpia = raw.trim();
            if (!limpia) continue;
            const clave = limpia.toLowerCase();
            if (vistas.has(clave)) continue;
            vistas.add(clave);
            lista.push(limpia);
        }
        return lista;
    })();

    const sc = estilosScore(oferta.score);
    const scorePorcentaje = Math.max(0, Math.min(100, oferta.score));
    const nueva = esOfertaNueva(oferta.created_at);
    const perfilAnterior = puntuadaConPerfilAnterior(oferta);
    const modalidadTexto = etiquetaModalidad(oferta.modalidad);
    const fechaRelativa = formatearFechaRelativa(oferta.fecha_publicacion || oferta.fecha_scrape);
    const fechaExacta = formatearFechaCompleta(oferta.fecha_publicacion || oferta.fecha_scrape);
    const lugarYModalidad = oferta.ubicacion
        ? `${oferta.ubicacion} · ${modalidadTexto}`
        : modalidadTexto;

    const handleGuardarNota = async () => {
        setGuardandoNotas(true);
        setNotaGuardada(false);
        try {
            await onGuardarNotas(oferta.id, textoNotas);
            setNotaGuardada(true);
        } finally {
            setGuardandoNotas(false);
        }
    };

    const panelId = `detalle-oferta-${oferta.id}`;

    return (
        <div
            className={`border-b border-border bg-surface transition-colors ${
                expandido ? 'border-l-2 border-l-accent' : ''
            }`}
        >
            {/* Fila principal: tabla densa en escritorio, 2-3 líneas en móvil */}
            <div className="grid grid-cols-[58px_minmax(0,1fr)_40px] md:grid-cols-[72px_minmax(0,2fr)_minmax(0,1fr)_minmax(0,1.15fr)_84px_44px] items-center gap-x-3 px-3 sm:px-4 py-2.5 hover:bg-surface-hover transition-colors">
                {/* Score numérico + micro-barra de afinidad proporcional */}
                <div className="flex items-center">
                    <div
                        title={`${oferta.score} puntos · ${sc.etiqueta}`}
                        className={`w-[50px] px-1.5 pt-1 pb-1 rounded-sm border flex flex-col items-center gap-1 ${sc.caja}`}
                    >
                        <span className="font-mono text-xs font-semibold leading-none tabular-nums">
                            {oferta.score}
                        </span>
                        <span className="w-full h-[2.5px] rounded-sm bg-border overflow-hidden" aria-hidden="true">
                            <span
                                className={`block h-full ${sc.barra}`}
                                style={{ width: `${scorePorcentaje}%` }}
                            />
                        </span>
                    </div>
                </div>

                {/* Puesto (botón accesible que despliega detalle) + resumen compacto en móvil */}
                <button
                    type="button"
                    onClick={() => setExpandido((v) => !v)}
                    aria-expanded={expandido}
                    aria-controls={panelId}
                    className="text-left min-w-0 py-1 group focus-visible:rounded-sm"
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
                                className="w-4 h-4 text-ink-muted shrink-0 mt-0.5 group-hover:text-ink"
                                strokeWidth={1.75}
                                aria-hidden="true"
                            />
                        )}
                        <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2 min-w-0">
                                <span className="text-sm font-medium text-ink group-hover:text-accent-ink transition-colors line-clamp-2 md:line-clamp-none md:truncate min-w-0">
                                    {oferta.titulo_puesto}
                                </span>
                                {nueva && (
                                    <span className="text-xs font-mono text-accent-ink shrink-0">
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
                                    <span className="text-xs font-medium text-accent-ink border border-accent-border bg-accent-soft px-1.5 rounded-sm shrink-0">
                                        {etiquetaEstado(oferta.estado_candidatura)}
                                    </span>
                                )}
                                {editable && oferta.notas && (
                                    <StickyNote
                                        className="w-3.5 h-3.5 text-warn-ink shrink-0"
                                        strokeWidth={1.75}
                                        aria-label="Tiene notas guardadas"
                                    />
                                )}
                            </div>

                            {/* Segunda línea exclusiva de móvil */}
                            <div className="md:hidden mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-ink-secondary tabular-nums">
                                <span className="font-medium text-ink-secondary truncate max-w-[160px]">
                                    {oferta.empresa}
                                </span>
                                <span className="text-border-strong" aria-hidden="true">·</span>
                                <span className="truncate max-w-[160px]">{lugarYModalidad}</span>
                                <span className="text-border-strong" aria-hidden="true">·</span>
                                <span className="font-mono text-ink-muted">{fechaRelativa}</span>
                            </div>
                        </div>
                    </div>
                </button>

                {/* Empresa (escritorio) */}
                <div className="hidden md:block text-xs text-ink-secondary truncate" title={oferta.empresa}>
                    {oferta.empresa}
                </div>

                {/* Lugar y modalidad (escritorio) */}
                <div className="hidden md:block text-xs text-ink-secondary truncate" title={lugarYModalidad}>
                    {lugarYModalidad}
                </div>

                {/* Publicada relativa (escritorio) */}
                <div
                    className="hidden md:block font-mono text-xs text-ink-muted tabular-nums text-right"
                    title={`Publicada el ${fechaExacta}`}
                >
                    {fechaRelativa}
                </div>

                {/* Enlace a la oferta */}
                <div className="flex items-center justify-end">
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
            </div>

            {/* Panel expandido */}
            {expandido && (
                <div
                    id={panelId}
                    className="border-t border-border bg-surface-subtle px-4 py-3.5 md:pl-[88px] space-y-3"
                >
                    {stackAMostrar.length > 0 && (
                        <div className="space-y-1.5">
                            <p className="text-xs font-medium text-ink-secondary">
                                Stack detectado en la oferta
                            </p>
                            <div className="flex flex-wrap gap-1.5">
                                {stackAMostrar.map((tech, idx) => {
                                    const coincide = coincidentesNorm.has(tech.trim().toLowerCase());
                                    return (
                                        <span
                                            key={`${tech}-${idx}`}
                                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-sm border text-xs ${
                                                coincide
                                                    ? 'bg-accent-soft text-accent-ink border-accent-border font-medium'
                                                    : 'bg-surface text-ink-secondary border-border'
                                            }`}
                                        >
                                            {coincide && (
                                                <Check className="w-3 h-3" strokeWidth={2} aria-hidden="true" />
                                            )}
                                            <span>{tech}</span>
                                        </span>
                                    );
                                })}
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
                                <dd className="inline text-ink font-mono font-medium">
                                    {oferta.salario_min ? `${oferta.salario_min.toLocaleString('es-ES')} €` : ''}
                                    {oferta.salario_min && oferta.salario_max ? ' – ' : ''}
                                    {oferta.salario_max ? `${oferta.salario_max.toLocaleString('es-ES')} €` : ''}
                                </dd>
                            </div>
                        )}
                    </dl>

                    {editable && (
                        <div className="pt-2.5 border-t border-border space-y-3">
                            {(oferta.brecha_principal || oferta.recomendacion) && (
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                                    {oferta.brecha_principal && (
                                        <div className="rounded-md border border-border bg-surface p-3 space-y-1">
                                            <p className="text-xs font-medium text-ink">Brecha principal</p>
                                            <p className="text-xs text-ink-secondary leading-relaxed">
                                                {oferta.brecha_principal}
                                            </p>
                                        </div>
                                    )}
                                    {oferta.recomendacion && (
                                        <div className="rounded-md border border-border bg-surface p-3 space-y-1">
                                            <p className="text-xs font-medium text-ink">Recomendación</p>
                                            <p className="text-xs text-ink-secondary leading-relaxed">
                                                {oferta.recomendacion}
                                            </p>
                                        </div>
                                    )}
                                </div>
                            )}

                            <div className="grid grid-cols-1 md:grid-cols-[200px_minmax(0,1fr)] gap-3 items-start">
                                <div className="space-y-1">
                                    <label
                                        htmlFor={`estado-${oferta.id}`}
                                        className="block text-xs font-medium text-ink-secondary"
                                    >
                                        Estado de candidatura
                                    </label>
                                    <select
                                        id={`estado-${oferta.id}`}
                                        value={oferta.estado_candidatura ?? ''}
                                        onChange={(e) => {
                                            const nuevo =
                                                e.target.value === ''
                                                    ? null
                                                    : (e.target.value as Offer['estado_candidatura']);
                                            void onCambiarEstado(oferta.id, nuevo);
                                        }}
                                        className="w-full h-10 md:h-8 px-2.5 rounded-md border border-border-strong bg-surface text-xs text-ink"
                                    >
                                        <option value="">Sin postular</option>
                                        <option value="enviada">Enviada</option>
                                        <option value="respuesta">Respuesta</option>
                                        <option value="entrevista">Entrevista</option>
                                        <option value="oferta">Oferta</option>
                                    </select>
                                </div>

                                <div className="space-y-1.5">
                                    <div className="flex items-center justify-between">
                                        <label
                                            htmlFor={`notas-${oferta.id}`}
                                            className="text-xs font-medium text-ink-secondary"
                                        >
                                            Notas privadas
                                        </label>
                                        {notaGuardada && (
                                            <span className="text-xs text-accent-ink">Guardado</span>
                                        )}
                                    </div>
                                    <textarea
                                        id={`notas-${oferta.id}`}
                                        value={textoNotas}
                                        onChange={(e) => {
                                            setTextoNotas(e.target.value);
                                            setNotaGuardada(false);
                                        }}
                                        rows={2}
                                        placeholder="Fecha de envío, contacto de selección, enlace a prueba técnica…"
                                        className="w-full p-2.5 rounded-md border border-border-strong bg-surface text-xs text-ink placeholder:text-ink-muted resize-y"
                                    />
                                    <div className="flex justify-end">
                                        <button
                                            type="button"
                                            disabled={guardandoNotas}
                                            onClick={handleGuardarNota}
                                            className="h-10 md:h-8 px-3 rounded-md bg-accent hover:bg-accent-hover text-accent-on-solid text-xs font-medium transition-colors disabled:opacity-50"
                                        >
                                            {guardandoNotas ? 'Guardando…' : 'Guardar nota'}
                                        </button>
                                    </div>
                                </div>
                            </div>
                        </div>
                    )}
                </div>
            )}
        </div>
    );
}
