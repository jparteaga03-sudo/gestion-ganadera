// Importador de la base de Excel de la cabaña (INVENTARIO GENERAL + MUERTES-VENTAS)
// y del registro de terneros de ASOCEBÚ. Es la traducción del importador v0.3 en Python,
// con todas las decisiones del 13/10/2026. No modifica los libros de entrada.
import type { Celda, Fecha, Hoja, Libro } from './texto.ts';
import {
  diasEntre, eidNorm, esAreteA, esFechaCelda, fechaDe, fechaDeTitulo, fmt, lomoNorm, numNorm, partes, regNorm,
  s, sumarDias, titulo, toDate, vacia, capitalizar,
} from './texto.ts';
import { destinoDeCausa } from './bajas.ts';
import { alertasDe, contextoAlertas } from './alertas.ts';
import { unNumeroDistinto } from './familia.ts';
import type { CampoAsocebu, CampoBaja, CampoInventario, ColumnaDetectada, Mapa } from './columnas.ts';
import {
  CAMPOS_BAJAS, CAMPOS_INVENTARIO, camposAsocebu, columnasToro, describirColumnas, detectarColumnas, filaDeTitulos,
} from './columnas.ts';

// ---------------------------------------------------------------- tipos de salida

export interface AnimalImportado {
  /** Fila en el Excel original (identifica al animal dentro de la importación). */
  fila: number;
  identificacion: string;
  eid: string;
  eid4: string;
  lomo: string;
  ternero: string;
  raza: string;
  mocho: boolean;
  grado: string;
  sexo: string;
  categoria: string;
  funciones: string[];
  lote: string;
  estado: string;
  /** Registro genealógico de nacimiento (si ASOCEBÚ tiene el registro del ternero, vale ese). */
  rgn: string;
  /** Registro genealógico definitivo. */
  rgd: string;
  /** Registro de Libro Abierto. */
  la: string;
  /** Resumen del registro (como en el importador v0.3): L.A., Tradicional, Holstein (ASOCRALE) o Sin registro. */
  tipoRegistro: string;
  numRegistro: string;
  resultadoAsocebu: string;
  /** Arete ASOCEBÚ (solo Girolando): número terminado en A, por ejemplo 1234-A. */
  areteA: string;
  /** Madre tal como está escrita en el Excel (chip y lomo). */
  madreEid: string;
  madreLid: string;
  /** Madre enlazada (descripción). */
  madre: string;
  donante: string;
  padre: string;
  estadoRepro: string;
  fechaServicio: Fecha | null;
  partoProbable: Fecha | null;
  ultimoTrabajo: Fecha | null;
  nacimiento: Fecha | null;
  nota: string;
  /** Texto de la baja tal como se leyó (tipo · causa · fecha). */
  baja: string;
  /** Fecha de la baja (muerte, venta o descarte) de MUERTES-VENTAS; aprox. cuando solo decía el mes. */
  bajaFecha: Fecha | null;
  bajaFechaAprox: boolean;
  bajaCausa: string;
  /** Matadero, Consumo interno o Venta en pie (del texto de la causa); vacío = sin especificar. */
  bajaDestino: string;
  bajaComprador: string;
  bajaPeso: number | null;
  bajaPrecio: number | null;
  /** Peso al nacer en kg (columna PESO AL NACIMIENTO o al registrar el parto en NACIMIENTOS). */
  pesoNacimiento: number | null;
  /** Se separó de su madre al nacer (la madre va a lechería): no cuenta como ternero al pie. */
  separadoMadre: boolean;
  /** Alta en la app (v0.9): de dónde vino, la marca que lleva y cuándo entró (el Excel no los trae). */
  procedencia?: string;
  marca?: string;
  fechaIngreso?: Fecha | null;
  /** Carimbo: columna CARIMBO o el año de la fecha de nacimiento. */
  carimbo?: number | null;
  /** Nombre (el de la comunicación de nacimiento de ASOCEBÚ); el Excel no lo trae. */
  nombre?: string;
  alertas: string[];
  /** Celdas originales de la fila, tal cual (para trabajos futuros sin volver a importar). Vacío en los animales que solo
   *  están en MUERTES-VENTAS (su fila es negativa: −3 = fila 3 de esa hoja). */
  origen: Celda[];
}

export interface RegistroAsocebu {
  hoja: string;
  fila: number;
  ternero: string;
  registro: string;
  arete: string;
  estadoRegistro: string;
  ubicacion: string;
  sexo: string;
  nacimiento: Fecha | null;
  nacimientoTxt: string;
  padre: string;
  receptora: string;
  madre: string;
  fiv: string;
  proporcion: string;
  adn: string;
  tatuaje: string;
  evaluacion: string;
  estado: string;
  resultado: string;
  muerto: boolean;
  fechaRegistro: Fecha | null;
  fechaRegistroTxt: string;
  /** Fila del animal en el INVENTARIO GENERAL, si se encontró. */
  filaAnimal: number | null;
  por: string;
  cambios: string[];
  nota: string;
}

export interface ToroCatalogo {
  clave: string;
  nombre: string;
  escritoComo: string[];
  veces: number;
}

export interface Aviso {
  clave: string;
  titulo: string;
  explicacion: string;
  n: number;
  ejemplos: string[];
}

export interface Resumen {
  total: number;
  porEstado: Record<string, number>;
  porFuncion: Record<string, number>;
  porRaza: Record<string, number>;
  porLote: Record<string, number>;
  conChip: number;
  chipPerdido: number;
  sinChip: number;
  madres: { viva: number; muerta: number; sin: number };
  toros: number;
  asocebu: { filas: number; conAnimal: number; sinAnimal: number; cambios: number; porEstado: Record<string, number> };
  fechasInvertidas: number;
  alertas: number;
}

export interface ResultadoImportacion {
  hoy: Fecha;
  animales: AnimalImportado[];
  asocebu: RegistroAsocebu[];
  toros: ToroCatalogo[];
  avisos: Aviso[];
  resumen: Resumen;
  encabezados: { grupos: string[]; titulos: string[] };
  /** De qué columna del Excel se tomó cada dato (para revisarlo antes de guardar). */
  columnas: {
    filaTitulos: number;
    mapa: Mapa<CampoInventario>;
    inventario: ColumnaDetectada[];
    bajas: ColumnaDetectada[];
    asocebu: Record<string, ColumnaDetectada[]>;
  };
}

export class ErrorImportacion extends Error {}

// ---------------------------------------------------------------- reglas fijas

export const RAZAS: Record<string, [string, string]> = {
  NELORE: ['Nelore', ''], 'NELORE MOCHO': ['Nelore', 'mocho (automático)'],
  GIROLANDO: ['Girolando', ''], GYR: ['Gyr', ''], HOLSTEIN: ['Holstein', ''],
  CRIOLLA: ['Criolla', ''], 'CRIOLLA DE GYR': ['Criolla de Gyr', ''],
  'CRIOLLA DE GIROLANDO': ['Criolla de Girolando', ''],
  CRILLA: ['Criolla', 'corrección de escritura (automática)'],
  'CRIOLLA GIROLANDO': ['Criolla de Girolando', 'unificar con «Criolla de Girolando» (automático)'],
  'CRIOLLA DE HOLSTEIN': ['Criolla de Holstein', ''],
  PENDIENTE: ['Pendiente', ''], '': ['Pendiente', 'vacía'],
};

