// Cumplimiento de partos (v0.9.33): arma lo que necesita la regla (packages/reglas/src/cumplimiento.ts) con los datos de
// la app: las hembras adultas (también las que tienen baja: se ven, pero no cuentan), la hoja de vida reproductiva, los
// partos conocidos (crías con su madre en el inventario + NACIMIENTOS, juntos si son el mismo parto) y las gestaciones
// estimadas al palpar. Sin React; se calcula una vez por cada cambio de los datos.
import { aplicaRepro } from '../../packages/reglas/src/campos.ts';
import type { EstimadaCump, EvCump, MadreCump, PartoCump, PrenezEsperada } from '../../packages/reglas/src/cumplimiento.ts';
import { cumplimientoPartos } from '../../packages/reglas/src/cumplimiento.ts';
import { indiceFamilia } from '../../packages/reglas/src/familia.ts';
import type { Parto } from '../../packages/reglas/src/nacimientos.ts';
import { diasEntre } from '../../packages/reglas/src/texto.ts';
import type { Animal, EventoRepro, EventoTrabajo } from './tipos.ts';

export interface DatosCump {
  animales: Animal[];
  eventos: EventoRepro[];
  trabajos: EventoTrabajo[];
  partos: Parto[];
  hoy: string;
  /** 23/11/2026: el estado reproductivo guardado en la ficha y desde cuándo. */
  fichas?: Map<string, { repro: string; desde: string | null }>;
}

/** Una preñez esperada con su madre y la raza que se espera de la cría. */
export interface FilaCumplimiento extends PrenezEsperada {
  a: Animal;
  raza: string;
}

/** Partos de cada madre: las crías que parió (en FIV, la receptora) y los partos de NACIMIENTOS; a 30 días o menos = el mismo. */
export function partosParaCumplimiento(animales: Animal[], partos: Parto[]): Map<string, PartoCump[]> {
  const fam = indiceFamilia(animales);
  const porId = new Map(animales.map((a) => [a.id, a]));
  type Item = { fecha: string; vivo: boolean; id: string } | { fecha: string; parto: Parto };
  const items = new Map<string, Item[]>();
  const add = (m: string, x: Item) => { const l = items.get(m); if (l) l.push(x); else items.set(m, [x]); };
  for (const [madre, hijos] of fam.hijosParidos) {
    for (const id of hijos) {
      const h = porId.get(id);
      if (!h?.nacimiento) continue;
      const muertoAlNacer = h.estado === 'Muerto' && (!h.bajaFecha || diasEntre(h.nacimiento, h.bajaFecha) <= 1);
      add(madre, { fecha: h.nacimiento, vivo: !muertoAlNacer, id });
    }
  }
  for (const p of partos) add(p.madreId, { fecha: p.fecha, parto: p });
  const out = new Map<string, PartoCump[]>();
  for (const [madre, l] of items) {
    l.sort((a, b) => a.fecha.localeCompare(b.fecha));
    const grupos: Item[][] = [];
    for (const x of l) {
      const g = grupos[grupos.length - 1];
      if (g && diasEntre(g[0].fecha, x.fecha) <= 30) g.push(x); else grupos.push([x]);
    }
    out.set(madre, grupos.map((g): PartoCump => {
      const app = g.find((x): x is { fecha: string; parto: Parto } => 'parto' in x)?.parto;
      const crias = g.filter((x): x is { fecha: string; vivo: boolean; id: string } => 'id' in x);
      const ids = [...new Set([...crias.map((c) => c.id), ...(app?.crias.map((c) => c.animalId).filter(Boolean) ?? [])])];
      if (app) {
        const vivas = app.tipo === 'Mortinato' || app.tipo === 'Aborto' ? 0 : app.crias.filter((c) => c.viva).length;
        // una cría anotada viva que después figura muerta el día que nació: muerta al nacer
        const muertasDespues = app.crias.filter((c) => c.viva && crias.some((x) => x.id === c.animalId && !x.vivo)).length;
        return {
          fecha: app.fecha, vivas: Math.max(0, vivas - muertasDespues), muertas: app.crias.length - vivas + muertasDespues,
          aborto: app.tipo === 'Aborto', tipo: app.tipo, crias: ids,
        };
      }
      return { fecha: g[0].fecha, vivas: crias.filter((c) => c.vivo).length, muertas: crias.filter((c) => !c.vivo).length, crias: ids };
    }));
  }
  return out;
}

