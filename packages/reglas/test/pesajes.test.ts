// PESAJES con datos inventados: columnas de pesos reconocidas por título, el Día 0 de las L.A. (peso, condición y
// calificación con una fecha escrita por el dueño), el archivo PESAJES_DESTETES y los resúmenes.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Celda } from '../src/texto.ts';
import {
  columnasPesos, enlazarDestetes, gananciaDiaria, leerDestetes, pesosDe, pesosDelExcel, resumirTrabajosPesos, ultimoPeso,
} from '../src/pesajes.ts';

// 0 EID · 1 EVALUACIÓN REPROD. · 2 PESO · 3 CC · 4 PESO AL NACIMIENTO · 5 ESTADO REPRODUCTIVO · 6 PESAJE 20/08/26(2)
// · 7 ASIST. Y PESAJE 1/10/26 · 8 PESO DE INGRESO · 9 PESAJE COMERC. 2/10/26 · 10 DESTETES 5/10/26 · 11 IVERMECTINA
const titulos: Celda[] = [
  'EID', 'EVALUACIÓN REPROD.\n(DIA 0 L.A.)', 'PESO', 'CC', 'PESO AL NACIMIENTO', 'ESTADO REPRODUCTIVO', 'PESAJE\n20/08/262', 'ASIST. Y PESAJE 1/10/262',
  'PESO DE INGRESO', 'PESAJE COMERC.\n2/10/262', 'DESTETES\n5/10/262', 'IVERMECTINA',
];
const fila = (clave: string, cel: Celda[], nacimiento: string | null = null) => ({ clave, origen: cel, nacimiento });
const animales = [
  //          EID  EVAL                                      PESO  CC    NAC  ER       P20/08  P1/10         ING   PCOM         DEST  IVER
  fila('a1', ['1', 'BUENA', 412, 3.2, null, 'VACIA', 390, 405, null, null, null, '✔']),
  fila('a2', ['2', 'REGULAR "INSEMINAR SOLO EN EL DERECHO"', 388, 2.8, null, 'VACIA', 370, 'ASISTENCIA', null, null, null, '']),
  fila('a3', ['3', 'REFUGO', 350, 2, null, 'VACIA', 340, 'SE PASÓ', null, null, null, '']),
  fila('a4', ['4', 'ASISTENCIA', null, null, null, 'PREÑADA', 420, 'PENDIENTE', null, null, null, '']),
  fila('a5', ['5', 'PREÑADA', null, null, null, 'PREÑADA', null, 430, null, null, null, '']),
  fila('a6', ['6', '', null, null, null, 'VACIA', null, null, 520, 'PENDIENTE', null, '']),
  fila('a7', ['7', '', null, null, 32, '', null, null, null, 250, 'SI', ''], '2026-09-04'),
  fila('a8', ['8', '', null, null, null, '', null, null, null, 2500, 'SIN ASISTENCIAS', '']),
];
const hoy = '2026-10-20';

test('reconoce las columnas de pesos por su título', () => {
  const cols = columnasPesos(titulos, hoy);
  const por = Object.fromEntries(cols.map((c) => [c.letra, c]));
  assert.equal(por.A, undefined);
  assert.equal(por.F, undefined, 'ESTADO REPRODUCTIVO no es un pesaje');
  assert.equal(por.L, undefined, 'la ivermectina es sanitaria');
  assert.deepEqual([por.B.sugerido, por.C.sugerido, por.D.sugerido, por.E.sugerido], ['CALIF', 'PESO', 'CC', 'NAC']);
  assert.ok(por.B.necesitaFecha && por.C.necesitaFecha && por.D.necesitaFecha, 'el Día 0 no trae la fecha en el título');
  assert.equal(por.B.grupo, por.C.grupo, 'van juntas al mismo trabajo');
  assert.equal(por.G.fechaTitulo, '2026-08-20', '«20/08/262» es 20/08/26 con un 2 pegado por Excel');
  assert.equal(por.H.fechaTitulo, '2026-10-01');
  assert.equal(por.I.sugerido, 'PESO');
  assert.ok(por.I.necesitaFecha);
  assert.equal(por.J.trabajoSug, 'Pesaje comerciales');
  assert.equal(por.K.sugerido, 'ASIST');
  assert.equal(por.K.fechaTitulo, '2026-10-05');
});