const CAT: Record<string, string> = {
  PRIMIPARA: 'Primípara', MULTIPARA: 'Multípara', NULIPARA: 'Nulípara', DESTETE: 'Destete', LACTANTE: 'Lactante',
  TORO: 'Toro', TORILLO: 'Torillo', DONANTE: 'Multípara', DESCONOCIDO: 'Por definir', '': 'Por definir',
};

const REPRO: Record<string, string> = { VACIA: 'Vacía', 'VACÍA': 'Vacía', 'PREÑADA': 'Preñada', 'PREÑADAIATF': 'Preñada (IATF)', 'PREÑADAFIV': 'Preñada (FIV)', 'PREÑADATE': 'Preñada (TE)', 'PREÑADAMONTA': 'Preñada (monta)', 'PREÑADA(IATF)': 'Preñada (IATF)', 'PREÑADA(FIV)': 'Preñada (FIV)', '': '' };
const MAPA_RES: Record<string, string> = { Aprobado: 'Aceptado', Descarte: 'Rechazado', Pendiente: 'Pendiente', 'Sin evaluación': 'Pendiente' };

/** Toros con otro nombre escrito (decisión del 13/10/2026). */
export const ALIAS_TOROS: Record<string, string> = { MAGNUSMAXIMA: 'MAGNUS', PEAKALTAMAYO: 'MAYO', BASTOLOMEU: 'BARTOLOMEU' };
const SIGLAS = new Set(['EAO', 'ANP', 'FIV', 'TOL', 'TE', 'SEX']);
/** Terneros de ASOCEBÚ confirmados muertos por el dueño el 13/10/2026. */
const MUERTOS_CONFIRMADOS = new Set(['GIROLANDO|173', 'GIROLANDO|43']);
const SIN_TRABAJO = new Set(['NO', 'SIN ASISTENCIAS', 'PENDIENTE', 'NO ASISTIO', 'NO ASISTIÓ']);

const HOJAS_ASO = ['GIROLANDO', 'NELORE', 'GYR'];

/**
 * El nombre del toro sin lo que agrega la lista para elegir («Coromandel (RGD REI-41)», «Coromandel (sin RGD)» →
 * «Coromandel»). Desde la v0.9.28 todo lo que compara toros lo quita (08/11/2026: el mismo toro salía con RGD y como
 * «… (sin RGD)» aparte en las comunicaciones de servicio).
 */
export const limpiarToro = (x: string) => x.replace(/\s*\((?:RGD\b[^)]*|sin RGD)\)\s*$/i, '').trim();

export function toroKey(parte: string): string {
  let k = limpiarToro(parte).toUpperCase().replaceAll('Ñ', 'N').replace(/[^A-Z0-9]/g, '');
  k = k.replace(/^(EL|MR)/, '');
  if (k.length > 6) k = k.replace(/(SEX|FIV|TOL)$/, '');
  return ALIAS_TOROS[k] ?? k;
}

const MESES: Record<string, number> = {
  ENERO: 1, FEBRERO: 2, MARZO: 3, ABRIL: 4, MAYO: 5, JUNIO: 6, JULIO: 7, AGOSTO: 8,
  SEPTIEMBRE: 9, SETIEMBRE: 9, OCTUBRE: 10, NOVIEMBRE: 11, DICIEMBRE: 12,
};

/** «Junio 2, 2026» → 2026-06-02; también acepta fechas de Excel y dd/mm/aaaa. */
export function fechaEscrita(v: Celda): Fecha | null {
  const d = toDate(v);
  if (d) return d;
  const m = /^(\p{L}+)\.?\s+(\d{1,2}),?\s+(\d{4})$/u.exec(s(v));
  if (!m) return null;
  const mes = MESES[m[1].toUpperCase()];
  return mes ? fechaDe(Number(m[3]), mes, Number(m[2])) : null;
}

/** Busca una hoja por nombre sin importar mayúsculas ni espacios. */
export function buscarHoja(libro: Libro, nombre: string): Hoja | null {
  const k = (x: string) => x.toUpperCase().replace(/\s+/g, ' ').trim();
  const n = Object.keys(libro).find((h) => k(h) === k(nombre));
  return n === undefined ? null : libro[n];
}

// ---------------------------------------------------------------- tipos internos

interface Fila {
  fila: number;
  r: Celda[];
  num: string; eid: string; lomo: string; lomoTxt: string; ternero: string; terneroTxt: string;
  rgn: string; rgd: string; la: string; areteInv: string; raza: string; cat: string; lote: string;
  madreEid: string; madreLomo: string; donante: string; padre: string; estado: string; sexo: string; nota: string; repro: string;
  eid4: string; razaApp: string;
  swap: Map<number, Fecha>;
  ult: Fecha | null;
  catApp: string; sexoApp: string;
  fppOk: Fecha | null; servOk: Fecha | null;
  madreTxt: string; donanteTxt: string;
  aso: { registro: string; arete: string; estado: string; muerto: boolean; prop: string; hoja: string; ternero: string } | null;
  estadoApp: string; bajaTxt: string; bajaDe: Baja | null;
}

interface Baja {
  fila: number; eid: string; lomo: string; rg: string; ternero: string; raza: string; cat: string; lote: string; tipo: string; causa: string; fecha: string;
  fechaIso: Fecha | null; aprox: boolean;
}

/** Fecha de una baja: fecha de Excel, dd/mm/aaaa, mm/dd/aaaa (si el día no puede ser mes), «AGOSTO DE 2026» (día 1, aprox.). */
export function fechaBaja(v: Celda, hoy?: Fecha): { fecha: Fecha | null; aprox: boolean } {
  /** Una fecha futura con día ≤ 12 estaba escrita mes/día: se intercambian (como en el inventario). */
  const sinFuturo = (f: Fecha): Fecha => {
    if (!hoy || f <= hoy) return f;
    const [y, mo, d] = partes(f);
    if (d > 12) return f;
    const g = fechaDe(y, d, mo);
    return g && g <= hoy ? g : f;
  };
  if (esFechaCelda(v)) return { fecha: sinFuturo(v.f), aprox: false };
  const x = s(v).trim().toUpperCase();
  if (!x) return { fecha: null, aprox: false };
  const d = toDate(x);
  if (d) return { fecha: sinFuturo(d), aprox: false };
  const m = /^(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})$/.exec(x);
  if (m && Number(m[1]) <= 12 && Number(m[2]) > 12) {
    const y = Number(m[3]) < 100 ? Number(m[3]) + 2000 : Number(m[3]);
    return { fecha: fechaDe(y, Number(m[1]), Number(m[2])), aprox: false };
  }
  const mm = /^([A-ZÑ]+)\s+DEL?\s+(\d{4})$/.exec(x);
  if (mm && MESES[mm[1]]) return { fecha: fechaDe(Number(mm[2]), MESES[mm[1]], 1), aprox: true };
  return { fecha: null, aprox: false };
}

