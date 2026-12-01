// PESAJES (reestructuración del 01/12/2026): solo pesos. Comparación automática e individual de cada animal contra su
// último peso válido anterior, resúmenes de un grupo (un trabajo de pesaje o una tropa) sobre los MISMOS animales,
// rankings y evolución del peso promedio. TypeScript puro, sin dependencias.
//
// Reglas de seguridad (pedido del dueño):
// - Un registro válido tiene animal, fecha y un peso entre 20 y 1.300 kg.
// - El anterior de un animal es su último peso de una FECHA ANTERIOR (nunca del mismo día, nunca de otro animal, nunca
//   futuro). Si en esa fecha tiene dos pesos distintos, es ambiguo: no se compara (se avisa).
// - Un animal sin peso anterior aparece, pero no cuenta como ganancia cero.
// - La ganancia diaria del grupo = promedio de las ganancias individuales válidas.
// - Peso promedio anterior y actual «comparables» = de los mismos animales comparables.
import type { Fecha } from './texto.ts';

export const PESO_MIN = 20;
export const PESO_MAX = 1300;
/** Diferencia (kg) por debajo de la cual el peso «no varió». */
export const SIN_VARIACION_KG = 0.5;

export interface RegPeso {
  id: string;
  animal: string;
  fecha: Fecha;
  valor: number;
  trabajo: string;
  origen: string;
}

export interface RegPesoEntrada {
  id: string;
  animal: string;
  tipo: string;
  fecha: Fecha | null;
  valor: number | null;
  trabajo: string;
  origen: string;
}

export interface PesoInvalido {
  reg: RegPesoEntrada;
  motivo: string;
}

/** Los registros de peso válidos (y los que no, con el porqué). */
export function pesosValidos(evs: RegPesoEntrada[]): { validos: RegPeso[]; invalidos: PesoInvalido[] } {
  const validos: RegPeso[] = [];
  const invalidos: PesoInvalido[] = [];
  for (const e of evs) {
    if (e.tipo !== 'peso') continue;
    if (!e.animal) { invalidos.push({ reg: e, motivo: 'Sin animal' }); continue; }
    if (!e.fecha) { invalidos.push({ reg: e, motivo: 'Sin fecha' }); continue; }
    if (e.valor === null || !Number.isFinite(e.valor)) { invalidos.push({ reg: e, motivo: 'Sin peso' }); continue; }
    if (e.valor < PESO_MIN || e.valor > PESO_MAX) { invalidos.push({ reg: e, motivo: `Peso fuera de ${PESO_MIN}–1.300 kg` }); continue; }
    validos.push({ id: e.id, animal: e.animal, fecha: e.fecha, valor: e.valor, trabajo: e.trabajo, origen: e.origen });
  }
  return { validos, invalidos };
}

/** Pesos de un animal en una fecha: uno solo (o varios iguales) = ese peso; distintos = ambiguo. */
export interface PesoDelDia {
  fecha: Fecha;
  regs: RegPeso[];
  /** El peso de ese día (null si es ambiguo). */
  valor: number | null;
  ambiguo: boolean;
}

export type IndiceHistorial = Map<string, PesoDelDia[]>;

/** Por animal, sus días con peso del más viejo al más nuevo. */
export function indiceHistorial(validos: RegPeso[]): IndiceHistorial {
  const m = new Map<string, Map<Fecha, RegPeso[]>>();
  for (const r of validos) {
    let x = m.get(r.animal);
    if (!x) { x = new Map(); m.set(r.animal, x); }
    const l = x.get(r.fecha) ?? [];
    l.push(r);
    x.set(r.fecha, l);
  }
  const out: IndiceHistorial = new Map();
  for (const [a, porFecha] of m) {
    const dias = [...porFecha.entries()].sort((p, q) => p[0].localeCompare(q[0])).map(([fecha, regs]) => {
      const vals = new Set(regs.map((r) => Math.round(r.valor * 10) / 10));
      const ambiguo = vals.size > 1;
      return { fecha, regs, valor: ambiguo ? null : regs[0].valor, ambiguo };
    });
    out.set(a, dias);
  }
  return out;
}

const dias = (a: Fecha, b: Fecha) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);

