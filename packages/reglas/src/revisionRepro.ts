// Revisión de la hoja de vida reproductiva contra los partos (v0.9.22, pedidos del dueño del 01/11/2026):
// - Error de diagnóstico: una vaca diagnosticada VACÍA que pare antes de lo que tarda una gestación (240 días o menos
//   después del diagnóstico) estaba preñada. Ese «vacía» no es un aborto ni un servicio perdido: el ternero se atribuye
//   al servicio que cuadra con el parto (IA o monta 265–310 días antes; transferencia 250–305) o, si no hay ninguno, a
//   un servicio no registrado (monta natural; se estima el parto − 290 días).
// - Registro imposible: un servicio anotado entre el servicio que la preñó y el parto (la vaca estaba preñada; con la
//   prostaglandina del protocolo habría abortado). No cuenta en estadísticas, candidatas ni análisis; se puede anular.
// Reglas puras: no cambian nada guardado; la app muestra los eventos corregidos con su explicación.
import type { Fecha } from './texto.ts';
import { diasEntre, fmt, sumarDias } from './texto.ts';

export interface EvRev {
  id: string;
  animal: string;
  tipo: string;
  fecha: Fecha | null;
  resultado: string;
  toro: string;
}

const esServicio = (t: string) => t === 'inseminacion' || t === 'transferencia' || t === 'monta';
const esVaciaDiag = (e: EvRev) => (e.tipo === 'diagnostico' || e.tipo === 'control') && /^vac[ií]a/i.test(e.resultado.trim());

/** Días de gestación con que un servicio explica un parto. */
// 25/11/2026: hasta 310 días (IA y monta) y 305 desde la transferencia: una Gyr de FIV parió 297 días después de la transferencia
export const GESTACION = { ia: [265, 310] as const, te: [250, 305] as const };
/** Un parto hasta 240 días después de un diagnóstico vacío = estaba preñada (la gestación más corta es más larga). */
export const DIAS_PRENADA_SEGURO = 240;
/** Días que se restan al parto para estimar un servicio no registrado. */
export const GESTACION_ESTIMADA = 290;

export function cuadraConParto(tipo: string, servicio: Fecha, parto: Fecha): boolean {
  const d = diasEntre(servicio, parto);
  const [a, b] = tipo === 'transferencia' ? GESTACION.te : GESTACION.ia;
  return d >= a && d <= b;
}

export interface ErrorDiagnostico {
  animal: string;
  /** El diagnóstico que dijo vacía. */
  diagnostico: EvRev;
  parto: Fecha;
  /** El servicio que la preñó (null = no registrado). */
  servicio: EvRev | null;
}

export interface ServicioImposible {
  animal: string;
  servicio: EvRev;
  /** El servicio que la preñó (null = no registrado) y el parto que lo confirma. */
  prenadaDe: EvRev | null;
  parto: Fecha;
}

export interface ServicioNoRegistrado {
  animal: string;
  parto: Fecha;
  /** Parto − 290 días (aproximado). */
  estimado: Fecha;
}

export interface RevisionRepro {
  errores: ErrorDiagnostico[];
  imposibles: ServicioImposible[];
  sinServicio: ServicioNoRegistrado[];
}

/**
 * `nacimientos`: fechas de parto de cada vaca (sus crías y los partos de NACIMIENTOS). Un parto sin servicio que cuadre
 * se informa como «servicio no registrado» solo si la vaca estaba en control (un servicio o diagnóstico en los 300
 * días anteriores): las de monta natural sin registros no se llenan de avisos.
 */
