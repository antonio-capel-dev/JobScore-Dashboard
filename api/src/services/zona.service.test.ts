import { describe, expect, it } from 'vitest';
import { ajustarScorePorZona, ordenarYFiltrarListado, zonaDeOferta } from './zona.service';
import { aplicarReglasDuras, type ScoringResult } from './scoring.service';

const nota = (score: number): ScoringResult => ({
    score, veredicto: 'Quizas', tecnologiasCoincidentes: [], brechaPrincipal: '', recomendacion: '',
});
const malaga = { ubicacion: 'Málaga, Andalucía, España', modalidad: 'hibrido', titulo_puesto: 'Python Developer' };
const remota = { ubicacion: 'España', modalidad: 'remoto', titulo_puesto: 'Python Developer' };

describe('zona.service', () => {
    it('reconoce Málaga por ubicación o título, aunque el puesto sea remoto', () => {
        expect(zonaDeOferta(malaga)).toBe('malaga');
        expect(zonaDeOferta({ ...malaga, modalidad: 'remoto' })).toBe('malaga');
        expect(zonaDeOferta({ ...remota, titulo_puesto: 'Data Engineer (Málaga)' })).toBe('malaga');
        expect(zonaDeOferta({ ubicacion: 'Campanillas', modalidad: 'presencial' })).toBe('malaga');
        expect(zonaDeOferta(remota)).toBe('remoto');
        expect(zonaDeOferta({ ubicacion: 'Madrid', modalidad: 'no especificado' })).toBe('otra');
        expect(zonaDeOferta({})).toBe('otra');
    });

    it('a igual encaje deja a Málaga 20 puntos por delante de remoto', () => {
        expect(ajustarScorePorZona(malaga, nota(70)).score).toBe(80);
        expect(ajustarScorePorZona(remota, nota(70)).score).toBe(60);
        expect(ajustarScorePorZona(malaga, nota(96)).score).toBe(100);
    });

    it('ni oculta una remota válida ni rescata un descarte técnico de Málaga', () => {
        expect(ajustarScorePorZona(remota, nota(48)).score).toBe(45);
        expect(ajustarScorePorZona(malaga, nota(40)).score).toBe(40);
    });

    it('Málaga no se salta los topes por años de experiencia', () => {
        const oferta = { ...malaga, experiencia_requerida: '2 años', description: '' };
        expect(aplicarReglasDuras(oferta, ajustarScorePorZona(oferta, nota(72)))).toMatchObject({ score: 74, veredicto: 'Quizas' });
        const tres = { ...oferta, experiencia_requerida: '3 años' };
        expect(aplicarReglasDuras(tres, ajustarScorePorZona(tres, nota(90)))).toMatchObject({ score: 44, veredicto: 'No' });
    });

    describe('ordenarYFiltrarListado', () => {
        const ahora = Date.parse('2026-12-31T12:00:00Z');
        const filas = [
            { id: 1, ...remota, fecha_publicacion: '2026-12-30' },
            { id: 2, ...malaga, fecha_publicacion: '2026-12-10' },
            { id: 3, ...malaga, fecha_publicacion: '2026-08-01' },
            { id: 4, ...malaga, fecha_publicacion: '2026-12-28' },
            { id: 5, ...malaga, fecha_publicacion: null, fecha_scrape: null },
        ];
        const ids = (f?: Parameters<typeof ordenarYFiltrarListado>[1]) => ordenarYFiltrarListado(filas, f, ahora).map(x => x.id);

        it('devuelve todas, con Málaga reciente primero y el histórico al final', () => {
            expect(ids()).toEqual([2, 4, 1, 3, 5]);
        });
        it('filtra por zona, antigüedad y cantidad', () => {
            expect(ids({ zona: 'malaga', dias: 14 })).toEqual([4]);
            expect(ids({ zona: 'remoto' })).toEqual([1]);
            expect(ids({ limite: 2 })).toEqual([2, 4]);
        });
    });
});
