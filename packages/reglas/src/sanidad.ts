// SANIDAD: lo sanitario que ya está en el Excel de la cabaña (vacunas, desparasitaciones, vitaminas, tratamientos y la
// prueba de brucelosis) y los cálculos del módulo: trabajos, refuerzos (cuándo volver a aplicar), brucelosis y retiro
// de leche y carne. Las columnas se reconocen por su título (nunca por su posición) y el dueño puede corregir cómo se
// guarda cada una antes de pasarla.
import type { Celda, Fecha, Libro } from './texto.ts';
import { diasEntre, esFechaCelda, fechaDe, fechaDeTitulo, fmt, mayusculaInicial, numNorm, partes, s, sumarDias, toDate } from './texto.ts';
import { letraColumna, normTitulo } from './columnas.ts';
import { fechasDeColumna } from './historial.ts';
import { buscarHoja } from './importador.ts';

export type TipoProducto = 'Vacuna' | 'Desparasitación' | 'Vitamina o mineral' | 'Tratamiento' | 'Prueba';
export const TIPOS_PRODUCTO: TipoProducto[] = ['Vacuna', 'Desparasitación', 'Vitamina o mineral', 'Tratamiento', 'Prueba'];

export interface ProductoBase {
  clave: string;
  nombre: string;
  tipo: TipoProducto;
  laboratorio: string;
  /** Tratamientos: el motivo que dice el Excel («TRATAMIENTO LEPTOSPIRA»). */
  motivo: string;
}

const P = (clave: string, nombre: string, tipo: TipoProducto, laboratorio = '', motivo = ''): ProductoBase => ({ clave, nombre, tipo, laboratorio, motivo });

/**
 * Productos que aparecen en el Excel de la cabaña. Decisiones del 16/10/2026: LEPTOSPIRA e IBR son vacunas
 * reproductivas Tecnovax; la vacuna de brucelosis es cepa 19; todo «VIT Y MIN» es Adaptador Min + Adaptador Vit.
 * La dosis y el retiro de leche y carne se anotan en SANIDAD › Productos (no se inventan).
 */
export const PRODUCTOS_BASE: ProductoBase[] = [
  P('VAC-RABIA', 'Vacuna antirrábica', 'Vacuna'),
  P('VAC-LEPTOSPIROSIS', 'Leptospirosis (Tecnovax)', 'Vacuna', 'Tecnovax'),
  P('VAC-IBR', 'IBR (Tecnovax)', 'Vacuna', 'Tecnovax'),
  P('VAC-BRUCELOSIS-C19', 'Brucelosis cepa 19', 'Vacuna'),
  P('VAC-CLOSTRIDIOSIS', 'Clostridiosis (gangrena)', 'Vacuna'),
  P('VAC-BIOABORTOGEN', 'Bioabortogen (reproductiva)', 'Vacuna'),
  P('VAC-BIOLEPTOGEN', 'Bioleptogen (leptospirosis)', 'Vacuna'),
  P('DESP-IVERMECTINA', 'Ivermectina', 'Desparasitación'),
  P('DESP-ALBENDAZOL', 'Albendazol', 'Desparasitación'),
  P('VIT-ADAPTADOR-MIN', 'Adaptador Min', 'Vitamina o mineral'),
  P('VIT-ADAPTADOR-VIT', 'Adaptador Vit', 'Vitamina o mineral'),
  P('VIT-COMPLEJO-B', 'Complejo B (Bplex)', 'Vitamina o mineral'),
  P('TRAT-FORTBIOTICO', 'Fortbiótico', 'Tratamiento', '', 'Leptospirosis'),
  P('TRAT-IMIDOCARB', 'Imidocarb', 'Tratamiento', '', 'Piroplasmosis'),
  P('TRAT-HEMOLAB', 'Hemolab (antibiótico, preventivo)', 'Tratamiento'),
  P('PRUEBA-BRUCELOSIS', 'Prueba de brucelosis (sangre)', 'Prueba'),
];
/**
 * Tratamientos que en la cabaña se dan de forma preventiva (decisión del 25/10/2026: el Hemolab fue preventivo): siguen
 * con su retiro de leche y carne, pero no cuentan como animal enfermo.
 */
const PREVENTIVOS = [/HEMOLAB/i];
export const esPreventivo = (producto: string) => PREVENTIVOS.some((r) => r.test(producto));
export const productoBase = (clave: string) => PRODUCTOS_BASE.find((p) => p.clave === clave);

export const CLAVE_VACUNA_BRUCELOSIS = 'VAC-BRUCELOSIS-C19';
export const CLAVE_PRUEBA_BRUCELOSIS = 'PRUEBA-BRUCELOSIS';

/** Cómo se guarda una columna: la clave de un producto, los dos Adaptador juntos o un papel especial. */
export const COMO_ADAPTADOR = 'ADAPTADOR-MIN-Y-VIT';
export const COMO_FECHA = 'FECHA';
export const COMO_REPRO = 'REPRO';
export const COMO_NO = 'NO';

/** Productos que se guardan con una columna (los dos Adaptador con una sola marca). */
export function productosDeComo(como: string): string[] {
  if (como === COMO_ADAPTADOR) return ['VIT-ADAPTADOR-MIN', 'VIT-ADAPTADOR-VIT'];
  if (!como || como === COMO_FECHA || como === COMO_REPRO || como === COMO_NO) return [];
  return [como];
}

/** Texto de cada opción de «Se guarda como». `nombres`: productos anotados en la app (clave → nombre). */
export function textoComo(como: string, nombres?: Map<string, { nombre: string; tipo: string }>): string {
  if (como === COMO_ADAPTADOR) return 'Vitamina o mineral · Adaptador Min + Adaptador Vit (dos productos)';
  if (como === COMO_FECHA) return 'Fecha de trabajo de las columnas que siguen';
  if (como === COMO_REPRO) return 'Va a REPRODUCCIÓN (ya está en el historial)';
  if (como === COMO_NO) return 'No pasar';
  const p = nombres?.get(como) ?? productoBase(como);
  return p ? `${p.tipo} · ${p.nombre}` : como;
}

// ---------------------------------------------------------------- reconocer las columnas

const compacto = (v: Celda) => normTitulo(v).replace(/ /g, '');

