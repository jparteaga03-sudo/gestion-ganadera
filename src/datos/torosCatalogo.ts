// Pedido del 01/11/2026: el toro escrito en la manga que todavía no está en el catálogo se agrega solo a
// REPRODUCCIÓN › Toros (sin RGD; la auditoría lo deja como «toro_nuevo»). Una sola vez por toro aunque se guarde seguido.
import * as api from './api.ts';
import { ahoraLocal, nuevoId } from './convertir.ts';
import { torosNuevos } from './toros.ts';
import type { Toro } from './tipos.ts';

const enCurso = new Set<string>();

/** Agrega al catálogo los toros de estos textos que no estén; devuelve cuántos agregó. */
export async function torosAlCatalogo(toros: Toro[], textos: string[], equipo: { cabanaId: string; dispositivoId: string }, origen = ''): Promise<number> {
  const cuando = ahoraLocal();
  const nuevos = torosNuevos(toros, textos, equipo, cuando, nuevoId, origen).filter((f) => !enCurso.has(String(f.clave)));
  if (!nuevos.length) return 0;
  nuevos.forEach((f) => enCurso.add(String(f.clave)));
  try {
    await api.guardarToros({ cuando, usuario: '', cambios: [], nuevos });
    return nuevos.length;
  } catch (err) {
    nuevos.forEach((f) => enCurso.delete(String(f.clave)));
    throw err;
  }
}
