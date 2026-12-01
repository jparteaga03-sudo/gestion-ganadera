// Raza esperada del ternero de cada servicio (pedido del 01/12/2026): la raza del toro (catálogo) × la raza de la madre
// genética (en FIV la donante, de tu hato o de otra cabaña; nunca la receptora). Se calcula para cada inseminación,
// transferencia y monta y queda en `razaEsperada` (la usan Partos pendientes, Cumplimiento, Registrar parto y la CDS FIV).
// Si falta la raza de alguno o el nombre de la cruza: «Por definir», con lo que falta, y se pide completarlo.
import { claveRegistro } from '../../packages/reglas/src/familia.ts';
import { limpiarToro } from '../../packages/reglas/src/importador.ts';
import { sinSexado } from '../../packages/reglas/src/acasalamientos.ts';
import { RAZA_POR_DEFINIR, claveCruza, leerCruzas, normRaza, razaDeCria, textoFalta } from '../../packages/reglas/src/razaCria.ts';
import type { Cruzas } from '../../packages/reglas/src/razaCria.ts';
import type { Datos } from '../App.tsx';
import * as api from './api.ts';
import { ahoraLocal, nuevoId } from './convertir.ts';
import type { Animal, EventoRepro, Info, Toro } from './tipos.ts';
import { buscarToro } from './toros.ts';

export const cruzasDe = (info: Info | null | undefined): Cruzas => leerCruzas(info?.cruzasRaza);

/** La raza del toro anotada en el catálogo ('' si no está o no la tiene). «A / B» solo si los dos son de la misma raza. */
export function razaDelToro(toros: Toro[], nombre: string): string {
  const partes = limpiarToro(nombre).split(/\s*\/\s*/).map((x) => x.trim()).filter(Boolean);
  if (!partes.length) return '';
  // «DORITOS SEX» es el toro DORITOS con semen sexado
  const razas = partes.map((p) => normRaza((buscarToro(toros, p) ?? buscarToro(toros, sinSexado(p)))?.raza));
  return razas.every((r) => r && r === razas[0]) ? razas[0] : '';
}

/** Raza de una donante de otra cabaña, guardada junto a los nombres de las cruzas. */
export const claveDonanteExt = (registro: string) => 'donante|' + claveRegistro(registro.trim());

export interface FaltaRaza {
  tipo: 'padre' | 'madre' | 'cruza';
  /** Toro, donante o animal (madre) al que le falta la raza, o la clave de la cruza («Nelore|Gyr»). */
  clave: string;
  texto: string;
  /** Para completar: el toro, la donante de otra cabaña o la madre del hato; la cruza (padre y madre). */
  toro?: string;
  donante?: string;
  madreId?: string;
  padre?: string;
  madre?: string;
}

const SERVICIOS = new Set(['inseminacion', 'transferencia', 'monta']);

/** Los servicios con su raza esperada calculada (y `datos.faltaRaza` con lo que falta). */
export function conRazaEsperada(eventos: EventoRepro[], animales: Animal[], toros: Toro[], cruzas: Cruzas): EventoRepro[] {
  const porId = new Map(animales.map((a) => [a.id, a]));
  const porReg = new Map<string, Animal>();
  for (const a of animales) for (const r of [a.rgn, a.rgd, a.la, a.areteA]) if (r) porReg.set(claveRegistro(r), a);
  return eventos.map((e) => {
    if (!SERVICIOS.has(e.tipo) || e.datos?.sinServicio || e.datos?.desdePalpacion) return e;
    const toro = limpiarToro(e.toro);
    let madre = '', madreTxt = '', madreId = '', donanteExt = '';
    if (e.tipo === 'transferencia') {
      const don = (e.donanteId ? porId.get(e.donanteId) : undefined) ?? (e.donante.trim() ? porReg.get(claveRegistro(e.donante.trim())) : undefined);
      if (don) { madre = don.raza; madreTxt = don.rgd || don.la || don.rgn || don.eid.slice(-4); madreId = don.id; }
      else { madre = String(e.datos?.razaDonante ?? '') || cruzas[claveDonanteExt(e.donante)] || ''; madreTxt = e.donante.trim(); donanteExt = e.donante.trim(); }
    } else {
      const a = porId.get(e.animalId);
      madre = a?.raza ?? ''; madreTxt = a ? a.rgd || a.la || a.rgn || '…' + a.eid.slice(-4) : ''; madreId = a?.id ?? '';
    }
    const rc = razaDeCria(razaDelToro(toros, toro), madre, cruzas);
    if (rc.raza) return rc.raza === e.razaEsperada ? e : { ...e, razaEsperada: rc.raza };
    // embrión de una donante de otra cabaña sin raza: vale la raza del embrión que se anotó (tu Excel o la corrección)
    if (rc.falta === 'madre' && donanteExt && normRaza(e.razaEsperada) && e.razaEsperada !== RAZA_POR_DEFINIR) return e;
    const f: FaltaRaza = rc.falta === 'padre' ? { tipo: 'padre', clave: toro.toUpperCase(), texto: textoFalta(rc, toro, madreTxt), toro }
      : rc.falta === 'madre' ? { tipo: 'madre', clave: donanteExt ? 'ext|' + donanteExt.toUpperCase() : madreId, texto: textoFalta(rc, toro, madreTxt || 'sin identificar'), ...(donanteExt ? { donante: donanteExt } : { madreId }) }
        : { tipo: 'cruza', clave: claveCruza(rc.padre, rc.madre), texto: textoFalta(rc, toro, madreTxt), padre: rc.padre, madre: rc.madre };
    return { ...e, razaEsperada: RAZA_POR_DEFINIR, datos: { ...e.datos, faltaRaza: JSON.stringify(f) } };
  });
}

