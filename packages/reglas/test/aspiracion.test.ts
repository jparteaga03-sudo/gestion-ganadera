import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { DonanteOpu, InfoOpu } from '../src/aspiracion.ts';
import { esDonanteOpu, evaluarOpu, listaOpu, razasOpu } from '../src/aspiracion.ts';

const v = (id: string, extra: Partial<DonanteOpu> = {}): DonanteOpu => ({ id, estado: 'Activo', sexo: 'Hembra', categoria: 'Multípara', raza: 'Nelore', rgd: 'HGA-1', la: '', estadoRepro: 'Vacía', ...extra });
const i = (extra: Partial<InfoOpu> = {}): InfoOpu => ({ gestacion: null, diasParto: null, partoDudoso: null, ...extra });

test('19/11/2026: quién se puede aspirar', () => {
  assert.ok(evaluarOpu(v('a'), i({ diasParto: 45 }), false).entra);
  assert.equal(evaluarOpu(v('a'), i({ diasParto: 45 }), false).detalle, 'Vacía · 45 días posparto');
  assert.match(evaluarOpu(v('b'), i({ diasParto: 20 }), false).motivo, /Parió hace 20 días \(menos de 30\)/);
  assert.ok(evaluarOpu(v('c', { estadoRepro: 'Preñada (IATF)' }), i({ gestacion: 80 }), false).entra, 'preñada de 2,6 meses');
  assert.match(evaluarOpu(v('d', { estadoRepro: 'Preñada (IATF)' }), i({ gestacion: 120 }), false).motivo, /más de 3/);
  assert.match(evaluarOpu(v('e', { estadoRepro: 'Preñada' }), i(), false).motivo, /sin fecha de servicio/);
  assert.match(evaluarOpu(v('f', { estadoRepro: 'Pendiente de confirmación' }), i(), false).motivo, /Pendiente de confirmación/);
  assert.match(evaluarOpu(v('g', { estadoRepro: 'Preñada (IATF)' }), i({ partoDudoso: '2026-10-14' }), false).motivo, /Parto dudoso: debía parir el 14\/10\/2026/);
  assert.match(evaluarOpu(v('h', { rgd: '', la: 'LA-9' }), i(), false).motivo, /L\.A\./);
  assert.ok(evaluarOpu(v('h', { rgd: '', la: 'LA-9' }), i(), true).entra, 'con la casilla de las L.A.');
  assert.ok(!esDonanteOpu(v('x', { categoria: 'Nulípara' })));
  assert.ok(!esDonanteOpu(v('y', { rgd: '', la: '' })));
  assert.ok(!esDonanteOpu(v('z', { estado: 'Vendido' })));
});

test('19/11/2026: la lista por razas, con las L.A. de una raza y lo agregado o quitado a mano', () => {
  const l = [v('n1'), v('n2', { rgd: '', la: 'LA-1' }), v('n3', { estadoRepro: 'Pendiente de confirmación' }), v('g1', { raza: 'Gyr' }), v('g2', { raza: 'Gyr', rgd: '', la: 'LA-2' }), v('o1', { raza: 'Girolando' })];
  assert.deepEqual(razasOpu(l), ['Nelore', 'Gyr', 'Girolando']);
  const info = () => i();
  const ids = (x: DonanteOpu[]) => x.map((a) => a.id);
  assert.deepEqual(ids(listaOpu(l, ['Nelore', 'Gyr'], new Set(), info, { agregadas: new Set(), quitadas: new Set() })), ['n1', 'g1']);
  assert.deepEqual(ids(listaOpu(l, ['Nelore', 'Gyr'], new Set(['Gyr']), info, { agregadas: new Set(), quitadas: new Set() })), ['n1', 'g1', 'g2']);
  assert.deepEqual(ids(listaOpu(l, ['Nelore', 'Gyr'], new Set(), info, { agregadas: new Set(['n2']), quitadas: new Set(['g1']) })), ['n1', 'n2']);
});
