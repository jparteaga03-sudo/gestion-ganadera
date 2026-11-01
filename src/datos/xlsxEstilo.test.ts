// Escritor de Excel con estilos y gráfico, con datos inventados: se arma, se vuelve a leer con SheetJS y se revisan las
// partes del archivo (estilos, fila congelada, filtros, gráfico).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as XLSX from 'xlsx';
import { esc, letraCol, libroConEstilo } from './xlsxEstilo.ts';
import { excelAnimales } from './exportarAnimales.ts';
import { excelLista } from './exportarSanidad.ts';
import type { Animal } from './tipos.ts';

const CFB = (XLSX as unknown as { CFB: { read: (d: Uint8Array, o: object) => { FullPaths: string[]; FileIndex: { content: Uint8Array }[] } } }).CFB;
function partes(b: Uint8Array): Map<string, string> {
  const z = CFB.read(b, { type: 'array' });
  const m = new Map<string, string>();
  z.FullPaths.forEach((p, i) => { const c = z.FileIndex[i]?.content; if (c && c.length) m.set(p.replace(/^Root Entry\//, ''), new TextDecoder().decode(c)); });
  return m;
}

const animal = (id: string, eid: string, extra: Partial<Animal> = {}): Animal => ({
  id, importacionId: 'i1', fila: 1, identificacion: eid, eid, eid4: '', lomo: '', ternero: '', raza: 'Gyr', mocho: false, grado: '',
  sexo: 'Hembra', categoria: 'Multípara', funciones: [], lote: 'LECHERIA', estado: 'Activo', rgn: '', rgd: '', la: '', tipoRegistro: '',
  numRegistro: '', resultadoAsocebu: '', areteA: '', madreEid: '', madreLid: '', madre: '', donante: '', padre: '', estadoRepro: 'Vacía',
  fechaServicio: null, partoProbable: null, ultimoTrabajo: null, nacimiento: null, nota: '', baja: '', bajaFecha: null, bajaFechaAprox: false, bajaCausa: '', bajaDestino: '', bajaComprador: '', bajaPeso: null, bajaPrecio: null, pesoNacimiento: null, separadoMadre: false,
  alertasImportacion: [], origen: [],
  ...extra,
});

test('letras de columna', () => {
  assert.equal(letraCol(0), 'A');
  assert.equal(letraCol(25), 'Z');
  assert.equal(letraCol(26), 'AA');
  assert.equal(letraCol(701), 'ZZ');
  assert.equal(letraCol(702), 'AAA');
  assert.equal(esc('a < b & "c"\u0001'), 'a &lt; b &amp; &quot;c&quot;');
});

test('libro con estilos: se lee igual, con fechas, números, fila congelada, filtros y gráfico', () => {
  const b = libroConEstilo([
    {
      nombre: 'Resumen', estilos: ['titulo'], combinar: ['A1:C1'],
      filas: [['Título'], [], ['Tropa', 'Animales'], ['LECHERIA', 40], ['DONANTES', 117]],
      graficos: [{ titulo: 'Por tropa', serie: 'Animales', categorias: { col: 0, desde: 3, hasta: 4 }, valores: { col: 1, desde: 3, hasta: 4 }, desde: { col: 4, fila: 0 }, hasta: { col: 10, fila: 14 }, horizontal: true }],
    },
    {
      nombre: 'Animales', encabezado: 0, congelarCols: 1, cebra: true, anchos: [18, 12, 10],
      filas: [['Chip', 'Nacimiento', 'Peso'], ['982000411110001', { t: 'n', v: 45000, z: 'dd/mm/yyyy' }, 452.5], ['982000411110002', null, 380]],
    },
  ]);
  const wb = XLSX.read(b, { type: 'array', cellDates: false });
  assert.deepEqual(wb.SheetNames, ['Resumen', 'Animales']);
  const a = wb.Sheets.Animales;
  assert.equal(a.A2.v, '982000411110001');
  assert.equal(a.A2.t, 's', 'el chip queda como texto');
  assert.equal(a.B2.v, 45000);
  assert.equal(a.C2.v, 452.5);
  assert.equal(wb.Sheets.Resumen.B5.v, 117);
  const p = partes(b);
  assert.ok(p.get('xl/charts/chart1.xml')?.includes("'Resumen'!$A$4:$A$5"), 'el gráfico toma las tropas de la hoja');
  assert.ok(p.get('xl/charts/chart1.xml')?.includes('<c:v>DONANTES</c:v>'));
  assert.ok(p.get('xl/worksheets/sheet2.xml')?.includes('state="frozen"'));
  assert.ok(p.get('xl/worksheets/sheet2.xml')?.includes('<autoFilter ref="A1:C3"/>'));
  assert.ok(p.get('xl/worksheets/sheet1.xml')?.includes('<mergeCell ref="A1:C1"/>'));
  assert.ok(p.get('xl/styles.xml')?.includes('dd/mm/yyyy'));
  assert.ok(!new TextDecoder('latin1').decode(b).includes('Sh33tJ5'), 'sin el archivo de marca de SheetJS en el zip');
});

test('Excel de ANIMALES: resumen por tropa con gráfico y la hoja con fechas y números', () => {
  const A = [
    animal('a1', '982000411110001', { lote: 'LECHERIA', estadoRepro: 'Preñada', nacimiento: '2020-05-03' }),
    animal('a2', '982000411110002', { lote: 'DONANTES', sexo: 'Hembra' }),
    animal('a3', '982000411110003', { lote: 'DONANTES', sexo: 'Macho', categoria: 'Toro', estadoRepro: '' }),
  ];
  const columnas = [{ clave: 'eid', titulo: 'Chip (EID)', ancho: 150 }, { clave: 'nacimiento', titulo: 'Fecha nac.', ancho: 90 }, { clave: 'ultPeso', titulo: 'Último peso (kg)', ancho: 90 }, { clave: 'lote', titulo: 'Lote', ancho: 120 }];
  const filas = [['982000411110001', '03/05/2020', '452,5', 'LECHERIA'], ['982000411110002', '', '', 'DONANTES'], ['982000411110003', '', '610', 'DONANTES']];
  const b = excelAnimales({ hoy: '2026-11-01', vista: 'Activos', filtros: 'tropa: DONANTES', columnas, filas, animales: A });
  const wb = XLSX.read(b, { type: 'array' });
  assert.deepEqual(wb.SheetNames, ['Resumen', 'Animales']);
  const r = XLSX.utils.sheet_to_json<string[]>(wb.Sheets.Resumen, { header: 1, defval: '' });
  assert.equal(r[0][0], 'Cabaña El Reino · Animales');
  assert.ok(r.some((f) => f[0] === 'Filtros: Tropa: DONANTES'), 'los filtros en palabras, con mayúscula');
  const iTropa = r.findIndex((f) => f[0] === 'Tropa');
  assert.deepEqual(r[iTropa + 1].slice(0, 2), ['DONANTES', 2]);
  assert.deepEqual(r[iTropa + 2].slice(0, 2), ['LECHERIA', 1]);
  const h = wb.Sheets.Animales;
  assert.equal(h.A4.v, 'Chip (EID)');
  assert.equal(h.A5.t, 's');
  assert.equal(h.B5.t, 'n', 'la fecha de nacimiento es una fecha de Excel');
  assert.equal(h.B5.v, 43954);
  assert.equal(h.C5.v, 452.5);
  assert.ok(partes(b).get('xl/charts/chart1.xml')?.includes('Animales por tropa'));
});

test('excelLista sigue con el mismo contenido, ahora con estilos', () => {
  const a = animal('a1', '982000411110001', { lote: 'LECHERIA' });
  const b = excelLista([{ nombre: 'Pasadas', titulos: ['Hora', 'Fecha'], filas: [{ a, resto: ['09:43', { fecha: '2026-10-28' }] }] }, { nombre: 'Faltan', titulos: ['Motivo'], filas: [] }]);
  const wb = XLSX.read(b, { type: 'array' });
  assert.deepEqual(wb.SheetNames, ['Pasadas', 'Faltan']);
  const p = wb.Sheets.Pasadas;
  assert.equal(p.A1.v, 'Chip (EID)');
  assert.equal(p.A2.v, '982000411110001');
  assert.equal(p.I2.v, '09:43');
  assert.equal(p.J2.t, 'n');
  assert.equal(wb.Sheets.Faltan.I1.v, 'Motivo');
});