/** Título → producto (o los dos Adaptador). El orden importa: «TRATAMIENTO LEPTOSPIRA» no es la vacuna. */
const REGLAS: [RegExp, string][] = [
  [/TRATAMIENTOLEPTO|FORTBIOTIC/, 'TRAT-FORTBIOTICO'],
  [/IMIDOCARB/, 'TRAT-IMIDOCARB'],
  [/HEMOLAB/, 'TRAT-HEMOLAB'],
  [/BIOABORTOGEN/, 'VAC-BIOABORTOGEN'],
  [/BIOLEPTOGEN/, 'VAC-BIOLEPTOGEN'],
  [/RABIA/, 'VAC-RABIA'],
  [/^(VACUNA)?LEPTOSPIR/, 'VAC-LEPTOSPIROSIS'],
  [/^(VACUNA)?IBR/, 'VAC-IBR'],
  [/^(VACUNA)?BRUCELOSIS|CEPA19/, CLAVE_VACUNA_BRUCELOSIS],
  [/CLOSTRID|GANGRENA/, 'VAC-CLOSTRIDIOSIS'],
  [/IVERMECTINA/, 'DESP-IVERMECTINA'],
  [/ALBENDAZOL/, 'DESP-ALBENDAZOL'],
  [/COMPLEJOB|BPLEX/, 'VIT-COMPLEJO-B'],
  [/ADAPTADOR|VITYMIN|VITAMINASYMINERALES/, COMO_ADAPTADOR],
];
/** Columnas que parecen sanitarias aunque no se sepa el producto: se muestran para que el dueño elija. */
const PARECE_SANITARIO = /VACUN|DESPARAS|VITAMIN|TRATAMIENTO|ANTIBIOT|ANTIPARASIT|SUPLEMENT|GARRAPAT|AFTOSA|CARBUNCLO|MINERAL/;

const MESES = ['ENERO', 'FEBRERO', 'MARZO', 'ABRIL', 'MAYO', 'JUNIO', 'JULIO', 'AGOSTO', 'SEPTIEMBRE', 'OCTUBRE', 'NOVIEMBRE', 'DICIEMBRE'];
// Siempre va después de « · », así que empieza con mayúscula («Mayo 2026»).
const MESES_TXT = MESES.map((m) => mayusculaInicial(m.toLowerCase()));
export const textoMes = (f: Fecha) => `${MESES_TXT[partes(f)[1] - 1]} ${partes(f)[0]}`;

/** Fecha escrita en el título. Un año que queda en el futuro («VIT Y MIN 09/07/27» en 2026) es el de este año. */
function fechaEnTitulo(t: string, hoy: Fecha): { fecha: Fecha; corregida: boolean } | null {
  const f = fechaDeTitulo(t);
  if (!f) return null;
  if (f <= hoy) return { fecha: f, corregida: false };
  const [, m, d] = partes(f);
  const y = Number(hoy.slice(0, 4));
  let g = fechaDe(y, m, d);
  if (g && g > hoy) g = fechaDe(y - 1, m, d);
  return g ? { fecha: g, corregida: true } : { fecha: f, corregida: false };
}

/** «VACUNA RABIA (MAYO 2026)» → 2026-05-01 (solo el mes: la fecha queda aproximada). */
function mesEnTitulo(t: string): Fecha | null {
  const c = compacto(t).replace('SETIEMBRE', 'SEPTIEMBRE');
  const k = MESES.findIndex((m) => c.includes(m));
  const y = /(20\d\d)/.exec(c)?.[1];
  return k >= 0 && y ? fechaDe(Number(y), k + 1, 1) : null;
}

export interface ColumnaSanitaria {
  hoja: string;
  i: number;
  letra: string;
  /** Para recordar lo que eligió el dueño aunque la columna cambie de lugar: hoja + título. */
  clave: string;
  /** Título como está en el Excel, en una línea. */
  titulo: string;
  /** Cómo se guarda según el título. */
  sugerido: string;
  /** Fecha escrita en el título (o el día 1 del mes, aproximada). */
  fechaTitulo: Fecha | null;
  fechaTituloAprox: boolean;
  /** El año del título estaba en el futuro y se tomó el de este año («09/07/27» → 2026). */
  anioCorregido: boolean;
  /** Columna FECHA DE TRABAJO que da la fecha de cada animal. */
  fechaCol: number | null;
  /** Prueba: columna RESULTADO. */
  resultadoCol: number | null;
  /** El título dice DONANTES. */
  donantes: boolean;
}

function columna(hoja: string, i: number, titulo: Celda, sugerido: string, extra: Partial<ColumnaSanitaria>, vistas: Map<string, number>): ColumnaSanitaria {
  const base = `${hoja}|${compacto(titulo)}`;
  const n = (vistas.get(base) ?? 0) + 1;
  vistas.set(base, n);
  return {
    hoja, i, letra: letraColumna(i), clave: n > 1 ? `${base}#${n}` : base, titulo: s(titulo).replace(/\s+/g, ' '), sugerido,
    fechaTitulo: null, fechaTituloAprox: false, anioCorregido: false, fechaCol: null, resultadoCol: null, donantes: false, ...extra,
  };
}

function conFechaDeTitulo(t: Celda, hoy: Fecha): Partial<ColumnaSanitaria> {
  const ft = fechaEnTitulo(s(t), hoy);
  if (ft) return { fechaTitulo: ft.fecha, anioCorregido: ft.corregida };
  const fm = mesEnTitulo(s(t));
  return fm ? { fechaTitulo: fm, fechaTituloAprox: true } : {};
}

/**
 * Columnas sanitarias del INVENTARIO GENERAL (desde la primera columna de trabajos): la prueba de brucelosis (fecha de
 * toma de muestra + RESULTADO), las FECHA DE TRABAJO, la ecografía (va a REPRODUCCIÓN) y cada producto.
 */
export function columnasSanitarias(enc: { grupos: Celda[]; titulos: Celda[] }, inicio: number, hoy: Fecha, hoja = 'INVENTARIO GENERAL'): ColumnaSanitaria[] {
  const H = enc.titulos;
  const G = enc.grupos;
  const cols: ColumnaSanitaria[] = [];
  const vistas = new Map<string, number>();
  const resultados = new Set<number>();
  let grupo = '';
  let ultimaFecha: number | null = null;
  for (let i = Math.max(0, inicio); i < H.length; i++) {
    if (s(G[i])) {
      grupo = compacto(G[i]);
      ultimaFecha = null;
    }
    if (resultados.has(i)) continue;
    const t = compacto(H[i]);
    if (!t) continue;
    if (/^(FECHADE)?(TOMADE)?MUESTRA/.test(t) || /^FECHADETOMADEMUESTRA/.test(t)) {
      let r: number | null = null;
      for (let j = i + 1; j <= i + 2 && j < H.length; j++) if (compacto(H[j]).startsWith('RESULTADO')) { r = j; break; }
      if (r !== null) resultados.add(r);
      const esBrucelosis = /BRUCEL/.test(grupo + t + (r !== null ? compacto(H[r]) : ''));
      cols.push(columna(hoja, i, H[i], esBrucelosis ? CLAVE_PRUEBA_BRUCELOSIS : COMO_NO, { resultadoCol: r }, vistas));
      continue;
    }
    if (/^FECHADETRABAJO\d*$/.test(t)) {
      ultimaFecha = i;
      cols.push(columna(hoja, i, H[i], COMO_FECHA, {}, vistas));
      continue;
    }
    if (/ECOGRAFIA/.test(t)) {
      if (ultimaFecha !== null) cols.push(columna(hoja, i, H[i], COMO_REPRO, { fechaCol: ultimaFecha }, vistas));
      continue;
    }
    const regla = REGLAS.find(([re]) => re.test(t));
    if (!regla && !PARECE_SANITARIO.test(t)) continue;
    cols.push(columna(hoja, i, H[i], regla ? regla[1] : COMO_NO, { ...conFechaDeTitulo(H[i], hoy), fechaCol: ultimaFecha, donantes: /DONANTE/.test(t) }, vistas));
  }
  return cols;
}

