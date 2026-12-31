import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

// obtenerRutaCsv no toca la base de datos; se aísla el cliente de Supabase
// para que el test no dependa de SUPABASE_URL ni de la red.
vi.mock('../db/supabaseClient', () => ({ supabase: {} }));

vi.mock('../db/offers.repository', () => ({
    existeOfertaPorUrl: vi.fn(),
    obtenerOfertasExistentesClaves: vi.fn(),
    guardarOferta: vi.fn(),
    obtenerPuestosRecientes: vi.fn(),
}));

vi.mock('../db/offerInbox.repository', () => ({
    guardarEnBandeja: vi.fn(),
    pendientesBandeja: vi.fn(),
    marcarPuntuada: vi.fn(),
}));

vi.mock('./telegram.service', () => ({
    sendOfferNotification: vi.fn(),
}));

vi.mock('./scoring.service', async (importOriginal) => {
    const original = await importOriginal<typeof import('./scoring.service')>();
    return { ...original, scoreOffer: vi.fn() };
});

import { guardarEnBandeja, pendientesBandeja, marcarPuntuada, type FilaBandeja } from '../db/offerInbox.repository';
import { obtenerRutaCsv, prioridadOferta, procesarOfertas } from './pipeline.service';
import { existeOfertaPorUrl, guardarOferta, obtenerOfertasExistentesClaves, obtenerPuestosRecientes } from '../db/offers.repository';
import { scoreOffer, LimiteProveedorError, type ScoringResult } from './scoring.service';
import type { ParsedOffer } from './csvImport.service';

const oferta = (titulo: string, url: string, stack: string[] = [], empresa = 'Empresa'): ParsedOffer => ({
    fecha_scrape: '2026-11-20',
    fecha_publicacion: '2026-11-19',
    fuente: 'LinkedIn',
    encaja_perfil: null,
    empresa,
    titulo_puesto: titulo,
    categoria: 'IA',
    ubicacion: 'Málaga',
    modalidad: 'remoto',
    salario_min: null,
    salario_max: null,
    experiencia_requerida: null,
    stack_tecnologico: stack,
    nivel_ingles: 'No indicado',
    url_oferta: url,
});

const nota = (score: number, veredicto: ScoringResult['veredicto']): ScoringResult => ({
    score,
    veredicto,
    tecnologiasCoincidentes: [],
    brechaPrincipal: '',
    recomendacion: '',
});

