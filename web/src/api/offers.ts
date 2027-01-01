import type { EstadoCandidatura, Offer } from "../types/offer";

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:3000';

// Las escrituras van firmadas con el token de Supabase del propietario; la lectura funciona también sin él
function cabeceras(token?: string | null, extra: Record<string, string> = {}): Record<string, string> {
    return token ? { ...extra, Authorization: `Bearer ${token}` } : extra;
}

async function lanzarSiFalla(respuesta: Response, contexto: string) {
    if (respuesta.ok) return;
    const datos = await respuesta.json().catch(() => ({}));
    throw new Error(datos.error || `${contexto} (HTTP ${respuesta.status})`);
}

export async function fetchOffers(token?: string | null): Promise<Offer[]> {
    if(!token) throw new Error('El catálogo real requiere sesión propietaria');
    const respuesta = await fetch(`${API_URL}/offers`, { headers: cabeceras(token),cache:'no-store' });
    await lanzarSiFalla(respuesta, 'No se pudieron cargar las ofertas');
    return respuesta.json();
}

export async function fetchOwnerRole(token: string, signal?:AbortSignal): Promise<boolean> {
    const respuesta=await fetch(`${API_URL}/auth/role`,{headers:cabeceras(token),signal,cache:'no-store'});
    await lanzarSiFalla(respuesta,'No se pudo verificar el acceso');
    return (await respuesta.json()).role==='owner';
}

export interface UpdateStatusResult {
    mensaje: string;
    estado_actualizado_en?: string | null;
}

export async function updateOfferStatus(
    token: string,
    id: number,
    estado?: Offer['estado_candidatura'],
    notas?: string | null,
): Promise<UpdateStatusResult> {
    const body: Record<string, unknown> = {};
    if (estado !== undefined) body.estado_candidatura = estado;
    if (notas !== undefined) body.notas = notas;
    const respuesta = await fetch(`${API_URL}/offers/${id}/status`, {
        method: 'PATCH',
        headers: cabeceras(token, { 'Content-Type': 'application/json' }),
        body: JSON.stringify(body),
    });
    await lanzarSiFalla(respuesta, 'No se pudo guardar el cambio');
    return respuesta.json();
}

export interface CreateManualOfferPayload {
    titulo_puesto: string;
    empresa: string;
    url_oferta: string;
    ubicacion?: string;
    modalidad?: string;
    stack_tecnologico?: string[];
    estado_candidatura?: EstadoCandidatura | null;
    notas?: string | null;
}

export async function createManualOffer(
    token: string,
    payload: CreateManualOfferPayload,
    puntuar = false,
): Promise<Offer> {
    const query = puntuar ? '?puntuar=true' : '';
    const respuesta = await fetch(`${API_URL}/offers/manual${query}`, {
        method: 'POST',
        headers: cabeceras(token, { 'Content-Type': 'application/json' }),
        body: JSON.stringify(payload),
    });
    await lanzarSiFalla(respuesta, 'No se pudo guardar la oferta manual');
    return respuesta.json();
}

export interface UploadResult {
    jobId: string;
    mensaje: string;
    total: number;
}

export async function uploadOffersCsv(token: string, csvText: string): Promise<UploadResult> {
    const respuesta = await fetch(`${API_URL}/offers/upload`, {
        method: 'POST',
        headers: cabeceras(token, { 'Content-Type': 'application/json' }),
        body: JSON.stringify({ csvText }),
    });
    await lanzarSiFalla(respuesta, 'Error al procesar el archivo CSV');
    return respuesta.json();
}

export interface ImportJob {
    status: 'processing' | 'completed' | 'failed';
    total: number;
    saved: number;
    duplicates: number;
    discarded: number;
    errors: number;
    message: string;
}

export async function fetchImportJob(token: string, jobId: string): Promise<ImportJob> {
    const respuesta = await fetch(`${API_URL}/offers/import-jobs/${encodeURIComponent(jobId)}`, {
        headers: cabeceras(token),
    });
    await lanzarSiFalla(respuesta, 'No se pudo consultar el estado de la importación');
    return respuesta.json();
}

export interface KitCandidatura {
    palabrasClaveQueTienes: string[];
    palabrasClaveQueTeFaltan: string[];
    perfilAdaptado: string;
    carta: string;
    mensajeReclutador: string;
}

/** Pide a la API el kit de candidatura de una oferta. Solo funciona con la sesión del propietario. */
export async function generarKitCandidatura(token: string, id: number, descripcion?: string): Promise<KitCandidatura> {
    const respuesta = await fetch(`${API_URL}/offers/${id}/kit`, {
        method: 'POST',
        headers: cabeceras(token, { 'Content-Type': 'application/json' }),
        body: JSON.stringify(descripcion?.trim() ? { descripcion: descripcion.trim() } : {}),
    });
    await lanzarSiFalla(respuesta, 'No se pudo generar el kit');
    return respuesta.json();
}

export interface DecisionOferta {
    clave: string;
    puesto: string;
    empresa: string;
    fuente: string | null;
    fecha: string | null;
    url: string;
    pendiente: boolean;
    accion: 'postular' | 'aclarar' | 'descartar';
    motivo: string;
    evidencia: string | null;
}

export type EstadoCaptacion =
    | 'fallo'
    | 'no_se_ejecuto'
    | 'sin_datos_origen'
    | 'sin_novedades'
    | 'con_novedades';

export type EstadoScraper = 'ejecutado' | 'fallo' | 'sin_datos_scraper';

export interface ResumenPortal7d {
    portal: string;
    etiqueta: string;
    estado: EstadoCaptacion;
    estadoScraper: EstadoScraper;
    tipoUltimaCorrecta: 'importacion_csv' | 'scraper' | null;
    ultimaCorrectaEn: string | null;
    ultimoFalloEn: string | null;
    errorUltimoFallo: string | null;
    recibidas: number | null;
    nuevas: number | null;
    duplicadas: number | null;
    descartadasPrefiltro: number | null;
    pendientes: number;
    decisiones: {
        postular: number;
        aclarar: number;
        descartar: number;
    };
}

export interface BandejaDecisiones {
    prioritarias: DecisionOferta[];
    descartes: DecisionOferta[];
    pendientes: number;
    captacion: ResumenPortal7d[];
}

export async function fetchDecisionInbox(token: string, signal?: AbortSignal): Promise<BandejaDecisiones> {
    const respuesta = await fetch(`${API_URL}/offers/decision-inbox`, { headers: cabeceras(token), signal });
    await lanzarSiFalla(respuesta, 'No se pudo cargar la bandeja');
    return respuesta.json();
}