export function revisarRepro(evs: EvRev[], nacimientos: Map<string, Fecha[]>): RevisionRepro {
  const porAnimal = new Map<string, EvRev[]>();
  for (const e of evs) if (e.fecha) { const l = porAnimal.get(e.animal); if (l) l.push(e); else porAnimal.set(e.animal, [e]); }
  const out: RevisionRepro = { errores: [], imposibles: [], sinServicio: [] };
  for (const [animal, partos0] of nacimientos) {
    const l = porAnimal.get(animal) ?? [];
    const servs = l.filter((e) => esServicio(e.tipo)).sort((a, b) => a.fecha!.localeCompare(b.fecha!));
    const partos = [...new Set(partos0)].sort();
    const vistos = new Set<string>();
    partos.forEach((n, i) => {
      // mellizos o el mismo parto anotado dos veces: un solo parto
      if (i > 0 && diasEntre(partos[i - 1], n) < 200) return;
      const antes = partos.filter((p) => p < n && diasEntre(p, n) >= 200).pop() ?? null;
      // el servicio que la preñó: el último que cuadra con el parto (si se volvió a servir 21 días después, el segundo)
      const preno = servs.filter((s) => s.fecha! < n && (!antes || s.fecha! > antes) && cuadraConParto(s.tipo, s.fecha!, n)).pop() ?? null;
      // servicios anotados mientras estaba preñada: después del que la preñó (o, si fue un servicio no registrado, menos
      // de 240 días antes del parto) y antes del parto
      for (const s of servs) {
        if (s.fecha! >= n || vistos.has(s.id) || (antes && s.fecha! <= antes)) continue;
        if (diasEntre(s.fecha!, n) >= DIAS_PRENADA_SEGURO) continue;
        if (preno && (s.fecha! <= preno.fecha! || diasEntre(preno.fecha!, s.fecha!) <= 5)) continue; // doble inseminación = el mismo servicio
        vistos.add(s.id);
        out.imposibles.push({ animal, servicio: s, prenadaDe: preno, parto: n });
      }
      for (const d of l) {
        if (!esVaciaDiag(d) || d.fecha! >= n || diasEntre(d.fecha!, n) > DIAS_PRENADA_SEGURO || vistos.has(d.id)) continue;
        if (antes && d.fecha! <= antes) continue;
        vistos.add(d.id);
        out.errores.push({ animal, diagnostico: d, parto: n, servicio: preno });
      }
      if (!preno) {
        const desde = sumarDias(n, -300);
        const enControl = l.some((e) => e.fecha! >= desde && e.fecha! < n && (esServicio(e.tipo) || e.tipo === 'diagnostico' || e.tipo === 'control'));
        if (enControl) out.sinServicio.push({ animal, parto: n, estimado: sumarDias(n, -GESTACION_ESTIMADA) });
      }
    });
  }
  return out;
}

/** «Se anotó vacía, pero parió el 07/08/2026 (45 días después): estaba preñada del servicio del 03/11/2025 (Coromandel)». */
export function textoErrorDiagnostico(x: ErrorDiagnostico): string {
  const d = diasEntre(x.diagnostico.fecha!, x.parto);
  const s = x.servicio
    ? `Estaba preñada del servicio del ${fmt(x.servicio.fecha)}${x.servicio.toro ? ` (${x.servicio.toro})` : ''}`
    : `Estaba preñada de un servicio no registrado (monta natural, aprox. ${fmt(sumarDias(x.parto, -GESTACION_ESTIMADA))})`;
  return `Se anotó vacía, pero parió el ${fmt(x.parto)} (${d} ${d === 1 ? 'día' : 'días'} después): ${s}`;
}

/** «Estaba preñada del servicio del 03/11/2025 y parió el 18/08/2026: este servicio no pudo ocurrir». */
export function textoImposible(x: ServicioImposible): string {
  const de = x.prenadaDe
    ? `del servicio del ${fmt(x.prenadaDe.fecha)}${x.prenadaDe.toro ? ` (${x.prenadaDe.toro})` : ''}`
    : `de un servicio no registrado (aprox. ${fmt(sumarDias(x.parto, -GESTACION_ESTIMADA))})`;
  return `Estaba preñada ${de} y parió el ${fmt(x.parto)}: este servicio no pudo ocurrir (un protocolo con prostaglandina la habría hecho abortar). Revisa tu registro`;
}

/** Clave de un evento reproductivo para anularlo desde la app (sobrevive a volver a pasar el Excel). */
export const claveAnulacion = (e: { animal: string; tipo: string; fecha: Fecha | null }) => `${e.animal}|${e.tipo}|${e.fecha ?? ''}`;

/** Tipo del evento de trabajo con que el dueño anula un registro reproductivo (datos.clave = `claveAnulacion`). */
export const TIPO_ANULADO = 'reproAnulado';

/** El servicio que explica un parto (el último que cuadra con la gestación), o null. */
export function servicioDelParto<T extends { tipo: string; fecha: Fecha | null }>(eventos: T[], parto: Fecha): T | null {
  return eventos.filter((e) => esServicio(e.tipo) && e.fecha && e.fecha < parto && cuadraConParto(e.tipo, e.fecha, parto)).sort((a, b) => a.fecha!.localeCompare(b.fecha!)).pop() ?? null;
}