// ---------------------------------------------------------------- hoja TERNEROS

export interface FilaTernero {
  fila: number;
  ternero: string;
  raza: string;
  sexo: string;
  celdas: Celda[];
}

export interface PlanillaTerneros {
  hoja: string;
  columnas: ColumnaSanitaria[];
  filas: FilaTernero[];
}

/**
 * Hoja TERNEROS del libro del inventario: N.º de ternero, raza, sexo y las vacunas, desparasitaciones y
 * suplementaciones (títulos en la fila de abajo, con el mes: «RABIA (MAYO/2026)»).
 */
export function leerTerneros(libro: Libro, hoy: Fecha): PlanillaTerneros | null {
  const ws = buscarHoja(libro, 'TERNEROS');
  if (!ws) return null;
  let tf = -1;
  for (let k = 0; k < Math.min(10, ws.length); k++) {
    const n = (ws[k] ?? []).map(compacto);
    if (n.some((x) => x.startsWith('TERNERO')) && n.includes('RAZA')) { tf = k; break; }
  }
  if (tf < 0) return null;
  const T = ws[tf] ?? [];
  const sub = ws[tf + 1] ?? [];
  const n = T.map(compacto);
  const cTer = n.findIndex((x) => x.startsWith('TERNERO'));
  const cRaza = n.indexOf('RAZA');
  const cSexo = n.findIndex((x) => x === 'SEXO' || x === 'GENERO');
  const hayFilaSub = sub.some((v, j) => s(v) && !s(T[j]));
  const vistas = new Map<string, number>();
  const columnas: ColumnaSanitaria[] = [];
  const ancho = Math.max(T.length, sub.length);
  for (let j = 0; j < ancho; j++) {
    const titulo = hayFilaSub && s(sub[j]) ? sub[j] : T[j];
    const t = compacto(titulo);
    if (!t) continue;
    const regla = REGLAS.find(([re]) => re.test(t));
    if (!regla) continue;
    columnas.push(columna('TERNEROS', j, titulo, regla[1], { ...conFechaDeTitulo(titulo, hoy), donantes: false }, vistas));
  }
  const filas: FilaTernero[] = [];
  for (let k = tf + (hayFilaSub ? 2 : 1); k < ws.length; k++) {
    const r = ws[k] ?? [];
    const ternero = numNorm(r[cTer]);
    if (!ternero) continue;
    filas.push({ fila: k + 1, ternero, raza: s(r[cRaza]), sexo: cSexo >= 0 ? s(r[cSexo]) : '', celdas: r });
  }
  return { hoja: 'TERNEROS', columnas, filas };
}

export interface AnimalTernero {
  clave: string;
  ternero: string;
  raza: string;
}

/** Cada fila de TERNEROS con su animal: mismo N.º de ternero y misma raza (como en la importación). */
export function enlazarTerneros(p: PlanillaTerneros, animales: AnimalTernero[]): Map<number, { clave: string | null; como: string }> {
  const porNum = new Map<string, AnimalTernero[]>();
  for (const a of animales) {
    if (!a.ternero) continue;
    const k = numNorm(a.ternero);
    porNum.set(k, [...(porNum.get(k) ?? []), a]);
  }
  const raza = (x: string) => compacto(x).replace(/^HOLANDO/, 'HOLSTEIN');
  const r = new Map<number, { clave: string | null; como: string }>();
  for (const f of p.filas) {
    const todos = porNum.get(f.ternero) ?? [];
    const misma = todos.filter((a) => raza(a.raza).startsWith(raza(f.raza)) || raza(f.raza).startsWith(raza(a.raza)));
    if (misma.length === 1) r.set(f.fila, { clave: misma[0].clave, como: 'N.º de ternero y raza' });
    else if (misma.length > 1) r.set(f.fila, { clave: null, como: 'hay más de un animal con ese N.º de ternero y raza' });
    else if (todos.length) r.set(f.fila, { clave: null, como: 'ese N.º de ternero es de otra raza en tu base' });
    else r.set(f.fila, { clave: null, como: 'ese N.º de ternero no está en tu base' });
  }
  return r;
}

// ---------------------------------------------------------------- pasar al módulo

export interface EleccionColumna {
  /** Cómo se guarda (clave de producto, COMO_ADAPTADOR, COMO_NO…). */
  como: string;
  /** Cuándo volver a aplicar, en días; -1 = una sola vez; null = sin recordatorio. */
  repetir: number | null;
}
export type Elecciones = Record<string, EleccionColumna>;

export interface AnimalSanidad {
  clave: string;
  origen: Celda[];
}

export type TipoEventoSanidad = 'aplicacion' | 'tratamiento' | 'prueba';

export interface EventoSanitario {
  animal: string;
  fecha: Fecha | null;
  fechaAprox: boolean;
  tipo: TipoEventoSanidad;
  /** Clave del producto. */
  producto: string;
  trabajo: string;
  /** Prueba: Negativo, Positivo, Sospechoso o Sin resultado. */
  resultado: string;
  motivo: string;
  /** Cuándo volver a aplicar (días); -1 = una sola vez; null = sin recordatorio. */
  repetirDias: number | null;
  detalle: string;
  /** De qué hoja y columna del Excel salió. */
  origen: string;
}

export interface InfoColumna {
  clave: string;
  como: string;
  /** Celdas con algo escrito. */
  n: number;
  /** Animales que se guardan con esta columna. */
  aplicados: number;
  /** PENDIENTE, NO, FALTÓ…: no se aplicó (no se guarda). */
  sinAplicar: number;
  /** Fechas con el día y el mes invertidos que se corrigieron. */
  invertidas: number;
  /** Con fecha calculada (solo el mes, la más común de la jornada…). */
  aprox: number;
  sinFecha: number;
  /** TERNEROS: ya estaba en el INVENTARIO GENERAL (no se repite). */
  repetidos: number;
  /** TERNEROS: el ternero no se encontró en la base. */
  sinAnimal: number;
  raros: { valor: string; n: number }[];
  ejemplos: string[];
  trabajo: string;
  /** De dónde sale la fecha, en palabras. */
  fechaTxt: string;
  /** Prueba: cuántas de cada resultado. */
  resultados: Record<string, number>;
  /** Fechas a más de 30 días de las demás de la columna (para revisarlas en el Excel). */
  lejanas: { fecha: Fecha; n: number }[];
  /** «¿Cuándo volver a aplicar?» lo decide otra columna del mismo trabajo y producto (por ejemplo, la del INVENTARIO). */
  repetirDe: string;
  /** Trabajo y producto («trabajo|clave») de lo que se guarda con esta columna. */
  pares: string[];
}

