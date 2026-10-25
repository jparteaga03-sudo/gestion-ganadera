// Bajas (muertes, descartes y ventas): reglas puras.

/** A dónde va un animal descartado o vendido (decisión del 25/10/2026). */
export const DESTINOS_BAJA = ['Matadero', 'Consumo interno', 'Venta en pie'];
export const TIPOS_BAJA = [{ estado: 'Muerto', t: 'Muerte' }, { estado: 'Vendido', t: 'Venta' }, { estado: 'Descarte', t: 'Descarte' }];

/** Destino escrito dentro de la causa («…DESTINADO PARA CONSUMO INTERNO»); vacío = sin especificar. */
export function destinoDeCausa(causa: string): string {
  const x = causa.toUpperCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  if (x.includes('CONSUMO INTERNO') || x.includes('CONSUMO DE LA CABANA')) return 'Consumo interno';
  if (x.includes('MATADERO') || x.includes('FRIGORIFICO')) return 'Matadero';
  if (x.includes('EN PIE')) return 'Venta en pie';
  return '';
}

/** La causa sin la parte del destino: «DESCARTE POR INFERTILIDAD. DESTINADO PARA CONSUMO INTERNO» → «DESCARTE POR INFERTILIDAD». */
export function causaSinDestino(causa: string): string {
  return causa.replace(/[.,;]?\s*DESTINAD[OA]\s+(PARA|A|AL)\s+.*$/i, '').trim();
}

/** Causa resumida para agrupar: «MUERTE POR APARENTE PICADURA DE VIBORA» → «Picadura de víbora». */
export function causaCorta(c: string): string {
  let x = c.trim().toUpperCase().replace(/[ÀÁÂ]/g, 'A').replace(/[ÈÉÊ]/g, 'E').replace(/[ÌÍÎ]/g, 'I').replace(/[ÒÓÔ]/g, 'O').replace(/[ÙÚÛ]/g, 'U');
  if (!x || x === 'DESCONOCIDA' || x === 'DESCONOCIDO' || x === 'SIN DATO') return 'Desconocida';
  x = x.replace(/^(MUERTE|MUERTO|MURIO)\s+POR\s+/, '').replace(/^DESCARTE\s+POR\s+/, '').replace(/^APARENTE\s+/, '').replace(/^POR\s+/, '');
  x = x.split(/[.;]/)[0].trim();
  if (x.includes('VIBORA') || x.includes('VIVORA')) return 'Picadura de víbora';
  if (x.includes('HIPOTERMIA')) return 'Hipotermia';
  if (x.includes('INFERTIL')) return 'Infertilidad';
  if (x.includes('ANEMIA')) return 'Anemia severa';
  if (x.includes('TIMPANISMO')) return 'Timpanismo';
  if (x.includes('INTOXICA')) return 'Intoxicación';
  if (x.includes('ACCIDENTE')) return 'Accidente';
  if (x.includes('HERNIA')) return 'Hernia umbilical';
  if (x.includes('LESION')) return 'Lesión';
  if (x.includes('INDETERMINADA')) return 'Enfermedad indeterminada';
  const t = x.toLowerCase();
  return t.charAt(0).toUpperCase() + t.slice(1);
}

// ---------------------------------------------------------------- índice de mortalidad (v0.9)

export interface AnimalMortalidad {
  id: string;
  estado: string;
  categoria: string;
  lote: string;
  nacimiento: string | null;
  bajaFecha: string | null;
}

export interface FilaMortalidad {
  grupo: string;
  /** Animales que estuvieron en el hato en el período: activos hoy + los que tuvieron su baja dentro o después del período. */
  expuestos: number;
  muertos: number;
  /** muertos / expuestos × 100; null si no hubo expuestos. */
  indice: number | null;
}

export interface Mortalidad {
  filas: FilaMortalidad[];
  total: FilaMortalidad;
  /** Muertes sin fecha: con un período elegido no se pueden ubicar y quedan fuera (se avisan). */
  muertesSinFecha: number;
}

