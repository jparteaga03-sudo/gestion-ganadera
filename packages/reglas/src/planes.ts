// PLANES DE PESAJE: un grupo de animales que se pesa (y se le toma la condición corporal) cada tantos días, p. ej. «mis
// destetes cada 15 días». Reglas puras: las sesiones de pesaje del grupo (días seguidos se juntan en una sola), la
// próxima fecha que toca, si está atrasado, la evolución del grupo en el tiempo (promedios, ganancia o pérdida contra la
// sesión anterior y contra el inicio, ganancia diaria) sobre los MISMOS animales pesados en ambas fechas, el detalle por
// animal, la mortalidad del grupo desde el inicio de la etapa y los animales enfermos (tratamientos o pruebas positivas).
import { esPreventivo } from './sanidad.ts';
import type { Fecha } from './texto.ts';
import { diasEntre, fmt, sumarDias } from './texto.ts';

export interface PlanPesaje {
  id: string;
  nombre: string;
  /** Cada cuántos días se pesa. */
  frecuencia: number;
  /** Inicio de la etapa (aaaa-mm-dd). */
  desde: Fecha;
  /** Fin de la etapa (opcional). */
  hasta: Fecha | null;
  /** Qué se registra en cada pesaje. */
  peso: boolean;
  cc: boolean;
  nota: string;
  /** Cómo se eligieron los animales (texto para la historia). */
  seleccion: string;
  estado: 'activo' | 'terminado';
  /** Animales del grupo (ids). */
  animales: string[];
}

/** Lo mínimo de un dato de pesaje (peso o condición corporal) para las cuentas. */
export interface DatoPesaje {
  animalId: string;
  fecha: Fecha | null;
  tipo: string;
  valor: number | null;
  /** Trabajo del dato: lo anotado desde el plan lleva «<nombre del plan> · dd/mm/aaaa» y cuenta siempre. */
  trabajo?: string;
}

export interface SesionPlan {
  /** Primer día de la sesión. */
  fecha: Fecha;
  /** Último día (si el grupo se pesó en días seguidos). */
  hasta: Fecha;
  /** Peso de cada animal en la sesión (el último si se pesó dos veces). */
  pesos: Map<string, number>;
  cc: Map<string, number>;
}

/** Días seguidos que cuentan como una misma sesión (un grupo grande se pesa en 2–3 días). */
export const juntarDias = (frecuencia: number) => Math.max(0, Math.min(3, Math.floor(frecuencia / 3)));

/**
 * Sesiones de pesaje del grupo desde el inicio del plan: días en que se pesó o se tomó la CC a una parte del grupo (al
 * menos el 20 % del grupo y 2 animales, o lo anotado desde el mismo plan), con los días seguidos juntados en una sola.
 */
export function sesionesPlan(plan: Pick<PlanPesaje, 'desde' | 'hasta' | 'frecuencia' | 'animales'> & { nombre?: string }, datos: DatoPesaje[], hastaFecha?: Fecha): SesionPlan[] {
  const del = new Set(plan.animales);
  const fin = hastaFecha ?? plan.hasta ?? '9999-12-31';
  const porDia = new Map<Fecha, { pesos: Map<string, number>; cc: Map<string, number>; delPlan: boolean }>();
  for (const d of datos) {
    if (!d.fecha || d.valor === null || !del.has(d.animalId) || d.fecha < plan.desde || d.fecha > fin) continue;
    if (d.tipo !== 'peso' && d.tipo !== 'cc') continue;
    const x = porDia.get(d.fecha) ?? { pesos: new Map(), cc: new Map(), delPlan: false };
    (d.tipo === 'peso' ? x.pesos : x.cc).set(d.animalId, d.valor);
    if (plan.nombre && d.trabajo === `${plan.nombre} · ${fmt(d.fecha)}`) x.delPlan = true;
    porDia.set(d.fecha, x);
  }
  const dias = [...porDia.keys()].sort();
  const junta = juntarDias(plan.frecuencia);
  const r: (SesionPlan & { delPlan: boolean })[] = [];
  for (const f of dias) {
    const x = porDia.get(f)!;
    const u = r[r.length - 1];
    if (u && diasEntre(u.hasta, f) <= junta) {
      for (const [k, v] of x.pesos) u.pesos.set(k, v);
      for (const [k, v] of x.cc) u.cc.set(k, v);
      u.hasta = f;
      u.delPlan ||= x.delPlan;
    } else r.push({ fecha: f, hasta: f, pesos: new Map(x.pesos), cc: new Map(x.cc), delPlan: x.delPlan });
  }
  const minimo = Math.max(Math.min(2, plan.animales.length), Math.ceil(plan.animales.length * 0.2));
  return r.filter((s) => s.delPlan || new Set([...s.pesos.keys(), ...s.cc.keys()]).size >= minimo).map(({ delPlan: _, ...s }) => s);
}

