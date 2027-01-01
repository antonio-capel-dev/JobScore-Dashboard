import { useEffect, useState, useCallback, useRef } from 'react';
import type { Session } from '@supabase/supabase-js';
import type { Offer } from '../types/offer';
import { crearOfertasDemo } from '../data/demoOffers';
import {
    createManualOffer,
    fetchOffers,
    updateOfferStatus,
    type CreateManualOfferPayload,
} from '../api/offers';

export function useOffers(session: Session | null) {
    const [error, setError] = useState<string | null>(null);
    const [offers, setOffers] = useState<Offer[]>(()=>session?[]:crearOfertasDemo());
    const [cargando, setCargando] = useState<boolean>(!!session);

    // Supabase renueva el token cada hora: lo guardamos en una ref para no recargar las ofertas en cada renovación
    const tokenRef = useRef<string | null>(session?.access_token ?? null);
    const usuarioId = session?.user.id ?? null;

    useEffect(() => {
        tokenRef.current = session?.access_token ?? null;
    }, [session]);

    const recargarOfertas = useCallback(async () => {
        if(!tokenRef.current){setOffers(crearOfertasDemo());setError(null);setCargando(false);return;}
        setCargando(true);
        setError(null);
        try {
            const data = await fetchOffers(tokenRef.current);
            setOffers(data);
        } catch (err) {
            console.error("Error cargando ofertas:", err);
            setError(err instanceof Error ? err.message : "Error de conexión con la API");
        } finally {
            setCargando(false);
        }
    }, []);

    // Recarga al entrar o salir de la sesión: el propietario recibe además fases, fecha de estado y notas
    useEffect(() => {
        let cancelado = false;
        // El Dashboard se remonta y borra todos sus estados al cambiar entre
        // propietario y demo. La zona pública no toca el endpoint real.
        if(!usuarioId) return;
        fetchOffers(tokenRef.current)
            .then((data) => {
                if (!cancelado) {
                    setOffers(data);
                    setError(null);
                }
            })
            .catch((err) => {
                if (!cancelado) {
                    console.error("Error cargando ofertas:", err);
                    setError(err instanceof Error ? err.message : "Error de conexión con la API");
                }
            })
            .finally(() => {
                if (!cancelado) setCargando(false);
            });
        return () => {
            cancelado = true;
        };
    }, [usuarioId]);

    function exigirToken(): string {
        const token = tokenRef.current;
        if (!token) throw new Error('Inicia sesión para modificar tus candidaturas');
        return token;
    }

    async function actualizarEstadoOferta(id: number, nuevoEstado: Offer['estado_candidatura']) {
        const res = await updateOfferStatus(exigirToken(), id, nuevoEstado);
        const fechaEstado = res.estado_actualizado_en ?? new Date().toISOString();
        setOffers(prev =>
            prev.map(oferta =>
                oferta.id === id
                    ? { ...oferta, estado_candidatura: nuevoEstado, estado_actualizado_en: fechaEstado }
                    : oferta,
            ),
        );
    }

    async function actualizarNotasOferta(id: number, notas: string) {
        await updateOfferStatus(exigirToken(), id, undefined, notas);
        setOffers(prev => prev.map(oferta => oferta.id === id ? { ...oferta, notas } : oferta));
    }

    async function crearOfertaManual(payload: CreateManualOfferPayload, puntuar = false): Promise<Offer> {
        const nueva = await createManualOffer(exigirToken(), payload, puntuar);
        setOffers(prev => [nueva, ...prev]);
        return nueva;
    }

    return {
        offers,
        cargando,
        error,
        recargarOfertas,
        actualizarEstadoOferta,
        actualizarNotasOferta,
        crearOfertaManual,
    };
}
