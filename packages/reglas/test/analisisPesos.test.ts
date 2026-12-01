import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  compararTrabajo, compararTropa, evolucionPromedio, historialDe, indiceHistorial, pesosValidos, ranking, resumirGrupo, tipoPesajeDe,
} from '../src/analisisPesos.ts';

let n = 0;
const ev = (animal: string, fecha: string | null, valor: number | null, trabajo: string, tipo = 'peso') => ({ id: String(++n), animal, tipo, fecha, valor, trabajo, origen: '' });

// el ejemplo del documento del dueño: trabajo del 24/11/2026 con intervalos distintos
const base = [
  ev('001', '2026-09-24', 180, 'Pesaje septiembre'), ev('002', '2026-10-25', 210, 'Pesaje octubre'), ev('003', '2026-08-24', 190, 'Pesaje agosto'),
  ev('001', '2026-11-24', 225, 'Pesaje 24/11'), ev('002', '2026-11-24', 225, 'Pesaje 24/11'), ev('003', '2026-11-24', 220, 'Pesaje 24/11'),
  ev('004', '2026-11-24', 300, 'Pesaje 24/11'), // sin pesaje anterior
  ev('001', '2026-12-10', 999, 'Futuro'), // no se usa como referencia del 24/11
  ev('005', null, 200, 'X'), ev('006', '2026-11-24', 5, 'Pesaje 24/11'), ev('007', '2026-11-24', 3, 'Pesaje 24/11', 'cc'),
];

test('solo pesos válidos: con animal, fecha y entre 20 y 1.300 kg (la CC no es un peso)', () => {
  const { validos, invalidos } = pesosValidos(base);
  assert.equal(validos.length, 8);
  assert.deepEqual(invalidos.map((x) => x.motivo).sort(), ['Peso fuera de 20–1.300 kg', 'Sin fecha']);
});

test('comparación automática: cada animal contra su propio peso anterior, con sus días', () => {
  const { validos } = pesosValidos(base);
  const h = indiceHistorial(validos);
  const c = new Map(compararTrabajo(validos, h, 'Pesaje 24/11').map((x) => [x.animal, x]));
  assert.equal(c.get('001')!.dias, 61);
  assert.equal(c.get('001')!.anterior, 180);
  assert.equal(c.get('001')!.gdp, 0.738);
  assert.equal(c.get('002')!.dias, 30);
  assert.equal(c.get('002')!.gdp, 0.5);
  assert.equal(c.get('003')!.dias, 92);
  assert.equal(c.get('003')!.gdp, 0.326);
  assert.equal(c.get('004')!.estado, 'sinAnterior');
  assert.equal(c.get('004')!.gdp, null);
});

test('resumen del grupo: promedios comparables de los mismos animales y ganancia = promedio de las individuales', () => {
  const { validos } = pesosValidos(base);
  const h = indiceHistorial(validos);
  const r = resumirGrupo(compararTrabajo(validos, h, 'Pesaje 24/11'));
  assert.equal(r.total, 4);
  assert.equal(r.comparables, 3);
  assert.equal(r.sinAnterior, 1);
  assert.equal(r.promAnterior, 193.3); // (180 + 210 + 190) / 3, sin el 004
  assert.equal(r.promActual, 223.3); // (225 + 225 + 220) / 3
  assert.equal(r.variacion, 30);
  assert.equal(r.variacionPct, 15.5);
  assert.equal(r.promedioTodos, 242.5); // los 4 del trabajo
  assert.equal(r.gdpProm, 0.521); // (0,738 + 0,5 + 0,326) / 3
  assert.equal(r.aumentaron, 3);
  assert.equal(r.min, 220);
  assert.equal(r.max, 300);
});

test('rankings solo con comparables, por kg/día', () => {
  const { validos } = pesosValidos(base);
  const c = compararTrabajo(validos, indiceHistorial(validos), 'Pesaje 24/11');
  assert.deepEqual(ranking(c, 'mejores', 2).map((x) => x.animal), ['001', '002']);
  assert.deepEqual(ranking(c, 'menores', null).map((x) => x.animal), ['003', '002', '001']);
});

test('dos pesos distintos el mismo día: no se compara en silencio', () => {
  const { validos } = pesosValidos([
    ev('A', '2026-10-01', 200, 'T1'), ev('A', '2026-10-01', 260, 'T1b'),
    ev('A', '2026-11-01', 230, 'T2'),
    ev('B', '2026-10-01', 200, 'T1'), ev('B', '2026-10-01', 200, 'T1b'), // iguales: vale
    ev('B', '2026-11-01', 215, 'T2'),
  ]);
  const h = indiceHistorial(validos);
  const c = new Map(compararTrabajo(validos, h, 'T2').map((x) => [x.animal, x]));
  assert.equal(c.get('A')!.estado, 'anteriorAmbiguo');
  assert.equal(c.get('A')!.gdp, null);
  assert.equal(c.get('B')!.estado, 'comparable');
  assert.equal(c.get('B')!.gdp, 0.484);
  assert.equal(resumirGrupo([...c.values()]).ambiguos, 1);
});

