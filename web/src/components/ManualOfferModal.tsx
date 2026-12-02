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
            <div className="bg-white rounded-3xl shadow-2xl border border-gray-100 p-6 max-w-lg w-full space-y-4 relative max-h-[90vh] overflow-y-auto">
                <button
                    type="button"
                    onClick={onClose}
                    aria-label="Cerrar"
                    className="absolute top-4 right-4 w-8 h-8 rounded-full text-gray-400 hover:bg-gray-100 hover:text-gray-700 font-bold text-sm"
                >
                    ✕
                </button>

                <div className="space-y-1 pr-6">
                    <h2 className="text-xl font-bold text-gray-900">Añadir oferta a mano</h2>
                    <p className="text-xs text-gray-500">
                        Guarda una vacante con fuente «manual» y fecha de hoy para seguirla en el tablero.
                    </p>
                </div>

                {errorMsg && (
                    <div className="bg-rose-50 border border-rose-200 text-rose-700 text-xs p-3 rounded-xl">
                        {errorMsg}
                    </div>
                )}

                <form onSubmit={handleSubmit} className="space-y-3">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div className="space-y-1">
                            <label htmlFor="manual-titulo" className="text-xs font-semibold text-gray-600 uppercase">
                                Puesto *
                            </label>
                            <input
                                id="manual-titulo"
                                type="text"
                                required
                                placeholder="Junior AI Engineer"
                                value={tituloPuesto}
                                onChange={(e) => setTituloPuesto(e.target.value)}
                                className="w-full px-3 py-2 border border-gray-200 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-blue-500"
                            />
                        </div>

                        <div className="space-y-1">
                            <label htmlFor="manual-empresa" className="text-xs font-semibold text-gray-600 uppercase">
                                Empresa *
                            </label>
                            <input
                                id="manual-empresa"
                                type="text"
                                required
                                placeholder="Empresa S.L."
                                value={empresa}
                                onChange={(e) => setEmpresa(e.target.value)}
                                className="w-full px-3 py-2 border border-gray-200 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-blue-500"
                            />
                        </div>
                    </div>

                    <div className="space-y-1">
                        <label htmlFor="manual-url" className="text-xs font-semibold text-gray-600 uppercase">
                            URL de la oferta *
                        </label>
                        <input
                            id="manual-url"
                            type="url"
                            required
                            placeholder="https://..."
                            value={urlOferta}
                            onChange={(e) => setUrlOferta(e.target.value)}
                            className="w-full px-3 py-2 border border-gray-200 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-blue-500"
                        />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div className="space-y-1">
                            <label htmlFor="manual-ubicacion" className="text-xs font-semibold text-gray-600 uppercase">
                                Ubicación
                            </label>
                            <input
                                id="manual-ubicacion"
                                type="text"
                                placeholder="Málaga / España"
                                value={ubicacion}
                                onChange={(e) => setUbicacion(e.target.value)}
                                className="w-full px-3 py-2 border border-gray-200 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-blue-500"
                            />
                        </div>

                        <div className="space-y-1">
                            <label htmlFor="manual-modalidad" className="text-xs font-semibold text-gray-600 uppercase">
                                Modalidad
                            </label>
                            <select
                                id="manual-modalidad"
                                value={modalidad}
                                onChange={(e) => setModalidad(e.target.value)}
                                className="w-full px-3 py-2 border border-gray-200 rounded-xl text-xs bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                            >
                                <option value="remoto">Remoto</option>
                                <option value="hibrido">Híbrido</option>
                                <option value="presencial">Presencial</option>
                                <option value="no especificado">No especificado</option>
                            </select>
                        </div>

                        <div className="space-y-1">
                            <label htmlFor="manual-estado" className="text-xs font-semibold text-gray-600 uppercase">
                                Fase inicial
                            </label>
                            <select
                                id="manual-estado"
                                value={estado}
                                onChange={(e) => setEstado(e.target.value as '' | EstadoCandidatura)}
                                className="w-full px-3 py-2 border border-gray-200 rounded-xl text-xs bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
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
                        <label htmlFor="manual-stack" className="text-xs font-semibold text-gray-600 uppercase">
                            Stack tecnológico (separado por comas)
                        </label>
                        <input
                            id="manual-stack"
                            type="text"
                            placeholder="Python, SQL, FastAPI, LLMs"
                            value={stackTexto}
                            onChange={(e) => setStackTexto(e.target.value)}
                            className="w-full px-3 py-2 border border-gray-200 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-blue-500"
                        />
                    </div>

                    <div className="space-y-1">
                        <label htmlFor="manual-notas" className="text-xs font-semibold text-gray-600 uppercase">
                            Notas
                        </label>
                        <textarea
                            id="manual-notas"
                            rows={2}
                            placeholder="Contacto, fecha de envío, detalles clave..."
                            value={notas}
                            onChange={(e) => setNotas(e.target.value)}
                            className="w-full px-3 py-2 border border-gray-200 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-blue-500 resize-none"
                        />
                    </div>

                    <label className="flex items-center gap-2 text-xs text-gray-600 cursor-pointer pt-1">
                        <input
                            type="checkbox"
                            checked={puntuar}
                            onChange={(e) => setPuntuar(e.target.checked)}
                            className="rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                        />
                        <span>Puntuar con IA al guardar (opcional, consume cupo de OpenRouter)</span>
                    </label>

                    <div className="flex justify-end gap-2 pt-2">
                        <button
                            type="button"
                            onClick={onClose}
                            className="px-4 py-2 rounded-xl border border-gray-200 text-xs font-semibold text-gray-600 hover:bg-gray-50"
                        >
                            Cancelar
                        </button>
                        <button
                            type="submit"
                            disabled={guardando}
                            className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold transition-colors disabled:opacity-50"
                        >
                            {guardando ? 'Guardando...' : 'Guardar oferta'}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
}
