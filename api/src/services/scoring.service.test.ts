import { describe, it, expect, vi, afterEach } from 'vitest';
import {
    extraerJson,
    construirPrompt,
    scoreOffer,
    LimiteProveedorError,
    MODELO_POR_DEFECTO,
    MAX_TOKENS_POR_DEFECTO,
    extraerAnosExperienciaMinimos,
    aplicarReglasDuras,
    type ScoringResult,
} from './scoring.service';
import { VERSION_PERFIL } from './perfilCandidato';
import type { ParsedOffer } from './csvImport.service';

describe('scoring.service', () => {
    describe('extraerJson', () => {
        it('debe devolver el texto limpio si ya es un JSON sin bloques markdown', () => {
            const jsonPuro = '{"score": 85, "veredicto": "Si"}';
            expect(extraerJson(jsonPuro)).toBe(jsonPuro);
        });

        it('debe extraer el contenido JSON cuando viene envuelto en bloques markdown ```json ... ```', () => {
            const entradaMarkdown = '```json\n{"score": 90, "veredicto": "Si"}\n```';
            const resultado = extraerJson(entradaMarkdown);
            expect(resultado).toBe('{"score": 90, "veredicto": "Si"}');
        });

        it('debe extraer el contenido JSON cuando el bloque es ``` genérico con espacios alrededor', () => {
            const entradaMarkdown = '   ```\n{\n  "score": 50,\n  "veredicto": "Quizas"\n}\n```   ';
            const resultado = extraerJson(entradaMarkdown);
            expect(resultado).toBe('{\n  "score": 50,\n  "veredicto": "Quizas"\n}');
        });

        it('debe sacar el JSON cuando el modelo añade texto antes o después', () => {
            const entrada = 'Aquí tienes la evaluación:\n{"score": 70, "veredicto": "Quizas"}\nEspero que sirva.';
            expect(extraerJson(entrada)).toBe('{"score": 70, "veredicto": "Quizas"}');
        });
    });

    describe('extraerAnosExperienciaMinimos y aplicarReglasDuras', () => {
        const ofertaBase: Pick<ParsedOffer, 'experiencia_requerida' | 'titulo_puesto' | 'description'> = {
            titulo_puesto: 'Data Engineer',
            experiencia_requerida: null,
            description: '',
        };

        const resultadoAlto: ScoringResult = {
            score: 88,
            veredicto: 'Si',
            tecnologiasCoincidentes: ['Python', 'SQL'],
            brechaPrincipal: '',
            recomendacion: 'Aplicar',
        };

        it('extrae años mínimos en formatos estructurados y respeta el límite inferior de los rangos', () => {
            expect(extraerAnosExperienciaMinimos({ ...ofertaBase, experiencia_requerida: '3 años' })).toBe(3);
            expect(extraerAnosExperienciaMinimos({ ...ofertaBase, experiencia_requerida: '+4 años' })).toBe(4);
            expect(extraerAnosExperienciaMinimos({ ...ofertaBase, experiencia_requerida: '2+ years' })).toBe(2);
            expect(extraerAnosExperienciaMinimos({ ...ofertaBase, experiencia_requerida: '2-4 años' })).toBe(2);
            expect(extraerAnosExperienciaMinimos({ ...ofertaBase, experiencia_requerida: '1-3 años' })).toBe(1);
            expect(extraerAnosExperienciaMinimos({ ...ofertaBase, experiencia_requerida: 'entre 1 y 3 años' })).toBe(1);
            expect(extraerAnosExperienciaMinimos({ ...ofertaBase, experiencia_requerida: '0-1 años' })).toBe(0);
            expect(extraerAnosExperienciaMinimos({ ...ofertaBase, experiencia_requerida: 'No indicado' })).toBeNull();
        });

        it('detecta requisitos de experiencia en la descripción sin falsos positivos sobre la antigüedad de la empresa', () => {
            expect(
                extraerAnosExperienciaMinimos({
                    ...ofertaBase,
                    description: 'Somos una consultora con 15 años en el sector tech buscando perfiles junior.',
                }),
            ).toBeNull();
            expect(
                extraerAnosExperienciaMinimos({
                    ...ofertaBase,
                    description: 'Requisitos: al menos 3 años de experiencia con Python y SQL.',
                }),
            ).toBe(3);
            expect(
                extraerAnosExperienciaMinimos({
                    ...ofertaBase,
                    description: 'Requirements: minimum 2 years of relevant experience building APIs.',
                }),
            ).toBe(2);
            expect(
                extraerAnosExperienciaMinimos({
                    ...ofertaBase,
                    description: 'Se requieren 1-3 años de experiencia en datos.',
                }),
            ).toBe(1);
        });

        it.each([
            ['Somos una consultora con 15 años de experiencia. Buscamos junior sin experiencia previa.', null, 88],
            ['Se valoran 3 años de experiencia en Python.', null, 88],
            ['Se valorará un mínimo de 3 años de experiencia con Python.', null, 88],
            ['No se requieren 3 años de experiencia.', null, 88],
            ['Preferred qualifications:\n3 years of experience with AWS.', null, 88],
            ['Requisitos:\n• 2 años de experiencia con SQL.\nDeseables:\n• 4 años de experiencia en Spark.', 2, 74],
            ['Se requiere 1 año de experiencia en Python, pero se valoran 4 años de experiencia con AWS.', 1, 88],
            ['Se requieren 3 años de experiencia en Python.', 3, 44],
            ['We have 15 years of experience as a company. Minimum 2 years of experience building APIs.', 2, 74],
        ])('separa requisitos y preferencias: %s', (description, anos, score) => {
            const oferta = { ...ofertaBase, description };
            expect(extraerAnosExperienciaMinimos(oferta)).toBe(anos);
            expect(aplicarReglasDuras(oferta, resultadoAlto).score).toBe(score);
        });

        it('no toma como obligatorio un campo del portal marcado como deseable', () => {
            expect(extraerAnosExperienciaMinimos({
                ...ofertaBase,
                experiencia_requerida: '3 años de experiencia (deseable)',
                description: 'Mínimo 1 año de experiencia en SQL.',
            })).toBe(1);
        });

        it('limita a máximo 44 y veredicto "No" cuando se piden 3 años o más', () => {
            const acotado = aplicarReglasDuras(
                { ...ofertaBase, experiencia_requerida: '3+ años' },
                resultadoAlto,
            );
            expect(acotado.score).toBe(44);
            expect(acotado.veredicto).toBe('No');
        });

        it('conserva un score ya inferior a 44 cuando se piden 3 años o más', () => {
            const acotado = aplicarReglasDuras(
                { ...ofertaBase, experiencia_requerida: '5 años' },
                { ...resultadoAlto, score: 25, veredicto: 'No' },
            );
            expect(acotado.score).toBe(25);
            expect(acotado.veredicto).toBe('No');
        });

        it('limita a máximo 74 y veredicto "Quizas" cuando se piden 2 años', () => {
            const acotado = aplicarReglasDuras(
                { ...ofertaBase, experiencia_requerida: '2 años' },
                resultadoAlto,
            );
            expect(acotado.score).toBe(74);
            expect(acotado.veredicto).toBe('Quizas');
        });

        it('no recorta por debajo cuando la oferta pide 2 años y el modelo ya dio <= 74', () => {
            const acotado = aplicarReglasDuras(
                { ...ofertaBase, experiencia_requerida: '2 años' },
                { ...resultadoAlto, score: 66, veredicto: 'Quizas' },
            );
            expect(acotado.score).toBe(66);
            expect(acotado.veredicto).toBe('Quizas');
        });

        it('no aplica tope para 0-1 años ni para rangos que empiezan en 1 año', () => {
            const junior = aplicarReglasDuras(
                { ...ofertaBase, experiencia_requerida: '0-1 años' },
                resultadoAlto,
            );
            const rango = aplicarReglasDuras(
                { ...ofertaBase, experiencia_requerida: '1-3 años' },
                resultadoAlto,
            );
            expect(junior.score).toBe(88);
            expect(junior.veredicto).toBe('Si');
            expect(rango.score).toBe(88);
            expect(rango.veredicto).toBe('Si');
        });
    });

    describe('scoreOffer', () => {
        const oferta: ParsedOffer = {
            fecha_scrape: '2026-11-20',
            fecha_publicacion: '2026-11-19',
            fuente: 'LinkedIn',
            encaja_perfil: null,
            empresa: 'DataCorp',
            titulo_puesto: 'Junior Data Engineer',
            categoria: 'IA',
            ubicacion: 'Málaga',
            modalidad: 'hibrido',
            salario_min: null,
            salario_max: null,
            experiencia_requerida: null,
            stack_tecnologico: ['Python', 'SQL'],
            nivel_ingles: 'No indicado',
            url_oferta: 'https://ejemplo.com/oferta/de-1'
        };

        afterEach(() => {
            vi.unstubAllGlobals();
            delete process.env.OPENROUTER_MODEL;
            delete process.env.SCORING_MAX_TOKENS;
        });

        const respuestaOk = (contenido: string) => ({
            ok: true,
            status: 200,
            json: async () => ({ choices: [{ message: { content: contenido } }] }),
        });

        it('usa el router de modelos gratuitos si no se configura otro modelo', async () => {
            const fetchMock = vi.fn().mockResolvedValue(respuestaOk('{"score": 80, "veredicto": "Si"}'));
            vi.stubGlobal('fetch', fetchMock);

            const resultado = await scoreOffer(oferta);

            const cuerpo = JSON.parse(fetchMock.mock.calls[0][1].body);
            expect(cuerpo.model).toBe(MODELO_POR_DEFECTO);
            expect(MODELO_POR_DEFECTO).toBe('openrouter/free');
            // 80 del modelo + 10 por estar en Málaga
            expect(resultado.score).toBe(90);
            expect(resultado.veredicto).toBe('Si');
        });

        it('acota en código el score devuelto por el LLM cuando la oferta exige 2 o 3+ años', async () => {
            vi.stubGlobal('fetch', vi.fn().mockResolvedValue(respuestaOk('{"score": 90, "veredicto": "Si"}')));

            const dosAnos = await scoreOffer({ ...oferta, experiencia_requerida: '2 años' });
            expect(dosAnos.score).toBe(74);
            expect(dosAnos.veredicto).toBe('Quizas');

            const tresAnos = await scoreOffer({ ...oferta, experiencia_requerida: '3+ años' });
            expect(tresAnos.score).toBe(44);
            expect(tresAnos.veredicto).toBe('No');
        });

        it('limita el razonamiento y deja margen de tokens para que el JSON no llegue vacío', async () => {
            const fetchMock = vi.fn().mockResolvedValue(respuestaOk('{"score": 80, "veredicto": "Si"}'));
            vi.stubGlobal('fetch', fetchMock);

            await scoreOffer(oferta);

            const cuerpo = JSON.parse(fetchMock.mock.calls[0][1].body);
            expect(cuerpo.max_tokens).toBe(MAX_TOKENS_POR_DEFECTO);
            expect(cuerpo.reasoning).toEqual({ effort: 'low', exclude: true });
        });

        it('respeta SCORING_MAX_TOKENS si está configurado', async () => {
            process.env.SCORING_MAX_TOKENS = '6000';
            const fetchMock = vi.fn().mockResolvedValue(respuestaOk('{"score": 80, "veredicto": "Si"}'));
            vi.stubGlobal('fetch', fetchMock);

            await scoreOffer(oferta);

            expect(JSON.parse(fetchMock.mock.calls[0][1].body).max_tokens).toBe(6000);
        });

        it('respeta OPENROUTER_MODEL si está configurado', async () => {
            process.env.OPENROUTER_MODEL = 'proveedor/modelo-de-pago';
            const fetchMock = vi.fn().mockResolvedValue(respuestaOk('{"score": 50, "veredicto": "Quizas"}'));
            vi.stubGlobal('fetch', fetchMock);

            await scoreOffer(oferta);

            expect(JSON.parse(fetchMock.mock.calls[0][1].body).model).toBe('proveedor/modelo-de-pago');
        });

        it.each([429, 402])('lanza LimiteProveedorError con el estado %i', async (estado) => {
            vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
                ok: false,
                status: estado,
                json: async () => ({ error: { message: 'Rate limit exceeded' } }),
            }));

            await expect(scoreOffer(oferta)).rejects.toBeInstanceOf(LimiteProveedorError);
        });

        it('falla con un error normal si el modelo devuelve una respuesta vacía', async () => {
            vi.stubGlobal('fetch', vi.fn().mockResolvedValue(respuestaOk('   ')));

            const error = await scoreOffer(oferta).catch(e => e);
            expect(error).toBeInstanceOf(Error);
            expect(error).not.toBeInstanceOf(LimiteProveedorError);
            expect(error.message).toContain('finish_reason');
        });
    });

    describe('construirPrompt', () => {
        const mockOffer: ParsedOffer = {
            fecha_scrape: '2026-09-02',
            fecha_publicacion: '2026-09-01',
            fuente: 'Tecnoempleo',
            encaja_perfil: null,
            empresa: 'TechCorp',
            titulo_puesto: 'Junior Full-Stack Developer',
            categoria: 'WEB',
            ubicacion: 'Madrid',
            modalidad: 'remoto',
            salario_min: 25000,
            salario_max: 30000,
            experiencia_requerida: '1 año',
            stack_tecnologico: ['React', 'Node.js', 'TypeScript', 'PostgreSQL'],
            nivel_ingles: 'B2',
            url_oferta: 'https://ejemplo.com/oferta/123'
        };

        it('debe pedir que la brecha y la recomendación no expongan datos personales', () => {
            const prompt = construirPrompt(mockOffer);
            expect(prompt).toContain('se muestran en público');
            expect(prompt).toContain('No menciones clases, estudios en curso, horarios personales');
            expect(prompt).toContain('Horario de tarde incompatible');
        });

        it('debe incluir la versión del perfil, competencias actualizadas y anclas de calibración', () => {
            const prompt = construirPrompt(mockOffer);
            expect(prompt).toContain(VERSION_PERFIL);
            expect(prompt).toContain('Junior AI / Data Engineer');
            expect(prompt).toContain('Python');
            expect(prompt).toContain('FastAPI');
            expect(prompt).toContain('SQLAlchemy');
            expect(prompt).toContain('MongoDB');
            expect(prompt).toContain('Docker');
            expect(prompt).toContain('RAG');
            expect(prompt).toContain('embeddings');
            expect(prompt).toContain('Anclas de calibración');
            expect(prompt).toContain('score 0');
        });

        it('debe incrustar los detalles específicos de la oferta a evaluar', () => {
            const prompt = construirPrompt(mockOffer);
            expect(prompt).toContain('TechCorp');
            expect(prompt).toContain('Junior Full-Stack Developer');
            expect(prompt).toContain('React, Node.js, TypeScript, PostgreSQL');
            expect(prompt).toContain('remoto');
            expect(prompt).toContain('Madrid');
            expect(prompt).toContain('25000 - 30000');
            expect(prompt).toContain('B2');
        });
    });
});
