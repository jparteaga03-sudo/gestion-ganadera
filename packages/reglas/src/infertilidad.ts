// Abortos y servicios improductivos (v0.9.16, reglas del dueño del 15/10 y del 27/10/2026):
// - Una vaca que estaba preñada y en un diagnóstico (de rutina, en la manga o un trabajo aislado) sale vacía, sin haber
//   parido en el medio, suma un aborto (sin preguntar). También cuentan los abortos anotados (Excel, manga, NACIMIENTOS).
// - Dos abortos → candidata a descarte automática.
// - Tres o más servicios improductivos seguidos (que no terminaron en un ternero nacido) → candidata a descarte automática.
import type { Fecha } from './texto.ts';
import { diasEntre, fmt, sumarDias } from './texto.ts';

export interface EvInf {
  id: string;
  animal: string;
  tipo: string;
  fecha: Fecha | null;
  resultado: string;
  vieneDe: string | null;
  programa: string;
  toro: string;
  /** De dónde salió (los de la manga empiezan con «Manga»). */
  origen?: string;
}

export const esAborto = (r: string) => /abort/i.test(r);
const esPrenada = (r: string) => /^preñ/i.test(r);
const esVacia = (r: string) => /^vac[ií]a|anestro/i.test(r);
const esServicio = (t: string) => t === 'inseminacion' || t === 'transferencia' || t === 'monta';

export interface AbortoDetectado {
  animal: string;
  /** El diagnóstico en que salió vacía. */
  fecha: Fecha;
  /** El diagnóstico de preñez anterior. */
  prenadaEl: Fecha;
  servicio: EvInf | null;
}

/** Los servicios de cada animal (los que están a 5 días o menos cuentan como uno: doble inseminación). */
function serviciosDe(evs: EvInf[]): EvInf[] {
  const l = evs.filter((e) => esServicio(e.tipo) && e.fecha).sort((a, b) => a.fecha!.localeCompare(b.fecha!));
  const out: EvInf[] = [];
  for (const e of l) if (!out.length || diasEntre(out[out.length - 1].fecha!, e.fecha!) > 5) out.push(e);
  return out;
}

/**
 * Preñada → vacía sin parto en el medio = aborto. Para no confundir un parto que no está anotado con un aborto, el vacío
 * tiene que llegar antes de que pudiera haber parido: hasta 265 días después del servicio (o 245 después del
 * diagnóstico de preñez si no se sabe el servicio). Un vacío de la manga (lo palpó el veterinario) vale hasta 365 días
 * (decisión del 19/11/2026: la vaca con parto atrasado que se palpa vacía suma un aborto).
 */
export function abortosDetectados(evs: EvInf[], nacimientos: Map<string, Fecha[]>): AbortoDetectado[] {
  const porAnimal = new Map<string, EvInf[]>();
  for (const e of evs) if (e.fecha) { const l = porAnimal.get(e.animal); if (l) l.push(e); else porAnimal.set(e.animal, [e]); }
  const out: AbortoDetectado[] = [];
  for (const [animal, l] of porAnimal) {
    const servs = serviciosDe(l);
    const items: { fecha: Fecha; que: 'P' | 'V' | 'A' | 'N'; e?: EvInf }[] = [];
    for (const e of l) {
      if (e.tipo !== 'diagnostico' && e.tipo !== 'control') continue;
      if (esAborto(e.resultado)) items.push({ fecha: e.fecha!, que: 'A', e });
      else if (esPrenada(e.resultado)) items.push({ fecha: e.fecha!, que: 'P', e });
      else if (esVacia(e.resultado)) items.push({ fecha: e.fecha!, que: 'V', e });
    }
    for (const f of nacimientos.get(animal) ?? []) items.push({ fecha: f, que: 'N' });
    const orden = { N: 0, A: 1, P: 2, V: 3 };
    items.sort((a, b) => a.fecha.localeCompare(b.fecha) || orden[a.que] - orden[b.que]);
    let preg: { fecha: Fecha } | null = null;
    for (const it of items) {
      if (it.que === 'N' || it.que === 'A') { preg = null; continue; }
      if (it.que === 'P') { preg = preg ?? { fecha: it.fecha }; continue; }
      if (!preg) continue;
      const serv = [...servs].reverse().find((s) => s.fecha! <= preg!.fecha && diasEntre(s.fecha!, preg!.fecha) <= 300) ?? null;
      // 19/11/2026: si el vacío lo encontró el veterinario en la manga (palpación o ecografía), él confirma que perdió la
      // preñez aunque ya hubiera pasado la fecha de parto (no parió: no tiene parto anotado) → aborto, hasta un año
      const enManga = /^Manga\b/.test(it.e?.origen ?? '');
      const limite = enManga ? (serv ? sumarDias(serv.fecha!, 365) : sumarDias(preg.fecha, 345)) : serv ? sumarDias(serv.fecha!, 265) : sumarDias(preg.fecha, 245);
      if (it.fecha > preg.fecha && it.fecha <= limite) out.push({ animal, fecha: it.fecha, prenadaEl: preg.fecha, servicio: serv });
      preg = null;
    }
  }
  return out;
}

