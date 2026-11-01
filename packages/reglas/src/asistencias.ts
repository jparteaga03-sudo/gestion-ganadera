// ASISTENCIAS y CAMBIOS DE TROPA (v0.9.22, pedido del dueño del 01/11/2026, IMG_85). En la ganadería extensiva es común que
// un animal no aparezca: hace falta saber quiénes faltan (no solo cuántos), cuándo pasó cada uno por la manga la última
// vez y en qué trabajo, y un historial de cambios de tropa para los informes del mes.
// - Presencias: cada pasada por la manga (con su jornada) y lo del Excel que prueba que el animal vino (pesos, CC,
//   calificación, asistencias que no son «No asistió», días de protocolo, servicios, diagnósticos, controles).
// - Cambios de tropa: la auditoría de ANIMALES (cada edición guarda el valor anterior). Se reconoce si vino de terminar
//   una jornada que dividía tropas (la pasada dice «Va a…» esa tropa) o una campaña (su tropa de destino); si no, es un
//   cambio a mano (lápiz ✎, planilla de ANIMALES). Una importación nueva no deja auditoría por animal: no se ve aquí.
// - Tropa en una fecha: la tropa de hoy, salvo que después haya un cambio (entonces la tropa de antes de ese cambio).
//   Con esto el AVANCE de una jornada ya terminada muestra cada animal en la tropa que tenía ese día.
import type { Fecha } from './texto.ts';
import { diasEntre } from './texto.ts';
import { noAsistio } from './historial.ts';
import type { AnimalJornada, Jornada, Pasada } from './jornada.ts';
import { enLista } from './jornada.ts';

export interface Presencia {
  animalId: string;
  fecha: Fecha;
  /** Nombre de la jornada o del trabajo del Excel. */
  trabajo: string;
  /** Lo que se hizo (Vino, Peso 412 kg, Día 0…). */
  que: string;
  /** Manga (pasada de una jornada) o Excel. */
  fuente: 'Manga' | 'Excel';
  jornadaId: string | null;
}

export interface EventoPresencia {
  id?: string;
  animalId: string;
  fecha: Fecha | null;
  tipo: string;
  resultado: string;
  /** eventos_trabajo: el trabajo; eventos_repro: el programa. */
  trabajo?: string;
  programa?: string;
  titulo?: string;
  pasadaId?: string;
  origen?: string;
  valor?: number | null;
}

const TIPOS_TRABAJO_PRESENCIA = new Set(['peso', 'cc', 'calificacion', 'asistencia', 'leche']);
const TIPOS_REPRO_PRESENCIA = new Set(['preservicio', 'protocolo', 'inseminacion', 'transferencia', 'diagnostico', 'control', 'aspiracion']);

function queTrabajo(e: EventoPresencia): string {
  if (e.tipo === 'peso') return e.valor != null ? `Peso ${String(e.valor).replace('.', ',')} kg` : 'Peso';
  if (e.tipo === 'cc') return 'Condición corporal';
  if (e.tipo === 'calificacion') return 'Calificación';
  if (e.tipo === 'leche') return 'Control lechero';
  return e.resultado || 'Vino';
}

/**
 * Todas las presencias: las pasadas por la manga (una por animal y jornada) y lo del Excel que muestra que vino. Lo de
 * la manga que también está como evento (los eventos con pasada, origen «Manga…» o id «manga-…») no se cuenta dos veces.
 * Una presencia por animal, fecha y trabajo.
 */
