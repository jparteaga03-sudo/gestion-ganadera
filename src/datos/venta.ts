// PARA VENTA (v0.9.31): junta lo que la app sabe de cada animal que podría venderse — torillos, positivas a brucelosis
// y descartes con su estado — y las refugadas de los protocolos desde una fecha (posibles descartes). Sin React.
import { ultimaPrueba } from '../../packages/reglas/src/sanidad.ts';
import { diasEntre, sumarDias } from '../../packages/reglas/src/texto.ts';
import type { Refugada } from '../../packages/reglas/src/venta.ts';
import { esTorillo, refugadasDesde } from '../../packages/reglas/src/venta.ts';
import type { Datos } from '../App.tsx';
import { esLoteAislado, esPruebaBrucelosis, indiceSanidad } from '../pantallas/sanidad/comun.tsx';
import { descartesDe, eventosVenta, hoyVaca, tiposDeProtocolo } from './candidatas.ts';
import type { Animal } from './tipos.ts';

export type { FilaVenta, Incluir, Positiva, Venta } from './ventaLista.ts';
export { listaCompleta } from './ventaLista.ts';
import type { FilaVenta, Incluir, Positiva, Venta } from './ventaLista.ts';

/** Fecha desde la que se miran las refugadas: la que eligió el dueño (en esta computadora) o hace 90 días. */
export const CLAVE_DESDE = 'venta-refugadas-desde';
export function desdeGuardado(hoy: string): string {
  try { const v = localStorage.getItem(CLAVE_DESDE); if (v && /^\d{4}-\d{2}-\d{2}$/.test(v)) return v; } catch { /* sin almacenamiento */ }
  return sumarDias(hoy, -90);
}
export function guardarDesde(f: string) {
  try { localStorage.setItem(CLAVE_DESDE, f); } catch { /* sin almacenamiento */ }
}

const CLAVE_INCLUIR = 'venta-incluir';
/** Qué sumó el dueño a la lista para venta la última vez (en esta computadora); de entrada, solo lo que se vende hoy. */
export function incluirGuardado(): Incluir {
  try { const v = JSON.parse(localStorage.getItem(CLAVE_INCLUIR) ?? 'null'); if (v && typeof v === 'object') return { protocolo: !!v.protocolo, prenada: !!v.prenada, refugadas: !!v.refugadas }; } catch { /* sin almacenamiento */ }
  return { protocolo: false, prenada: false, refugadas: false };
}
export function guardarIncluir(x: Incluir) {
  try { localStorage.setItem(CLAVE_INCLUIR, JSON.stringify(x)); } catch { /* sin almacenamiento */ }
}

type D = Pick<Datos, 'animales' | 'eventos' | 'trabajos' | 'partos' | 'campanas' | 'sanidad' | 'productos' | 'hoy'>;

export function paraVenta(d: D): Venta {
  const activos = d.animales.filter((a) => a.estado === 'Activo');
  const torillos = activos.filter(esTorillo);
  const ix = indiceSanidad(d as Datos);
  const ult = ultimaPrueba(ix.resumen.filter((r) => esPruebaBrucelosis(ix, r.e)));
  const positivas: Positiva[] = [];
  for (const e of ult.values()) {
    const a = ix.porId.get(e.animal);
    if (!a || a.estado !== 'Activo' || e.resultado !== 'Positivo') continue;
    const h = hoyVaca(a);
    positivas.push({ a, fecha: e.fecha, dias: e.fecha ? diasEntre(e.fecha, d.hoy) : null, aislada: esLoteAislado(a.lote), ordeno: a.funciones.includes('Ordeño'), prenada: h.prenada, partoEsperado: h.partoEsperado });
  }
  positivas.sort((x, y) => (y.dias ?? 0) - (x.dias ?? 0));
  const { descartes, liberadas } = descartesDe(d);
  const porId = new Map(d.animales.map((a) => [a.id, a]));
  const m = new Map<string, FilaVenta>();
  const add = (a: Animal | undefined, grupo: string, motivo: string) => {
    if (!a) return;
    const f = m.get(a.id);
    if (f) { if (!f.grupos.includes(grupo)) f.grupos.push(grupo); if (motivo) f.motivo = [f.motivo, motivo].filter(Boolean).join(' · '); }
    else m.set(a.id, { a, grupos: [grupo], motivo, paraVenta: true });
  };
  for (const p of positivas) add(p.a, 'Positiva a brucelosis', p.prenada ? 'Positiva a brucelosis (preñada)' : 'Positiva a brucelosis');
  for (const c of descartes.filter((x) => x.estado === 'venta')) add(porId.get(c.animalId), 'Descarte', c.motivo);
  for (const a of torillos) add(a, 'Torillo', 'Torillo');
  return { torillos, positivas, descartes, liberadas, lista: [...m.values()] };
}

/** Refugadas desde `desde` (activas y que hoy no están preñadas). */
export function refugadasDe(d: D, desde: string): Refugada[] {
  const porId = new Map(d.animales.map((a) => [a.id, a]));
  return refugadasDesde(eventosVenta(d), desde, {
    activo: (id) => porId.get(id)?.estado === 'Activo',
    prenada: (id) => hoyVaca(porId.get(id)).prenada,
    tipos: tiposDeProtocolo(d.campanas),
  });
}

