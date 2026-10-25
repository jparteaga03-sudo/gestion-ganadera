// Excel de ANIMALES: las filas filtradas con las columnas de la planilla (todo como texto, así el chip no se vuelve número).
import * as XLSX from 'xlsx';
import { hoja } from './exportar.ts';

export function excelAnimales(titulos: string[], filas: string[][], anchos: number[]): Uint8Array {
  const wb = XLSX.utils.book_new();
  const A = [titulos, ...filas].map((f) => f.map((v) => ({ t: 's', v } as XLSX.CellObject)));
  XLSX.utils.book_append_sheet(wb, hoja(A, anchos), 'Animales');
  return new Uint8Array(XLSX.write(wb, { type: 'array', bookType: 'xlsx', compression: true }) as ArrayBuffer);
}