export interface EstadoPlan {
  /** Próxima fecha que toca: la última sesión + la frecuencia; si todavía no se pesó, el inicio (u hoy, si ya pasó). */
  proxima: Fecha | null;
  ultima: Fecha | null;
  sesiones: number;
  /** atrasado: la próxima ya pasó; hoy; pronto: dentro de los días de aviso; al-dia; terminado. */
  nivel: 'atrasado' | 'hoy' | 'pronto' | 'al-dia' | 'terminado';
  dias: number | null;
  texto: string;
}

export function estadoPlan(plan: PlanPesaje, sesiones: SesionPlan[], hoy: Fecha, avisoDias = 2): EstadoPlan {
  const ultima = sesiones.length ? sesiones[sesiones.length - 1].hasta : null;
  let proxima: Fecha | null = ultima ? sumarDias(ultima, plan.frecuencia) : plan.desde < hoy ? hoy : plan.desde;
  if (plan.hasta && proxima > plan.hasta) proxima = null;
  const base = { proxima, ultima, sesiones: sesiones.length };
  if (plan.estado === 'terminado' || (plan.hasta && plan.hasta < hoy) || !proxima) {
    return { ...base, proxima: plan.estado === 'terminado' ? null : proxima, nivel: 'terminado', dias: null, texto: 'Etapa terminada' };
  }
  const d = diasEntre(hoy, proxima);
  if (d < 0) return { ...base, nivel: 'atrasado', dias: d, texto: `Atrasado ${-d} ${d === -1 ? 'día' : 'días'} (tocaba el ${fmt(proxima)})` };
  if (d === 0) return { ...base, nivel: 'hoy', dias: 0, texto: ultima ? 'Toca hoy' : 'Toca hoy (todavía no se pesó el grupo)' };
  if (d <= avisoDias) return { ...base, nivel: 'pronto', dias: d, texto: `Toca en ${d} ${d === 1 ? 'día' : 'días'} (${fmt(proxima)})` };
  return { ...base, nivel: 'al-dia', dias: d, texto: `Próximo el ${fmt(proxima)}` };
}

/**
 * Fechas que tocan, cada `frecuencia` días, hasta `hasta` (o el fin de la etapa): la próxima (aunque esté atrasada) y
 * las que siguen desde hoy (las fechas ya pasadas sin pesaje no se repiten: el atraso es uno solo).
 */
export function fechasQueVienen(plan: PlanPesaje, est: EstadoPlan, hasta: Fecha, hoy: Fecha, max = 60): Fecha[] {
  if (!est.proxima || est.nivel === 'terminado') return [];
  const fin = plan.hasta && plan.hasta < hasta ? plan.hasta : hasta;
  const r: Fecha[] = [];
  for (let f = est.proxima; f <= fin && r.length < max; f = sumarDias(f, plan.frecuencia)) if (!r.length || f > hoy) r.push(f);
  return r;
}

const prom = (l: number[]) => (l.length ? l.reduce((a, b) => a + b, 0) / l.length : null);
const r2 = (x: number | null, n = 3) => (x === null ? null : Math.round(x * 10 ** n) / 10 ** n);