test('historial cronológico sin importar el trabajo de origen', () => {
  const { validos } = pesosValidos([ev('A', '2026-11-01', 230, 'Z'), ev('A', '2026-09-01', 200, 'Y'), ev('A', '2026-10-01', 215, 'X')]);
  const l = historialDe(indiceHistorial(validos), 'A');
  assert.deepEqual(l.map((x) => x.fecha), ['2026-09-01', '2026-10-01', '2026-11-01']);
  assert.deepEqual(l.map((x) => x.dif), [null, 15, 15]);
  assert.equal(l[1].dias, 30);
});

test('tropa: la que tenía el animal el día del pesaje, no la de hoy', () => {
  const { validos } = pesosValidos([ev('A', '2026-09-01', 200, 'P1'), ev('A', '2026-10-01', 230, 'P2'), ev('B', '2026-10-01', 300, 'P2')]);
  const h = indiceHistorial(validos);
  // A estaba en DESTETES hasta el 15/09 y después pasó a RECRIA; B siempre en RECRIA
  const tropaDe = (a: string, f: string) => (a === 'A' && f < '2026-09-15' ? 'DESTETES' : 'RECRIA');
  const rec = compararTropa(validos, h, 'RECRIA', tropaDe, null, null);
  assert.deepEqual(rec.map((x) => x.animal).sort(), ['A', 'B']);
  assert.equal(rec.find((x) => x.animal === 'A')!.gdp, 1); // 200 → 230 en 30 días
  const des = evolucionPromedio(validos, h, (r) => tropaDe(r.animal, r.fecha) === 'DESTETES');
  assert.deepEqual(des.map((x) => [x.trabajo, x.n, x.promedio]), [['P1', 1, 200]]);
  const todo = evolucionPromedio(validos, h);
  assert.deepEqual(todo.map((x) => [x.trabajo, x.n, x.promedio]), [['P1', 1, 200], ['P2', 2, 265]]);
});

test('tipo de un trabajo viejo por su nombre', () => {
  assert.equal(tipoPesajeDe('Pesaje de destetes · 20/10/2026'), 'Pesaje de destetes');
  assert.equal(tipoPesajeDe('DESPACHO DE TORILLOS - LOTE 33'), 'Pesaje previo a venta');
  assert.equal(tipoPesajeDe('Día 0 L.A. · 19/10/2026'), 'Durante un trabajo reproductivo');
  assert.equal(tipoPesajeDe('Dia O Genevitro vacas comerciales'), 'Durante un trabajo reproductivo');
  assert.equal(tipoPesajeDe('Trabajos aislados · 01/12/2026'), 'Pesaje individual');
  assert.equal(tipoPesajeDe('PESAJE VAQUILLAS BAJO PESO'), 'Pesaje rutinario');
});

import { proponerColumnas, revisarFilasPeso } from '../src/importarPesos.ts';

test('importar pesos: columnas por título y revisión de cada fila', () => {
  const h = [
    ['PLANILLA DE PESOS'],
    ['N° TERNERO', 'RAZA', 'PESO (20/10/2026)', 'PESO (12/09/2026)', 'PESO AL NACER'],
    ['150', 'NELORE', 180, '165', 30],
    ['151', 'NELORE', '15', null, null],
    ['999', 'NELORE', 200, null, null],
    ['152', 'GYR', 190, 170, null],
    ['152', 'GYR', 195, null, null],
    ['153', 'GYR', 210, null, null],
  ];
  const c = proponerColumnas(h, '2026-12-01')!;
  assert.equal(c.fila, 1);
  assert.equal(c.ident, 0);
  assert.equal(c.raza, 1);
  assert.deepEqual(c.pesos, [{ col: 2, fecha: '2026-10-20' }, { col: 3, fecha: '2026-09-12' }]);
  const animales: Record<string, { id: string }> = { 150: { id: 'a150' }, 151: { id: 'a151' }, 152: { id: 'a152' }, 153: { id: 'a153' } };
  const l = revisarFilasPeso(h, c, (t) => ({ animal: animales[t] ?? null, varios: false }), (a, f) => (a === 'a153' && f === '2026-10-20' ? [205] : a === 'a150' && f === '2026-09-12' ? [165] : []), null);
  const est = l.map((f) => `${f.ident}:${f.fecha}:${f.estado}`);
  assert.deepEqual(est, [
    '150:2026-10-20:ok', '150:2026-09-12:yaGuardado', '151:2026-10-20:pesoInvalido', '999:2026-10-20:noExiste',
    '152:2026-10-20:repetidoArchivo', '152:2026-09-12:ok', '152:2026-10-20:repetidoArchivo', '153:2026-10-20:dudoso',
  ]);
});
