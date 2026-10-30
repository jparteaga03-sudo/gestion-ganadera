import assert from 'node:assert/strict';
import { test } from 'node:test';
import { diasAbierta, estadoProductivo, hitosProductivos } from '../src/productivo.ts';
import { casosDe } from '../src/casos.ts';
import { vacaEnLeche } from '../src/leche.ts';

test('estado productivo: lo último que pasó manda; el parto la vuelve a producción', () => {
  const tr = [
    { tipo: 'leche', fecha: '2026-09-11', texto: 'En producción', valor: 12 },
    { tipo: 'secado', fecha: '2026-10-29', texto: 'Seca', valor: null },
  ];
  assert.deepEqual(estadoProductivo(hitosProductivos(tr, []), '2026-10-30'), { estado: 'Seca', desde: '2026-10-29', fuente: 'Secado' });
  assert.equal(estadoProductivo(hitosProductivos(tr, ['2026-12-20']), '2026-12-25').estado, 'En producción');
  assert.equal(estadoProductivo(hitosProductivos([], []), '2026-10-30').estado, 'Sin dato');
  const man = [...tr, { tipo: 'estadoProductivo', fecha: '2026-10-30', texto: 'En producción', valor: null }];
  assert.equal(estadoProductivo(hitosProductivos(man, []), '2026-10-30').fuente, 'Corrección a mano');
});

test('días abierta: del parto al servicio que la preñó, o a hoy', () => {
  assert.equal(diasAbierta('2026-01-01', '2026-03-02', '2026-10-01'), 60);
  assert.equal(diasAbierta('2026-08-01', null, '2026-10-30'), 90);
  assert.equal(diasAbierta(null, null, '2026-10-30'), null);
});

test('casos: abiertos hasta resolver; tratamientos y curaciones unidos; la muerte los cierra', () => {
  const tr = [
    { id: 'e1', animalId: 'a', fecha: '2026-10-20', tipo: 'caso', texto: 'Metritis', nota: '', origen: 'Manga', datos: { caso: 'c1', parte: 'Aparato reproductor' } },
    { id: 'e2', animalId: 'a', fecha: '2026-10-21', tipo: 'curacion', texto: 'Spray', nota: '', origen: 'Manga', datos: { caso: 'c1', parte: 'Ubre', producto: 'Spray' } },
    { id: 'e3', animalId: 'b', fecha: '2026-10-20', tipo: 'caso', texto: 'Cojera', nota: '', origen: 'Manga', datos: { caso: 'c2', parte: '' } },
    { id: 'e4', animalId: 'b', fecha: '2026-10-25', tipo: 'casoCerrado', texto: 'Cojera', nota: 'Bien', origen: 'Manga', datos: { caso: 'c2' } },
    { id: 'e5', animalId: 'm', fecha: '2026-10-01', tipo: 'caso', texto: 'Neumonía', nota: '', origen: 'Manga', datos: { caso: 'c3' } },
  ];
  const san = [{ id: 's1', animalId: 'a', fecha: '2026-10-20', producto: 'PGF', dosis: '2 ml', motivo: 'metritis', detalle: 'Tratamiento hormonal', datos: { caso: 'c1', hormonal: true } }];
  const c = casosDe(tr, san, [{ id: 'a', estado: 'Activo', bajaFecha: null }, { id: 'b', estado: 'Activo', bajaFecha: null }, { id: 'm', estado: 'Muerto', bajaFecha: '2026-10-10' }]);
  const por = new Map(c.map((x) => [x.id, x]));
  assert.equal(por.get('c1')!.cierre, null);
  assert.equal(por.get('c1')!.tratamientos[0].hormonal, true);
  assert.equal(por.get('c1')!.curaciones.length, 1);
  assert.equal(por.get('c2')!.cierre!.como, 'Resuelto');
  assert.equal(por.get('c3')!.cierre!.como, 'Murió');
});

test('PRODUCCIÓN LECHERA: un secado después del último control la deja seca', () => {
  const evs = [{ fecha: '2026-09-11', valor: 12, texto: 'En producción' }];
  const ctx = { partos: ['2026-03-01'], repro: [], fechaServicio: null, partoProbable: null, estadoRepro: '', cambios: [{ fecha: '2026-10-29', estado: 'seca' as const }] };
  const v = vacaEnLeche(evs as never, ctx, '2026-10-30');
  assert.equal(v.estado, 'seca');
  assert.equal(v.secaDesde, '2026-10-29');
});