export function presencias(
  pasadas: Pick<Pasada, 'animalId' | 'jornadaId' | 'datos'>[],
  jornadas: Pick<Jornada, 'id' | 'nombre' | 'fecha'>[],
  trabajos: EventoPresencia[],
  repro: EventoPresencia[],
): Presencia[] {
  const jor = new Map(jornadas.map((j) => [j.id, j]));
  const vistas = new Set<string>();
  const out: Presencia[] = [];
  const poner = (p: Presencia) => {
    const k = `${p.animalId}|${p.fecha}|${p.trabajo}`;
    if (vistas.has(k)) return;
    vistas.add(k);
    out.push(p);
  };
  const deManga = (e: EventoPresencia) => !!e.pasadaId || (e.origen ?? '').startsWith('Manga') || (e.id ?? '').startsWith('manga-') || (e.id ?? '').startsWith('abort|');
  for (const p of pasadas) {
    const j = jor.get(p.jornadaId);
    if (!j) continue;
    const d = p.datos;
    const que = d?.noTrab?.escapo ? 'Se pasó' : d?.noTrab && !d.noTrab.refugo ? 'Vino sin aplicar' : d?.calif ? `Vino · ${d.calif}` : 'Vino';
    poner({ animalId: p.animalId, fecha: j.fecha, trabajo: j.nombre, que, fuente: 'Manga', jornadaId: j.id });
  }
  for (const e of trabajos) {
    if (!e.fecha || deManga(e) || !TIPOS_TRABAJO_PRESENCIA.has(e.tipo)) continue;
    if (e.tipo === 'asistencia' && noAsistio(e.resultado)) continue;
    poner({ animalId: e.animalId, fecha: e.fecha, trabajo: e.trabajo || 'Excel', que: queTrabajo(e), fuente: 'Excel', jornadaId: null });
  }
  for (const e of repro) {
    if (!e.fecha || deManga(e) || !TIPOS_REPRO_PRESENCIA.has(e.tipo)) continue;
    if (noAsistio(e.resultado) || /aborto/i.test(e.resultado)) continue;
    poner({ animalId: e.animalId, fecha: e.fecha, trabajo: e.programa || e.titulo || 'Reproducción', que: e.resultado || e.titulo || e.tipo, fuente: 'Excel', jornadaId: null });
  }
  return out.sort((a, b) => a.fecha.localeCompare(b.fecha));
}

/** La última presencia de cada animal (la más nueva; a igual fecha, la de la manga). */
export function ultimasPresencias(ps: Presencia[]): Map<string, Presencia> {
  const m = new Map<string, Presencia>();
  for (const p of ps) {
    const u = m.get(p.animalId);
    if (!u || p.fecha > u.fecha || (p.fecha === u.fecha && p.fuente === 'Manga')) m.set(p.animalId, p);
  }
  return m;
}

/** «Hace 12 días» / «Hoy» / «Nunca pasó». */
export function textoHace(fecha: Fecha | null | undefined, hoy: Fecha): string {
  if (!fecha) return 'Nunca pasó por la manga';
  const n = diasEntre(fecha, hoy);
  if (n <= 0) return 'Hoy';
  if (n === 1) return 'Ayer';
  return `Hace ${n} días`;
}

// ------------------------------------------------------------------ cambios de tropa

export interface FilaAuditoria {
  id: number | string;
  /** Cuándo se guardó (aaaa-mm-ddThh:mm:ss, hora del equipo). */
  fecha: string;
  usuario?: string;
  registro_id: string;
  detalle: string;
}

export interface CambioTropa {
  id: string;
  animalId: string;
  /** Fecha y hora del cambio. */
  cuando: string;
  fecha: Fecha;
  de: string;
  a: string;
  /** Al terminar la jornada «…», al terminar la campaña «…» o A mano (lápiz o planilla de ANIMALES). */
  como: string;
  jornadaId: string | null;
  campanaId: string | null;
  usuario: string;
}

export const CAMBIO_A_MANO = 'A mano (lápiz ✎ o planilla de ANIMALES)';

