// CAMPAÑAS: trabajos de varios días (protocolos, vacunaciones, destete, apartes, diagnósticos…). Reglas puras: qué
// trabajos se pueden usar para elegir animales, quién fue «trabajado» en cada uno (no basta la asistencia: tiene que
// habérsele aplicado algo) y la selección «solo los trabajados» o «solo los NO trabajados». Los filtros por datos del
// animal los hace la tabla (cada columna con su lista, como en Excel).
import type { Pasada } from './jornada.ts';
import { esServicio, noAsistio, SE_PASO, SIN_APLICAR, REFUGADA, TRABAJADA } from './historial.ts';
import type { Fecha } from './texto.ts';
import { diasEntre, sumarDias } from './texto.ts';
import type { ActividadesViejas, PlanCampana } from './tipoTrabajo.ts';
import { esJornadaDia0, hechoEnPasada, nombreTrabajo, pasadaConTrabajo, situacionDia0 } from './tipoTrabajo.ts';

export interface Campana {
  id: string;
  nombre: string;
  tipo: string;
  desde: Fecha | null;
  hasta: Fecha | null;
  nota: string;
  /** Cómo se eligieron los animales, en palabras (para la historia). */
  seleccion: string;
  /** Tropas de destino que usa (existentes o creadas al empezar). */
  tropas: string[];
  estado: 'abierta' | 'cerrada';
  cerradaEn: string | null;
  /** TIPO DE TRABAJO (v0.9): qué se hace en cada fecha y qué datos extra se ven en la manga. */
  plan?: PlanCampana | null;
}

export interface MiembroCampana {
  id: string;
  campanaId: string;
  animalId: string;
  tropaDestino: string;
  toro: string;
  /** Tipo de semen del toro asignado: Convencional, Sexado o vacío (06/11/2026). */
  semen?: string;
}

export const TIPOS_CAMPANA = ['Protocolo IATF', 'Protocolo FIV', 'Aspiración', 'Diagnóstico de preñez', 'Vacunación', 'Desparasitación', 'Pesaje', 'Destete', 'Aparte de tropas', 'Control lechero', 'Otro'];

export interface TrabajoElegible {
  clave: string;
  nombre: string;
  /** Jornada, Campaña, Reproducción, Sanidad, Pesajes. */
  modulo: string;
  fecha: Fecha | null;
  /** Animales a los que se les aplicó algo (no solo vinieron). */
  trabajados: Set<string>;
  /** Todos los que vinieron (trabajados o no). */
  vinieron: Set<string>;
}

/** Una pasada por la manga cuenta como trabajada si no se marcó «No trabajar» ni «Se escapó» (el refugo sí se trabajó). */
/** Trabajada: se le aplicó algo (la sola asistencia no cuenta). En un Día 0, solo las calificadas Buena o Regular. */
export const pasadaTrabajada = (p: Pasada, j?: { tipo: string; actividades: ActividadesViejas; alcance?: { animales: string[] } | null; campanaId?: string | null } | null) =>
  j && esJornadaDia0(j) ? situacionDia0(p.datos).tipo === 'trabajada' : j ? pasadaConTrabajo(j, p.datos) : !p.datos.noTrab || !!p.datos.noTrab.refugo;

interface Entrada {
  jornadas: { id: string; nombre: string; fecha: Fecha; campanaId?: string | null; tipo?: string; actividades?: ActividadesViejas; alcance?: { animales: string[] } | null }[];
  pasadas: Pasada[];
  campanas: { id: string; nombre: string; desde: Fecha | null }[];
  /** Eventos reproductivos del Excel (por programa). */
  repro: { animalId: string; programa: string; tipo: string; resultado: string; fecha: string | null }[];
  /** Vacunas, tratamientos y pruebas (por trabajo). */
  sanidad: { animalId: string; trabajo: string; fecha: string | null }[];
  /** Pesos, condición, calificación y asistencias del Excel (por trabajo). */
  trabajos: { animalId: string; trabajo: string; tipo: string; valor: number | null; texto: string; fecha: string | null; pasadaId: string }[];
}