/** El último peso del animal de una fecha ANTERIOR a `fecha` (si ese día es ambiguo, no se usa y se avisa). */
export function anteriorDe(hist: IndiceHistorial, animal: string, fecha: Fecha): { dia: PesoDelDia | null; ambiguo: boolean } {
  const l = hist.get(animal) ?? [];
  for (let i = l.length - 1; i >= 0; i--) {
    if (l[i].fecha >= fecha) continue;
    return { dia: l[i], ambiguo: l[i].ambiguo };
  }
  return { dia: null, ambiguo: false };
}

export type EstadoComparacion = 'comparable' | 'sinAnterior' | 'anteriorAmbiguo' | 'actualAmbiguo';

export interface Comparacion {
  animal: string;
  fecha: Fecha;
  /** Peso de este trabajo (null si el animal tiene dos pesos distintos ese día). */
  actual: number | null;
  regs: RegPeso[];
  estado: EstadoComparacion;
  anterior: number | null;
  fechaAnterior: Fecha | null;
  trabajoAnterior: string;
  /** kg (actual − anterior). */
  dif: number | null;
  dias: number | null;
  /** kg por día. */
  gdp: number | null;
}

export const TEXTO_ESTADO: Record<EstadoComparacion, string> = {
  comparable: 'Comparable',
  sinAnterior: 'Sin pesaje anterior',
  anteriorAmbiguo: 'Revisar: dos pesos distintos el día anterior',
  actualAmbiguo: 'Revisar: dos pesos distintos este día',
};

/** Compara un animal en una fecha contra su último peso válido anterior. */
export function comparar(hist: IndiceHistorial, animal: string, fecha: Fecha, regs: RegPeso[]): Comparacion {
  const vals = new Set(regs.map((r) => Math.round(r.valor * 10) / 10));
  const actual = vals.size === 1 ? regs[0].valor : null;
  const base = { animal, fecha, regs, actual, anterior: null, fechaAnterior: null, trabajoAnterior: '', dif: null, dias: null, gdp: null };
  if (actual === null) return { ...base, estado: 'actualAmbiguo' };
  const ant = anteriorDe(hist, animal, fecha);
  if (!ant.dia) return { ...base, estado: 'sinAnterior' };
  if (ant.ambiguo || ant.dia.valor === null) return { ...base, estado: 'anteriorAmbiguo', fechaAnterior: ant.dia.fecha };
  const d = dias(ant.dia.fecha, fecha);
  if (d <= 0) return { ...base, estado: 'sinAnterior' };
  const dif = Math.round((actual - ant.dia.valor) * 10) / 10;
  return {
    ...base, estado: 'comparable', anterior: ant.dia.valor, fechaAnterior: ant.dia.fecha, trabajoAnterior: ant.dia.regs[0].trabajo,
    dif, dias: d, gdp: Math.round(((actual - ant.dia.valor) / d) * 1000) / 1000,
  };
}

/**
 * Un trabajo de pesaje: un animal por fila (si un animal tiene pesos en dos días del mismo trabajo, vale el último día).
 * Cada uno comparado con su propio peso anterior.
 */
export function compararTrabajo(validos: RegPeso[], hist: IndiceHistorial, trabajo: string): Comparacion[] {
  const por = new Map<string, Map<Fecha, RegPeso[]>>();
  for (const r of validos) {
    if (r.trabajo !== trabajo) continue;
    let x = por.get(r.animal);
    if (!x) { x = new Map(); por.set(r.animal, x); }
    x.set(r.fecha, [...(x.get(r.fecha) ?? []), r]);
  }
  const out: Comparacion[] = [];
  for (const [a, porFecha] of por) {
    const f = [...porFecha.keys()].sort().pop()!;
    out.push(comparar(hist, a, f, porFecha.get(f)!));
  }
  return out;
}

export interface ResumenGrupo {
  /** Animales del grupo (con un peso en el trabajo o en el período). */
  total: number;
  comparables: number;
  sinAnterior: number;
  /** Con dos pesos distintos el mismo día: no se comparan. */
  ambiguos: number;
  /** Peso promedio de todos los del grupo con un peso claro. */
  promedioTodos: number | null;
  min: number | null;
  max: number | null;
  /** Solo los comparables: promedio anterior y actual de los MISMOS animales. */
  promAnterior: number | null;
  promActual: number | null;
  variacion: number | null;
  variacionPct: number | null;
  /** Promedio de las ganancias diarias individuales. */
  gdpProm: number | null;
  /** Promedio de días entre los dos pesos. */
  diasProm: number | null;
  aumentaron: number;
  disminuyeron: number;
  sinVariacion: number;
}

