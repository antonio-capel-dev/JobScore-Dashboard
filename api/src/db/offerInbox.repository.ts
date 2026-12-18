import { supabase } from './supabaseClient';
import type { ParsedOffer } from '../services/csvImport.service';
import type { EntradaDecision } from '../services/decisionOferta.service';

export interface FilaBandeja {
    clave: string;
    oferta: ParsedOffer;
    prioridad: number;
    preferida: boolean;
    recibida_en?: string;
    puntuada_en: string | null;
}

type Captura = Omit<FilaBandeja, 'puntuada_en' | 'recibida_en'>;

export async function guardarEnBandeja(filas: Captura[]): Promise<number> {
    let insertadas = 0;
    for (let i = 0; i < filas.length; i += 50) {
        const { data, error } = await supabase.from('offer_inbox')
            .upsert(filas.slice(i, i + 50), { onConflict: 'clave', ignoreDuplicates: true }).select('clave');
        if (error) throw error;
        insertadas += data.length;
    }
    return insertadas;
}

export async function pendientesBandeja(limite: number): Promise<{ filas: FilaBandeja[]; total: number }> {
    if (limite === 0) {
        const { count, error } = await supabase.from('offer_inbox')
            .select('clave', { count: 'exact', head: true }).is('puntuada_en', null);
        if (error) throw error;
        return { filas: [], total: count ?? 0 };
    }
    const { data, error, count } = await supabase.from('offer_inbox')
        .select('clave,oferta,prioridad,preferida,puntuada_en', { count: 'exact' })
        .is('puntuada_en', null).order('prioridad', { ascending: false })
        .order('preferida', { ascending: false }).order('recibida_en', { ascending: true })
        .order('clave').limit(limite);
    if (error) throw error;
    return { filas: data as FilaBandeja[], total: count ?? 0 };
}

export async function marcarPuntuada(clave: string): Promise<void> {
    const { error } = await supabase.from('offer_inbox').update({ puntuada_en: new Date().toISOString() })
        .eq('clave', clave).is('puntuada_en', null);
    if (error) throw error;
}

// Conserva la evidencia de captura por separado de las fichas públicas. Nunca sirve el texto bruto.
export async function leerEntradasDecision(): Promise<{
    capturas: FilaBandeja[];
    ofertas: EntradaDecision[];
    pendientes: number;
}> {
    const [capturas, existentes, cola] = await Promise.all([
        supabase.from('offer_inbox').select('clave,oferta,prioridad,preferida,recibida_en,puntuada_en')
            .order('recibida_en', { ascending: false }).limit(500),
        supabase.from('offers').select('url_oferta,empresa,titulo_puesto,fuente,ubicacion,modalidad,fecha_scrape,fecha_publicacion,experiencia_requerida,estado_candidatura')
            .order('created_at', { ascending: false }).limit(500),
        pendientesBandeja(0),
    ]);
    if (capturas.error) throw capturas.error;
    if (existentes.error) throw existentes.error;
    return {
        capturas: capturas.data as FilaBandeja[],
        ofertas: existentes.data as EntradaDecision[],
        pendientes: cola.total,
    };
}
