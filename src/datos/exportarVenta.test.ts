import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as XLSX from 'xlsx';
import { excelParaVenta } from './exportarVenta.ts';
import type { Venta } from './venta.ts';

test('Excel para venta: resumen y una hoja por grupo', () => {
  const v: Venta = {
    torillos: [], positivas: [], liberadas: [{ animalId: 'z', fecha: '2025-10-01', trabajo: 'Día 0', motivo: 'Metritis', automatica: false, parto: { fecha: '2026-07-01', vivo: true } }],
    descartes: [
      { animalId: 'a', fecha: '2026-09-01', trabajo: 'Regla automática', motivo: '3 servicios seguidos sin ternero (01/01/2026)', automatica: true, reproductivo: true, claseManual: false, estado: 'protocolo', detalle: 'Entró al protocolo', programa: 'IATF N.º 10', partoEsperado: null, pario: null },
      { animalId: 'b', fecha: '2026-09-01', trabajo: 'Día 0', motivo: 'Temperamento peligroso', automatica: false, reproductivo: false, claseManual: false, estado: 'venta', detalle: '', programa: '', partoEsperado: null, pario: null },
    ],
    lista: [],
  };
  const wb = XLSX.read(excelParaVenta(v, [{ animalId: 'b', fecha: '2026-10-20', programa: 'FIV N.º 9', tipo: 'FIV', etapa: 'Día 0', motivo: 'Cérvix torcido', despues: '' }], '2026-09-01', new Map(), '2026-11-10'));
  assert.deepEqual(wb.SheetNames, ['Resumen', 'Lista para venta', 'Descartes', 'Torillos', 'Brucelosis positivas', 'Refugadas', 'Salieron del descarte']);
  const r = XLSX.utils.sheet_to_json<string[]>(wb.Sheets.Resumen, { header: 1 }).map((f) => f.join(' | '));
  assert.ok(r.some((t) => t.startsWith('Descartes en protocolo | 1')), r.join('\n'));
  assert.ok(r.some((t) => t.startsWith('Cérvix torcido | 0 | 1')), r.join('\n'));
  const d = XLSX.utils.sheet_to_json<Record<string, string>>(wb.Sheets.Descartes);
  assert.equal(d[0]['Situación'], 'En protocolo: esperando diagnóstico');
  assert.equal(d[1]['Motivo reproductivo'], 'No');
});
