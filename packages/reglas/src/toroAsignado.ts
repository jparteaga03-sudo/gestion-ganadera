// Toro asignado a una vaca (v0.9.9): el toro o semen elegido antes de la inseminación. Puede venir de la campaña
// (toro asignado a cada animal), del Día 0 en la manga, del Excel (TORO ASIGNADO PARA LA INSEMINACIÓN del protocolo) o
// de REPRODUCCIÓN › Toros asignados. Vale la asignación más nueva hecha después de su último servicio: una asignación
// de antes de la última inseminación ya se usó.
import type { Fecha } from './texto.ts';

export interface AsignacionToro {
  toro: string;
  fecha: Fecha | null;
  /** De dónde sale: «Campaña», «Día 0 en la manga», «Excel · IATF N.º 8», «Reproducción»… */
  origen: string;
}

export function toroAsignado(
  trabajos: { tipo: string; texto: string; fecha: Fecha | null; trabajo: string; origen: string }[],
  repro: { tipo: string; toro: string; fecha: Fecha | null; titulo: string; programa: string }[],
  op: { antesDe?: Fecha; campana?: string | null } = {},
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
    cand.push({ toro: e.texto.trim(), fecha: e.fecha, origen: e.origen.includes('Toros asignados') ? 'Reproducción' : `Manga · ${e.trabajo}` });
  }
  for (const e of repro) {
    if (e.tipo !== 'protocolo' || !e.toro || !e.fecha || e.fecha <= ultServ || e.fecha > limite || !/Día 0$/.test(e.titulo)) continue;
    cand.push({ toro: e.toro, fecha: e.fecha, origen: `Excel · ${e.programa}` });
  }
  cand.sort((a, b) => (a.fecha ?? '').localeCompare(b.fecha ?? ''));
  const u = cand[cand.length - 1];
  // la campaña manda si tiene toro (se asignó para ese protocolo); una asignación vacía = se quitó
  if (op.campana?.trim()) return { toro: op.campana.trim(), fecha: null, origen: 'Campaña' };
  return u && u.toro ? u : null;
}
