import {describe,it,expect} from 'vitest';
import {vistaIngesta} from './offerVisibility';
describe('datos de oferta permitidos al cliente de ingesta',()=>{
    const oferta={id:7,empresa:'Empresa de ejemplo',titulo_puesto:'Junior Data Engineer',score:82,
        url_oferta:'https://example.invalid/oferta/7',estado_candidatura:'entrevista',estado_actualizado_en:'2026-12-01T10:00:00Z',notas:'Privadas',
        brecha_principal:'Privada',recomendacion:'Privada',tecnologias_coincidentes:['Privada'],encaja_perfil:'Si',columna_nueva:'Privada'};
    it('solo expone la lista explícita de campos de la oferta',()=>{
        expect(vistaIngesta(oferta)).toEqual({id:7,empresa:'Empresa de ejemplo',titulo_puesto:'Junior Data Engineer',url_oferta:'https://example.invalid/oferta/7'});
    });
    it('no modifica la fila original',()=>{
        vistaIngesta(oferta);expect(oferta.notas).toBe('Privadas');expect(oferta.estado_candidatura).toBe('entrevista');
    });
});