test('pesos, asistencias, calificación con nota y el Día 0 con la fecha escrita', () => {
  const sinFecha = pesosDelExcel(titulos, animales, { hoy });
  const colC = sinFecha.columnas.find((c) => c.letra === 'C')!;
  assert.equal(sinFecha.info[colC.clave].guardados, 0, 'sin fecha no se guarda el Día 0');
  assert.match(sinFecha.info[colC.clave].fechaTxt, /escríbela/);
  const colB = sinFecha.columnas.find((c) => c.letra === 'B')!;
  const colI = sinFecha.columnas.find((c) => c.letra === 'I')!;
  const r = pesosDelExcel(titulos, animales, { hoy, elecciones: { [colB.clave]: { como: 'CALIF', fecha: '2026-10-19' }, [colI.clave]: { como: 'PESO', fecha: '2026-08-14' } } });
  const de = (a: string) => r.eventos.filter((e) => e.animal === a);
  // Día 0: la fecha de la calificación vale para el peso y la CC (mismo grupo)
  assert.deepEqual(de('a1').map((e) => [e.tipo, e.valor ?? e.texto, e.fecha, e.trabajo]), [
    ['calificacion', 'Buena', '2026-10-19', 'Día 0 L.A. · 19/10/2026'],
    ['peso', 412, '2026-10-19', 'Día 0 L.A. · 19/10/2026'],
    ['cc', 3.2, '2026-10-19', 'Día 0 L.A. · 19/10/2026'],
    ['peso', 390, '2026-08-20', 'Pesaje · 20/08/2026'],
    ['peso', 405, '2026-10-01', 'Pesaje · 01/10/2026'],
  ]);
  const c2 = de('a2').find((e) => e.tipo === 'calificacion')!;
  assert.equal(c2.texto, 'Regular');
  assert.equal(c2.nota, 'INSEMINAR SOLO EN EL DERECHO');
  assert.equal(c2.resultado, 'Entra al servicio');
  assert.deepEqual(de('a2').find((e) => e.trabajo === 'Pesaje · 01/10/2026')?.resultado, 'Vino sin pesarse');
  const c3 = de('a3').find((e) => e.tipo === 'calificacion')!;
  assert.deepEqual([c3.texto, c3.resultado], ['Refugo', 'Refugada']);
  assert.equal(de('a3').find((e) => e.trabajo === 'Pesaje · 01/10/2026')?.resultado, 'Se pasó');
  assert.equal(de('a4').find((e) => e.trabajo === 'Día 0 L.A. · 19/10/2026')?.resultado, 'Vino sin aplicar', 'ASISTENCIA en la evaluación: vino, no aplicaba');
  assert.equal(de('a4').some((e) => e.trabajo === 'Pesaje · 01/10/2026'), false, 'PENDIENTE: no vino, nada que guardar');
  assert.deepEqual([de('a5')[0].texto, de('a5')[0].resultado], ['Preñada', 'Refugada']);
  assert.deepEqual(de('a6').map((e) => [e.tipo, e.valor, e.fecha, e.trabajo]), [['peso', 520, '2026-08-14', 'Peso de ingreso · 14/08/2026']], 'el peso de ingreso lleva la fecha escrita');
  assert.deepEqual(de('a7').map((e) => [e.tipo, e.valor, e.fecha, e.trabajo, e.resultado]), [
    ['peso', 32, '2026-09-04', 'Peso al nacimiento', ''],
    ['peso', 250, '2026-10-02', 'Pesaje comerciales · 02/10/2026', ''],
    ['asistencia', null, '2026-10-05', 'Destete · 05/10/2026', 'Vino'],
  ]);
  const colJ = r.columnas.find((c) => c.letra === 'J')!;
  assert.deepEqual(r.info[colJ.clave].raros, [{ valor: '2500', n: 1 }], 'un peso de 2.500 kg no se guarda: se muestra para revisar');
  const colK = r.columnas.find((c) => c.letra === 'K')!;
  assert.deepEqual([r.info[colK.clave].asistencias, r.info[colK.clave].sinVenir], [1, 1]);
  const xB = r.info[colB.clave];
  assert.deepEqual(xB.calificaciones, { Buena: 1, Regular: 1, Refugo: 1, Preñada: 1 });
  assert.equal(xB.asistencias, 1);
  const xC = r.info[colC.clave];
  assert.deepEqual([xC.min, xC.max, xC.promedio], [350, 412, 383.3]);
  assert.match(xC.fechaTxt, /19\/10\/2026/);
  // «No pasar» deja la columna fuera
  const r2 = pesosDelExcel(titulos, animales, { hoy, elecciones: { [colB.clave]: { como: 'NO', fecha: null } } });
  assert.equal(r2.eventos.some((e) => e.tipo === 'calificacion'), false);
  assert.equal(r2.info[colB.clave].fechaTxt, 'No se pasa');
});

