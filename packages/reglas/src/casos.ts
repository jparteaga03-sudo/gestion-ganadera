// Casos sanitarios abiertos (pedido del dueño del 29/10/2026): el diagnóstico de una enfermedad o problema (en la manga
// como trabajo aislado, o en SANIDAD) abre un caso con su alerta, que sigue activa hasta que se marca «Resuelto» o el
// animal sale del hato (muerte, venta, descarte). No obliga a registrar un tratamiento; los tratamientos, las hormonas y
// las curaciones se pueden unir al caso. También la revisión ginecológica con un hallazgo abre un caso.
import type { Fecha } from './texto.ts';

export const ENFERMEDADES = ['Metritis', 'Mastitis', 'Cojera', 'Neumonía', 'Diarrea', 'Herida', 'Miasis', 'Problema ocular', 'Otro'];
export const SIN_HALLAZGOS = 'Sin hallazgos (normal)';
export const HALLAZGOS_GINECO = [SIN_HALLAZGOS, 'Metritis', 'Endometritis', 'Flujo vulvar oloroso', 'Quiste ovárico', 'Cuerpo lúteo persistente', 'Ovarios inactivos', 'Retención de placenta', 'Otro'];
export const PARTES_CUERPO = ['Cabeza', 'Ojo', 'Boca', 'Cuello', 'Pecho', 'Lomo', 'Abdomen', 'Ubre', 'Aparato reproductor', 'Pata delantera izquierda', 'Pata delantera derecha', 'Pata trasera izquierda', 'Pata trasera derecha', 'Cola', 'Todo el cuerpo', 'Otra'];

export interface EvCaso {
  id: string;
  animalId: string;
  fecha: Fecha | null;
  tipo: string;
  texto: string;
  nota: string;
  origen: string;
  datos?: Record<string, unknown> | null;
}

export interface EvSanCaso {
  id: string;
  animalId: string;
  fecha: Fecha | null;
  producto: string;
  dosis: string;
  motivo: string;
  detalle: string;
  datos?: Record<string, unknown> | null;
}

export interface Caso {
  /** El id del caso (estable aunque la pasada se corrija). */
  id: string;
  animalId: string;
  fecha: Fecha | null;
  enfermedad: string;
  parte: string;
  nota: string;
  origen: string;
  cierre: { fecha: Fecha | null; nota: string; como: 'Resuelto' | 'Murió' | 'Salió del hato' } | null;
  tratamientos: { fecha: Fecha | null; producto: string; dosis: string; motivo: string; hormonal: boolean }[];
  curaciones: { fecha: Fecha | null; parte: string; producto: string }[];
}

const s = (v: unknown) => (typeof v === 'string' ? v : '');

/**
 * Los casos de cada animal: eventos `caso` (abre), `casoCerrado` (cierra, datos.caso), `curacion` (datos.caso) y
 * tratamientos de SANIDAD con datos.caso. Un animal con baja cierra sus casos abiertos.
 */
export function casosDe(trabajos: EvCaso[], sanidad: EvSanCaso[], animales: { id: string; estado: string; bajaFecha: Fecha | null }[]): Caso[] {
  const porId = new Map<string, Caso>();
  for (const e of trabajos) {
    if (e.tipo !== 'caso') continue;
    const id = s(e.datos?.caso) || e.id;
    if (porId.has(id)) continue;
    porId.set(id, { id, animalId: e.animalId, fecha: e.fecha, enfermedad: e.texto, parte: s(e.datos?.parte), nota: e.nota, origen: e.origen, cierre: null, tratamientos: [], curaciones: [] });
  }
  for (const e of trabajos) {
    const c = porId.get(s(e.datos?.caso));
    if (!c) continue;
    if (e.tipo === 'casoCerrado') c.cierre = { fecha: e.fecha, nota: e.nota, como: 'Resuelto' };
    else if (e.tipo === 'curacion') c.curaciones.push({ fecha: e.fecha, parte: s(e.datos?.parte), producto: s(e.datos?.producto) || e.texto });
  }
  for (const e of sanidad) {
    const c = porId.get(s(e.datos?.caso));
    if (c) c.tratamientos.push({ fecha: e.fecha, producto: e.producto, dosis: e.dosis, motivo: e.motivo, hormonal: !!e.datos?.hormonal || /hormonal/i.test(e.detalle) });
  }
  const est = new Map(animales.map((a) => [a.id, a]));
  for (const c of porId.values()) {
    const a = est.get(c.animalId);
    if (!c.cierre && a && a.estado !== 'Activo') c.cierre = { fecha: a.bajaFecha, nota: a.estado, como: a.estado === 'Muerto' ? 'Murió' : 'Salió del hato' };
  }
  return [...porId.values()].sort((x, y) => (y.fecha ?? '').localeCompare(x.fecha ?? ''));
}

export const casoAbierto = (c: Caso) => !c.cierre;

/** «Metritis (Aparato reproductor) · desde el 20/10/2026». */
export const textoCaso = (c: Caso, fmt: (f: Fecha) => string) => `${c.enfermedad}${c.parte ? ` (${c.parte})` : ''}${c.fecha ? ` · Desde el ${fmt(c.fecha)}` : ''}`;