const evCump = (e: EventoRepro): EvCump => ({
  id: e.id, animal: e.animalId, tipo: e.tipo, fecha: e.fecha, resultado: e.resultado, vieneDe: e.vieneDe, programa: e.programa, toro: e.toro,
  donante: e.donante, razaEsperada: e.razaEsperada, titulo: e.titulo, sinServicio: !!e.datos?.sinServicio || !!e.datos?.desdePalpacion,
});

/** La gestación que se estimó al palpar (manga, lápiz o historial de la manga). */
export function estimadasDe(trabajos: EventoTrabajo[]): EstimadaCump[] {
  const out: EstimadaCump[] = [];
  for (const t of trabajos) {
    const dias = (t.datos as { gestacionDias?: unknown } | null | undefined)?.gestacionDias;
    if (t.tipo === 'diagnostico' && t.fecha && typeof dias === 'number' && dias > 0) out.push({ animal: t.animalId, fecha: t.fecha, dias });
  }
  return out;
}

let ultimo: { clave: unknown[]; filas: FilaCumplimiento[] } | null = null;

/** Todas las preñeces esperadas de la base con lo que pasó con cada una (con caché). */
export function cumplimientoDe(d: DatosCump): FilaCumplimiento[] {
  const clave = [d.animales, d.eventos, d.trabajos, d.partos, d.hoy, d.fichas];
  if (ultimo && ultimo.clave.every((x, i) => x === clave[i])) return ultimo.filas;
  const hembras = d.animales.filter((a) => a.sexo !== 'Macho' && aplicaRepro(a));
  const ids = new Set(hembras.map((a) => a.id));
  const porId = new Map(d.animales.map((a) => [a.id, a]));
  const madres: MadreCump[] = hembras.map((a) => ({ id: a.id, estado: a.estado, bajaFecha: a.bajaFecha ?? null, estadoRepro: a.estadoRepro, fechaServicio: a.fechaServicio, partoProbable: a.partoProbable, ficha: d.fichas?.get(a.id) ?? null }));
  const l = cumplimientoPartos(madres, d.eventos.filter((e) => ids.has(e.animalId)).map(evCump), partosParaCumplimiento(d.animales, d.partos), d.hoy, estimadasDe(d.trabajos));
  // la raza que se espera: la del servicio (RAZA ESPERADA), si no la de la donante (FIV) o la de la madre
  const donantePorReg = new Map<string, Animal>();
  for (const a of d.animales) for (const r of [a.rgd, a.rgn, a.la, a.areteA].filter(Boolean)) donantePorReg.set(r.toUpperCase().replace(/\s/g, ''), a);
  const filas = l.map((p): FilaCumplimiento => {
    const a = porId.get(p.animalId)!;
    const don = p.donante ? donantePorReg.get(p.donante.toUpperCase().replace(/\s/g, '')) : undefined;
    return { ...p, a, raza: p.razaEsperada || (p.metodo === 'FIV' ? don?.raza ?? '' : a.raza) || 'Pendiente' };
  });
  ultimo = { clave, filas };
  return filas;
}

/** Atrasadas sin parto anotado en los últimos `dias` días (para el aviso de INICIO y la manga): solo activas. */
export function atrasadasDe(d: DatosCump, dias = 365): FilaCumplimiento[] {
  return cumplimientoDe(d).filter((p) => p.resultado === 'atrasada' && p.a.estado === 'Activo' && (p.atraso ?? 0) <= dias);
}

/** Lo último que se calculó (para revisar en una prueba con datos reales). */
export const ultimoCumplimiento = (): FilaCumplimiento[] => ultimo?.filas ?? [];
