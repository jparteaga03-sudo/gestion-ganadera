import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cambiosDelPlan, nuevoTrabajo } from '../src/tipoTrabajo.ts';
import type { DiaPlan } from '../src/tipoTrabajo.ts';
import { leerResultado, leerResultadosPegados, pruebaPendiente, ultimaPrueba } from '../src/sanidad.ts';

const asis = nuevoTrabajo('asistencia', 'asistencia', 't-asis');
const pesa = nuevoTrabajo('pesaje', 'pesaje', 't-peso');
const viejo: DiaPlan[] = [
  { fecha: '2026-10-25', detalle: 'Implante', trabajos: [asis] },
  { fecha: '2026-10-27', detalle: 'Retiro', trabajos: [asis] },
  { fecha: '2026-10-30', detalle: 'IATF', trabajos: [asis] },
];
const jornadas = [
  { id: 'j1', fecha: '2026-10-25', estado: 'cerrada' as const, nombre: 'Día 1' },
  { id: 'j2', fecha: '2026-10-27', estado: 'abierta' as const, nombre: 'Día 2' },
];

test('el plan se puede cambiar: días nuevos, fechas movidas y trabajos cambiados', () => {
  const nuevo = [
    { ...viejo[0], orig: '2026-10-25' },
    { ...viejo[1], orig: '2026-10-27', trabajos: [asis, pesa] },
    { ...viejo[2], orig: '2026-10-30', fecha: '2026-10-31' },
    { fecha: '2026-11-08', detalle: 'Diagnóstico', trabajos: [asis] },
  ];
  const r = cambiosDelPlan(viejo, nuevo, jornadas, new Map([['j1', 40], ['j2', 3]]));
  assert.deepEqual(r.errores, []);
  assert.equal(r.jornadas.length, 1, 'la jornada abierta del 27/10 toma los trabajos nuevos');
  assert.equal(r.jornadas[0].id, 'j2');
  assert.equal(r.jornadas[0].trabajos.length, 2);
  assert.match(r.confirmar[0], /se conserva/);
  assert.deepEqual(r.dias.map((d) => d.fecha), ['2026-10-25', '2026-10-27', '2026-10-31', '2026-11-08']);
  assert.ok(!('orig' in r.dias[0]));
});

test('no se quita ni se mueve un día con animales pasados; la jornada terminada queda igual', () => {
  const sinPrimero = viejo.slice(1).map((d) => ({ ...d, orig: d.fecha }));
  const r = cambiosDelPlan(viejo, sinPrimero, jornadas, new Map([['j1', 40]]));
  assert.match(r.errores[0], /No se puede quitar el día 25\/10\/2026.*40 animales/);
  const movido = viejo.map((d, i) => ({ ...d, orig: d.fecha, fecha: i === 1 ? '2026-10-28' : d.fecha }));
  assert.match(cambiosDelPlan(viejo, movido, jornadas, new Map([['j2', 1]])).errores[0], /No se puede cambiar la fecha/);
  assert.deepEqual(cambiosDelPlan(viejo, movido, jornadas, new Map()).jornadas.map((j) => j.fecha), ['2026-10-28'], 'sin pasadas sí se mueve');
  const cerrada = viejo.map((d, i) => ({ ...d, orig: d.fecha, trabajos: i === 0 ? [pesa] : d.trabajos }));
  const rc = cambiosDelPlan(viejo, cerrada, jornadas, new Map());
  assert.equal(rc.jornadas.length, 0);
  assert.match(rc.avisos[0], /ya terminó/);
  const dup = viejo.map((d, i) => ({ ...d, orig: d.fecha, fecha: i === 2 ? '2026-10-27' : d.fecha }));
  assert.match(cambiosDelPlan(viejo, dup, jornadas, new Map()).errores[0], /dos veces/);
});

test('resultados de pruebas: los pendientes no tapan la última con resultado', () => {
  const ev = (id: string, fecha: string, resultado: string) => ({ id, animal: 'a', fecha, fechaAprox: false, tipo: 'prueba', producto: 'p', trabajo: '', resultado, repetirDias: null });
  assert.equal(ultimaPrueba([ev('1', '2026-06-01', 'Positivo'), ev('2', '2026-10-25', '')]).get('a')!.id, '1');
  assert.equal(ultimaPrueba([ev('1', '2026-06-01', 'Positivo'), ev('2', '2026-10-25', 'Negativo')]).get('a')!.id, '2');
  assert.equal(ultimaPrueba([ev('2', '2026-10-25', '')]).get('a')!.id, '2', 'sin otra, la pendiente');
  assert.ok(pruebaPendiente('') && pruebaPendiente('Sin resultado') && !pruebaPendiente('Negativo'));
  assert.equal(leerResultado('NEG'), 'Negativo');
  assert.equal(leerResultado('positivo'), 'Positivo');
  assert.equal(leerResultado('+'), 'Positivo');
  assert.equal(leerResultado('Sosp.'), 'Sospechoso');
  assert.equal(leerResultado(''), null);
  assert.equal(leerResultado('xyz'), null);
  assert.equal(leerResultado('POS'), 'Positivo');
  assert.equal(leerResultado('reactivo'), 'Positivo');
  assert.equal(leerResultado('No reactivo'), 'Negativo');
});

test('resultados pegados del laboratorio: por títulos o por posición', () => {
  const a = leerResultadosPegados('N.º\tCHIP\tLOMO\tRESULTADO BRUCELOSIS\n1\t982000456570394\tA12\tNEG\n2\t982000456570397\t\tPOSITIVO\n\n');
  assert.equal(a.conTitulos, true);
  assert.deepEqual(a.filas.map((f) => [f.ident, f.resultado]), [['982000456570394', 'Negativo'], ['982000456570397', 'Positivo']]);
  const b = leerResultadosPegados('0394\tneg\nHGA-2895\t+\nX1\t¿?');
  assert.equal(b.conTitulos, false);
  assert.deepEqual(b.filas.map((f) => [f.ident, f.resultado]), [['0394', 'Negativo'], ['HGA-2895', 'Positivo'], ['X1', null]]);
});
