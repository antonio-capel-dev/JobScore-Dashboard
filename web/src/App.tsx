import { useEffect, useMemo, useState } from 'react';
import { Loader2, X } from 'lucide-react';
import type { Session } from '@supabase/supabase-js';
import { supabase } from './api/supabaseClient';
import { fetchOwnerRole, uploadOffersCsv } from './api/offers';
import { useOffers } from './hooks/useOffers';
import { useFiltrosOfertas } from './hooks/useFiltrosOfertas';
import { useTheme } from './hooks/useTheme';
import { calcularResumenCabecera, exportarOfertasACsv } from './utils/ofertasMetricas';
import { Header } from './components/Header';
import { FilterBar } from './components/FilterBar';
import { OffersTable } from './components/OffersTable';
import { AnalyticsPanel } from './components/AnalyticsPanel';
import { KanbanBoard } from './components/KanbanBoard';
import { ApplicationBoard } from './components/ApplicationBoard';
import { DecisionInbox } from './components/DecisionInbox';
import { AuthModal } from './components/AuthModal';
import { ManualOfferModal } from './components/ManualOfferModal';
import { FeedbackLauncher } from './components/FeedbackDialog';
import { ownerSessionVerificada } from './utils/accessRole';
import type { Offer } from './types/offer';

function Dashboard({session,onAbrirLogin,onCerrarSesion}:{session:Session|null;onAbrirLogin:()=>void;onCerrarSesion:()=>void}) {
    const [mostrarFeedback, setMostrarFeedback] = useState(false);
    const [vistaActual, setVistaActual] = useState<'lista' | 'kanban' | 'candidaturas'>('lista');
    const [revisionBandeja, setRevisionBandeja] = useState(0);
    const [subiendoCsv, setSubiendoCsv] = useState(false);
    const [mensajeSubida, setMensajeSubida] = useState<string | null>(null);

    const [mostrarManual, setMostrarManual] = useState(false);
    const {
        offers: todasLasOfertas,
        cargando,
        error,
        recargarOfertas,
        actualizarEstadoOferta,
        actualizarNotasOferta,
        crearOfertaManual,
    } = useOffers(session);

    const { tema, alternarTema } = useTheme();
    const puedeEditar = session !== null;
    const arrancandoServidor = cargando && todasLasOfertas.length === 0;
    const vista = puedeEditar ? vistaActual : 'lista';
    const filtros = useFiltrosOfertas(todasLasOfertas, puedeEditar);

    const resumenCabecera = useMemo(
        () => calcularResumenCabecera(filtros.ofertasBase, todasLasOfertas),
        [filtros.ofertasBase, todasLasOfertas],
    );

    const handleSubirArchivo = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;
        try {
            if (!session) throw new Error('Inicia sesión para subir ofertas');
            setSubiendoCsv(true);
            setMensajeSubida(null);
            const data = await uploadOffersCsv(session.access_token, await file.text());
            setMensajeSubida(`${data.mensaje} Las ofertas quedan disponibles en tu bandeja.`);
            setRevisionBandeja(n => n + 1);
            const intervalo = window.setInterval(() => void recargarOfertas(), 10000);
            window.setTimeout(() => {
                window.clearInterval(intervalo);
                void recargarOfertas();
                setMensajeSubida(null);
            }, 180000);
        } catch (err) {
            alert(`Error procesando el archivo CSV: ${err instanceof Error ? err.message : String(err)}`);
        } finally {
            setSubiendoCsv(false);
            e.target.value = '';
        }
    };

    const cambiarEstado = async (id: number, nuevoEstado: Offer['estado_candidatura']) => {
        try {
            await actualizarEstadoOferta(id, nuevoEstado);
            setRevisionBandeja(n => n + 1);
        } catch (err) {
            alert(err instanceof Error ? err.message : 'No se pudo guardar el cambio');
        }
    };

    const guardarNotas = async (id: number, notas: string) => {
        try {
            await actualizarNotasOferta(id, notas);
        } catch (err) {
            alert(err instanceof Error ? err.message : 'No se pudieron guardar las notas');
        }
    };

    return (
        <div className="min-h-screen bg-canvas text-ink">
            <Header
                tema={tema}
                onAlternarTema={alternarTema}
                onAbrirFeedback={() => setMostrarFeedback(true)}
                resumen={resumenCabecera}
                arrancandoServidor={arrancandoServidor}
                puedeEditar={puedeEditar}
                emailUsuario={session?.user.email ?? null}
                verHistorico={filtros.verHistorico}
                ofertasHistoricas={filtros.ofertasHistoricas}
                onToggleHistorico={() => filtros.setVerHistorico((v) => !v)}
                filtroTopActivo={filtros.scoreMinimo === 75}
                onToggleFiltroTop={() => filtros.setScoreMinimo((s) => (s === 75 ? 0 : 75))}
                filtroRemotoActivo={filtros.modalidadSeleccionada === 'remoto'}
                onToggleFiltroRemoto={() => filtros.setModalidadSeleccionada((m) => (m === 'remoto' ? 'todas' : 'remoto'))}
                vistaActual={vista}
                onCambiarVista={setVistaActual}
                puedeExportar={filtros.ofertasFiltradas.length > 0}
                onExportarCsv={() => exportarOfertasACsv(filtros.ofertasFiltradas, puedeEditar)}
                subiendoCsv={subiendoCsv}
                onSubirArchivo={handleSubirArchivo}
                onAnadirOferta={() => setMostrarManual(true)}
                cargando={cargando}
                onRecargar={() => void recargarOfertas()}
                onAbrirLogin={onAbrirLogin}
                onCerrarSesion={onCerrarSesion}
            />

            {vista !== 'candidaturas' && <FilterBar
                busquedaTexto={filtros.busquedaTexto}
                onBusquedaChange={filtros.setBusquedaTexto}
                modalidadSeleccionada={filtros.modalidadSeleccionada}
                onModalidadChange={filtros.setModalidadSeleccionada}
                zonaSeleccionada={filtros.zonaSeleccionada}
                onZonaChange={filtros.setZonaSeleccionada}
                scoreMinimo={filtros.scoreMinimo}
                onScoreMinimoChange={filtros.setScoreMinimo}
                fuenteSeleccionada={filtros.fuenteSeleccionada}
                onFuenteChange={filtros.setFuenteSeleccionada}
                fuentesDisponibles={filtros.fuentesDisponibles}
                ordenEfectivo={filtros.ordenEfectivo}
                onOrdenChange={filtros.setOrdenSeleccionado}
                puedeEditar={puedeEditar}
                estadoSeleccionado={filtros.estadoSeleccionado}
                onEstadoChange={filtros.setEstadoSeleccionado}
                totalFiltradas={filtros.ofertasFiltradas.length}
                totalBase={filtros.ofertasBase.length}
                conteoFiltrosActivos={filtros.conteoFiltrosActivos}
                hayFiltrosActivos={filtros.hayFiltrosActivos}
                onRestablecer={filtros.restablecerFiltros}
            />}

            <main className="max-w-[1400px] mx-auto px-4 sm:px-6 py-4 pb-8 space-y-4">
                {arrancandoServidor && (
                    <div role="status" className="rounded-md border border-warn-border bg-warn-bg px-3.5 py-2.5 text-xs text-warn-ink flex items-center gap-2">
                        <Loader2 className="w-4 h-4 animate-spin shrink-0" strokeWidth={1.75} aria-hidden="true" />
                        <span>Despertando la API en Render (plan gratuito): la primera carga puede tardar hasta un minuto.</span>
                    </div>
                )}

                {mensajeSubida && (
                    <div role="status" className="rounded-md border border-accent-border bg-accent-soft px-3.5 py-2.5 text-xs text-accent-ink flex items-center justify-between gap-3">
                        <span>{mensajeSubida}</span>
                        <button type="button" onClick={() => setMensajeSubida(null)} aria-label="Cerrar aviso de subida" className="w-7 h-7 rounded-sm inline-flex items-center justify-center hover:bg-surface/60">
                            <X className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                        </button>
                    </div>
                )}

                {session && vista !== 'candidaturas' && <DecisionInbox key={session.user.id} token={session.access_token} revision={revisionBandeja} />}

                {vista === 'candidaturas' && session ? (
                    <ApplicationBoard key={session.user.id} token={session.access_token}/>
                ) : vista === 'lista' ? (
                    <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_350px] gap-6 items-start">
                        <OffersTable
                            ofertas={filtros.ofertasFiltradas}
                            totalBase={filtros.ofertasBase.length}
                            ofertasHistoricas={filtros.ofertasHistoricas}
                            verHistorico={filtros.verHistorico}
                            onVerHistorico={() => filtros.setVerHistorico(true)}
                            cargando={cargando}
                            error={error}
                            editable={puedeEditar}
                            onRecargar={() => void recargarOfertas()}
                            onRestablecerFiltros={filtros.restablecerFiltros}
                            onCambiarEstado={cambiarEstado}
                            onGuardarNotas={guardarNotas}
                        />
                        <AnalyticsPanel ofertas={filtros.ofertasBase} puedeEditar={puedeEditar} />
                    </div>
                ) : (
                    <div className="space-y-6">
                        <KanbanBoard ofertas={filtros.ofertasFiltradas} onCambiarEstado={cambiarEstado} />
                        <AnalyticsPanel ofertas={filtros.ofertasBase} puedeEditar={puedeEditar} />
                    </div>
                )}
            </main>

            <FeedbackLauncher
                abierto={mostrarFeedback}
                onAbrir={() => setMostrarFeedback(true)}
                onCerrar={() => setMostrarFeedback(false)}
                tema={tema}
                puedeEditar={puedeEditar}
                totalVisible={filtros.ofertasFiltradas.length}
            />
            {mostrarManual && puedeEditar && (
                <ManualOfferModal
                    onClose={() => setMostrarManual(false)}
                    onCrear={async (payload, puntuar) => {
                        await crearOfertaManual(payload, puntuar);
                        setRevisionBandeja(n => n + 1);
                    }}
                />
            )}
        </div>
    );
}

