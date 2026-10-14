// Lee un libro de Excel (.xlsx/.xls) con SheetJS y lo entrega como hojas de celdas en posición absoluta
// desde A1, con el mismo formato que usa el importador: las fechas de Excel quedan como { f: 'aaaa-mm-dd' }.
import * as XLSX from 'xlsx';
import type { Celda, Hoja, Libro } from '../../packages/reglas/src/texto.ts';

const pad = (n: number, w = 2) => String(n).padStart(w, '0');

function horaDe(fraccion: number): string {
  const ms = Math.round(fraccion * 86400 * 1000);
  const seg = Math.floor(ms / 1000);
  return `${pad(Math.floor(seg / 3600))}:${pad(Math.floor((seg % 3600) / 60))}:${pad(seg % 60)}`;
}

function valor(c: XLSX.CellObject, d1904: boolean): Celda {
  switch (c.t) {
    case 's':
      return typeof c.v === 'string' ? c.v : String(c.v ?? '');
    case 'b':
      return Boolean(c.v);
    case 'e':
      return c.w ?? '#ERROR';
    case 'd':
      if (c.v instanceof Date) {
        const d = c.v;
        return { f: `${pad(d.getFullYear(), 4)}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}` };
      }
      return String(c.v ?? '');
    case 'n': {
      const v = c.v as number;
      if (typeof v !== 'number' || !Number.isFinite(v)) return null;
      const z = typeof c.z === 'string' ? c.z : '';
      if (z && XLSX.SSF.is_date(z)) {
        if (v >= 0 && v < 1) return horaDe(v);
        const p = XLSX.SSF.parse_date_code(v, { date1904: d1904 });
        if (p && p.y > 0) return { f: `${pad(p.y, 4)}-${pad(p.m)}-${pad(p.d)}` };
      }
      return v;
    }
    default:
      return null;
  }
}

function hoja(ws: XLSX.WorkSheet, d1904: boolean): Hoja {
  const celdas: [number, number, Celda][] = [];
  let maxR = -1;
  let maxC = -1;
  for (const k of Object.keys(ws)) {
    if (k[0] === '!') continue;
    const v = valor(ws[k] as XLSX.CellObject, d1904);
    if (v === null || v === undefined) continue;
    const { r, c } = XLSX.utils.decode_cell(k);
    celdas.push([r, c, v]);
    if (r > maxR) maxR = r;
    if (c > maxC) maxC = c;
  }
  const filas: Hoja = [];
  for (let r = 0; r <= maxR; r++) filas.push(new Array<Celda>(maxC + 1).fill(null));
  for (const [r, c, v] of celdas) filas[r][c] = v;
  return filas;
}

/**
 * Lee el libro. Si se indican hojas, solo devuelve esas (el nombre se compara sin importar
 * mayúsculas ni espacios, y se conserva el nombre original).
 */
export function leerLibro(datos: ArrayBuffer | Uint8Array, hojas?: string[]): Libro {
  const u8 = datos instanceof Uint8Array ? datos : new Uint8Array(datos);
  const wb = XLSX.read(u8, { type: 'array', cellNF: true, cellDates: false, cellStyles: false });
  const d1904 = Boolean(wb.Workbook?.WBProps?.date1904);
  const k = (x: string) => x.toUpperCase().replace(/\s+/g, ' ').trim();
  const pedidas = hojas ? new Set(hojas.map(k)) : null;
  const libro: Libro = {};
  for (const nombre of wb.SheetNames) {
    if (pedidas && !pedidas.has(k(nombre))) continue;
    libro[nombre] = hoja(wb.Sheets[nombre], d1904);
  }
  return libro;
}

export const HOJAS_INVENTARIO = ['INVENTARIO GENERAL', 'MUERTES-VENTAS'];
export const HOJAS_ASOCEBU = ['GIROLANDO', 'NELORE', 'GYR'];
