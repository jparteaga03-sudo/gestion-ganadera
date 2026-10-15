// Planilla de donantes con datos inventados (misma forma que TRABAJOS_DONANTES).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Hoja } from '../src/texto.ts';
import { enlazarDonantes, eventosDeDonantes, leerPlanillaDonantes, type AnimalParaEnlazar } from '../src/donantes.ts';
import { resumirProgramas } from '../src/historial.ts';

const T = ['N°', 'EID', 'GRUPO/LOTE', 'DONANTE', 'RAZA', 'NOMBRE', 'NOTA', 'ESTADO REPRODUCTIVO', 'ESTADO DE REGISTRO', '1ER REC. DE AC', '2DA REC. DE AC',
  'OPU\n05/07/26', 'OPU 05/07/26\nOVOCITOS ASPIRADOS', 'OPU 05/07/26\nOVOCITOS VIABLES',
  'OPU (FERTILIZA)\n21/08/26', 'OPU 21/08/26\nOVOCITOS ASPIRADOS', 'OPU 21/08/26\nOVOCITOS VIABLES',
  'OPU\n9/10/2026', 'OPU 9/10/26\nOVOCITOS ASPIRADOS', 'OPU 9/10/26\nOVOCITOS VIABLES'];
const hoja: Hoja = [
  T,
  [1, '982 000411110001', 'DONANTES Y SECAS', 'PRBA-101', 'GYR', 'ESTRELLA', 'VACIA', 'VACIA', 'REGISTRADA', 'TORO UNO FIV', 'TORO DOS', '✔', 24, 18, '✔', 15, 12, null, null, null],
  // sin chip en la planilla: se enlaza por el registro (otro formato: PRBA-0102 = PRBA-102)
  [2, null, 'DONANTES Y SECAS', 'PRBA-0102', 'NELORE', 'LUNA', '', 'PREÑADA 3M', 'REGISTRADA', '', '', null, null, null, '✔', 10, 7, '✔', 8, 6],
  // chip de 4 números (chip perdido): entre las donantes con …0103
  [3, '0103', 'DONANTES Y SECAS', 'PRBA-999', 'NELORE', '', 'PARIDA, MENOS DE 1 MES', 'VACIA', 'REGISTRADA', 'RECOMENDACIÓN DE HOLSTEIN', '', null, null, null, null, null, null, '✔', null, null],
  // no está en la base
  [4, '982000499999999', 'LECHERIA', 'XYZ-1', 'GIROLANDO', '', '', '', '', '', '', '✔', 5, 3, null, null, null, null, null, null],
  ['TOTAL: ', null, null, null, null, null, null, null, null, null, null, 2, 29, 21, 2, 25, 19, 2, 8, 6],
];
const A: AnimalParaEnlazar[] = [
  { clave: 'a1', eid: '982000411110001', eid4: '', rgn: '', rgd: 'PRBA-101', la: '', sexo: 'Hembra', esDonante: true },
  { clave: 'a2', eid: '982000411110002', eid4: '', rgn: '', rgd: 'PRBA-102', la: '', sexo: 'Hembra', esDonante: true },
  { clave: 'a3', eid: '982000411110103', eid4: '', rgn: '', rgd: '', la: '', sexo: 'Hembra', esDonante: true },
  { clave: 'a4', eid: '982000411220103', eid4: '', rgn: '', rgd: '', la: '', sexo: 'Hembra', esDonante: false },
];

test('lee las sesiones por título, con la empresa entre paréntesis, y salta la fila TOTAL', () => {
  const p = leerPlanillaDonantes({ 'OPU Y AC': hoja })!;
  assert.deepEqual(p.sesiones.map((x) => [x.nombre, x.fecha, x.empresa]), [
    ['OPU 05/07/2026', '2026-07-05', ''], ['OPU 21/08/2026 · FERTILIZA', '2026-08-21', 'FERTILIZA'], ['OPU 09/10/2026', '2026-10-09', ''],
  ]);
  assert.equal(p.donantes.length, 4, 'la fila TOTAL no es una donante');
  assert.deepEqual(p.donantes[0].aspiraciones, [{ sesion: 0, aspirados: 24, viables: 18 }, { sesion: 1, aspirados: 15, viables: 12 }]);
  assert.deepEqual(p.donantes[0].recomendados, ['TORO UNO FIV', 'TORO DOS']);
  assert.deepEqual(p.sinUsar, []);
});

test('enlaza por chip, por registro y por los últimos 4 entre las donantes; avisa las que no están', () => {
  const p = leerPlanillaDonantes({ 'OPU Y AC': hoja })!;
  const e = enlazarDonantes(p, A);
  assert.deepEqual(e.map((x) => [x.animal, x.como]), [
    ['a1', 'chip'], ['a2', 'registro'], ['a3', 'últimos 4 del chip'], [null, 'ni el chip ni el registro XYZ-1 están en la base'],
  ]);
});

test('cada aspiración queda en la hoja de vida y cada sesión es un trabajo con sus ovocitos', () => {
  const p = leerPlanillaDonantes({ 'OPU Y AC': hoja })!;
  const ev = eventosDeDonantes(p, enlazarDonantes(p, A), '2026-10-15');
  const a1 = ev.filter((x) => x.animal === 'a1');
  assert.deepEqual(a1.map((x) => [x.tipo, x.fecha, x.resultado]), [
    ['aspiracion', '2026-07-05', '18 viables de 24'], ['aspiracion', '2026-08-21', '12 viables de 15'], ['recomendacion', '2026-10-15', 'Toro Uno FIV · Toro Dos'],
  ]);
  assert.equal(a1[1].empresa, 'FERTILIZA');
  assert.deepEqual(a1[1].datos, { aspirados: 15, viables: 12 });
  assert.match(a1[0].origen, /columna L, fila 2/);
  assert.equal(ev.find((x) => x.animal === 'a3' && x.tipo === 'aspiracion')!.resultado, 'Aspirada', 'con ✔ y sin ovocitos anotados');
  const progs = resumirProgramas(ev.map((x, k) => ({ ...x, id: String(k), vieneDe: null })), undefined, '2026-10-15');
  const fz = progs.find((x) => x.nombre === 'OPU 21/08/2026 · FERTILIZA')!;
  assert.equal(fz.tipo, 'Aspiración');
  assert.equal(fz.servidas, 2, 'dos donantes aspiradas');
  assert.deepEqual(fz.ovocitos, { aspirados: 25, viables: 19 });
  assert.equal(fz.sinDiagnostico, 0);
  assert.equal(progs.some((x) => x.nombre === ''), false, 'la recomendación no es un trabajo');
});

test('nombres de los toros recomendados', async () => {
  const { toroBonito } = await import('../src/donantes.ts');
  assert.equal(toroBonito('KORINGA FIV TOL'), 'Koringa FIV TOL');
  assert.equal(toroBonito('ELVIS DA ESTANCIA K'), 'Elvis da Estancia K');
  assert.equal(toroBonito('IVA FIV DE BRAS'), 'Iva FIV de Bras');
  assert.equal(toroBonito('RECOMENDACIÓN DE HOLSTEIN'), 'Recomendación de holstein');
});
