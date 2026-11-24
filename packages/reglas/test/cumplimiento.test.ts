import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { EvCump, MadreCump, PartoCump } from '../src/cumplimiento.ts';
import { cumplimientoPartos, filtrarCumplimiento, mesesConPartos, rangoMes, resumenPor, resumirCumplimiento } from '../src/cumplimiento.ts';
import { partoProbableAjustado } from '../src/gestacion.ts';

const HOY = '2026-11-11';
let n = 0;
const ev = (animal: string, tipo: string, fecha: string, resultado: string, extra: Partial<EvCump> = {}): EvCump =>
  ({ id: `e${++n}`, animal, tipo, fecha, resultado, vieneDe: null, programa: '', toro: '', ...extra });
const madre = (id: string, extra: Partial<MadreCump> = {}): MadreCump => ({ id, estado: 'Activo', bajaFecha: null, estadoRepro: 'Vacía', fechaServicio: null, partoProbable: null, ...extra });
const ia = (animal: string, fecha: string, programa = 'IATF N.º 3', toro = 'Tsunami') => ev(animal, 'inseminacion', fecha, 'Inseminada', { programa, toro });

test('cada preñez con lo que pasó: parió, cría muerta, aborto, en plazo, atrasada, baja', () => {
  const evs: EvCump[] = [
    ia('a', '2026-01-01'), ev('a', 'diagnostico', '2026-02-15', 'Preñada'),
    ia('b', '2026-01-05'), ev('b', 'diagnostico', '2026-02-15', 'Preñada'),
    ia('c', '2026-01-10'), ev('c', 'diagnostico', '2026-02-20', 'Preñada'), ev('c', 'diagnostico', '2026-05-01', 'Vacía'),
    ia('d', '2026-01-10'), ev('d', 'diagnostico', '2026-02-20', 'Preñada'),
    ia('e', '2025-12-20'), ev('e', 'diagnostico', '2026-02-01', 'Preñada'),
    ev('f', 'transferencia', '2026-01-01', 'Transferida', { donante: 'REIG-901', programa: 'FIV N.º 2' }), ev('f', 'diagnostico', '2026-02-10', 'Preñada'),
    ia('g', '2026-01-01'), ev('g', 'diagnostico', '2026-02-10', 'Preñada'), ev('g', 'control', '2026-06-01', 'Aborto'),
    ia('h', '2026-01-01'), ev('h', 'diagnostico', '2026-02-10', 'Preñada'), ia('h', '2026-04-01'),
    ia('k', '2026-01-01'), ev('k', 'diagnostico', '2026-02-10', 'Preñada'), ev('k', 'diagnostico', '2026-10-01', 'Vacía'),
    ia('z', '2026-01-01'), // sin diagnóstico: no se sabe si quedó preñada
    ia('m', '2026-01-02'), ev('m', 'diagnostico', '2026-02-10', 'Preñada'),
  ];
  const partos = new Map<string, PartoCump[]>([
    ['a', [{ fecha: '2026-10-20', vivas: 1, muertas: 0, crias: ['t1'] }]],
    ['b', [{ fecha: '2026-10-15', vivas: 0, muertas: 1, tipo: 'Mortinato' }]],
    ['m', [{ fecha: '2026-10-10', vivas: 0, muertas: 0, aborto: true }]],
  ]);
  const madres = ['a', 'b', 'c', 'd', 'e', 'g', 'h', 'k', 'z', 'm'].map((id) => madre(id));
  madres.push(madre('f', { estado: 'Vendido', bajaFecha: '2026-09-01' }));
  madres.push(madre('i', { estadoRepro: 'Preñada', partoProbable: '2026-10-25' }));
  madres.push(madre('j'));
  const l = cumplimientoPartos(madres, evs, partos, HOY, [{ animal: 'j', fecha: '2026-06-01', dias: 150 }]);
  const de = (id: string) => l.find((p) => p.animalId === id)!;
  assert.deepEqual(Object.fromEntries(l.map((p) => [p.animalId, p.resultado])), {
    a: 'vivo', b: 'muerta', c: 'aborto', d: 'plazo', e: 'atrasada', f: 'baja', g: 'aborto', h: 'aborto', i: 'plazo', j: 'plazo', k: 'aborto', m: 'aborto',
  });
  assert.equal(de('a').esperado, '2026-10-18', 'servicio + 290 días');
  assert.equal(de('a').diferencia, 2);
  assert.deepEqual(de('a').crias, ['t1']);
  assert.equal(de('a').metodo, 'IATF');
  assert.equal(de('f').esperado, '2026-10-11', 'transferencia + 283 días');
  assert.equal(de('f').metodo, 'FIV');
  assert.equal(de('e').atraso, 36);
  assert.match(de('e').detalle, /36 días sin parto anotado/);
  assert.match(de('c').detalle, /salió vacía el 01\/05\/2026/);
  assert.match(de('h').detalle, /se volvió a servir el 01\/04\/2026/);
  assert.match(de('k').detalle, /salió vacía el 01\/10\/2026, sin parto anotado/); // 23/11/2026: vacía sin parto = aborto, también tarde
  assert.match(de('m').detalle, /registrado en NACIMIENTOS/);
  assert.equal(de('i').fuente, 'ficha');
  assert.equal(de('j').fuente, 'gestacion');
  assert.equal(de('j').esperado, '2026-10-19');
  assert.equal(de('d').faltan, -15);

  // octubre: todas menos ninguna (todas caen en octubre) y por trabajo
  const oct = filtrarCumplimiento(l, { ...rangoMes('2026-10'), trabajos: [] });
  assert.equal(oct.length, 12);
  const r = resumirCumplimiento(oct);
  assert.equal(r.total, 11, 'la madre con baja no cuenta');
  assert.equal(r.parieron, 2);
  assert.equal(r.porResultado.atrasada, 1, 'k salió vacía: ahora es aborto');
  assert.equal(r.pct.parieron, 18.2);
  assert.equal(filtrarCumplimiento(l, { desde: null, hasta: null, trabajos: ['FIV N.º 2'] }).length, 1);
  assert.equal(filtrarCumplimiento(l, { desde: null, hasta: null, trabajos: ['(sin trabajo)'] }).length, 2);
  assert.equal(resumenPor(oct, (p) => p.metodo)[0].clave, 'IATF');
  assert.deepEqual(mesesConPartos(l), ['2026-10']);
  assert.deepEqual(rangoMes('2026-02'), { desde: '2026-02-01', hasta: '2026-02-28' });
});

