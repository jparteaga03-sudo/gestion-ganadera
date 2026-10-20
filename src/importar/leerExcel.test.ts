// Prueba de lectura con SheetJS (corre donde estén instaladas las dependencias, por ejemplo en GitHub Actions).
// Usa los libros de prueba con datos inventados: deben leerse igual que con openpyxl y dar el mismo resultado
// que el importador de referencia en Python.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { leerLibro, HOJAS_INVENTARIO, HOJAS_ASOCEBU } from './leerExcel.ts';
import { importar } from '../../packages/reglas/src/importador.ts';
import { comoFilaV03 } from '../../packages/reglas/test/comparar.ts';

const fx = (n: string) => new URL('../../test/fixtures/' + n, import.meta.url);
const json = (n: string) => JSON.parse(readFileSync(fx(n), 'utf8'));

test('SheetJS lee el inventario de prueba igual que openpyxl (fechas incluidas)', () => {
  const libro = leerLibro(readFileSync(fx('inventario-prueba.xlsx')), HOJAS_INVENTARIO);
  assert.deepEqual(Object.keys(libro), ['INVENTARIO GENERAL', 'MUERTES-VENTAS']);
  assert.deepEqual(libro, json('prueba-inventario.json'));
});

test('SheetJS lee el registro de ASOCEBÚ de prueba igual que openpyxl', () => {
  const libro = leerLibro(readFileSync(fx('asocebu-prueba.xlsx')), HOJAS_ASOCEBU);
  assert.deepEqual(libro, json('prueba-asocebu.json'));
});

test('de Excel a la base: mismo resultado que el importador v0.3', () => {
  const inv = leerLibro(readFileSync(fx('inventario-prueba.xlsx')), HOJAS_INVENTARIO);
  const aso = leerLibro(readFileSync(fx('asocebu-prueba.xlsx')), HOJAS_ASOCEBU);
  const esp = json('prueba-esperado.json');
  const r = importar(inv, aso, { hoy: esp.hoy });
  // los de MUERTES-VENTAS que no están en el inventario (fila negativa) no los compara el importador v0.3
  assert.deepEqual(r.animales.filter((a) => a.fila > 0).map((a) => comoFilaV03(a).map(String)), esp.animales.map((f: unknown[]) => f.map(String)));
});