test('archivo PESAJES_DESTETES: pesos por fecha, condición y enlace por N.º de ternero o arete', () => {
  const libro = {
    Sheet1: [
      ['N°', 'N° TERNERO', 'LOTE ASIGNADO', 'PESO (23/08/26)', 'PESO\n(02/09/26)', 'PESO\n(12/09/2026)', 'COMPLEJO B12', 'RAZA', 'CC', 'HABILIDAD MATERNA (MADRE)'],
      [1, '7321-A', 'CUERPO', 193.5, 179, 190.5, 'SI', '', 3.8, 'MUY BUENA'],
      [2, 45, 'CABEZA', null, 215, 'SE PASÓ', 'SI', 'NELORE', null, 'BUENA'],
      [3, 297, 'CUERPO', 150, 160, 170, 'SI', '', 3, 'REGULAR'],
      [4, 'S/N', 'CUERPO', 100, 110, 120, 'SI', '', 3, ''],
      [5, 999, 'CUERPO', 100, 110, 120, 'SI', '', 3, ''],
    ] as Celda[][],
  };
  const p = leerDestetes(libro, hoy)!;
  assert.ok(p);
  assert.deepEqual(p.columnas.map((c) => [c.letra, c.sugerido, c.fechaTitulo]), [['D', 'PESO', '2026-08-23'], ['E', 'PESO', '2026-09-02'], ['F', 'PESO', '2026-09-12'], ['I', 'CC', null]]);
  assert.equal(p.ultimaFecha, '2026-09-12');
  assert.equal(p.filas.length, 5);
  const base = [
    { clave: 'g1', ternero: '', areteA: '7321-A', estado: 'Activo', lote: 'DESTETES' },
    { clave: 'n45', ternero: 'T-45', areteA: '', estado: 'Activo', lote: 'DESTETES' },
    { clave: 'x297', ternero: '297', areteA: '', estado: 'Activo', lote: 'LOTE MATERNIDAD (AL PARIR)' },
    { clave: 'y297', ternero: '297', areteA: '', estado: 'Activo', lote: 'DESTETES' },
  ];
  const enlace = enlazarDestetes(p, base);
  assert.deepEqual([...enlace.values()].map((x) => x.clave), ['g1', 'n45', 'y297', null, null]);
  assert.equal(enlace.get(5)?.como, 'sin número (S/N)');
  assert.equal(enlace.get(6)?.como, 'N.º de ternero no está en la base');
  const r = pesosDelExcel(['EID'], [], { hoy, destetes: { p, enlace } });
  const de = (a: string) => r.eventos.filter((e) => e.animal === a).map((e) => [e.tipo, e.valor, e.fecha, e.fechaAprox, e.trabajo, e.resultado]);
  assert.deepEqual(de('g1'), [
    ['peso', 193.5, '2026-08-23', false, 'Pesaje de destetes · 23/08/2026', ''],
    ['peso', 179, '2026-09-02', false, 'Pesaje de destetes · 02/09/2026', ''],
    ['peso', 190.5, '2026-09-12', false, 'Pesaje de destetes · 12/09/2026', ''],
    ['cc', 3.8, '2026-09-12', true, 'Pesaje de destetes · 12/09/2026', ''],
  ]);
  assert.deepEqual(de('n45'), [['peso', 215, '2026-09-02', false, 'Pesaje de destetes · 02/09/2026', ''], ['asistencia', null, '2026-09-12', false, 'Pesaje de destetes · 12/09/2026', 'Se pasó']]);
  const colD = p.columnas[0];
  assert.equal(r.info[colD.clave].sinAnimal, 2, 'S/N y el 999 no se encontraron');
  assert.equal(r.eventos.some((e) => e.origen.includes('HABILIDAD')), false, 'la habilidad materna y el lote asignado no se guardan');
});

