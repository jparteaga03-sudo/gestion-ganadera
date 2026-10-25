import assert from 'node:assert/strict';
import { test } from 'node:test';
import { enlazarLeche, estadisticaVaca, eventosDeLeche, leerPlanillaLeche, rangosExclusivos, resumirControles } from '../src/leche.ts';

const libro = {
  'INVENTARIO GENERAL': [['EID']],
  'LECHERÍA': [
    ['LECHERÍA "EL REINO"'],
    ['N°', 'N° CHIP', 'LOMO U \nOTROS ARETES', 'RAZA', 'ESTADO \n18/5/26', 'PESAJE\n18/5/26 AM', 'PESAJE\n18/5/26 PM', 'PRODUCCIÓN TOTAL/DIA \n18/5/26', 'ESTADO \n11/9/2026', 'PESAJE\n11/9/2026 AM', 'PESAJE\n11/9/2026 PM', 'PRODUCCIÓN TOTAL/DIA\n11/9/2026', 'FECHA PESAJE', 'VACAS EN PRODUCCIÓN'],
    [11, '982 000456571049', 'GH-827', 'GIROLANDO', 'EN PRODUCCIÓN', 0.92, 0.3, 1.22, 'EN PRODUCCIÓN', 12.1, '10.5', 22.6, { f: '2026-11-09' }, 54],
    [12, '982 00045651051', '901-3257', 'GYR', 'SECA', 0, 0, 0, 'EN PRODUCCIÓN', 5, 4, 9],
    [13, null, '0557 - 273', '--', null, null, null, null, 'SECA', 0, 0, 0],
  ],
};

test('lee los controles por el título, con la fecha día/mes', () => {
  const p = leerPlanillaLeche(libro)!;
  assert.deepEqual(p.controles.map((c) => c.fecha), ['2026-05-18', '2026-09-11']);
  assert.equal(p.filas.length, 3);
  assert.equal(p.textosComoNumero, 1, '«10.5» escrito como texto');
  assert.deepEqual(p.filas[0].valores[1], { fecha: '2026-09-11', estado: 'En producción', am: 12.1, pm: 10.5, total: 22.6 });
  assert.equal(p.filas[2].valores.length, 1, 'sin datos el 18/5: no hay control');
});

test('enlaza por chip, por lomo y por los últimos 4 del chip mal copiado', () => {
  const p = leerPlanillaLeche(libro)!;
  const animales = [
    { id: 'a', eid: '982000456571049', eid4: '', lomo: 'GH-827', sexo: 'Hembra', estado: 'Activo' },
    { id: 'b', eid: '982000456571051', eid4: '', lomo: '', sexo: 'Hembra', estado: 'Activo' },
  ];
  const e = enlazarLeche(p.filas, animales);
  assert.deepEqual(e.map((f) => [f.animalId, f.como]), [['a', 'chip'], ['b', 'últimos 4 del chip'], [null, '']]);
  const evs = eventosDeLeche(p, e);
  assert.equal(evs.length, 4);
  assert.deepEqual(evs[1].datos, { am: 12.1, pm: 10.5 });
  const r = resumirControles(evs.map((x) => ({ animalId: x.animal, fecha: x.fecha, valor: x.valor, texto: x.texto, datos: x.datos })));
  assert.deepEqual(r.map((c) => [c.fecha, c.enProduccion, c.secas, c.total, c.promedio]), [['2026-05-18', 1, 1, 1.22, 1.22], ['2026-09-11', 2, 0, 31.6, 15.8]]);
  assert.equal(r[1].rangos.desde12, 1);
  assert.deepEqual(estadisticaVaca(evs.filter((x) => x.animal === 'a').map((x) => ({ animalId: x.animal, fecha: x.fecha, valor: x.valor, texto: x.texto }))).maximo, 22.6);
  assert.deepEqual(rangosExclusivos([1, 3, 22.6]).map((x) => x.valor), [1, 1, 0, 0, 0, 1]);
});
