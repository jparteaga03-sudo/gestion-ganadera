import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FILTRO_PENDIENTES_VACIO, filtrarPendientes, metodoServicio, opcionesDe, partosPendientes, SIN_DATO, tipoCria, tipoRegistroMadre, type ServicioPendiente } from '../src/nacimientos.ts';

const HOY = '2026-10-25';
const vaca = (id: string, x: Partial<{ partoProbable: string | null; fechaServicio: string | null; estado: string; sexo: string; estadoRepro: string; raza: string; rgn: string; rgd: string; la: string; areteA: string }> = {}) => ({
  id, partoProbable: null, fechaServicio: null, estado: 'Activo', sexo: 'Hembra', estadoRepro: 'Preñada', raza: 'Gyr', rgn: '', rgd: '', la: '', areteA: '', ...x,
});
const sv = (x: Partial<ServicioPendiente>): ServicioPendiente => ({ tipo: 'inseminacion', fecha: '2026-01-20', toro: 'TORO A', donante: '', programa: '', titulo: '', razaEsperada: '', ...x });

test('método del servicio: FIV, TE, IATF, IA y monta', () => {
  assert.equal(metodoServicio(sv({ tipo: 'transferencia', donante: 'RGD 123' })), 'FIV');
  assert.equal(metodoServicio(sv({ tipo: 'transferencia' })), 'TE');
  assert.equal(metodoServicio(sv({ programa: 'IATF ENERO 2026' })), 'IATF');
  assert.equal(metodoServicio(sv({ titulo: 'Inseminación (iatf)' })), 'IATF');
  assert.equal(metodoServicio(sv({})), 'IA');
  assert.equal(metodoServicio(sv({ tipo: 'monta' })), 'MN');
  assert.match(tipoCria('FIV'), /FIV/);
  assert.equal(tipoCria(''), 'Sin servicio anotado');
});

test('tipo de registro de la madre', () => {
  assert.equal(tipoRegistroMadre({ rgn: '', rgd: '', la: 'LA-5', areteA: '' }), 'L.A.');
  assert.equal(tipoRegistroMadre({ rgn: '77', rgd: '77', la: '', areteA: '' }), 'RGD');
  assert.equal(tipoRegistroMadre({ rgn: '77', rgd: '', la: '', areteA: '' }), 'RGN');
  assert.equal(tipoRegistroMadre({ rgn: '', rgd: '', la: '', areteA: '1234-A' }), 'Arete ASOCEBÚ');
  assert.equal(tipoRegistroMadre({ rgn: '', rgd: 'ASOCRALE 9', la: '', areteA: '' }), 'ASOCRALE');
  assert.equal(tipoRegistroMadre({ rgn: '', rgd: '', la: '', areteA: '' }), 'Sin registro');
});

test('todas las preñadas, con su servicio; las sin fecha quedan al final', () => {
  const vacas = [
    vaca('a', { partoProbable: '2026-11-10' }),
    vaca('b', { fechaServicio: '2026-03-01' }), // 290 días → 2026-12-16
    vaca('c'), // preñada sin fecha
    vaca('d', { estadoRepro: 'Vacía' }),
    vaca('e', { estado: 'Vendido', partoProbable: '2026-11-01' }),
    vaca('f', { estadoRepro: 'Vacía', partoProbable: '2026-10-01' }), // 23/11/2026: vacía = perdió la preñez (aborto): ya no está pendiente
    vaca('g', { estadoRepro: 'Vacía', partoProbable: '2026-10-01' }), // ya parió
    vaca('h', { partoProbable: '2027-06-01' }),
  ];
  const servicios = new Map([
    ['a', [sv({ fecha: '2025-04-01', toro: 'VIEJO' }), sv({ fecha: '2026-02-01', tipo: 'transferencia', donante: 'RGD 1', toro: 'TORO FIV', programa: 'FIV FEB', razaEsperada: 'Girolando' })]],
    ['b', [sv({ fecha: '2026-03-01', programa: 'IATF MARZO' })]],
  ]);
  const l = partosPendientes(vacas, servicios, HOY, new Map([['g', '2026-09-28']]));
  assert.deepEqual(l.map((x) => x.a.id), ['a', 'b', 'h', 'c']);
  const a = l.find((x) => x.a.id === 'a')!;
  assert.equal(a.metodo, 'FIV');
  assert.equal(a.toro, 'TORO FIV');
  assert.equal(a.trabajo, 'FIV FEB');
  assert.equal(a.razaEsperada, 'Girolando');
  assert.equal(a.faltan, 16);
  const b = l.find((x) => x.a.id === 'b')!;
  assert.equal(b.fecha, '2026-12-16');
  assert.equal(b.metodo, 'IATF');
  assert.equal(b.razaEsperada, 'Gyr', 'sin raza esperada en el servicio queda la de la madre');
  assert.equal(l.find((x) => x.a.id === 'c')!.fecha, null);
});

test('filtros combinados', () => {
  const vacas = [
    vaca('a', { partoProbable: '2026-11-10', rgd: '5' }),
    vaca('b', { partoProbable: '2026-12-20' }),
    vaca('c'),
    vaca('d', { partoProbable: '2026-10-20' }),
  ];
  const servicios = new Map([
    ['a', [sv({ fecha: '2026-02-01', tipo: 'transferencia', donante: 'X', toro: 'T1', programa: 'FIV FEB' })]],
    ['b', [sv({ fecha: '2026-03-15', programa: 'IATF MARZO', toro: 'T2' })]],
  ]);
  const l = partosPendientes(vacas, servicios, HOY);
  const f = (x: Partial<typeof FILTRO_PENDIENTES_VACIO>) => filtrarPendientes(l, { ...FILTRO_PENDIENTES_VACIO, ...x }, HOY).map((y) => y.a.id);
  assert.deepEqual(f({}), ['d', 'a', 'b', 'c']);
  assert.deepEqual(f({ dias: 30 }), ['d', 'a', 'c']);
  assert.deepEqual(f({ dias: 30, sinFecha: false, atrasadas: false }), ['a']);
  assert.deepEqual(f({ desde: '2026-12-01', hasta: '2026-12-31', sinFecha: false }), ['b']);
  assert.deepEqual(f({ metodos: ['FIV', 'IATF'] }), ['a', 'b']);
  assert.deepEqual(f({ metodos: [SIN_DATO] }), ['d', 'c']);
  assert.deepEqual(f({ toros: ['T2'], trabajos: ['IATF MARZO'] }), ['b']);
  assert.deepEqual(f({ registros: ['RGD'] }), ['a']);
  assert.deepEqual(f({ registros: ['Sin registro'], metodos: ['IATF'] }), ['b']);
  assert.deepEqual(opcionesDe(l, (x) => x.metodo), [['FIV', 1], ['IATF', 1], [SIN_DATO, 2]]);
});
