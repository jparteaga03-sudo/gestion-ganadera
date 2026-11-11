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

test('enlaza por chip y por el chip copiado con un número de menos', () => {
  const p = leerPlanillaLeche(libro)!;
  const animales = [
    { id: 'a', eid: '982000456571049', eid4: '', lomo: 'GH-827', sexo: 'Hembra', estado: 'Activo' },
    { id: 'b', eid: '982000456571051', eid4: '', lomo: '', sexo: 'Hembra', estado: 'Activo' },
  ];
  const e = enlazarLeche(p.filas, animales);
  assert.deepEqual(e.map((f) => [f.animalId, f.como]), [['a', 'chip'], ['b', 'chip con un número de menos'], [null, '']]);
  const evs = eventosDeLeche(p, e);
  assert.equal(evs.length, 4);
  assert.deepEqual(evs[1].datos, { am: 12.1, pm: 10.5 });
  const r = resumirControles(evs.map((x) => ({ animalId: x.animal, fecha: x.fecha, valor: x.valor, texto: x.texto, datos: x.datos })));
  assert.deepEqual(r.map((c) => [c.fecha, c.enProduccion, c.secas, c.total, c.promedio]), [['2026-05-18', 1, 1, 1.22, 1.22], ['2026-09-11', 2, 0, 31.6, 15.8]]);
  assert.equal(r[1].rangos.desde12, 1);
  assert.deepEqual(estadisticaVaca(evs.filter((x) => x.animal === 'a').map((x) => ({ animalId: x.animal, fecha: x.fecha, valor: x.valor, texto: x.texto }))).maximo, 22.6);
  assert.deepEqual(rangosExclusivos([1, 3, 22.6]).map((x) => x.valor), [1, 1, 0, 0, 0, 1]);
});

// ── v0.9: días en leche, secas, pico y días abiertos ──
import { diasEnLeche, fechaReferencia, filtrarLeche, ultimoPartoHasta, vacaEnLeche } from '../src/leche.ts';
import type { ContextoVaca, EventoLeche } from '../src/leche.ts';

const ctl = (fecha: string, valor: number, seca = false): EventoLeche => ({ animalId: 'v', fecha, valor: seca ? 0 : valor, texto: seca ? 'Seca' : 'En producción', datos: null });
const ctx = (x: Partial<ContextoVaca> = {}): ContextoVaca => ({ partos: [], repro: [], fechaServicio: null, partoProbable: null, estadoRepro: '', ...x });

test('días en leche desde el parto más reciente hasta la fecha', () => {
  assert.equal(ultimoPartoHasta(['2025-03-01', null, '2026-08-01', '2026-12-01'], '2026-10-25'), '2026-08-01', 'el de diciembre aún no pasó');
  assert.equal(diasEnLeche('2026-08-01', '2026-10-25'), 85);
  assert.equal(diasEnLeche(null, '2026-10-25'), null);
  assert.equal(diasEnLeche('2026-11-01', '2026-10-25'), null);
});

test('en producción: DEL, lactancia actual y pico entre 75 y 105 días', () => {
  const v = vacaEnLeche([ctl('2026-05-18', 4, true), ctl('2026-09-11', 14), ctl('2026-10-01', 12)], ctx({ partos: ['2026-07-01'] }), '2026-10-05');
  assert.equal(v.estado, 'produccion');
  assert.equal(v.del, 96);
  assert.equal(v.delControl, 92);
  assert.equal(v.lactancia.length, 2, 'la «Seca» de mayo corta la lactancia');
  assert.equal(v.maximoLactancia, 14);
  assert.equal(v.pico, 'dias', '96 días en leche: dentro de 75 a 105');
  assert.equal(v.abiertaMas90, true, '96 días sin servicio');
  assert.equal(vacaEnLeche([ctl('2026-09-11', 14), ctl('2026-10-01', 12)], ctx({ partos: ['2026-08-20'] }), '2026-10-05').pico, null, '46 días: ya no es pico');
});