export interface InfoInfertilidad {
  abortos: Fecha[];
  /** Servicios improductivos seguidos hasta hoy (los últimos) y sus fechas. */
  racha: Fecha[];
  /**
   * v0.9.31: la última racha que llegó a SERVICIOS_DESCARTE. Una preñez posterior corta la racha pero NO esta marca
   * (decisión del 10/11/2026: la candidata sigue en la hoja de descartes, como preñada, hasta parir un ternero vivo);
   * solo un ternero nacido de un servicio posterior la borra.
   */
  marcada?: Fecha[];
}

/**
 * Por cada animal: sus abortos (anotados o detectados; dos a menos de 30 días son el mismo) y la racha final de servicios
 * improductivos. Un servicio es improductivo si después salió vacía, abortó o se volvió a servir antes de poder parir;
 * productivo si nació un ternero 250 a 310 días después; una preñez en curso (o una que no tiene el parto anotado) corta
 * la racha; un servicio sin ningún dato todavía no cuenta.
 */
export function infertilidad(evs: EvInf[], nacimientos: Map<string, Fecha[]>, abortosApp: { animal: string; fecha: Fecha }[], hoy: Fecha): Map<string, InfoInfertilidad> {
  const porAnimal = new Map<string, EvInf[]>();
  for (const e of evs) if (e.fecha) { const l = porAnimal.get(e.animal); if (l) l.push(e); else porAnimal.set(e.animal, [e]); }
  const ids = new Set([...porAnimal.keys(), ...abortosApp.map((a) => a.animal)]);
  const out = new Map<string, InfoInfertilidad>();
  for (const animal of ids) {
    const l = porAnimal.get(animal) ?? [];
    // abortos: los anotados (resultado «Aborto…», incluidos los detectados que ya se agregaron como eventos) y los de NACIMIENTOS
    const fechasA = [...l.filter((e) => esAborto(e.resultado)).map((e) => e.fecha!), ...abortosApp.filter((a) => a.animal === animal).map((a) => a.fecha)].sort();
    const abortos: Fecha[] = [];
    for (const f of fechasA) if (!abortos.length || diasEntre(abortos[abortos.length - 1], f) > 30) abortos.push(f);
    const servs = serviciosDe(l);
    const nac = (nacimientos.get(animal) ?? []).slice().sort();
    const diags = l.filter((e) => (e.tipo === 'diagnostico' || e.tipo === 'control') && !esAborto(e.resultado));
    let racha: Fecha[] = [];
    let marcada: Fecha[] = [];
    servs.forEach((s, i) => {
      const f = s.fecha!;
      const sig = servs[i + 1]?.fecha ?? null;
      const hasta = sig ?? hoy;
      if (nac.some((n) => { const d = diasEntre(f, n); return d >= 250 && d <= 310; })) { racha = []; marcada = []; return; }
      const abortoDespues = abortos.some((a) => a > f && diasEntre(f, a) <= 300 && (!sig || a <= sig));
      const vaciaDespues = diags.some((d) => (d.vieneDe === s.id || (d.fecha! > sumarDias(f, 20) && d.fecha! <= hasta)) && esVacia(d.resultado));
      const prenadaDespues = diags.some((d) => (d.vieneDe === s.id || (d.fecha! > sumarDias(f, 20) && d.fecha! <= hasta)) && esPrenada(d.resultado));
      const reServida = !!sig && diasEntre(f, sig) < 250;
      if (abortoDespues || (vaciaDespues && !prenadaDespues) || (reServida && !prenadaDespues)) {
        racha = [...racha, f];
        if (racha.length >= SERVICIOS_DESCARTE) marcada = racha;
        return;
      }
      if (prenadaDespues) { racha = []; return; }
      // sin ningún dato: todavía no se sabe (no suma ni corta)
    });
    if (abortos.length || racha.length || marcada.length) out.set(animal, { abortos, racha, ...(marcada.length ? { marcada } : {}) });
  }
  return out;
}

export interface CandidataAuto {
  animalId: string;
  fecha: Fecha | null;
  trabajo: string;
  motivo: string;
}

export const ABORTOS_DESCARTE = 2;
export const SERVICIOS_DESCARTE = 3;

/** Candidatas automáticas: 2 abortos o 3 servicios improductivos seguidos. */
export function candidatasAutomaticas(info: Map<string, InfoInfertilidad>, activo: (animal: string) => boolean): CandidataAuto[] {
  const out: CandidataAuto[] = [];
  for (const [animal, x] of info) {
    if (!activo(animal)) continue;
    const m: string[] = [];
    let fecha: Fecha | null = null;
    if (x.abortos.length >= ABORTOS_DESCARTE) { m.push(`${x.abortos.length} abortos (${x.abortos.map(fmt).join(', ')})`); fecha = x.abortos[x.abortos.length - 1]; }
    // la racha de hoy o, si una preñez la cortó, la última que llegó al límite (sigue hasta que nazca un ternero)
    const r = x.racha.length >= SERVICIOS_DESCARTE ? x.racha : (x.marcada ?? []);
    if (r.length >= SERVICIOS_DESCARTE) {
      m.push(`${r.length} servicios seguidos sin ternero (${r.map(fmt).join(', ')})`);
      const u = r[r.length - 1];
      if (!fecha || u > fecha) fecha = u;
    }
    if (m.length) out.push({ animalId: animal, fecha, trabajo: 'Regla automática', motivo: m.join(' · ') });
  }
  return out;
}
