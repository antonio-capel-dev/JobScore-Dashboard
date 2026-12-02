import { describe, it, expect, vi, afterEach } from 'vitest';
import {
    cruzarPalabrasClave,
    construirPromptKit,
    generarKitCandidatura,
    validarTextosKit,
    recortar,
    MAX_MENSAJE_RECLUTADOR,
    type OfertaParaKit,
} from './kitCandidatura.service';
import { LimiteProveedorError } from './scoring.service';

const oferta: OfertaParaKit = {
    titulo_puesto: 'Junior Data Engineer',
    empresa: 'DataCorp',
    ubicacion: 'Málaga',
    modalidad: 'hibrido',
    experiencia_requerida: null,
    stack_tecnologico: ['Python', 'Postgres', 'Airflow', 'node', 'Spark'],
    brecha_principal: 'Airflow',
};

describe('kitCandidatura.service', () => {
    describe('cruzarPalabrasClave', () => {
        it('separa lo que tiene el CV de lo que falta, con las palabras de la oferta', () => {
            const r = cruzarPalabrasClave(oferta.stack_tecnologico);
            expect(r.palabrasClaveQueTienes).toEqual(['Python', 'Postgres', 'node']);
            expect(r.palabrasClaveQueTeFaltan).toEqual(['Airflow', 'Spark']);
        });

        it('ignora mayúsculas, tildes, duplicados y vacíos', () => {
            const r = cruzarPalabrasClave(['PYTHON', 'python', '', '  ', 'Pandas', 'Node.js']);
            expect(r.palabrasClaveQueTienes).toEqual(['PYTHON', 'Pandas', 'Node.js']);
            expect(r.palabrasClaveQueTeFaltan).toEqual([]);
        });

        it('devuelve listas vacías si la oferta no trae stack', () => {
            expect(cruzarPalabrasClave(null)).toEqual({ palabrasClaveQueTienes: [], palabrasClaveQueTeFaltan: [] });
        });
    });

    describe('construirPromptKit', () => {
        it('incluye la oferta, el CV y la regla de no inventar', () => {
            const prompt = construirPromptKit(oferta, 'Buscamos perfil junior con Python.');
            expect(prompt).toContain('Junior Data Engineer');
            expect(prompt).toContain('Buscamos perfil junior con Python.');
            expect(prompt).toContain('No inventes experiencia');
            expect(prompt).toContain('JobScore');
        });

        it('avisa cuando no hay descripción', () => {
            expect(construirPromptKit(oferta)).toContain('No proporcionada');
        });
    });

    describe('validarTextosKit', () => {
        it('recorta el mensaje al límite de LinkedIn sin partir palabras', () => {
            const largo = 'palabra '.repeat(80);
            const r = validarTextosKit({ perfilAdaptado: 'a', carta: 'b', mensajeReclutador: largo });
            expect(r.mensajeReclutador.length).toBeLessThanOrEqual(MAX_MENSAJE_RECLUTADOR);
            expect(r.mensajeReclutador.endsWith('…')).toBe(true);
        });

        it('falla si el modelo no devuelve ningún texto', () => {
            expect(() => validarTextosKit({})).toThrow();
            expect(() => validarTextosKit(null)).toThrow();
        });

        it('convierte valores que no son texto en cadena vacía', () => {
            const r = validarTextosKit({ perfilAdaptado: 42, carta: 'ok', mensajeReclutador: ['x'] });
            expect(r).toEqual({ perfilAdaptado: '', carta: 'ok', mensajeReclutador: '' });
        });
    });

    describe('recortar', () => {
        it('deja igual un texto corto', () => {
            expect(recortar('hola', 10)).toBe('hola');
        });
    });

    describe('generarKitCandidatura', () => {
        afterEach(() => vi.unstubAllGlobals());

        it('combina el cruce determinista con los textos del modelo', async () => {
            const contenido = '```json\n{"perfilAdaptado":"Perfil","carta":"Carta","mensajeReclutador":"Hola"}\n```';
            vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
                ok: true, status: 200,
                json: async () => ({ choices: [{ message: { content: contenido } }] }),
            }));

            const kit = await generarKitCandidatura(oferta);
            expect(kit.palabrasClaveQueTeFaltan).toEqual(['Airflow', 'Spark']);
            expect(kit.carta).toBe('Carta');
            expect(kit.mensajeReclutador).toBe('Hola');
        });

        it('lanza LimiteProveedorError con 429', async () => {
            vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
                ok: false, status: 429,
                json: async () => ({ error: { message: 'rate limit' } }),
            }));
            await expect(generarKitCandidatura(oferta)).rejects.toBeInstanceOf(LimiteProveedorError);
        });

        it('falla si la respuesta llega vacía', async () => {
            vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
                ok: true, status: 200,
                json: async () => ({ choices: [{ message: { content: '' } }] }),
            }));
            await expect(generarKitCandidatura(oferta)).rejects.toThrow('vacía');
        });
    });
});