test('pico por máximo: su último control supera a los anteriores de la lactancia (sin parto conocido)', () => {
  const v = vacaEnLeche([ctl('2026-05-18', 8), ctl('2026-09-11', 11)], ctx(), '2026-10-25');
  assert.equal(v.del, null);
  assert.equal(v.pico, 'maximo');
  const w = vacaEnLeche([ctl('2026-05-18', 11), ctl('2026-09-11', 11)], ctx(), '2026-10-25');
  assert.equal(w.pico, null, 'empate no es pico');
  assert.equal(vacaEnLeche([ctl('2026-09-11', 11)], ctx(), '2026-10-25').pico, null, 'con un solo control no se sabe');
});

test('más de 90 días abiertos: sin servicio ni preñez después del parto', () => {
  const evs = [ctl('2026-09-11', 9)];
  const base = { partos: ['2026-06-01'] };
  const a = vacaEnLeche(evs, ctx(base), '2026-10-25');
  assert.equal(a.diasAbiertos, 146);
  assert.equal(a.abiertaMas90, true);
  const b = vacaEnLeche(evs, ctx({ ...base, repro: [{ fecha: '2026-08-15', tipo: 'inseminacion' }] }), '2026-10-25');
  assert.equal(b.abiertaMas90, false);
  assert.equal(b.servicio, '2026-08-15');
  assert.equal(b.diasAbiertos, 75);
  const c = vacaEnLeche(evs, ctx({ ...base, repro: [{ fecha: '2026-03-01', tipo: 'inseminacion' }] }), '2026-10-25');
  assert.equal(c.abiertaMas90, true, 'el servicio de antes del parto no cuenta');
  const d = vacaEnLeche(evs, ctx({ ...base, estadoRepro: 'PREÑADA', partoProbable: '2027-06-10' }), '2026-10-25');
  assert.equal(d.abiertaMas90, false, 'preñada de nuevo (el parto probable es posterior)');
  assert.equal(d.partoProbable, '2027-06-10');
  const e = vacaEnLeche(evs, ctx({ ...base, estadoRepro: 'PREÑADA', partoProbable: '2026-06-01' }), '2026-10-25');
  assert.equal(e.abiertaMas90, true, 'un «preñada» viejo (de ese mismo parto) no cuenta');
  assert.equal(e.partoProbable, null);
});

test('seca: desde cuándo y cuántos días faltan para el parto probable', () => {
  const v = vacaEnLeche([ctl('2026-03-01', 6), ctl('2026-05-18', 0, true), ctl('2026-09-11', 0, true)], ctx({ partos: ['2025-07-01'], estadoRepro: 'PREÑADA', fechaServicio: '2026-02-01' }), '2026-10-25');
  assert.equal(v.estado, 'seca');
  assert.equal(v.secaDesde, '2026-05-18');
  assert.equal(v.del, null);
  assert.equal(v.partoProbable, '2026-11-18');
  assert.equal(v.diasAlParto, 24);
  assert.equal(v.abiertaMas90, false);
});

test('parida después de su último control: cuenta como en producción, sin control todavía', () => {
  const v = vacaEnLeche([ctl('2026-09-11', 0, true)], ctx({ partos: ['2026-10-10'] }), '2026-10-25');
  assert.equal(v.estado, 'parida');
  assert.equal(v.del, 15);
});

test('filtro por rango de fechas y por trabajo; la referencia es el fin del rango o hoy', () => {
  const evs = [{ fecha: '2026-05-18', trabajo: 'Control lechero · 18/05/2026' }, { fecha: '2026-09-11', trabajo: 'Control lechero · 11/09/2026' }, { fecha: '2026-10-20', trabajo: 'Control octubre' }];
  assert.equal(filtrarLeche(evs, { desde: '2026-06-01', hasta: null, trabajos: [] }).length, 2);
  assert.deepEqual(filtrarLeche(evs, { desde: null, hasta: null, trabajos: ['Control octubre'] }).map((e) => e.fecha), ['2026-10-20']);
  assert.equal(fechaReferencia({ desde: null, hasta: '2026-09-30', trabajos: [] }, '2026-10-25'), '2026-09-30');
  assert.equal(fechaReferencia({ desde: null, hasta: '2027-01-01', trabajos: [] }, '2026-10-25'), '2026-10-25');
});

