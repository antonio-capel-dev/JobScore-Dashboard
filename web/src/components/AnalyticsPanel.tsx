import { useMemo } from 'react';
import {
    Bar,
    BarChart,
    CartesianGrid,
    Cell,
    ResponsiveContainer,
    Tooltip,
    XAxis,
    YAxis,
} from 'recharts';
import type { Offer } from '../types/offer';
import {
    calcularOfertasPorSemana,
    calcularTopTecnologias,
} from '../utils/ofertasMetricas';

interface AnalyticsPanelProps {
    ofertas: Offer[];
    puedeEditar: boolean;
}

const TOOLTIP_STYLE = {
    backgroundColor: 'var(--color-surface-elevated)',
    border: '1px solid var(--color-border-strong)',
    borderRadius: '6px',
    fontSize: '12px',
    color: 'var(--color-ink)',
    boxShadow: 'none',
};

const COLORES_EMBUDO = [
    'var(--color-accent)',
    'var(--color-sky)',
    'var(--color-feedback)',
    'var(--color-match)',
] as const;

export function AnalyticsPanel({ ofertas, puedeEditar }: AnalyticsPanelProps) {
    const topTecnologias = useMemo(() => calcularTopTecnologias(ofertas, 10), [ofertas]);
    const porSemana = useMemo(() => calcularOfertasPorSemana(ofertas, 8), [ofertas]);
    const ofertas60Mas = useMemo(() => ofertas.filter((o) => (o.score ?? -1) >= 60).length, [ofertas]);
    const totalSemanal = useMemo(
        () => porSemana.reduce((acc, item) => acc + item.cantidad, 0),
        [porSemana],
    );

    const embudo = useMemo(
        () => [
            { fase: 'Enviada', cantidad: ofertas.filter((o) => o.estado_candidatura === 'enviada').length },
            { fase: 'Respuesta', cantidad: ofertas.filter((o) => o.estado_candidatura === 'respuesta').length },
            { fase: 'Entrevista', cantidad: ofertas.filter((o) => o.estado_candidatura === 'entrevista').length },
            { fase: 'Oferta', cantidad: ofertas.filter((o) => o.estado_candidatura === 'oferta').length },
        ],
        [ofertas],
    );

    const alturaTech = Math.max(195, topTecnologias.length * 28 + 20);

    return (
        <aside
            aria-label="Análisis del catálogo de ofertas"
            className="rounded-lg border border-border bg-surface divide-y divide-border overflow-hidden"
        >
            {/* 1. Tecnologías más pedidas en ofertas 60+ (gradiente esmeralda -> cyan) */}
            <section className="p-4 space-y-3">
                <div className="flex items-baseline justify-between gap-2">
                    <div className="space-y-0.5">
                        <h2 className="text-sm font-semibold text-ink">
                            Tecnologías más pedidas
                        </h2>
                        <p className="text-xs text-ink-muted tabular-nums">
                            En {ofertas60Mas} ofertas con score 60+
                        </p>
                    </div>
                </div>

                <div className="flex items-center gap-4 text-xs text-ink-secondary">
                    <span className="inline-flex items-center gap-1.5">
                        <span
                            className="w-2.5 h-2.5 rounded-sm bg-match inline-block"
                            aria-hidden="true"
                        />
                        <span>En mi perfil</span>
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                        <span
                            className="w-2.5 h-2.5 rounded-sm bg-border-strong inline-block"
                            aria-hidden="true"
                        />
                        <span>Otras pedidas</span>
                    </span>
                </div>

                {topTecnologias.length === 0 ? (
                    <p className="text-xs text-ink-muted py-6 text-center">
                        Sin datos suficientes en ofertas de 60 o más.
                    </p>
                ) : (
                    <div style={{ height: alturaTech }} className="w-full">
                        <ResponsiveContainer width="100%" height="100%">
                            <BarChart
                                data={topTecnologias}
                                layout="vertical"
                                margin={{ top: 2, right: 16, left: 4, bottom: 2 }}
                            >
                                <defs>
                                    <linearGradient id="gradMatchBar" x1="0" y1="0" x2="1" y2="0">
                                        <stop offset="0%" stopColor="var(--color-match)" />
                                        <stop offset="100%" stopColor="var(--color-sky)" />
                                    </linearGradient>
                                </defs>
                                <CartesianGrid
                                    horizontal={false}
                                    strokeDasharray="2 3"
                                    stroke="var(--color-border)"
                                />
                                <XAxis
                                    type="number"
                                    allowDecimals={false}
                                    tick={{ fontSize: 12, fill: 'var(--color-ink-muted)' }}
                                    axisLine={{ stroke: 'var(--color-border)' }}
                                    tickLine={false}
                                />
                                <YAxis
                                    type="category"
                                    dataKey="tecnologia"
                                    width={94}
                                    tick={{ fontSize: 12, fill: 'var(--color-ink-secondary)' }}
                                    axisLine={false}
                                    tickLine={false}
                                />
                                <Tooltip
                                    cursor={{ fill: 'var(--color-surface-hover)' }}
                                    contentStyle={TOOLTIP_STYLE}
                                    formatter={(value, _name, item) => {
                                        const dominada = (item?.payload as { dominada?: boolean } | undefined)?.dominada;
                                        return [
                                            `${value} ofertas`,
                                            dominada ? 'En mi perfil' : 'Otra tecnología',
                                        ];
                                    }}
                                />
                                <Bar dataKey="cantidad" radius={[0, 4, 4, 0]} barSize={15}>
                                    {topTecnologias.map((entry) => (
                                        <Cell
                                            key={entry.tecnologia}
                                            fill={
                                                entry.dominada
                                                    ? 'url(#gradMatchBar)'
                                                    : 'var(--color-border-strong)'
                                            }
                                        />
                                    ))}
                                </Bar>
                            </BarChart>
                        </ResponsiveContainer>
                    </div>
                )}
            </section>

            {/* 2. Ofertas nuevas por semana (acento indigo eléctrico para diferenciar visualmente) */}
            <section className="p-4 space-y-3">
                <div className="flex items-baseline justify-between gap-2">
                    <div className="space-y-0.5">
                        <h2 className="text-sm font-semibold text-ink">
                            Ofertas nuevas por semana
                        </h2>
                        <p className="text-xs text-ink-muted">
                            Pulso semanal del pipeline de ingesta
                        </p>
                    </div>
                    {totalSemanal > 0 && (
                        <span className="font-mono text-xs text-accent-ink tabular-nums">
                            {totalSemanal} total
                        </span>
                    )}
                </div>

                {porSemana.length === 0 ? (
                    <p className="text-xs text-ink-muted py-6 text-center">
                        Sin datos semanales disponibles.
                    </p>
                ) : (
                    <div className="h-44 w-full">
                        <ResponsiveContainer width="100%" height="100%">
                            <BarChart
                                data={porSemana}
                                margin={{ top: 6, right: 8, left: -20, bottom: 0 }}
                            >
                                <defs>
                                    <linearGradient id="gradWeeklyBar" x1="0" y1="0" x2="0" y2="1">
                                        <stop offset="0%" stopColor="var(--color-accent-hover)" />
                                        <stop offset="100%" stopColor="var(--color-accent)" />
                                    </linearGradient>
                                </defs>
                                <CartesianGrid
                                    vertical={false}
                                    strokeDasharray="2 3"
                                    stroke="var(--color-border)"
                                />
                                <XAxis
                                    dataKey="etiqueta"
                                    tick={{ fontSize: 12, fill: 'var(--color-ink-muted)' }}
                                    axisLine={{ stroke: 'var(--color-border)' }}
                                    tickLine={false}
                                />
                                <YAxis
                                    allowDecimals={false}
                                    tick={{ fontSize: 12, fill: 'var(--color-ink-muted)' }}
                                    axisLine={false}
                                    tickLine={false}
                                />
                                <Tooltip
                                    cursor={{ fill: 'var(--color-surface-hover)' }}
                                    contentStyle={TOOLTIP_STYLE}
                                    formatter={(value) => [`${value} ofertas`, 'Semana']}
                                />
                                <Bar
                                    dataKey="cantidad"
                                    fill="url(#gradWeeklyBar)"
                                    radius={[4, 4, 0, 0]}
                                    maxBarSize={26}
                                />
                            </BarChart>
                        </ResponsiveContainer>
                    </div>
                )}
            </section>

            {/* 3. Embudo de candidaturas (solo vista privada, cada fase con su color semántico) */}
            {puedeEditar && (
                <section className="p-4 space-y-3">
                    <div className="space-y-0.5">
                        <h2 className="text-sm font-semibold text-ink">
                            Embudo de candidaturas
                        </h2>
                        <p className="text-xs text-ink-muted">
                            Seguimiento personal activo
                        </p>
                    </div>

                    <div className="h-44 w-full">
                        <ResponsiveContainer width="100%" height="100%">
                            <BarChart
                                data={embudo}
                                margin={{ top: 6, right: 8, left: -20, bottom: 0 }}
                            >
                                <CartesianGrid
                                    vertical={false}
                                    strokeDasharray="2 3"
                                    stroke="var(--color-border)"
                                />
                                <XAxis
                                    dataKey="fase"
                                    tick={{ fontSize: 12, fill: 'var(--color-ink-muted)' }}
                                    axisLine={{ stroke: 'var(--color-border)' }}
                                    tickLine={false}
                                />
                                <YAxis
                                    allowDecimals={false}
                                    tick={{ fontSize: 12, fill: 'var(--color-ink-muted)' }}
                                    axisLine={false}
                                    tickLine={false}
                                />
                                <Tooltip
                                    cursor={{ fill: 'var(--color-surface-hover)' }}
                                    contentStyle={TOOLTIP_STYLE}
                                    formatter={(value) => [`${value} candidaturas`, 'Fase']}
                                />
                                <Bar dataKey="cantidad" radius={[4, 4, 0, 0]} maxBarSize={26}>
                                    {embudo.map((item, idx) => (
                                        <Cell key={item.fase} fill={COLORES_EMBUDO[idx]} />
                                    ))}
                                </Bar>
                            </BarChart>
                        </ResponsiveContainer>
                    </div>
                </section>
            )}
        </aside>
    );
}