/** Los cambios de tropa de la auditoría (edición de ANIMALES con «lote» antes y después distintos). */
export function cambiosDeTropa(
  filas: FilaAuditoria[],
  pasadas: Pick<Pasada, 'animalId' | 'jornadaId' | 'datos'>[],
  jornadas: Pick<Jornada, 'id' | 'nombre' | 'fecha' | 'campanaId'>[],
  campanas: { id: string; nombre: string; desde: Fecha | null }[] = [],
  miembros: { campanaId: string; animalId: string; tropaDestino: string }[] = [],
): CambioTropa[] {
  const jor = new Map(jornadas.map((j) => [j.id, j]));
  // pasadas con «Va a…» por animal (para saber si un cambio vino de terminar esa jornada)
  const vaA = new Map<string, { tropa: string; j: Pick<Jornada, 'id' | 'nombre' | 'fecha' | 'campanaId'> }[]>();
  for (const p of pasadas) {
    const t = p.datos?.tropa;
    const j = jor.get(p.jornadaId);
    if (!t || !j) continue;
    const l = vaA.get(p.animalId) ?? [];
    l.push({ tropa: t, j });
    vaA.set(p.animalId, l);
  }
  const camp = new Map(campanas.map((c) => [c.id, c]));
  const out: CambioTropa[] = [];
  for (const f of filas) {
    let det: { antes?: Record<string, unknown>; despues?: Record<string, unknown> };
    try { det = JSON.parse(f.detalle); } catch { continue; }
    if (!det.despues || !('lote' in det.despues)) continue;
    const de = String(det.antes?.lote ?? '').trim();
    const a = String(det.despues.lote ?? '').trim();
    if (de === a) continue;
    const cuando = String(f.fecha ?? '');
    const fecha = cuando.slice(0, 10);
    // ¿al terminar una jornada? la pasada iba a esa tropa y el cambio es del día de la jornada o hasta 7 días después
    const cand = (vaA.get(f.registro_id) ?? []).filter((x) => x.tropa.trim() === a && x.j.fecha <= fecha && diasEntre(x.j.fecha, fecha) <= 7)
      .sort((x, y) => y.j.fecha.localeCompare(x.j.fecha));
    let como = CAMBIO_A_MANO;
    let jornadaId: string | null = null;
    let campanaId: string | null = null;
    if (cand.length) {
      const j = cand[0].j;
      jornadaId = j.id;
      campanaId = j.campanaId ?? null;
      const c = campanaId ? camp.get(campanaId) : undefined;
      como = c ? `Al terminar la campaña «${c.nombre}»` : `Al terminar la jornada «${j.nombre}»`;
    } else {
      const m = miembros.find((x) => x.animalId === f.registro_id && x.tropaDestino.trim() === a && (!camp.get(x.campanaId)?.desde || camp.get(x.campanaId)!.desde! <= fecha));
      if (m && camp.get(m.campanaId)) {
        campanaId = m.campanaId;
        como = `Al terminar la campaña «${camp.get(m.campanaId)!.nombre}»`;
      }
    }
    out.push({ id: String(f.id), animalId: f.registro_id, cuando, fecha, de, a, como, jornadaId, campanaId, usuario: f.usuario ?? '' });
  }
  return out.sort((x, y) => x.cuando.localeCompare(y.cuando) || Number(x.id) - Number(y.id));
}

/**
 * La tropa que tenía un animal en una fecha: la de hoy, salvo que después haya un cambio guardado (entonces, la tropa
 * de antes del primer cambio posterior). Los cambios del mismo día que la jornada (al terminarla) cuentan como después.
 */
export function tropaEnFecha(animalId: string, loteHoy: string, fecha: Fecha, cambios: CambioTropa[]): string {
  const c = cambios.find((x) => x.animalId === animalId && x.fecha >= fecha);
  return c ? c.de : loteHoy;
}

/** Los animales con la tropa que tenían en esa fecha (para el AVANCE de una jornada ya terminada). */
export function animalesEnFecha<T extends { id: string; lote: string }>(animales: T[], fecha: Fecha, cambios: CambioTropa[]): T[] {
  if (!cambios.length) return animales;
  const porAnimal = new Map<string, CambioTropa[]>();
  for (const c of cambios) if (c.fecha >= fecha) { const l = porAnimal.get(c.animalId) ?? []; l.push(c); porAnimal.set(c.animalId, l); }
  return animales.map((a) => { const l = porAnimal.get(a.id); return l ? { ...a, lote: l[0].de } : a; });
}

export interface ResumenTropaCambios {
  tropa: string;
  entraron: number;
  salieron: number;
}

/** Por tropa: cuántos entraron y cuántos salieron en los cambios dados. */
export function resumenCambiosPorTropa(cambios: CambioTropa[]): ResumenTropaCambios[] {
  const m = new Map<string, ResumenTropaCambios>();
  const de = (t: string) => { const k = t || 'Sin tropa'; const r = m.get(k) ?? { tropa: k, entraron: 0, salieron: 0 }; m.set(k, r); return r; };
  for (const c of cambios) { de(c.a).entraron++; de(c.de).salieron++; }
  return [...m.values()].sort((x, y) => (y.entraron + y.salieron) - (x.entraron + x.salieron) || x.tropa.localeCompare(y.tropa));
}

// ------------------------------------------------------------------ quiénes faltan en una jornada

export interface FilaTropaJornada {
  tropa: string;
  /** La tropa se eligió al crear la jornada (o tiene animales de la lista). */
  deLaLista: boolean;
  /** Animales activos de la tropa (ese día). */
  enTropa: number;
  enLista: number;
  vinieronDeLista: number;
  /** Vinieron sin estar en la lista. */
  vinieronFuera: number;
  faltanDeLista: number;
  /** Animales de la tropa que no están en la lista y no vinieron (solo tropas de las que vino alguien). */
  faltanResto: number;
}

