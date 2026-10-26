import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EN_BLANCO, aplicarFiltros, conteos, extremos, textoFiltro } from '../src/filtros.ts';
import type { Dimension, Filtros } from '../src/filtros.ts';

interface V { raza: string; fun: string[]; peso: number | null; parto: string | null }
const filas: V[] = [
  { raza: 'Nelore', fun: ['Vientre'], peso: 350, parto: '2026-12-01' },
  { raza: 'Nelore', fun: ['Vientre', 'Donante'], peso: 420, parto: null },
  { raza: 'Gyr', fun: [], peso: null, parto: '2027-02-01' },
  { raza: '', fun: ['Receptora'], peso: 300, parto: '2026-11-15' },
];
const dims: Dimension<V>[] = [
  { clave: 'raza', titulo: 'Raza', grupo: 'Animal', tipo: 'lista', valores: (x) => [x.raza] },
  { clave: 'fun', titulo: 'Funciones', grupo: 'Animal', tipo: 'lista', valores: (x) => x.fun },
  { clave: 'peso', titulo: 'Peso', grupo: 'Pesos', tipo: 'numero', numero: (x) => x.peso, unidad: 'kg' },
  { clave: 'parto', titulo: 'Parto', grupo: 'Repro', tipo: 'fecha', fecha: (x) => x.parto },
];

test('listas con «(En blanco)», varios valores por fila y conteos con los demás filtros', () => {
  assert.deepEqual(conteos(filas, dims[0]), [['Nelore', 2], ['Gyr', 1], [EN_BLANCO, 1]]);
  const f: Filtros = { raza: { tipo: 'lista', sel: ['Nelore', EN_BLANCO] } };
  assert.equal(aplicarFiltros(filas, dims, f).length, 3);
  const g: Filtros = { ...f, fun: { tipo: 'lista', sel: ['Donante'] } };
  assert.deepEqual(aplicarFiltros(filas, dims, g).map((x) => x.peso), [420]);
  // los conteos de una lista no se filtran por ella misma
  assert.deepEqual(conteos(aplicarFiltros(filas, dims, g, 'raza'), dims[0]), [['Nelore', 1]]);
});

test('rangos de números y fechas, con o sin los en blanco', () => {
  const f: Filtros = { peso: { tipo: 'rango', desde: 320, hasta: null, blanco: false } };
  assert.deepEqual(aplicarFiltros(filas, dims, f).map((x) => x.peso), [350, 420]);
  const g: Filtros = { parto: { tipo: 'rango', desde: '2026-11-01', hasta: '2026-12-31', blanco: true } };
  assert.equal(aplicarFiltros(filas, dims, g).length, 3);
  assert.deepEqual(extremos(filas, dims[2]), { min: 300, max: 420, enBlanco: 1 });
  assert.equal(textoFiltro(dims[2], f.peso, (x) => x), 'Peso: desde 320 kg');
});
