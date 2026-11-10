// Tipos de PARA VENTA y la lista completa (cada animal una vez). Sin React: lo usan la pantalla, el Excel y las pruebas.
import type { Liberada, Refugada, SituacionDescarte } from '../../packages/reglas/src/venta.ts';
import type { Animal } from './tipos.ts';

export interface Positiva {
  a: Animal;
  fecha: string | null;
  dias: number | null;
  aislada: boolean;
  ordeno: boolean;
  prenada: boolean;
  partoEsperado: string | null;
}

export interface FilaVenta {
  a: Animal;
  /** Torillo, Positiva a brucelosis, Descarte; en la lista completa también Descarte en protocolo, Descarte preñada, Refugada. */
  grupos: string[];
  motivo: string;
  /** Se puede vender hoy (está en la lista para venta). */
  paraVenta: boolean;
}

/** Qué más se suma a la lista para venta (pedido del 10/11/2026: «ver todo en una sola lista»). */
export interface Incluir {
  protocolo: boolean;
  prenada: boolean;
  refugadas: boolean;
}

export interface Venta {
  torillos: Animal[];
  positivas: Positiva[];
  descartes: SituacionDescarte[];
  liberadas: Liberada[];
  /** Torillos + positivas + descartes listos para venta, sin repetir. */
  lista: FilaVenta[];
}

/**
 * Todo en una sola lista: la lista para venta y, si se piden, los descartes en protocolo, los preñados y las refugadas.
 * Cada animal sale UNA vez, con todos sus grupos y motivos juntos (una vaca refugada dos veces y marcada como descarte
 * es una sola fila). `paraVenta` dice si hoy se puede vender.
 */
export function listaCompleta(v: Venta, refugadas: Refugada[], porId: Map<string, Animal>, inc: Incluir): FilaVenta[] {
  const m = new Map<string, FilaVenta>(v.lista.map((f) => [f.a.id, { ...f, grupos: [...f.grupos], paraVenta: true }]));
  const add = (id: string, grupo: string, motivo: string) => {
    const a = porId.get(id);
    if (!a) return;
    const f = m.get(id);
    if (!f) { m.set(id, { a, grupos: [grupo], motivo, paraVenta: false }); return; }
    if (!f.grupos.includes(grupo)) f.grupos.push(grupo);
    if (motivo && !f.motivo.includes(motivo)) f.motivo = [f.motivo, motivo].filter(Boolean).join(' · ');
  };
  for (const c of v.descartes) {
    if (c.estado === 'protocolo' && inc.protocolo) add(c.animalId, 'Descarte en protocolo', `${c.motivo}${c.detalle ? ` (${c.detalle})` : ''}`);
    if (c.estado === 'prenada' && inc.prenada) add(c.animalId, 'Descarte preñada', `${c.motivo}${c.detalle ? ` (${c.detalle})` : ''}`);
  }
  if (inc.refugadas) {
    for (const r of [...refugadas].sort((x, y) => x.fecha.localeCompare(y.fecha))) {
      const [y, mm, d] = r.fecha.split('-');
      add(r.animalId, 'Refugada', `Refugada el ${d}/${mm}/${y}${r.programa ? ` (${r.programa})` : ''}: ${r.motivo || 'sin motivo'}`);
    }
  }
  return [...m.values()];
}
