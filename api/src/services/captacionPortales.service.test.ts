import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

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
vi.mock('../db/ingestionRuns.repository', () => ({
    registrarIngestas: vi.fn(),
}));
vi.mock('./telegram.service', () => ({
    sendOfferNotification: vi.fn(),
}));
vi.mock('./scoring.service', async (importOriginal) => {
    const original = await importOriginal<typeof import('./scoring.service')>();
    return { ...original, scoreOffer: vi.fn() };
});

import { construirResumenCaptacion } from './captacionPortales.service';
import { analizarCsvDesdeTexto } from './csvImport.service';
import { capturarOfertas, construirRegistrosIngesta, puntuarBandeja } from './pipeline.service';
import { existeOfertaPorUrl, obtenerOfertasExistentesClaves, obtenerPuestosRecientes } from '../db/offers.repository';
import { guardarEnBandeja, pendientesBandeja, marcarPuntuada, type FilaBandeja } from '../db/offerInbox.repository';
import type { FilaIngesta } from '../db/ingestionRuns.repository';
import { scoreOffer, LimiteProveedorError } from './scoring.service';

const AHORA = Date.parse('2026-12-18T08:00:00.000Z');
const HOY_ISO = '2026-12-18T07:30:00.000Z';

function filaCsv(campos: {
    fuente: string;
    empresa: string;
    titulo: string;
    url: string;
    ubicacion?: string;
    modalidad?: string;
    descripcion?: string;
}) {
    const escapar = (v: string) => `"${v.replace(/"/g, '""')}"`;
    return [
        '2026-12-18',
        '2026-12-18',
        campos.fuente,
        campos.empresa,
        campos.titulo,
        'IA',
        campos.ubicacion ?? 'Málaga',
        campos.modalidad ?? 'remoto',
        '',
        '',
        '',
        'Python,SQL',
        'No indicado',
        campos.url,
        campos.descripcion ?? '',
    ].map(escapar).join(',');
}

const CABECERA_CSV =
    'fecha_scrape,fecha_publicacion,fuente,empresa,titulo_puesto,categoria,ubicacion,modalidad,salario_min,salario_max,experiencia_requerida,stack_tecnologico,nivel_ingles,url_oferta,description';

