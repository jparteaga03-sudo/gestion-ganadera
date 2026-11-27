// Análisis de un protocolo IATF o FIV en REPRODUCCIÓN (v0.9.15, pedido del 27/10/2026): solo las vacas que se trabajaron
// (las que entraron en el Día 0; las que solo vinieron, las refugadas y las descartadas no van), con todo lo registrado
// de cada una (calificación y su nota, peso y condición corporal del Día 0, toro asignado, cada día trabajado, las
// observaciones, el servicio y el diagnóstico) y la preñez según cada condición, para ver qué pudo influir en el
// porcentaje de preñez final.
import type { DiaPlan } from './tipoTrabajo.ts';
import { semenDelServicio } from './toroAsignado.ts';
import type { EvProt } from './protocolo.ts';
import { claveEtapa, deEtapa, grupoDeDetalle, ordenarDias, situacionesDia0 } from './protocolo.ts';
import { TRABAJADA, etiquetaDia } from './historial.ts';
import type { Fecha } from './texto.ts';
import { diasEntre, sumarDias } from './texto.ts';

/** Lo de PESAJES y la manga que sirve aquí (eventos_trabajo). */
export interface TrabajoAn {
  animal: string;
  tipo: string;
  valor: number | null;
  texto: string;
  nota: string;
  fecha: Fecha | null;
}

export interface FilaAnalisis {
  animal: string;
  grupo: string;
  dia0: Fecha | null;
  /** Clave de cada día del protocolo → trabajada ese día. */
  dias: Record<string, boolean>;
  /** Días del protocolo (después del Día 0, sin el servicio) en que no se trabajó. */
  faltoA: string[];
  calif: string;
  notaCalif: string;
  peso: number | null;
  cc: number | null;
  toroAsignado: string;
  servicio: { tipo: string; fecha: Fecha | null; toro: string; tecnico: string; semen: string; donante: string } | null;
  diagnostico: '' | 'Preñada' | 'Vacía';
  /** «Día 8: Perdió implante». */
  observaciones: string[];
}

/** Quién inseminó o transfirió, del detalle del evento («Inseminó: Juan»). */
export const tecnicoDe = (detalle: string) => /(?:Inseminó|Transfirió|Aspiró): ([^·]+)/.exec(detalle ?? '')?.[1]?.trim() ?? '';

/**
 * Días posparto al Día 0 (v0.9.17): días desde el último parto antes del Día 0. Nulípara = nunca parió; sin parto
 * anotado en la app = «Sin parto registrado».
 */
export function diasPosparto(dia0: Fecha | null, partos: Fecha[]): number | null {
  if (!dia0) return null;
  const antes = partos.filter((p) => p < dia0).sort();
  return antes.length ? diasEntre(antes[antes.length - 1], dia0) : null;
}
/**
 * Partos estimados (para los días posparto cuando el ternero no está en el inventario): un servicio con diagnóstico de
 * preñez, sin vacía ni aborto después, da un parto a servicio + 290 días (transferencia + 283).
 */
export function partosEstimados(evs: { id: string; tipo: string; fecha: Fecha | null; resultado: string; vieneDe: string | null }[]): Fecha[] {
  const servs = evs.filter((e) => (e.tipo === 'inseminacion' || e.tipo === 'transferencia') && e.fecha);
  const diags = evs.filter((e) => (e.tipo === 'diagnostico' || e.tipo === 'control') && e.fecha);
  const out: Fecha[] = [];
  for (const s of servs) {
    const parto = sumarDias(s.fecha!, s.tipo === 'transferencia' ? 283 : 290);
    const pren = diags.find((d) => /^preñ/i.test(d.resultado) && (d.vieneDe === s.id || (d.fecha! > s.fecha! && diasEntre(s.fecha!, d.fecha!) <= 150)));
    if (!pren) continue;
    const perdida = diags.some((d) => d.fecha! > pren.fecha! && d.fecha! < parto && (/abort/i.test(d.resultado) || /^vac/i.test(d.resultado)));
    const reServida = servs.some((x) => x.fecha! > pren.fecha! && x.fecha! < sumarDias(parto, -20));
    if (!perdida && !reServida) out.push(parto);
  }
  return out;
}

export const RANGOS_POSPARTO = ['Menos de 45 días', '45 a 59 días', '60 a 89 días', '90 a 119 días', '120 a 179 días', '180 días o más', 'Nulípara', 'Sin parto registrado'];
export function rangoPosparto(dias: number | null, nulipara: boolean): string {
  if (dias === null) return nulipara ? 'Nulípara' : 'Sin parto registrado';
  return dias < 45 ? 'Menos de 45 días' : dias < 60 ? '45 a 59 días' : dias < 90 ? '60 a 89 días' : dias < 120 ? '90 a 119 días' : dias < 180 ? '120 a 179 días' : '180 días o más';
}

