import test from 'node:test';
import assert from 'node:assert/strict';
import {
    esUrlAdzuna, fuenteMostrada, normalizarFuenteOferta, esFuenteAdzuna,
    listarFuentesDisponibles, coincideFuente, contarFuentesPortales, resolverFuenteFiltro,
} from '../src/utils/fuentesOfertas.ts';
import { estaEnVentanaPublica } from '../src/utils/vistaPublica.ts';

const csv = (url) => ({ fuente: 'CSV Subido', url_oferta: url });
const ahora = Date.parse('2027-01-02T00:00:00Z');

test('hosts Adzuna válidos, sin coincidencias parciales', () => {
    for (const url of [
        'https://www.adzuna.es/a', 'https://adzuna.com/a', 'https://jobs.adzuna.co.uk/a',
    ]) assert.equal(esUrlAdzuna(url), true);
    for (const url of [
        'https://noadzuna.es/a', 'https://adzuna.es.evil.example/a', 'https://example.com/adzuna.es',
        'https://example.com/?next=https://adzuna.es', 'https://adzuna.es@evil.example/a',
        'https://evil.example@www.adzuna.es/a', 'ftp://www.adzuna.es/a', 'malformada', '',
    ]) assert.equal(esUrlAdzuna(url), false, url);
});

test('solo CSV genérico se corrige; fuentes explícitas y ausentes permanecen', () => {
    assert.equal(fuenteMostrada(csv('https://www.adzuna.es/a')), 'Adzuna');
    assert.equal(fuenteMostrada({ fuente: ' csv SUBIDO ', url_oferta: 'https://www.adzuna.es/a' }), 'Adzuna');
    assert.equal(fuenteMostrada(csv('https://example.com/a')), 'Importación manual');
    assert.equal(fuenteMostrada(csv('malformada')), 'Importación manual');
    for (const fuente of ['InfoJobs', 'LinkedIn', 'Tecnoempleo', 'manual', 'Fuente propia', null]) {
        const original = { fuente, url_oferta: 'https://www.adzuna.es/a' };
        assert.equal(fuenteMostrada(original), fuente);
        assert.equal(normalizarFuenteOferta(original), original);
    }
    assert.equal(esFuenteAdzuna({ fuente: 'Adzuna', url_oferta: 'https://example.com/a' }), true);
    assert.equal(esFuenteAdzuna({ fuente: 'LinkedIn', url_oferta: 'https://www.adzuna.es/a' }), false);
});

test('no modifica la oferta original ni una fecha ni cualquier otro campo', () => {
    const original = Object.freeze({
        ...csv('https://www.adzuna.es/a'),
        fecha_publicacion: '2026-09-28', fecha_scrape: '2026-09-29', created_at: '2026-12-17T08:03:34Z',
        id: 1, score: 70, notas: null, estado_candidatura: null,
    });
    const vista = normalizarFuenteOferta(original);
    assert.deepEqual(vista, { ...original, fuente: 'Adzuna' });
    assert.equal(original.fuente, 'CSV Subido');
    assert.equal(estaEnVentanaPublica(vista, ahora), false);
    assert.equal(normalizarFuenteOferta(vista), vista);
});

test('desplegable histórico y filtro comparten etiqueta; KPI reciente no fuerza cuatro portales', () => {
    const actuales = ['LinkedIn', 'InfoJobs', 'Tecnoempleo'].map(fuente => ({
        fuente, url_oferta: 'https://example.com/a', fecha_publicacion: '2026-12-30',
    }));
    const antiguas = [{ ...csv('https://www.adzuna.es/a'), fecha_publicacion: '2026-09-28' }];
    const todas = [...actuales, ...antiguas, { ...csv('https://example.com/a'), fecha_publicacion: '2026-12-30' }];
    const recientes = todas.filter(o => estaEnVentanaPublica(o, ahora));
    assert.deepEqual(listarFuentesDisponibles(recientes), ['Importación manual','InfoJobs','LinkedIn','Tecnoempleo']);
    assert.equal(contarFuentesPortales(recientes), 3);
    assert.equal(contarFuentesPortales(todas), 4);
    assert.deepEqual(listarFuentesDisponibles(todas), ['Adzuna','Importación manual','InfoJobs','LinkedIn','Tecnoempleo']);
    assert.deepEqual(todas.filter(o => coincideFuente(o, 'Adzuna')), antiguas);
    assert.equal(todas.filter(o => coincideFuente(o, 'Importación manual')).length, 1);
    assert.equal(todas.filter(o => coincideFuente(o, 'todas')).length, todas.length);
    assert.equal(resolverFuenteFiltro('Adzuna', listarFuentesDisponibles(todas)), 'Adzuna');
    assert.equal(resolverFuenteFiltro('Adzuna', listarFuentesDisponibles(recientes)), 'todas');
});

test('un portal Adzuna recentísimo sí aumenta la métrica; no se cuenta un manual como portal', () => {
    const ofertas = [
        { fuente: 'LinkedIn', url_oferta: 'https://example.com' },
        { fuente: ' linkedin ', url_oferta: 'https://example.com' },
        csv('https://www.adzuna.es/a'),
        { fuente: 'Adzuna', url_oferta: 'https://example.com' },
        { fuente: 'manual', url_oferta: 'https://example.com' },
        { fuente: null, url_oferta: 'https://example.com' },
    ];
    assert.equal(contarFuentesPortales(ofertas), 2);
    assert.equal(ofertas.filter(o => coincideFuente(o, 'adzuna')).length, 2);
});
