// Notas permanentes de un animal (pedido del 27/11/2026): un texto que se ve cada vez que el animal se lee en la manga y
// en ANIMALES, hasta que alguien la quita. Se guarda como dato de la hoja de vida (eventos_trabajo, tipo «notaPermanente»,
// origen «Manga · Nota permanente»): sigue al animal en una importación nueva. Quitarla la anula (con motivo, en la
// auditoría); nada se borra.
import type { Datos } from '../App.tsx';
import * as api from './api.ts';
import { datosAnotados } from './convertir.ts';
import type { EventoTrabajo } from './tipos.ts';

export const TIPO_NOTA = 'notaPermanente';

export interface NotaPermanente { id: string; animalId: string; texto: string; fecha: string | null; donde: string }

let cache: { trabajos: unknown; m: Map<string, NotaPermanente[]> } | null = null;

/** Las notas vigentes de cada animal (la más nueva primero). */
export function notasPorAnimal(trabajos: EventoTrabajo[]): Map<string, NotaPermanente[]> {
  if (cache && cache.trabajos === trabajos) return cache.m;
  const m = new Map<string, NotaPermanente[]>();
  for (const e of trabajos) {
    if (e.tipo !== TIPO_NOTA || !e.texto.trim()) continue;
    const l = m.get(e.animalId) ?? [];
    l.push({ id: e.id, animalId: e.animalId, texto: e.texto.trim(), fecha: e.fecha, donde: e.nota });
    m.set(e.animalId, l);
  }
  for (const l of m.values()) l.sort((a, b) => (b.fecha ?? '').localeCompare(a.fecha ?? ''));
  cache = { trabajos, m };
  return m;
}

const impDe = (d: Pick<Datos, 'info' | 'importaciones'>) => d.info?.ultimaImportacion?.id ?? d.importaciones[0]?.id ?? null;
const equipoDe = (d: Pick<Datos, 'info'>) => ({ cabanaId: d.info?.cabanaId ?? 'el-reino', dispositivoId: d.info?.dispositivoId ?? '' });

/** Deja una nota permanente. `donde` = desde dónde se escribió («Manga · Pesaje 27/11», «ANIMALES»). */
export async function crearNota(datos: Pick<Datos, 'info' | 'importaciones' | 'hoy'>, animalId: string, texto: string, donde: string): Promise<void> {
  const t = texto.trim();
  if (!t) throw new Error('Escribe la nota.');
  await api.guardarTrabajos(datosAnotados([{ animalId, fecha: datos.hoy, tipo: TIPO_NOTA, texto: t, nota: donde, resultado: '' }], 'Nota permanente', 'nota_permanente', impDe(datos), equipoDe(datos)));
}

/** Quita una nota permanente (queda anulada, con el motivo en la auditoría). */
export async function quitarNota(id: string, motivo: string): Promise<void> {
  await api.guardarTrabajos({ cuando: new Date().toISOString().slice(0, 19), usuario: '', importacion_id: '', eventos: [], anular_origen: '', accion: 'quitar_nota_permanente', anular_ids: [id], motivo: `Nota permanente quitada${motivo.trim() ? ': ' + motivo.trim() : ''}` });
}
