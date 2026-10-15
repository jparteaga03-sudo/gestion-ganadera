import { test } from 'node:test';
import assert from 'node:assert/strict';
import { leerTSV, escribirTSV } from '../src/tsv.ts';

test('columna copiada de Excel (con salto final)', () => {
  assert.deepEqual(leerTSV('GIROLANDO\r\nNELORE\r\n\r\nGYR\r\n'), [['GIROLANDO'], ['NELORE'], [''], ['GYR']]);
});

test('bloque de varias columnas y celdas vacías', () => {
  assert.deepEqual(leerTSV('4321\t\t\r\n982000000012345\t1-101\t231\r\n'), [['4321', '', ''], ['982000000012345', '1-101', '231']]);
});

test('celdas con salto de línea y comillas', () => {
  assert.deepEqual(leerTSV('"VACA\nNOTA"\tA\r\n"dijo ""sí"""\tB\r\n'), [['VACA\nNOTA', 'A'], ['dijo "sí"', 'B']]);
});

test('ida y vuelta', () => {
  const t = [['a', 'b\nc', 'd"e'], ['', 'x', '']];
  assert.deepEqual(leerTSV(escribirTSV(t)), t);
  assert.equal(escribirTSV([['1', '2'], ['3', '4']]), '1\t2\r\n3\t4');
});

test('una sola celda', () => {
  assert.deepEqual(leerTSV('hola'), [['hola']]);
  assert.deepEqual(leerTSV(''), []);
});