export interface ResultadoSanidad {
  columnas: ColumnaSanitaria[];
  info: Record<string, InfoColumna>;
  eventos: EventoSanitario[];
}

export interface OpcionesSanidad {
  /** Día de la importación (aaaa-mm-dd): una fecha posterior es un error de tipeo. */
  hoy: Fecha;
  /** Primera columna de trabajos del INVENTARIO GENERAL. */
  inicio: number;
  elecciones?: Elecciones;
  /** Tipo de los productos que no están en PRODUCTOS_BASE (los anotados en la app). */
  tipoDe?: (clave: string) => TipoProducto | undefined;
  terneros?: { p: PlanillaTerneros; enlace: Map<number, { clave: string | null; como: string }> };
}

const ES_MARCA = /^(✔|✓|SI|X|TRUE|VERDADERO|OK|1)$/;
const NO_APLICADO = /^(NO|FALSE|FALSO|PENDIENTE|FALTO|NOASISTIO|NOVINO|SEPASO|ASISTENCIA|REFUGO|REFUGADA|0|-)$/;

function marca(v: Celda): 'marca' | 'no' | 'fecha' | 'vacia' | 'raro' {
  if (v === null || v === undefined || s(v) === '') return 'vacia';
  if (typeof v === 'boolean') return v ? 'marca' : 'no';
  if (esFechaCelda(v) || toDate(v)) return 'fecha';
  const raw = s(v);
  if (raw === '✔' || raw === '✓') return 'marca';
  const c = compacto(v);
  if (ES_MARCA.test(c)) return 'marca';
  if (NO_APLICADO.test(c) || c.startsWith('PENDIENTE')) return 'no';
  return 'raro';
}

function resultadoPrueba(v: Celda): { r: string; raro: boolean } {
  const c = compacto(v);
  const raw = s(v);
  if (!c && !raw) return { r: 'Sin resultado', raro: false };
  if (c.startsWith('NEG')) return { r: 'Negativo', raro: false };
  if (c.includes('POSITIV') || /\+$/.test(raw)) return { r: 'Positivo', raro: false };
  if (c.startsWith('SOSPECH')) return { r: 'Sospechoso', raro: false };
  if (c.startsWith('PENDIENTE')) return { r: 'Sin resultado', raro: false };
  return { r: 'Sin resultado', raro: true };
}

/** La fecha más repetida de una lista (la «más común» de una jornada). */
function moda(l: (Fecha | null)[]): Fecha | null {
  const m = new Map<Fecha, number>();
  for (const f of l) if (f) m.set(f, (m.get(f) ?? 0) + 1);
  let mejor: Fecha | null = null;
  let n = 0;
  for (const [f, k] of m) if (k > n || (k === n && mejor !== null && f < mejor)) { mejor = f; n = k; }
  return mejor;
}
function mediana(l: (Fecha | null)[]): Fecha | null {
  const o = l.filter((f): f is Fecha => !!f).sort();
  return o.length ? o[Math.floor(o.length / 2)] : null;
}

const tipoEvento = (t: TipoProducto | undefined): TipoEventoSanidad => (t === 'Tratamiento' ? 'tratamiento' : t === 'Prueba' ? 'prueba' : 'aplicacion');

function nombreCorto(como: string, nombreDe?: (c: string) => string): string {
  if (como === COMO_ADAPTADOR) return 'Adaptador Min y Vit';
  return nombreDe?.(como) || productoBase(como)?.nombre || como;
}

/**
 * Convierte las columnas sanitarias en eventos de cada animal, según lo elegido para cada columna. La fecha de cada
 * celda sale, en este orden, de: la fecha escrita en la celda (con día y mes corregidos si estaban invertidos), la del
 * título, la FECHA DE TRABAJO del animal en esa jornada o, si falta, la más común (aprox.).
 */
