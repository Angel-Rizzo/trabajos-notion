import './helpers/setup.js';
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { fromNotion, norm, toNotion } from '../src/notion/mappers.js';

describe('norm', () => {
  it('ignora mayúsculas, tildes y espacios repetidos', () => {
    assert.equal(norm('  Av.  Colón 123 '), norm('av. colon 123'));
  });
});

describe('toNotion', () => {
  it('select: reemplaza comas, recorta y limita a 100 caracteres', () => {
    assert.equal(toNotion('select', ' Alsina 1, Bahía ').select.name, 'Alsina 1 - Bahía');
    assert.equal(toNotion('select', 'a'.repeat(300)).select.name.length, 100);
  });
  it('arma número, relación, fecha y checkbox', () => {
    assert.deepEqual(toNotion('number', '5'), { number: 5 });
    assert.deepEqual(toNotion('relation', 'abc'), { relation: [{ id: 'abc' }] });
    assert.deepEqual(toNotion('date', '2026-12-03'), { date: { start: '2026-12-03' } });
    assert.deepEqual(toNotion('checkbox', 0), { checkbox: false });
  });
  it('rechaza un tipo desconocido', () => {
    assert.throws(() => toNotion('inventado', 'x'));
  });
});

describe('fromNotion', () => {
  it('lee los tipos simples', () => {
    assert.equal(fromNotion({ type: 'title', title: [{ plain_text: 'Hola' }] }), 'Hola');
    assert.equal(fromNotion({ type: 'number', number: 0.6 }), 0.6);
    assert.equal(fromNotion({ type: 'number', number: null }), '');
    assert.equal(fromNotion({ type: 'select', select: { name: 'X' } }), 'X');
    assert.equal(fromNotion({ type: 'email', email: 'a@b.c' }), 'a@b.c');
    assert.equal(fromNotion(undefined), '');
  });
  it('relación: devuelve los IDs, nunca "[object Object]"', () => {
    assert.equal(fromNotion({ type: 'relation', relation: [{ id: 'a' }, { id: 'b' }] }), 'a,b');
  });
  it('rollup, fórmula y personas se convierten en texto legible', () => {
    const rollup = { type: 'rollup', rollup: { type: 'array', array: [
      { type: 'title', title: [{ plain_text: 'Ana' }] }, { type: 'title', title: [{ plain_text: 'Luis' }] }] } };
    assert.equal(fromNotion(rollup), 'Ana, Luis');
    assert.equal(fromNotion({ type: 'formula', formula: { type: 'string', string: 'hola' } }), 'hola');
    assert.equal(fromNotion({ type: 'formula', formula: { type: 'boolean', boolean: true } }), 'Sí');
    assert.equal(fromNotion({ type: 'people', people: [{ name: 'Pedro' }] }), 'Pedro');
  });
  it('un tipo desconocido con objeto queda vacío', () => {
    assert.equal(fromNotion({ type: 'raro', raro: { x: 1 } }), '');
  });
});
