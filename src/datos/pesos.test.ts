// Los pesos del Excel → filas para la base, la vuelta a la app y el Excel de un trabajo de pesaje.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as XLSX from 'xlsx';
import type { EventoTrabajo as EventoTrabajoExcel } from '../../packages/reglas/src/pesajes.ts';
import { resumirTrabajosPesos } from '../../packages/reglas/src/pesajes.ts';
import { datosTrabajos, eventoTrabajoDeFila } from './convertir.ts';
import { excelTrabajoPesos } from './exportarPesos.ts';
import type { Animal, EventoTrabajo, Importacion } from './tipos.ts';

const imp = { id: 'i1', fecha: '2026-10-20' } as Importacion;
const ev = (animal: string, tipo: EventoTrabajoExcel['tipo'], valor: number | null, extra: Partial<EventoTrabajoExcel> = {}): EventoTrabajoExcel => ({
  animal, fecha: '2026-10-19', fechaAprox: false, tipo, trabajo: 'Día 0 L.A. · 19/10/2026', valor, texto: '', nota: '', resultado: '',
  origen: 'Excel · INVENTARIO GENERAL · PESO (columna DA)', ...extra,
});

test('las filas llevan valor, texto, nota y resultado, y vuelven iguales a la app', () => {
  const d = datosTrabajos(
    [ev('a1', 'peso', 412), ev('a1', 'cc', 3.5), ev('a1', 'calificacion', null, { texto: 'Regular', nota: 'INSEMINAR SOLO EN EL DERECHO', resultado: 'Entra al servicio' }),
      ev('a2', 'asistencia', null, { resultado: 'Vino sin pesarse', trabajo: 'Pesaje · 01/10/2026', fecha: '2026-10-01' })],
    imp, { cabanaId: 'el-reino', dispositivoId: 'eq' }, '{"DA":{"como":"PESO","fecha":"2026-10-19"}}',
  );
  assert.equal(d.eventos.length, 4);
  assert.equal(d.anular_origen, 'Excel');
  assert.equal(d.accion, 'pasar_pesos');
  assert.equal(d.preferencias, '{"DA":{"como":"PESO","fecha":"2026-10-19"}}');
  assert.equal(d.eventos[0].valor, 412);
  assert.equal(d.eventos[1].valor, 3.5);
  assert.equal(d.eventos[2].texto, 'Regular');
  const vuelta = eventoTrabajoDeFila(d.eventos[2]);
  assert.equal(vuelta.animalId, 'a1');
  assert.equal(vuelta.nota, 'INSEMINAR SOLO EN EL DERECHO');
  assert.equal(vuelta.resultado, 'Entra al servicio');
  assert.equal(vuelta.importacionId, 'i1');
  const asis = eventoTrabajoDeFila(d.eventos[3]);
  assert.equal(asis.valor, null);
  assert.equal(asis.resultado, 'Vino sin pesarse');
  assert.equal(asis.fecha, '2026-10-01');
});

test('Excel de un pesaje: resumen con promedio y una fila por animal con peso, CC, calificación y nota', () => {
  const a = (id: string, eid: string): Animal => ({ id, eid, eid4: '', lomo: '', ternero: '', la: '', rgd: 'PRBD-0' + id, rgn: '', identificacion: '', raza: 'Girolando', grado: '', categoria: 'Multípara', lote: 'L1', estado: 'Activo', baja: '' } as Animal);
  const porId = new Map([['a1', a('a1', '982000000000001')], ['a2', { ...a('a2', '982000000000002'), estado: 'Vendido' }]]);
  const base = { importacionId: 'i1', pasadaId: '', fechaAprox: false, trabajo: 'Día 0 L.A. · 19/10/2026', nota: '', resultado: '', origen: 'Excel · DA', fecha: '2026-10-19' };
  const evs: EventoTrabajo[] = [
    { ...base, id: 'e1', animalId: 'a1', tipo: 'peso', valor: 412, texto: '' },
    { ...base, id: 'e2', animalId: 'a1', tipo: 'cc', valor: 3.5, texto: '' },
    { ...base, id: 'e3', animalId: 'a1', tipo: 'calificacion', valor: null, texto: 'Buena', resultado: 'Entra al servicio' },
    { ...base, id: 'e4', animalId: 'a2', tipo: 'peso', valor: 388, texto: '' },
    { ...base, id: 'e5', animalId: 'a2', tipo: 'calificacion', valor: null, texto: 'Refugo', nota: 'Mala', resultado: 'Refugada' },
  ];
  const t = resumirTrabajosPesos(evs.map((e) => ({ ...e, animal: e.animalId })))[0];
  assert.equal(t.pesados, 2);
  assert.equal(t.promedio, 400);
  assert.deepEqual(t.calificaciones, { Buena: 1, Refugo: 1 });
  const wb = XLSX.read(excelTrabajoPesos(t, evs, porId, '2026-10-20'), { type: 'array' });
  const R = XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets.Resumen, { header: 1 });
  assert.deepEqual(R[2], ['Animales', 2]);
  assert.ok(R.some((f) => f[0] === 'Peso promedio (kg)' && f[1] === 400));
  assert.ok(R.some((f) => f[0] === 'Refugo' && f[1] === 1));
  const A = XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets.Animales, { header: 1 });
  assert.deepEqual(A[0].slice(8), ['Fecha', 'Peso (kg)', 'Condición corporal', 'Calificación', 'Resultado', 'Nota', 'Asistencia', 'De dónde sale']);
  assert.equal(A[1][0], '982000000000001', 'el chip queda como texto');
  assert.deepEqual(A[1].slice(9, 13), [412, 3.5, 'Buena', 'Entra al servicio']);
  assert.equal(A[2][7], 'Vendido', 'el animal con baja se ve con su estado');
  assert.deepEqual(A[2].slice(11, 14), ['Refugo', 'Refugada', 'Mala']);
});