test('resúmenes: por trabajo, último peso y ganancia diaria', () => {
  const ev = (id: string, animal: string, tipo: string, trabajo: string, fecha: string, valor: number | null, texto = '', resultado = '') => ({ id, animal, tipo, trabajo, fecha, fechaAprox: false, valor, texto, resultado });
  const evs = [
    ev('1', 'a', 'peso', 'Pesaje · 20/08/2026', '2026-08-20', 390),
    ev('2', 'a', 'peso', 'Pesaje · 01/10/2026', '2026-10-01', 405),
    ev('3', 'b', 'peso', 'Pesaje · 20/08/2026', '2026-08-20', 370),
    ev('4', 'b', 'asistencia', 'Pesaje · 01/10/2026', '2026-10-01', null, '', 'Vino sin pesarse'),
    ev('5', 'a', 'cc', 'Pesaje · 01/10/2026', '2026-10-01', 3.2),
    ev('6', 'a', 'calificacion', 'Día 0 L.A. · 19/10/2026', '2026-10-19', null, 'Buena', 'Entra al servicio'),
    ev('7', 'c', 'calificacion', 'Día 0 L.A. · 19/10/2026', '2026-10-19', null, 'Refugo', 'Refugada'),
  ];
  const t = resumirTrabajosPesos(evs);
  assert.deepEqual(t.map((x) => x.nombre), ['Pesaje · 20/08/2026', 'Pesaje · 01/10/2026', 'Día 0 L.A. · 19/10/2026']);
  assert.deepEqual([t[0].pesados, t[0].promedio, t[0].min, t[0].max, t[0].animales], [2, 380, 370, 390, 2]);
  assert.deepEqual([t[1].pesados, t[1].animales, t[1].conCc, t[1].promedioCc, t[1].asistencias], [1, 2, 1, 3.2, { 'Vino sin pesarse': 1 }]);
  assert.deepEqual(t[2].calificaciones, { Buena: 1, Refugo: 1 });
  const u = ultimoPeso(evs.filter((e) => e.animal === 'a'))!;
  assert.deepEqual([u.ultimo.valor, u.anterior?.valor, u.ganancia], [405, 390, 0.357]);
  assert.equal(gananciaDiaria(pesosDe(evs.filter((e) => e.animal === 'b'))[0], { fecha: '2026-08-20', valor: 380, trabajo: '', aprox: false }), null, 'el mismo día no hay ganancia');
  assert.equal(ultimoPeso(evs.filter((e) => e.animal === 'c')), null);
});