export interface FaltaJornada {
  animalId: string;
  tropa: string;
  /** De la lista de la jornada, o de otra tropa de la que vinieron animales. */
  deLaLista: boolean;
}

/**
 * Por tropa, sin números negativos: en la lista, vinieron de la lista, vinieron sin estar en la lista y faltan. Además
 * de las tropas de la lista, las tropas de las que vino alguien (aunque no se eligieron): de ellas, faltan los demás
 * animales activos de esa tropa. Los animales con baja no cuentan (como en `resumirJornada`).
 */
export function faltasDeJornada(j: Pick<Jornada, 'id' | 'alcance'>, pasadas: Pick<Pasada, 'animalId' | 'jornadaId'>[], animales: AnimalJornada[]): { tropas: FilaTropaJornada[]; faltan: FaltaJornada[] } {
  const activos = animales.filter((a) => a.estado === 'Activo');
  const vinieron = new Set(pasadas.filter((p) => p.jornadaId === j.id).map((p) => p.animalId));
  const lista = new Set(activos.filter((a) => enLista(j, a)).map((a) => a.id));
  const tropaDe = (a: AnimalJornada) => a.lote || 'Sin tropa';
  const filas = new Map<string, FilaTropaJornada>();
  const fila = (t: string) => {
    const r = filas.get(t) ?? { tropa: t, deLaLista: false, enTropa: 0, enLista: 0, vinieronDeLista: 0, vinieronFuera: 0, faltanDeLista: 0, faltanResto: 0 };
    filas.set(t, r);
    return r;
  };
  for (const a of activos) {
    const enL = lista.has(a.id);
    const vino = vinieron.has(a.id);
    if (!enL && !vino) continue;
    const r = fila(tropaDe(a));
    if (enL) { r.deLaLista = true; r.enLista++; if (vino) r.vinieronDeLista++; else r.faltanDeLista++; }
    else r.vinieronFuera++;
  }
  // de las tropas que vinieron o que están en la lista: los demás animales de la tropa
  const faltan: FaltaJornada[] = [];
  for (const a of activos) {
    const r = filas.get(tropaDe(a));
    if (!r) continue;
    r.enTropa++;
    if (vinieron.has(a.id)) continue;
    if (lista.has(a.id)) faltan.push({ animalId: a.id, tropa: r.tropa, deLaLista: true });
    else if (r.vinieronFuera > 0 || r.vinieronDeLista > 0) { r.faltanResto++; faltan.push({ animalId: a.id, tropa: r.tropa, deLaLista: false }); }
  }
  // lista = todos los activos: no hay «resto»
  const tropas = [...filas.values()].sort((x, y) => Number(y.deLaLista) - Number(x.deLaLista) || (y.enLista + y.vinieronFuera) - (x.enLista + x.vinieronFuera) || x.tropa.localeCompare(y.tropa));
  return { tropas, faltan };
}

/**
 * Faltas seguidas: en cuántas jornadas (de las dadas, ya pasadas) el animal estaba en la lista y no vino, contando desde
 * su última presencia. `tropaEn(animal, fecha)` da la tropa de ese día.
 */
export function faltasSeguidas(
  animal: AnimalJornada,
  ultima: Fecha | null,
  jornadas: Pick<Jornada, 'id' | 'fecha' | 'alcance' | 'estado'>[],
  vinieronPorJornada: Map<string, Set<string>>,
  tropaEn: (fecha: Fecha) => string,
  hoy: Fecha,
): number {
  let n = 0;
  for (const j of jornadas) {
    if (j.fecha > hoy || (ultima && j.fecha <= ultima)) continue;
    if (j.estado !== 'cerrada' && j.fecha === hoy) continue;
    // sin tropas ni animales elegidos la lista son todos los activos (o los de una campaña): no se cuenta como falta
    if (!j.alcance.lotes.length && !j.alcance.animales.length) continue;
    // solo jornadas que se trabajaron en la manga
    const vin = vinieronPorJornada.get(j.id);
    if (!vin || !vin.size || vin.has(animal.id)) continue;
    if (enLista(j, { ...animal, lote: tropaEn(j.fecha) })) n++;
  }
  return n;
}
