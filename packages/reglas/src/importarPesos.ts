// Importar pesos desde un Excel cualquiera (01/12/2026). Reconoce por el título la columna de identificación, la de
// fecha y las de peso (una sola con su fecha, o una por fecha: «PESO 20/10/2026»), deja elegirlas a mano y revisa cada
// fila antes de guardar: animal que no está, peso inválido, repetido en el archivo, ya guardado igual (se salta) o con
// otro peso ese mismo día (dudoso: solo se guarda si se pide).
import { normTitulo } from './columnas.ts';
import type { Celda, Fecha, Hoja } from './texto.ts';
import { fechaDeTitulo, s, toDate } from './texto.ts';
import { PESO_MAX, PESO_MIN } from './analisisPesos.ts';

export interface ColumnasPeso {
  fila: number;
  ident: number;
  fecha: number;
  /** Columna de raza (-1 = no hay): ayuda a elegir entre animales con el mismo N.º de ternero. */
  raza: number;
  /** Columnas de peso, cada una con la fecha de su título (null = sale de la columna de fecha o de la fecha única). */
  pesos: { col: number; fecha: Fecha | null }[];
}

const RE_ID = /^(EID|CHIP|ID|IDENTIFICACION|CARAVANA|ARETE|N TERNERO|NRO TERNERO|NUMERO|TERNERO|LOMO|LID|REGISTRO|RGD|RGN|ANIMAL|NO TERNERO|N DE TERNERO)\b/;

/** Busca la fila de títulos (en las primeras 15) y propone las columnas. */
export function proponerColumnas(h: Hoja, hoy: Fecha): ColumnasPeso | null {
  for (let r = 0; r < Math.min(15, h.length); r++) {
    const t = (h[r] ?? []).map((c) => normTitulo(c));
    const pesos = t.map((x, i) => ({ x, i })).filter(({ x }) => /\bPESO\b|\bKG\b/.test(x) && !/NAC/.test(x));
    if (!pesos.length) continue;
    const ident = t.findIndex((x) => RE_ID.test(x));
    const fecha = t.findIndex((x) => /^FECHA/.test(x));
    const raza = t.findIndex((x) => /^RAZA\b/.test(x));
    return {
      fila: r, ident, fecha, raza,
      pesos: pesos.map(({ i }) => { const f = fechaDeTitulo(s(h[r][i])); return { col: i, fecha: f && f > hoy ? `${hoy.slice(0, 4)}${f.slice(4)}` : f }; }),
    };
  }
  return null;
}

export interface Identificado<A> {
  animal: A | null;
  /** Varios animales con eso (no se elige solo). */
  varios: boolean;
}

export type EstadoFilaPeso = 'ok' | 'noExiste' | 'varios' | 'pesoInvalido' | 'sinFecha' | 'repetidoArchivo' | 'yaGuardado' | 'dudoso';

export const TEXTO_FILA: Record<EstadoFilaPeso, string> = {
  ok: 'Se guarda',
  noExiste: 'No está en el inventario',
  varios: 'Hay varios animales con eso',
  pesoInvalido: `Peso inválido (entre ${PESO_MIN} y 1.300 kg)`,
  sinFecha: 'Sin fecha',
  repetidoArchivo: 'Repetido en el archivo con otro peso',
  yaGuardado: 'Ya está guardado igual (se salta)',
  dudoso: 'Ese día ya tiene otro peso en la app',
};

export interface FilaPeso<A> {
  fila: number;
  ident: string;
  animal: A | null;
  fecha: Fecha | null;
  pesoTxt: string;
  valor: number | null;
  estado: EstadoFilaPeso;
  /** El peso que ya tiene guardado ese día (dudoso o ya guardado). */
  guardado?: number;
}

const leerPeso = (v: Celda): number | null => {
  if (typeof v === 'number') return v;
  const t = s(v).replace(/\s*kg$/i, '').trim();
  if (!/^\d+([.,]\d+)?$/.test(t)) return NaN;
  return Number(t.replace(',', '.'));
};

/**
 * Revisa cada celda de peso. `identificar(texto)` busca el animal; `guardados(animal, fecha)` = pesos que ya tiene en la
 * app ese día; `fechaUnica` = la fecha para todo cuando no hay columna de fecha ni fecha en el título.
 */
export function revisarFilasPeso<A extends { id: string }>(h: Hoja, c: ColumnasPeso, identificar: (t: string, raza: string) => Identificado<A>, guardados: (animal: string, fecha: Fecha) => number[], fechaUnica: Fecha | null): FilaPeso<A>[] {
  const out: FilaPeso<A>[] = [];
  for (let r = c.fila + 1; r < h.length; r++) {
    const fila = h[r] ?? [];
    const ident = c.ident >= 0 ? s(fila[c.ident]).trim() : '';
    for (const p of c.pesos) {
      const pesoTxt = s(fila[p.col]).trim();
      if (!pesoTxt) continue;
      if (!ident && /^TOTAL|PROMEDIO/i.test(s(fila[0]))) continue;
      const fecha = p.fecha ?? (c.fecha >= 0 ? toDate(fila[c.fecha]) : null) ?? fechaUnica;
      const valor = leerPeso(fila[p.col]);
      const id = ident ? identificar(ident, c.raza >= 0 ? s(fila[c.raza]).trim() : '') : { animal: null, varios: false };
      const base = { fila: r + 1, ident, animal: id.animal, fecha, pesoTxt, valor: valor !== null && Number.isFinite(valor) ? valor : null };
      let estado: EstadoFilaPeso = 'ok';
      if (!id.animal) estado = id.varios ? 'varios' : 'noExiste';
      else if (valor === null || !Number.isFinite(valor) || valor < PESO_MIN || valor > PESO_MAX) estado = 'pesoInvalido';
      else if (!fecha) estado = 'sinFecha';
      out.push({ ...base, estado });
    }
  }
  // repetidos en el archivo (mismo animal y día): iguales = uno solo; distintos = no se guardan
  const vistos = new Map<string, FilaPeso<A>[]>();
  for (const f of out) if (f.estado === 'ok') { const k = f.animal!.id + '|' + f.fecha; vistos.set(k, [...(vistos.get(k) ?? []), f]); }
  for (const l of vistos.values()) {
    if (l.length < 2) continue;
    const distintos = new Set(l.map((f) => f.valor)).size > 1;
    l.forEach((f, i) => { if (distintos) f.estado = 'repetidoArchivo'; else if (i > 0) f.estado = 'yaGuardado'; });
  }
  for (const f of out) {
    if (f.estado !== 'ok') continue;
    const g = guardados(f.animal!.id, f.fecha!);
    if (!g.length) continue;
    if (g.some((x) => Math.abs(x - f.valor!) < 0.05)) { f.estado = 'yaGuardado'; f.guardado = f.valor!; } else { f.estado = 'dudoso'; f.guardado = g[0]; }
  }
  return out;
}
