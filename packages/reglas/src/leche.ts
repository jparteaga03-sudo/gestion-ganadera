// PRODUCCIÓN LECHERA: reglas puras. La hoja LECHERÍA del Excel tiene una fila por vaca y, por cada control, cuatro
// columnas: «ESTADO dd/mm/aa», «PESAJE dd/mm/aa AM», «PESAJE dd/mm/aa PM» y «PRODUCCIÓN TOTAL/DIA dd/mm/aa». Se
// reconocen por el título (nunca por la posición) y la fecha sale del título, siempre día/mes (el Excel guardó una como
// 9 de noviembre cuando era el 11 de septiembre). El cuadro resumen de la derecha no se lee: la app lo calcula.
import type { EventoTrabajo } from './pesajes.ts';
import { normTitulo } from './columnas.ts';
import type { Celda, Fecha, Hoja, Libro } from './texto.ts';
import { esFechaCelda, fechaDeTitulo, fmt, s } from './texto.ts';

export const ESTADO_PRODUCCION = 'En producción';
export const ESTADO_SECA = 'Seca';

export interface ControlLeido {
  fecha: Fecha;
  colEstado: number | null;
  colAm: number | null;
  colPm: number | null;
  colTotal: number | null;
}

export interface ValorLeche {
  fecha: Fecha;
  estado: string;
  am: number | null;
  pm: number | null;
  total: number | null;
}

export interface FilaLeche {
  fila: number;
  chip: string;
  lomo: string;
  raza: string;
  valores: ValorLeche[];
}

export interface PlanillaLeche {
  hoja: string;
  controles: ControlLeido[];
  filas: FilaLeche[];
  /** Celdas con texto donde iba un número («7.2»): se leyeron igual. */
  textosComoNumero: number;
}

const N = (v: Celda) => normTitulo(v);

/** Litros escritos como número o como texto («7.2», «7,2»); vacío = null. */
export function litros(v: Celda): number | null {
  if (typeof v === 'number') return Number.isFinite(v) ? Math.round(v * 100) / 100 : null;
  const t = s(v).replace(',', '.');
  if (!t || t === '-' || t === '--') return null;
  const n = Number(t);
  return Number.isFinite(n) ? Math.round(n * 100) / 100 : null;
}

export function estadoLeche(v: Celda): string {
  const t = N(v).replace(/\s/g, '');
  if (!t) return '';
  if (t.startsWith('ENPRODUC') || t.startsWith('PRODUC') || t === 'ORDENO' || t === 'ORDENA') return ESTADO_PRODUCCION;
  if (t.startsWith('SECA') || t.startsWith('SECO')) return ESTADO_SECA;
  return s(v);
}

/** Fecha del título (día/mes); si el título no la tiene, la celda de fecha de Excel no sirve: se ignora. */
const fechaTitulo = (v: Celda): Fecha | null => (esFechaCelda(v) ? null : fechaDeTitulo(s(v).replace(/\s+/g, ' ')));

export function leerPlanillaLeche(libro: Libro): PlanillaLeche | null {
  for (const [nombre, hoja] of Object.entries(libro)) {
    if (!N(nombre).includes('LECHER')) continue;
    const r = leerHoja(nombre, hoja);
    if (r) return r;
  }
  return null;
}