export function sanidadDelExcel(
  enc: { grupos: Celda[]; titulos: Celda[] },
  animales: AnimalSanidad[],
  op: OpcionesSanidad & { nombreDe?: (clave: string) => string },
): ResultadoSanidad {
  const hoy = op.hoy;
  const columnas = columnasSanitarias(enc, op.inicio, hoy);
  const eleccion = (c: ColumnaSanitaria): EleccionColumna => {
    const e = op.elecciones?.[c.clave];
    if (c.sugerido === COMO_FECHA || c.sugerido === COMO_REPRO) return { como: c.sugerido, repetir: null };
    return e ? { como: e.como, repetir: e.repetir ?? null } : { como: c.sugerido, repetir: null };
  };
  const tipoDe = (clave: string) => productoBase(clave)?.tipo ?? op.tipoDe?.(clave);
  const cel = (a: AnimalSanidad, i: number): Celda => (i < a.origen.length ? a.origen[i] : null);
  const info: Record<string, InfoColumna> = {};
  const eventos: EventoSanitario[] = [];
  const nuevaInfo = (c: ColumnaSanitaria, como: string): InfoColumna => ({
    clave: c.clave, como, n: 0, aplicados: 0, sinAplicar: 0, invertidas: 0, aprox: 0, sinFecha: 0, repetidos: 0, sinAnimal: 0,
    raros: [], ejemplos: [], trabajo: '', fechaTxt: '', resultados: {}, lejanas: [], repetirDe: '', pares: [],
  });
  // de qué columna salió cada evento (para que un trabajo y producto tenga una sola respuesta a «¿cuándo volver a aplicar?»)
  const colDe: string[] = [];
  const anotarLejanas = (x: InfoColumna, fechas: (Fecha | null)[]) => {
    const med = mediana(fechas);
    if (!med) return;
    const m = new Map<Fecha, number>();
    for (const f of fechas) if (f && Math.abs(diasEntre(med, f)) > 30) m.set(f, (m.get(f) ?? 0) + 1);
    x.lejanas = [...m.entries()].map(([fecha, n]) => ({ fecha, n })).sort((a, b) => (a.fecha < b.fecha ? -1 : 1));
  };
  const anotarRaro = (x: InfoColumna, v: Celda) => {
    const t = s(v);
    const r = x.raros.find((y) => y.valor === t);
    if (r) r.n++;
    else x.raros.push({ valor: t, n: 1 });
  };
  const ejemplo = (x: InfoColumna, v: Celda) => {
    const t = esFechaCelda(v) ? fmt(v.f) : s(v);
    if (t && x.ejemplos.length < 3 && !x.ejemplos.includes(t)) x.ejemplos.push(t);
  };

  // ---- fechas de cada jornada (FECHA DE TRABAJO, con día y mes corregidos)
  const fechasJornada = new Map<number, (Fecha | null)[]>();
  const modaJornada = new Map<number, Fecha | null>();
  for (const c of columnas) {
    if (c.sugerido !== COMO_FECHA) continue;
    const crudas = animales.map((a) => cel(a, c.i));
    const f = fechasDeColumna(crudas, hoy);
    fechasJornada.set(c.i, f);
    modaJornada.set(c.i, moda(f));
    const x = nuevaInfo(c, COMO_FECHA);
    crudas.forEach((v, k) => {
      if (!s(v)) return;
      x.n++;
      ejemplo(x, v);
      if (f[k] && toDate(v) !== f[k]) x.invertidas++;
      if (!f[k]) anotarRaro(x, v);
    });
    anotarLejanas(x, f);
    x.fechaTxt = 'Es la fecha de cada animal para las columnas que siguen';
    info[c.clave] = x;
  }
  // nombre de cada jornada: «Jornada sanitaria · junio 2026» (mes de la fecha más común)
  const nombreJornada = new Map<number, string>();
  for (const [i, m] of modaJornada) {
    let n = m ? `Jornada sanitaria · ${textoMes(m)}` : 'Jornada sanitaria';
    let k = 2;
    while ([...nombreJornada.values()].includes(n)) n = (m ? `Jornada sanitaria · ${textoMes(m)}` : 'Jornada sanitaria') + ` (${k++})`;
    nombreJornada.set(i, n);
  }

  for (const c of columnas) {
    if (c.sugerido === COMO_FECHA) continue;
    const el = eleccion(c);
    const x = nuevaInfo(c, el.como);
    info[c.clave] = x;
    const crudas = animales.map((a) => cel(a, c.i));
    for (const v of crudas) if (s(v) || typeof v === 'boolean') { x.n++; ejemplo(x, v); }
    if (el.como === COMO_REPRO) {
      x.fechaTxt = 'Ya entra en REPRODUCCIÓN con el historial';
      continue;
    }
    const prods = el.como === CLAVE_PRUEBA_BRUCELOSIS || tipoDe(el.como) === 'Prueba' ? [el.como] : productosDeComo(el.como);
    if (!prods.length) {
      x.fechaTxt = el.como === COMO_NO ? 'No se pasa' : '';
      continue;
    }
    const jornada = c.fechaCol !== null ? fechasJornada.get(c.fechaCol) ?? null : null;
    const modaJ = c.fechaCol !== null ? modaJornada.get(c.fechaCol) ?? null : null;
    // fechas propias de las celdas, corregidas con la fecha central de la jornada (o del título) como referencia
    const ref = c.fechaTitulo ?? mediana(jornada ?? []) ?? null;
    const propias = fechasDeColumna(crudas.map((v) => (marca(v) === 'fecha' ? v : null)), hoy, ref);
    const medPropias = mediana(propias);

    // ---- prueba: fecha de toma de muestra + resultado
    if (tipoDe(el.como) === 'Prueba') {
      const fechasMuestra: (Fecha | null)[] = [];
      animales.forEach((a, k) => {
        const v = crudas[k];
        const res = c.resultadoCol !== null ? resultadoPrueba(cel(a, c.resultadoCol)) : { r: 'Sin resultado', raro: false };
        const m = marca(v);
        if (res.raro) anotarRaro(x, cel(a, c.resultadoCol!));
        if (m === 'vacia' && res.r === 'Sin resultado') return;
        if (m === 'no' && res.r === 'Sin resultado') { x.sinAplicar++; return; }
        if (m === 'raro') anotarRaro(x, v);
        let fecha = m === 'fecha' ? propias[k] : null;
        if (fecha && toDate(v) !== fecha) x.invertidas++;
        let aprox = false;
        if (!fecha) { fecha = medPropias; aprox = !!fecha; }
        if (aprox) x.aprox++;
        if (!fecha) x.sinFecha++;
        fechasMuestra.push(fecha);
        x.resultados[res.r] = (x.resultados[res.r] ?? 0) + 1;
        x.aplicados++;
        colDe.push(c.clave);
        eventos.push({
          animal: a.clave, fecha, fechaAprox: aprox, tipo: 'prueba', producto: el.como, trabajo: '', resultado: res.r, motivo: '',
          repetirDias: el.repetir, detalle: res.raro ? `En el Excel: ${s(cel(a, c.resultadoCol!))}` : '',
          origen: `Excel · ${c.hoja} · ${c.titulo}${c.resultadoCol !== null ? ' y RESULTADO' : ''} (columna ${c.letra}${c.resultadoCol !== null ? ' y ' + letraColumna(c.resultadoCol) : ''})`,
        });
      });
      anotarLejanas(x, fechasMuestra);
      const m = moda(fechasMuestra);
      const trabajo = `Muestreo de brucelosis${m ? ' · ' + textoMes(m) : ''}`;
      for (const e of eventos) if (e.tipo === 'prueba' && !e.trabajo && e.producto === el.como) e.trabajo = trabajo;
      x.trabajo = trabajo;
      x.fechaTxt = 'La de cada animal (fecha de toma de muestra)';
      continue;
    }

    // ---- productos
    const nDeFecha = crudas.filter((v) => marca(v) === 'fecha').length;
    const nMarcas = crudas.filter((v) => marca(v) === 'marca').length;
    const tipo = tipoDe(prods[0]);
    const nombre = nombreCorto(el.como, op.nombreDe);
    let trabajo: string;
    if (c.fechaTitulo) {
      trabajo = `${nombre}${c.donantes ? ' · Donantes' : ''} · ${c.fechaTituloAprox ? textoMes(c.fechaTitulo) : fmt(c.fechaTitulo)}`;
    } else if (tipo === 'Tratamiento' && nDeFecha > nMarcas) {
      const motivo = productoBase(prods[0])?.motivo;
      trabajo = `Tratamiento${motivo ? ' de ' + motivo.toLowerCase() : ''} (${nombre})${medPropias ? ' · ' + textoMes(medPropias) : ''}`;
    } else if (c.fechaCol !== null) {
      trabajo = nombreJornada.get(c.fechaCol) ?? 'Jornada sanitaria';
    } else {
      trabajo = `${nombre}${medPropias ? ' · ' + textoMes(medPropias) : ''}`;
    }
    x.trabajo = trabajo;
    x.fechaTxt = c.fechaTitulo
      ? (c.fechaTituloAprox ? `El título solo dice el mes: ${fmt(c.fechaTitulo)} (aprox.)` : `La del título: ${fmt(c.fechaTitulo)}`) +
        (c.anioCorregido ? ' (el año del título estaba en el futuro: se tomó ' + c.fechaTitulo.slice(0, 4) + ')' : '')
      : c.fechaCol !== null
        ? (nDeFecha > nMarcas
          ? 'La de cada celda' + (nMarcas ? `; con solo ✔, la FECHA DE TRABAJO del animal (columna ${letraColumna(c.fechaCol)}) si es de esos días, si no la más común (aprox.)` : '')
          : `La FECHA DE TRABAJO de cada animal (columna ${letraColumna(c.fechaCol)})`)
        : 'La de cada celda';
    const motivo = productoBase(prods[0])?.motivo ?? '';
    if (nDeFecha > nMarcas) anotarLejanas(x, propias);
    animales.forEach((a, k) => {
      const v = crudas[k];
      const m = marca(v);
      if (m === 'vacia') return;
      if (m === 'no') { x.sinAplicar++; return; }
      if (m === 'raro') { anotarRaro(x, v); return; }
      let fecha: Fecha | null = null;
      let aprox = false;
      if (m === 'fecha') {
        fecha = propias[k];
        if (fecha && toDate(v) !== fecha) x.invertidas++;
      } else if (c.fechaTitulo) {
        fecha = c.fechaTitulo;
        aprox = c.fechaTituloAprox;
      } else if (jornada) {
        let fj = jornada[k];
        let aproxJ = false;
        if (!fj) { fj = modaJ; aproxJ = !!fj; }
        // en una columna de fechas propias (un tratamiento), un ✔ lejos de esas fechas no es de la jornada
        if (nDeFecha > nMarcas && medPropias && (!fj || Math.abs(diasEntre(fj, medPropias)) > 21)) { fecha = medPropias; aprox = true; }
        else { fecha = fj; aprox = aproxJ; }
      } else if (medPropias) {
        fecha = medPropias;
        aprox = true;
      }
      if (aprox) x.aprox++;
      if (!fecha) x.sinFecha++;
      x.aplicados++;
      for (const p of prods) {
        colDe.push(c.clave);
        eventos.push({
          animal: a.clave, fecha, fechaAprox: aprox, tipo: tipoEvento(tipoDe(p)), producto: p, trabajo, resultado: '', motivo: tipoDe(p) === 'Tratamiento' ? motivo : '',
          repetirDias: el.repetir, detalle: '', origen: `Excel · ${c.hoja} · ${c.titulo} (columna ${c.letra})`,
        });
      }
    });
  }

  // ---- hoja TERNEROS: solo lo que no está ya en el INVENTARIO GENERAL
  const todas = [...columnas];
  if (op.terneros) {
    const { p, enlace } = op.terneros;
    const porAnimal = new Map<string, EventoSanitario[]>();
    for (const e of eventos) porAnimal.set(e.animal, [...(porAnimal.get(e.animal) ?? []), e]);
    const rangos = new Map<string, { producto: string; desde: Fecha; hasta: Fecha; fechas: Fecha[] }[]>();
    for (const e of eventos) {
      if (!e.fecha) continue;
      const l = rangos.get(e.trabajo) ?? [];
      const r = l.find((y) => y.producto === e.producto);
      if (r) { if (e.fecha < r.desde) r.desde = e.fecha; if (e.fecha > r.hasta) r.hasta = e.fecha; r.fechas.push(e.fecha); }
      else l.push({ producto: e.producto, desde: e.fecha, hasta: e.fecha, fechas: [e.fecha] });
      rangos.set(e.trabajo, l);
    }
    for (const c of p.columnas) {
      todas.push(c);
      const el = eleccion(c);
      const x = nuevaInfo(c, el.como);
      info[c.clave] = x;
      const prods = productosDeComo(el.como);
      let fecha = c.fechaTitulo;
      // el trabajo del inventario con el mismo producto ese mes (± 31 días): se une a él con su fecha más común (aprox.)
      let trabajo = '';
      if (fecha) {
        for (const [t, l] of rangos) {
          const r = l.find((y) => prods.includes(y.producto) && diasEntre(y.desde, sumarDias(fecha!, 31)) >= 0 && diasEntre(fecha!, sumarDias(y.hasta, 31)) >= 0);
          if (r) { trabajo = t; fecha = c.fechaTituloAprox ? moda(l.flatMap((y) => y.fechas)) ?? fecha : fecha; break; }
        }
      }
      if (!trabajo) trabajo = `${nombreCorto(el.como, op.nombreDe)} · Terneros${fecha ? ' · ' + textoMes(fecha) : ''}`;
      x.trabajo = prods.length ? trabajo : '';
      x.fechaTxt = !prods.length ? 'No se pasa'
        : !fecha ? 'Sin fecha'
          : !c.fechaTituloAprox ? `La del título: ${fmt(fecha)}`
            : fecha !== c.fechaTitulo ? `El título solo dice el mes: la más común de «${trabajo}», ${fmt(fecha)} (aprox.)` : `El título solo dice el mes: ${fmt(fecha)} (aprox.)`;
      for (const f of p.filas) {
        const v = f.celdas[c.i];
        const m = marca(v);
        if (m === 'vacia') continue;
        x.n++;
        ejemplo(x, v);
        if (!prods.length) continue;
        if (m === 'no') { x.sinAplicar++; continue; }
        if (m === 'raro') { anotarRaro(x, v); continue; }
        const en = enlace.get(f.fila);
        if (!en?.clave) { x.sinAnimal++; continue; }
        const fe = m === 'fecha' ? toDate(v) : fecha;
        const aprox = m !== 'fecha' && c.fechaTituloAprox;
        const ya = (porAnimal.get(en.clave) ?? []).some((e) => prods.includes(e.producto) && (!e.fecha || !fe || Math.abs(diasEntre(e.fecha, fe)) <= 45));
        if (ya) { x.repetidos++; continue; }
        if (aprox) x.aprox++;
        x.aplicados++;
        for (const pr of prods) {
          colDe.push(c.clave);
        eventos.push({
            animal: en.clave, fecha: fe, fechaAprox: aprox, tipo: tipoEvento(tipoDe(pr)), producto: pr, trabajo, resultado: '', motivo: '',
            repetirDias: el.repetir, detalle: '', origen: `Excel · TERNEROS · ${c.titulo} (columna ${c.letra}, fila ${f.fila})`,
          });
        }
      }
    }
  }
  // un trabajo y producto tiene una sola respuesta: la de la primera columna que lo trae (la del INVENTARIO, si una
  // columna de TERNEROS se une a ese trabajo)
  const porClave = new Map(todas.map((c) => [c.clave, c]));
  const duenio = new Map<string, string>();
  eventos.forEach((e, k) => { const par = e.trabajo + '|' + e.producto; if (!duenio.has(par)) duenio.set(par, colDe[k]); });
  const paresDe = new Map<string, Set<string>>();
  eventos.forEach((e, k) => {
    const par = e.trabajo + '|' + e.producto;
    const d = porClave.get(duenio.get(par)!);
    if (d) e.repetirDias = eleccion(d).repetir;
    paresDe.set(colDe[k], (paresDe.get(colDe[k]) ?? new Set()).add(par));
  });
  for (const [clave, pares] of paresDe) {
    info[clave].pares = [...pares];
    const otros = [...pares].map((par) => duenio.get(par)!).filter((d) => d !== clave);
    const c = porClave.get(clave);
    const d = porClave.get(otros[0] ?? '');
    if (c && d && otros.length === pares.size) info[clave].repetirDe = (d.hoja === c.hoja ? '' : d.hoja + ' · ') + 'columna ' + d.letra;
  }
  return { columnas: todas, info, eventos };
}

