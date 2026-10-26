import { test } from 'node:test';
import assert from 'node:assert/strict';
import { s, eidNorm, lomoNorm, numNorm, regNorm, toDate, fmt, fechaDe, fechaDeTitulo, diasEntre, sumarDias, titulo, capitalizar, mayusculaInicial, frases } from '../src/texto.ts';

test('s: texto de celda, números enteros sin decimales y HOLANDO = Holstein', () => {
  assert.equal(s(null), '');
  assert.equal(s(undefined), '');
  assert.equal(s(297), '297');
  assert.equal(s(1.5), '1.5');
  assert.equal(s('  hola  '), 'hola');
  assert.equal(s('HOLANDO'), 'HOLSTEIN');
  assert.equal(s('Criolla de holando'), 'Criolla de Holstein');
  assert.equal(s('HOLANDOS'), 'HOLANDOS');
  assert.equal(s({ f: '2026-02-23' }), '2026-02-23 00:00:00');
});

test('normalizadores de identificación', () => {
  assert.equal(eidNorm(' 982 000 123 '), '982000123');
  assert.equal(lomoNorm('0-000'), '');
  assert.equal(lomoNorm('0'), '');
  assert.equal(lomoNorm('4-210'), '4-210');
  assert.equal(numNorm('0297'), '297');
  assert.equal(numNorm('T-310'), '310');
  assert.equal(numNorm(26), '26');
  assert.equal(numNorm('REM-A-9'), 'REM-A-9');
  assert.equal(regNorm('PRBL-045'), 'PRBL-45');
  assert.equal(regNorm('prbl 0045'), 'PRBL-45');
  assert.equal(regNorm('PRBL45'), 'PRBL-45');
});

test('fechas: válidas, inválidas, texto y títulos', () => {
  assert.equal(fechaDe(2026, 2, 29), null);
  assert.equal(fechaDe(2024, 2, 29), '2024-02-29');
  assert.equal(toDate('29/02/2026'), null);
  assert.equal(toDate('5/3/26'), '2026-03-05');
  assert.equal(toDate('05-03-2026'), '2026-03-05');
  assert.equal(toDate({ f: '2026-10-13' }), '2026-10-13');
  assert.equal(toDate('hola'), null);
  assert.equal(fmt('2026-03-05'), '05/03/2026');
  assert.equal(fmt(null), '');
  assert.equal(fechaDeTitulo('PESO 05/10/26'), '2026-10-05');
  assert.equal(fechaDeTitulo('IATF 23/02/2026'), '2026-02-23');
  assert.equal(fechaDeTitulo('TORO'), null);
  assert.equal(diasEntre('2026-02-23', '2026-12-03'), 283);
  assert.equal(sumarDias('2026-02-23', 283), '2026-12-03');
  assert.equal(sumarDias('2026-03-01', -1), '2026-02-28');
});

test('mayúsculas como en Python', () => {
  assert.equal(titulo('GIROLANDO'), 'Girolando');
  assert.equal(titulo('CRIOLLA DE GYR'), 'Criolla De Gyr');
  assert.equal(capitalizar('MAGNUS'), 'Magnus');
});

test('mayúscula al iniciar cada frase o palabra suelta', () => {
  assert.equal(mayusculaInicial('nueva'), 'Nueva');
  assert.equal(mayusculaInicial('ñandú'), 'Ñandú');
  assert.equal(mayusculaInicial('¿cuántas?'), '¿Cuántas?');
  assert.equal(mayusculaInicial('6 vacas'), '6 vacas');
  assert.equal(mayusculaInicial('…0636'), '…0636');
  assert.equal(mayusculaInicial('REI-41'), 'REI-41');
  assert.equal(mayusculaInicial(''), '');
  assert.equal(frases('mañana 39,7 L · tarde 34,6 L'), 'Mañana 39,7 L · Tarde 34,6 L');
  assert.equal(frases('sin registro · Girolando'), 'Sin registro · Girolando');
  assert.equal(frases('REI-41 · 12 L · 3 días'), 'REI-41 · 12 L · 3 días');
});
