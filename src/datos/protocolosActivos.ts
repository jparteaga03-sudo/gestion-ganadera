// En qué protocolo (IATF o FIV, campaña abierta) sigue cada animal, con caché (pedido del 25/11/2026). Lo usan la manga
// (loseta y banda) y el AVANCE («No se trabajó: pertenece al protocolo …»).
import type { ProtocoloActivo } from '../../packages/reglas/src/protocolo.ts';
import { protocolosActivos, textoProtocoloActivo } from '../../packages/reglas/src/protocolo.ts';
import type { Datos } from '../App.tsx';

let cache: { eventos: unknown; campanas: unknown; miembros: unknown; hoy: string; r: Map<string, ProtocoloActivo[]> } | null = null;

export function activosDe(datos: Pick<Datos, 'eventos' | 'campanas' | 'miembros' | 'hoy'>): Map<string, ProtocoloActivo[]> {
  if (cache && cache.eventos === datos.eventos && cache.campanas === datos.campanas && cache.miembros === datos.miembros && cache.hoy === datos.hoy) return cache.r;
  const conProt = datos.campanas.filter((c) => c.estado === 'abierta' && c.plan?.protocolo);
  const progs = new Set(conProt.map((c) => c.plan!.protocolo!.programa));
  const evs = datos.eventos.filter((e) => progs.has(e.programa)).map((e) => ({
    id: e.id, animal: e.animalId, programa: e.programa, tipo: e.tipo, titulo: e.titulo, resultado: e.resultado, detalle: e.detalle, fecha: e.fecha, toro: e.toro, vieneDe: e.vieneDe,
  }));
  const r = protocolosActivos(conProt, datos.miembros, evs, datos.hoy);
  cache = { eventos: datos.eventos, campanas: datos.campanas, miembros: datos.miembros, hoy: datos.hoy, r };
  return r;
}

/** Los protocolos activos del animal que no son el de la campaña `salvo` (la de la jornada). */
export function otrosProtocolos(datos: Pick<Datos, 'eventos' | 'campanas' | 'miembros' | 'hoy'>, animalId: string, salvo?: string | null): ProtocoloActivo[] {
  return (activosDe(datos).get(animalId) ?? []).filter((p) => p.campanaId !== salvo);
}

/** «pertenece al protocolo FIV N°11 (FERTILIZA)» (el primero; si son varios, «y N más»). */
export function textoPertenece(l: ProtocoloActivo[], hoy: string, detalle = false): string {
  if (!l.length) return '';
  const t = detalle ? textoProtocoloActivo(l[0], hoy) : l[0].nombre;
  return `pertenece al protocolo ${t}${l.length > 1 ? ` (y a ${l.slice(1).map((p) => p.nombre).join(', ')})` : ''}`;
}
