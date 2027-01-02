import test from 'node:test';
import assert from 'node:assert/strict';
import { contarEncajes, seleccionarTarjetaEncaje, alternarFiltroEncaje } from '../src/utils/encajeTarjeta.ts';

const ofertas = scores => scores.map(score => Object.freeze({ score }));

test('si hay ofertas de 75 o más, conserva etiqueta, umbral y conteo alto', () => {
    const conteos = contarEncajes(ofertas([null, 59, 60, 74, 75, 90]));
    assert.deepEqual(conteos, { encajeAlto: 2, encaje60: 4 });
    assert.deepEqual(seleccionarTarjetaEncaje(conteos, false),
        { umbral: 75, etiqueta: 'Encaje alto (75+)', cantidad: 2 });
});

test('si no hay ofertas 75+, muestra el número real de 60+, incluidos 60 y 74', () => {
    const lista = Object.freeze(ofertas([null, 59, 60, 61, 74]));
    const conteos = contarEncajes(lista);
    assert.deepEqual(conteos, { encajeAlto: 0, encaje60: 3 });
    assert.deepEqual(seleccionarTarjetaEncaje(conteos, false),
        { umbral: 60, etiqueta: 'Encaje 60+', cantidad: 3 });
    assert.deepEqual(lista.map(o => o.score), [null, 59, 60, 61, 74]);
});

test('sin encaje de 60+ muestra cero real; nunca inventa oferta ni eleva puntuación', () => {
    assert.deepEqual(seleccionarTarjetaEncaje(contarEncajes(ofertas([null, 0, 59])), false),
        { umbral: 60, etiqueta: 'Encaje 60+', cantidad: 0 });
});

test('carga inicial mantiene etiqueta 75+; Header muestra un guion durante la carga', () => {
    assert.deepEqual(seleccionarTarjetaEncaje(contarEncajes([]), true),
        { umbral: 75, etiqueta: 'Encaje alto (75+)', cantidad: 0 });
});

test('el filtro es coherente con la tarjeta y se desactiva al pulsar de nuevo', () => {
    assert.equal(alternarFiltroEncaje(0, 60), 60);
    assert.equal(alternarFiltroEncaje(60, 60), 0);
    assert.equal(alternarFiltroEncaje(75, 60), 60);
    assert.equal(alternarFiltroEncaje(0, 75), 75);
    assert.equal(alternarFiltroEncaje(75, 75), 0);
    assert.equal(alternarFiltroEncaje(60, 75), 75);
});
