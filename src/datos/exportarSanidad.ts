// Excel de SANIDAD: un trabajo sanitario (hoja «Resumen» y hoja «Animales» con cada producto en su columna) y listas
// sueltas (positivas a brucelosis, terneras sin cepa 19, refuerzos…), con el chip como texto y las fechas como fechas.
import * as XLSX from 'xlsx';
import type { ResumenTrabajoSanidad } from '../../packages/reglas/src/sanidad.ts';
import { textoRepetir } from '../../packages/reglas/src/sanidad.ts';
import { fmt } from '../../packages/reglas/src/texto.ts';
import type { Celda } from './exportar.ts';
import { TITULOS_ID, fecha, hoja, identificacion, porcentaje } from './exportar.ts';
import { conBaja } from './identidad.ts';
import type { HojaX } from './xlsxEstilo.ts';
import { libroConEstilo } from './xlsxEstilo.ts';
import type { Animal, EventoSanidad } from './tipos.ts';

const aBytes = (wb: XLSX.WorkBook) => new Uint8Array(XLSX.write(wb, { type: 'array', bookType: 'xlsx', compression: true }) as ArrayBuffer);

/** Excel de un trabajo sanitario: resumen y una fila por animal (✔ en cada producto, o el resultado de la prueba). */
export function excelTrabajoSanitario(
  t: ResumenTrabajoSanidad, eventos: EventoSanidad[], porId: Map<string, Animal>, nombre: (id: string, r?: string) => string, hoy: string,
): Uint8Array {
  const suyos = eventos.filter((e) => (e.trabajo || 'Sin trabajo') === t.nombre);
  const ids = [...new Set(suyos.map((e) => e.animalId))];
  const nBaja = ids.filter((id) => conBaja(porId.get(id))).length;
  const R: Celda[][] = [
    ['Trabajo sanitario', t.nombre],
    ['Fechas', t.desde ? (t.hasta && t.hasta !== t.desde ? `${fmt(t.desde)} al ${fmt(t.hasta)}` : fmt(t.desde)) : 'Sin fecha'],
    ['Animales', t.animales],
  ];
  if (nBaja) R.push(['De ellos, hoy con baja (muertos, vendidos o descarte)', nBaja, 'Se ven en la hoja Animales; no cuentan como animales actuales']);
  if (t.pruebas) {
    const total = Object.values(t.pruebas).reduce((a, b) => a + b, 0);
    R.push([], ['Resultado', 'Animales', '%']);
    for (const [k, n] of Object.entries(t.pruebas)) R.push([k, n, porcentaje(n, total)]);
  } else {
    R.push([], ['Producto', 'Animales', 'Cuándo volver a aplicar']);
    for (const p of t.porProducto) {
      const rep = [...new Set(suyos.filter((e) => (e.productoId || e.producto) === p.producto).map((e) => textoRepetir(e.repetirDias)))].join(' · ');
      R.push([nombre(p.producto), p.animales, rep]);
    }
  }
  if (t.aprox) R.push([], [`${t.aprox} con fecha aproximada (en tu Excel solo estaba el mes o faltaba la fecha de trabajo).`]);
  R.push([], [`Generado por Gestión Ganadera el ${fmt(hoy)}. Pasado de tu Excel.`]);

  const productos = [...new Set(suyos.filter((e) => e.tipo !== 'prueba').map((e) => e.productoId || e.producto))];
  const prueba = suyos.some((e) => e.tipo === 'prueba');
  const A: Celda[][] = [[...TITULOS_ID, 'Fecha', ...(prueba ? ['Resultado'] : []), ...productos.map((p) => nombre(p)), 'Motivo', 'De dónde sale']];
  const filas = ids.map((id) => {
    const l = suyos.filter((e) => e.animalId === id);
    const f = l.map((e) => e.fecha).filter(Boolean).sort()[0] ?? null;
    const aprox = l.some((e) => e.fechaAprox);
    return [
      ...identificacion(porId.get(id)), fecha(f),
      ...(prueba ? [l.find((e) => e.tipo === 'prueba')?.resultado ?? ''] : []),
      ...productos.map((p) => (l.some((e) => (e.productoId || e.producto) === p) ? '✔' : '')),
      [...new Set(l.map((e) => e.motivo).filter(Boolean))].join(', '),
      (aprox ? 'Fecha aprox. · ' : '') + [...new Set(l.map((e) => e.origen))].join(' · '),
    ] as Celda[];
  });
  A.push(...filas.sort((x, y) => String((x[0] as XLSX.CellObject)?.v ?? '').localeCompare(String((y[0] as XLSX.CellObject)?.v ?? ''))));
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, hoja(R, [46, 30, 26]), 'Resumen');
  XLSX.utils.book_append_sheet(wb, hoja(A, [18, 16, 10, 8, 14, 12, 16, 16, 12, ...(prueba ? [14] : []), ...productos.map(() => 14), 16, 50]), 'Animales');
  return aBytes(wb);
}

/** Una lista de animales a Excel: las columnas de identificación y las que se pasen (fechas como fechas). */
export function excelLista(hojas: { nombre: string; titulos: string[]; filas: { a: Animal | undefined; resto: (string | number | { fecha: string | null })[] }[] }[]): Uint8Array {
  // v0.9.22: con el escritor con estilos (encabezado en color, chip congelado, filtros de Excel y filas alternadas);
  // el contenido es el mismo de antes. Una hoja sin filas igual lleva sus títulos.
  return libroConEstilo(hojas.map((h): HojaX => {
    const A: Celda[][] = [[...TITULOS_ID, ...h.titulos]];
    for (const f of h.filas) A.push([...identificacion(f.a), ...f.resto.map((v) => (typeof v === 'object' && v !== null ? fecha(v.fecha) : v))]);
    return { nombre: h.nombre.slice(0, 31), filas: A, anchos: [18, 16, 10, 8, 14, 12, 16, 16, ...h.titulos.map(() => 18)], encabezado: 0, congelarCols: 1, cebra: true, apaisada: true };
  }));
}

export const nombreArchivo = (base: string, hoy: string) => `${base} - ${fmt(hoy).replaceAll('/', '-')}`.replace(/[<>:"/\\|?*]/g, '-').trim() + '.xlsx';
