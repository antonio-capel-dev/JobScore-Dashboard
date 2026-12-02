interface ScoreRingProps {
    score: number | null;
    size?: number;
}

export function ScoreRing({ score, size = 42 }: ScoreRingProps) {
    if (score === null) {
        return (
            <div
                title="Sin puntuar"
                style={{ width: size, height: size }}
                className="inline-flex items-center justify-center rounded-lg bg-surface-subtle border border-border shrink-0 font-mono text-xs text-ink-muted"
            >
                —
            </div>
        );
    }
    const clamped = Math.max(0, Math.min(100, Math.round(score)));
    const strokeWidth = 3;
    const radius = (size - strokeWidth) / 2;
    const circumference = 2 * Math.PI * radius;
    const dashOffset = circumference * (1 - clamped / 100);

    const tono =
        clamped >= 75
            ? {
                  stroke: 'var(--color-score-high-bar)',
                  text: 'text-score-high-ink',
                  bg: 'bg-score-high-bg',
                  label: 'Encaje alto',
              }
            : clamped >= 60
              ? {
                    stroke: 'var(--color-score-mid-bar)',
                    text: 'text-score-mid-ink',
                    bg: 'bg-score-mid-bg',
                    label: 'Plan cercano',
                }
              : {
                    stroke: 'var(--color-score-low-bar)',
                    text: 'text-score-low-ink',
                    bg: 'bg-score-low-bg',
                    label: 'Encaje parcial',
                };

    return (
        <div
            title={`${clamped} puntos · ${tono.label}`}
            style={{ width: size, height: size }}
            className={`relative inline-flex items-center justify-center rounded-lg ${tono.bg} shrink-0`}
        >
            <svg
                width={size}
                height={size}
                viewBox={`0 0 ${size} ${size}`}
                className="-rotate-90"
                aria-hidden="true"
            >
                <circle
                    cx={size / 2}
                    cy={size / 2}
                    r={radius}
                    fill="none"
                    stroke="var(--color-border)"
                    strokeWidth={strokeWidth}
                />
                <circle
                    cx={size / 2}
                    cy={size / 2}
                    r={radius}
                    fill="none"
                    stroke={tono.stroke}
                    strokeWidth={strokeWidth}
                    strokeLinecap="round"
                    strokeDasharray={circumference}
                    strokeDashoffset={dashOffset}
                />
            </svg>
            <span
                className={`absolute font-mono text-xs font-semibold leading-none tabular-nums ${tono.text}`}
            >
                {clamped}
            </span>
        </div>
    );
}
