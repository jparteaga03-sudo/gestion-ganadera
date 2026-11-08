// Toro asignado a una vaca (v0.9.9): el toro o semen elegido antes de la inseminación. Puede venir de la campaña
// (toro asignado a cada animal), del Día 0 en la manga, del Excel (TORO ASIGNADO PARA LA INSEMINACIÓN del protocolo) o
// de REPRODUCCIÓN › Toros asignados. Vale la asignación más nueva hecha después de su último servicio: una asignación
// de antes de la última inseminación ya se usó.
import type { Fecha } from './texto.ts';
import { limpiarToro } from './importador.ts';

/** Tipo de semen (pedido del 06/11/2026): convencional o sexado. Vacío = no se anotó. */
export const TIPOS_SEMEN = ['Convencional', 'Sexado'] as const;
export type TipoSemen = '' | (typeof TIPOS_SEMEN)[number];

/** Lee el tipo de semen de un dato guardado o, si no hay, del nombre del toro («… SEXADO»). */
export function semenDe(v: unknown, toro = ''): TipoSemen {
  const s = typeof v === 'string' ? v.trim().toLowerCase() : '';
  if (s.startsWith('sex')) return 'Sexado';
  if (s.startsWith('conv')) return 'Convencional';
  return /sexad/i.test(toro) ? 'Sexado' : '';
}

/** El tipo de semen de un servicio: lo anotado (datos.semen o «Semen sexado» en el detalle) o el nombre del toro. */
export function semenDelServicio(e: { detalle?: string; toro?: string; datos?: Record<string, unknown> | null }): TipoSemen {
  const d = semenDe(e.datos?.semen);
  if (d) return d;
  const m = /Semen (convencional|sexado)/i.exec(e.detalle ?? '');
  return m ? semenDe(m[1]) : semenDe(null, e.toro ?? '');
}

/** «Coromandel (RGD …) · Semen sexado» (sin el tipo si no se anotó). */
export const conSemen = (toro: string, semen: TipoSemen | undefined) => (semen ? `${toro}${toro ? ' · ' : ''}Semen ${semen.toLowerCase()}` : toro);

export interface AsignacionToro {
  toro: string;
  semen: TipoSemen;
  fecha: Fecha | null;
  /** De dónde sale: «Campaña», «Día 0 en la manga», «Excel · IATF N.º 8», «Reproducción»… */
  origen: string;
}

export function toroAsignado(
  trabajos: { tipo: string; texto: string; fecha: Fecha | null; trabajo: string; origen: string; datos?: Record<string, unknown> | null }[],
  repro: { tipo: string; toro: string; fecha: Fecha | null; titulo: string; programa: string }[],
  op: { antesDe?: Fecha; campana?: string | null; campanaSemen?: string | null } = {},
): AsignacionToro | null {
  const limite = op.antesDe ?? '9999-12-31';
  // el último servicio antes de hoy: lo asignado antes ya se usó
  const servs = [
    ...repro.filter((e) => (e.tipo === 'inseminacion' || e.tipo === 'transferencia') && e.fecha && e.fecha < limite).map((e) => e.fecha!),
    ...trabajos.filter((e) => e.tipo === 'servicio' && e.fecha && e.fecha < limite).map((e) => e.fecha!),
  ].sort();
  const ultServ = servs[servs.length - 1] ?? '';
  const cand: AsignacionToro[] = [];
  for (const e of trabajos) {
    if (e.tipo !== 'toro' || !e.fecha || e.fecha <= ultServ || e.fecha > limite) continue;
    cand.push({ toro: limpiarToro(e.texto), semen: semenDe(e.datos?.semen, e.texto), fecha: e.fecha, origen: e.origen.includes('Toros asignados') ? 'Reproducción' : `Manga · ${e.trabajo}` });
  }
  for (const e of repro) {
    if (e.tipo !== 'protocolo' || !e.toro || !e.fecha || e.fecha <= ultServ || e.fecha > limite || !/Día 0$/.test(e.titulo)) continue;
    cand.push({ toro: limpiarToro(e.toro), semen: semenDe(null, e.toro), fecha: e.fecha, origen: `Excel · ${e.programa}` });
  }
  cand.sort((a, b) => (a.fecha ?? '').localeCompare(b.fecha ?? ''));
  const u = cand[cand.length - 1];
  // la campaña manda si tiene toro (se asignó para ese protocolo); una asignación vacía = se quitó
  if (op.campana?.trim()) return { toro: limpiarToro(op.campana), semen: semenDe(op.campanaSemen, op.campana), fecha: null, origen: 'Campaña' };
  return u && u.toro ? u : null;
}
