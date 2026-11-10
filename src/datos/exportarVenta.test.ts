import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as XLSX from 'xlsx';
import { excelParaVenta } from './exportarVenta.ts';
import type { Venta } from './ventaLista.ts';

test('Excel para venta: resumen y una hoja por grupo', () => {
  const v: Venta = {
    torillos: [], positivas: [], liberadas: [{ animalId: 'z', fecha: '2025-10-01', trabajo: 'Día 0', motivo: 'Metritis', automatica: false, parto: { fecha: '2026-07-01', vivo: true } }],
    descartes: [
      { animalId: 'a', fecha: '2026-09-01', trabajo: 'Regla automática', motivo: '3 servicios seguidos sin ternero (01/01/2026)', automatica: true, reproductivo: true, claseManual: false, estado: 'protocolo', detalle: 'Entró al protocolo', programa: 'IATF N.º 10', partoEsperado: null, pario: null },
      { animalId: 'b', fecha: '2026-09-01', trabajo: 'Día 0', motivo: 'Temperamento peligroso', automatica: false, reproductivo: false, claseManual: false, estado: 'venta', detalle: '', programa: '', partoEsperado: null, pario: null },
    ],
    lista: [],
  };
  const wb = XLSX.read(excelParaVenta(v, [{ animalId: 'b', fecha: '2026-10-20', programa: 'FIV N.º 9', tipo: 'FIV', etapa: 'Día 0', motivo: 'Cérvix torcido', despues: '' }], '2026-09-01', new Map(), new Map(), '2026-11-10'));
  assert.deepEqual(wb.SheetNames, ['Resumen', 'Lista para venta', 'Todo junto', 'Descartes', 'Torillos', 'Brucelosis positivas', 'Refugadas', 'Salieron del descarte']);
  const r = XLSX.utils.sheet_to_json<string[]>(wb.Sheets.Resumen, { header: 1 }).map((f) => f.join(' | '));
  assert.ok(r.some((t) => t.startsWith('Descartes en protocolo | 1')), r.join('\n'));
  assert.ok(r.some((t) => t.startsWith('Cérvix torcido | 0 | 1')), r.join('\n'));
  const d = XLSX.utils.sheet_to_json<Record<string, string>>(wb.Sheets.Descartes);
  assert.equal(d[0]['Situación'], 'En protocolo: esperando diagnóstico');
  assert.equal(d[1]['Motivo reproductivo'], 'No');
});

test('lista completa: cada animal una vez, con todos sus grupos y motivos', async () => {
  const { listaCompleta } = await import('./ventaLista.ts');
  const a = { id: 'a', raza: 'Nelore' } as unknown as import('./tipos.ts').Animal;
  const b = { id: 'b', raza: 'Gyr' } as unknown as import('./tipos.ts').Animal;
  const v: Venta = {
    torillos: [], positivas: [], liberadas: [],
    descartes: [
      { animalId: 'a', fecha: '2026-09-01', trabajo: 'Día 0', motivo: 'Vieja', automatica: false, reproductivo: false, claseManual: false, estado: 'venta', detalle: '', programa: '', partoEsperado: null, pario: null },
      { animalId: 'b', fecha: '2026-09-01', trabajo: 'Día 0', motivo: 'Repetidora', automatica: false, reproductivo: true, claseManual: false, estado: 'protocolo', detalle: 'Entró al protocolo el 01/11/2026', programa: 'IATF N.º 10', partoEsperado: null, pario: null },
    ],
    lista: [{ a, grupos: ['Descarte'], motivo: 'Vieja', paraVenta: true }],
  };
  const ref = [
    { animalId: 'a', fecha: '2026-10-20', programa: 'IATF N.º 10', tipo: 'IATF' as const, etapa: 'Día 0', motivo: 'Metritis', despues: '' },
    { animalId: 'b', fecha: '2026-09-20', programa: 'FIV N.º 8', tipo: 'FIV' as const, etapa: 'Día 0', motivo: 'Cérvix torcido', despues: '' },
    { animalId: 'b', fecha: '2026-10-20', programa: 'FIV N.º 9', tipo: 'FIV' as const, etapa: 'Día 0', motivo: 'Cérvix torcido', despues: '' },
  ];
  const porId = new Map([['a', a], ['b', b]]);
  assert.equal(listaCompleta(v, ref, porId, { protocolo: false, prenada: false, refugadas: false }).length, 1);
  const l = listaCompleta(v, ref, porId, { protocolo: true, prenada: true, refugadas: true });
  assert.equal(l.length, 2, 'sin repetir animales');
  const fb = l.find((f) => f.a.id === 'b')!;
  assert.deepEqual(fb.grupos, ['Descarte en protocolo', 'Refugada']);
  assert.ok(!fb.paraVenta);
  assert.match(fb.motivo, /Refugada el 20\/09\/2026 \(FIV N.º 8\): Cérvix torcido · Refugada el 20\/10\/2026/);
  assert.deepEqual(l.find((f) => f.a.id === 'a')!.grupos, ['Descarte', 'Refugada']);
});