export interface PuntoEvolucion {
  fecha: Fecha;
  hasta: Fecha;
  pesados: number;
  promedioPeso: number | null;
  conCc: number;
  promedioCc: number | null;
  /** Contra la sesión anterior, sobre los animales pesados en las dos. */
  vsAnterior: { animales: number; kg: number; gdp: number | null; dias: number } | null;
  /** Contra el primer peso de cada animal en el período. */
  vsInicio: { animales: number; kg: number; gdp: number | null; dias: number } | null;
  /** Diferencia del promedio de CC contra la sesión anterior (mismos animales). */
  ccVsAnterior: number | null;
}

/** Evolución del grupo sesión por sesión (filtrando por fechas: el «inicio» es la primera sesión del período). */
export function evolucionPlan(sesiones: SesionPlan[], desde?: Fecha | null, hasta?: Fecha | null): PuntoEvolucion[] {
  const ses = sesiones.filter((s) => (!desde || s.fecha >= desde) && (!hasta || s.fecha <= hasta));
  const primero = new Map<string, { fecha: Fecha; valor: number }>();
  const r: PuntoEvolucion[] = [];
  ses.forEach((s, i) => {
    const pesos = [...s.pesos.values()];
    const ccs = [...s.cc.values()];
    let vsAnterior: PuntoEvolucion['vsAnterior'] = null;
    let ccVsAnterior: number | null = null;
    if (i > 0) {
      const ant = ses[i - 1];
      const dias = diasEntre(ant.fecha, s.fecha);
      const dif = [...s.pesos].filter(([k]) => ant.pesos.has(k)).map(([k, v]) => v - ant.pesos.get(k)!);
      if (dif.length) vsAnterior = { animales: dif.length, kg: r2(prom(dif), 2)!, gdp: dias > 0 ? r2(prom(dif)! / dias) : null, dias };
      const dcc = [...s.cc].filter(([k]) => ant.cc.has(k)).map(([k, v]) => v - ant.cc.get(k)!);
      if (dcc.length) ccVsAnterior = r2(prom(dcc), 2);
    }
    const ini: number[] = [];
    const gdps: number[] = [];
    let diasIni = 0;
    for (const [k, v] of s.pesos) {
      const p = primero.get(k);
      if (!p) continue;
      const d = diasEntre(p.fecha, s.fecha);
      ini.push(v - p.valor);
      if (d > 0) { gdps.push((v - p.valor) / d); diasIni = Math.max(diasIni, d); }
    }
    const vsInicio = i > 0 && ini.length ? { animales: ini.length, kg: r2(prom(ini), 2)!, gdp: r2(prom(gdps)), dias: diasIni } : null;
    for (const [k, v] of s.pesos) if (!primero.has(k)) primero.set(k, { fecha: s.fecha, valor: v });
    r.push({ fecha: s.fecha, hasta: s.hasta, pesados: pesos.length, promedioPeso: r2(prom(pesos), 1), conCc: ccs.length, promedioCc: r2(prom(ccs), 2), vsAnterior, vsInicio, ccVsAnterior });
  });
  return r;
}

export interface FilaAnimalPlan {
  animalId: string;
  primero: { fecha: Fecha; valor: number } | null;
  ultimo: { fecha: Fecha; valor: number } | null;
  pesajes: number;
  kg: number | null;
  dias: number | null;
  gdp: number | null;
  ultimaCc: { fecha: Fecha; valor: number } | null;
}

/** Cada animal del grupo: su primer y su último peso del período, la ganancia y la ganancia diaria. */
export function porAnimalPlan(animales: string[], sesiones: SesionPlan[], desde?: Fecha | null, hasta?: Fecha | null): FilaAnimalPlan[] {
  const ses = sesiones.filter((s) => (!desde || s.fecha >= desde) && (!hasta || s.fecha <= hasta));
  return animales.map((id) => {
    const ps = ses.filter((s) => s.pesos.has(id)).map((s) => ({ fecha: s.fecha, valor: s.pesos.get(id)! }));
    const ccs = ses.filter((s) => s.cc.has(id)).map((s) => ({ fecha: s.fecha, valor: s.cc.get(id)! }));
    const primero = ps[0] ?? null;
    const ultimo = ps.length > 1 ? ps[ps.length - 1] : null;
    const dias = primero && ultimo ? diasEntre(primero.fecha, ultimo.fecha) : null;
    const kg = primero && ultimo ? r2(ultimo.valor - primero.valor, 1) : null;
    return { animalId: id, primero, ultimo, pesajes: ps.length, kg, dias, gdp: kg !== null && dias ? r2(kg / dias) : null, ultimaCc: ccs[ccs.length - 1] ?? null };
  });
}