function App() {
    const [session,setSession]=useState<Session|null>(null);
    const [role,setRole]=useState<{token:string;owner:boolean}|null>(null);
    const [mostrarLogin,setMostrarLogin]=useState(false);
    const [errorAcceso,setErrorAcceso]=useState<string|null>(null);
    useEffect(()=>{
        if(!supabase)return;
        let mounted=true;
        let eventoRecibido=false;
        const {data:{subscription}}=supabase.auth.onAuthStateChange((_event,nueva)=>{
            eventoRecibido=true;
            if(mounted){setSession(nueva);if(nueva)setMostrarLogin(false);}
        });
        void supabase.auth.getSession().then(({data:{session:actual}})=>{
            if(mounted&&!eventoRecibido)setSession(actual);
        }).catch(()=>{if(mounted&&!eventoRecibido)setSession(null);});
        return ()=>{mounted=false;subscription.unsubscribe();};
    },[]);
    const token=session?.access_token;
    useEffect(()=>{
        if(!token)return;
        const controller=new AbortController();
        void fetchOwnerRole(token,controller.signal).then(owner=>{
            if(!controller.signal.aborted){setRole({token,owner});setErrorAcceso(null);}
        }).catch(()=>{
            if(!controller.signal.aborted){setRole({token,owner:false});setErrorAcceso('No se pudo verificar el acceso. La vista privada permanece cerrada.');}
        });
        return ()=>controller.abort();
    },[token]);
    const owner=ownerSessionVerificada(session,role);
    const checking=!!session&&role?.token!==token;
    const salir=()=>{setSession(null);setRole(null);setErrorAcceso(null);void supabase?.auth.signOut();};
    return <>
        {session&&!owner&&<div role="status" className="bg-warn-bg text-warn-ink border-b border-warn-border px-4 py-2 text-sm flex items-center justify-between gap-2">
            <span>{checking?'Verificando acceso de propietario…':errorAcceso??'Esta sesión no es de propietario. Solo puede acceder a la demo pública.'}</span>
            <button type="button" className="underline" onClick={salir}>Cerrar sesión</button>
        </div>}
        {/* Cambiar de rol desmonta el árbol previo, sus filtros, notas y peticiones. */}
        <Dashboard key={owner?'owner:'+owner.user.id:'demo'} session={owner} onAbrirLogin={()=>{if(session&&!owner)salir();setMostrarLogin(true);}} onCerrarSesion={salir}/>
        {mostrarLogin&&!session&&<AuthModal onClose={()=>setMostrarLogin(false)}/>}
    </>;
}

export default App;
