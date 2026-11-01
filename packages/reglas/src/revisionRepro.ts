// Revisión de la hoja de vida reproductiva contra los partos (v0.9.22, pedidos del dueño del 01/11/2026):
// - Error de diagnóstico: una vaca diagnosticada VACÍA que pare antes de lo que tarda una gestación (240 días o menos
//   después del diagnóstico) estaba preñada. Ese «vacía» no es un aborto ni un servicio perdido: el ternero se atribuye
//   al servicio que cuadra con el parto (IA o monta 265–300 días antes; transferencia 250–295) o, si no hay ninguno, a
//   un servicio no registrado (monta natural; se estima el parto − 283 días).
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
export const GESTACION = { ia: [265, 300] as const, te: [250, 295] as const };
/** Un parto hasta 240 días después de un diagnóstico vacío = estaba preñada (la gestación más corta es más larga). */
export const DIAS_PRENADA_SEGURO = 240;
/** Días que se restan al parto para estimar un servicio no registrado. */
export const GESTACION_ESTIMADA = 283;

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
  /** Parto − 283 días (aproximado). */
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