function leerHoja(nombre: string, h: Hoja): PlanillaLeche | null {
  let fT = -1;
  for (let i = 0; i < Math.min(12, h.length); i++) {
    const t = (h[i] ?? []).map(N);
    if (t.some((x) => x.includes('CHIP') || x === 'EID') && t.some((x) => x.startsWith('PESAJE'))) { fT = i; break; }
  }
  if (fT < 0) return null;
  const tit = (h[fT] ?? []).map(N);
  const busca = (pred: (t: string) => boolean) => tit.findIndex(pred);
  const cChip = busca((t) => t.includes('CHIP') || t === 'EID');
  const cLomo = busca((t) => t.startsWith('LOMO') || t === 'LID' || t.includes('ARETE'));
  const cRaza = busca((t) => t === 'RAZA');
  const porFecha = new Map<Fecha, ControlLeido>();
  const ctl = (f: Fecha) => {
    let c = porFecha.get(f);
    if (!c) { c = { fecha: f, colEstado: null, colAm: null, colPm: null, colTotal: null }; porFecha.set(f, c); }
    return c;
  };
  (h[fT] ?? []).forEach((v, i) => {
    const t = tit[i];
    if (!t) return;
    const f = fechaTitulo(v);
    if (!f) return;
    if (t.startsWith('ESTADO')) ctl(f).colEstado = i;
    else if (t.startsWith('PESAJE') && /\bAM\b/.test(t)) ctl(f).colAm = i;
    else if (t.startsWith('PESAJE') && /\bPM\b/.test(t)) ctl(f).colPm = i;
    else if (t.startsWith('PRODUCCION TOTAL')) ctl(f).colTotal = i;
  });
  const controles = [...porFecha.values()].filter((c) => c.colAm !== null || c.colPm !== null || c.colTotal !== null).sort((a, b) => a.fecha.localeCompare(b.fecha));
  if (!controles.length) return null;
  let textos = 0;
  const leer = (fila: Celda[], c: number | null) => {
    if (c === null) return null;
    const v = fila[c];
    if (typeof v === 'string' && v.trim() && litros(v) !== null) textos++;
    return litros(v);
  };
  const filas: FilaLeche[] = [];
  for (let i = fT + 1; i < h.length; i++) {
    const r = h[i] ?? [];
    const chip = cChip >= 0 ? s(r[cChip]) : '';
    const lomo = cLomo >= 0 ? s(r[cLomo]) : '';
    if (!chip && !lomo) continue;
    const valores: ValorLeche[] = [];
    for (const c of controles) {
      const am = leer(r, c.colAm);
      const pm = leer(r, c.colPm);
      let total = leer(r, c.colTotal);
      if (total === null && (am !== null || pm !== null)) total = Math.round(((am ?? 0) + (pm ?? 0)) * 100) / 100;
      let estado = c.colEstado !== null ? estadoLeche(r[c.colEstado]) : '';
      if (!estado && total !== null) estado = total > 0 ? ESTADO_PRODUCCION : ESTADO_SECA;
      if (!estado && am === null && pm === null && total === null) continue;
      valores.push({ fecha: c.fecha, estado, am, pm, total });
    }
    filas.push({ fila: i + 1, chip, lomo: lomo === '--' ? '' : lomo, raza: cRaza >= 0 ? s(r[cRaza]) : '', valores });
  }
  return { hoja: nombre, controles, filas, textosComoNumero: textos };
}

export interface AnimalLeche {
  id: string;
  eid: string;
  eid4: string;
  lomo: string;
  sexo: string;
  estado: string;
}

export interface FilaEnlazada extends FilaLeche {
  animalId: string | null;
  /** Cómo se encontró: «chip», «lomo», «últimos 4 del chip» o vacío. */
  como: string;
}

/**
 * Enlaza cada vaca de la hoja: por chip de 15 números; si el chip está mal copiado (14 números: le falta uno), por el
 * lomo; y si no, por los últimos 4 números entre las hembras (solo si hay una).
 */
export function enlazarLeche(filas: FilaLeche[], animales: AnimalLeche[]): FilaEnlazada[] {
  const porEid = new Map<string, AnimalLeche>();
  const porLomo = new Map<string, AnimalLeche[]>();
  const porUlt4 = new Map<string, AnimalLeche[]>();
  for (const a of animales) {
    const e = a.eid.replace(/\D/g, '');
    if (e.length === 15) porEid.set(e, a);
    const u = e.length === 15 ? e.slice(-4) : a.eid4;
    if (u && a.sexo !== 'Macho') porUlt4.set(u, [...(porUlt4.get(u) ?? []), a]);
    if (a.lomo) porLomo.set(a.lomo.trim().toUpperCase(), [...(porLomo.get(a.lomo.trim().toUpperCase()) ?? []), a]);
  }
  const una = (l: AnimalLeche[] | undefined) => {
    if (!l?.length) return null;
    if (l.length === 1) return l[0];
    const act = l.filter((a) => a.estado === 'Activo');
    return act.length === 1 ? act[0] : null;
  };
  return filas.map((f) => {
    const e = f.chip.replace(/\D/g, '');
    let a: AnimalLeche | null = e.length === 15 ? porEid.get(e) ?? null : null;
    let como = a ? 'chip' : '';
    if (!a && f.lomo) { a = una(porLomo.get(f.lomo.trim().toUpperCase())); if (a) como = 'lomo'; }
    if (!a && e.length >= 4) { a = una(porUlt4.get(e.slice(-4))); if (a) como = 'últimos 4 del chip'; }
    return { ...f, animalId: a?.id ?? null, como };
  });
}

export const trabajoControl = (fecha: Fecha) => `Control lechero · ${fmt(fecha)}`;