const prom = (l: number[], dec = 1) => (l.length ? Math.round((l.reduce((a, b) => a + b, 0) / l.length) * 10 ** dec) / 10 ** dec : null);

export function resumirGrupo(comps: Comparacion[]): ResumenGrupo {
  const claros = comps.filter((c) => c.actual !== null).map((c) => c.actual!);
  const comp = comps.filter((c) => c.estado === 'comparable');
  const promAnterior = prom(comp.map((c) => c.anterior!));
  const promActual = prom(comp.map((c) => c.actual!));
  const variacion = promAnterior !== null && promActual !== null ? Math.round((promActual - promAnterior) * 10) / 10 : null;
  return {
    total: comps.length,
    comparables: comp.length,
    sinAnterior: comps.filter((c) => c.estado === 'sinAnterior').length,
    ambiguos: comps.filter((c) => c.estado === 'anteriorAmbiguo' || c.estado === 'actualAmbiguo').length,
    promedioTodos: prom(claros),
    min: claros.length ? Math.min(...claros) : null,
    max: claros.length ? Math.max(...claros) : null,
    promAnterior, promActual, variacion,
    variacionPct: variacion !== null && promAnterior ? Math.round((variacion / promAnterior) * 1000) / 10 : null,
    gdpProm: prom(comp.map((c) => c.gdp!), 3),
    diasProm: prom(comp.map((c) => c.dias!), 0),
    aumentaron: comp.filter((c) => c.dif! >= SIN_VARIACION_KG).length,
    disminuyeron: comp.filter((c) => c.dif! <= -SIN_VARIACION_KG).length,
    sinVariacion: comp.filter((c) => Math.abs(c.dif!) < SIN_VARIACION_KG).length,
  };
}

/** Ranking por ganancia diaria (solo comparables): mejores (de mayor a menor) o menores (de menor a mayor). */
export function ranking(comps: Comparacion[], orden: 'mejores' | 'menores', n: number | null): Comparacion[] {
  const l = comps.filter((c) => c.estado === 'comparable').sort((a, b) => (orden === 'mejores' ? b.gdp! - a.gdp! : a.gdp! - b.gdp!) || a.animal.localeCompare(b.animal));
  return n === null ? l : l.slice(0, n);
}

/** Historial de un animal (orden cronológico) con la diferencia y la ganancia diaria contra el día anterior. */
export interface FilaHistorial {
  fecha: Fecha;
  valor: number | null;
  ambiguo: boolean;
  trabajo: string;
  regs: RegPeso[];
  dif: number | null;
  dias: number | null;
  gdp: number | null;
}

export function historialDe(hist: IndiceHistorial, animal: string): FilaHistorial[] {
  const l = hist.get(animal) ?? [];
  const out: FilaHistorial[] = [];
  let prev: PesoDelDia | null = null;
  for (const d of l) {
    const ok = prev && prev.valor !== null && d.valor !== null;
    const n = ok ? dias(prev!.fecha, d.fecha) : null;
    out.push({
      fecha: d.fecha, valor: d.valor, ambiguo: d.ambiguo, trabajo: [...new Set(d.regs.map((r) => r.trabajo))].join(' · '), regs: d.regs,
      dif: ok ? Math.round((d.valor! - prev!.valor!) * 10) / 10 : null,
      dias: n,
      gdp: ok && n ? Math.round(((d.valor! - prev!.valor!) / n) * 1000) / 1000 : null,
    });
    prev = d;
  }
  return out;
}

/** El último peso claro de un animal hasta una fecha (incluida), si hay. */
export function ultimoClaro(hist: IndiceHistorial, animal: string, hasta?: Fecha): PesoDelDia | null {
  const l = hist.get(animal) ?? [];
  for (let i = l.length - 1; i >= 0; i--) if ((!hasta || l[i].fecha <= hasta) && l[i].valor !== null) return l[i];
  return null;
}

