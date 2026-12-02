import { useState } from 'react';
import type { CreateManualOfferPayload } from '../api/offers';
import type { EstadoCandidatura } from '../types/offer';

interface ManualOfferModalProps {
    onClose: () => void;
    onCrear: (payload: CreateManualOfferPayload, puntuar: boolean) => Promise<void>;
}

export function ManualOfferModal({ onClose, onCrear }: ManualOfferModalProps) {
    const [tituloPuesto, setTituloPuesto] = useState('');
    const [empresa, setEmpresa] = useState('');
    const [urlOferta, setUrlOferta] = useState('');
    const [ubicacion, setUbicacion] = useState('');
    const [modalidad, setModalidad] = useState('remoto');
    const [stackTexto, setStackTexto] = useState('');
    const [estado, setEstado] = useState<'' | EstadoCandidatura>('enviada');
    const [notas, setNotas] = useState('');
    const [puntuar, setPuntuar] = useState(false);
    const [guardando, setGuardando] = useState(false);
    const [errorMsg, setErrorMsg] = useState<string | null>(null);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setErrorMsg(null);
        setGuardando(true);

        try {
            const stack = stackTexto
                .split(',')
                .map((s) => s.trim())
                .filter(Boolean);

            await onCrear(
                {
                    titulo_puesto: tituloPuesto.trim(),
                    empresa: empresa.trim(),
                    url_oferta: urlOferta.trim(),
                    ubicacion: ubicacion.trim() || undefined,
                    modalidad,
                    stack_tecnologico: stack,
                    estado_candidatura: estado === '' ? null : estado,
                    notas: notas.trim() || undefined,
                },
                puntuar,
            );
            onClose();
        } catch (err) {
            setErrorMsg(err instanceof Error ? err.message : 'No se pudo añadir la oferta');
        } finally {
            setGuardando(false);
        }
    };

    return (
        <div className="fixed inset-0 bg-gray-900/60 backdrop-blur-sm flex items-center justify-center p-4 z-50">
            <div className="bg-surface rounded-3xl shadow-2xl border border-border p-6 max-w-lg w-full space-y-4 relative max-h-[90vh] overflow-y-auto">
                <button
                    type="button"
                    onClick={onClose}
                    aria-label="Cerrar"
                    className="absolute top-4 right-4 w-8 h-8 rounded-full text-ink-muted hover:bg-surface-hover hover:text-ink-secondary font-bold text-sm"
                >
                    ✕
                </button>

                <div className="space-y-1 pr-6">
                    <h2 className="text-xl font-bold text-ink">Añadir oferta a mano</h2>
                    <p className="text-xs text-ink-muted">
                        Guarda una vacante con fuente «manual» y fecha de hoy para seguirla en el tablero.
                    </p>
                </div>

                {errorMsg && (
                    <div className="bg-feedback-bg border border-feedback-border text-feedback-ink text-xs p-3 rounded-xl">
                        {errorMsg}
                    </div>
                )}

                <form onSubmit={handleSubmit} className="space-y-3">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div className="space-y-1">
                            <label htmlFor="manual-titulo" className="text-xs font-semibold text-ink-secondary uppercase">
                                Puesto *
                            </label>
                            <input
                                id="manual-titulo"
                                type="text"
                                required
                                placeholder="Junior AI Engineer"
                                value={tituloPuesto}
                                onChange={(e) => setTituloPuesto(e.target.value)}
                                className="w-full px-3 py-2 border border-border rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-accent"
                            />
                        </div>

                        <div className="space-y-1">
                            <label htmlFor="manual-empresa" className="text-xs font-semibold text-ink-secondary uppercase">
                                Empresa *
                            </label>
                            <input
                                id="manual-empresa"
                                type="text"
                                required
                                placeholder="Empresa S.L."
                                value={empresa}
                                onChange={(e) => setEmpresa(e.target.value)}
                                className="w-full px-3 py-2 border border-border rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-accent"
                            />
                        </div>
                    </div>

                    <div className="space-y-1">
                        <label htmlFor="manual-url" className="text-xs font-semibold text-ink-secondary uppercase">
                            URL de la oferta *
                        </label>
                        <input
                            id="manual-url"
                            type="url"
                            required
                            placeholder="https://..."
                            value={urlOferta}
                            onChange={(e) => setUrlOferta(e.target.value)}
                            className="w-full px-3 py-2 border border-border rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-accent"
                        />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div className="space-y-1">
                            <label htmlFor="manual-ubicacion" className="text-xs font-semibold text-ink-secondary uppercase">
                                Ubicación
                            </label>
                            <input
                                id="manual-ubicacion"
                                type="text"
                                placeholder="Málaga / España"
                                value={ubicacion}
                                onChange={(e) => setUbicacion(e.target.value)}
                                className="w-full px-3 py-2 border border-border rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-accent"
                            />
                        </div>

                        <div className="space-y-1">
                            <label htmlFor="manual-modalidad" className="text-xs font-semibold text-ink-secondary uppercase">
                                Modalidad
                            </label>
                            <select
                                id="manual-modalidad"
                                value={modalidad}
                                onChange={(e) => setModalidad(e.target.value)}
                                className="w-full px-3 py-2 border border-border rounded-xl text-xs bg-surface focus:outline-none focus:ring-2 focus:ring-accent"
                            >
                                <option value="remoto">Remoto</option>
                                <option value="hibrido">Híbrido</option>
                                <option value="presencial">Presencial</option>
                                <option value="no especificado">No especificado</option>
                            </select>
                        </div>

                        <div className="space-y-1">
                            <label htmlFor="manual-estado" className="text-xs font-semibold text-ink-secondary uppercase">
                                Fase inicial
                            </label>
                            <select
                                id="manual-estado"
                                value={estado}
                                onChange={(e) => setEstado(e.target.value as '' | EstadoCandidatura)}
                                className="w-full px-3 py-2 border border-border rounded-xl text-xs bg-surface focus:outline-none focus:ring-2 focus:ring-accent"
                            >
                                <option value="">Sin postular</option>
                                <option value="enviada">Enviada</option>
                                <option value="respuesta">Respuesta</option>
                                <option value="entrevista">Entrevista</option>
                                <option value="oferta">Oferta</option>
                                <option value="descartada">Descartada</option>
                            </select>
                        </div>
                    </div>

                    <div className="space-y-1">
                        <label htmlFor="manual-stack" className="text-xs font-semibold text-ink-secondary uppercase">
                            Stack tecnológico (separado por comas)
                        </label>
                        <input
                            id="manual-stack"
                            type="text"
                            placeholder="Python, SQL, FastAPI, LLMs"
                            value={stackTexto}
                            onChange={(e) => setStackTexto(e.target.value)}
                            className="w-full px-3 py-2 border border-border rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-accent"
                        />
                    </div>

                    <div className="space-y-1">
                        <label htmlFor="manual-notas" className="text-xs font-semibold text-ink-secondary uppercase">
                            Notas
                        </label>
                        <textarea
                            id="manual-notas"
                            rows={2}
                            placeholder="Contacto, fecha de envío, detalles clave..."
                            value={notas}
                            onChange={(e) => setNotas(e.target.value)}
                            className="w-full px-3 py-2 border border-border rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-accent resize-none"
                        />
                    </div>

                    <label className="flex items-center gap-2 text-xs text-ink-secondary cursor-pointer pt-1">
                        <input
                            type="checkbox"
                            checked={puntuar}
                            onChange={(e) => setPuntuar(e.target.checked)}
                            className="rounded border-border text-accent-ink focus:ring-accent"
                        />
                        <span>Puntuar con IA al guardar (opcional, consume cupo de OpenRouter)</span>
                    </label>

                    <div className="flex justify-end gap-2 pt-2">
                        <button
                            type="button"
                            onClick={onClose}
                            className="px-4 py-2 rounded-xl border border-border text-xs font-semibold text-ink-secondary hover:bg-surface-hover"
                        >
                            Cancelar
                        </button>
                        <button
                            type="submit"
                            disabled={guardando}
                            className="px-4 py-2 rounded-xl bg-accent hover:bg-accent-hover text-white text-xs font-bold transition-colors disabled:opacity-50"
                        >
                            {guardando ? 'Guardando...' : 'Guardar oferta'}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
}