const masCerca = (l: TrabajoAn[], f: Fecha | null, max = 3): TrabajoAn | null => {
  if (!f) return null;
  let best: TrabajoAn | null = null;
  let d = Infinity;
  for (const e of l) {
    if (!e.fecha || e.valor === null) continue;
    const x = Math.abs(diasEntre(e.fecha, f));
    if (x <= max && x < d) { d = x; best = e; }
  }
  return best;
};

/** Las vacas que entraron al protocolo (trabajadas en su Día 0) con todo lo registrado de cada una. */
export function filasAnalisis(programa: string, dias: DiaPlan[], evs: EvProt[], trabajos: TrabajoAn[]): FilaAnalisis[] {
  const suyos = evs.filter((e) => e.programa === programa);
  const sit = situacionesDia0(suyos, programa);
  const plan = ordenarDias(dias.filter((d) => d.prot));
  const conD0 = plan.some((d) => d.prot!.tipo === 'dia0') && sit.size > 0;
  // sin Día 0 anotado (un protocolo viejo del Excel sin calificación): las que se trabajaron algún día
  const animales = conD0
    ? [...sit.entries()].filter(([, s]) => s.resultado === TRABAJADA).map(([a]) => a)
    : [...new Set(suyos.filter((e) => e.resultado === TRABAJADA || e.tipo === 'inseminacion' || e.tipo === 'transferencia').map((e) => e.animal))];
  const porAnimal = new Map<string, EvProt[]>();
  for (const e of suyos) { const l = porAnimal.get(e.animal); if (l) l.push(e); else porAnimal.set(e.animal, [e]); }
  const trabPor = new Map<string, TrabajoAn[]>();
  for (const t of trabajos) { const l = trabPor.get(t.animal); if (l) l.push(t); else trabPor.set(t.animal, [t]); }
  const diagDe = new Map<string, EvProt>();
  for (const e of evs) if (e.vieneDe && (e.tipo === 'diagnostico' || e.tipo === 'control')) diagDe.set(e.vieneDe, e);
  return animales.map((a) => {
    const s = sit.get(a);
    const grupo = s?.grupo ?? '';
    const mios = porAnimal.get(a) ?? [];
    const delGrupo = plan.filter((d) => d.prot!.tipo === 'preservicio' || !grupo || d.prot!.grupo === grupo || !d.prot!.grupo);
    const diasT: Record<string, boolean> = {};
    for (const d of delGrupo) {
      diasT[claveEtapa(d.prot!)] = mios.some((e) => deEtapa(e, d.prot!) && (e.resultado === TRABAJADA || e.tipo === 'inseminacion' || e.tipo === 'transferencia'));
    }
    const d0 = s?.fecha ?? null;
    const faltoA = delGrupo.filter((d) => d.prot!.tipo === 'dia' && d0 && d.fecha > d0 && !diasT[claveEtapa(d.prot!)]).map((d) => d.prot!.etapa);
    const tr = trabPor.get(a) ?? [];
    const califEv = d0 ? tr.filter((t) => t.tipo === 'calificacion' && t.fecha && Math.abs(diasEntre(t.fecha, d0)) <= 3).pop() : undefined;
    const calif = /Calificación: ([^·]+)/.exec(s?.detalle ?? '')?.[1]?.trim() || califEv?.texto || '';
    const serv = mios.filter((e) => e.tipo === 'inseminacion' || e.tipo === 'transferencia').sort((x, y) => (x.fecha ?? '').localeCompare(y.fecha ?? '')).pop() ?? null;
    const dg = serv ? diagDe.get(serv.id) : undefined;
    const diagnostico: FilaAnalisis['diagnostico'] = dg ? (dg.resultado.startsWith('Preñada') ? 'Preñada' : dg.resultado === 'Vacía' ? 'Vacía' : '') : '';
    const observaciones = mios.filter((e) => /Observación: /.test(e.detalle)).map((e) => `${etiquetaDia(e)}: ${/Observación: ([^·]+)/.exec(e.detalle)![1].trim()}`);
    const d0Ev = mios.find((e) => e.tipo === 'protocolo' && etiquetaDia(e) === 'Día 0' && e.resultado === TRABAJADA && grupoDeDetalle(e.detalle) === grupo);
    return {
      animal: a, grupo, dia0: d0, dias: diasT, faltoA,
      calif, notaCalif: califEv?.nota ?? '',
      peso: masCerca(tr.filter((t) => t.tipo === 'peso'), d0)?.valor ?? null,
      cc: masCerca(tr.filter((t) => t.tipo === 'cc'), d0)?.valor ?? null,
      toroAsignado: d0Ev?.toro || /Toro asignado: ([^·]+)/.exec(s?.detalle ?? '')?.[1]?.trim() || '',
      servicio: serv ? { tipo: serv.tipo, fecha: serv.fecha, toro: serv.toro || serv.titulo.split(' · ').slice(1).join(' · ').replace(/^toro /, ''), tecnico: tecnicoDe(serv.detalle), semen: semenDelServicio(serv), donante: serv.donante ?? '' } : null,
      diagnostico, observaciones,
    };
  });
}

