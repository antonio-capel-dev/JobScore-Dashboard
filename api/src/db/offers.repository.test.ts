import { describe, it, expect, vi, beforeEach } from 'vitest';

const mockEq = vi.fn();
const mockUpdate = vi.fn();
const mockMaybeSingle = vi.fn();
const mockSelect = vi.fn();
const mockSingle = vi.fn();
const mockInsert = vi.fn();
const mockFrom = vi.fn();

vi.mock('./supabaseClient', () => ({
    supabase: {
        from: (...args: unknown[]) => mockFrom(...args),
    },
}));

import {
    actualizarEstadoCandidatura,
    existeOfertaPorUrl,
    guardarOfertaManual,
    obtenerIdOfertaPorUrl,
} from './offers.repository';

describe('offers.repository', () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    describe('actualizarEstadoCandidatura', () => {
        beforeEach(() => {
            mockEq.mockResolvedValue({ error: null });
            mockUpdate.mockReturnValue({ eq: mockEq });
            mockFrom.mockReturnValue({ update: mockUpdate });
        });

        it('guarda estado_actualizado_en cuando cambia el estado (incluido descartada)', async () => {
            const timestamp = await actualizarEstadoCandidatura(42, 'descartada');

            expect(mockFrom).toHaveBeenCalledWith('offers');
            expect(mockUpdate).toHaveBeenCalledTimes(1);
            const payload = mockUpdate.mock.calls[0][0] as Record<string, unknown>;
            expect(payload.estado_candidatura).toBe('descartada');
            expect(typeof payload.estado_actualizado_en).toBe('string');
            expect(Number.isNaN(Date.parse(payload.estado_actualizado_en as string))).toBe(false);
            expect(timestamp).toBe(payload.estado_actualizado_en);
            expect(mockEq).toHaveBeenCalledWith('id', 42);
        });

        it('NO modifica estado_actualizado_en cuando solo cambian las notas', async () => {
            const timestamp = await actualizarEstadoCandidatura(42, undefined, 'Llamada con RRHH el viernes');

            expect(mockUpdate).toHaveBeenCalledTimes(1);
            const payload = mockUpdate.mock.calls[0][0] as Record<string, unknown>;
            expect(payload).toEqual({ notas: 'Llamada con RRHH el viernes' });
            expect('estado_actualizado_en' in payload).toBe(false);
            expect(timestamp).toBeNull();
            expect(mockEq).toHaveBeenCalledWith('id', 42);
        });

        it('actualiza tanto estado_actualizado_en como notas cuando se envían ambos', async () => {
            await actualizarEstadoCandidatura(10, 'enviada', 'CV enviado por LinkedIn');

            const payload = mockUpdate.mock.calls[0][0] as Record<string, unknown>;
            expect(payload.estado_candidatura).toBe('enviada');
            expect(payload.notas).toBe('CV enviado por LinkedIn');
            expect(typeof payload.estado_actualizado_en).toBe('string');
        });
    });

    describe('obtenerIdOfertaPorUrl y existeOfertaPorUrl', () => {
        beforeEach(() => {
            mockSelect.mockReturnValue({ eq: mockEq });
            mockEq.mockReturnValue({ maybeSingle: mockMaybeSingle });
            mockFrom.mockReturnValue({ select: mockSelect });
        });

        it('devuelve el id y true cuando la URL ya existe', async () => {
            mockMaybeSingle.mockResolvedValue({ data: { id: 99 }, error: null });

            expect(await obtenerIdOfertaPorUrl('https://ejemplo.com/oferta')).toBe(99);
            expect(await existeOfertaPorUrl('https://ejemplo.com/oferta')).toBe(true);
        });

        it('devuelve null y false cuando la URL no existe', async () => {
            mockMaybeSingle.mockResolvedValue({ data: null, error: null });

            expect(await obtenerIdOfertaPorUrl('https://ejemplo.com/nueva')).toBeNull();
            expect(await existeOfertaPorUrl('https://ejemplo.com/nueva')).toBe(false);
        });
    });

    describe('guardarOfertaManual', () => {
        beforeEach(() => {
            mockSingle.mockResolvedValue({ data: { id: 123, fuente: 'manual' }, error: null });
            mockSelect.mockReturnValue({ single: mockSingle });
            mockInsert.mockReturnValue({ select: mockSelect });
            mockFrom.mockReturnValue({ insert: mockInsert });
        });

        it('guarda con fuente manual, fecha de hoy y sin score cuando no se pasa scoring', async () => {
            const hoy = new Date().toISOString().split('T')[0];

            const creada = await guardarOfertaManual({
                titulo_puesto: 'Junior AI Engineer',
                empresa: 'Acme AI',
                url_oferta: 'https://acme.ai/jobs/1',
                ubicacion: 'Málaga',
                modalidad: 'remoto',
                stack_tecnologico: ['Python', 'SQL'],
                estado_candidatura: 'enviada',
                notas: 'Recomendada por contacto',
            });

            expect(creada).toEqual({ id: 123, fuente: 'manual' });
            const fila = mockInsert.mock.calls[0][0] as Record<string, unknown>;
            expect(fila.fuente).toBe('manual');
            expect(fila.fecha_scrape).toBe(hoy);
            expect(fila.fecha_publicacion).toBe(hoy);
            expect(fila.score).toBeNull();
            expect(fila.encaja_perfil).toBeNull();
            expect(fila.estado_candidatura).toBe('enviada');
            expect(typeof fila.estado_actualizado_en).toBe('string');
            expect(fila.notas).toBe('Recomendada por contacto');
        });

        it('deja estado_actualizado_en en null si se crea sin estado inicial y guarda scoring si se aporta', async () => {
            await guardarOfertaManual(
                {
                    titulo_puesto: 'Data Engineer',
                    empresa: 'DataLab',
                    url_oferta: 'https://datalab.es/jobs/2',
                },
                {
                    score: 84,
                    veredicto: 'Si',
                    tecnologiasCoincidentes: ['Python'],
                    brechaPrincipal: 'Spark',
                    recomendacion: 'Aplicar cuanto antes',
                },
            );

            const fila = mockInsert.mock.calls[0][0] as Record<string, unknown>;
            expect(fila.estado_candidatura).toBeNull();
            expect(fila.estado_actualizado_en).toBeNull();
            expect(fila.score).toBe(84);
            expect(fila.encaja_perfil).toBe('Si');
            expect(fila.tecnologias_coincidentes).toEqual(['Python']);
        });
    });
});