/** Lo que falta para saber la raza de los terneros por nacer (servicios de los últimos 320 días), sin repetir. */
export function faltasRaza(eventos: EventoRepro[], hoy: string): (FaltaRaza & { servicios: number })[] {
  const desde = new Date(Date.parse(hoy) - 320 * 864e5).toISOString().slice(0, 10);
  const m = new Map<string, FaltaRaza & { servicios: number }>();
  for (const e of eventos) {
    if (!e.datos?.faltaRaza || !e.fecha || e.fecha < desde) continue;
    let f: FaltaRaza;
    try { f = JSON.parse(String(e.datos.faltaRaza)); } catch { continue; }
    const k = f.tipo + '|' + f.clave;
    const x = m.get(k);
    if (x) x.servicios++; else m.set(k, { ...f, servicios: 1 });
  }
  return [...m.values()].sort((a, b) => b.servicios - a.servicios);
}

const equipoDe = (d: Pick<Datos, 'info'>) => ({ cabanaId: d.info?.cabanaId ?? 'el-reino', dispositivoId: d.info?.dispositivoId ?? '' });

/** Anota la raza de un toro en el catálogo (si no está, lo agrega con su raza). */
export async function guardarRazaToro(datos: Pick<Datos, 'toros' | 'info'>, nombre: string, raza: string, origen = 'Raza anotada para la raza del ternero'): Promise<void> {
  const cuando = ahoraLocal();
  const vivos = datos.toros.filter((x) => !x.quitado);
  const t = buscarToro(vivos, limpiarToro(nombre)) ?? buscarToro(vivos, sinSexado(limpiarToro(nombre)));
  if (t) { await api.guardarToros({ cuando, usuario: '', cambios: [{ id: t.id, raza }] } as never); return; }
  const eq = equipoDe(datos);
  const n = sinSexado(limpiarToro(nombre)).trim();
  await api.guardarToros({ cuando, usuario: '', cambios: [], nuevos: [{ id: nuevoId(), cabana_id: eq.cabanaId, clave: n.toUpperCase().replace(/[^A-Z0-9Ñ]/g, ''), nombre: n, escrito_como: JSON.stringify([n]), veces: 0, rgd: null, raza, tipo: 'semen', origen, creado_en: cuando, creado_por: '', dispositivo_id: eq.dispositivoId, anulado: 0 }] } as never);
}

/** Guarda el nombre que el dueño le da a una cruza (padre × madre). */
export async function guardarCruza(datos: Pick<Datos, 'info'>, clave: string, nombre: string): Promise<void> {
  const c = { ...cruzasDe(datos.info), [clave]: nombre.trim() };
  await api.guardarTrabajos({ cuando: ahoraLocal(), usuario: '', importacion_id: '', eventos: [], anular_origen: '', accion: 'cruzas_raza', cruzas_raza: JSON.stringify(c) } as never);
}

/** RAZAS para elegir la raza de un toro o una donante. */
export const RAZAS_ELEGIR = ['Nelore', 'Gyr', 'Holstein', 'Girolando', 'Brahman', 'Angus', 'Criolla'];
