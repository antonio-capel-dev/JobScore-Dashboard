import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { Request, Response } from 'express';

vi.mock('../db/supabaseClient', () => ({ supabase: {} }));

vi.mock('../db/offers.repository', () => ({
    actualizarEstadoCandidatura: vi.fn(),
    existeOfertaPorUrl: vi.fn(),
    obtenerIdOfertaPorUrl: vi.fn(),
    guardarOfertaManual: vi.fn(),
    obtenerOfertas: vi.fn(),
    purgarOfertasDescartadas: vi.fn(),
}));

vi.mock('../db/offerInbox.repository', () => ({
    leerEntradasDecision: vi.fn(),
}));

vi.mock('../db/ingestionRuns.repository', () => ({
    registrarIngestas: vi.fn(),
    leerIngestasRecientes: vi.fn(),
}));

vi.mock('../services/pipeline.service', async (importOriginal) => {
    const original = await importOriginal<typeof import('../services/pipeline.service')>();
    return {
        ...original,
        capturarOfertas: vi.fn(),
        puntuarBandeja: vi.fn(),
    };
});

vi.mock('../services/scoring.service', async (importOriginal) => {
    const original = await importOriginal<typeof import('../services/scoring.service')>();
    return { ...original, scoreOffer: vi.fn() };
});

vi.mock('../middleware/auth', () => ({
    apiKeyValida: vi.fn(),
    identificarSolicitante: vi.fn(),
}));

import {
    createManualOffer,
    getDecisionInbox,
    getOffers,
    getRole,
    leerFiltroListado,
    updateOfferStatus,
    uploadOffersCsv,
    validarOfertaManual,
} from './offers.controller';
import {
    actualizarEstadoCandidatura,
    existeOfertaPorUrl,
    guardarOfertaManual,
    obtenerIdOfertaPorUrl,
    obtenerOfertas,
} from '../db/offers.repository';
import { leerEntradasDecision } from '../db/offerInbox.repository';
import { leerIngestasRecientes, registrarIngestas } from '../db/ingestionRuns.repository';
import { capturarOfertas } from '../services/pipeline.service';
import { scoreOffer } from '../services/scoring.service';
import { apiKeyValida, identificarSolicitante } from '../middleware/auth';

function mockRes() {
    const res = {
        statusCode: 200,
        headers: {} as Record<string, string>,
        body: undefined as unknown,
        status(code: number) {
            this.statusCode = code;
            return this;
        },
        json(payload: unknown) {
            this.body = payload;
            return this;
        },
        setHeader(k: string, v: string) {
            this.headers[k] = v;
        },
        set(k: string, v: string) {
            this.headers[k] = v;
            return this;
        },
    };
    return res;
}