/** Peso al nacer escrito en el Excel (número o texto «32,5»); fuera de 5 a 90 kg no es un peso al nacer. */
/** Carimbo: el año escrito en la columna CARIMBO (2022 o 22) o, si no hay, el año de la fecha de nacimiento. */
export function carimboCelda(v: Celda, nacimiento: Fecha | null): number | null {
  const x = String(v ?? '').replace(/\D/g, '');
  const n = x.length === 2 ? 2000 + Number(x) : x.length === 4 ? Number(x) : NaN;
  if (n >= 1990 && n <= 2100) return n;
  return nacimiento ? Number(nacimiento.slice(0, 4)) : null;
}

export function pesoNacer(v: Celda): number | null {
  const t = typeof v === 'number' ? v : Number(s(v).replace(/\s*kg$/i, '').replace(',', '.'));
  if (!Number.isFinite(t) || t < 5 || t > 90) return null;
  return Math.round(t * 10) / 10;
}

const TIPO_BAJA = (t: string): string => (t.includes('MUERT') ? 'Muerto' : t.includes('VEND') || t.includes('VENTA') ? 'Vendido' : t.includes('DESCART') ? 'Descarte' : 'Descarte');

class Grupos<T> {
  m = new Map<string, T[]>();
  add(k: string, v: T) {
    const l = this.m.get(k);
    if (l) l.push(v);
    else this.m.set(k, [v]);
  }
  get(k: string): T[] {
    return this.m.get(k) ?? [];
  }
  has(k: string): boolean {
    return this.m.has(k);
  }
}

const cel = (r: Celda[], i: number): Celda => (i < r.length ? r[i] : null);

function ident(a: Fila): string {
  const p: string[] = [];
  if (a.eid4) p.push('arete del chip …' + a.eid4 + ' (chip perdido)');
  else if (a.eid) p.push('chip ' + a.eid);
  if (a.lomo) p.push('lomo ' + a.lomo);
  if (a.ternero) p.push('ternero ' + a.terneroTxt);
  return p.join(' · ') || 'sin identificación';
}

function muertaTxt(d: Baja): string {
  const p = [d.eid ? 'chip ' + d.eid : '', d.lomo ? 'lomo ' + d.lomo : '', d.rg].filter((x) => x);
  return p.join(' · ') + ` (${d.tipo.toLowerCase() || 'baja'} ${d.fecha}, MUERTES-VENTAS fila ${d.fila})`;
}

function contar(obj: Record<string, number>, k: string, n = 1) {
  obj[k] = (obj[k] ?? 0) + n;
}

// ---------------------------------------------------------------- importador

export interface OpcionesImportacion {
  /** Fecha de hoy (aaaa-mm-dd): define partos atrasados y fechas futuras. */
  hoy: Fecha;
  /** Columnas elegidas a mano en la revisión (índice desde 0, o null = no usar). Reemplazan las detectadas. */
  columnas?: Partial<Mapa<CampoInventario>>;
}

