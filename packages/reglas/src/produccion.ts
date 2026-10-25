// Producción real de cada trabajo reproductivo: de las vacas servidas (inseminadas, transferidas o cubiertas), cuántas
// quedaron preñadas, cuántas parieron (un ternero nacido 265 a 300 días después del servicio, parido por ella: en FIV la
// receptora), cuántas parieron mal (aborto o ternero muerto al nacer), cuántas destetaron a su ternero y cuántas no
// (ternero muerto antes del destete). También el catálogo de toros: preñeces e hijos vivos en el hato.
import type { Fecha } from './texto.ts';
import { diasEntre, sumarDias } from './texto.ts';

export const DIAS_PARTO_MIN = 265;
export const DIAS_PARTO_MAX = 300;
/** Sin categoría Destete anotada, un ternero vivo de 8 meses o más cuenta como destetado. */
export const DIAS_DESTETE = 240;

export interface EventoProd {
  id: string;
  animalId: string;
  programa: string;
  tipo: string;
  resultado: string;
  toro: string;
  fecha: string | null;
  vieneDe: string | null;
}

export interface CriaProd {
  id: string;
  nacimiento: string | null;
  estado: string;
  categoria: string;
  bajaFecha: string | null;
}

export interface Produccion {
  programa: string;
  servidas: number;
  prenadas: number;
  vacias: number;
  sinDiagnostico: number;
  paridas: number;
  /** Aborto o ternero muerto al nacer (mortinato). */
  malParidas: number;
  destetaron: number;
  /** Ternero muerto antes del destete. */
  noDestetaron: number;
  /** Ternero vivo todavía al pie (no llegó al destete). */
  lactando: number;
  /** Preñadas que todavía no llegaron a la fecha de parto. */
  porParir: number;
  /** Preñadas que ya pasaron la fecha y no tienen ternero anotado: revisar. */
  sinParto: number;
}

const esServicioCria = (e: EventoProd) => e.tipo === 'inseminacion' || e.tipo === 'transferencia' || e.tipo === 'monta';
const prenada = (r: string) => r.startsWith('Preñada');
const aborto = (r: string) => /abort|mal pari|mortinato/i.test(r);

export type HijosDe = (vacaId: string) => CriaProd[];

/** Cría que corresponde a un servicio: nacida 265 a 300 días después. */
export function criaDelServicio(fechaServicio: Fecha, hijos: CriaProd[]): CriaProd | null {
  return hijos.find((h) => h.nacimiento && (() => { const d = diasEntre(fechaServicio, h.nacimiento!); return d >= DIAS_PARTO_MIN && d <= DIAS_PARTO_MAX; })()) ?? null;
}

/** Cómo terminó una cría: mortinato (murió el día que nació), no destetó (murió de lactante), destetó, o todavía al pie. */
export function finDeCria(h: CriaProd, hoy: Fecha): 'mortinato' | 'noDesteto' | 'desteto' | 'lactando' {
  if (h.estado === 'Muerto') {
    if (h.nacimiento && h.bajaFecha && diasEntre(h.nacimiento, h.bajaFecha) <= 1) return 'mortinato';
    if (h.categoria === 'Destete' || (h.nacimiento && h.bajaFecha && diasEntre(h.nacimiento, h.bajaFecha) >= DIAS_DESTETE)) return 'desteto';
    return 'noDesteto';
  }
  if (h.categoria !== 'Lactante') return 'desteto';
  if (h.nacimiento && diasEntre(h.nacimiento, hoy) >= DIAS_DESTETE) return 'desteto';
  return 'lactando';
}