describe('offers.controller', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        vi.mocked(apiKeyValida).mockReturnValue(false);
    });

    describe('updateOfferStatus', () => {
        it('acepta el nuevo estado "descartada" y devuelve estado_actualizado_en', async () => {
            vi.mocked(actualizarEstadoCandidatura).mockResolvedValue('2026-12-02T10:00:00.000Z');
            const req = { params: { id: '15' }, body: { estado_candidatura: 'descartada' } } as unknown as Request;
            const res = mockRes();

            await updateOfferStatus(req, res as unknown as Response);

            expect(res.statusCode).toBe(200);
            expect(actualizarEstadoCandidatura).toHaveBeenCalledWith(15, 'descartada', undefined);
            expect(res.body).toEqual({
                mensaje: 'Oferta actualizada con éxito',
                estado_actualizado_en: '2026-12-02T10:00:00.000Z',
            });
        });

        it('rechaza un estado no válido con 400', async () => {
            const req = { params: { id: '15' }, body: { estado_candidatura: 'rechazada_invalida' } } as unknown as Request;
            const res = mockRes();

            await updateOfferStatus(req, res as unknown as Response);

            expect(res.statusCode).toBe(400);
            expect(actualizarEstadoCandidatura).not.toHaveBeenCalled();
        });

        it('permite actualizar solo notas sin tocar el estado', async () => {
            vi.mocked(actualizarEstadoCandidatura).mockResolvedValue(null);
            const req = { params: { id: '15' }, body: { notas: 'Buen ambiente en el equipo' },get:()=>undefined } as unknown as Request;
            const res = mockRes();

            await updateOfferStatus(req, res as unknown as Response);

            expect(res.statusCode).toBe(200);
            expect(actualizarEstadoCandidatura).toHaveBeenCalledWith(15, undefined, 'Buen ambiente en el equipo');
            expect(res.body).toEqual({ mensaje: 'Oferta actualizada con éxito' });
        });
        it('la clave de ingesta no puede sobrescribir o borrar notas existentes ni editar fase en un lote mixto',async()=>{
            vi.mocked(apiKeyValida).mockReturnValue(true);
            for(const notes of ['reemplazo',null]){
                const req={params:{id:'15'},body:{notas:notes,estado_candidatura:'enviada'},get:()=> 'fixture-key'} as unknown as Request;
                const res=mockRes();await updateOfferStatus(req,res as unknown as Response);
                expect(res.statusCode).toBe(403);
            }
            expect(actualizarEstadoCandidatura).not.toHaveBeenCalled();
        });
    });

    describe('validarOfertaManual', () => {
        it('valida campos obligatorios y formato http(s) de url_oferta', () => {
            expect(validarOfertaManual({}).ok).toBe(false);
            expect(validarOfertaManual({ titulo_puesto: 'Dev', empresa: 'Acme' }).ok).toBe(false);
            expect(
                validarOfertaManual({
                    titulo_puesto: 'Dev',
                    empresa: 'Acme',
                    url_oferta: 'ftp://ejemplo.com/1',
                }).ok,
            ).toBe(false);
            expect(
                validarOfertaManual({
                    titulo_puesto: 'Dev',
                    empresa: 'Acme',
                    url_oferta: 'no-es-una-url',
                }).ok,
            ).toBe(false);
            expect(
                validarOfertaManual({
                    titulo_puesto: 'Dev',
                    empresa: 'Acme',
                    url_oferta: 'https://ejemplo.com/1',
                    estado_candidatura: 'inventado',
                }).ok,
            ).toBe(false);
            expect(
                validarOfertaManual({
                    titulo_puesto: 'Dev',
                    empresa: 'Acme',
                    url_oferta: 'https://ejemplo.com/1',
                    stack_tecnologico: 'Python',
                }).ok,
            ).toBe(false);
        });

        it('acepta un payload válido con estado descartada y limpia espacios', () => {
            const res = validarOfertaManual({
                titulo_puesto: '  Junior Data Engineer  ',
                empresa: '  DataCo ',
                url_oferta: 'https://dataco.es/jobs/42',
                stack_tecnologico: [' Python ', 'SQL', ''],
                estado_candidatura: 'descartada',
                notas: '  Fuera de rango salarial  ',
            });

            expect(res.ok).toBe(true);
            if (res.ok) {
                expect(res.datos).toMatchObject({
                    titulo_puesto: 'Junior Data Engineer',
                    empresa: 'DataCo',
                    url_oferta: 'https://dataco.es/jobs/42',
                    stack_tecnologico: ['Python', 'SQL'],
                    estado_candidatura: 'descartada',
                    notas: 'Fuera de rango salarial',
                });
            }
        });
    });

    describe('createManualOffer', () => {
        const payloadValido = {
            titulo_puesto: 'Junior AI Engineer',
            empresa: 'GenAI Corp',
            url_oferta: 'https://genaicorp.com/jobs/1',
            ubicacion: 'Málaga',
            modalidad: 'remoto',
            stack_tecnologico: ['Python', 'FastAPI'],
            estado_candidatura: 'enviada',
            notas: 'Enviada por referral',
        };

        it('devuelve 400 si faltan campos obligatorios o la URL no es válida', async () => {
            const req = { body: { titulo_puesto: 'Solo título' }, query: {} } as unknown as Request;
            const res = mockRes();

            await createManualOffer(req, res as unknown as Response);

            expect(res.statusCode).toBe(400);
            expect(existeOfertaPorUrl).not.toHaveBeenCalled();
        });

        it('devuelve 409 con el id existente si la URL ya está registrada', async () => {
            vi.mocked(existeOfertaPorUrl).mockResolvedValue(true);
            vi.mocked(obtenerIdOfertaPorUrl).mockResolvedValue(77);

            const req = { body: payloadValido, query: {} } as unknown as Request;
            const res = mockRes();

            await createManualOffer(req, res as unknown as Response);

            expect(res.statusCode).toBe(409);
            expect(res.body).toEqual({
                error: 'Ya existe una oferta registrada con esa URL',
                id: 77,
            });
            expect(guardarOfertaManual).not.toHaveBeenCalled();
            expect(scoreOffer).not.toHaveBeenCalled();
        });

        it('guarda la oferta manual SIN llamar a scoreOffer por defecto', async () => {
            vi.mocked(existeOfertaPorUrl).mockResolvedValue(false);
            vi.mocked(guardarOfertaManual).mockResolvedValue({ id: 201, fuente: 'manual', ...payloadValido });

            const req = { body: payloadValido, query: {} } as unknown as Request;
            const res = mockRes();

            await createManualOffer(req, res as unknown as Response);

            expect(res.statusCode).toBe(201);
            expect(scoreOffer).not.toHaveBeenCalled();
            expect(guardarOfertaManual).toHaveBeenCalledWith(expect.objectContaining({
                titulo_puesto: 'Junior AI Engineer',
                empresa: 'GenAI Corp',
                url_oferta: 'https://genaicorp.com/jobs/1',
            }), null);
        });

        it('llama a scoreOffer únicamente cuando ?puntuar=true', async () => {
            vi.mocked(existeOfertaPorUrl).mockResolvedValue(false);
            const resultadoScoring = {
                score: 86,
                veredicto: 'Si' as const,
                tecnologiasCoincidentes: ['Python', 'FastAPI'],
                brechaPrincipal: '',
                recomendacion: 'Aplicar',
            };
            vi.mocked(scoreOffer).mockResolvedValue(resultadoScoring);
            vi.mocked(guardarOfertaManual).mockResolvedValue({ id: 202, fuente: 'manual', score: 86 });

            const req = { body: payloadValido, query: { puntuar: 'true' } } as unknown as Request;
            const res = mockRes();

            await createManualOffer(req, res as unknown as Response);

            expect(res.statusCode).toBe(201);
            expect(scoreOffer).toHaveBeenCalledTimes(1);
            expect(guardarOfertaManual).toHaveBeenCalledWith(
                expect.objectContaining({ titulo_puesto: 'Junior AI Engineer' }),
                resultadoScoring,
            );
        });
    });

    describe('getOffers (catálogo privado)', () => {
        const filaBd = {
            id: 1,
            titulo_puesto: 'Junior Data Engineer',
            empresa: 'DataCo',
            score: 80,
            estado_candidatura: 'enviada',
            estado_actualizado_en: '2026-12-01T08:00:00.000Z',
            notas: 'Privada',
            recomendacion: 'Estratégica',
            brecha_principal: 'Privada',
            columna_futura: 'No divulgar',
        };
        const req={get:()=>undefined,query:{}} as unknown as Request;

        it('devuelve estado_actualizado_en para el propietario', async () => {
            vi.mocked(obtenerOfertas).mockResolvedValue([filaBd]);
            vi.mocked(identificarSolicitante).mockResolvedValue('propietario');
            const res = mockRes();

            await getOffers(req, res as unknown as Response);

            expect(res.body).toEqual([filaBd]);
            expect(res.headers['Cache-Control']).toBe('private, no-store');
            expect(identificarSolicitante).toHaveBeenCalledWith(req,false);
        });

        it('no consulta ni devuelve ofertas reales al visitante', async () => {
            vi.mocked(obtenerOfertas).mockResolvedValue([filaBd]);
            vi.mocked(identificarSolicitante).mockResolvedValue('anonimo');
            const res = mockRes();

            await getOffers(req, res as unknown as Response);

            expect(res.statusCode).toBe(401);
            expect(obtenerOfertas).not.toHaveBeenCalled();
            expect(res.headers['Cache-Control']).toBe('private, no-store');
        });
        it('una cuenta autenticada ajena no es dueña',async()=>{
            vi.mocked(identificarSolicitante).mockResolvedValue('otro');
            const res=mockRes();await getOffers(req,res as unknown as Response);
            expect(res.statusCode).toBe(403);expect(obtenerOfertas).not.toHaveBeenCalled();
        });
        it('la clave de ingesta solo recibe campos de oferta permitidos',async()=>{
            vi.mocked(apiKeyValida).mockReturnValue(true);
            vi.mocked(identificarSolicitante).mockResolvedValue('anonimo');
            vi.mocked(obtenerOfertas).mockResolvedValue([filaBd]);
            const res=mockRes();await getOffers(req,res as unknown as Response);
            expect(res.body).toEqual([{id:1,titulo_puesto:'Junior Data Engineer',empresa:'DataCo'}]);
        });
        it('un error de autenticación falla en cerrado',async()=>{
            vi.mocked(identificarSolicitante).mockRejectedValueOnce(new Error('auth unavailable'));
            const res=mockRes();await getOffers(req,res as unknown as Response);
            expect(res.statusCode).toBe(503);expect(obtenerOfertas).not.toHaveBeenCalled();
        });
        it('el rol de la web exige sesión propietaria y no acepta la clave de ingesta',async()=>{
            vi.mocked(apiKeyValida).mockReturnValue(true);
            vi.mocked(identificarSolicitante).mockResolvedValue('anonimo');
            const visitor=mockRes();await getRole(req,visitor as unknown as Response);
            expect(visitor.body).toEqual({role:'visitor'});expect(identificarSolicitante).toHaveBeenCalledWith(req,false);
            vi.mocked(identificarSolicitante).mockResolvedValue('propietario');
            const owner=mockRes();await getRole(req,owner as unknown as Response);
            expect(owner.body).toEqual({role:'owner'});expect(owner.headers['Cache-Control']).toBe('private, no-store');
        });
    });

    describe('leerFiltroListado', () => {
        it('acepta filtros válidos e ignora los que no lo son', () => {
            expect(leerFiltroListado({ zona: 'malaga', dias: '14', limite: '25' })).toEqual({ zona: 'malaga', dias: 14, limite: 25 });
            expect(leerFiltroListado({ zona: 'madrid', dias: '-1', limite: 'x' })).toEqual({});
            expect(leerFiltroListado()).toEqual({});
        });
    });

    describe('uploadOffersCsv y getDecisionInbox (observabilidad de ingesta)', () => {
        it('registra estado fallo (y nunca 0 ofertas) cuando falla la captura en base de datos', async () => {
            vi.mocked(capturarOfertas).mockRejectedValueOnce(new Error('Supabase timeout'));
            const csvText = [
                'fuente,empresa,titulo_puesto,ubicacion,modalidad,url_oferta',
                'InfoJobs,DataSur,Junior Python,Málaga,remoto,https://www.infojobs.net/malaga/py/of-i' + 'a'.repeat(32),
            ].join('\n');
            const req = { body: { csvText } } as unknown as Request;
            const res = mockRes();

            await uploadOffersCsv(req, res as unknown as Response);

            expect(res.statusCode).toBe(503);
            expect(registrarIngestas).toHaveBeenCalledWith([
                expect.objectContaining({
                    portal: 'infojobs',
                    origen: 'importacion_csv',
                    estado: 'fallo',
                    recibidas: null,
                    nuevas: null,
                    duplicadas: null,
                }),
            ]);
        });

        it('registra estado fallo (y nunca 0 ofertas) cuando el CSV está corrupto', async () => {
            const req = { body: { csvText: '"sin cerrar', portal: 'InfoJobs' } } as unknown as Request;
            const res = mockRes();

            await uploadOffersCsv(req, res as unknown as Response);

            expect(res.statusCode).toBe(400);
            expect(registrarIngestas).toHaveBeenCalledWith([
                expect.objectContaining({
                    portal: 'infojobs',
                    origen: 'importacion_csv',
                    estado: 'fallo',
                    recibidas: null,
                    nuevas: null,
                    duplicadas: null,
                }),
            ]);
        });

        it('incluye captacion de 7 días en la bandeja privada sin caché', async () => {
            vi.mocked(leerEntradasDecision).mockResolvedValue({
                capturas: [],
                ofertas: [],
                pendientes: 0,
            });
            vi.mocked(leerIngestasRecientes).mockResolvedValue([{
                portal: 'infojobs',
                origen: 'importacion_csv',
                estado: 'ok',
                ejecutada_en: new Date().toISOString(),
                recibidas: 30,
                nuevas: 0,
                duplicadas: 30,
                descartadas_prefiltro: 0,
            }]);
            const res = mockRes();

            await getDecisionInbox({} as Request, res as unknown as Response);

            expect(res.statusCode).toBe(200);
            expect(res.headers['Cache-Control']).toBe('private, no-store');
            expect(res.body).toMatchObject({
                pendientes: 0,
                captacion: [
                    expect.objectContaining({
                        portal: 'infojobs',
                        estado: 'sin_novedades',
                        estadoScraper: 'sin_datos_scraper',
                        recibidas: 30,
                        nuevas: 0,
                        duplicadas: 30,
                    }),
                ],
            });
        });
    });
});
