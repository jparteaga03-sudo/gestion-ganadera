// Resumen del hato en una imagen (v0.9.3): los números del informe de inventario (como el que arma el dueño a mano),
// con las definiciones de la app. Vientres = hembras que ya no son crías (lactantes y destetes nunca cuentan como
// vacías); el estado reproductivo separa preñadas IATF / FIV / otra, «Pendiente de confirmación» (servidas sin
// diagnóstico), vacías y sin diagnóstico. Funciones puras: la pantalla solo dibuja.
import { aplicaRepro, carimboDe } from './campos.ts';
import type { Fecha } from './texto.ts';
import { sumarDias } from './texto.ts';

export interface AnimalResumen {
  id: string;
  sexo: string;
  categoria: string;
  lote: string;
  estado: string;
  estadoRepro: string;
  partoProbable: Fecha | null;
  nacimiento: Fecha | null;
  pesoNacimiento?: number | null;
  padre: string;
  raza: string;
  funciones: string[];
  bajaFecha: Fecha | null;
  carimbo?: number | null;
}

/** Clase reproductiva de un vientre. */
export type ClaseRepro = 'IATF' | 'FIV' | 'Otra' | 'Pendiente' | 'Vacía' | 'Sin diagnóstico';
export const CLASES_REPRO: ClaseRepro[] = ['IATF', 'FIV', 'Otra', 'Pendiente', 'Vacía', 'Sin diagnóstico'];

export function claseRepro(estadoRepro: string): ClaseRepro {
  const e = estadoRepro.trim();
  if (/pendiente/i.test(e)) return 'Pendiente';
  if (/pre[ñn]ada/i.test(e)) {
    if (/IATF|\(IA\)/i.test(e)) return 'IATF';
    if (/FIV|\(TE\)/i.test(e)) return 'FIV';
    return 'Otra';
  }
  if (/^vac/i.test(e)) return 'Vacía';
  return 'Sin diagnóstico';
}
export const esPrenada = (c: ClaseRepro) => c === 'IATF' || c === 'FIV' || c === 'Otra';

/** Vientre: hembra que ya no es cría (no lactante ni destete). */
export const esVientre = (a: Pick<AnimalResumen, 'sexo' | 'categoria'>) => a.sexo === 'Hembra' && aplicaRepro(a);

export interface FilaLote {
  lote: string;
  total: number;
  iatf: number;
  fiv: number;
  otra: number;
  pendiente: number;
  vacias: number;
  /** Crías, machos y vientres sin diagnóstico. */
  otros: number;
}

export interface MesParto {
  /** «aaaa-mm», «cumplida» (fecha ya pasada) o «sin fecha». */
  clave: string;
  n: number;
}

export interface ResumenHato {
  corte: Fecha;
  mes: string; // aaaa-mm de los nacimientos
  total: number;
  hembras: number;
  machos: number;
  vientres: number;
  repro: Record<ClaseRepro, number>;
  prenadas: number;
  lotes: FilaLote[];
  categorias: [string, number][];
  nacimientos: {
    n: number;
    vivos: number;
    muertos: number;
    machos: number;
    hembras: number;
    porDia: number[]; // índice 0 = día 1 del mes
    razas: [string, number][];
    peso: { promedio: number; min: number; max: number; n: number } | null;
    lotes: [string, number][];
    madres: [string, number][];
    toros: [string, number][];
    hasta: Fecha; // último día considerado (fin de mes o corte)
  };
  partos30: { n: number; iatf: number; fiv: number; otra: number };
  partosPorMes: MesParto[];
  carimbos: [string, number][];
  bajasAnio: { anio: string; muertes: number; ventas: number; descartes: number; mortalidad: number };
}

const contar = (l: string[]): [string, number][] => {
  const m = new Map<string, number>();
  for (const x of l) m.set(x, (m.get(x) ?? 0) + 1);
  return [...m].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'es'));
};
const finDeMes = (mes: string): Fecha => {
  const [y, m] = mes.split('-').map(Number);
  const d = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return `${mes}-${String(d).padStart(2, '0')}`;
};
const ORDEN_CATEGORIAS = ['Nulípara', 'Primípara', 'Multípara', 'Destete', 'Lactante', 'Torillo', 'Toro', 'Por definir'];

/**
 * Todo el resumen al día de corte. `madreDe(id)` = categoría y funciones de la madre de un ternero (para «Madres»).
 * `mes` = aaaa-mm de los nacimientos (por defecto el del corte).
 */
