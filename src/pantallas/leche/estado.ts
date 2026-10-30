// PRODUCCIÓN LECHERA: el estado de lactancia de cada vaca con controles (días en leche, seca y su parto probable, pico
// productivo y días abiertos), armado con los datos de la app: los partos salen de sus hijos (familia), de NACIMIENTOS y
// los servicios de su hoja de vida reproductiva. Lo usan el módulo, la manga (control lechero) e INICIO (alertas).
import type { ContextoVaca, VacaEnLeche } from '../../../packages/reglas/src/leche.ts';
import { vacaEnLeche } from '../../../packages/reglas/src/leche.ts';
import { indiceFamilia } from '../../../packages/reglas/src/familia.ts';
import type { Fecha } from '../../../packages/reglas/src/texto.ts';
import type { Datos } from '../../App.tsx';
import type { Animal, EventoTrabajo } from '../../datos/tipos.ts';
import { aLeche } from './comun.tsx';

export interface FilaVaca {
  id: string;
  a: Animal;
  evs: EventoTrabajo[];
  v: VacaEnLeche;
}

type DatosLeche = Pick<Datos, 'animales' | 'partos' | 'eventos' | 'trabajos'>;

// índices por arreglo (se recalculan solo cuando cambian los datos)
const cacheCtx = new WeakMap<object, { partos: unknown; eventos: unknown; trabajos: unknown; m: Map<string, ContextoVaca> }>();

/** El contexto reproductivo de cada vaca: fechas de parto (hijos y NACIMIENTOS) y su hoja de vida reproductiva. */
export function contextos(d: DatosLeche): Map<string, ContextoVaca> {
  const ya = cacheCtx.get(d.animales);
  if (ya && ya.partos === d.partos && ya.eventos === d.eventos && ya.trabajos === d.trabajos) return ya.m;
  const porId = new Map(d.animales.map((a) => [a.id, a]));
  const fam = indiceFamilia(d.animales);
  const partos = new Map<string, Fecha[]>();
  const add = (id: string, f: Fecha | null | undefined) => { if (f) partos.set(id, [...(partos.get(id) ?? []), f]); };
  for (const [madre, hijos] of fam.hijosParidos) for (const h of hijos) add(madre, porId.get(h)?.nacimiento);
  for (const p of d.partos ?? []) add(p.madreId, p.fecha);
  const repro = new Map<string, ContextoVaca['repro']>();
  for (const e of d.eventos) repro.set(e.animalId, [...(repro.get(e.animalId) ?? []), { fecha: e.fecha, tipo: e.tipo, resultado: e.resultado }]);
  // v0.9.21: secados y correcciones a mano del estado productivo
  const cambios = new Map<string, NonNullable<ContextoVaca['cambios']>>();
  for (const e of d.trabajos) {
    if (!e.fecha) continue;
    const est = e.tipo === 'secado' ? 'seca' : e.tipo === 'estadoProductivo' ? (e.texto === 'Seca' ? 'seca' : e.texto === 'En producción' ? 'produccion' : null) : null;
    if (est) cambios.set(e.animalId, [...(cambios.get(e.animalId) ?? []), { fecha: e.fecha, estado: est }]);
  }
  const m = new Map<string, ContextoVaca>();
  for (const a of d.animales) {
    if (a.sexo === 'Macho') continue;
    m.set(a.id, { partos: partos.get(a.id) ?? [], repro: repro.get(a.id) ?? [], fechaServicio: a.fechaServicio, partoProbable: a.partoProbable, estadoRepro: a.estadoRepro ?? '', cambios: cambios.get(a.id) ?? [] });
  }
  cacheCtx.set(d.animales, { partos: d.partos, eventos: d.eventos, trabajos: d.trabajos, m });
  return m;
}

export const sinContexto: ContextoVaca = { partos: [], repro: [], fechaServicio: null, partoProbable: null, estadoRepro: '' };

/** Vacas activas con controles lecheros (de `leche`, ya filtrados) y su estado a la fecha `ref`. */
export function vacasLeche(d: DatosLeche, leche: EventoTrabajo[], ref: Fecha): FilaVaca[] {
  const ctx = contextos(d);
  const porId = new Map(d.animales.map((a) => [a.id, a]));
  const porVaca = new Map<string, EventoTrabajo[]>();
  for (const e of leche) porVaca.set(e.animalId, [...(porVaca.get(e.animalId) ?? []), e]);
  const r: FilaVaca[] = [];
  for (const [id, evs] of porVaca) {
    const a = porId.get(id);
    if (!a || a.estado !== 'Activo') continue;
    r.push({ id, a, evs, v: vacaEnLeche(evs.map(aLeche), ctx.get(id) ?? sinContexto, ref) });
  }
  return r;
}

const cacheAlertas = new WeakMap<object, { pico: FilaVaca[]; abiertas: FilaVaca[]; hoy: Fecha; ctx: unknown }>();

/** Alertas de leche de hoy: vacas en su pico productivo y vacas con más de 90 días abiertos (para INICIO). */
export function alertasLeche(d: DatosLeche & { hoy: Fecha }): { pico: FilaVaca[]; abiertas: FilaVaca[] } {
  const ctx = contextos(d);
  const ya = cacheAlertas.get(d.trabajos);
  if (ya && ya.hoy === d.hoy && ya.ctx === ctx) return ya;
  const filas = vacasLeche(d, d.trabajos.filter((e) => e.tipo === 'leche'), d.hoy);
  const r = { pico: filas.filter((x) => x.v.pico), abiertas: filas.filter((x) => x.v.abiertaMas90), hoy: d.hoy, ctx };
  cacheAlertas.set(d.trabajos, r);
  return r;
}
