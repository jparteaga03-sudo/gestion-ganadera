import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as XLSX from 'xlsx';
import { resumirCumplimiento } from '../../packages/reglas/src/cumplimiento.ts';
import type { FilaCumplimiento } from './cumplimiento.ts';
import { excelCumplimiento } from './exportarCumplimiento.ts';
import type { Animal } from './tipos.ts';

test('Excel del cumplimiento de partos: resumen con el desglose y cada vaca', () => {
  const a = { id: 'a', eid: '982000456571147', raza: 'Girolando', lote: 'LECHERIA', estado: 'Activo' } as unknown as Animal;
  const base = { animalId: 'a', a, servicio: '2025-11-03', tipoServicio: 'inseminacion', metodo: 'IATF', programa: 'IATF N.º 1 (2026)', toro: 'Mayo', donante: '', razaEsperada: '', raza: 'Girolando', diagnostico: '2025-12-08', fuente: 'servicio' as const, esperado: '2026-08-20', aprox: false, fechaResultado: null, diferencia: null, faltan: -83, atraso: null, detalle: '', crias: [] };
  const vacas: FilaCumplimiento[] = [
    { ...base, id: '1', resultado: 'vivo', fechaResultado: '2026-08-06', diferencia: -14, detalle: 'Parió el 06/08/2026 (14 días antes de lo esperado)' },
    { ...base, id: '2', resultado: 'atrasada', atraso: 83, detalle: 'Debía parir el 20/08/2026: 83 días sin parto anotado' },
  ];
  const r = resumirCumplimiento(vacas);
  const wb = XLSX.read(excelCumplimiento({ titulo: 'Vacas que debían parir en agosto 2026', hoy: '2026-11-11', resumen: r, porTitulo: 'Trabajo', desglose: [{ clave: 'IATF N.º 1 (2026)', r }], vacas, toro: (t) => `${t} (sin RGD)` }));
  assert.deepEqual(wb.SheetNames, ['Resumen', 'Vacas']);
  const res = XLSX.utils.sheet_to_json<string[]>(wb.Sheets.Resumen, { header: 1 }).map((f) => f.join(' | '));
  assert.ok(res.some((t) => t.startsWith('Debían parir | 2')), res.join('\n'));
  assert.ok(res.some((t) => t.startsWith('Atrasadas sin parto anotado | 1 | 0.5')), res.join('\n'));
  assert.ok(res.some((t) => t.startsWith('IATF N.º 1 (2026) | 2 | 1 | 0.5')), res.join('\n'));
  const v = XLSX.utils.sheet_to_json<Record<string, string | number>>(wb.Sheets.Vacas);
  assert.equal(v.length, 2);
  assert.equal(v[1]['Resultado'], 'Atrasada: sin parto anotado');
  assert.equal(v[1]['Días de atraso'], 83);
  assert.equal(v[0]['Toro'], 'Mayo (sin RGD)');
});