export function resumirHato(
  animales: AnimalResumen[],
  corte: Fecha,
  op: { mes?: string; madreDe?: (id: string) => { categoria: string; funciones: string[] } | undefined } = {},
): ResumenHato {
  const mes = op.mes ?? corte.slice(0, 7);
  const activos = animales.filter((a) => a.estado === 'Activo');
  const repro = Object.fromEntries(CLASES_REPRO.map((c) => [c, 0])) as Record<ClaseRepro, number>;
  const porLote = new Map<string, FilaLote>();
  let vientres = 0;
  for (const a of activos) {
    const k = a.lote || 'Sin tropa';
    let f = porLote.get(k);
    if (!f) { f = { lote: k, total: 0, iatf: 0, fiv: 0, otra: 0, pendiente: 0, vacias: 0, otros: 0 }; porLote.set(k, f); }
    f.total++;
    if (!esVientre(a)) { f.otros++; continue; }
    vientres++;
    const c = claseRepro(a.estadoRepro);
    repro[c]++;
    if (c === 'IATF') f.iatf++;
    else if (c === 'FIV') f.fiv++;
    else if (c === 'Otra') f.otra++;
    else if (c === 'Pendiente') f.pendiente++;
    else if (c === 'Vacía') f.vacias++;
    else f.otros++;
  }
  const lotes = [...porLote.values()].sort((a, b) => b.total - a.total || a.lote.localeCompare(b.lote, 'es'));
  const categorias = contar(activos.map((a) => a.categoria || 'Por definir'))
    .sort((a, b) => b[1] - a[1] || ORDEN_CATEGORIAS.indexOf(a[0]) - ORDEN_CATEGORIAS.indexOf(b[0]));

  // nacimientos del mes (hasta el corte si el mes es el del corte)
  const hasta = finDeMes(mes) < corte ? finDeMes(mes) : corte;
  const nac = animales.filter((a) => a.nacimiento && a.nacimiento.startsWith(mes) && a.nacimiento <= hasta);
  const dias = Number(finDeMes(mes).slice(8, 10));
  const porDia = Array.from({ length: dias }, () => 0);
  for (const a of nac) porDia[Number(a.nacimiento!.slice(8, 10)) - 1]++;
  const pesos = nac.map((a) => a.pesoNacimiento).filter((p): p is number => typeof p === 'number' && p > 0);
  const madres = nac.map((a) => {
    const m = op.madreDe?.(a.id);
    if (!m) return 'sin madre en la app';
    if (m.funciones.includes('Donante')) return 'donantes';
    return (m.categoria || 'Por definir').toLowerCase().replace(/a$/, 'as');
  });
  const nacimientos = {
    n: nac.length,
    vivos: nac.filter((a) => a.estado === 'Activo').length,
    muertos: nac.filter((a) => a.estado === 'Muerto').length,
    machos: nac.filter((a) => a.sexo === 'Macho').length,
    hembras: nac.filter((a) => a.sexo === 'Hembra').length,
    porDia,
    razas: contar(nac.map((a) => a.raza || 'Pendiente')),
    peso: pesos.length ? { promedio: pesos.reduce((s, p) => s + p, 0) / pesos.length, min: Math.min(...pesos), max: Math.max(...pesos), n: pesos.length } : null,
    lotes: contar(nac.map((a) => a.lote || 'Sin tropa')),
    madres: contar(madres),
    toros: contar(nac.map((a) => a.padre.trim() ? titulo(a.padre) : 'sin dato')),
    hasta,
  };

  // partos: próximos 30 días y por mes de parto probable
  const prenadas = activos.filter((a) => esVientre(a) && esPrenada(claseRepro(a.estadoRepro)));
  const fin30 = sumarDias(corte, 29);
  const p30 = prenadas.filter((a) => a.partoProbable && a.partoProbable >= corte && a.partoProbable <= fin30);
  const partos30 = {
    n: p30.length,
    iatf: p30.filter((a) => claseRepro(a.estadoRepro) === 'IATF').length,
    fiv: p30.filter((a) => claseRepro(a.estadoRepro) === 'FIV').length,
    otra: p30.filter((a) => claseRepro(a.estadoRepro) === 'Otra').length,
  };
  const pm = new Map<string, number>();
  for (const a of prenadas) {
    const k = !a.partoProbable ? 'sin fecha' : a.partoProbable < corte ? 'cumplida' : a.partoProbable.slice(0, 7);
    pm.set(k, (pm.get(k) ?? 0) + 1);
  }
  const partosPorMes: MesParto[] = [
    ...(pm.get('cumplida') ? [{ clave: 'cumplida', n: pm.get('cumplida')! }] : []),
    ...[...pm].filter(([k]) => /^\d{4}-\d{2}$/.test(k)).sort((a, b) => a[0].localeCompare(b[0])).map(([clave, n]) => ({ clave, n })),
    ...(pm.get('sin fecha') ? [{ clave: 'sin fecha', n: pm.get('sin fecha')! }] : []),
  ];

  // carimbo (año de nacimiento) de los vientres
  const carimbos = contar(activos.filter(esVientre).map((a) => String(carimboDe(a) ?? 'sin dato')))
    .sort((a, b) => (a[0] === 'sin dato' ? 1 : b[0] === 'sin dato' ? -1 : a[0].localeCompare(b[0])));

  // bajas del año del corte
  const anio = corte.slice(0, 4);
  const delAnio = animales.filter((a) => a.estado !== 'Activo' && a.bajaFecha?.startsWith(anio) && a.bajaFecha <= corte);
  const muertes = delAnio.filter((a) => a.estado === 'Muerto').length;
  const expuestos = activos.length + delAnio.length;
  const bajasAnio = {
    anio, muertes,
    ventas: delAnio.filter((a) => a.estado === 'Vendido').length,
    descartes: delAnio.filter((a) => a.estado === 'Descarte').length,
    mortalidad: expuestos ? muertes / expuestos : 0,
  };

  return {
    corte, mes, total: activos.length,
    hembras: activos.filter((a) => a.sexo === 'Hembra').length,
    machos: activos.filter((a) => a.sexo === 'Macho').length,
    vientres, repro, prenadas: prenadas.length, lotes, categorias, nacimientos, partos30, partosPorMes, carimbos, bajasAnio,
  };
}

/** «EL CRIADOR» → «El Criador». */
export function titulo(t: string): string {
  return t.trim().toLowerCase().replace(/(^|[\s(/-])(\p{L})/gu, (_, a: string, b: string) => a + b.toUpperCase());
}

/** Porcentaje con coma: 0.27 → «27,0 %». */
export const pct = (x: number, dec = 1) => `${(x * 100).toFixed(dec).replace('.', ',')} %`;