/** Cada control de cada vaca enlazada → un evento «leche» (litros del día; mañana y tarde en `datos`). */
export function eventosDeLeche(p: PlanillaLeche, enlazadas: FilaEnlazada[]): EventoTrabajo[] {
  const evs: EventoTrabajo[] = [];
  for (const f of enlazadas) {
    if (!f.animalId) continue;
    for (const v of f.valores) {
      evs.push({
        animal: f.animalId, fecha: v.fecha, fechaAprox: false, tipo: 'leche', trabajo: trabajoControl(v.fecha),
        valor: v.total, texto: v.estado, nota: '', resultado: '',
        origen: `Leche · Excel · ${p.hoja} · fila ${f.fila}`, datos: { am: v.am, pm: v.pm },
      });
    }
  }
  return evs;
}

export interface EventoLeche {
  animalId: string;
  fecha: string | null;
  valor: number | null;
  texto: string;
  datos?: Record<string, unknown> | null;
}

export interface ResumenControl {
  fecha: Fecha;
  enProduccion: number;
  secas: number;
  totalAm: number;
  totalPm: number;
  total: number;
  promedioAm: number | null;
  promedioPm: number | null;
  promedio: number | null;
  /** Como en tu cuadro: menos de 2, menos de 5, 5 o más, 8 o más, 10 o más, 12 o más (litros por día). */
  rangos: { menos2: number; menos5: number; desde5: number; desde8: number; desde10: number; desde12: number };
}

const red = (n: number) => Math.round(n * 100) / 100;
const numDe = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : 0);

/** Resumen de cada control (fecha): solo cuentan las vacas en producción. La última lectura de una vaca ese día vale. */
export function resumirControles(evs: EventoLeche[]): ResumenControl[] {
  const porFecha = new Map<string, Map<string, EventoLeche>>();
  for (const e of evs) {
    if (!e.fecha) continue;
    const m = porFecha.get(e.fecha) ?? new Map<string, EventoLeche>();
    m.set(e.animalId, e);
    porFecha.set(e.fecha, m);
  }
  return [...porFecha.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([fecha, m]) => {
    const prod = [...m.values()].filter((e) => e.texto === ESTADO_PRODUCCION);
    const am = prod.reduce((x, e) => x + numDe(e.datos?.am), 0);
    const pm = prod.reduce((x, e) => x + numDe(e.datos?.pm), 0);
    const tot = prod.reduce((x, e) => x + (e.valor ?? 0), 0);
    const n = prod.length;
    const v = prod.map((e) => e.valor ?? 0);
    return {
      fecha, enProduccion: n, secas: [...m.values()].filter((e) => e.texto === ESTADO_SECA).length,
      totalAm: red(am), totalPm: red(pm), total: red(tot),
      promedioAm: n ? red(am / n) : null, promedioPm: n ? red(pm / n) : null, promedio: n ? red(tot / n) : null,
      rangos: {
        menos2: v.filter((x) => x < 2).length, menos5: v.filter((x) => x < 5).length, desde5: v.filter((x) => x >= 5).length,
        desde8: v.filter((x) => x >= 8).length, desde10: v.filter((x) => x >= 10).length, desde12: v.filter((x) => x >= 12).length,
      },
    };
  });
}

/** Rangos sin superponerse, para la gráfica de barras. */
export function rangosExclusivos(litrosPorVaca: number[]): { etiqueta: string; valor: number }[] {
  const b = [[0, 2, '< 2 L'], [2, 5, '2 a 5'], [5, 8, '5 a 8'], [8, 10, '8 a 10'], [10, 12, '10 a 12'], [12, Infinity, '12 o más']] as const;
  return b.map(([lo, hi, etiqueta]) => ({ etiqueta, valor: litrosPorVaca.filter((x) => x >= lo && x < hi).length }));
}

/** Estadística de una vaca: su último control, su promedio en producción y su máximo. */
export function estadisticaVaca(evs: EventoLeche[]): { ultimo: EventoLeche | null; promedio: number | null; maximo: number | null; controles: number } {
  const l = evs.filter((e) => e.fecha).sort((a, b) => a.fecha!.localeCompare(b.fecha!));
  const prod = l.filter((e) => e.texto === ESTADO_PRODUCCION && e.valor !== null);
  return {
    ultimo: l[l.length - 1] ?? null,
    promedio: prod.length ? red(prod.reduce((x, e) => x + e.valor!, 0) / prod.length) : null,
    maximo: prod.length ? Math.max(...prod.map((e) => e.valor!)) : null,
    controles: l.length,
  };
}
