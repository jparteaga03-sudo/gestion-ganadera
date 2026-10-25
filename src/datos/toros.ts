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

/**
 * Lo que hay que guardar para que cada toro tenga el RGD escrito: el cambio si ya está en el catálogo (y su RGD es
 * otro) o el toro nuevo (con su RGD) si todavía no está. Para guardarToros.
 */
export function rgdParaGuardar(toros: Toro[], pares: { nombre: string; rgd: string }[], equipo: { cabanaId: string; dispositivoId: string }, cuando: string, nuevoId: () => string):
  { cambios: { id: string; rgd: string }[]; nuevos: Record<string, string | number | null>[] } {
  const cambios: { id: string; rgd: string }[] = [];
  const nuevos: Record<string, string | number | null>[] = [];
  const vistos = new Set<string>();
  for (const p of pares) {
    const rgd = p.rgd.trim().toUpperCase();
    const nombre = p.nombre.trim();
    if (!rgd || !nombre || vistos.has(toroKey(nombre))) continue;
    vistos.add(toroKey(nombre));
    const t = buscarToro(toros, nombre);
    if (t) { if ((t.rgd ?? '') !== rgd) cambios.push({ id: t.id, rgd }); }
    else nuevos.push({ id: nuevoId(), cabana_id: equipo.cabanaId, clave: toroKey(nombre), nombre, escrito_como: JSON.stringify([nombre]), veces: 0, rgd, tipo: 'semen', creado_en: cuando, creado_por: '', dispositivo_id: equipo.dispositivoId, anulado: 0 });
  }
  return { cambios, nuevos };
}
