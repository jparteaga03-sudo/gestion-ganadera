// La gestación de un animal con todo lo que la app sabe: la estimación del veterinario al palpar (en la manga o en la
// ficha), la fecha de servicio y el parto probable de la ficha, y los servicios de la hoja de vida.
import type { Prenez } from '../../packages/reglas/src/gestacion.ts';
import { prenezActual, servicioEstimado } from '../../packages/reglas/src/gestacion.ts';
import { diasEntre } from '../../packages/reglas/src/texto.ts';
import type { Animal, EventoRepro, EventoTrabajo } from './tipos.ts';

/** La última gestación estimada al palpar (diagnóstico de la manga o de la ficha con los días estimados). */
export function estimacionDe(trabajos: EventoTrabajo[]): { palpacion: string; dias: number } | null {
  const l = trabajos
    .filter((e) => e.tipo === 'diagnostico' && e.fecha && typeof e.datos?.gestacionDias === 'number')
    .sort((x, y) => (x.fecha ?? '').localeCompare(y.fecha ?? ''));
  const u = l.pop();
  return u ? { palpacion: u.fecha!, dias: u.datos!.gestacionDias as number } : null;
}

/**
 * Preñez actual: el servicio que la preñó, el parto esperado y la gestación a `hoy`. `estimadaHoy` = la gestación que
 * se acaba de estimar en la manga (todavía no está en la ficha).
 */
export function prenezDe(a: Animal, eventos: EventoRepro[], trabajos: EventoTrabajo[], hoy: string, estimadaHoy?: { palpacion: string; dias: number } | null): Prenez | null {
  let estimada = estimadaHoy ?? null;
  if (!estimada) {
    const e = estimacionDe(trabajos);
    // vale si es lo más nuevo: después del último servicio y la ficha no dice otra cosa
    const ultServ = eventos.filter((x) => (x.tipo === 'inseminacion' || x.tipo === 'transferencia') && x.fecha).map((x) => x.fecha!).sort().pop();
    if (e && (!ultServ || e.palpacion >= ultServ)) {
      const s = servicioEstimado(e.palpacion, e.dias);
      if (!a.fechaServicio || Math.abs(diasEntre(a.fechaServicio, s)) <= 3) estimada = e;
    }
  }
  const evs = [
    ...eventos.map((e) => ({ id: e.id, tipo: e.tipo, fecha: e.fecha, resultado: e.resultado, toro: e.toro, donante: e.donante, vieneDe: e.vieneDe, programa: e.programa })),
  ];
  return prenezActual(a, evs, hoy, { estimada });
}
