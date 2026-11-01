// Candidatas a descarte (v0.9.16): las manuales (calificación DESCARTE, la marca de la manga, el «Resultado final:
// Descarte» del Excel) y las automáticas (2 abortos o 3 servicios seguidos sin ternero). Una sola fuente para INICIO,
// CANDIDATAS A DESCARTE, la manga y «Preguntar a la app». Se calcula una vez por cada cambio de los datos.
import type { Candidata } from '../../packages/reglas/src/descarte.ts';
import { avisoPartoReciente, candidatasDescarte, eventosDescarte } from '../../packages/reglas/src/descarte.ts';
import { indiceFamilia } from '../../packages/reglas/src/familia.ts';
import type { InfoInfertilidad } from '../../packages/reglas/src/infertilidad.ts';
import { candidatasAutomaticas, infertilidad } from '../../packages/reglas/src/infertilidad.ts';
import type { Parto } from '../../packages/reglas/src/nacimientos.ts';
import type { Fecha } from '../../packages/reglas/src/texto.ts';
import type { Animal, EventoRepro, EventoTrabajo } from './tipos.ts';

interface DatosCand {
  animales: Animal[];
  eventos: EventoRepro[];
  trabajos: EventoTrabajo[];
  partos?: Parto[];
  hoy: string;
}

/** Fechas de parto de cada vaca: sus crías con fecha de nacimiento y los partos de NACIMIENTOS (sin abortos). */
export function nacimientosPorMadre(animales: Animal[], partos: Parto[]): Map<string, Fecha[]> {
  const fam = indiceFamilia(animales);
  const porId = new Map(animales.map((a) => [a.id, a]));
  const m = new Map<string, Fecha[]>();
  for (const [madre, hijos] of fam.hijosParidos) for (const h of hijos) { const n = porId.get(h)?.nacimiento; if (n) m.set(madre, [...(m.get(madre) ?? []), n]); }
  for (const p of partos) if (p.tipo !== 'Aborto' && p.crias.length) m.set(p.madreId, [...(m.get(p.madreId) ?? []), p.fecha]);
  return m;
}

let ultimo: { clave: unknown[]; info: Map<string, InfoInfertilidad> } | null = null;

/** Abortos y servicios improductivos de cada vaca (con caché). */
export function infertilidadDe(d: DatosCand): Map<string, InfoInfertilidad> {
  const partos = d.partos ?? [];
  const clave = [d.animales, d.eventos, d.partos, d.hoy];
  if (ultimo && ultimo.clave.every((x, i) => x === clave[i])) return ultimo.info;
  const evs = d.eventos.map((e) => ({ id: e.id, animal: e.animalId, tipo: e.tipo, fecha: e.fecha, resultado: e.resultado, vieneDe: e.vieneDe, programa: e.programa, toro: e.toro }));
  const abortosApp = partos.filter((p) => p.tipo === 'Aborto').map((p) => ({ animal: p.madreId, fecha: p.fecha }));
  const info = infertilidad(evs, nacimientosPorMadre(d.animales, partos), abortosApp, d.hoy);
  ultimo = { clave, info };
  return info;
}

/** Todas las candidatas a descarte (manuales y automáticas); si una vaca está por las dos, se juntan los motivos. */
export function candidatasDe(d: DatosCand, activo: (id: string) => boolean): Candidata[] {
  const manuales = candidatasDescarte(eventosDescarte(d.trabajos, d.eventos), activo);
  const porId = new Map(d.animales.map((a) => [a.id, a]));
  // solo hembras que llevan estado reproductivo
  const auto = candidatasAutomaticas(infertilidadDe(d), (id) => { const a = porId.get(id); return !!a && a.sexo === 'Hembra' && activo(id); });
  const m = new Map<string, Candidata>(manuales.map((c) => [c.animalId, c]));
  for (const c of auto) {
    const ya = m.get(c.animalId);
    m.set(c.animalId, ya ? { ...ya, motivo: `${ya.motivo} · ${c.motivo}` } : c);
  }
  // v0.9.22: una candidata por no preñar que parió hace poco se avisa (no se saca en silencio)
  const nac = nacimientosPorMadre(d.animales, d.partos ?? []);
  for (const [id, c] of m) { const aviso = avisoPartoReciente(c, nac.get(id) ?? []); if (aviso) m.set(id, { ...c, aviso }); }
  return [...m.values()].sort((x, y) => (y.fecha ?? '').localeCompare(x.fecha ?? ''));
}
