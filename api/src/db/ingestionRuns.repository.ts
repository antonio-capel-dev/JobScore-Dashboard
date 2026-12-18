import { supabase } from './supabaseClient';

export type OrigenIngesta = 'importacion_csv' | 'scraper';
export type EstadoIngesta = 'ok' | 'fallo';

export interface RegistroIngesta {
    portal: string;
    origen: OrigenIngesta;
    estado: EstadoIngesta;
    ejecutada_en?: string;
    recibidas: number | null;
    nuevas: number | null;
    duplicadas: number | null;
    descartadas_prefiltro: number | null;
    error_resumen?: string | null;
}

export interface FilaIngesta extends RegistroIngesta {
    ejecutada_en: string;
}

export async function registrarIngestas(registros: RegistroIngesta[]): Promise<void> {
    if (!registros.length) return;
    const { error } = await supabase.from('ingestion_runs').insert(registros);
    if (error) throw error;
}

export async function leerIngestasRecientes(dias = 7, ahora = Date.now()): Promise<FilaIngesta[]> {
    const desde = new Date(ahora - dias * 86_400_000).toISOString();
    const { data, error } = await supabase
        .from('ingestion_runs')
        .select('portal,origen,estado,ejecutada_en,recibidas,nuevas,duplicadas,descartadas_prefiltro,error_resumen')
        .gte('ejecutada_en', desde)
        .order('ejecutada_en', { ascending: false })
        .limit(500);
    if (error) throw error;
    return (data ?? []) as FilaIngesta[];
}