function nuevo(m: Map<string, TrabajoElegible>, clave: string, nombre: string, modulo: string): TrabajoElegible {
  let t = m.get(clave);
  if (!t) { t = { clave, nombre, modulo, fecha: null, trabajados: new Set(), vinieron: new Set() }; m.set(clave, t); }
  return t;
}
const masNueva = (t: TrabajoElegible, f: string | null) => { if (f && (!t.fecha || f > t.fecha)) t.fecha = f; };

/** Todos los trabajos que sirven para elegir animales, lo más nuevo primero. */
export function trabajosElegibles(e: Entrada): TrabajoElegible[] {
  const m = new Map<string, TrabajoElegible>();
  const porJornada = new Map<string, Pasada[]>();
  for (const p of e.pasadas) porJornada.set(p.jornadaId, [...(porJornada.get(p.jornadaId) ?? []), p]);
  const nomCampana = new Map(e.campanas.map((c) => [c.id, c]));
  for (const j of e.jornadas) {
    const t = nuevo(m, 'j:' + j.id, j.nombre, 'Jornada');
    t.fecha = j.fecha;
    const c = j.campanaId ? nomCampana.get(j.campanaId) : undefined;
    const tc = c ? nuevo(m, 'c:' + c.id, c.nombre, 'Campaña') : null;
    if (tc) masNueva(tc, j.fecha);
    for (const p of porJornada.get(j.id) ?? []) {
      for (const x of [t, tc]) {
        if (!x) continue;
        x.vinieron.add(p.animalId);
        if (pasadaTrabajada(p, j.actividades ? { tipo: j.tipo ?? '', actividades: j.actividades, alcance: j.alcance, campanaId: j.campanaId } : null)) x.trabajados.add(p.animalId);
      }
    }
    // una jornada con varios trabajos: cada trabajo se puede elegir solo («Vacuna · Aftosa» de esa jornada)
    const ts = j.actividades?.trabajos ?? [];
    if (ts.length > 1) {
      for (const tr of ts) {
        const x = nuevo(m, `jt:${j.id}:${tr.id}`, `${nombreTrabajo(tr)} · ${j.nombre}`, 'Jornada');
        x.fecha = j.fecha;
        for (const p of porJornada.get(j.id) ?? []) {
          x.vinieron.add(p.animalId);
          if (j.actividades && hechoEnPasada({ tipo: j.tipo ?? '', actividades: j.actividades, alcance: j.alcance, campanaId: j.campanaId }, tr, p.datos)) x.trabajados.add(p.animalId);
        }
      }
    }
  }
  for (const ev of e.repro) {
    if (!ev.programa) continue;
    const t = nuevo(m, 'r:' + ev.programa, ev.programa, 'Reproducción');
    masNueva(t, ev.fecha);
    if (noAsistio(ev.resultado)) continue;
    t.vinieron.add(ev.animalId);
    // vino sin aplicar, refugo o se pasó: vino, pero no se trabajó
    if ([SIN_APLICAR, REFUGADA, SE_PASO, 'Descarte'].includes(ev.resultado)) continue;
    if (esServicio(ev) || ev.tipo === 'diagnostico' || ev.tipo === 'control' || ev.resultado === TRABAJADA) t.trabajados.add(ev.animalId);
  }
  for (const ev of e.sanidad) {
    if (!ev.trabajo) continue;
    const t = nuevo(m, 's:' + ev.trabajo, ev.trabajo, 'Sanidad');
    masNueva(t, ev.fecha);
    t.vinieron.add(ev.animalId);
    t.trabajados.add(ev.animalId);
  }
  for (const ev of e.trabajos) {
    if (!ev.trabajo || ev.pasadaId) continue; // lo de la manga ya está en su jornada
    const t = nuevo(m, 'p:' + ev.trabajo, ev.trabajo, ev.tipo === 'leche' ? 'Producción lechera' : 'Pesajes');
    masNueva(t, ev.fecha);
    t.vinieron.add(ev.animalId);
    if (ev.tipo !== 'asistencia' && (ev.valor !== null || ev.texto)) t.trabajados.add(ev.animalId);
  }
  return [...m.values()].sort((a, b) => (b.fecha ?? '').localeCompare(a.fecha ?? '') || a.nombre.localeCompare(b.nombre));
}

