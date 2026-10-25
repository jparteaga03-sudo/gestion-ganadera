import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buscar, contiene, ultimos4 } from '../src/identificar.ts';

const base = { eid: '', eid4: '', lomo: '', ternero: '', numRegistro: '', areteA: '', estado: 'Activo' };
const A = [
  { ...base, n: 1, eid: '982000000010575', lomo: '1-101' },
  { ...base, n: 2, eid4: '0575', lomo: '2-206' },
  { ...base, n: 3, ternero: '0297' },
  { ...base, n: 4, ternero: '297' },
  { ...base, n: 5, lomo: '206', ternero: '310' },
  { ...base, n: 6, numRegistro: 'PRBL-0125', areteA: '9003-A', ternero: '26' },
  { ...base, n: 7, ternero: '575', estado: 'Muerto' },
];
const ns = (q: string) => buscar(q, A).map((c) => c.animal.n);

test('chip completo', () => {
  assert.deepEqual(ns('982000000010575'), [1]);
  assert.deepEqual(ns('982 000 000 010 575'), [1]);
});

test('4 números: chip y arete de chip perdido (lista para elegir)', () => {
  const r = buscar('0575', A);
  assert.deepEqual(r.map((c) => c.animal.n), [1, 2, 7]);
  assert.equal(r[0].por, 'últimos 4 del chip');
  assert.equal(r[1].por, 'arete del chip perdido');
  assert.equal(r[2].por, 'N.º de ternero');
});

test('N.º de ternero con o sin ceros, repetido aparece dos veces', () => {
  assert.deepEqual(ns('297'), [3, 4]);
  assert.deepEqual(ns('T-310'), [5]);
});

test('lomo y registro', () => {
  assert.deepEqual(ns('2-206'), [2]);
  assert.deepEqual(ns('206'), [5]);
  assert.deepEqual(ns('prbl 125'), [6]);
  assert.deepEqual(ns('9003A'), [6]);
});

test('activos primero', () => {
  assert.equal(buscar('575', A)[0].animal.n, 7);
  assert.deepEqual(ns(''), []);
});

test('contiene y últimos 4', () => {
  assert.ok(contiene('0105', A[0]));
  assert.ok(!contiene('xyz', A[0]));
  assert.equal(ultimos4(A[0]), '0575');
  assert.equal(ultimos4(A[1]), '0575');
  assert.equal(ultimos4(A[2]), '');
});

test('la donante se encuentra por su RGN aunque su registro principal sea el RGD (FIV)', () => {
  const d = { n: 99, eid: '', eid4: '', lomo: '9-901', ternero: '', numRegistro: 'GYR-9001', areteA: '', estado: 'Activo', rgn: 'REIG-901', rgd: 'GYR-9001', la: '' };
  assert.equal(buscar('REIG-901', [d])[0]?.por, 'RGN');
  assert.equal(buscar('reig 901', [d]).length, 1);
  assert.equal(buscar('GYR-9001', [d]).length, 1, 'sin repetir');
});
