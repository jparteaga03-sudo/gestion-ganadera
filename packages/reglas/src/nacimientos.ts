// NACIMIENTOS: reglas puras del parto. Qué se revisa al registrarlo (como el prototipo: N.º de ternero, peso entre 10 y
// 70 kg y sexo en cada cría viva), cómo queda la madre (vacía, con un parto más: Nulípara → Primípara → Multípara),
// qué se propone del último servicio (padre, método, donante en FIV), si las crías quedan al pie (nunca en lechería),
// los partos esperados y los resúmenes (nacidos por mes, peso al nacer por raza y sexo).
import type { Familia } from './familia.ts';
import { esLoteLecheria } from './familia.ts';
import type { Fecha } from './texto.ts';
import { diasEntre, sumarDias } from './texto.ts';
import { cuadraConParto } from './revisionRepro.ts';
import { DIAS_GESTACION, DIAS_GESTACION_TE } from './gestacion.ts';

export const TIPOS_PARTO = ['Normal', 'Asistido (distócico)', 'Cesárea', 'Aborto', 'Mortinato', 'Mellizos'];
/** Sin cría que nazca viva por definición. */
export const PARTO_SIN_VIVAS = new Set(['Aborto', 'Mortinato']);

export interface CriaParto {
  /** Animal creado en la app (vacío si no se le dio número: por ejemplo un aborto). */
  animalId: string;
  ternero: string;
  eid: string;
  sexo: string;
  peso: number | null;
  viva: boolean;
  raza: string;
}

export interface Parto {
  id: string;
  madreId: string;
  fecha: Fecha;
  tipo: string;
  crias: CriaParto[];
  alPie: boolean;
  separado: boolean;
  padre: string;
  metodo: string;
  donante: string;
  nota: string;
  /** Categoría de la madre antes y después de este parto (para volver atrás si se anula). */
  categoriaAntes?: string;
  categoriaDespues?: string;
}

export interface CriaForm {
  ternero: string;
  eid: string;
  sexo: string;
  peso: string;
  viva: boolean;
  raza: string;
  /** 27/11/2026: si se separa de la madre, la tropa a la que va esta cría. */
  lote?: string;
}

/**
 * 27/11/2026: si la cría se separa de la madre hay que decir a qué tropa va cada una (la madre y cada cría viva que nace
 * en ANIMALES, con N.º de ternero o chip). Devuelve lo que falta.
 */
export function revisarTropasSeparadas(separado: boolean, loteMadre: string, crias: CriaForm[]): string[] {
  if (!separado) return [];
  const errs: string[] = [];
  if (!loteMadre.trim()) errs.push('Elige la tropa a la que va la madre.');
  crias.forEach((c, i) => {
    if (!c.viva || (!c.ternero.trim() && !c.eid.trim())) return;
    if (!(c.lote ?? '').trim()) errs.push(`Elige la tropa a la que va ${crias.length > 1 ? `la cría ${i + 1}` : 'la cría'}.`);
  });
  return errs;
}

/** Peso escrito «32,5» → 32,5; vacío → null; mal escrito → NaN. */
export function leerPeso(t: string): number | null {
  const x = t.trim().replace(/\s*kg$/i, '').replace(',', '.');
  if (!x) return null;
  const n = Number(x);
  return Number.isFinite(n) ? Math.round(n * 10) / 10 : NaN;
}