// ---------------------------------------------------------------- lo que se ve en el módulo

/** Lo mínimo de un evento sanitario guardado para los resúmenes. */
export interface EventoSanidadResumen {
  id: string;
  animal: string;
  fecha: Fecha | null;
  fechaAprox: boolean;
  tipo: string;
  /** Identidad del producto (el id en la base). */
  producto: string;
  trabajo: string;
  resultado: string;
  repetirDias: number | null;
}

export interface ResumenTrabajoSanidad {
  nombre: string;
  desde: Fecha | null;
  hasta: Fecha | null;
  animales: number;
  /** Animales por producto, de más a menos. */
  porProducto: { producto: string; animales: number }[];
  /** Si es un muestreo: cuántas de cada resultado. */
  pruebas: Record<string, number> | null;
  aprox: number;
  tratamientos: number;
  /** Fecha central (la mediana): ordena los trabajos aunque haya una fecha suelta lejos de las demás. */
  centro: Fecha | null;
}

export function resumirTrabajosSanidad<T extends EventoSanidadResumen>(evs: T[]): ResumenTrabajoSanidad[] {
  const por = new Map<string, T[]>();
  for (const e of evs) por.set(e.trabajo || 'Sin trabajo', [...(por.get(e.trabajo || 'Sin trabajo') ?? []), e]);
  const r: ResumenTrabajoSanidad[] = [];
  for (const [nombre, l] of por) {
    const f = l.map((e) => e.fecha).filter((x): x is Fecha => !!x).sort();
    const prod = new Map<string, Set<string>>();
    for (const e of l) prod.set(e.producto, (prod.get(e.producto) ?? new Set()).add(e.animal));
    const pr = l.filter((e) => e.tipo === 'prueba');
    const pruebas: Record<string, number> = {};
    for (const e of pr) pruebas[e.resultado || 'Sin resultado'] = (pruebas[e.resultado || 'Sin resultado'] ?? 0) + 1;
    r.push({
      nombre, desde: f[0] ?? null, hasta: f[f.length - 1] ?? null, animales: new Set(l.map((e) => e.animal)).size,
      porProducto: [...prod.entries()].map(([producto, s2]) => ({ producto, animales: s2.size })).sort((a, b) => b.animales - a.animales),
      pruebas: pr.length ? pruebas : null, aprox: l.filter((e) => e.fechaAprox).length, tratamientos: l.filter((e) => e.tipo === 'tratamiento').length,
      centro: f.length ? f[Math.floor(f.length / 2)] : null,
    });
  }
  return r.sort((a, b) => ((a.centro ?? '9') < (b.centro ?? '9') ? -1 : (a.centro ?? '9') > (b.centro ?? '9') ? 1 : a.nombre.localeCompare(b.nombre)));
}

