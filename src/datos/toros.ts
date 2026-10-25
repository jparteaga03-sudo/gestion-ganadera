// Toros con su RGD (decisión del 15/10/2026: los toros llevan su RGD en todos los lugares donde aparecen).
import { toroKey } from '../../packages/reglas/src/importador.ts';
import type { Toro } from './tipos.ts';

export interface IndiceToros {
  /** RGD de un toro por su nombre (o '' si todavía no se anotó). */
  rgd: (nombre: string) => string;
  /** «Tsunami (RGD REI-5120)»; sin RGD: «Tsunami (sin RGD)». Con dos toros («El Criador / Carcaza») van los dos. */
  texto: (nombre: string) => string;
}

const k = (x: string) => x.toUpperCase().replace(/[^A-Z0-9Ñ]/g, '');

export function indiceToros(toros: Toro[]): IndiceToros {
  const porClave = new Map<string, Toro>();
  for (const t of toros) {
    porClave.set(t.clave, t);
    porClave.set(k(t.nombre), t);
  }
  const buscar = (nombre: string) => porClave.get(toroKey(nombre)) ?? porClave.get(k(nombre));
  const rgd = (nombre: string) => buscar(nombre)?.rgd ?? '';
  const uno = (n: string) => {
    const r = rgd(n);
    return `${n.trim()} (${r ? 'RGD ' + r : 'sin RGD'})`;
  };
  return {
    rgd,
    texto: (nombre) => (nombre.trim() ? nombre.split(' / ').map(uno).join(' / ') : ''),
  };
}

/** El toro del catálogo por su nombre (como lo escribe el inventario), para anotarle el RGD. */
export function buscarToro(toros: Toro[], nombre: string): Toro | undefined {
  const n = nombre.trim();
  if (!n) return undefined;
  return toros.find((t) => t.clave === toroKey(n)) ?? toros.find((t) => k(t.nombre) === k(n));
}
