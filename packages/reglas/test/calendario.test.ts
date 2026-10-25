import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { CapaCal } from '../src/calendario.ts';
import {
  CAPAS_CAL, atencion, diaSemana, itemControlLechero, itemsCampanas, itemsDestetes, itemsDiagnosticos, itemsPartos, itemsPorDia, itemsProtocolos,
  itemsSanidad, itemsTramites, lunesDe, rejillaMes, tituloMes, tituloSemana,
} from '../src/calendario.ts';

const todas = new Set<CapaCal>(CAPAS_CAL.map((c) => c.k));

test('semanas de lunes a domingo', () => {
  assert.equal(diaSemana('2026-10-26'), 0, 'lunes');
  assert.equal(diaSemana('2026-10-25'), 6, 'domingo');
  assert.equal(lunesDe('2026-10-25'), '2026-10-19');
  const r = rejillaMes(2026, 9);
  assert.equal(r[0][0], '2026-09-28');
  assert.equal(r[r.length - 1][6], '2026-11-01');
  assert.equal(r.length, 5);
  assert.equal(tituloMes(2026, 9), 'Octubre de 2026');
  assert.equal(tituloSemana('2026-10-26'), 'Semana del 26 de octubre al 1 de noviembre de 2026');
});

test('lo que toca cada día y la atención', () => {
  const items = [
    ...itemsCampanas([{ id: 'c1', nombre: 'IATF nov', tipo: 'Protocolo IATF', desde: '2026-10-26', hasta: '2026-10-28', estado: 'abierta', animales: 40 }],
      [{ id: 'j1', nombre: 'IATF nov · Día 0', tipo: 'Día 0', fecha: '2026-10-26', estado: 'abierta', campanaId: 'c1', vinieron: 12 }]),
    ...itemsProtocolos([{ nombre: 'IATF N.º 9', dia0: '2026-10-20', hechos: ['Día 0'], animales: 50 }]),
    ...itemsPartos([{ partoProbable: '2026-10-20', lote: 'PREÑADAS' }, { partoProbable: '2026-10-20', lote: 'PREÑADAS' }, { partoProbable: '2026-11-03', lote: 'LECHERIA' }]),
    ...itemsDiagnosticos([{ fecha: '2026-09-25', programa: 'IATF N.º 8' }, { fecha: '2026-09-25', programa: 'IATF N.º 8' }]),
    ...itemsSanidad([{ trabajo: 'Aftosa · mayo', producto: 'Aftosa', toca: '2026-10-27', pendientes: 30 }], [{ producto: 'Oxitetraciclina', leche: '2026-10-26', carne: null }]),
    ...itemsTramites([{ clave: 'x', tipo: 'CDS', titulo: 'IA Nelore · El Criador', vence: '2026-10-30', n: 37 }]),
  ];
  const dias = itemsPorDia(items, '2026-10-19', '2026-11-01', todas);
  assert.deepEqual(dias.get('2026-10-27')!.map((i) => i.capa), ['campanas', 'sanidad', 'sanidad'], 'la campaña dura 3 días; refuerzo; fin del retiro de leche');
  assert.deepEqual(dias.get('2026-10-28')!.map((i) => i.titulo), ['IATF nov', 'Día 8 · IATF N.º 9']);
  assert.equal(dias.get('2026-10-20')![0].titulo, '2 partos · PREÑADAS');
  assert.deepEqual(dias.get('2026-10-30')!.map((i) => i.capa), ['protocolos', 'diagnosticos', 'tramites'], 'IATF Día 10, diagnóstico a los 35 días, plazo ASOCEBÚ');
  assert.equal(itemsPorDia(items, '2026-10-19', '2026-11-01', new Set<CapaCal>(['partos'])).size, 1, 'solo las capas elegidas');
  const at = atencion(items, '2026-10-25', 3, todas);
  assert.deepEqual(at.map((a) => [a.nivel, a.item.titulo]), [
    ['rojo', '2 partos · PREÑADAS'],
    ['ambar', 'Refuerzo · Aftosa'],
    ['ambar', 'Fin del retiro de leche · Oxitetraciclina'],
    ['ambar', 'Día 8 · IATF N.º 9'],
    ['info', 'IATF nov'],
    ['info', 'Jornada · Día 0'],
  ]);
});

test('destetes y control lechero', () => {
  const d = itemsDestetes([{ nacimiento: '2026-04-01', lote: 'CRÍA' }, { nacimiento: '2026-04-02', lote: 'CRÍA' }]);
  assert.deepEqual(d.map((x) => [x.fecha, x.titulo]), [['2026-10-26', 'Destete · 2 terneros']]);
  assert.deepEqual(itemControlLechero(['2026-05-18', '2026-06-16', '2026-07-16', '2026-09-11'], '2026-10-25')!.fecha, '2026-10-25', 'atrasado: se propone hoy');
  assert.equal(itemControlLechero(['2026-10-01'], '2026-10-05')!.fecha, '2026-10-31');
  assert.equal(itemControlLechero([], '2026-10-05'), null);
});