/** «Del servicio del 03/11/2025 (Coromandel)» o «Servicio no registrado (monta natural, aprox. 26/09/2025)». */
export function textoServicioDelParto(eventos: { tipo: string; fecha: Fecha | null; toro: string; titulo?: string }[], parto: Fecha): string {
  const s = servicioDelParto(eventos, parto);
  if (!s) return `Servicio no registrado (monta natural, aprox. ${fmt(sumarDias(parto, -GESTACION_ESTIMADA))})`;
  if (s.tipo === 'monta' && !s.toro) return `Servicio no registrado (monta natural, aprox. ${fmt(s.fecha)})`;
  return `Del servicio del ${fmt(s.fecha)}${s.toro ? ` (${s.toro})` : ''}`;
}

// ------------------------------------------------------------------ la gestación palpada contra la hoja de vida
// Pedido del dueño (23/11/2026): «crea un mecanismo que reconozca estos errores y los corrija cuando se presenten, evitando
// aumentar el recuento de abortos a vacas que sí están preñadas». Una palpación con gestación estimada (manga o lápiz) dice
// cuándo se preñó la vaca: concepción = palpación − días (con ±20 días de margen, decisión del dueño). Con eso:
// - un «vacía» o un aborto anotado entre la concepción y la palpación es imposible (estaba preñada): error de diagnóstico;
// - un «preñada» anterior a la concepción, de un servicio viejo, sin parto ni vacío de por medio, también es un error de
//   diagnóstico (decisión del dueño: no se cuenta como aborto);
// - la preñez de hoy se enlaza al servicio que cuadra con la concepción; si no hay ninguno, a una monta natural no
//   registrada (aprox.);
// - un servicio anotado mientras ya estaba preñada (después de la concepción) es un registro imposible.

/** Margen de la concepción estimada al palpar (días antes y después). */
export const MARGEN_CONCEPCION = 20;
/** Días desde la concepción para que una palpación ya la hubiera encontrado preñada. */
const DETECTABLE = 35;
/** Una gestación palpada de menos días no se usa para corregir (muy temprana). */
const MIN_DIAS_PALPADOS = 45;

export interface Palpacion {
  id: string;
  animal: string;
  fecha: Fecha;
  dias: number;
}

export interface ErrorPorGestacion {
  animal: string;
  evento: EvRev;
  /** «vacia»: se anotó vacía o aborto estando preñada; «prenada»: se anotó preñada de un servicio que no la preñó. */
  que: 'vacia' | 'prenada';
  palpacion: Palpacion;
  concepcion: Fecha;
}

export interface PrenezPalpada {
  animal: string;
  palpacion: Palpacion;
  concepcion: Fecha;
  /** El servicio que la preñó (el que cuadra con la concepción); null = monta natural no registrada. */
  servicio: EvRev | null;
}

export interface RevisionGestacion {
  errores: ErrorPorGestacion[];
  imposibles: ServicioImposible[];
  prenadas: PrenezPalpada[];
}

const esPrenadaDiag = (e: EvRev) => (e.tipo === 'diagnostico' || e.tipo === 'control') && /^preñ/i.test(e.resultado.trim());
const esPerdida = (e: EvRev) => esVaciaDiag(e) || ((e.tipo === 'control' || e.tipo === 'aborto' || e.tipo === 'diagnostico') && /abort/i.test(e.resultado));

/** Concepción estimada por una palpación (el día del servicio; en una transferencia, el embrión ya tenía 7 días). */
export const concepcionDe = (p: Pick<Palpacion, 'fecha' | 'dias'>): Fecha => sumarDias(p.fecha, -p.dias);

/**
 * Revisa la hoja de vida de cada vaca contra sus palpaciones con gestación. Se usa la palpación más nueva de cada preñez
 * (dos palpaciones con concepciones a menos de 45 días son la misma preñez). `nacimientos` = fechas de parto de cada vaca:
 * un parto entre medio separa preñeces.
 */
