import { useState } from 'react';
import { AlertTriangle, Check, Copy, Loader2, Sparkles } from 'lucide-react';
import type { Offer } from '../types/offer';
import { generarKitCandidatura, type KitCandidatura as Kit } from '../api/offers';
import { supabase } from '../api/supabaseClient';

const MAX_MENSAJE = 300;

interface KitCandidaturaProps {
    oferta: Offer;
}

function BotonCopiar({ texto, etiqueta }: { texto: string; etiqueta: string }) {
    const [copiado, setCopiado] = useState(false);

    async function copiar() {
        try {
            await navigator.clipboard.writeText(texto);
            setCopiado(true);
            setTimeout(() => setCopiado(false), 1500);
        } catch {
            setCopiado(false);
        }
    }

    return (
        <button
            type="button"
            onClick={copiar}
            aria-label={`Copiar ${etiqueta}`}
            className="inline-flex items-center gap-1 h-7 px-2 rounded-md border border-border text-xs text-ink-secondary hover:text-accent-ink hover:border-accent-border transition-colors"
        >
            {copiado
                ? <Check className="w-3.5 h-3.5" strokeWidth={2} aria-hidden="true" />
                : <Copy className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />}
            {copiado ? 'Copiado' : 'Copiar'}
        </button>
    );
}

function BloqueTexto({ titulo, texto, nota }: { titulo: string; texto: string; nota?: string }) {
    if (!texto) return null;
    return (
        <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-medium text-ink-secondary">
                    {titulo}
                    {nota && <span className="ml-2 font-mono text-ink-muted tabular-nums">{nota}</span>}
                </p>
                <BotonCopiar texto={texto} etiqueta={titulo.toLowerCase()} />
            </div>
            <p className="whitespace-pre-line text-sm text-ink bg-surface border border-border rounded-md px-3 py-2">
                {texto}
            </p>
        </div>
    );
}

function Etiquetas({ titulo, items, tono }: { titulo: string; items: string[]; tono: 'si' | 'no' }) {
    if (items.length === 0) return null;
    const clases = tono === 'si'
        ? 'bg-match-soft text-match-ink border-match-border'
        : 'bg-surface text-ink-secondary border-border';
    return (
        <div className="space-y-1.5">
            <p className="text-xs font-medium text-ink-secondary">{titulo}</p>
            <div className="flex flex-wrap gap-1.5">
                {items.map(item => (
                    <span key={item} className={`px-2 py-0.5 rounded-sm border text-xs ${clases}`}>{item}</span>
                ))}
            </div>
        </div>
    );
}

/** Genera con IA el material para aplicar a una oferta. Solo se muestra al propietario. */
export function KitCandidatura({ oferta }: KitCandidaturaProps) {
    const [descripcion, setDescripcion] = useState('');
    const [kit, setKit] = useState<Kit | null>(null);
    const [cargando, setCargando] = useState(false);
    const [error, setError] = useState<string | null>(null);

    async function preparar() {
        setCargando(true);
        setError(null);
        try {
            if(!supabase)throw new Error('Inicia sesión para preparar el kit.');
            const { data } = await supabase.auth.getSession();
            const token = data.session?.access_token;
            if (!token) throw new Error('Inicia sesión para preparar el kit.');
            setKit(await generarKitCandidatura(token, oferta.id, descripcion));
        } catch (e) {
            setError(e instanceof Error ? e.message : 'No se pudo generar el kit.');
        } finally {
            setCargando(false);
        }
    }

    return (
        <section aria-label="Kit de candidatura" className="space-y-3 border border-border rounded-md bg-surface-subtle p-3">
            <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-accent-ink" strokeWidth={1.75} aria-hidden="true" />
                <h4 className="text-sm font-medium text-ink">Kit de candidatura</h4>
            </div>

            <label className="block space-y-1.5">
                <span className="text-xs text-ink-secondary">
                    Pega el texto de la oferta (opcional, mejora mucho el resultado)
                </span>
                <textarea
                    value={descripcion}
                    onChange={e => setDescripcion(e.target.value)}
                    rows={3}
                    maxLength={15000}
                    className="w-full text-sm bg-surface border border-border rounded-md px-3 py-2 text-ink focus:outline-none focus:border-accent-border"
                />
            </label>

            <button
                type="button"
                onClick={preparar}
                disabled={cargando}
                className="inline-flex items-center gap-1.5 h-9 px-3 rounded-md border border-accent-border bg-accent-soft text-accent-ink text-sm font-medium disabled:opacity-60"
            >
                {cargando
                    ? <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                    : <Sparkles className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />}
                {cargando ? 'Preparando…' : kit ? 'Volver a generar' : 'Preparar kit'}
            </button>

            {error && (
                <p role="alert" className="flex items-center gap-1.5 text-xs text-feedback-ink">
                    <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />
                    {error}
                </p>
            )}

            {kit && (
                <div className="space-y-3">
                    <Etiquetas titulo="Palabras clave que ya tienes: que aparezcan tal cual en tu CV" items={kit.palabrasClaveQueTienes} tono="si" />
                    <Etiquetas titulo="Las pide la oferta y no están en tu CV: no las añadas si no las sabes" items={kit.palabrasClaveQueTeFaltan} tono="no" />
                    <BloqueTexto titulo="Perfil adaptado" texto={kit.perfilAdaptado} />
                    <BloqueTexto titulo="Carta" texto={kit.carta} />
                    <BloqueTexto
                        titulo="Mensaje para el reclutador"
                        texto={kit.mensajeReclutador}
                        nota={`${kit.mensajeReclutador.length}/${MAX_MENSAJE}`}
                    />
                    <p className="text-xs text-ink-muted">Borrador generado con IA: revísalo antes de enviarlo.</p>
                </div>
            )}
        </section>
    );
}