export interface SaludPlan {
  grupo: number;
  muertos: string[];
  /** Otras bajas (venta, descarte) desde el inicio: no son mortalidad, pero ya no están en el grupo. */
  otrasBajas: string[];
  mortalidad: number;
  enfermos: string[];
  pctEnfermos: number;
  tratamientos: number;
  positivos: number;
  /** Productos o pruebas que más se repiten entre los enfermos (para ver si son de verdad enfermedades). */
  porProducto: [string, number][];
}

/**
 * Mortalidad del grupo desde el inicio de la etapa (muertos con baja desde el inicio o sin fecha ÷ animales del grupo)
 * y animales enfermos en la etapa: con un tratamiento o una prueba positiva en SANIDAD.
 */
export function saludPlan(
  plan: Pick<PlanPesaje, 'desde' | 'hasta' | 'animales'>,
  animales: { id: string; estado: string; bajaFecha: Fecha | null }[],
  sanidad: { animalId: string; fecha: Fecha | null; tipo: string; resultado: string; producto?: string }[],
  hoy: Fecha,
): SaludPlan {
  const del = new Set(plan.animales);
  const porId = new Map(animales.map((a) => [a.id, a]));
  const fin = plan.hasta && plan.hasta < hoy ? plan.hasta : hoy;
  const muertos: string[] = [];
  const otrasBajas: string[] = [];
  for (const id of plan.animales) {
    const a = porId.get(id);
    if (!a || a.estado === 'Activo' || !a.estado) continue;
    if (a.bajaFecha && (a.bajaFecha < plan.desde || a.bajaFecha > fin)) continue;
    (a.estado === 'Muerto' ? muertos : otrasBajas).push(id);
  }
  const enf = new Set<string>();
  let tratamientos = 0, positivos = 0;
  const prod = new Map<string, Set<string>>();
  for (const e of sanidad) {
    if (!del.has(e.animalId) || !e.fecha || e.fecha < plan.desde || e.fecha > fin) continue;
    const es = (e.tipo === 'tratamiento' && !esPreventivo(e.producto ?? '')) || (e.tipo === 'prueba' && e.resultado === 'Positivo');
    if (!es) continue;
    if (e.tipo === 'tratamiento') tratamientos++;
    else positivos++;
    enf.add(e.animalId);
    const k = e.producto || (e.tipo === 'tratamiento' ? 'Tratamiento' : 'Prueba positiva');
    prod.set(k, (prod.get(k) ?? new Set()).add(e.animalId));
  }
  const n = plan.animales.length;
  return {
    grupo: n, muertos, otrasBajas, mortalidad: n ? muertos.length / n : 0, enfermos: [...enf], pctEnfermos: n ? enf.size / n : 0, tratamientos, positivos,
    porProducto: [...prod].map(([k, v]) => [k, v.size] as [string, number]).sort((a, b) => b[1] - a[1]),
  };
}

/** Planes que piden atención (atrasados, hoy o dentro de los días de aviso), lo más urgente primero. */
export function planesQueTocan<T extends { plan: PlanPesaje; estado: EstadoPlan }>(l: T[]): T[] {
  const orden = { atrasado: 0, hoy: 1, pronto: 2, 'al-dia': 3, terminado: 4 };
  return l.filter((x) => x.estado.nivel === 'atrasado' || x.estado.nivel === 'hoy' || x.estado.nivel === 'pronto')
    .sort((a, b) => orden[a.estado.nivel] - orden[b.estado.nivel] || (a.estado.proxima ?? '').localeCompare(b.estado.proxima ?? ''));
}
