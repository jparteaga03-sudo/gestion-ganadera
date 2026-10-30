// Estado productivo de las vacas de ordeño (pedido del dueño del 29/10/2026). Las funciones no se tocan nunca: una vaca
// con la función Ordeño la conserva aunque esté seca. Este dato dice si hoy está En producción o Seca, y desde cuándo.
// Cambia solo con lo último que pasó: un control lechero con litros (En producción) o marcado Seca, el trabajo aislado
// «Secado» o «Secar ahora» de la manga (Seca), un parto (En producción) o la corrección a mano con el lápiz.
// También los días desde el parto y los días abierta (del parto al servicio que la preñó, o hasta hoy si no está preñada).
import type { Fecha } from './texto.ts';
import { diasEntre } from './texto.ts';

export type EstadoProductivo = 'En producción' | 'Seca' | 'Sin dato';
export const ESTADOS_PRODUCTIVOS: EstadoProductivo[] = ['En producción', 'Seca', 'Sin dato'];

export interface HitoProductivo {
  fecha: Fecha;
  estado: 'En producción' | 'Seca';
  /** De dónde sale: «Control lechero», «Secado», «Parto», «Corrección a mano». */
  fuente: string;
}

export interface SituacionProductiva {
  estado: EstadoProductivo;
  desde: Fecha | null;
  fuente: string;
}

/** El estado de hoy con lo último que pasó (el mismo día: el orden de la lista, el parto primero). */
export function estadoProductivo(hitos: HitoProductivo[], hoy: Fecha): SituacionProductiva {
  const l = hitos.map((h, i) => ({ h, i })).filter((x) => x.h.fecha && x.h.fecha <= hoy)
    .sort((a, b) => a.h.fecha.localeCompare(b.h.fecha) || Number(b.h.fuente === 'Parto') - Number(a.h.fuente === 'Parto') || a.i - b.i);
  let r: SituacionProductiva = { estado: 'Sin dato', desde: null, fuente: '' };
  for (const { h } of l) {
    if (h.estado !== r.estado) r = { estado: h.estado, desde: h.fecha, fuente: h.fuente };
    else r = { ...r, fuente: h.fuente };
  }
  return r;
}

/** Los hitos de una vaca: sus datos de leche, secados, correcciones (eventos de trabajo) y sus partos. */
export function hitosProductivos(trabajos: { tipo: string; fecha: Fecha | null; texto: string; valor: number | null }[], partos: Fecha[]): HitoProductivo[] {
  const h: HitoProductivo[] = partos.map((f) => ({ fecha: f, estado: 'En producción', fuente: 'Parto' }));
  for (const e of trabajos) {
    if (!e.fecha) continue;
    if (e.tipo === 'leche') {
      if (/seca/i.test(e.texto)) h.push({ fecha: e.fecha, estado: 'Seca', fuente: 'Control lechero' });
      else if ((e.valor ?? 0) > 0 || /producci/i.test(e.texto)) h.push({ fecha: e.fecha, estado: 'En producción', fuente: 'Control lechero' });
    } else if (e.tipo === 'secado') h.push({ fecha: e.fecha, estado: 'Seca', fuente: 'Secado' });
    else if (e.tipo === 'estadoProductivo' && (e.texto === 'Seca' || e.texto === 'En producción')) h.push({ fecha: e.fecha, estado: e.texto, fuente: 'Corrección a mano' });
  }
  return h;
}

/** «Seca desde el 29/10/2026». */
export function textoProductivo(s: SituacionProductiva, fmt: (f: Fecha) => string): string {
  return s.estado === 'Sin dato' ? 'Sin dato' : `${s.estado}${s.desde ? ` desde el ${fmt(s.desde)}` : ''}`;
}

/** Días desde el último parto (null si no se sabe). */
export const diasDesdeParto = (parto: Fecha | null, hoy: Fecha): number | null => (parto && parto <= hoy ? diasEntre(parto, hoy) : null);

/**
 * Días abierta: del último parto al servicio que la preñó; si no está preñada, del parto a hoy. Sin parto conocido, null.
 */
export function diasAbierta(parto: Fecha | null, servicioPrenez: Fecha | null, hoy: Fecha): number | null {
  if (!parto || parto > hoy) return null;
  if (servicioPrenez && servicioPrenez > parto) return diasEntre(parto, servicioPrenez);
  return diasEntre(parto, hoy);
}

/** ¿Es de ordeño? (función Ordeño; las funciones no cambian aunque esté seca). */
export const esDeOrdeno = (a: { funciones: string[] }) => a.funciones.some((f) => /orde[ñn]o/i.test(f));
