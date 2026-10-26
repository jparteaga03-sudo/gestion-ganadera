// Identificación de un animal en las listas (sin React, para usarla también al exportar a Excel):
// el chip sin espacios con los últimos 4 números aparte y el registro que tenga (L.A., RGD o RGN).
import type { Animal } from './tipos.ts';
import { mayusculaInicial } from '../../packages/reglas/src/texto.ts';

export type Ident = Pick<Animal, 'eid' | 'eid4' | 'ternero' | 'lomo' | 'la' | 'rgd' | 'rgn' | 'identificacion'> & { estado?: string; baja?: string };

/** Muerto, vendido o descarte: se sigue viendo en las listas como historia, pero nunca cuenta como animal actual. */
export const conBaja = (a: { estado?: string } | undefined | null): boolean => !!a && !!a.estado && a.estado !== 'Activo';

/** Registro que tenga el animal, con su sigla: «L.A. AF-1234», «RGD PRBD-0450» o «RGN PRBN-0019». */
export function registroDe(a: Ident): string {
  if (a.la) return 'L.A. ' + a.la;
  if (a.rgd) return 'RGD ' + a.rgd;
  if (a.rgn) return 'RGN ' + a.rgn;
  return '';
}

/** Partes del chip: [lo de adelante, los últimos 4]. */
export function partesChip(a: Ident): [string, string] {
  if (a.eid) return [a.eid.slice(0, -4), a.eid.slice(-4)];
  if (a.eid4) return ['…', a.eid4];
  if (a.ternero) return ['Ternero ', a.ternero];
  if (a.lomo) return ['Lomo ', a.lomo];
  return ['', mayusculaInicial(a.identificacion || 'sin identificación')];
}

/** Texto plano para mensajes: «982000411234567 · L.A. AF-1234». */
export function textoAnimal(a: Ident): string {
  const [x, y] = partesChip(a);
  const r = registroDe(a);
  return x + y + (r ? ' · ' + r : '') + (conBaja(a) ? ` (${a.estado})` : '');
}

const normal = (v: string) => v.toUpperCase().replace(/[\s.\-…]/g, '');

/** ¿El texto buscado coincide con alguna identificación del animal? (chip, últimos 4, registro, ternero, lomo, arete). */
export function coincideAnimal(a: Ident & { areteA?: string }, q: string): boolean {
  const n = normal(q);
  if (!n) return true;
  return [a.eid, a.eid4, a.ternero, a.lomo, a.la, a.rgd, a.rgn, a.areteA, registroDe(a)].some((v) => !!v && normal(v).includes(n));
}

/** Para ordenar lo encontrado: 0 = igual a una identificación, 1 = el chip termina así (últimos 4), 2 = el resto. */
export function puntajeAnimal(a: Ident & { areteA?: string }, q: string): number {
  const n = normal(q);
  const ids = [a.eid, a.eid4, a.ternero, a.lomo, a.la, a.rgd, a.rgn, a.areteA ?? ''].filter(Boolean).map(normal);
  if (ids.includes(n)) return 0;
  if ((a.eid && normal(a.eid).endsWith(n)) || (a.eid4 && normal(a.eid4).endsWith(n))) return 1;
  return 2;
}
