// Lo sanitario del Excel → filas para la base (productos sin repetir) y el Excel de un trabajo sanitario.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as XLSX from 'xlsx';
import type { EventoSanitario } from '../../packages/reglas/src/sanidad.ts';
import { resumirTrabajosSanidad } from '../../packages/reglas/src/sanidad.ts';
import { datosSanidad, eventoSanidadDeFila, productoDeFila } from './convertir.ts';
import { excelTrabajoSanitario } from './exportarSanidad.ts';
import type { Animal, Importacion, ProductoSanitario } from './tipos.ts';

const imp = { id: 'i1', fecha: '2026-10-14' } as Importacion;
const ev = (animal: string, producto: string, trabajo: string, extra: Partial<EventoSanitario> = {}): EventoSanitario => ({
  animal, fecha: '2026-06-24', fechaAprox: false, tipo: 'aplicacion', producto, trabajo, resultado: '', motivo: '', repetirDias: 90, detalle: '',
  origen: 'Excel · INVENTARIO GENERAL · IVERMECTINA (columna CQ)', ...extra,
});

test('cada producto se agrega una sola vez y se usa el que ya está en la base', () => {
  const ya: ProductoSanitario[] = [{ id: 'p-iver', clave: 'DESP-IVERMECTINA', nombre: 'Ivermectina 1 %', tipo: 'Desparasitación', laboratorio: '', dosis: '', retiroLeche: null, retiroCarne: 35, nota: '' }];
  const d = datosSanidad(
    [ev('a1', 'DESP-IVERMECTINA', 'Jornada'), ev('a2', 'DESP-IVERMECTINA', 'Jornada'), ev('a1', 'VAC-IBR', 'Jornada'), ev('a2', 'VAC-IBR', 'Jornada')],
    ya, imp, { cabanaId: 'el-reino', dispositivoId: 'eq' }, '{"x":1}',
  );
  assert.equal(d.productos.length, 1, 'solo la IBR es nueva');
  assert.equal(d.productos[0].clave, 'VAC-IBR');
  assert.equal(d.productos[0].laboratorio, 'Tecnovax');
  assert.equal(d.eventos.filter((e) => e.producto_id === 'p-iver').length, 2);
  assert.equal(d.eventos[0].producto, 'Ivermectina 1 %', 'el nombre que tiene hoy en Productos');
  assert.equal(d.eventos[0].repetir_dias, 90);
  assert.equal(d.anular_origen, 'Excel');
  assert.equal(d.preferencias, '{"x":1}');
  const vuelta = eventoSanidadDeFila(d.eventos[2]);
  assert.equal(vuelta.productoId, d.productos[0].id);
  assert.equal(vuelta.repetirDias, 90);
  assert.deepEqual([productoDeFila({ retiro_leche: 0, retiro_carne: null }).retiroLeche, productoDeFila({ retiro_leche: 0, retiro_carne: null }).retiroCarne], [0, null], '0 = no tiene; vacío = falta');
});

test('Excel de un trabajo sanitario: resumen y una columna por producto', () => {
  const a = (id: string, eid: string): Animal => ({ id, eid, eid4: '', lomo: '', ternero: '', la: '', rgd: 'PRBD-0' + id, rgn: '', identificacion: '', raza: 'Nelore', grado: '', categoria: 'Multípara', lote: 'L1', estado: 'Activo', baja: '' } as Animal);
  const porId = new Map([['a1', a('a1', '982000000000001')], ['a2', { ...a('a2', '982000000000002'), estado: 'Muerto' }]]);
  const evs = [
    { id: 'e1', animalId: 'a1', importacionId: 'i1', productoId: 'p1', fecha: '2026-06-24', fechaAprox: false, tipo: 'aplicacion', producto: 'Ivermectina', trabajo: 'Jornada', resultado: '', motivo: '', dosis: '', repetirDias: 90, detalle: '', origen: 'Excel · CQ' },
    { id: 'e2', animalId: 'a1', importacionId: 'i1', productoId: 'p2', fecha: '2026-06-24', fechaAprox: false, tipo: 'aplicacion', producto: 'IBR', trabajo: 'Jornada', resultado: '', motivo: '', dosis: '', repetirDias: null, detalle: '', origen: 'Excel · CN' },
    { id: 'e3', animalId: 'a2', importacionId: 'i1', productoId: 'p1', fecha: '2026-06-25', fechaAprox: true, tipo: 'aplicacion', producto: 'Ivermectina', trabajo: 'Jornada', resultado: '', motivo: '', dosis: '', repetirDias: 90, detalle: '', origen: 'Excel · CQ' },
  ];
  const t = resumirTrabajosSanidad(evs.map((e) => ({ ...e, animal: e.animalId, producto: e.productoId })))[0];
  const nombres: Record<string, string> = { p1: 'Ivermectina', p2: 'IBR (Tecnovax)' };
  const wb = XLSX.read(excelTrabajoSanitario(t, evs, porId, (id) => nombres[id] ?? id, '2026-10-16'), { type: 'array' });
  const R = XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets.Resumen, { header: 1 });
  assert.deepEqual(R[2], ['Animales', 2]);
  assert.ok(R.some((f) => f[0] === 'Ivermectina' && f[1] === 2 && f[2] === 'A los 90 días (3 meses)'));
  const A = XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets.Animales, { header: 1 });
  assert.deepEqual(A[0].slice(-4), ['Ivermectina', 'IBR (Tecnovax)', 'Motivo', 'De dónde sale']);
  assert.equal(A[1][0], '982000000000001', 'el chip queda como texto');
  assert.deepEqual(A[1].slice(9, 11), ['✔', '✔']);
  assert.equal(A[2][7], 'Muerto', 'el animal con baja se ve con su estado');
});