/** El animal estuvo en el hato en algún momento del período [desde, hasta] (null = sin límite). */
export function estuvoEnPeriodo(a: AnimalMortalidad, desde: string | null, hasta: string | null): boolean {
  if (hasta && a.nacimiento && a.nacimiento > hasta) return false;
  if (a.estado === 'Activo') return true;
  if (!desde && !hasta) return true;
  if (!a.bajaFecha) return false;
  return !desde || a.bajaFecha >= desde;
}

/** Murió dentro del período (sin período: todas las muertes, con o sin fecha). */
export function murioEnPeriodo(a: AnimalMortalidad, desde: string | null, hasta: string | null): boolean {
  if (a.estado !== 'Muerto') return false;
  if (!desde && !hasta) return true;
  if (!a.bajaFecha) return false;
  return (!desde || a.bajaFecha >= desde) && (!hasta || a.bajaFecha <= hasta);
}

const fila = (grupo: string, expuestos: number, muertos: number): FilaMortalidad => ({ grupo, expuestos, muertos, indice: expuestos ? (100 * muertos) / expuestos : null });

/**
 * Índice de mortalidad por categoría o por tropa (lote) en un período: muertes del período / animales expuestos
 * (activos + los que murieron, se vendieron o se descartaron dentro o después del período). La categoría y la tropa
 * son las de hoy (en un animal con baja, las que tenía al darse de baja). Ordenado por expuestos.
 */
export function indiceMortalidad(animales: AnimalMortalidad[], por: 'categoria' | 'lote', desde: string | null, hasta: string | null): Mortalidad {
  const m = new Map<string, { e: number; mu: number }>();
  let e = 0, mu = 0, sinFecha = 0;
  for (const a of animales) {
    if (a.estado === 'Muerto' && !a.bajaFecha && (desde || hasta)) sinFecha++;
    if (!estuvoEnPeriodo(a, desde, hasta)) continue;
    const k = (por === 'categoria' ? a.categoria : a.lote) || (por === 'categoria' ? 'Sin categoría' : 'Sin tropa');
    const x = m.get(k) ?? { e: 0, mu: 0 };
    x.e++;
    e++;
    if (murioEnPeriodo(a, desde, hasta)) { x.mu++; mu++; }
    m.set(k, x);
  }
  const filas = [...m.entries()].map(([k, x]) => fila(k, x.e, x.mu)).sort((p, q) => q.expuestos - p.expuestos || p.grupo.localeCompare(q.grupo));
  return { filas, total: fila('Todo el hato', e, mu), muertesSinFecha: sinFecha };
}

/** Muertes por mes (aaaa-mm) dentro del período, con los meses sin muertes en cero, para el gráfico. */
export function muertesPorMes(animales: AnimalMortalidad[], desde: string | null, hasta: string | null): { mes: string; muertos: number }[] {
  const meses = animales.filter((a) => a.estado === 'Muerto' && a.bajaFecha && murioEnPeriodo(a, desde, hasta)).map((a) => a.bajaFecha!.slice(0, 7));
  if (!meses.length) return [];
  const ini = (desde ?? [...meses].sort()[0] + '-01').slice(0, 7);
  const fin = (hasta ?? [...meses].sort().pop()! + '-01').slice(0, 7);
  const out: { mes: string; muertos: number }[] = [];
  let [y, mm] = ini.split('-').map(Number);
  for (let i = 0; i < 240; i++) {
    const k = `${y}-${String(mm).padStart(2, '0')}`;
    if (k > fin) break;
    out.push({ mes: k, muertos: meses.filter((x) => x === k).length });
    mm++;
    if (mm > 12) { mm = 1; y++; }
  }
  return out;
}

/** Bajas de un tipo dentro de un rango de fechas (las sin fecha solo entran si no hay rango). */
export function bajasEnRango<T extends { estado: string; bajaFecha: string | null }>(animales: T[], estado: string, desde: string | null, hasta: string | null): T[] {
  return animales.filter((a) => a.estado === estado && ((!desde && !hasta) || (!!a.bajaFecha && (!desde || a.bajaFecha >= desde) && (!hasta || a.bajaFecha <= hasta))));
}