/** Errores del formulario de parto (vacío = se puede guardar). `existentes` = N.º de ternero y chips ya usados. */
export function revisarParto(tipo: string, crias: CriaForm[], existentes: { terneros: Set<string>; chips: Set<string> }): string[] {
  const errs: string[] = [];
  if (!tipo) errs.push('Elige el tipo de parto.');
  if (!crias.length && tipo !== 'Aborto') errs.push('Agrega al menos una cría.');
  const usados = new Set<string>();
  crias.forEach((c, i) => {
    const et = crias.length > 1 ? `Cría ${i + 1}: ` : '';
    const tn = c.ternero.trim().toUpperCase();
    const peso = leerPeso(c.peso);
    if (c.viva) {
      if (!tn) errs.push(et + 'escribe el número de ternero.');
      if (peso === null || Number.isNaN(peso) || peso < 10 || peso > 70) errs.push(et + 'escribe el peso al nacer en kilos (entre 10 y 70).');
      if (!c.sexo) errs.push(et + 'elige el sexo de la cría.');
      // 01/12/2026: la raza no se asume: si no salió del padre y la madre genética, se elige
      if (!c.raza || c.raza === 'Pendiente' || c.raza === 'Por definir') errs.push(et + 'elige la raza de la cría (sale de la raza del padre y de la madre genética).');
    } else if (peso !== null && (Number.isNaN(peso) || peso < 3 || peso > 70)) {
      errs.push(et + 'el peso debe estar entre 3 y 70 kilos, o déjalo vacío.');
    }
    if (tn) {
      if (usados.has(tn) || existentes.terneros.has(tn)) errs.push(`${et}el número de ternero ${tn} ya existe.`);
      usados.add(tn);
    }
    const eid = c.eid.replace(/\s/g, '');
    if (eid) {
      if (!/^\d{15}$/.test(eid)) errs.push(et + 'el chip debe tener 15 números (o déjalo vacío).');
      else if (existentes.chips.has(eid)) errs.push(`${et}el chip ${eid} ya es de otro animal.`);
    }
  });
  return errs;
}

/**
 * Categoría de la madre después de parir (de ahora en adelante; las categorías ya cargadas no se recalculan):
 * nunca parió = Nulípara, un parto = Primípara, varios = Multípara. Un aborto no suma un parto. `partos` = cuántos
 * partos tiene contando este (numeroPartos); si se sabe, manda cuando dice más que el paso de categoría.
 */
export function categoriaTrasParto(categoria: string, tipo: string, partos?: number): string {
  if (tipo === 'Aborto') return categoria;
  if (categoria === 'Primípara' || categoria === 'Multípara') return 'Multípara';
  if (!SIN_PARIR.has(categoria)) return categoria; // Toro, Torillo: no se toca
  return partos !== undefined && partos >= 2 ? 'Multípara' : 'Primípara';
}
/** Categorías de hembra que todavía no parió. */
const SIN_PARIR = new Set(['Nulípara', 'Por definir', '', 'Lactante', 'Destete']);

/** Días mínimos entre dos partos distintos (dos fechas más cercanas son el mismo parto: mellizos o el mismo registrado dos veces). */
const MISMO_PARTO_DIAS = 200;

/**
 * Número de partos de una vaca: los nacimientos de sus hijos paridos (madre o receptora; mellizos = un parto) y los
 * partos registrados en la app (sin abortos), sin contar dos veces el mismo parto. Un hijo sin fecha de nacimiento
 * cuenta como un parto aparte.
 */
export function numeroPartos(fechasHijos: (Fecha | null)[], partos: { fecha: Fecha; tipo: string }[] = []): number {
  const fechas = [...fechasHijos.filter((f): f is Fecha => !!f), ...partos.filter((p) => p.tipo !== 'Aborto').map((p) => p.fecha)].sort();
  let n = fechasHijos.filter((f) => !f).length;
  let ultima: Fecha | null = null;
  for (const f of fechas) {
    if (!ultima || diasEntre(ultima, f) >= MISMO_PARTO_DIAS) n++;
    ultima = f;
  }
  return n;
}

/** Partos de una vaca con lo que sabe la app: sus hijos paridos (del Excel o nacidos en la app) y sus partos registrados. */
export function partosDeVaca(vaca: { id: string }, familia: Familia, porId: Map<string, { nacimiento: Fecha | null }>, partos: { madreId: string; fecha: Fecha; tipo: string }[] = []): number {
  const hijos = (familia.hijosParidos.get(vaca.id) ?? []).map((id) => porId.get(id)?.nacimiento ?? null);
  return numeroPartos(hijos, partos.filter((p) => p.madreId === vaca.id));
}

/** ¿Las crías quedan al pie? En la tropa de lechería nunca (la madre se ordeña). */
export function quedaAlPie(loteMadre: string, eleccion: boolean): boolean {
  return esLoteLecheria(loteMadre) ? false : eleccion;
}

export interface ServicioMadre {
  tipo: string;
  fecha: string | null;
  toro: string;
  donante: string;
  /** Raza esperada de la cría (columna RAZA ESPERADA o el acasalamiento). */
  razaEsperada?: string;
}