/** Tipos de trabajo para elegirlos en listas (v0.9.22): una lista desplegable por tipo, en este orden. */
export const TIPOS_DE_TRABAJO = ['IATF', 'FIV', 'Aspiraciones', 'Diagnósticos de preñez', 'Pesajes', 'Sanitarios', 'Controles lecheros', 'Otras jornadas', 'Otras campañas', 'Otros trabajos'] as const;
export type TipoDeTrabajo = (typeof TIPOS_DE_TRABAJO)[number];

/** De qué tipo es un trabajo (por su módulo y su nombre): IATF, FIV, pesajes, sanitarios… */
export function tipoDeTrabajo(t: Pick<TrabajoElegible, 'nombre' | 'modulo'>): TipoDeTrabajo {
  const n = t.nombre.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
  if (/aspira|\bopu\b/.test(n)) return 'Aspiraciones';
  if (/\bfiv\b|transfer|receptora|\bte\b/.test(n)) return 'FIV';
  if (/iatf|insemina|\bia\b|dia 0|dia 8|protocolo/.test(n)) return 'IATF';
  if (/diagnost|ecograf|palpa|prenez|tacto|confirmacion/.test(n)) return 'Diagnósticos de preñez';
  if (t.modulo === 'Producción lechera' || /lecher|ordeno|leche/.test(n)) return 'Controles lecheros';
  if (t.modulo === 'Pesajes' || /pesaje|\bpeso|destete/.test(n)) return 'Pesajes';
  if (t.modulo === 'Sanidad' || /vacun|aftosa|brucel|rabia|clostrid|despara|ivermec|doramec|tratamiento|sanitari|vitamin|mineral|hemolab|tuberculin/.test(n)) return 'Sanitarios';
  if (t.modulo === 'Reproducción') return 'Diagnósticos de preñez';
  if (t.modulo === 'Jornada') return 'Otras jornadas';
  if (t.modulo === 'Campaña') return 'Otras campañas';
  return 'Otros trabajos';
}

/**
 * Selección por trabajos: «trabajados» = los que fueron trabajados en al menos uno de los elegidos; «no trabajados» =
 * los que no fueron trabajados en ninguno (aunque hayan venido). Sin trabajos elegidos, no filtra.
 */
export function seleccionarPorTrabajos(ids: string[], elegidos: TrabajoElegible[], modo: 'trabajados' | 'no'): string[] {
  if (!elegidos.length) return ids;
  const hechos = new Set<string>();
  for (const t of elegidos) for (const a of t.trabajados) hechos.add(a);
  return ids.filter((id) => (modo === 'trabajados' ? hechos.has(id) : !hechos.has(id)));
}

/** Días de gestación de una vaca preñada y su fecha esperada de parto (290 días si no hay otra). */
export function gestacion(servicio: Fecha | null, partoProbable: Fecha | null, hoy: Fecha): { dias: number; texto: string; parto: Fecha } | null {
  const parto = partoProbable ?? (servicio ? sumarDias(servicio, 290) : null);
  if (!parto) return null;
  const inicio = servicio ?? sumarDias(parto, -290);
  const dias = diasEntre(inicio, hoy);
  if (dias < 0) return null;
  const meses = Math.floor(dias / 30.4);
  const resto = Math.round(dias - meses * 30.4);
  const texto = meses ? `${meses} ${meses === 1 ? 'mes' : 'meses'}${resto ? ` y ${resto} ${resto === 1 ? 'día' : 'días'}` : ''}` : `${dias} ${dias === 1 ? 'día' : 'días'}`;
  return { dias, texto, parto };
}