/**
 * Análisis de una tropa en un período: cada animal que tenía esa tropa cuando se pesó dentro del período, con su último
 * peso del período comparado contra su peso anterior (de cualquier fecha anterior, como en un trabajo).
 * `tropaDe(animal, fecha)` = la tropa que tenía ese día.
 */
export function compararTropa(validos: RegPeso[], hist: IndiceHistorial, tropa: string, tropaDe: (animal: string, fecha: Fecha) => string, desde: Fecha | null, hasta: Fecha | null): Comparacion[] {
  const ult = new Map<string, Fecha>();
  for (const r of validos) {
    if ((desde && r.fecha < desde) || (hasta && r.fecha > hasta)) continue;
    if (tropaDe(r.animal, r.fecha) !== tropa) continue;
    if ((ult.get(r.animal) ?? '') < r.fecha) ult.set(r.animal, r.fecha);
  }
  const out: Comparacion[] = [];
  for (const [a, f] of ult) {
    const dia = (hist.get(a) ?? []).find((d) => d.fecha === f)!;
    out.push(comparar(hist, a, f, dia.regs));
  }
  return out;
}

export interface PuntoEvolucion {
  trabajo: string;
  /** Fecha más común del trabajo. */
  fecha: Fecha;
  /** Animales con un peso claro (los que cuentan en el promedio). */
  n: number;
  promedio: number;
}

/**
 * Peso promedio de cada trabajo a lo largo del tiempo (un animal una vez por trabajo; un día ambiguo no cuenta).
 * `incluir(r)` filtra los registros (por ejemplo, la tropa que tenía ese día).
 */
export function evolucionPromedio(validos: RegPeso[], hist: IndiceHistorial, incluir: (r: RegPeso) => boolean = () => true): PuntoEvolucion[] {
  const amb = new Set<string>();
  for (const [a, l] of hist) for (const d of l) if (d.ambiguo) amb.add(a + '|' + d.fecha);
  const por = new Map<string, Map<string, RegPeso>>();
  for (const r of validos) {
    if (amb.has(r.animal + '|' + r.fecha) || !incluir(r)) continue;
    let x = por.get(r.trabajo);
    if (!x) { x = new Map(); por.set(r.trabajo, x); }
    const y = x.get(r.animal);
    if (!y || y.fecha < r.fecha) x.set(r.animal, r);
  }
  const out: PuntoEvolucion[] = [];
  for (const [trabajo, x] of por) {
    const regs = [...x.values()];
    const cuenta = new Map<Fecha, number>();
    for (const r of regs) cuenta.set(r.fecha, (cuenta.get(r.fecha) ?? 0) + 1);
    const fecha = [...cuenta.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0][0];
    out.push({ trabajo, fecha, n: regs.length, promedio: prom(regs.map((r) => r.valor))! });
  }
  return out.sort((a, b) => a.fecha.localeCompare(b.fecha) || a.trabajo.localeCompare(b.trabajo));
}

/** Tipos de trabajo de pesaje (se eligen al crear uno; los viejos se deducen del nombre). */
export const TIPOS_PESAJE = ['Pesaje rutinario', 'Pesaje de destetes', 'Pesaje de selección', 'Pesaje previo a venta', 'Pesaje individual', 'Otros'] as const;
export const DURANTE_REPRO = 'Durante un trabajo reproductivo';

/** El tipo de un trabajo que no lo tiene guardado (Excel o jornadas viejas), por su nombre y su origen. */
export function tipoPesajeDe(nombre: string, origen = ''): string {
  const n = nombre.normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase();
  if (/TRABAJOS AISLADOS|ANOTADO FUERA/.test(n)) return 'Pesaje individual';
  if (/DESTET/.test(n) || /^Destetes/.test(origen)) return 'Pesaje de destetes';
  if (/DESPACH|VENTA|DESCARTE/.test(n)) return 'Pesaje previo a venta';
  if (/DIA 0|DIA O\b|IATF|FIV|FIN N|PROTOCOLO|PRE-?SERVICIO/.test(n)) return DURANTE_REPRO;
  if (/SELECCI/.test(n)) return 'Pesaje de selección';
  return 'Pesaje rutinario';
}
