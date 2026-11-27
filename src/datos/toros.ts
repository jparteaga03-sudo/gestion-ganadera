// Toros con su RGD (decisión del 15/10/2026: los toros llevan su RGD en todos los lugares donde aparecen).
import { limpiarToro, toroKey } from '../../packages/reglas/src/importador.ts';
import type { Toro } from './tipos.ts';

export interface IndiceToros {
  /** RGD de un toro por su nombre (o '' si todavía no se anotó). */
  rgd: (nombre: string) => string;
  /** «Tsunami (RGD REI-5120)»; sin RGD: «Tsunami (sin RGD)». Con dos toros («El Criador / Carcaza») van los dos. */
  texto: (nombre: string) => string;
  /** El nombre como está en el catálogo (sin «(RGD …)» ni «(sin RGD)»); si no está, el nombre limpio. */
  nombre: (nombre: string) => string;
  /** El toro del catálogo (también por otro nombre). */
  toro: (nombre: string) => Toro | undefined;
}

const k = (x: string) => limpiarToro(x).toUpperCase().replace(/[^A-Z0-9Ñ]/g, '');

export function indiceToros(toros: Toro[]): IndiceToros {
  const porClave = new Map<string, Toro>();
  // con dos toros con el mismo nombre manda el que está en uso y tiene RGD (el mismo toro nunca sale con y sin RGD)
  const mejor = (a: Toro, b: Toro) => (Number(!a.quitado) * 2 + Number(!!a.rgd) >= Number(!b.quitado) * 2 + Number(!!b.rgd) ? a : b);
  const poner = (c: string, t: Toro) => { if (!c) return; const y = porClave.get(c); porClave.set(c, y ? mejor(y, t) : t); };
  for (const t of toros) {
    poner(t.clave, t);
    poner(k(t.nombre), t);
    poner(toroKey(t.nombre), t);
  }
  for (const t of toros) for (const otro of t.escritoComo ?? []) { if (!porClave.has(toroKey(otro))) porClave.set(toroKey(otro), t); if (!porClave.has(k(otro))) porClave.set(k(otro), t); }
  const buscar = (nombre: string) => porClave.get(toroKey(nombre)) ?? porClave.get(k(nombre));
  const rgd = (nombre: string) => buscar(nombre)?.rgd ?? '';
  const uno = (n: string) => {
    const r = rgd(n);
    return `${limpiarToro(n)} (${r ? 'RGD ' + r : 'sin RGD'})`;
  };
  return {
    rgd,
    nombre: (n) => (n.trim() ? n.split(' / ').map((p) => buscar(p)?.nombre ?? limpiarToro(p)).join(' / ') : ''),
    toro: buscar,
    texto: (nombre) => (nombre.trim() ? nombre.split(' / ').map(uno).join(' / ') : ''),
  };
}

/** El toro del catálogo por su nombre (como lo escribe el inventario), para anotarle el RGD. */
export function buscarToro(toros: Toro[], nombre: string): Toro | undefined {
  const n = nombre.trim();
  if (!n) return undefined;
  return toros.find((t) => t.clave === toroKey(n)) ?? toros.find((t) => k(t.nombre) === k(n))
    ?? toros.find((t) => (t.escritoComo ?? []).some((o) => toroKey(o) === toroKey(n) || k(o) === k(n)));
}

/**
 * El toro del catálogo que se quiso escribir (27/11/2026): el mismo, o si no hay, el único cuyo nombre empieza con lo
 * escrito («JAMBU» → «Jambu FIV da Garoupa»). Para proponerlo al corregir; nunca se usa solo.
 */
export function toroParecido(toros: Toro[], nombre: string): Toro | undefined {
  const exacto = buscarToro(toros, nombre);
  if (exacto) return exacto;
  const kw = (x: string) => limpiarToro(x).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/[^A-Z0-9Ñ]+/g, ' ').trim();
  const n = kw(nombre);
  if (n.length < 3) return undefined;
  const c = toros.filter((t) => [t.nombre, ...(t.escritoComo ?? [])].some((o) => kw(o).startsWith(n + ' ')));
  return c.length === 1 ? c[0] : undefined;
}

/**
 * ¿Es un chip (o un número de identificación) y no el nombre de un toro? Pasa cuando el bastón lee un chip con el cursor
 * en la casilla del toro (08/11/2026: apareció en el catálogo un «toro» que era el chip de una vaca).
 */
export const pareceChip = (x: string) => /^\d{8,}$/.test(x.replace(/[\s.-]/g, ''));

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

/** «Coromandel (RGD REI-41)» o «Coromandel (sin RGD)» (como se elige en la lista de la manga) → «Coromandel». */
export const nombreToroLimpio = limpiarToro;

/**
 * Toros escritos en la manga que todavía no están en el catálogo (pedido del 01/11/2026): se agregan solos a
 * REPRODUCCIÓN › Toros, sin RGD. No se repiten por mayúsculas, acentos, espacios ni alias (`toroKey`); «A / B» son dos.
 */
export function torosNuevos(toros: Toro[], textos: string[], equipo: { cabanaId: string; dispositivoId: string }, cuando: string, nuevoId: () => string, origen = ''): Record<string, string | number | null>[] {
  const out: Record<string, string | number | null>[] = [];
  const vistos = new Set<string>();
  for (const t of textos) {
    for (const parte of (t ?? '').split(' / ')) {
      const nombre = nombreToroLimpio(parte).replace(/\s+/g, ' ');
      const sinAcento = nombre.normalize('NFD').replace(/[̀-ͯ]/g, '');
      const clave = toroKey(sinAcento);
      if (clave.length < 2 || /^(SIN|NINGUNO|NO|NA)$/.test(clave) || pareceChip(nombre) || vistos.has(clave)) continue;
      vistos.add(clave);
      if (buscarToro(toros, nombre) || buscarToro(toros, sinAcento)) continue;
      out.push({ id: nuevoId(), cabana_id: equipo.cabanaId, clave, nombre, escrito_como: JSON.stringify([nombre]), veces: 0, rgd: null, tipo: 'semen', creado_en: cuando, creado_por: '', dispositivo_id: equipo.dispositivoId, anulado: 0, ...(origen ? { origen } : {}) });
    }
  }
  return out;
}
