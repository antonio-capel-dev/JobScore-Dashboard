import { describe, it, expect } from 'vitest';
import { vistaPublica } from './offerVisibility';

describe('offerVisibility', () => {
    describe('vistaPublica', () => {
        const oferta = {
            id: 7,
            empresa: 'Empresa Demo',
            titulo_puesto: 'Junior Data Engineer',
            score: 82,
            brecha_principal: 'Experiencia insuficiente',
            recomendacion: 'Aplicar',
            estado_candidatura: 'entrevista',
            estado_actualizado_en: '2026-12-01T10:00:00.000Z',
            notas: 'Entrevista técnica el jueves con el Tech Lead',
        };

        it('oculta la fase de la candidatura, la fecha de cambio de estado y la valoración personal', () => {
            const publica = vistaPublica(oferta);
            expect(publica.estado_candidatura).toBeNull();
            expect(publica.estado_actualizado_en).toBeNull();
            expect(publica.notas).toBeNull();
            expect(publica.brecha_principal).toBeNull();
            expect(publica.recomendacion).toBeNull();
        });

        it('conserva el resto de datos de la oferta', () => {
            const publica = vistaPublica(oferta);
            expect(publica).toMatchObject({ id: 7, empresa: 'Empresa Demo', titulo_puesto: 'Junior Data Engineer', score: 82 });
        });

        it('no modifica el objeto original', () => {
            vistaPublica(oferta);
            expect(oferta.estado_candidatura).toBe('entrevista');
            expect(oferta.estado_actualizado_en).toBe('2026-12-01T10:00:00.000Z');
            expect(oferta.notas).toBe('Entrevista técnica el jueves con el Tech Lead');
            expect(oferta.brecha_principal).toBe('Experiencia insuficiente');
            expect(oferta.recomendacion).toBe('Aplicar');
        });
    });
});