test('dos preñeces de la misma vaca: cada parto va a la suya', () => {
  const evs = [ia('v', '2024-12-01'), ev('v', 'diagnostico', '2025-01-15', 'Preñada'), ia('v', '2025-11-20'), ev('v', 'diagnostico', '2026-01-05', 'Preñada')];
  const partos = new Map([['v', [{ fecha: '2025-09-15', vivas: 1, muertas: 0 }]]]);
  const l = cumplimientoPartos([madre('v')], evs, partos, HOY);
  assert.deepEqual(l.map((p) => [p.esperado, p.resultado]), [['2025-09-17', 'vivo'], ['2026-09-06', 'atrasada']]);
});

test('parto probable del Excel (servicio + 283) pasa a 290; FIV y lo escrito a mano no cambian', () => {
  assert.equal(partoProbableAjustado({ fechaServicio: '2026-02-23', partoProbable: '2026-12-03', estadoRepro: 'Preñada (IATF)' }), '2026-12-10');
  assert.equal(partoProbableAjustado({ fechaServicio: '2026-02-23', partoProbable: '2026-12-03', estadoRepro: 'Preñada (FIV)' }), '2026-12-03');
  assert.equal(partoProbableAjustado({ fechaServicio: '2026-02-23', partoProbable: '2026-12-20', estadoRepro: 'Preñada' }), '2026-12-20');
  assert.equal(partoProbableAjustado({ fechaServicio: null, partoProbable: '2026-12-03', estadoRepro: 'Preñada' }), '2026-12-03');
});

test('preñada, se volvió a servir y quedó preñada otra vez: la primera preñez se perdió', () => {
  const evs = [ia('w', '2025-11-03', 'IATF N.º 1'), ev('w', 'diagnostico', '2025-12-08', 'Preñada'), ia('w', '2026-03-19', 'IATF N.º 4'), ev('w', 'diagnostico', '2026-04-23', 'Preñada')];
  const l = cumplimientoPartos([madre('w')], evs, new Map(), HOY);
  assert.deepEqual(l.map((p) => [p.programa, p.resultado]), [['IATF N.º 1', 'aborto'], ['IATF N.º 4', 'plazo']]);
  assert.match(l[0].detalle, /se volvió a servir el 19\/03\/2026/);
});

test('23/11/2026: la ficha Vacía, el Día 0 de otro protocolo o un servicio nuevo cierran la preñez; ficha preñada nueva = por confirmar', async () => {
  const { cumplimientoPartos } = await import('../src/cumplimiento.ts');
  const ev = (animal: string, tipo: string, fecha: string, resultado = '', titulo = '') => ({ id: `${animal}${tipo}${fecha}`, animal, tipo, fecha, resultado, vieneDe: null, programa: 'IATF N.º 2', toro: '', titulo });
  const evs = [
    ev('f', 'inseminacion', '2025-12-09', 'Inseminada'), ev('f', 'diagnostico', '2026-01-13', 'Preñada'),
    ev('d', 'inseminacion', '2025-12-09', 'Inseminada'), ev('d', 'diagnostico', '2026-01-13', 'Preñada'), ev('d', 'protocolo', '2026-11-08', 'Trabajada', 'FIV N°9 · Día 0'),
    ev('s', 'inseminacion', '2025-12-09', 'Inseminada'), ev('s', 'diagnostico', '2026-01-13', 'Preñada'), ev('s', 'transferencia', '2026-11-21', 'Transferida'),
    ev('c', 'transferencia', '2026-02-01', 'Transferida'), ev('c', 'diagnostico', '2026-03-08', 'Preñada'), ev('c', 'diagnostico', '2026-06-24', 'Vacía'),
  ];
  const m = (id: string, repro: string, desde: string | null) => ({ id, estado: 'Activo', bajaFecha: null, estadoRepro: repro, fechaServicio: null, partoProbable: null, ficha: { repro, desde } });
  const r = cumplimientoPartos([m('f', 'Vacía', '2026-10-24'), m('d', 'Vacía', '2026-01-01'), m('s', 'Preñada (IATF)', '2026-01-13'), m('c', 'Preñada (FIV)', '2026-10-24')], evs, new Map(), '2026-11-23');
  const de = (id: string) => r.find((x) => x.animalId === id)!;
  assert.deepEqual([de('f').resultado, de('f').perdida, de('f').fechaResultado], ['aborto', 'ficha', '2026-10-24']);
  assert.deepEqual([de('d').resultado, de('d').perdida], ['aborto', 'dia0']);
  assert.deepEqual([de('s').resultado, de('s').perdida], ['aborto', 'servicio']);
  assert.equal(de('c').resultado, 'aborto');
  assert.equal(de('c').porConfirmar, true);
  assert.match(de('c').detalle, /^Por confirmar en la próxima palpación/);
});