describe('captacionPortales.service', () => {
    const bandeja = new Map<string, FilaBandeja>();

    beforeEach(() => {
        vi.clearAllMocks();
        bandeja.clear();
        process.env.SCORING_DELAY_MS = '0';
        vi.mocked(existeOfertaPorUrl).mockResolvedValue(false);
        vi.mocked(obtenerOfertasExistentesClaves).mockResolvedValue([]);
        vi.mocked(obtenerPuestosRecientes).mockResolvedValue([]);
        vi.mocked(guardarEnBandeja).mockImplementation(async (filas) => {
            let nuevas = 0;
            for (const f of filas) {
                if (bandeja.has(f.clave)) continue;
                bandeja.set(f.clave, { ...f, recibida_en: HOY_ISO, puntuada_en: null });
                nuevas++;
            }
            return nuevas;
        });
        vi.mocked(pendientesBandeja).mockImplementation(async (limite) => {
            const filas = [...bandeja.values()].filter(f => f.puntuada_en === null);
            return { filas: filas.slice(0, limite), total: filas.length };
        });
        vi.mocked(marcarPuntuada).mockImplementation(async (clave) => {
            const f = bandeja.get(clave);
            if (f) f.puntuada_en = HOY_ISO;
        });
    });

    afterEach(() => {
        delete process.env.SCORING_DELAY_MS;
    });

    it('importación correcta sin novedades: muestra sin_novedades y sin_datos_scraper', () => {
        const ingestas: FilaIngesta[] = [{
            portal: 'infojobs',
            origen: 'importacion_csv',
            estado: 'ok',
            ejecutada_en: HOY_ISO,
            recibidas: 30,
            nuevas: 0,
            duplicadas: 30,
            descartadas_prefiltro: 0,
        }];

        const [infojobs] = construirResumenCaptacion(ingestas, [], AHORA);

        expect(infojobs.portal).toBe('infojobs');
        expect(infojobs.estado).toBe('sin_novedades');
        expect(infojobs.estadoScraper).toBe('sin_datos_scraper');
        expect(infojobs.tipoUltimaCorrecta).toBe('importacion_csv');
        expect(infojobs.ultimaCorrectaEn).toBe(HOY_ISO);
        expect(infojobs.recibidas).toBe(30);
        expect(infojobs.nuevas).toBe(0);
        expect(infojobs.duplicadas).toBe(30);
        expect(infojobs.pendientes).toBe(0);
    });

    it('reenviar exactamente el mismo CSV no infla las ofertas nuevas', async () => {
        const csv = [
            CABECERA_CSV,
            filaCsv({
                fuente: 'InfoJobs',
                empresa: 'DataSur',
                titulo: 'Junior Python Data Engineer',
                url: 'https://www.infojobs.net/malaga/data/of-i' + 'a'.repeat(32),
                ubicacion: 'Málaga',
                modalidad: 'hibrido',
                descripcion: 'Sin experiencia. Jornada intensiva de mañana, 20 horas a la semana. Python y SQL.',
            }),
            filaCsv({
                fuente: 'InfoJobs',
                empresa: 'AutoFlow',
                titulo: 'Junior Automatización IA',
                url: 'https://www.infojobs.net/malaga/ia/of-i' + 'b'.repeat(32),
                ubicacion: 'Málaga',
                modalidad: 'remoto',
                descripcion: 'Se requieren 2 años de experiencia en automatización.',
            }),
        ].join('\n');

        const analisis1 = analizarCsvDesdeTexto(csv);
        const lote1 = await capturarOfertas(analisis1.ofertas);
        const reg1 = construirRegistrosIngesta('importacion_csv', analisis1, lote1);

        const analisis2 = analizarCsvDesdeTexto(csv);
        const lote2 = await capturarOfertas(analisis2.ofertas);
        const reg2 = construirRegistrosIngesta('importacion_csv', analisis2, lote2);

        expect(reg1[0]).toMatchObject({ portal: 'infojobs', recibidas: 2, nuevas: 2, duplicadas: 0 });
        expect(reg2[0]).toMatchObject({ portal: 'infojobs', recibidas: 2, nuevas: 0, duplicadas: 2 });

        const ingestas: FilaIngesta[] = [
            { ...reg1[0], ejecutada_en: '2026-12-18T07:00:00.000Z' },
            { ...reg2[0], ejecutada_en: HOY_ISO },
        ];
        const [infojobs] = construirResumenCaptacion(ingestas, [...bandeja.values()], AHORA);

        expect(infojobs.estado).toBe('con_novedades');
        expect(infojobs.recibidas).toBe(4);
        expect(infojobs.nuevas).toBe(2);
        expect(infojobs.duplicadas).toBe(2);
        expect(infojobs.decisiones).toEqual({ postular: 1, aclarar: 1, descartar: 0 });
    });

    it('un fallo de importación se marca como fallo y nunca como cero ofertas', () => {
        const ingestas: FilaIngesta[] = [{
            portal: 'infojobs',
            origen: 'importacion_csv',
            estado: 'fallo',
            ejecutada_en: HOY_ISO,
            recibidas: null,
            nuevas: null,
            duplicadas: null,
            descartadas_prefiltro: null,
            error_resumen: 'No se pudo guardar la captura en base de datos.',
        }];

        const [infojobs] = construirResumenCaptacion(ingestas, [], AHORA);

        expect(infojobs.estado).toBe('fallo');
        expect(infojobs.recibidas).toBeNull();
        expect(infojobs.nuevas).toBeNull();
        expect(infojobs.duplicadas).toBeNull();
        expect(infojobs.ultimaCorrectaEn).toBeNull();
        expect(infojobs.ultimoFalloEn).toBe(HOY_ISO);
        expect(infojobs.errorUltimoFallo).toContain('base de datos');
    });

    it('agotar la cuota del LLM mantiene la oferta en pendientes y clasificable sin llamadas extra', async () => {
        const csv = [
            CABECERA_CSV,
            filaCsv({
                fuente: 'InfoJobs',
                empresa: 'MalagaAI',
                titulo: 'Junior Python ETL',
                url: 'https://www.infojobs.net/malaga/etl/of-i' + 'c'.repeat(32),
                ubicacion: 'Málaga',
                modalidad: 'hibrido',
                descripcion: 'Sin experiencia. Turno fijo de mañana, 20 horas a la semana. Python y ETL.',
            }),
        ].join('\n');

        vi.mocked(scoreOffer).mockRejectedValueOnce(new LimiteProveedorError('Rate limit exceeded', 429));

        const analisis = analizarCsvDesdeTexto(csv);
        const lote = await capturarOfertas(analisis.ofertas);
        const registros = construirRegistrosIngesta('importacion_csv', analisis, lote);
        const resultado = await puntuarBandeja(lote);

        expect(resultado.pendientes).toBe(1);
        expect(scoreOffer).toHaveBeenCalledTimes(1);

        const [infojobs] = construirResumenCaptacion(
            [{ ...registros[0], ejecutada_en: HOY_ISO }],
            [...bandeja.values()],
            AHORA,
        );

        expect(infojobs.estado).toBe('con_novedades');
        expect(infojobs.nuevas).toBe(1);
        expect(infojobs.pendientes).toBe(1);
        expect(infojobs.decisiones).toEqual({ postular: 1, aclarar: 0, descartar: 0 });
        expect(scoreOffer).toHaveBeenCalledTimes(1);
    });

    it('distingue no_se_ejecuto, sin_datos_origen y origen scraper ordenando InfoJobs primero', () => {
        const vacio = construirResumenCaptacion([], [], AHORA);
        expect(vacio).toHaveLength(1);
        expect(vacio[0].portal).toBe('infojobs');
        expect(vacio[0].estado).toBe('no_se_ejecuto');
        expect(vacio[0].estadoScraper).toBe('sin_datos_scraper');

        const capturasSinOrigen: FilaBandeja[] = [{
            clave: 'infojobs:' + 'd'.repeat(32),
            oferta: {
                fecha_scrape: '2026-12-18',
                fecha_publicacion: '2026-12-18',
                fuente: 'InfoJobs',
                encaja_perfil: null,
                empresa: 'Acme',
                titulo_puesto: 'Junior Python',
                categoria: 'IA',
                ubicacion: 'Málaga',
                modalidad: 'remoto',
                salario_min: null,
                salario_max: null,
                experiencia_requerida: null,
                stack_tecnologico: ['Python'],
                nivel_ingles: 'No indicado',
                url_oferta: 'https://www.infojobs.net/malaga/py/of-i' + 'd'.repeat(32),
                description: 'Jornada completa.',
            },
            prioridad: 6,
            preferida: true,
            recibida_en: HOY_ISO,
            puntuada_en: null,
        }];
        const ingestaScraper: FilaIngesta[] = [{
            portal: 'adzuna',
            origen: 'scraper',
            estado: 'ok',
            ejecutada_en: HOY_ISO,
            recibidas: 12,
            nuevas: 0,
            duplicadas: 10,
            descartadas_prefiltro: 2,
        }];

        const resumen = construirResumenCaptacion(ingestaScraper, capturasSinOrigen, AHORA);

        expect(resumen.map(p => p.portal)).toEqual(['infojobs', 'adzuna']);
        expect(resumen[0].estado).toBe('sin_datos_origen');
        expect(resumen[0].estadoScraper).toBe('sin_datos_scraper');
        expect(resumen[0].recibidas).toBeNull();
        expect(resumen[0].nuevas).toBe(1);
        expect(resumen[0].decisiones.aclarar).toBe(1);
        expect(resumen[1].estado).toBe('sin_novedades');
        expect(resumen[1].estadoScraper).toBe('ejecutado');
        expect(resumen[1].tipoUltimaCorrecta).toBe('scraper');
        expect(resumen[1].descartadasPrefiltro).toBe(2);
    });
});
