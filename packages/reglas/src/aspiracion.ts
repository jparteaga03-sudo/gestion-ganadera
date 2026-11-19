// Armar una aspiración folicular (OPU) por raza (pedido del 19/11/2026). En el lote de donantes hay Gyr, Girolando y
// Nelore, y casi siempre se aspira una sola raza (a veces más de una el mismo día). Por cada raza elegida, la app arma un
// bloque con las vacas que se pueden aspirar:
// - primíparas y multíparas activas de esa raza, con RGD (las L.A. normalmente no se aspiran: se suman con una casilla
//   por raza o de a una);
// - vacías, o preñadas de 3 meses o menos;
// - con 30 días o más desde el parto (con menos, no);
// - nunca las «Pendiente de confirmación» (servidas sin diagnóstico) ni las de parto dudoso (debían parir y no tienen el
//   parto anotado).
// Las que no entran se muestran con el porqué, para sumarlas a mano si hace falta.
import type { Fecha } from './texto.ts';

/** Gestación máxima para aspirar: 3 meses. */
export const MAX_GESTACION_OPU = 91;
/** Días mínimos desde el parto para aspirar. */
export const MIN_POSPARTO_OPU = 30;
export const CATEGORIAS_OPU = ['Primípara', 'Multípara'];

export interface DonanteOpu {
  id: string;
  estado: string;
  sexo: string;
  categoria: string;
  raza: string;
  rgd: string;
  la: string;
  estadoRepro: string;
}

export interface InfoOpu {
  /** Días de gestación hoy (si está preñada y se sabe). */
  gestacion: number | null;
  /** Días desde el último parto (si se sabe). */
  diasParto: number | null;
  /** Debía parir y no tiene el parto anotado: la fecha en que debía parir. */
  partoDudoso: Fecha | null;
}

export interface EvaluacionOpu {
  /** Entra a la aspiración (sin contar lo que se agregó o quitó a mano). */
  entra: boolean;
  /** Es L.A. sin RGD. */
  la: boolean;
  /** Por qué no entra (vacío si entra). */
  motivo: string;
  /** Lo que se ve de su estado: «Vacía · 45 días posparto», «Preñada de 2,1 meses». */
  detalle: string;
}

const meses = (d: number) => `${String(Math.round((d / 30.4) * 10) / 10).replace('.', ',')} meses`;

/** ¿Es donante de la raza (primípara o multípara activa, con RGD o L.A.)? Las demás ni se muestran. */
export const esDonanteOpu = (a: DonanteOpu): boolean =>
  a.estado === 'Activo' && a.sexo !== 'Macho' && CATEGORIAS_OPU.includes(a.categoria) && (!!a.rgd.trim() || !!a.la.trim());

/** Si se puede aspirar hoy y, si no, por qué. `incluirLA` = la casilla «Sumar las L.A.» de su raza. */
export function evaluarOpu(a: DonanteOpu, info: InfoOpu, incluirLA: boolean): EvaluacionOpu {
  const la = !a.rgd.trim() && !!a.la.trim();
  const r = a.estadoRepro.trim();
  const post = info.diasParto !== null ? `${info.diasParto} días posparto` : '';
  let detalle = r || 'Sin estado reproductivo';
  let motivo = '';
  if (info.partoDudoso) motivo = `Parto dudoso: debía parir el ${info.partoDudoso.split('-').reverse().join('/')} y no tiene el parto anotado`;
  else if (/pendiente de confirmaci/i.test(r)) motivo = 'Pendiente de confirmación (servida sin diagnóstico)';
  else if (/preñ/i.test(r)) {
    if (info.gestacion === null) motivo = 'Preñada sin fecha de servicio: no se sabe de cuánto';
    else {
      detalle = `Preñada de ${meses(info.gestacion)}`;
      if (info.gestacion > MAX_GESTACION_OPU) motivo = `Preñada de ${meses(info.gestacion)} (más de 3)`;
    }
  } else if (/^vac|anestro/i.test(r)) detalle = [r, post].filter(Boolean).join(' · ');
  else motivo = r ? `Estado reproductivo «${r}»` : 'Sin estado reproductivo';
  if (!motivo && info.diasParto !== null && info.diasParto < MIN_POSPARTO_OPU) motivo = `Parió hace ${info.diasParto} días (menos de ${MIN_POSPARTO_OPU})`;
  if (!motivo && la && !incluirLA) motivo = 'L.A. (normalmente no se aspira)';
  return { entra: !motivo, la, motivo, detalle };
}