/** Lo que se propone del último servicio antes del parto: padre, método (IA, TE o FIV), donante y raza esperada. */
export function propuestaDelServicio(servicios: ServicioMadre[], fechaParto: Fecha): { padre: string; metodo: string; donante: string; fecha: string | null; raza?: string; noRegistrado?: boolean } {
  const antes = servicios.filter((s) => s.fecha && s.fecha <= fechaParto && (s.tipo === 'inseminacion' || s.tipo === 'transferencia' || s.tipo === 'monta'))
    .sort((a, b) => (a.fecha ?? '').localeCompare(b.fecha ?? ''));
  // v0.9.22: el servicio que cuadra con la gestación (IA 265–310 días, TE 250–305); si hay servicios pero ninguno cuadra,
  // fue un servicio no registrado (un toro que se escapó): monta natural, padre desconocido
  const s = antes.filter((x) => cuadraConParto(x.tipo, x.fecha!, fechaParto)).pop();
  if (!s) return antes.length ? { padre: '', metodo: 'MN', donante: '', fecha: null, noRegistrado: true } : { padre: '', metodo: '', donante: '', fecha: null };
  const metodo = s.tipo === 'transferencia' ? (s.donante ? 'FIV' : 'TE') : s.tipo === 'monta' ? 'MN' : 'IA';
  return { padre: s.toro, metodo, donante: s.donante, fecha: s.fecha, raza: s.razaEsperada || '' };
}

export interface MadreEsperada {
  id: string;
  partoProbable: Fecha | null;
  fechaServicio: Fecha | null;
  estado: string;
  sexo: string;
  estadoRepro: string;
}

/** Partos esperados desde `desde` hasta `dias` días después (también los atrasados hasta 30 días). */
export function partosEsperados<T extends MadreEsperada>(animales: T[], hoy: Fecha, dias: number): { a: T; fecha: Fecha; faltan: number }[] {
  const hasta = sumarDias(hoy, dias);
  const desde = sumarDias(hoy, -30);
  const r: { a: T; fecha: Fecha; faltan: number }[] = [];
  for (const a of animales) {
    if (a.estado !== 'Activo' || a.sexo === 'Macho') continue;
    const f = a.partoProbable ?? (a.fechaServicio && /preñ/i.test(a.estadoRepro) ? sumarDias(a.fechaServicio, /FIV|\bTE\b/i.test(a.estadoRepro) ? DIAS_GESTACION_TE : DIAS_GESTACION) : null);
    if (!f || f < desde || f > hasta) continue;
    r.push({ a, fecha: f, faltan: diasEntre(hoy, f) });
  }
  return r.sort((x, y) => x.fecha.localeCompare(y.fecha));
}

/** Nacidos por mes (aaaa-mm), con vivas y muertas. */
export function nacidosPorMes(partos: Parto[]): { mes: string; partos: number; vivas: number; muertas: number }[] {
  const m = new Map<string, { partos: number; vivas: number; muertas: number }>();
  for (const p of partos) {
    const k = p.fecha.slice(0, 7);
    const x = m.get(k) ?? { partos: 0, vivas: 0, muertas: 0 };
    x.partos++;
    for (const c of p.crias) if (c.viva) x.vivas++; else x.muertas++;
    m.set(k, x);
  }
  return [...m.entries()].sort((a, b) => b[0].localeCompare(a[0])).map(([mes, x]) => ({ mes, ...x }));
}

/** Peso al nacer promedio por raza y sexo (de todos los animales con peso al nacer). */
export function pesoNacerPorRazaSexo(animales: { raza: string; sexo: string; pesoNacimiento?: number | null }[]): { raza: string; sexo: string; n: number; promedio: number; min: number; max: number }[] {
  const m = new Map<string, number[]>();
  for (const a of animales) {
    if (a.pesoNacimiento === null || a.pesoNacimiento === undefined) continue;
    const k = `${a.raza || 'Sin raza'}|${a.sexo || 'Sin sexo'}`;
    m.set(k, [...(m.get(k) ?? []), a.pesoNacimiento]);
  }
  return [...m.entries()].map(([k, l]) => {
    const [raza, sexo] = k.split('|');
    return { raza, sexo, n: l.length, promedio: Math.round((l.reduce((x, y) => x + y, 0) / l.length) * 10) / 10, min: Math.min(...l), max: Math.max(...l) };
  }).sort((a, b) => a.raza.localeCompare(b.raza) || a.sexo.localeCompare(b.sexo));
}

