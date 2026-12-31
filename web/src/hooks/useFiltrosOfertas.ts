import { useMemo, useState } from 'react';
import type { Offer } from '../types/offer';
import { estaEnVentanaPublica, puntuadaConPerfilAnterior } from '../utils/vistaPublica';
import { RANGO_ZONA, zonaDeOferta } from '../utils/zona';

export type ModalidadFiltro = 'todas' | 'remoto' | 'hibrido' | 'presencial';
export type ScoreFiltro = 0 | 60 | 75;
export type ZonaFiltro = 'todas' | 'malaga' | 'remoto';
export type OrdenOfertas = 'malaga' | 'score' | 'recientes' | 'antiguas';
export type EstadoFiltro = 'todos' | 'sin_postular' | 'enviada' | 'respuesta' | 'entrevista' | 'oferta' | 'descartada';

export function useFiltrosOfertas(todasLasOfertas: Offer[], puedeEditar: boolean) {
    const [verHistorico, setVerHistorico] = useState(false);
    const [busquedaTexto, setBusquedaTexto] = useState('');
    const [modalidadSeleccionada, setModalidadSeleccionada] = useState<ModalidadFiltro>('todas');
    const [zonaSeleccionada, setZonaSeleccionada] = useState<ZonaFiltro>('todas');
    const [scoreMinimo, setScoreMinimo] = useState<ScoreFiltro>(0);
    const [fuenteSeleccionada, setFuenteSeleccionada] = useState<string>('todas');
    const [estadoSeleccionado, setEstadoSeleccionado] = useState<EstadoFiltro>('todos');
    // null = aún no se ha elegido orden: Málaga primero
    const [ordenSeleccionado, setOrdenSeleccionado] = useState<OrdenOfertas | null>(null);

    const ofertasRecientes = useMemo(
        () => todasLasOfertas.filter((o) => estaEnVentanaPublica(o)),
        [todasLasOfertas],
    );

    const ofertasBase = puedeEditar || verHistorico ? todasLasOfertas : ofertasRecientes;
    const ofertasHistoricas = todasLasOfertas.length - ofertasRecientes.length;

    const fuentesDisponibles = useMemo(() => {
        const setFuentes = new Set<string>();
        for (const o of ofertasBase) {
            if (o.fuente) setFuentes.add(o.fuente);
        }
        return Array.from(setFuentes).sort((a, b) => a.localeCompare(b, 'es'));
    }, [ofertasBase]);

    const estadoEfectivo: EstadoFiltro = puedeEditar ? estadoSeleccionado : 'todos';
    const ordenEfectivo: OrdenOfertas = ordenSeleccionado ?? 'malaga';

    const ofertasFiltradas = useMemo(() => {
        const q = busquedaTexto.toLowerCase().trim();

        const filtradas = ofertasBase.filter((oferta) => {
            const matchModalidad =
                modalidadSeleccionada === 'todas' ||
                (oferta.modalidad || '').toLowerCase() === modalidadSeleccionada;

            const matchZona = zonaSeleccionada === 'todas' || zonaDeOferta(oferta) === zonaSeleccionada;

            const matchFuente =
                fuenteSeleccionada === 'todas' ||
                (oferta.fuente || '').toLowerCase() === fuenteSeleccionada.toLowerCase();

            // Con mínimo 0 también se ven las ofertas manuales sin puntuar
            const matchScore = scoreMinimo === 0 ? true : (oferta.score ?? -1) >= scoreMinimo;

            const matchEstado =
                estadoEfectivo === 'todos'
                    ? true
                    : estadoEfectivo === 'sin_postular'
                      ? !oferta.estado_candidatura
                      : oferta.estado_candidatura === estadoEfectivo;

            const matchTexto =
                !q ||
                oferta.titulo_puesto.toLowerCase().includes(q) ||
                oferta.empresa.toLowerCase().includes(q) ||
                oferta.ubicacion.toLowerCase().includes(q) ||
                (oferta.stack_tecnologico ?? []).some((t) => t.toLowerCase().includes(q));

            return matchZona && matchModalidad && matchFuente && matchScore && matchEstado && matchTexto;
        });

        return filtradas.sort((a, b) => {
            if (ordenEfectivo === 'malaga') {
                // Primero lo publicado en los últimos 30 días: una oferta local de hace meses ya no sirve
                const recienteA = estaEnVentanaPublica(a);
                if (recienteA !== estaEnVentanaPublica(b)) return recienteA ? -1 : 1;
                const zona = RANGO_ZONA[zonaDeOferta(a)] - RANGO_ZONA[zonaDeOferta(b)];
                if (zona !== 0) return zona;
            }
            if (ordenEfectivo === 'score' || ordenEfectivo === 'malaga') {
                const anteriorA = puntuadaConPerfilAnterior(a);
                const anteriorB = puntuadaConPerfilAnterior(b);
                if (anteriorA !== anteriorB) return anteriorA ? 1 : -1;
                return (b.score ?? -1) - (a.score ?? -1);
            }
            if (ordenEfectivo === 'antiguas') {
                return (
                    new Date(a.fecha_publicacion || a.fecha_scrape || 0).getTime() -
                    new Date(b.fecha_publicacion || b.fecha_scrape || 0).getTime()
                );
            }
            return (
                new Date(b.fecha_publicacion || b.fecha_scrape || 0).getTime() -
                new Date(a.fecha_publicacion || a.fecha_scrape || 0).getTime()
            );
        });
    }, [
        ofertasBase,
        busquedaTexto,
        modalidadSeleccionada,
        zonaSeleccionada,
        fuenteSeleccionada,
        estadoEfectivo,
        scoreMinimo,
        ordenEfectivo,
    ]);

    const conteoFiltrosActivos =
        (modalidadSeleccionada !== 'todas' ? 1 : 0) +
        (zonaSeleccionada !== 'todas' ? 1 : 0) +
        (scoreMinimo !== 0 ? 1 : 0) +
        (fuenteSeleccionada !== 'todas' ? 1 : 0) +
        (estadoEfectivo !== 'todos' ? 1 : 0);

    const hayFiltrosActivos = conteoFiltrosActivos > 0 || busquedaTexto.trim().length > 0;

    const restablecerFiltros = () => {
        setBusquedaTexto('');
        setModalidadSeleccionada('todas');
        setZonaSeleccionada('todas');
        setScoreMinimo(0);
        setFuenteSeleccionada('todas');
        setEstadoSeleccionado('todos');
        setOrdenSeleccionado(null);
    };

    return {
        verHistorico,
        setVerHistorico,
        ofertasBase,
        ofertasRecientes,
        ofertasHistoricas,
        busquedaTexto,
        setBusquedaTexto,
        modalidadSeleccionada,
        setModalidadSeleccionada,
        zonaSeleccionada,
        setZonaSeleccionada,
        scoreMinimo,
        setScoreMinimo,
        fuenteSeleccionada,
        setFuenteSeleccionada,
        fuentesDisponibles,
        estadoSeleccionado: estadoEfectivo,
        setEstadoSeleccionado,
        ordenEfectivo,
        setOrdenSeleccionado,
        ofertasFiltradas,
        conteoFiltrosActivos,
        hayFiltrosActivos,
        restablecerFiltros,
    };
}