/**
 * Lo elegido para cada columna, completado con lo que ya está guardado: si «¿cuándo volver a aplicar?» se contestó o
 * se cambió después (en Refuerzos), volver a pasar el Excel lo conserva. `guardado`: «trabajo|clave» → días.
 */
export function eleccionesConLoGuardado(r: ResultadoSanidad, elecciones: Elecciones, guardado: Map<string, number | null>): Elecciones {
  const salida: Elecciones = { ...elecciones };
  for (const c of r.columnas) {
    const x = r.info[c.clave];
    if (!x || !x.pares.length) continue;
    const ya = x.pares.map((p) => guardado.get(p)).find((v) => v !== undefined);
    if (ya !== undefined) salida[c.clave] = { como: x.como, repetir: ya };
  }
  return salida;
}

/** Opciones de «¿Cuándo volver a aplicar?» (se pregunta al crear cada trabajo y al pasar cada columna del Excel). */
export const OPCIONES_REPETIR: [number | null, string][] = [
  [null, 'Sin recordatorio'], [-1, 'Una sola vez (no se repite)'], [21, 'A los 21 días'], [30, 'A los 30 días'], [45, 'A los 45 días'],
  [60, 'A los 60 días'], [90, 'A los 90 días (3 meses)'], [120, 'A los 4 meses'], [180, 'A los 6 meses'], [365, 'Al año'],
];
export function textoRepetir(d: number | null): string {
  if (d === null) return 'Sin recordatorio';
  if (d === -1) return 'Una sola vez';
  const o = OPCIONES_REPETIR.find((x) => x[0] === d);
  return o ? o[1] : `A los ${d} días`;
}

export interface GrupoRefuerzo {
  trabajo: string;
  producto: string;
  dias: number;
  /** Fechas en que se aplicó (las de los animales que faltan). */
  desde: Fecha | null;
  hasta: Fecha | null;
  /** Desde cuándo toca volver a aplicar (la primera de los que faltan). */
  toca: Fecha | null;
  /** Animales actuales que todavía no lo recibieron otra vez. */
  pendientes: string[];
  /** Lo recibieron de nuevo después (en otro trabajo). */
  yaRecibieron: number;
  /** Con baja: no cuentan. */
  conBaja: number;
}

/**
 * Refuerzos: para cada trabajo y producto con «cuándo volver a aplicar», los animales actuales que todavía no lo
 * recibieron otra vez y desde cuándo les toca. `esActual` dice si el animal sigue en el hato (sin baja).
 */
export function refuerzos<T extends EventoSanidadResumen>(evs: T[], esActual: (animal: string) => boolean): GrupoRefuerzo[] {
  const porAnimalProducto = new Map<string, Fecha[]>();
  for (const e of evs) {
    if (!e.fecha) continue;
    const k = e.animal + '|' + e.producto;
    porAnimalProducto.set(k, [...(porAnimalProducto.get(k) ?? []), e.fecha]);
  }
  const grupos = new Map<string, GrupoRefuerzo>();
  for (const e of evs) {
    if (e.repetirDias === null || e.repetirDias <= 0) continue;
    const k = e.trabajo + '|' + e.producto;
    const g = grupos.get(k) ?? { trabajo: e.trabajo, producto: e.producto, dias: e.repetirDias, desde: null, hasta: null, toca: null, pendientes: [], yaRecibieron: 0, conBaja: 0 };
    grupos.set(k, g);
    if (!esActual(e.animal)) { g.conBaja++; continue; }
    const despues = e.fecha ? (porAnimalProducto.get(e.animal + '|' + e.producto) ?? []).some((f) => f > e.fecha!) : false;
    if (despues) { g.yaRecibieron++; continue; }
    if (g.pendientes.includes(e.animal)) continue;
    g.pendientes.push(e.animal);
    if (e.fecha) {
      const t = sumarDias(e.fecha, e.repetirDias);
      if (!g.toca || t < g.toca) g.toca = t;
      if (!g.desde || e.fecha < g.desde) g.desde = e.fecha;
      if (!g.hasta || e.fecha > g.hasta) g.hasta = e.fecha;
    }
  }
  return [...grupos.values()].sort((a, b) => ((a.toca ?? '9') < (b.toca ?? '9') ? -1 : (a.toca ?? '9') > (b.toca ?? '9') ? 1 : 0));
}