export function revisarPorGestacion(evs: EvRev[], palpaciones: Palpacion[], nacimientos: Map<string, Fecha[]>): RevisionGestacion {
  const porAnimal = new Map<string, EvRev[]>();
  for (const e of evs) if (e.fecha) { const l = porAnimal.get(e.animal); if (l) l.push(e); else porAnimal.set(e.animal, [e]); }
  const palpPor = new Map<string, Palpacion[]>();
  for (const p of palpaciones) if (p.dias >= MIN_DIAS_PALPADOS) palpPor.set(p.animal, [...(palpPor.get(p.animal) ?? []), p]);
  const out: RevisionGestacion = { errores: [], imposibles: [], prenadas: [] };
  const vistos = new Set<string>();
  for (const [animal, ps0] of palpPor) {
    const l = (porAnimal.get(animal) ?? []).sort((a, b) => a.fecha!.localeCompare(b.fecha!));
    const partos = [...new Set(nacimientos.get(animal) ?? [])].sort();
    // una palpación por preñez: la más nueva
    const ps = [...ps0].sort((a, b) => b.fecha.localeCompare(a.fecha));
    const usadas: Palpacion[] = [];
    for (const p of ps) if (!usadas.some((u) => Math.abs(diasEntre(concepcionDe(u), concepcionDe(p))) < 45)) usadas.push(p);
    for (const p of usadas) {
      const c = concepcionDe(p);
      const parioEntre = (a: Fecha, b: Fecha) => partos.some((n) => n > a && n < b);
      // si parió después de la concepción y antes de la palpación, la palpación no es de esa preñez (dato raro): no se toca
      if (parioEntre(c, p.fecha)) continue;
      // 1) vacíos y abortos imposibles: entre la concepción (ya detectable) y la palpación
      for (const e of l) {
        if (vistos.has(e.id) || !esPerdida(e)) continue;
        if (e.fecha! > sumarDias(c, MARGEN_CONCEPCION + DETECTABLE) && e.fecha! < p.fecha) {
          vistos.add(e.id);
          out.errores.push({ animal, evento: e, que: 'vacia', palpacion: p, concepcion: c });
        }
      }
      // 2) el servicio que la preñó: el más cercano a la concepción, dentro del margen (transferencia: 7 días después)
      const servs = l.filter((e) => esServicio(e.tipo));
      const cerca = servs.map((s) => ({ s, d: Math.abs(diasEntre(c, s.tipo === 'transferencia' ? sumarDias(s.fecha!, -7) : s.fecha!)) }))
        .filter((x) => x.d <= MARGEN_CONCEPCION).sort((a, b) => a.d - b.d || b.s.fecha!.localeCompare(a.s.fecha!));
      const preno = cerca[0]?.s ?? null;
      out.prenadas.push({ animal, palpacion: p, concepcion: c, servicio: preno });
      // 3) «preñada» de antes de la concepción (de un servicio viejo) sin parto ni pérdida anotada de por medio
      const inicio = sumarDias(c, -MARGEN_CONCEPCION);
      for (const e of l) {
        if (vistos.has(e.id) || !esPrenadaDiag(e) || e.fecha! >= inicio) continue;
        const ultimoParto = partos.filter((n) => n <= p.fecha).pop() ?? null;
        if (ultimoParto && e.fecha! <= ultimoParto) continue; // es de una preñez que ya terminó en parto
        if (parioEntre(e.fecha!, p.fecha)) continue;
        if (l.some((x) => esPerdida(x) && x.fecha! > e.fecha! && x.fecha! < inicio && !out.errores.some((r) => r.evento.id === x.id))) continue; // perdió esa preñez: es real
        // solo la preñez inmediatamente anterior (no diagnósticos de hace años)
        if (diasEntre(e.fecha!, c) > 300) continue;
        vistos.add(e.id);
        out.errores.push({ animal, evento: e, que: 'prenada', palpacion: p, concepcion: c });
      }
      // 4) servicios anotados cuando ya estaba preñada (después de la concepción y antes de la palpación)
      for (const s of servs) {
        if (vistos.has(s.id) || s === preno) continue;
        if (preno && diasEntre(preno.fecha!, s.fecha!) <= 5 && s.fecha! >= preno.fecha!) continue; // doble inseminación
        if (s.fecha! > sumarDias(c, MARGEN_CONCEPCION + 5) && s.fecha! < p.fecha) {
          vistos.add(s.id);
          out.imposibles.push({ animal, servicio: s, prenadaDe: preno, parto: sumarDias(c, GESTACION_ESTIMADA) });
        }
      }
    }
  }
  return out;
}

/** «Se anotó vacía el 01/09/2026, pero la palpación del 19/11/2026 (260 días) dice que estaba preñada desde aprox. el 04/03/2026». */
export function textoErrorGestacion(x: ErrorPorGestacion): string {
  const pal = `la palpación del ${fmt(x.palpacion.fecha)} (${x.palpacion.dias} días de gestación)`;
  if (x.que === 'vacia') {
    const que = /abort/i.test(x.evento.resultado) ? 'un aborto' : 'vacía';
    return `Se anotó ${que} el ${fmt(x.evento.fecha)}, pero ${pal} dice que estaba preñada desde aprox. el ${fmt(x.concepcion)}: error de diagnóstico`;
  }
  return `Se anotó preñada el ${fmt(x.evento.fecha)}, pero ${pal} dice que se preñó cerca del ${fmt(x.concepcion)}, de un servicio posterior: error de diagnóstico (no se cuenta como aborto)`;
}
