import { supabase } from "./supabaseClient";
import { ParsedOffer } from "../services/csvImport.service";
import { ScoringResult } from "../services/scoring.service";

export interface OfertaExistenteClave {
    url_oferta: string;
    empresa: string;
    titulo_puesto: string;
    ubicacion: string | null;
    fuente: string | null;
}

export type EstadoCandidatura = 'enviada' | 'respuesta' | 'entrevista' | 'oferta' | 'descartada';

export interface ManualOfferInput {
    titulo_puesto: string;
    empresa: string;
    url_oferta: string;
    ubicacion?: string;
    modalidad?: string;
    stack_tecnologico?: string[];
    estado_candidatura?: EstadoCandidatura | null;
    notas?: string | null;
}

export async function obtenerIdOfertaPorUrl(url: string): Promise<number | null> {
    const { data, error } = await supabase
        .from('offers')
        .select('id')
        .eq('url_oferta', url)
        .maybeSingle();

    if (error) {
        console.log('Error comprobando existencia por URL:', error);
        return null;
    }

    return data ? Number(data.id) : null;
}

export async function existeOfertaPorUrl(url: string): Promise<boolean> {
    const id = await obtenerIdOfertaPorUrl(url);
    return id !== null;
}

/**
 * Devuelve las columnas mínimas necesarias para deduplicar ofertas nuevas contra
 * las ya almacenadas (tanto por URL como por empresa + título normalizado) en una sola consulta.
 */
export async function obtenerOfertasExistentesClaves(): Promise<OfertaExistenteClave[]> {
    const { data, error } = await supabase
        .from('offers')
        .select('url_oferta, empresa, titulo_puesto, ubicacion, fuente');

    if (error) {
        console.log('Error obteniendo claves de ofertas existentes:', error);
        return [];
    }

    return (data ?? []) as OfertaExistenteClave[];
}

// Puestos guardados en los últimos días, para detectar la misma oferta publicada en otro portal con otra URL
export async function obtenerPuestosRecientes(dias = 45): Promise<{ titulo_puesto: string; empresa: string | null }[]> {
    const desde = new Date(Date.now() - dias * 24 * 60 * 60 * 1000).toISOString();
    const { data, error } = await supabase
        .from('offers')
        .select('titulo_puesto, empresa')
        .gte('created_at', desde);

    if (error) {
        console.log('Error leyendo puestos recientes:', error);
        return [];
    }

    return data ?? [];
}

export async function actualizarEstadoCandidatura(
    id: number,
    estado?: string | null,
    notas?: string | null,
): Promise<string | null> {
    const payload: Record<string, string | null> = {};
    let estadoActualizadoEn: string | null = null;

    if (estado !== undefined) {
        payload.estado_candidatura = estado;
        estadoActualizadoEn = new Date().toISOString();
        payload.estado_actualizado_en = estadoActualizadoEn;
    }
    if (notas !== undefined) {
        payload.notas = notas;
    }

    const { error } = await supabase
        .from('offers')
        .update(payload)
        .eq('id', id);

    if (error) {
        console.log('Error actualizando estado/notas:', error);
    }

    return estadoActualizadoEn;
}

export async function guardarOferta(offer: ParsedOffer, scoring: ScoringResult) {
    const { error } = await supabase.from('offers').insert({
        fecha_scrape: offer.fecha_scrape,
        fuente: offer.fuente,
        fecha_publicacion: offer.fecha_publicacion,
        empresa: offer.empresa,
        titulo_puesto: offer.titulo_puesto,
        categoria: offer.categoria,
        encaja_perfil: scoring.veredicto || offer.encaja_perfil,
        ubicacion: offer.ubicacion,
        modalidad: offer.modalidad,
        salario_min: offer.salario_min,
        salario_max: offer.salario_max,
        experiencia_requerida: offer.experiencia_requerida,
        stack_tecnologico: offer.stack_tecnologico,
        nivel_ingles: offer.nivel_ingles,
        url_oferta: offer.url_oferta,
        score: scoring.score,
        tecnologias_coincidentes: scoring.tecnologiasCoincidentes,
        brecha_principal: scoring.brechaPrincipal,
        recomendacion: scoring.recomendacion,
    });

    if (error) {
        throw error;
    }
}

export async function guardarOfertaManual(datos: ManualOfferInput, scoring?: ScoringResult | null) {
    const hoy = new Date().toISOString().split('T')[0];
    const estadoInicial = datos.estado_candidatura ?? null;
    const estadoActualizadoEn = estadoInicial ? new Date().toISOString() : null;

    const fila = {
        fecha_scrape: hoy,
        fecha_publicacion: hoy,
        fuente: 'manual',
        empresa: datos.empresa,
        titulo_puesto: datos.titulo_puesto,
        categoria: 'IA' as const,
        encaja_perfil: scoring ? scoring.veredicto : null,
        ubicacion: datos.ubicacion || 'No especificada',
        modalidad: datos.modalidad || 'no especificado',
        salario_min: null,
        salario_max: null,
        experiencia_requerida: null,
        stack_tecnologico: datos.stack_tecnologico ?? [],
        nivel_ingles: 'no especificado',
        url_oferta: datos.url_oferta,
        score: scoring ? scoring.score : null,
        tecnologias_coincidentes: scoring ? scoring.tecnologiasCoincidentes : [],
        brecha_principal: scoring ? scoring.brechaPrincipal : null,
        recomendacion: scoring ? scoring.recomendacion : null,
        estado_candidatura: estadoInicial,
        estado_actualizado_en: estadoActualizadoEn,
        notas: datos.notas ?? null,
    };

    const { data, error } = await supabase
        .from('offers')
        .insert(fila)
        .select('*')
        .single();

    if (error) {
        throw error;
    }

    return data;
}

export async function obtenerOfertas() {
    // Las descartadas por la IA (score < 45) se guardan solo para no volver a puntuarlas; no se muestran
    const { data, error } = await supabase
        .from('offers')
        .select("*")
        .or('score.is.null,score.gte.45')
        .order('created_at', { ascending: false });

    if (error) {
        console.log('Error buscando ofertas:', error);
        return [];
    }

    return data;
}

// Purga de ofertas con bajo score (< 45) que no tengan candidatura activa.
// Ojo: lo purgado vuelve a puntuarse (y a gastar cupo del modelo) si llega en una subida posterior.
/** Una oferta por id, o null si no existe. Solo lectura. */
export async function obtenerOfertaPorId(id: number) {
    const { data, error } = await supabase
        .from('offers')
        .select('id, titulo_puesto, empresa, ubicacion, modalidad, experiencia_requerida, stack_tecnologico, brecha_principal')
        .eq('id', id)
        .maybeSingle();

    if (error) {
        throw error;
    }
    return data;
}

export async function purgarOfertasDescartadas(): Promise<number> {
    const { data, error } = await supabase
        .from('offers')
        .delete()
        .lt('score', 45)
        .is('estado_candidatura', null)
        .select('id');

    if (error) {
        console.error('Error purgando ofertas de bajo score:', error);
        return 0;
    }

    return data ? data.length : 0;
}
