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

test('historial de aspiraciones: sesiones, donantes y aspiraciones seguidas sin servir', async () => {
  const { sesionesAspiracion, donantesAspiradas, distribucionSeguidas, numeroEnSerie } = await import('../src/aspiracion.ts');
  const a = (id: string, animal: string, fecha: string, programa: string, aspirados: number | null, viables: number | null, empresa = '') =>
    ({ id, animal, fecha, programa, empresa, tecnico: '', aspirados, viables });
  const l = [
    a('1', 'v1', '2026-06-01', 'OPU 1', 20, 10, 'FERTILIZA'), a('2', 'v2', '2026-06-01', 'OPU 1', 10, 5, 'FERTILIZA'),
    a('3', 'v1', '2026-07-01', 'OPU 2', 30, 20), a('4', 'v1', '2026-08-01', 'OPU 3', null, null), a('5', 'v1', '2026-09-01', 'OPU 4', 12, 8),
    a('6', 'v2', '2026-09-01', 'OPU 4', 8, 4), a('7', 'g1', '2026-09-01', 'OPU 4', 15, 9),
  ];
  const raza = (x: string) => (x.startsWith('g') ? 'Gyr' : 'Nelore');
  const s = sesionesAspiracion(l, raza);
  assert.deepEqual(s.map((x) => [x.programa, x.donantes, x.aspirados, x.viables, x.razas]), [
    ['OPU 4', 3, 35, 21, [['Nelore', 2], ['Gyr', 1]]], ['OPU 3', 1, 0, 0, [['Nelore', 1]]], ['OPU 2', 1, 30, 20, [['Nelore', 1]]], ['OPU 1', 2, 30, 15, [['Nelore', 2]]],
  ]);
  assert.deepEqual(s[3].empresas, ['FERTILIZA']);
  // v2 se inseminó el 15/06 (corta la serie); v1 nunca
  const cortes = (x: string) => (x === 'v2' ? ['2026-06-15'] : []);
  const d = donantesAspiradas(l, l, cortes);
  const por = new Map(d.map((x) => [x.animal, x]));
  assert.equal(por.get('v1')!.seguidas, 4);
  assert.equal(por.get('v1')!.conOvocitos, 3);
  assert.equal(por.get('v2')!.seguidas, 1);
  assert.equal(por.get('v2')!.total, 2);
  assert.deepEqual(distribucionSeguidas(d), [{ n: 1, donantes: 2 }, { n: 4, donantes: 1 }]);
  assert.equal(numeroEnSerie('2026-08-01', ['2026-06-01', '2026-07-01', '2026-08-01', '2026-09-01'], []), 3);
  assert.equal(numeroEnSerie('2026-09-01', ['2026-06-01', '2026-09-01'], ['2026-06-15']), 1);
});