/** Producción real de cada programa con servicios (IATF, FIV, monta). */
export function produccionPorTrabajo(eventos: EventoProd[], hijosDe: HijosDe, hoy: Fecha): Map<string, Produccion> {
  const diagDe = new Map<string, EventoProd>();
  for (const e of eventos) if (e.vieneDe && (e.tipo === 'diagnostico' || e.tipo === 'control')) diagDe.set(e.vieneDe, e);
  const abortoDe = new Map<string, EventoProd>();
  for (const e of eventos) if (e.vieneDe && aborto(e.resultado)) abortoDe.set(e.vieneDe, e);
  const m = new Map<string, Produccion>();
  for (const sv of eventos) {
    if (!esServicioCria(sv) || !sv.programa) continue;
    const p = m.get(sv.programa) ?? { programa: sv.programa, servidas: 0, prenadas: 0, vacias: 0, sinDiagnostico: 0, paridas: 0, malParidas: 0, destetaron: 0, noDestetaron: 0, lactando: 0, porParir: 0, sinParto: 0 };
    m.set(sv.programa, p);
    p.servidas++;
    const d = diagDe.get(sv.id);
    const cria = sv.fecha ? criaDelServicio(sv.fecha, hijosDe(sv.animalId)) : null;
    if (d && prenada(d.resultado)) p.prenadas++;
    else if (d && d.resultado === 'Vacía') p.vacias++;
    else if (!d && !cria) p.sinDiagnostico++;
    if (cria) {
      if (!(d && prenada(d.resultado))) p.prenadas++; // parió sin diagnóstico anotado: estuvo preñada
      const fin = finDeCria(cria, hoy);
      if (fin === 'mortinato') p.malParidas++;
      else {
        p.paridas++;
        if (fin === 'desteto') p.destetaron++;
        else if (fin === 'noDesteto') p.noDestetaron++;
        else p.lactando++;
      }
    } else if (abortoDe.has(sv.id) || (d && aborto(d.resultado))) {
      p.malParidas++;
    } else if (d && prenada(d.resultado) && sv.fecha) {
      if (hoy < sumarDias(sv.fecha, DIAS_PARTO_MAX)) p.porParir++;
      else p.sinParto++;
    }
  }
  return m;
}

/** Nombre del toro que cuenta en un servicio con dos toros («El Criador / Carcaza» → el último, decisión del 25/10/2026). */
export const toroQueCuenta = (toro: string) => toro.split(' / ').map((x) => x.trim()).filter(Boolean).pop() ?? '';

export interface ToroProd {
  servicios: number;
  prenadas: number;
  hijosVivos: number;
  hijosTotal: number;
  /** Raza más común de sus hijos (el Excel no trae la raza del toro). */
  raza: string;
}

/** Por toro (clave normalizada): servicios, preñeces concebidas, hijos vivos en el hato y raza de sus hijos. */
export function produccionPorToro(
  eventos: EventoProd[],
  hijos: { padre: string; estado: string; raza: string }[],
  clave: (nombre: string) => string,
): Map<string, ToroProd> {
  const m = new Map<string, ToroProd & { razas: Map<string, number> }>();
  const de = (k: string) => {
    let x = m.get(k);
    if (!x) { x = { servicios: 0, prenadas: 0, hijosVivos: 0, hijosTotal: 0, raza: '', razas: new Map() }; m.set(k, x); }
    return x;
  };
  const diagDe = new Map<string, EventoProd>();
  for (const e of eventos) if (e.vieneDe && (e.tipo === 'diagnostico' || e.tipo === 'control')) diagDe.set(e.vieneDe, e);
  for (const sv of eventos) {
    if (!esServicioCria(sv) || !sv.toro) continue;
    const k = clave(toroQueCuenta(sv.toro));
    if (!k) continue;
    const x = de(k);
    x.servicios++;
    if (diagDe.get(sv.id)?.resultado.startsWith('Preñada')) x.prenadas++;
  }
  for (const h of hijos) {
    if (!h.padre) continue;
    const k = clave(toroQueCuenta(h.padre));
    if (!k) continue;
    const x = de(k);
    x.hijosTotal++;
    if (h.estado === 'Activo') x.hijosVivos++;
    if (h.raza) x.razas.set(h.raza, (x.razas.get(h.raza) ?? 0) + 1);
  }
  const r = new Map<string, ToroProd>();
  for (const [k, x] of m) {
    const raza = [...x.razas.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? '';
    r.set(k, { servicios: x.servicios, prenadas: x.prenadas, hijosVivos: x.hijosVivos, hijosTotal: x.hijosTotal, raza });
  }
  return r;
}

/** ¿El programa cae dentro del rango de fechas? (se cruza con el rango; sin rango, sí). */
export function enRango(desde: string | null, hasta: string | null, f0: Fecha | null, f1: Fecha | null): boolean {
  if (!f0 && !f1) return true;
  const a = desde ?? hasta, b = hasta ?? desde;
  if (!a || !b) return false;
  if (f0 && b < f0) return false;
  if (f1 && a > f1) return false;
  return true;
}
