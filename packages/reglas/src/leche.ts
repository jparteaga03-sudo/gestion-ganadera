// PRODUCCIÓN LECHERA: reglas puras. La hoja LECHERÍA del Excel tiene una fila por vaca y, por cada control, cuatro
// columnas: «ESTADO dd/mm/aa», «PESAJE dd/mm/aa AM», «PESAJE dd/mm/aa PM» y «PRODUCCIÓN TOTAL/DIA dd/mm/aa». Se
// reconocen por el título (nunca por la posición) y la fecha sale del título, siempre día/mes (el Excel guardó una como
// 9 de noviembre cuando era el 11 de septiembre). El cuadro resumen de la derecha no se lee: la app lo calcula.
import type { EventoTrabajo } from './pesajes.ts';
import { normTitulo } from './columnas.ts';
import type { Celda, Fecha, Hoja, Libro } from './texto.ts';
import { diasEntre, esFechaCelda, fechaDeTitulo, fmt, s, sumarDias } from './texto.ts';
import { estaPrenada } from './alertas.ts';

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
  /** Raza: un enlace débil (lomo o últimos 4) nunca va a una raza de carne (Nelore…). */
  raza?: string;
}

export interface FilaEnlazada extends FilaLeche {
  animalId: string | null;
  /** Cómo se encontró: «chip», «chip con un número de menos», «lomo», «últimos 4 del chip» o vacío. */
  como: string;
}

/** Razas de carne: no están en lechería (si una vaca de lechería aparece así, hay un error de chip o de raza). */
const RAZAS_CARNE = /nelore|brahm|guzer|tabapu|indubra|angus|brangus|hereford|senepol|bonsmara/i;
export const esRazaDeCarne = (raza: string | undefined | null) => !!raza && RAZAS_CARNE.test(raza);
/** ¿Raza dudosa en un control lechero? (Nelore u otra de carne). */
export const razaDudosaLeche = (raza: string | undefined | null) => esRazaDeCarne(raza);

/** Los chips de 14 números que salen de este (de 15) quitando un número (el Excel lo copió con uno de menos). */
function sinUnNumero(e: string): Set<string> {
  const r = new Set<string>();
  for (let i = 0; i < e.length; i++) r.add(e.slice(0, i) + e.slice(i + 1));
  return r;
}

/**
 * Enlaza cada vaca de la hoja: por chip de 15 números; si el chip tiene 14 (le falta un número), con el único chip del
 * hato que queda igual al quitarle un número; si no, por el lomo y, al final, por los últimos 4 números entre las
 * hembras (solo si hay una). Los enlaces débiles (lomo, últimos 4) nunca van a una raza de carne (Nelore…) ni a un
 * macho: con los datos del 25/10/2026, el lomo 573 llevaba a una Nelore cuando el chip era de una Girolando.
 */