describe('pipeline.service', () => {
    describe('obtenerRutaCsv', () => {
        it('debe devolver una ruta para la fuente tecnoempleo', () => {
            const ruta = obtenerRutaCsv('tecnoempleo');
            expect(ruta).toBeDefined();
            expect(ruta).toContain('empleos_tech_ia_web.csv');
        });

        it('debe devolver una ruta para la fuente adzuna', () => {
            const ruta = obtenerRutaCsv('adzuna');
            expect(ruta).toBeDefined();
            expect(ruta).toContain('ofertas_');
        });

        it('debe devolver null si se solicita una fuente no soportada', () => {
            const ruta = obtenerRutaCsv('linkedin_invalido');
            expect(ruta).toBeNull();
        });
    });

    describe('prioridadOferta', () => {
        it('puntúa más las ofertas de Python, datos o IA que las de web genérica', () => {
            const datos = oferta('Junior Data Engineer (Python)', 'u1');
            const web = oferta('Desarrollador Frontend Junior', 'u2', ['React']);
            expect(prioridadOferta(datos)).toBeGreaterThan(prioridadOferta(web));
        });

        it('prioriza puestos junior relevantes antes de gastar el cupo en perfiles senior', () => {
            const junior = {
                ...oferta('Data Engineer Junior', 'u1'),
                description: 'Se valoran 3 años de experiencia.',
            };
            const senior = {
                ...oferta('Data Engineer Python ETL', 'u2', ['Python', 'SQL', 'ETL']),
                description: 'Se requieren 3 años de experiencia.',
            };
            const sinNivel = oferta('Data Engineer', 'u3');
            expect(prioridadOferta(junior)).toBeGreaterThan(prioridadOferta(sinNivel));
            expect(prioridadOferta(sinNivel)).toBeGreaterThan(prioridadOferta(senior));
        });

        it('valora el doble lo que aparece en el título que lo que aparece en el stack', () => {
            const enTitulo = { ...oferta('Python Developer', 'u1'), ubicacion: 'España' };
            const enStack = { ...oferta('Developer', 'u2', ['Python']), ubicacion: 'España' };
            expect(prioridadOferta(enTitulo)).toBe(2);
            expect(prioridadOferta(enStack)).toBe(1);
        });

        it('puntúa cualquier oferta viable de Málaga antes que la mejor remota, pero no una senior', () => {
            const remota = { ...oferta('Junior Data Engineer Python ETL IA', 'u1', ['Python', 'SQL', 'RAG']), ubicacion: 'España' };
            const local = oferta('Integrations Engineer', 'u2');
            const localSenior = oferta('Senior Data Engineer', 'u3');
            expect(prioridadOferta(local)).toBeGreaterThan(prioridadOferta(remota));
            expect(prioridadOferta(localSenior)).toBeLessThan(prioridadOferta(remota));
        });
    });

    describe('procesarOfertas', () => {
        beforeEach(() => {
            vi.clearAllMocks();
            process.env.SCORING_DELAY_MS = '0';
            vi.mocked(existeOfertaPorUrl).mockResolvedValue(false);
            vi.mocked(obtenerOfertasExistentesClaves).mockResolvedValue([]);
            vi.mocked(obtenerPuestosRecientes).mockResolvedValue([]);
            const persistida = new Map<string, FilaBandeja>();
            vi.mocked(guardarEnBandeja).mockImplementation(async filas => {
                let nuevas = 0;
                for (const f of filas) {
                    if (persistida.has(f.clave)) continue;
                    persistida.set(f.clave, { ...f, puntuada_en: null });
                    nuevas++;
                }
                return nuevas;
            });
            vi.mocked(pendientesBandeja).mockImplementation(async limite => {
                const filas = [...persistida.values()].filter(f => f.puntuada_en === null)
                    .sort((a, b) => b.prioridad - a.prioridad || Number(b.preferida) - Number(a.preferida));
                return { filas: filas.slice(0, limite), total: filas.length };
            });
            vi.mocked(marcarPuntuada).mockImplementation(async clave => {
                const f = persistida.get(clave);
                if (f) f.puntuada_en = '2026-12-14T08:00:00Z';
            });
        });

        it('puntúa InfoJobs antes si la relevancia empata y el cupo solo alcanza para una oferta', async () => {
            process.env.SCORING_MAX_POR_EJECUCION = '1';
            const linkedin = oferta('Junior Data Engineer', 'https://linkedin.com/jobs/view/123', ['Python'], 'Empresa A');
            const infojobs = { ...oferta('Junior Data Engineer', 'https://www.infojobs.net/malaga/data/of-i' + 'a'.repeat(32), ['Python'], 'Empresa B'), fuente: 'InfoJobs' };
            vi.mocked(scoreOffer).mockResolvedValue(nota(80, 'Si'));
            const resultado = await procesarOfertas([linkedin, infojobs]);
            expect(scoreOffer).toHaveBeenCalledTimes(1);
            expect(scoreOffer).toHaveBeenCalledWith(expect.objectContaining({ fuente: 'InfoJobs' }));
            expect(resultado.pendientes).toBe(1);
        });

        it('detecta el mismo ID de LinkedIn ya guardado aunque el slug sea distinto', async () => {
            vi.mocked(obtenerOfertasExistentesClaves).mockResolvedValue([{
                empresa: 'Empresa A', titulo_puesto: 'Data Engineer',
                url_oferta: 'https://es.linkedin.com/jobs/view/data-engineer-anterior-4494936700?x=1',
                ubicacion: 'Málaga', fuente: 'LinkedIn',
            }]);
            const nueva = oferta('Junior Data Engineer', 'https://www.linkedin.com/jobs/view/4494936700', ['Python']);
            const resultado = await procesarOfertas([nueva]);
            expect(resultado.omitidas).toBe(1);
            expect(scoreOffer).not.toHaveBeenCalled();
        });

        afterEach(() => {
            delete process.env.SCORING_DELAY_MS;
            delete process.env.SCORING_MAX_POR_EJECUCION;
        });

        it('no gasta llamadas al modelo en las ofertas que ya están guardadas', async () => {
            vi.mocked(existeOfertaPorUrl).mockImplementation(async (url) => url === 'ya-existe');
            vi.mocked(scoreOffer).mockResolvedValue(nota(80, 'Si'));

            const resultado = await procesarOfertas([oferta('Data Engineer', 'ya-existe'), oferta('AI Engineer', 'nueva')]);

            expect(scoreOffer).toHaveBeenCalledTimes(1);
            expect(resultado.omitidas).toBe(1);
            expect(resultado.saved).toBe(1);
        });

        it('puntúa una sola vez una URL que viene repetida en el mismo CSV', async () => {
            vi.mocked(scoreOffer).mockResolvedValue(nota(80, 'Si'));

            const resultado = await procesarOfertas([
                oferta('Data Engineer', 'misma-url'),
                oferta('Data Engineer (copia)', 'misma-url'),
            ]);

            expect(scoreOffer).toHaveBeenCalledTimes(1);
            expect(existeOfertaPorUrl).toHaveBeenCalledTimes(1);
            expect(resultado.omitidas).toBe(1);
            expect(resultado.errors).toBe(0);
        });

        it('deduplica por empresa + título normalizado dentro del mismo lote y contra lo ya guardado', async () => {
            vi.mocked(obtenerOfertasExistentesClaves).mockResolvedValue([
                {
                    url_oferta: 'https://www.linkedin.com/jobs/view/guardada-1',
                    empresa: 'Grupo Digital',
                    titulo_puesto: 'Data Engineer (Python & Databricks) - Málaga | Híbrido - Málaga,Málaga,00000,ES',
                    ubicacion: 'Málaga',
                    fuente: 'LinkedIn',
                },
            ]);
            vi.mocked(scoreOffer).mockResolvedValue(nota(80, 'Si'));

            const resultado = await procesarOfertas([
                // Duplicada contra BD con otra URL y sin sufijo
                oferta('Data Engineer (Python & Databricks)', 'https://www.linkedin.com/jobs/view/nueva-1', [], 'Grupo Digital'),
                // Nueva real + duplicada dentro del mismo lote con distinta URL
                oferta('Junior AI Engineer', 'https://www.linkedin.com/jobs/view/nueva-2', [], 'DataLabs'),
                oferta('Junior AI Engineer - Málaga | Híbrido - Málaga,Málaga,29000,ES', 'https://www.linkedin.com/jobs/view/nueva-3', [], 'DataLabs'),
            ]);

            expect(scoreOffer).toHaveBeenCalledTimes(1);
            expect(resultado.omitidas).toBe(2);
            expect(resultado.saved).toBe(1);
        });

        it('respeta el tope por ejecución, empieza por las más afines y deja el resto pendiente', async () => {
            process.env.SCORING_MAX_POR_EJECUCION = '2';
            vi.mocked(scoreOffer).mockResolvedValue(nota(80, 'Si'));

            const resultado = await procesarOfertas([
                oferta('Recepcionista', 'u1'),
                oferta('Junior Data Engineer Python', 'u2'),
                oferta('AI Engineer', 'u3'),
            ]);

            expect(scoreOffer).toHaveBeenCalledTimes(2);
            const titulosPuntuados = vi.mocked(scoreOffer).mock.calls.map(([o]) => o.titulo_puesto);
            expect(titulosPuntuados).toEqual(['Junior Data Engineer Python', 'AI Engineer']);
            expect(resultado.pendientes).toBe(1);
        });

        it('guarda también las descartadas para no volver a puntuarlas, sin contarlas como guardadas', async () => {
            vi.mocked(scoreOffer).mockResolvedValue(nota(20, 'No'));

            const resultado = await procesarOfertas([oferta('Java Developer', 'u1')]);

            expect(guardarOferta).toHaveBeenCalledTimes(1);
            expect(resultado.saved).toBe(0);
            expect(resultado.discardedByScore).toBe(1);
        });

        it('para en cuanto OpenRouter avisa de límite y deja el resto para la siguiente ejecución', async () => {
            vi.mocked(scoreOffer)
                .mockResolvedValueOnce(nota(80, 'Si'))
                .mockRejectedValueOnce(new LimiteProveedorError('Rate limit exceeded', 429));

            const resultado = await procesarOfertas([
                oferta('Data Engineer', 'u1'),
                oferta('AI Engineer', 'u2'),
                oferta('Python Developer', 'u3'),
            ]);

            expect(scoreOffer).toHaveBeenCalledTimes(2);
            expect(resultado.saved).toBe(1);
            expect(resultado.errors).toBe(0);
            expect(resultado.pendientes).toBe(2);
        });

        it('reanuda una oferta guardada por falta de cuota sin que vuelva a llegar su CSV', async () => {
            process.env.SCORING_MAX_POR_EJECUCION = '0';
            const original = oferta('Junior Data Engineer', 'https://x/101');
            const captura = await procesarOfertas([original]);
            expect(captura.capturadas).toBe(1);
            expect(captura.pendientes).toBe(1);
            expect(scoreOffer).not.toHaveBeenCalled();

            process.env.SCORING_MAX_POR_EJECUCION = '1';
            vi.mocked(scoreOffer).mockResolvedValue(nota(80, 'Si'));
            const recuperada = await procesarOfertas([]);
            expect(recuperada.pendientes).toBe(0);
            expect(scoreOffer).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ url_oferta: original.url_oferta }));
        });

        it('no puntúa una captura cuyo guardado no se confirmó', async () => {
            vi.mocked(guardarEnBandeja).mockRejectedValueOnce(new Error('base no disponible'));
            await expect(procesarOfertas([oferta('Junior Python', 'u1')])).rejects.toThrow('base no disponible');
            expect(scoreOffer).not.toHaveBeenCalled();
        });

        it('no puntúa la misma oferta republicada por un agregador con otra URL', async () => {
            vi.mocked(obtenerPuestosRecientes).mockResolvedValue([
                { titulo_puesto: 'Data Engineer - Big Query - EY GDS Spain - Hybrid', empresa: 'EY' },
            ]);
            vi.mocked(scoreOffer).mockResolvedValue(nota(80, 'Si'));
            const republicada = { ...oferta('Data Engineer - Big Query - EY GDS Spain - Hybrid', 'otra-url'), empresa: 'Universia España' };

            const resultado = await procesarOfertas([republicada, oferta('AI Engineer', 'u2')]);

            expect(scoreOffer).toHaveBeenCalledTimes(1);
            expect(resultado.duplicates).toBe(1);
            expect(resultado.omitidas).toBe(1);
        });

        it('limita a 74 la nota de una oferta sin descripción antes de guardarla', async () => {
            vi.mocked(scoreOffer).mockResolvedValue(nota(85, 'Si'));

            await procesarOfertas([oferta('Data Engineer', 'u1')]);

            const [, guardada] = vi.mocked(guardarOferta).mock.calls[0];
            expect(guardada.score).toBe(74);
            expect(guardada.veredicto).toBe('Quizas');
        });

        it('cuenta como error un fallo normal del modelo y sigue con la siguiente oferta', async () => {
            vi.mocked(scoreOffer)
                .mockRejectedValueOnce(new Error('JSON inválido'))
                .mockResolvedValueOnce(nota(80, 'Si'));

            const resultado = await procesarOfertas([oferta('Data Engineer', 'u1'), oferta('AI Engineer', 'u2')]);

            expect(scoreOffer).toHaveBeenCalledTimes(2);
            expect(resultado.errors).toBe(1);
            expect(resultado.saved).toBe(1);
            expect(resultado.pendientes).toBe(1);
        });
    });
});
