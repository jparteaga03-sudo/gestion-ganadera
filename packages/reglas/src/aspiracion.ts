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
