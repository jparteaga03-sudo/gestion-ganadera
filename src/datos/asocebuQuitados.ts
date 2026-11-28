// Quitar un animal de una comunicación de ASOCEBÚ (pedido del 27/11/2026: «un ternero muerto que no quiero que se me genere
// en la comunicación»). Queda como un dato del animal (eventos_trabajo tipo «asocebuQuitado», origen «Manga · ASOCEBÚ»,
// con la clave de su fila y el motivo): sigue al animal en una importación nueva y la fila deja de salir por comunicar,
// como si ya se hubiera comunicado. «Volver a poner» lo anula (nada se borra).
import type { Datos } from '../App.tsx';
import * as api from './api.ts';
import { datosAnotados } from './convertir.ts';
import type { EventoTrabajo } from './tipos.ts';

export const TIPO_QUITADO_ASO = 'asocebuQuitado';

export interface QuitadoAso { id: string; animalId: string; clave: string; tipo: 'CDS' | 'CDN'; motivo: string; fecha: string | null }

let cache: { trabajos: unknown; l: QuitadoAso[] } | null = null;

/** Los animales quitados de las comunicaciones (vigentes). */
export function quitadosAso(trabajos: EventoTrabajo[]): QuitadoAso[] {
  if (cache && cache.trabajos === trabajos) return cache.l;
  const l = trabajos.filter((e) => e.tipo === TIPO_QUITADO_ASO && typeof e.datos?.clave === 'string')
    .map((e) => ({ id: e.id, animalId: e.animalId, clave: String(e.datos!.clave), tipo: (e.texto === 'CDN' ? 'CDN' : 'CDS') as 'CDS' | 'CDN', motivo: e.nota, fecha: e.fecha }));
  cache = { trabajos, l };
  return l;
}

/** Lo ya comunicado más lo quitado a mano: nada de eso sale por comunicar. */
export function clavesHechas(comunicadas: Set<string>, trabajos: EventoTrabajo[]): Set<string> {
  const q = quitadosAso(trabajos);
  if (!q.length) return comunicadas;
  return new Set([...comunicadas, ...q.map((x) => x.clave)]);
}

const impDe = (d: Pick<Datos, 'info' | 'importaciones'>) => d.info?.ultimaImportacion?.id ?? d.importaciones[0]?.id ?? null;
const equipoDe = (d: Pick<Datos, 'info'>) => ({ cabanaId: d.info?.cabanaId ?? 'el-reino', dispositivoId: d.info?.dispositivoId ?? '' });

/** Quita esas filas (animal y clave) de su comunicación, con el motivo. */
export async function quitarDeComunicacion(datos: Pick<Datos, 'info' | 'importaciones' | 'hoy'>, filas: { animalId: string; clave: string }[], tipo: 'CDS' | 'CDN', motivo: string): Promise<void> {
  if (!filas.length) return;
  await api.guardarTrabajos(datosAnotados(filas.map((f) => ({ animalId: f.animalId, fecha: datos.hoy, tipo: TIPO_QUITADO_ASO, texto: tipo, nota: motivo.trim(), resultado: 'Quitado', datos: { clave: f.clave } })), 'ASOCEBÚ · Quitado de la comunicación', 'asocebu_quitar', impDe(datos), equipoDe(datos)));
}

/** Lo vuelve a poner por comunicar. */
export async function volverAPonerAso(ids: string[]): Promise<void> {
  if (!ids.length) return;
  await api.guardarTrabajos({ cuando: new Date().toISOString().slice(0, 19), usuario: '', importacion_id: '', eventos: [], anular_origen: '', accion: 'asocebu_volver', anular_ids: ids, motivo: 'Vuelve a la comunicación de ASOCEBÚ' });
}
