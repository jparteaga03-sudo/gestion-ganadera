import assert from 'node:assert/strict';
import { test } from 'node:test';
import { filasAnalisis, hallazgos, prenezPor, rangoCC } from '../src/analisisProtocolo.ts';
import type { EvProt } from '../src/protocolo.ts';
import { protocoloDesdeExcel } from '../src/protocolo.ts';

const P = 'IATF N.º 8 (2026)';
let n = 0;
const ev = (animal: string, tipo: string, etapa: string, fecha: string, resultado: string, detalle = '', toro = '', vieneDe: string | null = null, id = 'e' + n++): EvProt =>
  ({ id, animal, programa: P, tipo, titulo: tipo === 'inseminacion' ? `IATF · toro ${toro}` : `${P} · ${etapa}`, resultado, detalle, fecha, toro, vieneDe });

const evs: EvProt[] = [
  ev('a', 'protocolo', 'Día 0', '2026-10-19', 'Trabajada', 'Grupo 1 (rojo) · Calificación: Buena · Toro asignado: Tsunami', 'Tsunami'),
  ev('b', 'protocolo', 'Día 0', '2026-10-19', 'Trabajada', 'Grupo 1 (rojo) · Calificación: Regular'),
  ev('c', 'protocolo', 'Día 0', '2026-10-19', 'Refugada', 'Grupo 1 (rojo) · Calificación: Refugo'),
  ev('x', 'protocolo', 'Día 0', '2026-10-19', 'Vino sin aplicar', 'Grupo 1 (rojo)'),
  ev('a', 'protocolo', 'Día 8', '2026-10-27', 'Trabajada', 'Grupo 1 (rojo) · Observación: PERDIÓ IMPLANTE'),
  ev('a', 'inseminacion', 'Inseminación', '2026-10-29', 'Inseminada', 'Grupo 1 (rojo)', 'Tsunami', null, 'sa'),
  ev('b', 'inseminacion', 'Inseminación', '2026-10-29', 'Inseminada', 'Grupo 1 (rojo)', 'Amoled', null, 'sb'),
  ev('a', 'diagnostico', 'Diagnóstico', '2026-12-03', 'Preñada', '', 'Tsunami', 'sa'),
  ev('b', 'diagnostico', 'Diagnóstico', '2026-12-03', 'Vacía', '', 'Amoled', 'sb'),
];

test('solo las que entraron, con todo lo registrado y su preñez', () => {
  const dias = protocoloDesdeExcel(P, 'IATF', evs).dias;
  const f = filasAnalisis(P, dias, evs, [
    { animal: 'a', tipo: 'peso', valor: 420, texto: '', nota: '', fecha: '2026-10-19' },
    { animal: 'a', tipo: 'cc', valor: 3.2, texto: '', nota: '', fecha: '2026-10-19' },
    { animal: 'a', tipo: 'calificacion', valor: null, texto: 'Buena', nota: 'Buen tono', fecha: '2026-10-19' },
    { animal: 'b', tipo: 'peso', valor: 380, texto: '', nota: '', fecha: '2026-08-01' },
  ]);
  assert.deepEqual(f.map((x) => x.animal).sort(), ['a', 'b'], 'ni la refugada ni la que solo vino');
  const a = f.find((x) => x.animal === 'a')!;
  assert.equal(a.calif, 'Buena'); assert.equal(a.notaCalif, 'Buen tono'); assert.equal(a.peso, 420); assert.equal(a.cc, 3.2);
  assert.equal(a.toroAsignado, 'Tsunami'); assert.equal(a.servicio!.toro, 'Tsunami'); assert.equal(a.diagnostico, 'Preñada');
  assert.deepEqual(a.observaciones, ['Día 8: PERDIÓ IMPLANTE']);
  assert.equal(a.dias['Día 8|'], true, 'un solo grupo');
  const b = f.find((x) => x.animal === 'b')!;
  assert.equal(b.peso, null, 'un peso de agosto no es el del Día 0');
  assert.deepEqual(b.faltoA, ['Día 8']);
  const t = prenezPor(f, (x) => x.calif);
  assert.deepEqual(t.map((x) => [x.valor, x.pct]), [['Buena', 100], ['Regular', 0]]);
  assert.equal(rangoCC(3.2), '3 a 3,4');
  assert.deepEqual(hallazgos([{ titulo: 'Calificación', filas: t }], 1), ['Calificación: «Buena» preñó 100 % (1 de 1) y «Regular» 0 % (0 de 1).']);
  assert.deepEqual(hallazgos([{ titulo: 'Calificación', filas: t }]), [], 'con pocas vacas no se concluye');
});