/** Las razas para elegir: las de las donantes, con Nelore, Gyr y Girolando primero. */
export function razasOpu(l: DonanteOpu[]): string[] {
  const orden = ['Nelore', 'Gyr', 'Girolando'];
  const r = [...new Set(l.filter(esDonanteOpu).map((a) => a.raza).filter(Boolean))];
  return r.sort((x, y) => (orden.indexOf(x) + 1 || 99) - (orden.indexOf(y) + 1 || 99) || x.localeCompare(y, 'es'));
}

export interface ManualOpu {
  /** Agregadas a mano (aunque no entren por la regla). */
  agregadas: Set<string>;
  /** Quitadas a mano. */
  quitadas: Set<string>;
}

/** La lista final: las que entran por la regla (más las L.A. si se pidió), sin las quitadas, más las agregadas. */
export function listaOpu<T extends DonanteOpu>(l: T[], razas: string[], incluirLA: Set<string>, info: (id: string) => InfoOpu, manual: ManualOpu): T[] {
  return l.filter((a) => esDonanteOpu(a) && razas.includes(a.raza)).filter((a) => {
    if (manual.quitadas.has(a.id)) return false;
    if (manual.agregadas.has(a.id)) return true;
    return evaluarOpu(a, info(a.id), incluirLA.has(a.raza)).entra;
  });
}

// ------------------------------------------------------------------ historial de aspiraciones (pedido del 19/11/2026)
// «¿Cuántas donantes Nelore llevan 4 aspiraciones?»: la recomendación es aspirar como máximo 4 veces seguidas y después
// servirla (inseminar o transferir) para preñarla. Se cuentan las aspiraciones desde su último servicio o parto.

/** Aspiraciones seguidas recomendadas como máximo antes de servir a la donante. */
export const MAX_ASPIRACIONES_SEGUIDAS = 4;

/** Una aspiración de una donante (de la planilla de donantes, de la manga o de una sesión de embriones). */
export interface AspiracionDonante {
  id: string;
  animal: string;
  fecha: Fecha;
  /** Trabajo (sesión) al que pertenece. */
  programa: string;
  empresa: string;
  tecnico: string;
  aspirados: number | null;
  viables: number | null;
}

/** Una sesión de aspiración (un trabajo en una fecha) con sus donantes y su producción. */
export interface SesionAspiracion {
  clave: string;
  programa: string;
  fecha: Fecha;
  empresas: string[];
  tecnicos: string[];
  /** Raza → donantes aspiradas de esa raza. */
  razas: [string, number][];
  donantes: number;
  /** Donantes con los ovocitos anotados. */
  conOvocitos: number;
  aspirados: number;
  viables: number;
  aspiraciones: AspiracionDonante[];
}

const sinRepetir = (l: string[]) => [...new Set(l.map((x) => x.trim()).filter(Boolean))];

/** Agrupa las aspiraciones por trabajo y fecha (lo más nuevo primero). Una donante cuenta una vez por sesión. */
export function sesionesAspiracion(l: AspiracionDonante[], razaDe: (animal: string) => string): SesionAspiracion[] {
  const por = new Map<string, AspiracionDonante[]>();
  for (const a of l) {
    const k = `${a.programa}|${a.fecha}`;
    const x = por.get(k);
    if (x) x.push(a); else por.set(k, [a]);
  }
  const out: SesionAspiracion[] = [];
  for (const [clave, l0] of por) {
    const una = new Map<string, AspiracionDonante>();
    for (const a of l0) { const ya = una.get(a.animal); if (!ya || (ya.aspirados === null && a.aspirados !== null)) una.set(a.animal, a); }
    const as = [...una.values()];
    const razas = new Map<string, number>();
    for (const a of as) { const r = razaDe(a.animal) || 'Sin raza'; razas.set(r, (razas.get(r) ?? 0) + 1); }
    out.push({
      clave, programa: as[0].programa, fecha: as[0].fecha,
      empresas: sinRepetir(as.map((a) => a.empresa)), tecnicos: sinRepetir(as.map((a) => a.tecnico)),
      razas: [...razas].sort((a, b) => b[1] - a[1]), donantes: as.length,
      conOvocitos: as.filter((a) => a.aspirados !== null || a.viables !== null).length,
      aspirados: as.reduce((s, a) => s + (a.aspirados ?? 0), 0), viables: as.reduce((s, a) => s + (a.viables ?? 0), 0),
      aspiraciones: as,
    });
  }
  return out.sort((a, b) => b.fecha.localeCompare(a.fecha) || a.programa.localeCompare(b.programa));
}