// ---------------------------------------------------------------- partos pendientes y planilla para el potrero (v0.9)

export interface ServicioPendiente {
  tipo: string;
  fecha: string | null;
  toro: string;
  donante: string;
  programa: string;
  titulo: string;
  razaEsperada: string;
}

export interface MadrePendiente extends MadreEsperada {
  raza: string;
  rgn: string;
  rgd: string;
  la: string;
  areteA: string;
}

export interface PartoPendiente<T> {
  a: T;
  /** Fecha probable de parto (null = preñada sin fecha de servicio: hay que revisarla). */
  fecha: Fecha | null;
  faltan: number | null;
  servicio: ServicioPendiente | null;
  /** IATF, IA, FIV, TE, MN o vacío. */
  metodo: string;
  trabajo: string;
  toro: string;
  razaEsperada: string;
  registroMadre: string;
}

/** Tipo de registro de la madre para filtrar: RGD, L.A., RGN, Arete ASOCEBÚ, ASOCRALE o Sin registro. */
export function tipoRegistroMadre(a: Pick<MadrePendiente, 'rgn' | 'rgd' | 'la' | 'areteA'>): string {
  const asocrale = (x: string) => x.toUpperCase().replace(/\s/g, '').includes('ASOCRALE');
  if (a.la) return 'L.A.';
  if (a.rgd) return asocrale(a.rgd) ? 'ASOCRALE' : 'RGD';
  if (a.rgn) return asocrale(a.rgn) ? 'ASOCRALE' : 'RGN';
  if (a.areteA) return 'Arete ASOCEBÚ';
  return 'Sin registro';
}

/** Método del servicio: transferencia con donante = FIV; sin donante = TE; inseminación de un protocolo IATF = IATF. */
export function metodoServicio(s: Pick<ServicioPendiente, 'tipo' | 'donante' | 'programa' | 'titulo'>): string {
  if (s.tipo === 'transferencia') return s.donante ? 'FIV' : 'TE';
  if (s.tipo === 'monta') return 'MN';
  if (s.tipo === 'inseminacion') return /IATF/i.test(s.programa + ' ' + s.titulo) ? 'IATF' : 'IA';
  return '';
}

/**
 * Todas las preñadas activas (y las que tienen fecha probable de parto hace menos de 60 días sin parto registrado), con
 * el servicio que las preñó (el último antes de la fecha probable − 250 días, o el último), su método, trabajo, toro y
 * raza esperada. Las preñadas sin fecha quedan con `fecha` null para revisarlas. `ultimoParto`: las que ya parieron
 * esa preñez (parto registrado desde 100 días antes de la fecha probable) no aparecen.
 */
export function partosPendientes<T extends MadrePendiente>(animales: T[], servicios: Map<string, ServicioPendiente[]>, hoy: Fecha, ultimoParto: Map<string, Fecha> = new Map()): PartoPendiente<T>[] {
  const r: PartoPendiente<T>[] = [];
  for (const a of animales) {
    if (a.estado !== 'Activo' || a.sexo === 'Macho') continue;
    const prenada = /preñ/i.test(a.estadoRepro);
    // 23/11/2026: solo las preñadas (la app ya muestra Vacía a la que parió, abortó o perdió la preñez): antes también
    // entraban las vacías con un parto probable viejo, y una vaca que ya había parido seguía «pendiente»
    if (!prenada) continue;
    const fecha = a.partoProbable ?? (a.fechaServicio ? sumarDias(a.fechaServicio, /FIV|\bTE\b/i.test(a.estadoRepro) ? DIAS_GESTACION_TE : DIAS_GESTACION) : null);
    const up = ultimoParto.get(a.id);
    if (up && fecha && up >= sumarDias(fecha, -100)) continue; // ya parió esta preñez
    const sv = (servicios.get(a.id) ?? []).filter((s) => s.fecha && (s.tipo === 'inseminacion' || s.tipo === 'transferencia' || s.tipo === 'monta'))
      .sort((x, y) => x.fecha!.localeCompare(y.fecha!));
    const corte = fecha ? sumarDias(fecha, -250) : null;
    const s = (corte ? sv.filter((x) => x.fecha! <= corte) : sv).pop() ?? sv[sv.length - 1] ?? null;
    r.push({
      a, fecha, faltan: fecha ? diasEntre(hoy, fecha) : null, servicio: s,
      metodo: s ? metodoServicio(s) : '', trabajo: s?.programa ?? '', toro: s?.toro ?? '',
      razaEsperada: s?.razaEsperada || a.raza || 'Pendiente', registroMadre: tipoRegistroMadre(a),
    });
  }
  return r.sort((x, y) => (x.fecha ?? '9999').localeCompare(y.fecha ?? '9999'));
}