// ── v0.9.4: enlace sin Nelore, secar, control anterior e informe ──
import { esRazaDeCarne, fechaControlAnterior, informeControl, preguntarSecar, razaDudosaLeche, resultadoAnterior, secarPorParto, totalDia } from '../src/leche.ts';

test('un lomo o los últimos 4 nunca enlazan a una Nelore; el chip de 14 números va a su único chip', () => {
  const filas = [
    { fila: 8, chip: '98200045659036', lomo: '573', raza: 'GIROLANDO', valores: [] },
    { fila: 9, chip: '', lomo: '573', raza: 'GIROLANDO', valores: [] },
    { fila: 10, chip: '1030', lomo: '', raza: '', valores: [] },
  ];
  const animales = [
    { id: 'nel', eid: '982000456570632', eid4: '', lomo: '573', sexo: 'Hembra', estado: 'Activo', raza: 'Nelore' },
    { id: 'gir', eid: '982000456589036', eid4: '', lomo: '', sexo: 'Hembra', estado: 'Activo', raza: 'Girolando' },
    { id: 'nel2', eid: '982000456571030', eid4: '', lomo: '', sexo: 'Hembra', estado: 'Activo', raza: 'Nelore' },
  ];
  const e = enlazarLeche(filas, animales);
  assert.deepEqual(e.map((f) => [f.animalId, f.como]), [['gir', 'chip con un número de menos'], [null, ''], [null, '']]);
  assert.equal(esRazaDeCarne('Nelore'), true);
  assert.equal(razaDudosaLeche('Girolando'), false);
});

test('secar: menos de 6 L por día (con mañana y tarde) y 60 días antes del parto', () => {
  assert.equal(totalDia(2.5, 3), 5.5);
  assert.equal(totalDia(2.5, null), null);
  assert.equal(preguntarSecar(2.5, 3), true);
  assert.equal(preguntarSecar(3, 3), false, '6 L justos no');
  assert.equal(preguntarSecar(2, null), false, 'falta la tarde');
  assert.deepEqual(secarPorParto('2026-12-10', '2026-10-25'), { parto: '2026-12-10', faltan: 46 });
  assert.equal(secarPorParto('2027-02-10', '2026-10-25'), null, 'faltan más de 60 días');
  assert.equal(secarPorParto(null, '2026-10-25'), null);
});

test('control anterior: lo que dio la vaca o «nuevo ingreso»', () => {
  const evs = [
    { animalId: 'a', fecha: '2026-09-11', valor: 10, texto: 'En producción', datos: { am: 6, pm: 4 } },
    { animalId: 'a', fecha: '2026-10-26', valor: 12, texto: 'En producción', datos: { am: 7, pm: 5 } },
    { animalId: 'b', fecha: '2026-10-26', valor: 5, texto: 'En producción', datos: { am: 3, pm: 2 } },
    { animalId: 'c', fecha: '2026-09-11', valor: 8, texto: 'En producción', datos: { am: 4, pm: 4 } },
    { animalId: 'c', fecha: '2026-10-26', valor: 0, texto: 'Seca', datos: { am: 0, pm: 0 } },
  ];
  assert.equal(fechaControlAnterior(evs, '2026-10-26'), '2026-09-11');
  assert.deepEqual(resultadoAnterior(evs.filter((e) => e.animalId === 'a'), '2026-09-11'), { fecha: '2026-09-11', texto: 'En producción', am: 6, pm: 4, total: 10 });
  assert.equal(resultadoAnterior(evs.filter((e) => e.animalId === 'b'), '2026-09-11'), null);
  const ctxs = (id: string): ContextoVaca => ({ partos: id === 'a' ? ['2026-07-20'] : [], repro: [], fechaServicio: null, partoProbable: id === 'b' ? '2026-12-01' : null, estadoRepro: id === 'b' ? 'Preñada (IATF)' : '' });
  const inf = informeControl(evs, '2026-10-26', ctxs);
  assert.equal(inf.controladas, 3);
  assert.deepEqual(inf.filas.map((f) => f.animalId), ['a', 'b', 'c'], 'de más a menos litros');
  assert.equal(inf.filas[0].diferencia, 2);
  assert.equal(inf.filas[0].del, 98);
  assert.equal(inf.filas[0].pico, true);
  assert.equal(inf.filas[1].nuevoIngreso, true);
  assert.equal(inf.filas[1].bajoLimite, true);
  assert.deepEqual(inf.filas[1].secarPorParto, { parto: '2026-12-01', faltan: 36 });
  assert.equal(inf.secadasHoy.map((f) => f.animalId).join(), 'c');
  assert.equal(inf.difTotal, -1, '17 L hoy contra 18 L el control anterior');
  assert.equal(inf.top.length, 2);
});