/** Trabajos y productos sin respuesta a «¿cuándo volver a aplicar?» (se puede anotar después). */
export function sinRecordatorio<T extends EventoSanidadResumen>(evs: T[]): { trabajo: string; producto: string; animales: number; desde: Fecha | null }[] {
  const m = new Map<string, { trabajo: string; producto: string; animales: Set<string>; desde: Fecha | null; contestado: boolean }>();
  for (const e of evs) {
    const k = e.trabajo + '|' + e.producto;
    const g = m.get(k) ?? { trabajo: e.trabajo, producto: e.producto, animales: new Set<string>(), desde: null, contestado: false };
    g.animales.add(e.animal);
    if (e.fecha && (!g.desde || e.fecha < g.desde)) g.desde = e.fecha;
    if (e.repetirDias !== null) g.contestado = true;
    m.set(k, g);
  }
  return [...m.values()].filter((g) => !g.contestado).map((g) => ({ trabajo: g.trabajo, producto: g.producto, animales: g.animales.size, desde: g.desde }))
    .sort((a, b) => ((a.desde ?? '9') < (b.desde ?? '9') ? 1 : -1));
}

/** ¿La prueba todavía no tiene resultado? (la muestra se tomó en la manga y el resultado se carga después). */
export const pruebaPendiente = (resultado: string) => !resultado || resultado === 'Sin resultado';

/**
 * Última prueba de cada animal (por fecha). Una prueba sin resultado todavía (muestra tomada, esperando el laboratorio)
 * no tapa la anterior con resultado: una positiva sigue positiva hasta que llegue el resultado nuevo.
 */
export function ultimaPrueba<T extends EventoSanidadResumen>(evs: T[]): Map<string, T> {
  const m = new Map<string, T>();
  for (const e of evs) {
    if (e.tipo !== 'prueba') continue;
    const y = m.get(e.animal);
    const pe = pruebaPendiente(e.resultado);
    if (!y) { m.set(e.animal, e); continue; }
    const py = pruebaPendiente(y.resultado);
    if ((py && !pe) || (pe === py && (e.fecha ?? '') > (y.fecha ?? ''))) m.set(e.animal, e);
  }
  return m;
}

/** Resultados que se cargan después de la manga (SANIDAD › Resultados de pruebas). */
export const RESULTADOS_PRUEBA = ['Negativo', 'Positivo', 'Sospechoso'] as const;

/** Un resultado escrito a mano o pegado del laboratorio («NEG», «positivo», «+», «sosp.»); null si no se entiende. */
export function leerResultado(v: Celda): string | null {
  const c = compacto(v);
  if (c.startsWith('SOSP')) return 'Sospechoso';
  if (c === 'POS' || c === 'P' || c.startsWith('REACT')) return 'Positivo';
  if (c === 'N' || c.startsWith('NOREACT')) return 'Negativo';
  const r = resultadoPrueba(v);
  return r.r === 'Sin resultado' ? null : r.r;
}

/** Meses cumplidos entre el nacimiento y hoy. */
export function edadMeses(nacimiento: Fecha, hoy: Fecha): number {
  const [y1, m1, d1] = partes(nacimiento);
  const [y2, m2, d2] = partes(hoy);
  return (y2 - y1) * 12 + (m2 - m1) - (d2 < d1 ? 1 : 0);
}

/** Terneras sin la vacuna de brucelosis cepa 19: se vacunan de 3 a 8 meses (una sola vez). */
export type EdadCepa19 = 'menos3' | 'de3a8' | 'mas8' | 'sinFecha';
export function edadCepa19(nacimiento: Fecha | null, hoy: Fecha): EdadCepa19 {
  if (!nacimiento) return 'sinFecha';
  const m = edadMeses(nacimiento, hoy);
  return m < 3 ? 'menos3' : m <= 8 ? 'de3a8' : 'mas8';
}

export interface Retiro {
  evento: string;
  animal: string;
  producto: string;
  fecha: Fecha;
  /** Hasta cuándo (inclusive) no va la leche o la carne; null si el producto no tiene ese retiro. */
  leche: Fecha | null;
  carne: Fecha | null;
}

/**
 * Retiros vigentes hoy: aplicación + días de retiro del producto. `retiroDe` da los días de leche y de carne de cada
 * producto (null = falta anotarlo; 0 = no tiene).
 */
export function retirosVigentes<T extends EventoSanidadResumen>(
  evs: T[], retiroDe: (producto: string) => { leche: number | null; carne: number | null } | undefined, hoy: Fecha,
): Retiro[] {
  const r: Retiro[] = [];
  for (const e of evs) {
    if (!e.fecha || e.tipo === 'prueba') continue;
    const d = retiroDe(e.producto);
    if (!d) continue;
    const leche = d.leche && d.leche > 0 ? sumarDias(e.fecha, d.leche) : null;
    const carne = d.carne && d.carne > 0 ? sumarDias(e.fecha, d.carne) : null;
    if ((leche && leche >= hoy) || (carne && carne >= hoy)) {
      r.push({ evento: e.id, animal: e.animal, producto: e.producto, fecha: e.fecha, leche: leche && leche >= hoy ? leche : null, carne: carne && carne >= hoy ? carne : null });
    }
  }
  return r.sort((a, b) => (a.fecha < b.fecha ? 1 : -1));
}

/**
 * Resultados pegados desde el Excel del laboratorio (filas separadas por saltos de línea, celdas por tabuladores). Las
 * columnas se reconocen por su título: la identificación (CHIP, EID, LOMO, RGD, RGN, REGISTRO, ARETE, TERNERO, ANIMAL…)
 * y el RESULTADO; sin títulos, la primera columna es la identificación y la última el resultado.
 */
export function leerResultadosPegados(texto: string): { filas: { ident: string; resultado: string | null; crudo: string }[]; conTitulos: boolean } {
  const filas = texto.split(/\r?\n/).map((l) => l.split('\t').map((c) => c.trim())).filter((r) => r.some(Boolean));
  if (!filas.length) return { filas: [], conTitulos: false };
  const t = filas[0].map((c) => normTitulo(c));
  const esId = (x: string) => /\b(CHIP|EID|LOMO|LID|RGD|RGN|REGISTRO|ARETE|TERNERO|ANIMAL|IDENTIFICACION|CARAVANA)\b/.test(x);
  const iId = t.findIndex(esId);
  const iRes = t.findIndex((x) => /\bRESULTADO|\bRES\b|\bDIAGNOSTICO\b/.test(x));
  const conTitulos = iId >= 0 && iRes >= 0;
  const cuerpo = conTitulos ? filas.slice(1) : filas;
  const ci = conTitulos ? iId : 0;
  return {
    conTitulos,
    filas: cuerpo.map((r) => {
      const cr = conTitulos ? r[iRes] ?? '' : r[r.length - 1] ?? '';
      return { ident: r[ci] ?? '', resultado: r.length > 1 || conTitulos ? leerResultado(cr) : null, crudo: cr };
    }).filter((x) => x.ident),
  };
}
