// Gestación de una vaca preñada (v0.9.8): el servicio que la preñó, la fecha esperada de parto y el tiempo de gestación
// a la fecha. Cuando no hay fecha de servicio, el veterinario estima la gestación al palpar (en meses o días) y de ahí
// se calcula una fecha de servicio estimada (fecha de la palpación − gestación) y el parto (servicio + 290 días).
// Decisión del 11/11/2026: la gestación es de 290 días (antes 283); desde la transferencia, 283 (el embrión ya tiene 7).
import type { Fecha } from './texto.ts';
import { diasEntre, fmt, sumarDias } from './texto.ts';

export const DIAS_GESTACION = 290;
/** El embrión transferido ya tiene 7 días: parto = transferencia + 283. */
export const DIAS_EMBRION = 7;
export const DIAS_GESTACION_TE = DIAS_GESTACION - DIAS_EMBRION;
/** Gestación desde el servicio: 290 días; desde una transferencia de embrión, 283. */
export const diasGestacion = (tipo: string): number => (tipo === 'transferencia' ? DIAS_GESTACION_TE : DIAS_GESTACION);
/** La gestación que usaba la app (y la fórmula del Excel del dueño) hasta el 11/11/2026. */
export const DIAS_GESTACION_ANTERIOR = 283;

/**
 * El parto probable de la ficha con la gestación de 290 días: si es exactamente fecha de servicio + 283 (la fórmula del
 * Excel y de la app hasta el 11/11/2026) y no es FIV ni TE, pasa a servicio + 290. Sin parto probable y preñada: servicio
 * + 290 (o + 283 en FIV / TE). Lo demás queda como está (el dueño lo escribió así).
 */
export function partoProbableAjustado(a: { fechaServicio: Fecha | null; partoProbable: Fecha | null; estadoRepro: string }): Fecha | null {
  const te = /FIV|\bTE\b|transfer/i.test(a.estadoRepro);
  if (a.partoProbable && a.fechaServicio && !te && diasEntre(a.fechaServicio, a.partoProbable) === DIAS_GESTACION_ANTERIOR) return sumarDias(a.fechaServicio, DIAS_GESTACION);
  return a.partoProbable;
}
export const DIAS_POR_MES = 30.4;

/**
 * Lo que escribe el veterinario: «5» o «5,5» = meses; «150 d», «150 días» = días; «5 m», «5 meses» = meses.
 * Devuelve los días de gestación (10 a 300) o un error en palabras simples.
 */
export function leerGestacion(txt: string): { ok: true; dias: number } | { ok: false; error: string } {
  const t = txt.trim().toLowerCase().replace(',', '.');
  if (!t) return { ok: false, error: 'Escribe los meses (por ejemplo 5 o 5,5) o los días (150 d).' };
  const m = /^(\d+(?:\.\d+)?)\s*(d|dia|dias|día|días|m|mes|meses)?$/.exec(t);
  if (!m) return { ok: false, error: 'No se entiende. Escribe los meses (5 o 5,5) o los días (150 d).' };
  const n = Number(m[1]);
  const enDias = !!m[2] && m[2].startsWith('d');
  const dias = Math.round(enDias ? n : n * DIAS_POR_MES);
  if (dias < 25 || dias > 300) return { ok: false, error: 'La gestación tiene que estar entre 1 y 9,5 meses (25 a 300 días).' };
  return { ok: true, dias };
}

/** Fecha de servicio estimada a partir de la gestación que se estimó en una palpación. */
export const servicioEstimado = (palpacion: Fecha, dias: number): Fecha => sumarDias(palpacion, -dias);

/** «5 meses y 12 días» (o «20 días»). */
export function textoGestacion(dias: number): string {
  const meses = Math.floor(dias / DIAS_POR_MES);
  const resto = Math.round(dias - meses * DIAS_POR_MES);
  if (!meses) return `${dias} ${dias === 1 ? 'día' : 'días'}`;
  return `${meses} ${meses === 1 ? 'mes' : 'meses'}${resto ? ` y ${resto} ${resto === 1 ? 'día' : 'días'}` : ''}`;
}

export interface EventoServicio {
  id: string;
  tipo: string;
  fecha: Fecha | null;
  resultado: string;
  toro: string;
  donante?: string;
  vieneDe: string | null;
  programa?: string;
}

export interface Prenez {
  /** Fecha del servicio que la preñó (o la estimada). */
  servicio: Fecha;
  /** IATF, IA, FIV, TE, monta… o vacío si no se sabe. */
  metodo: string;
  toro: string;
  programa: string;
  /** Fecha esperada de parto. */
  parto: Fecha;
  /** Días de gestación a la fecha pedida. */
  dias: number;
  texto: string;
  /** Días que faltan para el parto (negativo = ya pasó la fecha). */
  faltan: number;
  /** De dónde sale: la estimación del veterinario, la ficha (fecha de servicio o parto probable) o el servicio de la hoja de vida. */
  fuente: 'estimada' | 'ficha' | 'servicio';
  /** Estimada al palpar: fecha de la palpación y la gestación que se dijo. */
  estimada?: { palpacion: Fecha; dias: number };
}