export function importar(inventario: Libro, asocebu: Libro | null, op: OpcionesImportacion): ResultadoImportacion {
  const HOY = op.hoy;
  const ws = buscarHoja(inventario, 'INVENTARIO GENERAL');
  if (!ws) {
    throw new ErrorImportacion(
      'El archivo no tiene la hoja «INVENTARIO GENERAL». Hojas encontradas: ' + Object.keys(inventario).join(', '),
    );
  }
  // --- columnas: se buscan por su título (ver columnas.ts) y se pueden corregir a mano
  const fT = filaDeTitulos(ws);
  const G = ws[fT - 1] ?? [];
  const H = ws[fT] ?? [];
  const m: Mapa<CampoInventario> = { ...detectarColumnas(H, CAMPOS_INVENTARIO), ...(op.columnas ?? {}) };
  if (m.eid === null && m.lid === null && m.ternero === null) {
    throw new ErrorImportacion(
      'No encontré las columnas para identificar a los animales (EID, LID o TERNERO N°) en la hoja INVENTARIO GENERAL.',
    );
  }
  const c = (r: Celda[], k: CampoInventario): Celda => (m[k] === null ? null : cel(r, m[k] as number));
  // fin de la zona de datos de cada animal (hasta GENERO, como en la base original)
  const finDatos = m.sexo ?? 19;
  const inicioFechas = m.nacimiento ?? 8;
  const inicioTrabajos = (m.repro ?? 23) + 1;

  // --- inventario
  const A: Fila[] = [];
  for (let k = fT + 1; k < ws.length; k++) {
    const r = ws[k] ?? [];
    let alguno = false;
    for (let j = 0; j <= finDatos; j++) if (!vacia(cel(r, j))) alguno = true;
    if (!alguno) continue;
    const eid = eidNorm(c(r, 'eid'));
    const raza = s(c(r, 'raza')).toUpperCase();
    A.push({
      fila: k + 1, r,
      num: s(c(r, 'num')), eid, lomo: lomoNorm(c(r, 'lid')), lomoTxt: s(c(r, 'lid')),
      ternero: numNorm(c(r, 'ternero')), terneroTxt: s(c(r, 'ternero')), rgn: s(c(r, 'rgn')), rgd: s(c(r, 'rgd')), la: s(c(r, 'la')),
      areteInv: s(c(r, 'areteA')).toUpperCase().replaceAll(' ', ''),
      raza, cat: s(c(r, 'categoria')).toUpperCase(), lote: s(c(r, 'lote')).toUpperCase(),
      madreEid: s(c(r, 'madreEid')), madreLomo: s(c(r, 'madreLid')), donante: s(c(r, 'donante')), padre: s(c(r, 'padre')),
      estado: s(c(r, 'estado')).toUpperCase(), sexo: s(c(r, 'sexo')).toUpperCase(), nota: s(c(r, 'nota')),
      repro: s(c(r, 'repro')).toUpperCase().replaceAll(' ', ''),
      // Chip perdido: solo queda el arete visual con los últimos 4 números del chip
      eid4: /^\d{4}$/.test(eid) ? eid : '',
      razaApp: (RAZAS[raza] ?? [titulo(raza), ''])[0],
      swap: new Map(), ult: null, catApp: '', sexoApp: '', fppOk: null, servOk: null, madreTxt: '', donanteTxt: '',
      aso: null, estadoApp: '', bajaTxt: '', bajaDe: null,
    });
  }

  // --- índices
  const byEid = new Map<string, Fila>();
  for (const a of A) if (a.eid.length === 15) byEid.set(a.eid, a);
  const byLast4 = new Grupos<Fila>();
  for (const a of A) {
    if (a.eid.length === 15) byLast4.add(a.eid.slice(-4), a);
    else if (a.eid4) byLast4.add(a.eid4, a);
  }
  const byLomo = new Grupos<Fila>();
  for (const a of A) if (a.lomo) byLomo.add(a.lomo, a);
  const byTer = new Grupos<Fila>();
  for (const a of A) if (a.ternero) byTer.add(a.ternero, a);
  const byReg = new Grupos<Fila>();
  for (const a of A) {
    for (const v of [a.rgn, a.rgd, a.la]) {
      if (v && !esAreteA(v.toUpperCase().replaceAll(' ', ''))) byReg.add(regNorm(v), a);
    }
  }
  const byAreteA = new Grupos<Fila>();
  for (const a of A) {
    const x = a.rgn.toUpperCase().replaceAll(' ', '');
    if (esAreteA(x)) byAreteA.add(x.replace(/-?A$/, ''), a);
  }

  // --- MUERTES-VENTAS (bajas y madres muertas)
  const D: Baja[] = [];
  const mv = buscarHoja(inventario, 'MUERTES-VENTAS');
  const mb: Mapa<CampoBaja> = mv ? detectarColumnas(mv[0] ?? [], CAMPOS_BAJAS) : detectarColumnas([], CAMPOS_BAJAS);
  if (mv) {
    const cb = (r: Celda[], k: CampoBaja): Celda => (mb[k] === null ? null : cel(r, mb[k] as number));
    const usadas = Object.values(mb).filter((x): x is number => x !== null);
    for (let k = 1; k < mv.length; k++) {
      const r = mv[k] ?? [];
      if (!usadas.some((j) => !vacia(cel(r, j)))) continue;
      const f10 = cb(r, 'fecha');
      const fb = fechaBaja(f10, HOY);
      D.push({
        fila: k + 1, eid: eidNorm(cb(r, 'eid')), lomo: lomoNorm(cb(r, 'lid')), rg: s(cb(r, 'rg')), ternero: numNorm(cb(r, 'ternero')),
        raza: s(cb(r, 'raza')), cat: s(cb(r, 'categoria')).toUpperCase(), lote: s(cb(r, 'lote')).toUpperCase(), tipo: s(cb(r, 'tipo')).toUpperCase(),
        causa: s(cb(r, 'causa')), fecha: esFechaCelda(f10) ? fmt(f10.f) : s(f10), fechaIso: fb.fecha, aprox: fb.aprox,
      });
    }
  }

  // --- fechas con día y mes invertidos (Excel las guardó al revés)
  let fechasInvertidas = 0;
  for (let i = inicioFechas; i < H.length; i++) {
    const vals: [Fila, Celda][] = [];
    for (const a of A) if (i < a.r.length && !vacia(a.r[i])) vals.push([a, a.r[i]]);
    const textos: Fecha[] = [];
    for (const [, v] of vals) {
      if (typeof v === 'string') {
        const d = toDate(v);
        if (d) textos.push(d);
      }
    }
    const fechas: [Fila, Fecha][] = [];
    for (const [a, v] of vals) if (esFechaCelda(v)) fechas.push([a, v.f]);
    if (!fechas.length) continue;
    let ref = [...textos].sort();
    if (!ref.length) {
      const t = fechaDeTitulo(H[i]);
      if (t) ref = [t];
    }
    const lo = ref.length ? sumarDias(ref[0], -20) : null;
    const hi = ref.length ? sumarDias(ref[ref.length - 1], 20) : null;
    const inv: [Fila, Fecha][] = [];
    for (const [a, d] of fechas) {
      const [y, mes, dd] = partes(d);
      const sw = dd <= 12 ? fechaDe(y, dd, mes) : null;
      const fuera = lo !== null && hi !== null && !(lo <= d && d <= hi);
      if (i === m.fpp) {
        // Parto probable: una fecha futura es normal. Solo se invierte si la intercambiada cuadra con servicio + 283 días.
        const sv = toDate(c(a.r, 'servicio'));
        const esp = sv ? sumarDias(sv, 283) : null;
        if (sw && sw !== d && esp && Math.abs(diasEntre(esp, sw)) + 5 < Math.abs(diasEntre(esp, d))) inv.push([a, sw]);
        continue;
      }
      if (sw && sw !== d && ((lo !== null && hi !== null && fuera && lo <= sw && sw <= hi) || (d > HOY && sw <= HOY))) {
        inv.push([a, sw]);
      }
    }
    for (const [a, sw] of inv) a.swap.set(i, sw);
    fechasInvertidas += inv.length;
  }

  const fechaCelda = (a: Fila, i: number | null): Fecha | null => {
    if (i === null) return null;
    const sw = a.swap.get(i);
    if (sw) return sw;
    return toDate(cel(a.r, i));
  };

  // --- última vez con un trabajo registrado (para el lote DESCONOCIDO)
  const fechasCol = new Map<number, Fecha | null>();
  for (let i = inicioTrabajos; i < H.length; i++) fechasCol.set(i, fechaDeTitulo(H[i]));
  for (const a of A) {
    let ult: Fecha | null = null;
    const fin = Math.min(H.length, a.r.length);
    for (let i = inicioTrabajos; i < fin; i++) {
      const v = a.r[i];
      if (vacia(v) || SIN_TRABAJO.has(s(v).toUpperCase())) continue;
      const fc = esFechaCelda(v) || typeof v === 'string' ? fechaCelda(a, i) : null;
      const d = fc ?? fechasCol.get(i) ?? null;
      if (d && d <= HOY && (!ult || d > ult)) ult = d;
    }
    a.ult = ult;
  }

  // --- categoría y sexo: donantes = Multípara; sexo vacío de una hembra adulta = Hembra
  for (const a of A) {
    a.catApp = CAT[a.cat] ?? titulo(a.cat);
    a.sexoApp = a.sexo === 'HEMBRA' ? 'Hembra' : a.sexo === 'MACHO' ? 'Macho' : '';
    if (!a.sexoApp && ['PRIMIPARA', 'MULTIPARA', 'NULIPARA', 'DONANTE'].includes(a.cat)) a.sexoApp = 'Hembra';
  }

  // --- bajas: animales de MUERTES-VENTAS que seguían activos
  const bajasPor = new Map<Fila, Baja>();
  /** Filas de MUERTES-VENTAS que no están en el inventario: entran a la app como animales con baja (20/10/2026). */
  const soloBajas: Baja[] = [];
  const vistas = new Set<string>();
  for (const d of D) {
    let hall: Fila[] = [];
    if (d.eid.length === 15 && byEid.has(d.eid)) hall = [byEid.get(d.eid)!];
    else if (d.ternero && byTer.has(d.ternero)) hall = byTer.get(d.ternero);
    else if (d.rg && byReg.has(regNorm(d.rg))) hall = byReg.get(regNorm(d.rg));
    else if (d.lomo && byLomo.has(d.lomo) && byLomo.get(d.lomo).length === 1 && !d.eid) hall = byLomo.get(d.lomo);
    for (const a of hall) if (a.estado === 'ACTIVO' || a.estado === 'ENPRODUCCIÓN') bajasPor.set(a, d);
    if (hall.length) continue;
    if (!d.tipo && !d.causa && !d.fechaIso && !d.eid && !d.lomo && !d.rg && !d.ternero) continue;
    const clave = d.eid.length === 15 ? 'E' + d.eid : d.ternero ? 'T' + d.ternero : d.rg && d.rg !== '0-000' ? 'R' + regNorm(d.rg) : d.lomo ? 'L' + d.lomo : 'F' + d.fila;
    if (vistas.has(clave)) continue;
    vistas.add(clave);
    soloBajas.push(d);
  }

  // --- preñez: se mantiene como está
  for (const a of A) {
    a.fppOk = fechaCelda(a, m.fpp);
    a.servOk = fechaCelda(a, m.servicio);
  }

  // --- madres: se buscan también entre las muertas; si no aparecen, se ignora
  const dEid = new Map<string, Baja>();
  for (const d of D) if (d.eid.length === 15) dEid.set(d.eid, d);
  const dLomo = new Grupos<Baja>();
  for (const d of D) if (d.lomo) dLomo.add(d.lomo, d);
  const dReg = new Grupos<Baja>();
  for (const d of D) {
    for (const parte of d.rg.split(/[/,]/)) {
      const x = parte.trim().toUpperCase().replaceAll(' ', '');
      if (x) dReg.add(esAreteA(x) ? x.replace(/-?A$/, '') : regNorm(x), d);
    }
  }
  const adulta = (x: Fila) => x.sexo === 'HEMBRA' && x.cat !== 'LACTANTE' && x.cat !== 'DESTETE';
  const madres = { viva: 0, muerta: 0, sin: 0 };
  let madresAmbiguas = 0;
  const chipMadreMal: string[] = [];
  const donantesMuertas: string[] = [];
  for (const a of A) {
    a.madreTxt = '';
    a.donanteTxt = a.donante;
    const me = a.madreEid;
    const ml = a.madreLomo;
    if (me || ml) {
      let tipo: '' | 'viva' | 'viva-unica' | 'muerta' = '';
      let viva: Fila | null = null;
      let muerta: Baja | null = null;
      let como = '';
      const e = eidNorm(me);
      if (e.length === 15) {
        como = 'Madre por chip';
        if (byEid.has(e)) { tipo = 'viva'; viva = byEid.get(e)!; }
        else if (dEid.has(e)) { tipo = 'muerta'; muerta = dEid.get(e)!; }
        else {
          // v0.9.22: chip de la madre mal escrito (985… por 982…): un solo número distinto, o su registro en la columna del
          // lomo; solo si da una hembra adulta. Se avisa para corregir el Excel.
          let c = A.filter((x) => adulta(x) && unNumeroDistinto(x.eid, e));
          if (c.length !== 1 && ml) c = byReg.get(regNorm(ml)).filter(adulta);
          if (c.length === 1) { tipo = 'viva'; viva = c[0]; chipMadreMal.push(`ternero ${a.ternero || 'fila ' + a.fila}: dice ${e}, es ${c[0].eid}`); }
        }
      } else if (e.length === 4) {
        como = 'Madre por últimos 4 del chip';
        const todos = byLast4.get(e);
        const ad = todos.filter(adulta);
        const c = ad.length ? ad : todos;
        if (c.length === 1) { tipo = 'viva'; viva = c[0]; }
      } else if (ml) {
        como = 'Madre por lomo';
        const c = byLomo.get(lomoNorm(ml));
        const c2 = c.filter(adulta);
        if (c.length === 1) { tipo = 'viva'; viva = c[0]; }
        else if (c2.length === 1) { tipo = 'viva-unica'; viva = c2[0]; }
        else if (!c.length && dLomo.get(lomoNorm(ml)).length === 1) { tipo = 'muerta'; muerta = dLomo.get(lomoNorm(ml))[0]; }
      } else {
        como = 'Madre por chip';
      }
      if (viva) a.madreTxt = ident(viva) + (como === 'Madre por chip' && viva.eid !== e && e.length === 15 ? ` (en tu Excel la madre dice ${e})` : '');
      else if (muerta) a.madreTxt = 'muerta · ' + muertaTxt(muerta);
      if (tipo === 'viva' || tipo === 'viva-unica') madres.viva++;
      else if (tipo === 'muerta') madres.muerta++;
      else madres.sin++;
      if (!tipo && como === 'Madre por lomo') {
        const nL = byLomo.get(lomoNorm(ml)).length;
        if (nL > 1) {
          a.madreTxt = 'lomo ' + lomoNorm(ml) + ` (hay ${nL} vacas con ese lomo: sin enlazar)`;
          madresAmbiguas++;
        }
      }
    }
    if (a.donante) {
      const k = regNorm(a.donante);
      const x = a.donante.toUpperCase().replaceAll(' ', '');
      const kk = esAreteA(x) ? x.replace(/-?A$/, '') : k;
      const hallada = byReg.get(k).length ? byReg.get(k) : esAreteA(x) ? byAreteA.get(kk) : [];
      if (!hallada.length) {
        const dm = dReg.get(kk);
        if (dm.length) {
          a.donanteTxt = a.donante + ' (muerta · MUERTES-VENTAS fila ' + dm[0].fila + ')';
          donantesMuertas.push(a.donante);
        }
      }
    }
  }

  // --- catálogo de toros
  const colsToro = columnasToro(H, m.padre, inicioTrabajos);
  const toros = new Map<string, number>();
  const ejemplos = new Map<string, Set<string>>();
  for (const a of A) {
    for (const i of colsToro) {
      const v = s(cel(a.r, i));
      if (v && v !== '✔') {
        for (const parte of v.split('/')) {
          const k = toroKey(parte);
          if (k && k !== 'PENDIENTE' && k !== 'DESCONOCIDO' && k !== 'NN') {
            toros.set(k, (toros.get(k) ?? 0) + 1);
            if (!ejemplos.has(k)) ejemplos.set(k, new Set());
            ejemplos.get(k)!.add(parte.trim());
          }
        }
      }
    }
  }
  const nombreToro = (k: string): string => {
    const conEsp = [...(ejemplos.get(k) ?? [])]
      .filter((e) => e.trim().includes(' '))
      .sort((x, y) => y.length - x.length || (x < y ? -1 : x > y ? 1 : 0));
    const baseN = conEsp[0] ?? k;
    return baseN
      .replaceAll('MR.', '')
      .trim()
      .split(/\s+/)
      .map((w) => {
        const wu = w.toUpperCase();
        return SIGLAS.has(wu) ? wu : ['DA', 'DE', 'DO'].includes(wu) ? w.toLowerCase() : capitalizar(w);
      })
      .join(' ');
  };

  // --- bajas confirmadas (el ternero 188)
  const bajasTxt: string[] = [];
  for (const a of A) {
    const d = bajasPor.get(a);
    if (d) {
      a.estadoApp = TIPO_BAJA(d.tipo);
      a.bajaTxt = `${d.tipo.toLowerCase()} · Causa ${d.causa.toLowerCase() || 'sin dato'} · Fecha ${d.fecha.toLowerCase() || 'sin dato'}`;
      a.bajaDe = d;
      bajasTxt.push(`${ident(a)}: ${a.estadoApp.toLowerCase()} (MUERTES-VENTAS fila ${d.fila})`);
    }
  }

  // --- ASOCEBÚ manda
  const registros: RegistroAsocebu[] = [];
  const asoPorEstado: Record<string, number> = {};
  const cambiosTxt: string[] = [];
  const columnasAso: Record<string, ColumnaDetectada[]> = {};
  if (asocebu) {
    for (const hoja of HOJAS_ASO) {
      const w = buscarHoja(asocebu, hoja);
      if (!w) continue;
      const hojaT = titulo(hoja);
      const defs = camposAsocebu(hoja);
      const ma: Mapa<CampoAsocebu> = detectarColumnas(w[0] ?? [], defs);
      columnasAso[hojaT] = describirColumnas(w, 0, defs, ma);
      const ca = (r: Celda[], k: CampoAsocebu): Celda => (ma[k] === null ? null : cel(r, ma[k] as number));
      for (let k = 1; k < w.length; k++) {
        const r = w[k] ?? [];
        const idx = k + 1;
        if (!r.some((v) => !vacia(v))) continue;
        const ter = numNorm(ca(r, 'ternero'));
        const reg = s(ca(r, 'registro'));
        const ev = s(ca(r, 'evaluacion')).toUpperCase();
        const estado = ev.startsWith('APROBADO') ? 'Aprobado' : ev.includes('DESCARTE') ? 'Descarte' : ev ? 'Pendiente' : 'Sin evaluación';
        const confirmado = MUERTOS_CONFIRMADOS.has(hoja + '|' + ter);
        const muerto = (['estadoRegistro', 'ubicacion'] as const).some((j) => s(ca(r, j)).toUpperCase().includes('MUERT')) || confirmado;
        contar(asoPorEstado, `${hojaT} · ${muerto ? 'Muerto' : estado}`);
        const aret = s(ca(r, 'arete')).toUpperCase().replaceAll(' ', '');
        let cand = byTer.get(ter);
        let por = 'N.º de ternero';
        const otro = cand.filter((x) => x.razaApp !== hojaT && x.razaApp !== 'Pendiente');
        cand = cand.filter((x) => x.razaApp === hojaT || x.razaApp === 'Pendiente');
        if (!cand.length && reg) { cand = byReg.get(regNorm(reg)); por = 'registro'; }
        if (!cand.length && aret) { cand = byAreteA.get(aret.replace(/-?A$/, '')); por = 'arete -A'; }
        const t0 = s(ca(r, 'ternero'));
        if (!cand.length && /^\d{1,4}$/.test(t0)) {
          const sx6 = s(ca(r, 'sexo')).toUpperCase();
          const sx = sx6.includes('HEMBRA') ? 'HEMBRA' : sx6.includes('MACHO') ? 'MACHO' : '';
          const c4 = byLast4.get(t0.padStart(4, '0')).filter((x) => (x.razaApp === hojaT || x.razaApp === 'Pendiente') && (!sx || x.sexo === sx));
          if (c4.length === 1) { cand = c4; por = 'últimos 4 del chip'; }
        }
        // campos del registro (en GYR la FIV quedó corrida: se toma la celda que diga FIV)
        const f = (k: CampoAsocebu) => s(ca(r, k));
        const x1 = f('rgnMadre');
        const x2 = f('fiv');
        const fiv = /FIV/i.test(x2) ? x2 : /FIV/i.test(x1) ? x1 : hoja === 'GYR' ? '' : x2;
        const madre = f('madre') || (/FIV/i.test(x1) ? '' : x1);
        const nac = ca(r, 'nacimiento');
        const regAso: RegistroAsocebu = {
          hoja: hojaT, fila: idx, ternero: t0, registro: reg, arete: aret, estadoRegistro: f('estadoRegistro'), ubicacion: f('ubicacion'),
          sexo: titulo(f('sexo')), nacimiento: toDate(nac), nacimientoTxt: esFechaCelda(nac) ? fmt(toDate(nac)) : s(nac),
          padre: f('padre'), receptora: f('receptora'), madre, fiv, proporcion: f('proporcion'), adn: f('adn'), tatuaje: f('tatuaje'),
          evaluacion: f('evaluacion'), estado, resultado: MAPA_RES[estado] ?? '', muerto,
          fechaRegistro: fechaEscrita(ca(r, 'fechaRegistro')), fechaRegistroTxt: f('fechaRegistro'),
          filaAnimal: null, por: '', cambios: [], nota: '',
        };
        registros.push(regAso);
        if (!cand.length) {
          if (otro.length) {
            const x = otro[0];
            regAso.nota = `El ternero ${x.terneroTxt} del inventario es otro animal (${x.razaApp}, ${x.sexoApp.toLowerCase() || 'sin sexo'}` +
              (x.ult ? `, último trabajo ${fmt(x.ult)}` : '') + '): sigue activo';
          }
          if (confirmado) regAso.nota = 'Muerto (confirmado el 13/10/2026)';
          continue;
        }
        const a = cand[0];
        regAso.filaAnimal = a.fila;
        regAso.por = por;
        a.aso = { registro: reg, arete: aret, estado, muerto, prop: f('proporcion').toUpperCase(), hoja: hojaT, ternero: t0 };
        const cambios: string[] = [];
        if (!a.ternero) {
          cambios.push(`N.º de ternero: vacío → ${t0}` + (a.eid.endsWith(t0.padStart(4, '0')) ? ` (coincide con los últimos 4 del chip ${a.eid})` : ' (del registro de ASOCEBÚ)'));
        }
        const regsInv = new Set([regNorm(a.rgn), regNorm(a.rgd)]);
        if (reg && !regsInv.has(regNorm(reg))) cambios.push(`Registro: ${a.rgd || a.rgn || 'vacío'} → ${reg}`);
        const rgnU = a.rgn.toUpperCase().replaceAll(' ', '');
        const xi = esAreteA(rgnU) ? rgnU.replace(/-?A$/, '') : '';
        if (aret && aret.replace(/-?A$/, '') !== xi) cambios.push(`Arete ASOCEBÚ: ${a.rgn || 'vacío'} → ${aret}`);
        if (muerto && (a.estado === 'ACTIVO' || a.estado === 'ENPRODUCCIÓN')) {
          a.estadoApp = 'Muerto';
          a.bajaTxt = `muerto según el registro de ASOCEBÚ (${hojaT}, fila ${idx})`;
          cambios.push('Estado: activo → muerto (figura MUERTO en ASOCEBÚ)');
        }
        regAso.cambios = cambios;
        for (const cm of cambios) cambiosTxt.push(`${ident(a)} · ${cm}`);
      }
    }
  }

  // --- animales como quedan en la app
  const animales: AnimalImportado[] = [];
  for (const a of A) {
    const lote = s(c(a.r, 'lote')).toUpperCase() || 'DESCONOCIDO';
    const estado = a.estadoApp || 'Activo';
    const aso = a.aso;
    const rgnU = a.rgn.toUpperCase().replaceAll(' ', '');
    let areteA = aso?.arete || (esAreteA(a.areteInv) ? a.areteInv : '') || (esAreteA(rgnU) ? rgnU : '');
    if (areteA && !areteA.endsWith('-A')) areteA = areteA.replace(/A$/, '-A');
    let num = aso?.registro || a.rgd || (!esAreteA(rgnU) ? a.rgn : '');
    let tipo: string;
    if (a.la) { tipo = 'L.A.'; num = a.la; }
    else if (num && num.toUpperCase().replaceAll(' ', '').includes('ASOCRALE')) tipo = 'Holstein (ASOCRALE)';
    else if (num) tipo = 'Tradicional';
    else tipo = 'Sin registro';
    let grado = '';
    if (a.razaApp === 'Girolando' && aso && /^GH\s*\d\/\d/.test(aso.prop)) grado = aso.prop.replaceAll('GH', '').trim();
    const fun: string[] = [];
    const adultaH = a.sexoApp === 'Hembra' && ['Nulípara', 'Primípara', 'Multípara'].includes(a.catApp);
    if (a.cat === 'DONANTE') fun.push('Donante');
    // La columna ESTADO ya no marca el ordeño (decisión del 24/10/2026): solo dice ACTIVO. El ordeño sale del lote LECHERIA
    // y se corrige a mano (lápiz).
    if (lote === 'LECHERIA') fun.push('Ordeño');
    if (lote.includes('RECEPTORAS')) fun.push('Receptora');
    if (a.cat === 'TORO') fun.push('Reproductor');
    if (a.cat === 'TORILLO' || lote.includes('BRUCELOSIS')) fun.push('Engorde');
    if (adultaH && !lote.includes('RECEPTORAS') && !lote.includes('BRUCELOSIS') && lote !== 'DESCONOCIDO') fun.push('Vientre');
    let prin: string;
    if (a.eid4) prin = 'arete del chip …' + a.eid4;
    else if (a.eid.length === 15) prin = 'chip ' + a.eid;
    else if (a.ternero) prin = 'ternero ' + a.terneroTxt;
    else if (a.lomo) prin = 'lomo ' + a.lomo;
    else prin = 'sin identificación';
    const padre = s(c(a.r, 'padre'));
    const padreCat = padre && toros.has(toroKey(padre)) ? nombreToro(toroKey(padre)) : padre;
    animales.push({
      fila: a.fila,
      identificacion: prin,
      eid: a.eid4 ? '' : a.eid,
      eid4: a.eid4,
      lomo: a.lomo,
      ternero: a.terneroTxt || aso?.ternero || '',
      raza: a.razaApp,
      mocho: a.raza === 'NELORE MOCHO',
      grado,
      sexo: a.sexoApp,
      categoria: a.catApp,
      funciones: fun,
      lote,
      estado,
      rgn: aso?.registro || (esAreteA(rgnU) ? '' : a.rgn),
      // el registro de ASOCEBÚ va tanto en RGN como en RGD (decisión del 14/10/2026); un RGD escrito en el
      // inventario no se pisa (si no coincide, ASOCEBÚ lo informa en sus cambios)
      rgd: a.rgd || aso?.registro || '',
      la: a.la,
      tipoRegistro: tipo,
      numRegistro: num,
      resultadoAsocebu: aso ? MAPA_RES[aso.estado] ?? '' : '',
      areteA,
      madreEid: eidNorm(a.madreEid),
      madreLid: lomoNorm(a.madreLomo),
      madre: a.madreTxt,
      donante: a.donanteTxt,
      padre: padreCat,
      estadoRepro: Object.hasOwn(REPRO, a.repro) ? REPRO[a.repro] : s(c(a.r, 'repro')),
      fechaServicio: a.servOk,
      partoProbable: a.fppOk,
      ultimoTrabajo: a.ult,
      nacimiento: fechaCelda(a, m.nacimiento),
      nota: a.nota,
      baja: a.bajaTxt,
      bajaFecha: a.bajaDe?.fechaIso ?? null,
      bajaFechaAprox: a.bajaDe?.aprox ?? false,
      bajaCausa: a.bajaDe?.causa ?? '',
      bajaDestino: destinoDeCausa(a.bajaDe?.causa ?? ''), bajaComprador: '', bajaPeso: null, bajaPrecio: null,
      pesoNacimiento: pesoNacer(c(a.r, 'pesoNac')), separadoMadre: false,
      carimbo: carimboCelda(c(a.r, 'carimbo'), fechaCelda(a, m.nacimiento)),
      alertas: [],
      origen: a.r,
    });
  }
  // --- animales que solo están en MUERTES-VENTAS (muertos, vendidos o descartados antes de este inventario)
  const bajasAgregadas: string[] = [];
  for (const d of soloBajas) {
    const rgU = d.rg.toUpperCase().replaceAll(' ', '');
    const areteA = esAreteA(rgU) ? rgU.replace(/-?A$/, '-A') : '';
    const reg = !areteA && rgU && rgU !== '0-000' && !/^0+(-0+)?$/.test(rgU) ? d.rg.trim() : '';
    const eid4 = /^\d{4}$/.test(d.eid) ? d.eid : '';
    const eid = d.eid.length === 15 ? d.eid : '';
    const razaU = d.raza.toUpperCase().trim();
    const raza = /^\d+$/.test(razaU) ? 'Pendiente' : (RAZAS[razaU === 'CRIOLLO' ? 'CRIOLLA' : razaU] ?? [titulo(razaU), ''])[0];
    const catU = d.cat.replace(/\s*-\s*REGISTRADA$/, '').replace('VACA', 'MULTIPARA').trim();
    const categoria = CAT[catU] ?? titulo(catU);
    const sexo = ['PRIMIPARA', 'MULTIPARA', 'NULIPARA', 'DONANTE'].includes(catU) ? 'Hembra' : catU === 'TORO' || catU === 'TORILLO' ? 'Macho' : '';
    const estado = TIPO_BAJA(d.tipo);
    // a veces el registro está repetido en la columna del ternero: no es un N.º de ternero
    const ternero = d.ternero && (regNorm(d.ternero) === regNorm(rgU) || /[A-Z]/.test(d.ternero)) ? '' : d.ternero;
    const identificacion = eid4 ? 'arete del chip …' + eid4 : eid ? 'chip ' + eid : ternero ? 'ternero ' + ternero : d.lomo ? 'lomo ' + d.lomo : reg ? 'registro ' + reg : areteA ? 'arete ' + areteA : 'sin identificación';
    animales.push({
      fila: -d.fila, identificacion, eid, eid4, lomo: d.lomo, ternero, raza, mocho: razaU === 'NELORE MOCHO', grado: '', sexo, categoria,
      funciones: [], lote: d.lote || 'DESCONOCIDO', estado,
      rgn: reg, rgd: reg, la: '', tipoRegistro: reg ? 'Tradicional' : 'Sin registro', numRegistro: reg, resultadoAsocebu: '', areteA,
      madreEid: '', madreLid: '', madre: '', donante: '', padre: '', estadoRepro: '', fechaServicio: null, partoProbable: null, ultimoTrabajo: null,
      nacimiento: null, nota: '',
      baja: `${d.tipo.toLowerCase() || 'baja'} · Causa ${d.causa.toLowerCase() || 'sin dato'} · Fecha ${d.fecha.toLowerCase() || 'sin dato'} (MUERTES-VENTAS fila ${d.fila})`,
      bajaFecha: d.fechaIso, bajaFechaAprox: d.aprox, bajaCausa: d.causa,
      bajaDestino: destinoDeCausa(d.causa), bajaComprador: '', bajaPeso: null, bajaPrecio: null,
      pesoNacimiento: null, separadoMadre: false,
      alertas: [], origen: [],
    });
    bajasAgregadas.push(`${identificacion}: ${estado.toLowerCase()} (MUERTES-VENTAS fila ${d.fila})`);
  }
  const ctx = contextoAlertas(animales, HOY);
  for (const x of animales) x.alertas = alertasDe(x, ctx);

  // --- catálogo de toros (más usados primero)
  const catalogo: ToroCatalogo[] = [...toros.entries()]
    .map(([clave, veces], orden) => ({ clave, veces, orden }))
    .sort((x, y) => y.veces - x.veces || x.orden - y.orden)
    .map(({ clave, veces }) => ({ clave, nombre: nombreToro(clave), escritoComo: [...(ejemplos.get(clave) ?? [])].sort(), veces }));

  // --- resumen y avisos
  const resumen: Resumen = {
    total: animales.length,
    porEstado: {}, porFuncion: {}, porRaza: {}, porLote: {},
    conChip: A.filter((a) => a.eid.length === 15).length,
    chipPerdido: A.filter((a) => a.eid4).length,
    sinChip: A.filter((a) => !a.eid).length,
    madres,
    toros: catalogo.length,
    asocebu: {
      filas: registros.length,
      conAnimal: registros.filter((x) => x.filaAnimal !== null).length,
      sinAnimal: registros.filter((x) => x.filaAnimal === null).length,
      cambios: cambiosTxt.length,
      porEstado: asoPorEstado,
    },
    fechasInvertidas,
    alertas: animales.filter((x) => x.alertas.length).length,
  };
  for (const x of animales) {
    contar(resumen.porEstado, x.estado);
    for (const f of x.funciones) contar(resumen.porFuncion, f);
    contar(resumen.porRaza, x.raza);
    contar(resumen.porLote, x.lote);
  }

  const ej = (l: string[]) => l.slice(0, 12);
  const repetidos = animales.filter((x) => x.alertas.some((t) => t.startsWith('N.º de ternero repetido')));
  const sinIdent = animales.filter((x) => x.identificacion === 'sin identificación');
  const paradero = animales.filter((x) => x.alertas.some((t) => t.startsWith('Paradero')));
  const atrasados = animales.filter((x) => x.alertas.includes('Parto atrasado'));
  const sinAnimal = registros.filter((x) => x.filaAnimal === null);
  const avisos: Aviso[] = [
    { clave: 'chip4', titulo: 'Chip perdido: se buscan por los 4 números del arete', explicacion: 'Perdieron el chip y conservan el arete con los últimos 4 números. Se buscan por esos 4 números.', n: resumen.chipPerdido, ejemplos: ej(animales.filter((x) => x.eid4).map((x) => x.identificacion)) },
    { clave: 'sinchip', titulo: 'Sin chip: se identifican por N.º de ternero o lomo', explicacion: 'La mayoría son destetes y torillos.', n: resumen.sinChip, ejemplos: [] },
    { clave: 'sinident', titulo: 'Sin ninguna identificación', explicacion: 'No tienen chip, lomo ni N.º de ternero: conviene revisarlos.', n: sinIdent.length, ejemplos: ej(sinIdent.map((x) => `fila ${x.fila}`)) },
    { clave: 'terrep', titulo: 'N.º de ternero repetido', explicacion: 'Error de registro en campo: se importan tal cual, con una alerta que sigue hasta corregir el número.', n: repetidos.length, ejemplos: ej(repetidos.map((x) => `ternero ${x.ternero} (fila ${x.fila})`)) },
    { clave: 'raza', titulo: 'Raza pendiente', explicacion: 'Raza vacía en el Excel: queda «Pendiente» hasta definirla.', n: resumen.porRaza['Pendiente'] ?? 0, ejemplos: [] },
    { clave: 'fechas', titulo: 'Fechas con día y mes al revés (corregidas)', explicacion: 'Excel las guardó invertidas; se intercambian el día y el mes. El parto probable no se toca.', n: fechasInvertidas, ejemplos: [] },
    { clave: 'paradero', titulo: 'Paradero por confirmar (lote DESCONOCIDO)', explicacion: 'Animales que no vienen hace mucho tiempo.', n: paradero.length, ejemplos: [] },
    { clave: 'parto', titulo: 'Parto atrasado', explicacion: 'Preñadas con la fecha probable de parto ya pasada.', n: atrasados.length, ejemplos: [] },
    { clave: 'madres', titulo: 'Crías sin madre enlazada', explicacion: 'Lomo repetido o error de registro: se ignora' + (madresAmbiguas ? ` (en ${madresAmbiguas} queda anotado el lomo)` : '') + '.', n: madres.sin, ejemplos: [] },
    { clave: 'chipmadre', titulo: 'Chip de la madre mal escrito', explicacion: 'Un número distinto del chip de una sola vaca (o su registro en la columna del lomo): se enlazó con esa vaca. Conviene corregirlo en tu Excel.', n: chipMadreMal.length, ejemplos: ej(chipMadreMal) },
    { clave: 'donmuerta', titulo: 'Madres donantes muertas', explicacion: 'La donante figura en MUERTES-VENTAS.', n: donantesMuertas.length, ejemplos: ej(donantesMuertas) },
    { clave: 'bajas', titulo: 'Bajas confirmadas', explicacion: 'Figuraban en MUERTES-VENTAS y seguían activos en el inventario.', n: bajasTxt.length, ejemplos: ej(bajasTxt) },
    { clave: 'bajasagregadas', titulo: 'Animales de MUERTES-VENTAS que no estaban en el inventario', explicacion: 'Entran a la app como muertos, vendidos o descartados, con la causa y la fecha de esa hoja, para conservar su historia. No cuentan en el hato.', n: bajasAgregadas.length, ejemplos: ej(bajasAgregadas) },
    { clave: 'asocambios', titulo: 'ASOCEBÚ manda: cambios aplicados', explicacion: 'Donde el inventario y ASOCEBÚ no coinciden, vale lo de ASOCEBÚ.', n: cambiosTxt.length, ejemplos: ej(cambiosTxt) },
    { clave: 'asosin', titulo: 'Terneros de ASOCEBÚ sin animal en el inventario', explicacion: 'Quedan en el registro de ASOCEBÚ sin animal enlazado.', n: sinAnimal.length, ejemplos: ej(sinAnimal.map((x) => `${x.hoja} ${x.ternero}${x.muerto ? ' (muerto)' : ''}`)) },
  ];

  return {
    hoy: HOY,
    animales,
    asocebu: registros,
    toros: catalogo,
    avisos: avisos.filter((x) => x.n > 0),
    resumen,
    encabezados: { grupos: G.map((v) => s(v)), titulos: H.map((v) => s(v)) },
    columnas: {
      filaTitulos: fT,
      mapa: m,
      inventario: describirColumnas(ws, fT, CAMPOS_INVENTARIO, m),
      bajas: mv ? describirColumnas(mv, 0, CAMPOS_BAJAS, mb) : [],
      asocebu: columnasAso,
    },
  };
}
