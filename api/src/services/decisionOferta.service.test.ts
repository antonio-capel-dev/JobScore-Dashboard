import { describe, it, expect } from 'vitest';
import { construirBandeja, decidirOferta, type EntradaDecision } from './decisionOferta.service';

const base: EntradaDecision = {
    titulo_puesto: 'Desarrollador Python junior', empresa: 'Empresa', url_oferta: 'https://www.infojobs.net/malaga/python/of-iaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
    fuente: 'InfoJobs', modalidad: 'hibrido', ubicacion: 'Málaga',
    fecha_scrape: '2026-12-14', fecha_publicacion: '2026-12-14', experiencia_requerida: null,
};
const ahora = new Date('2026-12-14T20:00:00Z').getTime();

describe('decisiones sin inventar requisitos', () => {
    it('solo recomienda postular si el anuncio respalda nivel, ubicación y jornada', () => {
        expect(decidirOferta({ ...base, description: 'No se requiere experiencia. Turno de mañana de 20 horas semanales.' }))
            .toMatchObject({ accion: 'postular', evidencia: expect.stringContaining('20 horas semanales') });
    });

    it('no convierte la etiqueta Junior / Entry en experiencia ni remoto en horario', () => {
        expect(decidirOferta({ ...base, modalidad: 'remoto', ubicacion: 'España', experiencia_requerida: 'Junior / Entry' }))
            .toMatchObject({ accion: 'aclarar', evidencia: null });
    });

    it('conserva una jornada completa remota para aclaración si encaja técnicamente', () => {
        expect(decidirOferta({ ...base, description: 'Sin experiencia. Jornada completa de 09:00 a 18:00.' }))
            .toMatchObject({ accion: 'aclarar', evidencia: expect.stringContaining('18:00') });
    });

    it('descarta tres años obligatorios pero no una preferencia ni la edad de la empresa', () => {
        expect(decidirOferta({ ...base, description: 'Se requieren 3 años de experiencia en Python.' }).accion).toBe('descartar');
        expect(decidirOferta({ ...base, description: 'Somos una empresa con 15 años de experiencia. Se valoran 3 años de experiencia.' }).accion).toBe('aclarar');
    });

    it('separa convenio pendiente y anuncios cerrados', () => {
        expect(decidirOferta({ ...base, description: 'Convenio de prácticas necesario.' }).accion).toBe('aclarar');
        expect(decidirOferta({ ...base, description: 'Oferta cerrada.' }).accion).toBe('descartar');
    });

    it('no recomienda postular de nuevo, deduplica variantes de URL y deja ver capturas sin score', () => {
        const duplicada = { ...base, url_oferta: base.url_oferta + '?utm=x', estado_candidatura: 'enviada' };
        const otra = { ...base, url_oferta: 'https://www.linkedin.com/jobs/view/123', fuente: 'LinkedIn', pendiente: true };
        const resultado = construirBandeja([base, duplicada, otra], ahora);
        expect(resultado.prioritarias).toHaveLength(1);
        expect(resultado.prioritarias[0]).toMatchObject({ fuente: 'LinkedIn', pendiente: true });
    });

    it('pone Málaga delante de remoto aunque la remota sea más reciente', () => {
        const remota = { ...base, titulo_puesto: 'AI Engineer junior', modalidad: 'remoto', ubicacion: 'España',
            url_oferta: 'https://www.linkedin.com/jobs/view/456', fuente: 'LinkedIn' };
        const local = { ...base, titulo_puesto: 'Integrations Engineer', fecha_publicacion: '2026-12-01',
            url_oferta: 'https://www.linkedin.com/jobs/view/789', fuente: 'LinkedIn' };
        expect(construirBandeja([remota, local], ahora).prioritarias.map(f => f.zona)).toEqual(['malaga', 'remoto']);
    });
});
