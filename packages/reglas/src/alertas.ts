// Alertas de un animal. Se calculan siempre a partir de los datos actuales:
// una alerta sigue mientras su causa siga (por ejemplo, el N.º de ternero repetido hasta corregirlo).
import type { Fecha } from './texto.ts';
import { fmt, numNorm } from './texto.ts';

export interface DatosAlerta {
  ternero: string;
  eid: string;
  lote: string;
  estado: string;
  raza: string;
  estadoRepro: string;
  partoProbable: Fecha | null;
  ultimoTrabajo: Fecha | null;
  baja: string;
}

export interface ContextoAlertas {
  hoy: Fecha;
  terneros: Map<string, number>;
  chips: Map<string, number>;
}

export const ALERTA = {
  terneroRepetido: 'N.º de ternero repetido (sigue hasta corregirlo)',
  chipRepetido: 'Chip repetido en dos animales (sigue hasta corregirlo)',
  paradero: 'Paradero por confirmar',
  razaPendiente: 'Raza pendiente',
  partoAtrasado: 'Parto atrasado',
} as const;

export function contextoAlertas(animales: Pick<DatosAlerta, 'ternero' | 'eid'>[], hoy: Fecha): ContextoAlertas {
  const terneros = new Map<string, number>();
  const chips = new Map<string, number>();
  for (const a of animales) {
    const t = numNorm(a.ternero);
    if (t) terneros.set(t, (terneros.get(t) ?? 0) + 1);
    if (a.eid.length === 15) chips.set(a.eid, (chips.get(a.eid) ?? 0) + 1);
  }
  return { hoy, terneros, chips };
}

export function estaPrenada(estadoRepro: string): boolean {
  return estadoRepro.toUpperCase().replaceAll(' ', '').includes('PREÑ');
}

/**
 * Alertas del animal. Con incluirBaja (como en el importador v0.3) se agrega «Muerto: …» a los animales con baja;
 * la app la muestra aparte, porque no es algo por resolver.
 */
export function alertasDe(a: DatosAlerta, ctx: ContextoAlertas, op: { incluirBaja?: boolean } = {}): string[] {
  const al: string[] = [];
  const t = numNorm(a.ternero);
  if (t && (ctx.terneros.get(t) ?? 0) > 1) al.push(ALERTA.terneroRepetido);
  if (a.eid.length === 15 && (ctx.chips.get(a.eid) ?? 0) > 1) al.push(ALERTA.chipRepetido);
  if (a.lote === 'DESCONOCIDO' && a.estado === 'Activo') {
    al.push(ALERTA.paradero + (a.ultimoTrabajo ? ' · Último trabajo ' + fmt(a.ultimoTrabajo) : ''));
  }
  if (a.raza === 'Pendiente') al.push(ALERTA.razaPendiente);
  if (estaPrenada(a.estadoRepro) && a.partoProbable && a.partoProbable < ctx.hoy) al.push(ALERTA.partoAtrasado);
  if (a.estado !== 'Activo' && op.incluirBaja !== false) al.push(a.estado + ': ' + a.baja);
  return al;
}

/** Tipo de alerta (para contar y filtrar): sin el detalle después de « · », «:» o « (». */
export function tipoAlerta(texto: string): string {
  if (texto.startsWith(ALERTA.paradero)) return ALERTA.paradero;
  if (texto === ALERTA.terneroRepetido) return 'N.º de ternero repetido';
  if (texto === ALERTA.chipRepetido) return 'Chip repetido';
  const i = texto.indexOf(':');
  return i > 0 ? texto.slice(0, i) : texto;
}