export interface FilaPrenez {
  valor: string;
  vacas: number;
  servidas: number;
  prenadas: number;
  vacias: number;
  sinDiagnostico: number;
  /** Preñadas sobre las diagnosticadas (null si ninguna diagnosticada). */
  pct: number | null;
}

/** La preñez de las vacas según una condición (calificación, rango de CC, toro…). */
export function prenezPor<T extends FilaAnalisis>(filas: T[], valor: (f: T) => string, orden?: string[]): FilaPrenez[] {
  const m = new Map<string, FilaPrenez>();
  for (const f of filas) {
    const v = valor(f) || 'Sin dato';
    const x = m.get(v) ?? { valor: v, vacas: 0, servidas: 0, prenadas: 0, vacias: 0, sinDiagnostico: 0, pct: null };
    x.vacas++;
    if (f.servicio) {
      x.servidas++;
      if (f.diagnostico === 'Preñada') x.prenadas++;
      else if (f.diagnostico === 'Vacía') x.vacias++;
      else x.sinDiagnostico++;
    }
    m.set(v, x);
  }
  for (const x of m.values()) x.pct = x.prenadas + x.vacias ? Math.round((x.prenadas * 1000) / (x.prenadas + x.vacias)) / 10 : null;
  const l = [...m.values()];
  return orden
    ? l.sort((a, b) => (orden.indexOf(a.valor) === -1 ? 99 : orden.indexOf(a.valor)) - (orden.indexOf(b.valor) === -1 ? 99 : orden.indexOf(b.valor)))
    : l.sort((a, b) => (a.valor === 'Sin dato' ? 1 : b.valor === 'Sin dato' ? -1 : b.vacas - a.vacas));
}

/** Rangos de condición corporal y de peso para comparar. */
export const RANGOS_CC = ['Menos de 2,5', '2,5 a 2,9', '3 a 3,4', '3,5 o más', 'Sin dato'];
export const rangoCC = (cc: number | null) => (cc === null ? 'Sin dato' : cc < 2.5 ? 'Menos de 2,5' : cc < 3 ? '2,5 a 2,9' : cc < 3.5 ? '3 a 3,4' : '3,5 o más');
export const RANGOS_PESO = ['Menos de 350 kg', '350 a 399 kg', '400 a 449 kg', '450 kg o más', 'Sin dato'];
export const rangoPeso = (p: number | null) => (p === null ? 'Sin dato' : p < 350 ? 'Menos de 350 kg' : p < 400 ? '350 a 399 kg' : p < 450 ? '400 a 449 kg' : '450 kg o más');

/**
 * Lo que se destaca: en cada condición, el valor con más y menos preñez (con al menos `minimo` diagnosticadas en cada uno)
 * si la diferencia es de 15 puntos o más. Con pocas vacas no se saca conclusión.
 */
export function hallazgos(tablas: { titulo: string; filas: FilaPrenez[] }[], minimo = 5): string[] {
  const out: string[] = [];
  for (const t of tablas) {
    const ok = t.filas.filter((f) => f.valor !== 'Sin dato' && f.pct !== null && f.prenadas + f.vacias >= minimo);
    if (ok.length < 2) continue;
    const mejor = ok.reduce((a, b) => (b.pct! > a.pct! ? b : a));
    const peor = ok.reduce((a, b) => (b.pct! < a.pct! ? b : a));
    if (mejor.pct! - peor.pct! < 15) continue;
    const n = (x: number) => String(x).replace('.', ',');
    out.push(`${t.titulo}: «${mejor.valor}» preñó ${n(mejor.pct!)} % (${mejor.prenadas} de ${mejor.prenadas + mejor.vacias}) y «${peor.valor}» ${n(peor.pct!)} % (${peor.prenadas} de ${peor.prenadas + peor.vacias}).`);
  }
  return out;
}
