import { test } from 'node:test';
import assert from 'node:assert/strict';
import { aplicarTextos, anularFilas, edicionVacia, hayPendientes, recuperarFilas } from './operaciones.ts';
import type { ColumnaPlanilla } from './operaciones.ts';

interface F { id: string; raza: string; sexo: string }
const cols: ColumnaPlanilla<F>[] = [
  { clave: 'raza', titulo: 'Raza', ancho: 100, texto: (f) => f.raza, escribir: (t) => (['Nelore', 'Gyr'].includes(t) ? { cambio: { raza: t } } : { error: 'no' }) },
  { clave: 'sexo', titulo: 'Sexo', ancho: 80, texto: (f) => f.sexo, escribir: (t) => ({ cambio: { sexo: t } }) },
  { clave: 'calc', titulo: 'Calculada', ancho: 80, texto: () => 'x' },
];
const base = new Map<string, F>([['a', { id: 'a', raza: 'Nelore', sexo: 'Hembra' }], ['b', { id: 'b', raza: 'Gyr', sexo: 'Macho' }]]);

test('cambios pendientes, sin cambio real y texto inválido', () => {
  const r = aplicarTextos(edicionVacia<F>(), base, cols, [
    { id: 'a', clave: 'raza', texto: 'Gyr' },
    { id: 'b', clave: 'raza', texto: 'Gyr' },
    { id: 'b', clave: 'sexo', texto: 'AF-1234' },
    { id: 'a', clave: 'calc', texto: 'no se escribe' },
  ], []);
  assert.equal(r.resumen.celdas, 3);
  assert.equal(r.resumen.cambiaron, 2);
  assert.deepEqual(r.ed.cambios.get('a'), { raza: 'Gyr' });
  assert.deepEqual(r.ed.cambios.get('b'), { sexo: 'AF-1234' });
  const r2 = aplicarTextos(r.ed, base, cols, [{ id: 'a', clave: 'raza', texto: 'Xx' }], []);
  assert.equal(r2.resumen.errores, 1);
  assert.equal(r2.ed.invalidos.get('a')?.get('raza'), 'Xx');
  assert.deepEqual(r2.ed.cambios.get('a'), { raza: 'Gyr' }, 'el valor válido anterior sigue');
  const r3 = aplicarTextos(r2.ed, base, cols, [{ id: 'a', clave: 'raza', texto: 'Nelore' }], []);
  assert.equal(r3.ed.invalidos.has('a'), false, 'al corregir se quita el rojo');
  assert.equal(r3.ed.cambios.has('a'), false, 'volver al valor de la base no deja cambio pendiente');
});

test('filas nuevas, anular y recuperar', () => {
  const nueva: F = { id: 'n1', raza: '', sexo: '' };
  const r = aplicarTextos(edicionVacia<F>(), base, cols, [{ id: 'n1', clave: 'raza', texto: 'Gyr' }], [nueva]);
  assert.equal(r.ed.nuevos[0].raza, 'Gyr');
  let ed = anularFilas(r.ed, ['n1', 'a']);
  assert.equal(ed.nuevos.length, 0, 'una fila nueva anulada simplemente se quita');
  assert.ok(ed.anulados.has('a'));
  assert.ok(hayPendientes(ed));
  ed = recuperarFilas(ed, ['a']);
  assert.equal(hayPendientes(ed), false);
});
