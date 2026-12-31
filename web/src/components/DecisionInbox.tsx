import { useEffect, useState } from 'react';
import { fetchDecisionInbox, type BandejaDecisiones, type DecisionOferta } from '../api/offers';
import { CaptacionPortales } from './CaptacionPortales';

const texto = { postular: 'Postular', aclarar: 'Aclarar', descartar: 'Descartar' };
const tono = { postular: 'text-accent-ink', aclarar: 'text-warn-ink', descartar: 'text-ink-muted' };

function FilaDecision({ fila }: { fila: DecisionOferta }) {
    return (
        <li className="py-2.5 space-y-0.5">
            <div className="flex flex-wrap gap-x-2 gap-y-0.5 items-baseline">
                <span className={`text-xs font-semibold ${tono[fila.accion]}`}>{texto[fila.accion]}</span>
                <a className="text-sm font-medium hover:underline" href={fila.url} target="_blank" rel="noopener noreferrer">{fila.puesto}</a>
                <span className="text-xs text-ink-muted">{fila.empresa}{fila.fuente ? ` · ${fila.fuente}` : ''}</span>
                {fila.pendiente && <span className="text-xs text-ink-muted">Sin puntuación de IA</span>}
            </div>
            <p className="text-xs text-ink-secondary">{fila.motivo}</p>
            {fila.evidencia && <blockquote className="text-xs text-ink-muted">Dato del anuncio: {fila.evidencia}</blockquote>}
        </li>
    );
}

export function DecisionInbox({ token, revision }: { token: string; revision: number }) {
    const [intento, setIntento] = useState(0);
    const [estado, setEstado] = useState<{ datos?: BandejaDecisiones; error?: string }>({});
    useEffect(() => {
        const controlador = new AbortController();
        fetchDecisionInbox(token, controlador.signal)
            .then(datos => { if (!controlador.signal.aborted) setEstado({ datos }); })
            .catch((e: unknown) => {
                if (!controlador.signal.aborted) setEstado({ error: e instanceof Error ? e.message : 'Bandeja no disponible.' });
            });
        return () => controlador.abort();
    }, [token, revision, intento]);
    const datos = estado.datos;
    const paraPostular = datos?.prioritarias.filter(f => f.accion === 'postular') ?? [];
    const porAclarar = datos?.prioritarias.filter(f => f.accion === 'aclarar') ?? [];
    return (
        <section className="rounded-md border border-border bg-surface px-4 py-3" aria-labelledby="bandeja-titulo">
            <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 id="bandeja-titulo" className="text-sm font-semibold">Qué hacer con tus ofertas</h2>
                <button className="text-xs text-accent-ink hover:underline" type="button" onClick={() => setIntento(n => n + 1)}>Actualizar bandeja</button>
            </div>
            <p className="text-xs text-ink-muted">Lista privada. Confirma la vigencia en el portal original antes de inscribirte.</p>
            {estado.error && <p className="mt-2 text-xs text-warn-ink" role="status">{estado.error}</p>}
            {!datos && !estado.error && <p className="mt-2 text-xs">Cargando decisiones…</p>}
            {datos && (
                <>
                    <p className="mt-2 text-xs text-ink-muted">{datos.pendientes} pendientes de puntuación</p>
                    {paraPostular.length ? (
                        <ul className="divide-y divide-border">{paraPostular.map(fila => <FilaDecision key={fila.clave} fila={fila} />)}</ul>
                    ) : <p className="mt-2 text-xs">No hay vacantes listas para postular directamente.</p>}
                    {porAclarar.length > 0 && (
                        <div className="mt-3">
                            <h3 className="text-xs font-semibold text-warn-ink">Revisa un dato y decide</h3>
                            <ul className="divide-y divide-border">{porAclarar.map(fila => <FilaDecision key={fila.clave} fila={fila} />)}</ul>
                        </div>
                    )}
                    {datos.descartes.length > 0 && (
                        <details className="mt-2 text-xs">
                            <summary className="cursor-pointer">Ver descartes recientes ({datos.descartes.length})</summary>
                            <ul className="divide-y divide-border">{datos.descartes.map(fila => <FilaDecision key={fila.clave} fila={fila} />)}</ul>
                        </details>
                    )}
                    <CaptacionPortales portales={datos.captacion ?? []} />
                </>
            )}
        </section>
    );
}
