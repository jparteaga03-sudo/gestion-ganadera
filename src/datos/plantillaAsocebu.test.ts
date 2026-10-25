import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as XLSX from 'xlsx';
import { escribirEnXml, llenarPlantilla, revisarPlantilla, ubicar } from './plantillaAsocebu.ts';

// Plantilla inventada con la forma del CDS de IA: etiquetas, bloques combinados y filas numeradas.
function plantilla(): Uint8Array {
  const A: (string | number | null)[][] = [
    [null, null, null, null, null, null, null, 'CDS Nro', null, null],
    [null, 'RAZA:', null, null, null, null, 'CATEGORÍA:', null, null, null],
    [null, 'Comunico que durante el mes de', null, null, null, null, null, 'del', null, ', fueron inseminadas'],
    [null, 'Nº', 'RGN', 'RGD', null, null, 'FECHA', null, null, 'OBSERVACIÓN'],
    [null, 1], [null, 2], [null, 3],
    [null, 'Fecha envío:'],
  ];
  const ws = XLSX.utils.aoa_to_sheet(A);
  ws['!merges'] = ['H1:I1', 'J1:L1', 'C2:E2', 'G2:I2', 'J2:L2', 'B3:D3', 'F3:G3', 'J3:L3', 'D4:E4', 'G4:I4', 'C8:E8'].map((r) => XLSX.utils.decode_range(r));
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'IA');
  return new Uint8Array(XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer);
}

test('cada etiqueta lleva su valor en el bloque de su derecha; las filas por su número', () => {
  const p = plantilla();
  const r = ubicar(p, [
    { etiqueta: 'CDS Nro', valor: 15 }, { etiqueta: 'RAZA:', valor: 'NELORE' }, { etiqueta: 'CATEGORÍA:|CATEGORIA:', valor: 'PO' },
    { etiqueta: 'Comunico que durante el mes de', empieza: true, valor: 'MARZO' }, { etiqueta: 'del', valor: '2026' }, { etiqueta: 'Fecha envío:', valor: '25/10/2026' },
    { etiqueta: 'NO EXISTE', valor: 'x' },
  ], [{ numero: { etiqueta: 'Nº' }, columnas: [{ etiqueta: 'RGN' }, { etiqueta: 'RGD' }, { etiqueta: 'FECHA' }, { etiqueta: 'OBSERVACIÓN' }], filas: [['', 'AF-2226', '19/03/2026', ''], ['', 'AE-2052', '19/03/2026', 'vacía']] }]);
  assert.deepEqual(Object.fromEntries(r.celdas), {
    J1: 15, C2: 'NELORE', J2: 'PO', F3: 'MARZO', I3: '2026', C8: '25/10/2026',
    D5: 'AF-2226', G5: '19/03/2026', D6: 'AE-2052', G6: '19/03/2026', J6: 'vacía',
  });
  assert.deepEqual(r.faltan, ['NO EXISTE']);
  assert.deepEqual(r.capacidad, [3]);
  const lleno = llenarPlantilla(p, [{ etiqueta: 'RAZA:', valor: 'NELORE' }, { etiqueta: 'CDS Nro', valor: 15 }], []);
  const ws = XLSX.read(lleno.datos, { type: 'array' }).Sheets.IA;
  assert.equal(ws.C2.v, 'NELORE');
  assert.equal(ws.J1.v, 15);
  assert.equal(ws.B2.v, 'RAZA:', 'lo demás queda igual');
  assert.deepEqual(revisarPlantilla(p, ['RAZA:', 'CDN Nº']), ['CDN Nº']);
});

test('escribir en el XML conserva el estilo y crea la celda o la fila que falta', () => {
  const xml = '<worksheet><sheetData><row r="2"><c r="B2" s="3" t="s"><v>0</v></c><c r="D2" s="4"/></row><row r="5"/></sheetData></worksheet>';
  const out = escribirEnXml(xml, new Map<string, string | number>([['D2', 'A&B'], ['C2', 7], ['A5', 'x'], ['B3', 'nueva']]));
  assert.ok(out.includes('<c r="D2" s="4" t="inlineStr"><is><t xml:space="preserve">A&amp;B</t></is></c>'));
  assert.ok(out.includes('<c r="B2" s="3" t="s"><v>0</v></c><c r="C2"><v>7</v></c><c r="D2"'), 'en orden de columna');
  assert.ok(out.includes('<row r="3"><c r="B3" t="inlineStr">'), 'fila nueva en su lugar');
  assert.ok(out.includes('<row r="5"><c r="A5"'));
});
