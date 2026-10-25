// Búsqueda e identificación de un animal con lo que tenga: chip, últimos 4 números del chip
// (o el arete de un chip perdido), lomo (LID), N.º de ternero o registro.
import { lomoNorm, numNorm, regNorm } from './texto.ts';

export interface Identificable {
  eid: string;
  eid4: string;
  lomo: string;
  ternero: string;
  numRegistro: string;
  areteA: string;
  estado: string;
  /** Registros sueltos (si están): también se busca por el RGN, el RGD y el L.A., no solo por el registro principal. */
  rgn?: string;
  rgd?: string;
  la?: string;
}

export interface Coincidencia<T> {
  animal: T;
  por: string;
}

/** Últimos 4 números con los que se busca: los del chip o los del arete de un chip perdido. */
export function ultimos4(a: Pick<Identificable, 'eid' | 'eid4'>): string {
  if (a.eid4) return a.eid4;
  return a.eid.length >= 4 ? a.eid.slice(-4) : '';
}

/**
 * Busca animales por un texto escrito en la manga o en Animales.
 * Devuelve todas las coincidencias (si hay varias, la pantalla muestra la lista para elegir),
 * primero las activas.
 */
export function buscar<T extends Identificable>(texto: string, animales: T[]): Coincidencia<T>[] {
  const q = texto.trim().toUpperCase().replace(/\s+/g, '');
  if (!q) return [];
  const res: Coincidencia<T>[] = [];
  const vistos = new Set<T>();
  const poner = (a: T, por: string) => {
    if (!vistos.has(a)) {
      vistos.add(a);
      res.push({ animal: a, por });
    }
  };
  const soloNum = /^\d+$/.test(q);
  if (soloNum && q.length === 15) {
    for (const a of animales) if (a.eid === q) poner(a, 'chip');
  }
  if (soloNum && q.length === 4) {
    for (const a of animales) {
      if (a.eid4 === q) poner(a, 'arete del chip perdido');
      else if (a.eid.length === 15 && a.eid.endsWith(q)) poner(a, 'últimos 4 del chip');
    }
  }
  if (soloNum && q.length >= 5 && q.length < 15) {
    for (const a of animales) if (a.eid.length === 15 && a.eid.endsWith(q)) poner(a, 'parte final del chip');
  }
  const lomo = lomoNorm(q);
  if (lomo) for (const a of animales) if (a.lomo && a.lomo === lomo) poner(a, 'lomo');
  const ter = numNorm(q);
  if (ter) for (const a of animales) if (a.ternero && numNorm(a.ternero) === ter) poner(a, 'N.º de ternero');
  if (!soloNum) {
    const reg = regNorm(q);
    for (const a of animales) if (a.numRegistro && regNorm(a.numRegistro) === reg) poner(a, 'registro');
    // el RGN (REIG-901) o el L.A. también identifican a la vaca, aunque su registro principal sea el RGD
    for (const a of animales) for (const [r, por] of [[a.rgn, 'RGN'], [a.rgd, 'RGD'], [a.la, 'L.A.']] as const) if (r && regNorm(r) === reg) poner(a, por);
    const ar = q.replace(/-?A$/, '');
    if (/^\d+-?A$/.test(q)) {
      for (const a of animales) if (a.areteA && a.areteA.replace(/-?A$/, '') === ar) poner(a, 'arete ASOCEBÚ');
    }
  }
  const activo = (a: T) => (a.estado === 'Activo' ? 0 : 1);
  return res
    .map((c, i) => ({ c, i }))
    .sort((x, y) => activo(x.c.animal) - activo(y.c.animal) || x.i - y.i)
    .map((x) => x.c);
}

/** Filtro amplio para la tabla: cualquier identificación que contenga el texto. */
export function contiene<T extends Identificable>(texto: string, a: T): boolean {
  const q = texto.trim().toUpperCase().replace(/\s+/g, '');
  if (!q) return true;
  return [a.eid, a.eid4, a.lomo, a.ternero, a.numRegistro, a.areteA].some((v) => v && v.toUpperCase().replace(/\s+/g, '').includes(q));
}
