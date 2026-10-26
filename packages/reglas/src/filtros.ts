// Filtros por cada dato (v0.9.8), como los de Excel pero a la vista: cada dato es una lista desplegable con casillas
// (con «(En blanco)» y cuántos hay de cada valor, contando con los demás filtros puestos) o un rango (desde – hasta)
// para números y fechas. Sirven para elegir con mucha precisión los animales de una jornada o de una campaña.
import type { Fecha } from './texto.ts';

/** Valor de las casillas para las celdas sin dato. */
export const EN_BLANCO = '(En blanco)';

export type TipoDimension = 'lista' | 'numero' | 'fecha';

export interface Dimension<T> {
  clave: string;
  titulo: string;
  /** Para agrupar en el panel: «Datos del animal», «Reproducción», «Pesos y condición»… */
  grupo: string;
  tipo: TipoDimension;
  /** Lista: valores de la fila (varios, como las funciones; vacío = en blanco). */
  valores?: (x: T) => string[];
  /** Número o fecha (aaaa-mm-dd) de la fila; null = en blanco. */
  numero?: (x: T) => number | null;
  fecha?: (x: T) => Fecha | null;
  /** Orden de los valores de la lista (por defecto, de más a menos). */
  orden?: 'cantidad' | 'alfabetico';
  /** Unidad para mostrar el rango («kg», «meses», «días»). */
  unidad?: string;
}

export type Filtro =
  | { tipo: 'lista'; sel: string[] }
  | { tipo: 'rango'; desde: number | string | null; hasta: number | string | null; blanco: boolean };

export type Filtros = Record<string, Filtro>;

/** ¿El filtro deja pasar todo? (lista sin elegir nada = todo, como en Excel). */
export function filtroVacio(f: Filtro | undefined): boolean {
  if (!f) return true;
  if (f.tipo === 'lista') return false;
  return f.desde === null && f.hasta === null && f.blanco;
}

function valoresDe<T>(d: Dimension<T>, x: T): string[] {
  const v = (d.valores?.(x) ?? []).map((y) => y.trim()).filter(Boolean);
  return v.length ? v : [EN_BLANCO];
}

/** ¿La fila cumple el filtro de esta dimensión? */
export function cumple<T>(d: Dimension<T>, f: Filtro | undefined, x: T): boolean {
  if (filtroVacio(f)) return true;
  if (f!.tipo === 'lista') {
    const sel = new Set(f!.sel);
    return valoresDe(d, x).some((v) => sel.has(v));
  }
  const r = f as Extract<Filtro, { tipo: 'rango' }>;
  const v = d.tipo === 'fecha' ? d.fecha?.(x) ?? null : d.numero?.(x) ?? null;
  if (v === null || v === undefined || (typeof v === 'number' && !Number.isFinite(v))) return r.blanco;
  if (r.desde !== null && v < r.desde) return false;
  if (r.hasta !== null && v > r.hasta) return false;
  return true;
}

/** Las filas que pasan todos los filtros (menos el de `salvo`, para contar los valores de esa lista). */
export function aplicarFiltros<T>(filas: T[], dims: Dimension<T>[], filtros: Filtros, salvo?: string): T[] {
  const activos = dims.filter((d) => d.clave !== salvo && !filtroVacio(filtros[d.clave]));
  if (!activos.length) return filas;
  return filas.filter((x) => activos.every((d) => cumple(d, filtros[d.clave], x)));
}

/** Cuántas filas hay de cada valor de una lista (con los demás filtros puestos). «(En blanco)» va al final. */
export function conteos<T>(filas: T[], d: Dimension<T>): [string, number][] {
  const m = new Map<string, number>();
  for (const x of filas) for (const v of new Set(valoresDe(d, x))) m.set(v, (m.get(v) ?? 0) + 1);
  const l = [...m.entries()].filter(([v]) => v !== EN_BLANCO);
  l.sort((a, b) => (d.orden === 'alfabetico' ? a[0].localeCompare(b[0], 'es', { numeric: true }) : b[1] - a[1] || a[0].localeCompare(b[0], 'es', { numeric: true })));
  if (m.has(EN_BLANCO)) l.push([EN_BLANCO, m.get(EN_BLANCO)!]);
  return l;
}

/** Mínimo y máximo de un número o una fecha, y cuántas filas no tienen el dato. */
export function extremos<T>(filas: T[], d: Dimension<T>): { min: number | string | null; max: number | string | null; enBlanco: number } {
  let min: number | string | null = null;
  let max: number | string | null = null;
  let enBlanco = 0;
  for (const x of filas) {
    const v = d.tipo === 'fecha' ? d.fecha?.(x) ?? null : d.numero?.(x) ?? null;
    if (v === null || (typeof v === 'number' && !Number.isFinite(v))) { enBlanco++; continue; }
    if (min === null || v < min) min = v;
    if (max === null || v > max) max = v;
  }
  return { min, max, enBlanco };
}

/** Lo que dice un filtro, en palabras cortas: «Raza: Nelore, Gyr», «Peso: 300 a 400 kg». */
export function textoFiltro<T>(d: Dimension<T>, f: Filtro, fmtFecha: (x: string) => string): string {
  if (f.tipo === 'lista') {
    if (!f.sel.length) return `${d.titulo}: ninguno`;
    return `${d.titulo}: ${f.sel.length > 3 ? `${f.sel.slice(0, 3).join(', ')} y ${f.sel.length - 3} más` : f.sel.join(', ')}`;
  }
  const v = (x: number | string) => (d.tipo === 'fecha' ? fmtFecha(String(x)) : String(x).replace('.', ',') + (d.unidad ? ` ${d.unidad}` : ''));
  const r = f.desde !== null && f.hasta !== null ? `${v(f.desde)} a ${v(f.hasta)}` : f.desde !== null ? `desde ${v(f.desde)}` : f.hasta !== null ? `hasta ${v(f.hasta)}` : '';
  return `${d.titulo}: ${r ? r + (f.blanco ? ' o en blanco' : '') : 'solo los que tienen el dato'}`;
}