export function enlazarLeche(filas: FilaLeche[], animales: AnimalLeche[]): FilaEnlazada[] {
  const porEid = new Map<string, AnimalLeche>();
  const porMenos1 = new Map<string, AnimalLeche[]>();
  const porLomo = new Map<string, AnimalLeche[]>();
  const porUlt4 = new Map<string, AnimalLeche[]>();
  const debil = (a: AnimalLeche) => a.sexo !== 'Macho' && !esRazaDeCarne(a.raza);
  for (const a of animales) {
    const e = a.eid.replace(/\D/g, '');
    if (e.length === 15) {
      porEid.set(e, a);
      if (a.sexo !== 'Macho') for (const k of sinUnNumero(e)) porMenos1.set(k, [...(porMenos1.get(k) ?? []), a]);
    }
    const u = e.length === 15 ? e.slice(-4) : a.eid4;
    if (u && debil(a)) porUlt4.set(u, [...(porUlt4.get(u) ?? []), a]);
    if (a.lomo && debil(a)) porLomo.set(a.lomo.trim().toUpperCase(), [...(porLomo.get(a.lomo.trim().toUpperCase()) ?? []), a]);
  }
  const una = (l: AnimalLeche[] | undefined) => {
    if (!l?.length) return null;
    const unicos = [...new Map(l.map((a) => [a.id, a])).values()];
    if (unicos.length === 1) return unicos[0];
    const act = unicos.filter((a) => a.estado === 'Activo');
    if (act.length === 1) return act[0];
    const lech = (act.length ? act : unicos).filter((a) => !esRazaDeCarne(a.raza));
    return lech.length === 1 ? lech[0] : null;
  };
  return filas.map((f) => {
    const e = f.chip.replace(/\D/g, '');
    let a: AnimalLeche | null = e.length === 15 ? porEid.get(e) ?? null : null;
    let como = a ? 'chip' : '';
    if (!a && e.length === 14) { a = una(porMenos1.get(e)); if (a) como = 'chip con un número de menos'; }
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
        origen: `Leche · Excel · ${p.hoja} · Fila ${f.fila}`, datos: { am: v.am, pm: v.pm },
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

// ── Lactancia: días en leche, vacas en producción y secas, pico productivo y días abiertos (v0.9) ──────────────────────

/**
 * Pico productivo: entre estos días en leche (o cuando el último control es el máximo de su lactancia). Decisión del
 * 25/10/2026: el pico es a los 90 días; se usa el rango de 75 a 105 días en leche.
 */
export const PICO_DESDE = 75;
export const PICO_HASTA = 105;
/** Días abiertos: con más de estos días desde el parto y sin servicio ni preñez después, salta la alerta. */
export const LIMITE_ABIERTOS = 90;
/** Gestación para estimar el parto probable cuando solo se sabe la fecha de servicio. */
const GESTACION = 290;
const TIPOS_SERVICIO = new Set(['inseminacion', 'transferencia', 'monta']);

/** El parto más reciente hasta `hasta` (incluido) entre las fechas conocidas (hijos, NACIMIENTOS, partos). */
export function ultimoPartoHasta(fechas: (Fecha | null | undefined)[], hasta: Fecha): Fecha | null {
  let u: Fecha | null = null;
  for (const f of fechas) if (f && f <= hasta && (!u || f > u)) u = f;
  return u;
}

/** Días en leche: días desde el último parto hasta `fecha` (null si no se sabe el parto o es posterior). */
export function diasEnLeche(parto: Fecha | null, fecha: Fecha): number | null {
  return parto && parto <= fecha ? diasEntre(parto, fecha) : null;
}

export interface ContextoVaca {
  /** Fechas de parto conocidas (nacimiento de sus hijos, partos registrados en NACIMIENTOS). */
  partos: (Fecha | null | undefined)[];
  /** Su hoja de vida reproductiva: servicios (inseminación, transferencia, monta) y diagnósticos. */
  repro: { fecha: Fecha | null; tipo: string; resultado?: string }[];
  fechaServicio: Fecha | null;
  partoProbable: Fecha | null;
  estadoRepro: string;
  /** v0.9.21: secados (trabajo aislado, «Secar ahora») y correcciones a mano del estado productivo. */
  cambios?: { fecha: Fecha; estado: 'produccion' | 'seca' }[];
}

/** produccion: su último control fue «En producción»; parida: parió después de su último control (aún sin control). */
export type EstadoLactancia = 'produccion' | 'seca' | 'parida' | 'sin control';

export interface VacaEnLeche {
  estado: EstadoLactancia;
  ultimo: EventoLeche | null;
  parto: Fecha | null;
  /** Días en leche a la fecha de referencia (solo en producción o recién parida). */
  del: number | null;
  /** Días en leche el día de su último control. */
  delControl: number | null;
  /** Controles en producción de la lactancia actual (desde el parto, sin una «Seca» de por medio). */
  lactancia: EventoLeche[];
  maximoLactancia: number | null;
  promedioLactancia: number | null;
  /** «dias»: está entre PICO_DESDE y PICO_HASTA días en leche; «maximo»: su último control es el máximo de la lactancia. */
  pico: 'dias' | 'maximo' | null;
  /** Primer servicio (o preñez) después del parto. */
  servicio: Fecha | null;
  diasAbiertos: number | null;
  abiertaMas90: boolean;
  partoProbable: Fecha | null;
  diasAlParto: number | null;
  /** Seca: el primer control de la racha de «Seca» actual. */
  secaDesde: Fecha | null;
}

/** El estado de lactancia de una vaca a la fecha `ref`, con sus controles (solo cuentan los de hasta `ref`). */
export function vacaEnLeche(evs: EventoLeche[], ctx: ContextoVaca, ref: Fecha): VacaEnLeche {
  const l = evs.filter((e) => e.fecha && e.fecha <= ref).sort((a, b) => a.fecha!.localeCompare(b.fecha!));
  const ultimo = l[l.length - 1] ?? null;
  const parto = ultimoPartoHasta(ctx.partos, ref);
  let estado: EstadoLactancia = !ultimo ? (parto ? 'parida' : 'sin control') : parto && parto > ultimo.fecha! ? 'parida' : ultimo.texto === ESTADO_PRODUCCION ? 'produccion' : 'seca';
  // v0.9.21: un secado o una corrección a mano después del último control (y del parto) manda
  const cambio = (ctx.cambios ?? []).filter((c) => c.fecha <= ref).sort((a, b) => a.fecha.localeCompare(b.fecha)).pop();
  const cambioManda = !!cambio && (!ultimo || cambio.fecha >= ultimo.fecha!) && (!parto || cambio.fecha >= parto);
  if (cambioManda) estado = cambio!.estado === 'seca' ? 'seca' : ultimo || parto ? 'produccion' : 'sin control';
  const lact: EventoLeche[] = [];
  if (estado === 'produccion') {
    for (let i = l.length - 1; i >= 0; i--) {
      const e = l[i];
      if (e.texto !== ESTADO_PRODUCCION || (parto && e.fecha! < parto)) break;
      lact.unshift(e);
    }
  }
  const valores = lact.map((e) => e.valor ?? 0);
  const maximo = valores.length ? Math.max(...valores) : null;
  const ordeno = estado === 'produccion' || estado === 'parida';
  const del = ordeno ? diasEnLeche(parto, ref) : null;
  let pico: VacaEnLeche['pico'] = null;
  if (estado === 'produccion') {
    if (del !== null && del >= PICO_DESDE && del <= PICO_HASTA) pico = 'dias';
    else if (lact.length >= 2 && (ultimo!.valor ?? 0) > 0 && valores.slice(0, -1).every((v) => v < (ultimo!.valor ?? 0))) pico = 'maximo';
  }
  // servicio o preñez después del parto
  const cand: (Fecha | null | undefined)[] = [];
  if (parto) {
    for (const r of ctx.repro) if (TIPOS_SERVICIO.has(r.tipo) || (r.tipo === 'diagnostico' && /preñ/i.test(r.resultado ?? ''))) cand.push(r.fecha);
    cand.push(ctx.fechaServicio);
    if (estaPrenada(ctx.estadoRepro) && ctx.partoProbable) cand.push(sumarDias(ctx.partoProbable, -GESTACION));
  }
  const servicio = cand.filter((f): f is Fecha => !!f && !!parto && f > parto && f <= ref).sort()[0] ?? null;
  const diasAbiertos = parto && ordeno ? diasEntre(parto, servicio ?? ref) : null;
  let pp = ctx.partoProbable ?? (ctx.fechaServicio && estaPrenada(ctx.estadoRepro) ? sumarDias(ctx.fechaServicio, GESTACION) : null);
  if (pp && parto && pp <= parto) pp = null; // es el parto que ya tuvo
  let secaDesde: Fecha | null = null;
  if (estado === 'seca') for (let i = l.length - 1; i >= 0 && l[i].texto !== ESTADO_PRODUCCION; i--) secaDesde = l[i].fecha;
  if (estado === 'seca' && cambioManda) secaDesde = cambio!.fecha;
  return {
    estado, ultimo, parto, del, delControl: ultimo && parto ? diasEnLeche(parto, ultimo.fecha!) : null,
    lactancia: lact, maximoLactancia: maximo, promedioLactancia: valores.length ? red(valores.reduce((a, b) => a + b, 0) / valores.length) : null,
    pico, servicio, diasAbiertos, abiertaMas90: ordeno && !!parto && !servicio && diasEntre(parto, ref) > LIMITE_ABIERTOS,
    partoProbable: pp, diasAlParto: pp ? diasEntre(ref, pp) : null, secaDesde,
  };
}

export interface FiltroLeche {
  desde: Fecha | null;
  hasta: Fecha | null;
  /** Trabajos elegidos (vacío = todos): «Control lechero · dd/mm/aaaa» del Excel o el nombre de la jornada de la manga. */
  trabajos: string[];
}

/** Los controles que entran en el filtro (rango de fechas y trabajos). */
export function filtrarLeche<T extends { fecha: string | null; trabajo?: string }>(evs: T[], f: FiltroLeche): T[] {
  const tr = new Set(f.trabajos);
  return evs.filter((e) => e.fecha && (!f.desde || e.fecha >= f.desde) && (!f.hasta || e.fecha <= f.hasta) && (!tr.size || tr.has(e.trabajo ?? '')));
}

/** Fecha a la que se calculan los días en leche: el fin del rango (si es pasado) o hoy. */
export const fechaReferencia = (f: FiltroLeche, hoy: Fecha): Fecha => (f.hasta && f.hasta < hoy ? f.hasta : hoy);

// ── Control lechero del día: secar, control anterior e informe (v0.9.4) ──────────────────────────────────────────────

/** Por debajo de estos litros por día, la manga pregunta si se seca la vaca. */
export const LIMITE_SECAR_LITROS = 6;
/** Se recomienda secar esta cantidad de días antes del parto probable. */
export const DIAS_SECAR_ANTES_PARTO = 60;

/** Total del día cuando se conocen la mañana y la tarde (null si falta alguno). */
export function totalDia(am: number | null | undefined, pm: number | null | undefined): number | null {
  return am === null || am === undefined || pm === null || pm === undefined ? null : red(am + pm);
}

/** ¿Preguntar si se seca? Cuando ya están la mañana y la tarde y suman menos de 6 L. */
export const preguntarSecar = (am: number | null | undefined, pm: number | null | undefined): boolean => {
  const t = totalDia(am, pm);
  return t !== null && t < LIMITE_SECAR_LITROS;
};

/** Secar por la fecha de parto: desde 60 días antes del parto probable (y hasta el parto). */
export function secarPorParto(partoProbable: Fecha | null | undefined, fecha: Fecha): { parto: Fecha; faltan: number } | null {
  if (!partoProbable) return null;
  const faltan = diasEntre(fecha, partoProbable);
  return faltan <= DIAS_SECAR_ANTES_PARTO && faltan >= -30 ? { parto: partoProbable, faltan } : null;
}

/** La fecha del control anterior del hato (el último día con controles antes de `fecha`). */
export function fechaControlAnterior(evs: { fecha: string | null }[], fecha: Fecha): Fecha | null {
  let u: Fecha | null = null;
  for (const e of evs) if (e.fecha && e.fecha < fecha && (!u || e.fecha > u)) u = e.fecha;
  return u;
}

export interface AnteriorVaca {
  fecha: Fecha;
  texto: string;
  am: number | null;
  pm: number | null;
  total: number | null;
}

/** Lo que dio la vaca en el control anterior del hato (null = nuevo ingreso: no estuvo en ese control). */
export function resultadoAnterior(evsVaca: EventoLeche[], fechaAnterior: Fecha | null): AnteriorVaca | null {
  if (!fechaAnterior) return null;
  const e = [...evsVaca].reverse().find((x) => x.fecha === fechaAnterior);
  if (!e) return null;
  return { fecha: fechaAnterior, texto: e.texto, am: numO(e.datos?.am), pm: numO(e.datos?.pm), total: e.valor };
}
const numO = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null);

export interface FilaInforme {
  animalId: string;
  texto: string;
  am: number | null;
  pm: number | null;
  total: number | null;
  del: number | null;
  anterior: AnteriorVaca | null;
  /** No estuvo en el control anterior. */
  nuevoIngreso: boolean;
  diferencia: number | null;
  /** Se secó en este control (estaba en producción en el anterior o no estuvo). */
  secadaHoy: boolean;
  /** Litros del día con que se secó (si se ordeñó antes de secarla en la manga). */
  secadaCon: number | null;
  bajoLimite: boolean;
  secarPorParto: { parto: Fecha; faltan: number } | null;
  pico: boolean;
  /** Faltó a un turno: vino solo a la mañana (faltó la «tarde») o solo a la tarde (faltó la «mañana»). */
  faltoTurno: 'mañana' | 'tarde' | null;
}

export interface InformeControl {
  fecha: Fecha;
  fechaAnterior: Fecha | null;
  resumen: ResumenControl | null;
  resumenAnterior: ResumenControl | null;
  controladas: number;
  /** Diferencia de litros totales y del promedio con el control anterior. */
  difTotal: number | null;
  difTotalPct: number | null;
  difPromedio: number | null;
  /** Las vacas en producción en los dos controles: cuántas y sus litros hoy y en el anterior (la comparación justa). */
  mismas: { vacas: number; hoy: number; antes: number; pct: number | null } | null;
  /** Los controles hasta este (los últimos 10, del más viejo al más nuevo): la producción con el paso del tiempo. */
  historia: ResumenControl[];
  /** Turnos: vacas de la mañana y de la tarde y las que faltaron a uno (v0.9.5). */
  turnos: TurnosControl;
  filas: FilaInforme[];
  top: FilaInforme[];
  secadasHoy: FilaInforme[];
  bajoLimite: FilaInforme[];
  aSecarPorParto: FilaInforme[];
  nuevos: FilaInforme[];
  enPico: FilaInforme[];
  rangos: { etiqueta: string; valor: number }[];
  /** Litros promedio por rango de días en leche. */
  porDel: { etiqueta: string; vacas: number; promedio: number | null }[];
}

const RANGOS_DEL: [number, number, string][] = [[0, 30, '0 a 30'], [31, 74, '31 a 74'], [75, 105, '75 a 105 (pico)'], [106, 200, '106 a 200'], [201, 305, '201 a 305'], [306, Infinity, 'más de 305']];

/**
 * El informe de un control (fecha): cada vaca con su resultado, el del control anterior (o «nuevo ingreso»), las secadas
 * hoy, las de menos de 6 L, las que toca secar por su parto, el top de producción y los promedios. `ctx(id)` da su
 * contexto (partos, parto probable) para los días en leche.
 */
export function informeControl(todos: (EventoLeche & { animalId: string })[], fecha: Fecha, ctx: (id: string) => ContextoVaca, top = 10): InformeControl {
  const fechaAnterior = fechaControlAnterior(todos, fecha);
  const porVaca = new Map<string, EventoLeche[]>();
  for (const e of todos) porVaca.set(e.animalId, [...(porVaca.get(e.animalId) ?? []), e]);
  const delDia = new Map<string, EventoLeche>();
  for (const e of todos) if (e.fecha === fecha) delDia.set(e.animalId, e);
  const filas: FilaInforme[] = [...delDia.entries()].map(([id, e]) => {
    const c = ctx(id);
    const prod = e.texto === ESTADO_PRODUCCION;
    const del = prod ? diasEnLeche(ultimoPartoHasta(c.partos, fecha), fecha) : null;
    const ant = resultadoAnterior(porVaca.get(id) ?? [], fechaAnterior);
    const am = numO(e.datos?.am), pm = numO(e.datos?.pm);
    const v = vacaEnLeche((porVaca.get(id) ?? []).filter((x) => x.fecha && x.fecha <= fecha), c, fecha);
    return {
      animalId: id, texto: e.texto, am, pm, total: prod ? e.valor : null, del,
      anterior: ant, nuevoIngreso: !!fechaAnterior && !ant,
      diferencia: prod && ant && ant.texto === ESTADO_PRODUCCION && ant.total !== null && e.valor !== null ? red(e.valor - ant.total) : null,
      secadaHoy: e.texto === ESTADO_SECA && (!ant || ant.texto !== ESTADO_SECA),
      secadaCon: numO(e.datos?.secadaCon),
      // menos de 6 L solo con los dos turnos anotados (una vaca que faltó a un turno no se juzga por la mitad)
      bajoLimite: prod && am !== null && pm !== null && e.valor !== null && e.valor < LIMITE_SECAR_LITROS,
      secarPorParto: prod ? secarPorParto(v.partoProbable, fecha) : null,
      pico: prod && del !== null && del >= PICO_DESDE && del <= PICO_HASTA,
      faltoTurno: e.texto === ESTADO_SECA ? null : am !== null && pm === null ? 'tarde' : am === null && pm !== null ? 'mañana' : null,
    };
  });
  filas.sort((a, b) => (b.total ?? -1) - (a.total ?? -1));
  const res = resumirControles(todos.filter((e) => e.fecha === fecha))[0] ?? null;
  const resAnt = fechaAnterior ? resumirControles(todos.filter((e) => e.fecha === fechaAnterior))[0] ?? null : null;
  const prod = filas.filter((f) => f.texto === ESTADO_PRODUCCION && f.total !== null);
  return {
    fecha, fechaAnterior, resumen: res, resumenAnterior: resAnt, controladas: filas.length,
    historia: resumirControles(todos.filter((e) => e.fecha && e.fecha <= fecha)).sort((a, b) => a.fecha.localeCompare(b.fecha)).slice(-10),
    difTotal: res && resAnt ? red(res.total - resAnt.total) : null,
    difTotalPct: res && resAnt && resAnt.total ? red(((res.total - resAnt.total) * 100) / resAnt.total) : null,
    difPromedio: res?.promedio !== null && res?.promedio !== undefined && resAnt?.promedio !== null && resAnt?.promedio !== undefined ? red(res.promedio - resAnt.promedio) : null,
    turnos: turnosDeEventos([...delDia.values()]),
    mismas: (() => {
      // solo las que hoy tienen los dos turnos (si faltó a uno, comparar la mitad con un día entero no es justo)
      const l = prod.filter((f) => !f.faltoTurno && f.anterior && f.anterior.texto === ESTADO_PRODUCCION && f.anterior.total !== null);
      if (!fechaAnterior || !l.length) return null;
      const hoy = red(l.reduce((x, f) => x + f.total!, 0)), antes = red(l.reduce((x, f) => x + f.anterior!.total!, 0));
      return { vacas: l.length, hoy, antes, pct: antes ? red(((hoy - antes) * 100) / antes) : null };
    })(),
    filas, top: prod.slice(0, top),
    secadasHoy: filas.filter((f) => f.secadaHoy), bajoLimite: filas.filter((f) => f.bajoLimite),
    aSecarPorParto: filas.filter((f) => f.secarPorParto), nuevos: filas.filter((f) => f.nuevoIngreso), enPico: filas.filter((f) => f.pico),
    rangos: rangosExclusivos(prod.map((f) => f.total!)),
    porDel: RANGOS_DEL.map(([lo, hi, etiqueta]) => {
      const l = prod.filter((f) => f.del !== null && f.del >= lo && f.del <= hi);
      return { etiqueta, vacas: l.length, promedio: l.length ? red(l.reduce((x, f) => x + f.total!, 0) / l.length) : null };
    }),
  };
}

// ── Turnos de un control: ¿vinieron las mismas vacas a la mañana y a la tarde? (v0.9.5) ─────────────────────────────

export interface RegistroTurno {
  animalId: string;
  am: number | null;
  pm: number | null;
  /** Marcada «Seca» en este control: cuenta como que vino a los dos turnos. */
  seca: boolean;
}

export interface TurnosControl {
  /** Vacas con litros de la mañana (o secas). */
  manana: number;
  /** Vacas con litros de la tarde (o secas). */
  tarde: number;
  /** Vacas con los dos turnos (o secas). */
  ambos: number;
  secas: number;
  /** Vinieron a la mañana y faltaron a la tarde, con los litros de la mañana. */
  faltoTarde: { animalId: string; litros: number }[];
  /** Vinieron a la tarde y faltaron a la mañana, con los litros de la tarde. */
  faltoManana: { animalId: string; litros: number }[];
  /** Pasaron por la manga pero sin litros en ningún turno (y sin marcar seca). */
  sinLitros: string[];
  /** ¿Distinta cantidad de vacas en la mañana y en la tarde? */
  distinto: boolean;
}

/**
 * Turnos de un control lechero: cuántas vacas tienen la mañana, cuántas la tarde y cuáles faltaron a un turno. Una vaca
 * marcada «Seca» cuenta en los dos. Si una vaca aparece varias veces, manda su último registro.
 */
export function turnosControl(registros: RegistroTurno[]): TurnosControl {
  const ult = new Map<string, RegistroTurno>();
  for (const r of registros) ult.set(r.animalId, r);
  const t: TurnosControl = { manana: 0, tarde: 0, ambos: 0, secas: 0, faltoTarde: [], faltoManana: [], sinLitros: [], distinto: false };
  for (const r of ult.values()) {
    if (r.seca) { t.secas++; t.manana++; t.tarde++; t.ambos++; continue; }
    const m = r.am !== null, tt = r.pm !== null;
    if (m) t.manana++;
    if (tt) t.tarde++;
    if (m && tt) t.ambos++;
    else if (m) t.faltoTarde.push({ animalId: r.animalId, litros: r.am! });
    else if (tt) t.faltoManana.push({ animalId: r.animalId, litros: r.pm! });
    else t.sinLitros.push(r.animalId);
  }
  t.distinto = t.manana !== t.tarde;
  return t;
}

/** Los turnos de un control a partir de sus eventos de leche (datos.am / datos.pm; texto «Seca»). */
export function turnosDeEventos(evs: EventoLeche[]): TurnosControl {
  return turnosControl(evs.map((e) => ({ animalId: e.animalId, am: numO(e.datos?.am), pm: numO(e.datos?.pm), seca: e.texto === ESTADO_SECA })));
}
