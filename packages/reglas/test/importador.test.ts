// Importador con los libros de prueba (datos inventados): debe dar lo mismo que el importador v0.3 en Python.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { importar, ErrorImportacion, fechaEscrita, toroKey } from '../src/importador.ts';
import { comoFilaV03 } from './comparar.ts';

const fx = (n: string) => JSON.parse(readFileSync(new URL('../../../test/fixtures/' + n, import.meta.url), 'utf8'));
const inv = fx('prueba-inventario.json');
const aso = fx('prueba-asocebu.json');
const esp = fx('prueba-esperado.json');
const r = importar(inv, aso, { hoy: esp.hoy });
const porFila = new Map(r.animales.map((a) => [a.fila, a]));
const animal = (n: number) => porFila.get(n + 2)!; // animal N del libro de prueba = fila N + 2

test('paridad con el importador v0.3 (Python), columna por columna', () => {
  assert.equal(r.animales.length, esp.animales.length);
  r.animales.forEach((a, i) => {
    const fila = comoFilaV03(a);
    esp.columnas.forEach((col: string, j: number) => {
      assert.equal(String(fila[j]), String(esp.animales[i][j]), `fila ${a.fila} · ${col}`);
    });
  });
});

test('paridad de conteos, madres, toros y ASOCEBÚ', () => {
  const cnt: Record<string, number> = { ...r.resumen.porEstado };
  for (const [k, v] of Object.entries(r.resumen.porFuncion)) cnt['fun ' + k] = v;
  assert.deepEqual(cnt, esp.cnt);
  assert.deepEqual(r.resumen.madres, { viva: esp.madres.viva ?? 0, muerta: esp.madres.muerta ?? 0, sin: esp.madres.sin ?? 0 });
  assert.deepEqual(r.toros.map((t) => [t.nombre, t.veces]), esp.toros);
  assert.deepEqual(r.resumen.asocebu.porEstado, esp.asocebu);
  assert.equal(r.resumen.asocebu.sinAnimal, esp.asocebuSinAnimal);
  assert.equal(r.resumen.asocebu.cambios, esp.asocebuCambios);
  assert.equal(r.resumen.fechasInvertidas, esp.fechasInvertidas);
});

test('decisiones del 13/10/2026', () => {
  assert.equal(animal(1).categoria, 'Multípara');
  assert.deepEqual(animal(1).funciones, ['Donante', 'Vientre']);
  assert.equal(animal(1).sexo, 'Hembra');
  assert.equal(animal(5).raza, 'Holstein');
  assert.equal(animal(5).identificacion, 'arete del chip …0575');
  assert.equal(animal(6).raza, 'Pendiente');
  assert.equal(animal(6).categoria, 'Por definir');
  assert.ok(animal(6).alertas.some((t) => t.startsWith('Paradero por confirmar')));
  assert.equal(animal(7).estado, 'Muerto');
  assert.ok(animal(3).alertas.includes('N.º de ternero repetido (sigue hasta corregirlo)'));
  assert.ok(animal(4).alertas.includes('N.º de ternero repetido (sigue hasta corregirlo)'));
  assert.equal(animal(8).mocho, true);
  assert.equal(animal(14).ternero, '0907');
  assert.equal(animal(15).grado, '1/2');
  assert.equal(animal(15).areteA, '4713-A');
  assert.equal(animal(15).resultadoAsocebu, 'Aceptado');
  assert.equal(animal(17).estado, 'Activo');
  assert.equal(animal(2).padre, 'Curry SEX');
});

test('fecha invertida corregida (aftosa 08/12 → 12/08)', () => {
  assert.equal(animal(5).ultimoTrabajo, '2026-08-12');
  assert.equal(r.resumen.fechasInvertidas, 1);
});

test('registro de ASOCEBÚ con su animal o sin él', () => {
  const g26 = r.asocebu.find((x) => x.hoja === 'Girolando' && x.ternero === '26')!;
  assert.equal(g26.filaAnimal, animal(15).fila);
  assert.equal(g26.fechaRegistro, '2026-07-06');
  assert.equal(g26.nacimiento, null); // 29/02/2026 no existe
  assert.equal(g26.nacimientoTxt, '29/02/2026');
  const g173 = r.asocebu.find((x) => x.ternero === '173')!;
  assert.equal(g173.filaAnimal, null);
  assert.equal(g173.muerto, true);
  const gyr = r.asocebu.find((x) => x.hoja === 'Gyr')!;
  assert.equal(gyr.filaAnimal, null);
  assert.match(gyr.nota, /es otro animal \(Criolla/);
  assert.equal(gyr.fiv, 'FIV N°5');
});

test('sin hoja INVENTARIO GENERAL: error claro', () => {
  assert.throws(() => importar({ Hoja1: [] }, null, { hoy: '2026-10-13' }), ErrorImportacion);
});

test('sin registro de ASOCEBÚ también importa', () => {
  const r2 = importar(inv, null, { hoy: '2026-10-13' });
  assert.equal(r2.animales.length, 19);
  assert.equal(r2.asocebu.length, 0);
});

test('utilidades', () => {
  assert.equal(fechaEscrita('Junio 2, 2026'), '2026-06-02');
  assert.equal(fechaEscrita('Agosto 12, 2026'), '2026-08-12');
  assert.equal(fechaEscrita('algo'), null);
  assert.equal(toroKey('MAGNUS MAXIMA'), 'MAGNUS');
  assert.equal(toroKey('PeakAltaMayo'), 'MAYO');
  assert.equal(toroKey('EL CRIADOR'), 'CRIADOR');
  assert.equal(toroKey('COROMANDEL FIV'), 'COROMANDEL');
});