const metodoDe = (e: EventoServicio | undefined): string =>
  !e ? '' : e.tipo === 'transferencia' ? (e.donante ? 'FIV' : 'TE') : e.tipo === 'monta' ? 'Monta natural' : /IATF/i.test(e.programa ?? '') ? 'IATF' : 'IA';

/**
 * El servicio que preñó a una vaca preñada, el parto esperado y la gestación a la fecha `hoy`:
 * 1) una estimación del veterinario (palpación de hoy o guardada), 2) la fecha de servicio o el parto probable de la ficha
 * (con el método y el toro del servicio de ese día, si está en la hoja de vida), 3) el último servicio de la hoja de vida
 * con diagnóstico de preñez (o sin un «vacía» después), de los últimos 300 días y sin un parto después.
 */
export function prenezActual(
  a: { fechaServicio: Fecha | null; partoProbable: Fecha | null },
  eventos: EventoServicio[],
  hoy: Fecha,
  op: { estimada?: { palpacion: Fecha; dias: number } | null; ultimoParto?: Fecha | null } = {},
): Prenez | null {
  const servs = eventos.filter((e) => (e.tipo === 'inseminacion' || e.tipo === 'transferencia' || e.tipo === 'monta') && e.fecha && e.fecha <= hoy)
    .sort((x, y) => x.fecha!.localeCompare(y.fecha!));
  const diagDe = (s: EventoServicio) => eventos.find((e) => e.vieneDe === s.id && (e.tipo === 'diagnostico' || e.tipo === 'control'));
  const armar = (servicio: Fecha, parto: Fecha, fuente: Prenez['fuente'], e?: EventoServicio, estimada?: Prenez['estimada']): Prenez | null => {
    const dias = diasEntre(servicio, hoy);
    if (dias < 0) return null;
    return {
      servicio, parto, dias, texto: textoGestacion(dias), faltan: diasEntre(hoy, parto), fuente, estimada,
      metodo: metodoDe(e), toro: e?.toro ?? '', programa: e?.programa ?? '',
    };
  };
  if (op.estimada) {
    const s = servicioEstimado(op.estimada.palpacion, op.estimada.dias);
    return armar(s, sumarDias(s, DIAS_GESTACION), 'estimada', undefined, op.estimada);
  }
  if (a.fechaServicio || a.partoProbable) {
    const cerca = (f: Fecha) => servs.filter((e) => Math.abs(diasEntre(e.fecha!, f)) <= 3).pop();
    let e = a.fechaServicio ? cerca(a.fechaServicio) : undefined;
    if (!e && a.partoProbable) e = cerca(sumarDias(a.partoProbable, -DIAS_GESTACION)) ?? cerca(sumarDias(a.partoProbable, -(DIAS_GESTACION - DIAS_EMBRION)));
    const te = e?.tipo === 'transferencia';
    const largo = te ? DIAS_GESTACION - DIAS_EMBRION : DIAS_GESTACION;
    const servicio = a.fechaServicio ?? sumarDias(a.partoProbable!, -largo);
    const parto = a.partoProbable ?? sumarDias(servicio, largo);
    const r = armar(servicio, parto, 'ficha', e);
    if (r) return r;
  }
  for (let k = servs.length - 1; k >= 0; k--) {
    const s = servs[k];
    if (diasEntre(s.fecha!, hoy) > 300) break;
    if (op.ultimoParto && op.ultimoParto >= s.fecha!) break;
    const d = diagDe(s);
    if (d && !d.resultado.startsWith('Preñada')) continue;
    // sin diagnóstico: solo si no hay un «vacía» después
    if (!d && eventos.some((e) => (e.tipo === 'diagnostico' || e.tipo === 'control') && e.fecha && e.fecha > s.fecha! && /vac/i.test(e.resultado))) continue;
    const largo = s.tipo === 'transferencia' ? DIAS_GESTACION - DIAS_EMBRION : DIAS_GESTACION;
    return armar(s.fecha!, sumarDias(s.fecha!, largo), 'servicio', s);
  }
  return null;
}

/** «IATF el 23/02/2026 con El Criador» (lo que se sabe del servicio). */
export function textoServicio(p: Prenez): string {
  if (p.fuente === 'estimada') return `Estimado al palpar el ${fmt(p.estimada!.palpacion)}: ${fmt(p.servicio)}`;
  return [p.metodo ? `${p.metodo} el ${fmt(p.servicio)}` : fmt(p.servicio), p.toro ? `con ${p.toro}` : '', p.fuente === 'ficha' && !p.metodo ? '(fecha de la ficha)' : ''].filter(Boolean).join(' ');
}
