// Excel de un trabajo, con datos inventados: se arma, se vuelve a leer y se revisa lo que lleva.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as XLSX from 'xlsx';
import { resumirProgramas } from '../../packages/reglas/src/historial.ts';
import type { Animal, EventoRepro } from './tipos.ts';
import { excelDelTrabajo, nombreExcel } from './exportar.ts';

const animal = (id: string, eid: string, extra: Partial<Animal> = {}): Animal => ({
  id, importacionId: 'i1', fila: 1, identificacion: eid, eid, eid4: '', lomo: '', ternero: '', raza: 'Gyr', mocho: false, grado: '',
  sexo: 'Hembra', categoria: 'Multípara', funciones: [], lote: 'LECHERAS', estado: 'Activo', rgn: '', rgd: '', la: '', tipoRegistro: '',
  numRegistro: '', resultadoAsocebu: '', areteA: '', madreEid: '', madreLid: '', madre: '', donante: '', padre: '', estadoRepro: '',
  fechaServicio: null, partoProbable: null, ultimoTrabajo: null, nacimiento: null, nota: '', baja: '', bajaFecha: null, bajaFechaAprox: false, bajaCausa: '', bajaDestino: '', bajaComprador: '', bajaPeso: null, bajaPrecio: null, pesoNacimiento: null, separadoMadre: false,
  alertasImportacion: [], origen: [],
  ...extra,
});

let n = 0;
const ev = (animalId: string, tipo: string, titulo: string, resultado: string, fecha: string, extra: Partial<EventoRepro> = {}): EventoRepro => ({
  id: 'e' + ++n, animalId, importacionId: 'i1', fecha, fechaAprox: false, tipo, titulo, resultado, toro: '', donante: '', donanteId: null,
  sexoFeto: '', razaEsperada: '', empresa: '', programa: 'IATF N.º 9 (2026)', detalle: '', vieneDe: null, origen: 'Excel', datos: {}, ...extra,
});

const A = [
  animal('a1', '982000411110001', { la: 'AF-1001' }),
  animal('a2', '982000411110002'),
  animal('a3', '982000411110003', { estado: 'Muerto', baja: 'muerte 01/10/2026' }),
];
const porId = new Map(A.map((a) => [a.id, a]));
const P = 'IATF N.º 9 (2026) · ';
const ia = ev('a1', 'inseminacion', 'IATF · toro Mayo', 'Inseminada', '2026-08-10', { toro: 'Mayo' });
const eventos: EventoRepro[] = [
  ev('a1', 'protocolo', P + 'Día 0', 'Trabajada', '2026-07-31'),
  ev('a2', 'protocolo', P + 'Día 0', 'Vino sin aplicar', '2026-07-31'),
  ev('a3', 'protocolo', P + 'Día 0', 'Trabajada', '2026-07-31'),
  ia,
  ev('a3', 'protocolo', P + 'Inseminación', 'Se pasó', '2026-08-10'),
  ev('a1', 'diagnostico', 'Diagnóstico: preñada', 'Preñada', '2026-09-14', { vieneDe: ia.id, toro: 'Mayo' }),
];

test('Excel de un trabajo: resumen con refugo y animales con cada día, como en tu Excel', () => {
  const p = resumirProgramas(eventos.map((e) => ({ ...e, animal: e.animalId })), undefined, '2026-10-15')[0];
  const libro = XLSX.read(excelDelTrabajo(p, eventos, porId, '2026-10-15'), { type: 'array' });
  assert.deepEqual(libro.SheetNames, ['Resumen', 'Animales']);
  const R = XLSX.utils.sheet_to_json<string[]>(libro.Sheets.Resumen, { header: 1, raw: false });
  const fila = (t: string) => R.find((r) => r[0] === t);
  assert.deepEqual(fila('Refugo en el Día 0'), ['Refugo en el Día 0', '1 de 3 que vinieron (31/07/2026)', '33%']);
  assert.equal(fila('Preñadas')?.[1], '1');
  assert.match(fila('De todos ellos, hoy con baja (muertos, vendidos o descarte)')?.[1] ?? '', /^1$/);
  const An = XLSX.utils.sheet_to_json<string[]>(libro.Sheets.Animales, { header: 1, raw: false });
  assert.deepEqual(An[0].slice(8, 10), ['Día 0 · 31/07/2026', 'Inseminación · 10/08/2026']);
  const a1 = An.find((r) => r[0] === '982000411110001')!;
  assert.deepEqual(a1.slice(1, 2), ['L.A. AF-1001']);
  assert.deepEqual(a1.slice(8, 16), ['✔', '✔', 'Mayo', '', '10/08/2026', 'Preñada', '14/09/2026', '']);
  assert.deepEqual(An.find((r) => r[0] === '982000411110002')!.slice(8, 10), ['ASISTENCIA', '']);
  const a3 = An.find((r) => r[0] === '982000411110003')!;
  assert.equal(a3[7], 'Muerto · muerte 01/10/2026', 'el animal con baja se ve, con su estado');
  assert.deepEqual(a3.slice(8, 10), ['✔', 'SE PASÓ']);
  // el chip queda como texto (no 9,82E+14)
  assert.equal(libro.Sheets.Animales.A2.t, 's');
  assert.equal(nombreExcel(p, '2026-10-15'), 'IATF N.º 9 (2026) - 15-10-2026.xlsx');
});