/** Lo de cada donante: sus aspiraciones (en el período) y cuántas lleva seguidas desde su último servicio o parto. */
export interface DonanteAspirada {
  animal: string;
  /** Aspiraciones dentro de lo que se eligió (fechas, sesiones). */
  enPeriodo: AspiracionDonante[];
  aspirados: number;
  viables: number;
  /** Aspiraciones con ovocitos anotados (para el promedio). */
  conOvocitos: number;
  ultima: Fecha | null;
  /** Aspiraciones seguidas sin servirla (desde su último servicio o parto), hasta hoy. */
  seguidas: number;
  /** Desde cuándo cuenta la serie (el servicio o parto que la cortó); null = nunca se sirvió ni parió. */
  corte: Fecha | null;
  /** Total histórico de aspiraciones. */
  total: number;
}

/**
 * Por donante. `todas` = su historial completo (para contar las seguidas), `periodo` = las que entran en el filtro.
 * `cortes(animal)` = fechas de servicios (inseminación, transferencia, monta) y partos: una aspiración después de la última
 * fecha de corte suma a la serie; un corte el mismo día que una aspiración la corta (se aspiró y se sirvió después).
 */
export function donantesAspiradas(todas: AspiracionDonante[], periodo: AspiracionDonante[], cortes: (animal: string) => Fecha[]): DonanteAspirada[] {
  const fechasDe = new Map<string, Fecha[]>();
  for (const a of todas) { const l = fechasDe.get(a.animal); if (l) { if (!l.includes(a.fecha)) l.push(a.fecha); } else fechasDe.set(a.animal, [a.fecha]); }
  const perDe = new Map<string, AspiracionDonante[]>();
  for (const a of periodo) { const l = perDe.get(a.animal); if (l) l.push(a); else perDe.set(a.animal, [a]); }
  const out: DonanteAspirada[] = [];
  for (const [animal, per] of perDe) {
    const fs = (fechasDe.get(animal) ?? []).sort();
    const corte = cortes(animal).filter((c) => !!c).sort().pop() ?? null;
    const seguidas = fs.filter((f) => !corte || f > corte).length;
    const conO = per.filter((a) => a.aspirados !== null || a.viables !== null);
    out.push({
      animal, enPeriodo: [...per].sort((a, b) => a.fecha.localeCompare(b.fecha)),
      aspirados: per.reduce((s, a) => s + (a.aspirados ?? 0), 0), viables: per.reduce((s, a) => s + (a.viables ?? 0), 0),
      conOvocitos: conO.length, ultima: fs.length ? fs[fs.length - 1] : null, seguidas, corte, total: fs.length,
    });
  }
  return out;
}

/** El número de aspiración seguida de cada aspiración (1.ª, 2.ª…) desde el corte anterior a ella. */
export function numeroEnSerie(fecha: Fecha, fechasDonante: Fecha[], cortes: Fecha[]): number {
  const corte = cortes.filter((c) => c < fecha).sort().pop() ?? null;
  return [...new Set(fechasDonante)].filter((f) => f <= fecha && (!corte || f > corte)).length;
}

/** Cuántas donantes llevan 1, 2, 3, 4 o más aspiraciones seguidas. */
export function distribucionSeguidas(l: DonanteAspirada[]): { n: number; donantes: number }[] {
  const m = new Map<number, number>();
  for (const d of l) { const k = Math.min(d.seguidas, MAX_ASPIRACIONES_SEGUIDAS); m.set(k, (m.get(k) ?? 0) + 1); }
  return [...m].map(([n, donantes]) => ({ n, donantes })).sort((a, b) => a.n - b.n);
}