export interface FiltroPendientes {
  /** Días desde hoy (15, 30, 60, 90, 120); null = sin límite. */
  dias: number | null;
  desde: Fecha | null;
  hasta: Fecha | null;
  /** Incluir las atrasadas (fecha ya pasada) y las sin fecha. */
  atrasadas: boolean;
  sinFecha: boolean;
  trabajos: string[];
  metodos: string[];
  razas: string[];
  toros: string[];
  registros: string[];
}

export const FILTRO_PENDIENTES_VACIO: FiltroPendientes = { dias: null, desde: null, hasta: null, atrasadas: true, sinFecha: true, trabajos: [], metodos: [], razas: [], toros: [], registros: [] };

/** Aplica todos los filtros juntos (cada lista vacía = no filtra; «(sin dato)» filtra los vacíos). */
export function filtrarPendientes<R extends PartoPendiente<unknown>>(l: R[], f: FiltroPendientes, hoy: Fecha): R[] {
  const en = (sel: string[], v: string) => !sel.length || sel.includes(v || SIN_DATO);
  return l.filter((x) => {
    if (!x.fecha) { if (!f.sinFecha) return false; }
    else {
      if (x.fecha < hoy && !f.atrasadas) return false;
      if (f.dias !== null && x.fecha > sumarDias(hoy, f.dias)) return false;
      if (f.desde && x.fecha < f.desde) return false;
      if (f.hasta && x.fecha > f.hasta) return false;
    }
    return en(f.trabajos, x.trabajo) && en(f.metodos, x.metodo) && en(f.razas, x.razaEsperada) && en(f.toros, x.toro) && en(f.registros, x.registroMadre);
  });
}

export const SIN_DATO = '(sin dato)';

/** Opciones de una lista desplegable con su cantidad («(sin dato)» para los vacíos). */
export function opcionesDe<R extends PartoPendiente<unknown>>(l: R[], campo: (x: R) => string): [string, number][] {
  const m = new Map<string, number>();
  for (const x of l) { const k = campo(x) || SIN_DATO; m.set(k, (m.get(k) ?? 0) + 1); }
  return [...m.entries()].sort((a, b) => (a[0] === SIN_DATO ? 1 : b[0] === SIN_DATO ? -1 : a[0].localeCompare(b[0], 'es')));
}

/** Lo que va en la columna «Tipo de cría» de la planilla: FIV e IATF llevan identificaciones distintas. */
export const tipoCria = (metodo: string) => (metodo === 'FIV' ? 'FIV (ternero de receptora)' : metodo === 'TE' ? 'TE' : metodo === 'IATF' ? 'IATF' : metodo === 'IA' ? 'IA' : metodo === 'MN' ? 'Monta natural' : 'Sin servicio anotado');

/** Un hijo que ya tiene la vaca (para avisar de una madre repetida). */
export interface HijoAnotado { id: string; texto: string; fecha: Fecha }

/** 11 meses: una vaca no pare dos veces en menos (pedido del 25/11/2026). */
export const DIAS_ENTRE_PARTOS = 335;

/**
 * Los hijos de la vaca nacidos a menos de 11 meses de `ref` (la fecha del parto que se registra, o hoy): si se elige esa
 * vaca como madre, uno de los dos terneros tiene mal la madre (o el parto ya está anotado).
 */
export function hijosRecientes(hijos: HijoAnotado[], ref: Fecha, dias = DIAS_ENTRE_PARTOS): (HijoAnotado & { dias: number })[] {
  const vistos = new Set<string>();
  const out: (HijoAnotado & { dias: number })[] = [];
  for (const h of [...hijos].sort((a, b) => b.fecha.localeCompare(a.fecha))) {
    if (vistos.has(h.id)) continue;
    vistos.add(h.id);
    const d = Math.abs(diasEntre(h.fecha, ref));
    if (d < dias) out.push({ ...h, dias: d });
  }
  return out;
}
