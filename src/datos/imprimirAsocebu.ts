// Los documentos de ASOCEBÚ en PDF, como el formulario oficial: se parten en hojas según lo que entra en el formulario
// (20 servicios, 15 nacimientos, 10 acasalamientos y 75 receptoras en la FIV) y cada hoja lleva el MISMO N.º de
// documento. Cada hoja se llena en las mismas casillas que la plantilla de Excel.
import type { Valor } from './plantillaAsocebu.ts';
import type { ClavePlantilla, DocCdn, DocCds, DocFiv } from './formulariosAsocebu.ts';
import { formularioCdn, formularioCds, formularioFiv } from './formulariosAsocebu.ts';
import * as XLSX from 'xlsx';
import { hojaDeFormato, htmlDocumento, ubicarEnFormato } from './documentoAsocebu.ts';
import type { FormatoAsocebu } from './documentoAsocebu.ts';
import { FORMATOS_ASOCEBU } from './formatosAsocebu.ts';

/** Filas por hoja de cada formulario (las que tiene el formulario oficial). */
export const POR_HOJA: Record<ClavePlantilla, number> = { 'CDS-IA': 20, 'CDS-MN': 20, 'CDS-FIV': 10, CDN: 15, 'CDN-Girolando': 15 };
const RECEPTORAS_POR_HOJA = 75;

export const clavePlantilla = (tipo: string, metodo: string, raza: string): ClavePlantilla =>
  tipo === 'CDN' ? (raza === 'Girolando' ? 'CDN-Girolando' : 'CDN') : metodo === 'FIV' ? 'CDS-FIV' : metodo === 'MN' ? 'CDS-MN' : 'CDS-IA';

/** Parte en hojas de `n`. */
export function trozos<T>(l: T[], n: number): T[][] {
  const r: T[][] = [];
  for (let i = 0; i < l.length; i += n) r.push(l.slice(i, i + n));
  return r.length ? r : [[]];
}

/** FIV: hojas de hasta 10 acasalamientos y 75 receptoras (cada receptora va en la hoja de su acasalamiento). */
export function hojasFiv(d: DocFiv): DocFiv[] {
  const hojas: DocFiv[] = [];
  let actual: DocFiv = { ...d, pares: [], receptoras: [] };
  d.pares.forEach((p, i) => {
    const recs = d.receptoras.filter((r) => r.ac === i + 1);
    if (actual.pares.length && (actual.pares.length >= POR_HOJA['CDS-FIV'] || actual.receptoras.length + recs.length > RECEPTORAS_POR_HOJA)) { hojas.push(actual); actual = { ...d, pares: [], receptoras: [] }; }
    const ac = actual.pares.length + 1;
    actual.pares.push(p);
    for (const r of recs) actual.receptoras.push({ ...r, ac });
  });
  hojas.push(actual);
  // receptoras sin acasalamiento (AC vacío o fuera de rango) en la última hoja
  const sueltas = d.receptoras.filter((r) => !(r.ac >= 1 && r.ac <= d.pares.length));
  hojas[hojas.length - 1].receptoras.push(...sueltas);
  return hojas;
}

/** Las hojas del documento: lo que va en cada casilla de cada hoja. */
export function hojasDocumento(clave: ClavePlantilla, doc: DocCds | DocFiv | DocCdn): { f: FormatoAsocebu; hojas: Map<string, Valor>[] } {
  const f = FORMATOS_ASOCEBU[clave];
  let partes: { encabezados: Parameters<typeof ubicarEnFormato>[1]; tablas: Parameters<typeof ubicarEnFormato>[2] }[];
  if (clave === 'CDS-FIV') partes = hojasFiv(doc as DocFiv).map((d) => formularioFiv(d));
  else if (clave === 'CDN' || clave === 'CDN-Girolando') { const d = doc as DocCdn; partes = trozos(d.filas, POR_HOJA[clave]).map((filas) => formularioCdn({ ...d, filas })); }
  else { const d = doc as DocCds; partes = trozos(d.filas, POR_HOJA[clave]).map((filas) => formularioCds({ ...d, filas })); }
  return { f, hojas: partes.map((p) => ubicarEnFormato(f, p.encabezados, p.tablas).celdas) };
}

/** El documento listo para imprimir o guardar como PDF (una página por hoja, todas con el mismo N.º). */
export function htmlDocumentoAsocebu(clave: ClavePlantilla, doc: DocCds | DocFiv | DocCdn, titulo: string): { html: string; hojas: number } {
  const { f, hojas } = hojasDocumento(clave, doc);
  return { html: htmlDocumento(f, titulo, hojas), hojas: hojas.length };
}

/**
 * El documento en Excel con la misma disposición de celdas del formulario (mismas columnas, filas, celdas combinadas,
 * textos impresos y dónde va cada dato), una pestaña por hoja. SheetJS no guarda bordes ni letras: el idéntico es el PDF.
 */
export function excelDeFormato(clave: ClavePlantilla, doc: DocCds | DocFiv | DocCdn): Uint8Array {
  const { f, hojas } = hojasDocumento(clave, doc);
  const wb = XLSX.utils.book_new();
  hojas.forEach((valores, i) => {
    const ws = hojaDeFormato(f);
    for (const [ref, v] of valores) ws[ref] = typeof v === 'number' ? { t: 'n', v } : { t: 's', v };
    ws['!cols'] = f.cols.map((w) => ({ wpx: w }));
    ws['!rows'] = f.filas.map((h) => ({ hpx: h }));
    XLSX.utils.book_append_sheet(wb, ws, hojas.length > 1 ? `Hoja ${i + 1}` : 'Comunicación');
  });
  return new Uint8Array(XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer);
}