test('turnos de un control: mañana, tarde y quién faltó a un turno', async () => {
  const { turnosControl, turnosDeEventos } = await import('../src/leche.ts');
  const t = turnosControl([
    { animalId: 'a', am: 8, pm: 7, seca: false },
    { animalId: 'b', am: 6, pm: null, seca: false },
    { animalId: 'c', am: null, pm: 5, seca: false },
    { animalId: 'd', am: null, pm: null, seca: true },
    { animalId: 'e', am: null, pm: null, seca: false },
    { animalId: 'a', am: 8, pm: 7.5, seca: false },
  ]);
  assert.equal(t.manana, 3); assert.equal(t.tarde, 3); assert.equal(t.ambos, 2); assert.equal(t.secas, 1);
  assert.deepEqual(t.faltoTarde, [{ animalId: 'b', litros: 6 }]);
  assert.deepEqual(t.faltoManana, [{ animalId: 'c', litros: 5 }]);
  assert.deepEqual(t.sinLitros, ['e']);
  assert.equal(t.distinto, false, 'misma cantidad aunque no sean las mismas vacas');
  const u = turnosDeEventos([
    { animalId: 'a', fecha: '2026-10-26', valor: 10, texto: 'En producción', datos: { am: 10, pm: null } },
    { animalId: 'b', fecha: '2026-10-26', valor: 12, texto: 'En producción', datos: { am: 6, pm: 6 } },
  ]);
  assert.equal(u.manana, 2); assert.equal(u.tarde, 1); assert.equal(u.distinto, true);
});

test('informe: faltar a un turno no cuenta para «menos de 6 L» ni para comparar con el control anterior', async () => {
  const { informeControl } = await import('../src/leche.ts');
  const ev = (animalId: string, fecha: string, am: number | null, pm: number | null) => ({ animalId, fecha, valor: (am ?? 0) + (pm ?? 0), texto: 'En producción', datos: { am, pm } });
  const ctx = () => ({ partos: [], repro: [], fechaServicio: null, partoProbable: null, estadoRepro: '' });
  const inf = informeControl([
    ev('a', '2026-09-11', 5, 5), ev('b', '2026-09-11', 8, 8),
    ev('a', '2026-10-26', 6, 6), ev('b', '2026-10-26', null, 5.5),
  ], '2026-10-26', ctx as never);
  assert.equal(inf.bajoLimite.length, 0, 'b faltó a la mañana: no se juzga por la mitad');
  assert.deepEqual(inf.filas.find((f) => f.animalId === 'b')!.faltoTurno, 'mañana');
  assert.equal(inf.mismas!.vacas, 1); assert.equal(inf.mismas!.hoy, 12); assert.equal(inf.mismas!.antes, 10);
  assert.equal(inf.turnos.manana, 1); assert.equal(inf.turnos.tarde, 2);
});
