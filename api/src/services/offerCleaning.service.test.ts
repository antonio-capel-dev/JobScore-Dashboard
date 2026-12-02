import { describe, it, expect } from 'vitest';
import {
    inferirModalidad,
    limpiarTitulo,
    limpiarEmpresa,
    claveDeduplicacion,
    limpiarOferta,
    deduplicarOfertas,
} from './offerCleaning.service';
import type { ParsedOffer } from './csvImport.service';

const baseOffer: ParsedOffer = {
    fecha_scrape: '2026-11-27',
    fecha_publicacion: '2026-11-26',
    fuente: 'LinkedIn',
    encaja_perfil: null,
    empresa: 'Grupo Digital',
    titulo_puesto: 'Data Engineer (Python & Databricks)',
    categoria: 'IA',
    ubicacion: 'Málaga',
    modalidad: 'presencial',
    salario_min: null,
    salario_max: null,
    experiencia_requerida: null,
    stack_tecnologico: ['Python', 'SQL'],
    nivel_ingles: 'No indicado',
    url_oferta: 'https://www.linkedin.com/jobs/view/1',
};

describe('offerCleaning.service', () => {
    describe('inferirModalidad', () => {
        it('marca como hibrido cuando el título o ubicación indican Hybrid o Híbrido', () => {
            expect(
                inferirModalidad(
                    'presencial',
                    'Data Engineer (Python & Databricks) - Málaga | Híbrido - Málaga,Málaga,00000,ES',
                    'Málaga',
                ),
            ).toBe('hibrido');
            expect(
                inferirModalidad('presencial', 'Consultor/a Validación de Modelos - EY GDS Spain - Hybrid', 'Málaga'),
            ).toBe('hibrido');
            expect(inferirModalidad('presencial', 'Python Developer', 'Málaga (Híbrido)')).toBe('hibrido');
        });

        it('marca como remoto cuando el título o ubicación indican Remote, Remoto o Teletrabajo', () => {
            expect(
                inferirModalidad('presencial', 'QA Engineer AI & Test Automation. Inglés. Remoto', 'Madrid'),
            ).toBe('remoto');
            expect(inferirModalidad('presencial', 'AI Developer (100% remote)', 'España')).toBe('remoto');
            expect(inferirModalidad('presencial', 'Python Developer', 'Teletrabajo España')).toBe('remoto');
        });

        it('conserva la modalidad original cuando no hay pistas en título ni ubicación', () => {
            expect(inferirModalidad('presencial', 'Junior Data Engineer', 'Málaga')).toBe('presencial');
            expect(inferirModalidad('remoto', 'Junior AI Engineer', 'España')).toBe('remoto');
            expect(inferirModalidad('', 'Junior AI Engineer', 'Málaga')).toBe('no especificado');
        });
    });

    describe('limpiarTitulo', () => {
        it('elimina el sufijo de ubicación, modalidad y código postal pegado al título', () => {
            expect(
                limpiarTitulo('Data Engineer (Python & Databricks) - Málaga | Híbrido - Málaga,Málaga,00000,ES'),
            ).toBe('Data Engineer (Python & Databricks)');
            expect(
                limpiarTitulo('Data Engineer (Python & Databricks) – Málaga | Híbrido - Málaga,Málaga,00000,ES'),
            ).toBe('Data Engineer (Python & Databricks)');
            expect(
                limpiarTitulo('SW Specialist  Spec-Driven Development  SDD | Málaga ** Híbrido - Málaga,Málaga,29000,ES'),
            ).toBe('SW Specialist Spec-Driven Development SDD');
        });

        it('elimina direcciones con código postal aunque no tengan etiqueta de modalidad', () => {
            expect(limpiarTitulo('Python Developer - Madrid,Madrid,28001,ES')).toBe('Python Developer');
        });

        it('no recorta títulos limpios normales', () => {
            expect(limpiarTitulo('Junior AI Engineer (Python & FastAPI)')).toBe('Junior AI Engineer (Python & FastAPI)');
            expect(limpiarTitulo('Data Engineer - Big Query - EY GDS Spain - Hybrid')).toBe(
                'Data Engineer - Big Query - EY GDS Spain - Hybrid',
            );
        });
    });

    describe('limpiarEmpresa', () => {
        it('sustituye la empresa por "No indicada" cuando coincide con el título (fallo InfoJobs)', () => {
            expect(
                limpiarEmpresa(
                    'Técnico de IA – Sistemas Multiagente y RAG',
                    'Técnico de IA – Sistemas Multiagente y RAG',
                ),
            ).toBe('No indicada');
            expect(
                limpiarEmpresa('Desarrollador/a de software', 'Desarrollador/a de software'),
            ).toBe('No indicada');
        });

        it('sustituye empresa vacía por "No indicada" y conserva empresas reales', () => {
            expect(limpiarEmpresa('   ', 'Junior Data Engineer')).toBe('No indicada');
            expect(limpiarEmpresa('Grupo Digital', 'Data Engineer')).toBe('Grupo Digital');
        });
    });

    describe('limpiarOferta', () => {
        it('infiere modalidad antes de limpiar el título para no perder la pista de Híbrido', () => {
            const sucia: ParsedOffer = {
                ...baseOffer,
                titulo_puesto: 'Data Engineer (Python & Databricks) - Málaga | Híbrido - Málaga,Málaga,00000,ES',
                modalidad: 'presencial',
            };

            const limpia = limpiarOferta(sucia);
            expect(limpia.modalidad).toBe('hibrido');
            expect(limpia.titulo_puesto).toBe('Data Engineer (Python & Databricks)');
            expect(limpia.empresa).toBe('Grupo Digital');
        });
    });

    describe('claveDeduplicacion y deduplicarOfertas', () => {
        it('genera la misma clave para duplicados de Grupo Digital con sufijos y guiones distintos', () => {
            const c1 = claveDeduplicacion(
                'Grupo Digital',
                'Data Engineer (Python & Databricks) - Málaga | Híbrido - Málaga,Málaga,00000,ES',
            );
            const c2 = claveDeduplicacion('Grupo Digital', 'Data Engineer (Python & Databricks)');
            const c3 = claveDeduplicacion(
                'Grupo Digital',
                'Data Engineer (Python & Databricks) – Málaga | Híbrido - Málaga,Málaga,00000,ES',
            );

            expect(c1).toBe(c2);
            expect(c2).toBe(c3);
        });

        it('deduplica en memoria ofertas con URLs distintas pero misma empresa y título normalizado', () => {
            const o1: ParsedOffer = {
                ...baseOffer,
                titulo_puesto: 'Data Engineer (Python & Databricks)',
                url_oferta: 'https://www.linkedin.com/jobs/view/4494936700',
            };
            const o2: ParsedOffer = {
                ...baseOffer,
                titulo_puesto: 'Data Engineer (Python & Databricks) – Málaga | Híbrido - Málaga,Málaga,00000,ES',
                url_oferta: 'https://www.linkedin.com/jobs/view/4493824772',
            };
            const o3: ParsedOffer = {
                ...baseOffer,
                empresa: 'Otra Empresa',
                titulo_puesto: 'Data Engineer (Python & Databricks)',
                url_oferta: 'https://www.linkedin.com/jobs/view/9999999999',
            };

            const resultado = deduplicarOfertas([o1, o2, o3]);
            expect(resultado).toHaveLength(2);
            expect(resultado.map((o) => o.empresa)).toEqual(['Grupo Digital', 'Otra Empresa']);
        });

        it('no colapsa ofertas de empresas no indicadas de ciudades o fuentes distintas', () => {
            const infojobsMalaga: ParsedOffer = {
                ...baseOffer,
                empresa: 'No indicada',
                titulo_puesto: 'Desarrollador/a de software',
                ubicacion: 'Málaga',
                fuente: 'InfoJobs',
                url_oferta: 'https://infojobs.net/1',
            };
            const linkedinMadrid: ParsedOffer = {
                ...baseOffer,
                empresa: 'No indicada',
                titulo_puesto: 'Desarrollador/a de software',
                ubicacion: 'Madrid',
                fuente: 'LinkedIn',
                url_oferta: 'https://linkedin.com/jobs/view/2',
            };

            expect(deduplicarOfertas([infojobsMalaga, linkedinMadrid])).toHaveLength(2);
        });
    });
});
