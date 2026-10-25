// Marca de baja en las listas de participación (v0.9): un animal que murió, se vendió o se descartó sigue en la lista
// de los trabajos en que participó (es su historia), pero su fila va en rojo con «murió el dd/mm/aaaa» y no cuenta en
// ningún conteo. Úsalo en cualquier TablaDatos de animales:
//   <TablaDatos filaClase={(f) => filaClaseBaja(animalDe(f))} columnas={[..., columnaBaja((f) => animalDe(f))]} />
//   <h2>Animales ({textoCuenta(ids, (id) => porId.get(id))})</h2>   → «Animales (120 sin contar 3 con baja)»
import { fmt } from '../../packages/reglas/src/texto.ts';
import type { ColumnaTabla } from './TablaDatos.tsx';

export interface ConBaja {
  estado?: string;
  bajaFecha?: string | null;
  bajaFechaAprox?: boolean;
}

/** Tiene baja: muerto, vendido o descartado (cualquier estado distinto de Activo). */
export const tieneBaja = (a: ConBaja | null | undefined): boolean => !!a && !!a.estado && a.estado !== 'Activo';

/** Clase de la fila: «fila-baja» (roja) si el animal tiene baja; vacío si sigue en el hato. */
export const filaClaseBaja = (a: ConBaja | null | undefined): string => (tieneBaja(a) ? 'fila-baja' : '');

/** «murió el 10/03/2026», «vendido el …», «descartado el …»; sin fecha: «murió (sin fecha)». Vacío si sigue en el hato. */
export function textoBaja(a: ConBaja | null | undefined): string {
  if (!a || !tieneBaja(a)) return '';
  const v = a.estado === 'Muerto' ? 'murió' : a.estado === 'Vendido' ? 'vendido' : a.estado === 'Descarte' ? 'descartado' : (a.estado ?? '').toLowerCase();
  return a.bajaFecha ? `${v} el ${fmt(a.bajaFecha)}${a.bajaFechaAprox ? ' aprox.' : ''}` : `${v} (sin fecha)`;
}

/** Cuántos siguen en el hato y cuántos tienen baja, de una lista. */
export function contarSinBaja<T>(filas: T[], animal: (f: T) => ConBaja | null | undefined): { n: number; conBaja: number } {
  let conBaja = 0;
  for (const f of filas) if (tieneBaja(animal(f))) conBaja++;
  return { n: filas.length - conBaja, conBaja };
}

/** «120» o «120 (sin contar 3 con baja)». */
export function textoCuenta<T>(filas: T[], animal: (f: T) => ConBaja | null | undefined): string {
  const c = contarSinBaja(filas, animal);
  const n = c.n.toLocaleString('es-BO');
  return c.conBaja ? `${n} (sin contar ${c.conBaja.toLocaleString('es-BO')} con baja)` : n;
}

/** Columna «Baja» para cualquier tabla de animales: «murió el …» en rojo; vacía en los que siguen. */
export function columnaBaja<T>(animal: (f: T) => ConBaja | null | undefined): ColumnaTabla<T> {
  return { titulo: 'Baja', valor: (f) => textoBaja(animal(f)), clase: (f) => (tieneBaja(animal(f)) ? 'resultado mal' : '') };
}
