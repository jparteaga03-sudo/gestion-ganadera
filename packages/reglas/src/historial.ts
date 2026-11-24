// Historial reproductivo que ya está en el Excel de la cabaña: programas de IATF, FIV con su acasalamiento,
// pre-servicios, controles, diagnósticos y ecografías. Cada celda se convierte en un evento de la hoja de vida
// del animal. Los bloques y las columnas se reconocen por su título (nunca por su posición).
import type { Celda, Fecha } from './texto.ts';
import { capitalizar, diasEntre, esFechaCelda, fechaDe, fechaDeTitulo, fmt, partes, regNorm, s, sumarDias, toDate } from './texto.ts';
import { letraColumna, normTitulo } from './columnas.ts';
import { toroKey } from './importador.ts';

export type TipoEvento =
  | 'preservicio' | 'protocolo' | 'inseminacion' | 'transferencia' | 'diagnostico' | 'control' | 'punto_partida' | 'aspiracion' | 'recomendacion';
export type TipoPrograma = 'IATF' | 'FIV' | 'Pre-servicio' | 'Control' | 'Diagnóstico' | 'Ecografía' | 'Aspiración';

export interface EventoExcel {
  /** Clave del animal (la que se pasó en AnimalHistorial). */
  animal: string;
  fecha: Fecha | null;
  /** La fecha no estaba en el Excel: se calculó (por ejemplo, diagnóstico = inseminación + 35 días). */
  fechaAprox: boolean;
  tipo: TipoEvento;
  /** Texto corto para la hoja de vida. */
  titulo: string;
  resultado: string;
  toro: string;
  donante: string;
  /** Clave del animal donante, si se encontró por su registro. */
  donanteAnimal: string;
  sexoFeto: string;
  programa: string;
  detalle: string;
  /** De qué grupo y columna del Excel salió. */
  origen: string;
  /** Índice (en la lista de eventos) del servicio al que corresponde este diagnóstico. */
  vieneDe: number | null;
  /** Números del evento (ovocitos de una aspiración) y la empresa, si se anotó. */
  datos?: Record<string, number | string>;
  empresa?: string;
}

export interface ResumenPrograma {
  nombre: string;
  tipo: TipoPrograma;
  /** Título del grupo tal como está en el Excel. */
  descripcion: string;
  desde: Fecha | null;
  hasta: Fecha | null;
  animales: number;
  /** Inseminadas o transferidas. */
  servidas: number;
  prenadas: number;
  vacias: number;
  sinDiagnostico: number;
  porToro: { nombre: string; servidas: number; prenadas: number }[];
  porDonante: { nombre: string; servidas: number; prenadas: number }[];
  sexos: { hembra: number; macho: number };
  /** Columnas del Excel que se usaron («AU · Inseminacion19/03/26»). */
  columnas: string[];
  /** Asistencia de cada día del protocolo, en orden (pre-servicios, Día 0, Día 8, inseminación o transferencia). */
  asistencia: DiaAsistencia[];
  /** Animales que solo vinieron sin aplicar o refugadas (ASISTENCIA o REFUGO): no cuentan en «animales». */
  sinAplicar: number;
  /** Vacío si terminó; si no, en qué etapa está («Pre-servicio: todavía no llegó al Día 0»). */
  enCurso: string;
  /** Refugo del Día 0 (IATF y FIV) y de la transferencia (FIV); null si el Excel no tiene ese día. */
  refugo: { dia0: Refugo | null; transferencia: Refugo | null };
  /** Aspiración: ovocitos aspirados y viables de todas las donantes. */
  ovocitos: { aspirados: number; viables: number } | null;
}

/** Vacas que vinieron ese día y no entraron (ASISTENCIA o REFUGO en la columna de ese día). */
export interface Refugo {
  fecha: Fecha | null;
  refugadas: number;
  /** Todas las que vinieron ese día (trabajadas + refugadas). */
  vinieron: number;
}

/** Cómo quedó cada animal en un día de trabajo del protocolo. */
export interface DiaAsistencia {
  /** «Pre-servicio día 1», «Día 0», «Día 8», «Inseminación», «Transferencia». */
  etiqueta: string;
  fecha: Fecha | null;
  /** ✔ en el Excel (o inseminada / transferida ese día). */
  trabajadas: number;
  /** ASISTENCIA: vino, pero no aplicaba al trabajo. */
  sinAplicar: number;
  /** REFUGO o REFUGADA escrito en el Excel. */
  refugadas: number;
  /** FALTÓ o PENDIENTE en el Excel: era del trabajo y no asistió. */
  noAsistieron: number;
  /** «SE PASÓ»: era del trabajo y vino, pero se escapó de la manga sin trabajarse. */
  sePaso: number;
}

/** Cómo anota el Excel la asistencia a cada día de trabajo de un protocolo. */
export const TRABAJADA = 'Trabajada';
export const SIN_APLICAR = 'Vino sin aplicar';
/** FALTÓ o PENDIENTE en el Excel (decisión del 15/10/2026: se muestra siempre como «No asistió»). */
export const NO_ASISTIO = 'No asistió';
/** Como lo guardaron las versiones 0.3.1 y 0.3.2 (se leen como «No asistió»). */
export const FALTO = 'Faltó';
export const PENDIENTE = 'Pendiente';
export const SE_PASO = 'Se pasó';
export const REFUGADA = 'Refugada';
const ASISTENCIAS = new Set([TRABAJADA, SIN_APLICAR, REFUGADA, NO_ASISTIO, FALTO, PENDIENTE, SE_PASO]);
const NO_TRABAJADA = new Set([SIN_APLICAR, REFUGADA, NO_ASISTIO, FALTO, PENDIENTE, SE_PASO]);
/** ¿Era del trabajo y no asistió? (también lo guardado antes como «Faltó» o «Pendiente»). */
export const noAsistio = (r: string) => r === NO_ASISTIO || r === FALTO || r === PENDIENTE;
/** Resultado para mostrar: lo guardado antes como «Faltó» o «Pendiente» se ve como «No asistió». */
export const textoResultado = (r: string) => (noAsistio(r) ? NO_ASISTIO : r);

export interface ColumnaSinUsar {
  columna: string;
  grupo: string;
  titulo: string;
  n: number;
}

export interface ResultadoHistorial {
  eventos: EventoExcel[];
  programas: ResumenPrograma[];
  /** Columnas dentro de un bloque de reproducción que no se entendieron (tienen datos). */
  sinUsar: ColumnaSinUsar[];
  /** Valores que no se entendieron (no se guardan como resultado). */
  valoresRaros: { columna: string; valor: string; n: number }[];
  puntosDePartida: number;
}

export interface AnimalHistorial {
  clave: string;
  origen: Celda[];
  estado: string;
  estadoRepro: string;
  fechaServicio: Fecha | null;
  partoProbable: Fecha | null;
  rgn: string;
  rgd: string;
  la: string;
}

export interface OpcionesHistorial {
  /** Día de la importación (aaaa-mm-dd). */
  hoy: Fecha;
  /** Primera columna de trabajos (la que sigue a ESTADO REPRODUCTIVO). */
  inicio: number;
  /** Catálogo de toros: clave → nombre. */
  toros?: Record<string, string>;
}

type Bloque = 'IATF' | 'FIV' | 'ACASALAMIENTO' | 'CONTROL' | 'DIAGNOSTICO' | 'PRESERVICIO' | 'ECOGRAFIA' | '';

interface Col {
  i: number;
  titulo: string;
  rol: string;
  fecha: Fecha | null;
}

/** Un grupo dentro de un protocolo IATF hecho en varias fechas («DIA 0 19/10/26 GRUPO 1 (ROJO)», su calificación,
 *  su Día 8 y su inseminación). Un protocolo de una sola fecha tiene un solo subgrupo. */
interface SubGrupo {
  etiqueta: string;
  dia0?: Col;
  calif?: Col;
  dia8?: Col;
  ia?: Col;
}

interface Blq {
  tipo: Bloque;
  grupo: string;
  nombre: string;
  anio: number | null;
  cols: Col[];
  fiv: Blq | null;
  subs: SubGrupo[];
}

const compacto = (v: Celda) => normTitulo(v).replace(/ /g, '');

const MESES = ['ENERO', 'FEBRERO', 'MARZO', 'ABRIL', 'MAYO', 'JUNIO', 'JULIO', 'AGOSTO', 'SEPTIEMBRE', 'OCTUBRE', 'NOVIEMBRE', 'DICIEMBRE'];

function tipoBloque(g: string): Bloque {
  const c = compacto(g);
  if (c.startsWith('IATF')) return 'IATF';
  if (c.startsWith('FIV')) return 'FIV';
  if (c.includes('ACASALAMIENTO')) return 'ACASALAMIENTO';
  if (c.includes('CONTROLREPRODUCTIVO')) return 'CONTROL';
  if (c.startsWith('PRESERVICIO')) return 'PRESERVICIO';
  if (c.startsWith('DIAGNOSTICOREPRODUCTIVO')) return 'DIAGNOSTICO';
  if (c.includes('ECOGRAFIA')) return 'ECOGRAFIA';
  return '';
}

function rolColumna(tipo: Bloque, t: string): string {
  if (!t || /^COLUMN\d*$/.test(t)) return 'vacia';
  // vacunas y otros productos que quedaron dentro de un grupo de reproducción: van en Sanidad
  if (!t.includes('PRESERV') && /VACUN|RABIA|IVERMEC|DESPARAS|VITAMIN|VITYMIN|ADAPTADOR/.test(t)) return 'otro';
  switch (tipo) {
    case 'IATF':
      if (t.includes('PRESERV')) return 'preservicio';
      // columnas de la IATF N.º 8 en adelante: toro asignado, calificación del Día 0, resultado final y motivo
      if (t.startsWith('TORO')) return 'toroAsignado';
      if (t.startsWith('RESULTADO')) return 'resultadoFinal';
      if (/MOTIVO|OBSERV/.test(t)) return 'motivo';
      if (/CALIFIC|EVALUACION/.test(t)) return 'calificacion';
      // el peso y la condición del Día 0 los lee PESAJES
      if (t === 'PESO' || t === 'CC' || t.startsWith('CONDICIONCORPORAL')) return 'otro';
      if (t.includes('INSEMINA')) return 'inseminacion';
      if (/CONF|PRENEZ|DIAGN/.test(t)) return 'diagnostico';
      if (/DIA(2|8)|RETIRO/.test(t)) return 'dia8';
      if (/INICIO|PROT|DIA(0|1)/.test(t)) return 'dia0';
      return '';
    case 'FIV':
      if (/TRANSF|TRASNF|TRANF/.test(t)) return 'transferencia';
      if (/CONF|PRENEZ|DIAGN/.test(t)) return 'diagnostico';
      if (t.includes('SEX')) return 'sexo';
      if (t.includes('PRESERV')) return 'preservicio';
      if (t.startsWith('FIV')) return 'fiv';
      // protocolo de las receptoras (si el Excel lo trae): Día 0 y Día 8
      if (/DIA(8|9)|RETIRO/.test(t)) return 'dia8';
      if (/INICIO|PROT|DIA0|IMPLANT/.test(t)) return 'dia0';
      return '';
    case 'ACASALAMIENTO':
      if (t.includes('DONANTE') || t.includes('MADRE')) return 'donante';
      if (t.startsWith('TORO')) return 'toro';
      return '';
    case 'CONTROL':
      if (t.includes('PREVIO')) return 'previo';
      if (/EST|REPR|RESULT|DIAGN/.test(t)) return 'control';
      return '';
    case 'DIAGNOSTICO':
      if (t.includes('OBSERV')) return 'observacion';
      return 'diagnostico';
    case 'PRESERVICIO':
      if (t.includes('PRESERV')) return 'preservicio';
      if (t.includes('DIAGN')) return 'diagnostico';
      return '';
    case 'ECOGRAFIA':
      if (t.startsWith('FECHA')) return 'fechaTrabajo';
      if (t.includes('ECOGRAFIA')) return 'ecografia';
      return 'otro';
    default:
      return 'otro';
  }
}

/** «IATFNo.4(2026)» → «IATF N.º 4 (2026)»; «FIVNo.62026» → «FIV N.º 6 (2026)». */
function nombreBloque(tipo: Bloque, grupo: string, anio: number | null): string {
  const t = grupo.replace(/\s+/g, ' ').trim();
  if (tipo === 'IATF' || tipo === 'FIV') {
    const m = /N\s*[°ºo]?\s*\.?\s*(\d+)/i.exec(t);
    let num = m ? m[1] : '';
    const y = /(20\d\d)/.exec(t)?.[1] ?? '';
    if (y && num.length > 4 && num.endsWith(y)) num = num.slice(0, -4);
    const resto = /\s-\s(.+)$/.exec(t)?.[1] ?? '';
    const base = num ? `${tipo} N.º ${num}` : t;
    return base + (y ? ` (${y})` : anio && !resto ? ` (${anio})` : '') + (resto ? ` · ${resto}` : '');
  }
  if (tipo === 'CONTROL') {
    const mes = MESES.find((x) => compacto(t).includes(x));
    const y = /(20\d\d)/.exec(t)?.[1] ?? '';
    return mes ? `Control reproductivo · ${mes.toLowerCase()} ${y}`.trim() : capitalizar(t);
  }
  if (tipo === 'ECOGRAFIA') return 'Ecografía del trabajo general del hato';
  if (tipo === 'DIAGNOSTICO') return 'Diagnóstico reproductivo';
  if (tipo === 'PRESERVICIO') return 'Pre-servicio';
  return capitalizar(t);
}

/** Fecha escrita en el título; si no trae año, se toma el del bloque (o el de hoy, sin pasarse al futuro). */
function fechaTitulo(t: string, anio: number | null, hoy: Fecha): Fecha | null {
  const f = fechaDeTitulo(t);
  if (f) return f;
  const m = /(\d{1,2})\/(\d{1,2})(?!\/?\d)/.exec(t);
  if (!m) return null;
  const y = anio ?? Number(hoy.slice(0, 4));
  let d = fechaDe(y, Number(m[2]), Number(m[1]));
  if (d && anio === null && d > hoy) d = fechaDe(y - 1, Number(m[2]), Number(m[1]));
  return d;
}

/** Primer día del mes escrito en el grupo («CONTROL REPRODUCTIVO SEPTIEMBRE 2026» → 2026-09-01). */
function mesDeGrupo(g: string): Fecha | null {
  const c = compacto(g);
  const k = MESES.findIndex((x) => c.includes(x));
  const y = /(20\d\d)/.exec(g)?.[1];
  return k >= 0 && y ? fechaDe(Number(y), k + 1, 1) : null;
}

/**
 * Asistencia a un día de trabajo: ✔ = trabajada; ASISTENCIA = vino, pero no aplicaba al trabajo (en el Día 0 y en
 * la transferencia es refugo); REFUGO = refugada; FALTÓ o PENDIENTE = era del trabajo y no asistió; SE PASÓ = era del
 * trabajo y vino, pero se escapó de la manga sin trabajarse.
 */
function asistencia(v: Celda): { r: string; raro: boolean } {
  const raw = s(v);
  if (!raw) return { r: '', raro: false };
  const c = compacto(v);
  if (raw === '✔' || raw === '✓' || /^(SI|TRUE|VERDADERO|X)$/.test(c)) return { r: TRABAJADA, raro: false };
  if (/^(ASISTENCIA|ASISTIO)$/.test(c)) return { r: SIN_APLICAR, raro: false };
  if (c.startsWith('REFUG')) return { r: REFUGADA, raro: false };
  if (/^(FALTO|NOASISTIO|NO|NOVINO|FALSE|FALSO)$/.test(c) || c.startsWith('PENDIENTE')) return { r: NO_ASISTIO, raro: false };
  if (c.startsWith('SEPASO')) return { r: SE_PASO, raro: false };
  return { r: '', raro: true };
}

/** «PRE-SERVICIO DIA 1 24/9/26» → «Pre-servicio día 1»; sin número de día, «Pre-servicio». */
function etiquetaPreservicio(t: string): string {
  const m = /\bDIA (\d{1,2})\b/.exec(normTitulo(t));
  return m ? `Pre-servicio día ${Number(m[1])}` : 'Pre-servicio';
}

function diagnostico(v: Celda): { r: string; raro: boolean } {
  const c = compacto(v);
  if (!c) return { r: '', raro: false };
  if (c.includes('PRENADA') || /^PR($|AL|\d)/.test(c)) return { r: c.includes('ALPARIR') ? 'Preñada (al parir)' : 'Preñada', raro: false };
  if (c.includes('VACIA')) return { r: 'Vacía', raro: false };
  if (c.startsWith('NOCONF')) return { r: 'Sin confirmar', raro: false };
  if (c === 'ANESTRO') return { r: 'Anestro', raro: false };
  return { r: '', raro: true };
}

function sexoDe(v: Celda): string {
  const c = compacto(v);
  if (c.includes('HEMBRA')) return 'Hembra';
  if (c.includes('MACHO')) return 'Macho';
  return '';
}

/**
 * Fechas de una columna «FECHA DE TRABAJO». Excel guardó algunas con el día y el mes invertidos: si una fecha
 * cae lejos del resto de la columna (o en el futuro) y al intercambiar día y mes queda cerca, se intercambian.
 * `referencia`: fecha central conocida (por ejemplo, la de la FECHA DE TRABAJO de esa jornada) para una columna en
 * la que casi todas las fechas vienen invertidas; si no se da, se usa la mediana de la columna.
 */
export function fechasDeColumna(valores: Celda[], hoy: Fecha, referencia: Fecha | null = null): (Fecha | null)[] {
  const crudas = valores.map((v) => toDate(v));
  const ord = crudas.filter((d): d is Fecha => !!d && d <= hoy).sort();
  const med = referencia ?? (ord.length ? ord[Math.floor(ord.length / 2)] : null);
  return crudas.map((d, k) => {
    if (!d || !esFechaCelda(valores[k])) return d;
    const [y, mes, dd] = partes(d);
    const sw = dd <= 12 && dd !== mes ? fechaDe(y, dd, mes) : null;
    if (!sw) return d;
    if (d > hoy && sw <= hoy) return sw;
    // una jornada dura pocas semanas: a más de 30 días del centro, si al intercambiar queda cerca, estaba invertida
    if (med && Math.abs(diasEntre(med, d)) > 30 && Math.abs(diasEntre(med, sw)) <= 30) return sw;
    return d;
  });
}

const ORDEN_TIPO: Record<TipoEvento, number> = {
  preservicio: 1, protocolo: 2, inseminacion: 3, transferencia: 3, aspiracion: 3, diagnostico: 4, control: 5, punto_partida: 6, recomendacion: 7,
};

/** Ordena eventos por fecha (los sin fecha al final) y, el mismo día, por el orden natural del trabajo. */
export function ordenarEventos<T extends { fecha: string | null; tipo: string }>(l: T[]): T[] {
  return [...l].sort((a, b) => {
    if (a.fecha !== b.fecha) {
      if (!a.fecha) return 1;
      if (!b.fecha) return -1;
      return a.fecha < b.fecha ? -1 : 1;
    }
    return (ORDEN_TIPO[a.tipo as TipoEvento] ?? 9) - (ORDEN_TIPO[b.tipo as TipoEvento] ?? 9);
  });
}

/** Lo mínimo de un evento para resumir programas (sirve para los del Excel y para los guardados en la base). */
export interface EventoParaResumen {
  id: string;
  animal: string;
  programa: string;
  tipo: string;
  titulo: string;
  resultado: string;
  toro: string;
  donante: string;
  sexoFeto: string;
  fecha: string | null;
  vieneDe: string | null;
  /** Números del evento (ovocitos aspirados y viables de una aspiración). */
  datos?: Record<string, unknown> | null;
  /** Tipo del protocolo de la app al que pertenece (23/11/2026): manda sobre el nombre («FIN N°11» es FIV). */
  tipoProt?: 'IATF' | 'FIV';
}

export interface InfoPrograma {
  tipo: TipoPrograma;
  descripcion: string;
  columnas: string[];
}

/** Tipo de programa según sus eventos (para los guardados, que no recuerdan el bloque del Excel). */
export function tipoDePrograma(nombre: string, evs: EventoParaResumen[]): TipoPrograma {
  if (evs.some((e) => e.tipo === 'aspiracion')) return 'Aspiración';
  const prot = evs.find((e) => e.tipoProt)?.tipoProt;
  if (prot) return prot;
  if (nombre.startsWith('FIV') || evs.some((e) => e.tipo === 'transferencia')) return 'FIV';
  if (nombre.startsWith('IATF') || evs.some((e) => e.tipo === 'inseminacion' || e.tipo === 'protocolo')) return 'IATF';
  if (evs.some((e) => e.tipo === 'control')) return 'Control';
  if (evs.every((e) => e.tipo === 'preservicio')) return 'Pre-servicio';
  if (evs.some((e) => e.titulo.startsWith('Ecografía'))) return 'Ecografía';
  return 'Diagnóstico';
}

/** Lo que se destaca de cada trabajo: inseminación, transferencia o aspiración. */
export const esServicio = (e: { tipo: string }) => e.tipo === 'inseminacion' || e.tipo === 'transferencia' || e.tipo === 'aspiracion';
const rangoEtiqueta = (t: string) => (t.startsWith('Pre-servicio') ? 1 : t === 'Día 0' || t === 'FIV' ? 2 : t === 'Día 8' || t.startsWith('Retiro de implantes') ? 3 : 4);

/** Etapa del protocolo de un evento: «Pre-servicio día 1», «Día 0», «Inseminación», «Transferencia», «Aspiración»… */
export const etiquetaDia = (e: { tipo: string; titulo: string }) =>
  e.tipo === 'inseminacion' ? 'Inseminación' : e.tipo === 'transferencia' ? 'Transferencia' : e.tipo === 'aspiracion' ? 'Aspiración'
    : e.titulo.split(' · ').pop() || e.titulo;

/** Asistencia día por día: cada fecha y etapa del protocolo con trabajadas, sin aplicar, refugadas y no asistieron. */
export function asistenciaPorDia(evs: EventoParaResumen[]): DiaAsistencia[] {
  const dias = new Map<string, DiaAsistencia>();
  for (const e of evs) {
    const sv = esServicio(e);
    if (!sv && !((e.tipo === 'preservicio' || e.tipo === 'protocolo') && ASISTENCIAS.has(e.resultado))) continue;
    const etiqueta = etiquetaDia(e);
    const k = `${e.fecha ?? ''}|${etiqueta}`;
    const d = dias.get(k) ?? { etiqueta, fecha: e.fecha, trabajadas: 0, sinAplicar: 0, refugadas: 0, noAsistieron: 0, sePaso: 0 };
    const r = sv ? TRABAJADA : e.resultado;
    if (r === TRABAJADA) d.trabajadas++;
    else if (r === SIN_APLICAR) d.sinAplicar++;
    else if (r === REFUGADA) d.refugadas++;
    else if (noAsistio(r)) d.noAsistieron++;
    else d.sePaso++;
    dias.set(k, d);
  }
  return [...dias.values()].sort((p, q) => {
    if (p.fecha !== q.fecha) return !p.fecha ? 1 : !q.fecha ? -1 : p.fecha < q.fecha ? -1 : 1;
    return rangoEtiqueta(p.etiqueta) - rangoEtiqueta(q.etiqueta);
  });
}

/**
 * Refugo del Día 0 contando cada animal una vez, aunque el protocolo tenga varios Días 0 (grupos en distintas
 * fechas): vino = tuvo algún Día 0 trabajado, sin aplicar o refugado; refugada = vino y en ninguno entró.
 */
export function refugoDia0(evs: EventoParaResumen[]): Refugo | null {
  const porAnimal = new Map<string, string[]>();
  let fecha: Fecha | null = null;
  for (const e of evs) {
    if (e.tipo !== 'protocolo' || etiquetaDia(e) !== 'Día 0') continue;
    if (e.resultado !== TRABAJADA && e.resultado !== SIN_APLICAR && e.resultado !== REFUGADA) continue;
    if (e.fecha && (!fecha || e.fecha < fecha)) fecha = e.fecha;
    porAnimal.set(e.animal, [...(porAnimal.get(e.animal) ?? []), e.resultado]);
  }
  if (!porAnimal.size) return null;
  let refugadas = 0;
  for (const rs of porAnimal.values()) if (!rs.includes(TRABAJADA)) refugadas++;
  return { fecha, refugadas, vinieron: porAnimal.size };
}

const numero = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : 0);

/** Refugo de un día: las que vinieron y no entraron (ASISTENCIA o REFUGO) sobre todas las que vinieron. */
export function refugoDe(d: DiaAsistencia | undefined): Refugo | null {
  if (!d) return null;
  const refugadas = d.sinAplicar + d.refugadas;
  return { fecha: d.fecha, refugadas, vinieron: d.trabajadas + refugadas };
}

/**
 * Resultado de cada programa: servidas, preñadas, vacías, por toro, por donante, sexos y asistencia por día
 * (ordenados por fecha). Con `hoy`, una IATF o FIV con su último trabajo en los últimos 60 días y sin terminar
 * queda «en curso».
 */
export function resumirProgramas(eventos: EventoParaResumen[], info?: Map<string, InfoPrograma>, hoy?: Fecha): ResumenPrograma[] {
  const porPrograma = new Map<string, EventoParaResumen[]>();
  for (const ev of eventos) {
    if (!ev.programa) continue;
    if (!porPrograma.has(ev.programa)) porPrograma.set(ev.programa, []);
    porPrograma.get(ev.programa)!.push(ev);
  }
  const programas: ResumenPrograma[] = [];
  for (const [nombre, evs] of porPrograma) {
    const base = info?.get(nombre) ?? info?.get(nombre.split(' · ')[0]) ?? { tipo: tipoDePrograma(nombre, evs), descripcion: nombre, columnas: [] };
    const fechas = evs.map((e) => e.fecha).filter((f): f is Fecha => !!f).sort();
    const servs = evs.filter(esServicio);
    const diagDe = new Map<string, EventoParaResumen>();
    for (const e of evs) if (e.vieneDe !== null) diagDe.set(e.vieneDe, e);
    const diags = evs.filter((e) => e.tipo === 'diagnostico' || e.tipo === 'control');
    const contarPor = (clave: (e: EventoParaResumen) => string) => {
      const m = new Map<string, { servidas: number; prenadas: number }>();
      for (const sv of servs) {
        const n = clave(sv) || 'sin anotar';
        const x = m.get(n) ?? { servidas: 0, prenadas: 0 };
        x.servidas++;
        if (diagDe.get(sv.id)?.resultado.startsWith('Preñada')) x.prenadas++;
        m.set(n, x);
      }
      return [...m.entries()].map(([n, x]) => ({ nombre: n, ...x })).sort((p, q) => q.servidas - p.servidas);
    };
    const todos = new Set(evs.map((e) => e.animal));
    // las que solo vinieron sin aplicar o fueron refugadas no son del programa
    const delPrograma = new Set(evs.filter((e) => e.resultado !== SIN_APLICAR && e.resultado !== REFUGADA).map((e) => e.animal));
    const asistencia = asistenciaPorDia(evs);
    const esProtocolo = base.tipo === 'IATF' || base.tipo === 'FIV';
    const hasta = fechas[fechas.length - 1] ?? null;
    let enCurso = '';
    if ((base.tipo === 'IATF' || base.tipo === 'FIV') && (!hoy || !hasta || diasEntre(hasta, hoy) <= 60)) {
      if (!servs.length && !diags.length) {
        enCurso = evs.every((e) => e.tipo === 'preservicio')
          ? 'Pre-servicio: todavía no llegó al Día 0'
          : base.tipo === 'FIV' ? 'Protocolo: todavía no se transfirió' : 'Protocolo: todavía no se inseminó';
      } else if (servs.length && servs.every((sv) => !diagDe.has(sv.id))) {
        enCurso = 'Esperando el diagnóstico de preñez';
      }
    }
    programas.push({
      nombre, tipo: base.tipo, descripcion: base.descripcion, desde: fechas[0] ?? null, hasta,
      animales: delPrograma.size,
      servidas: servs.length,
      prenadas: diags.filter((e) => e.resultado.startsWith('Preñada')).length,
      vacias: diags.filter((e) => e.resultado === 'Vacía').length,
      sinDiagnostico: base.tipo === 'Aspiración' ? 0 : servs.filter((sv) => !diagDe.has(sv.id)).length,
      porToro: base.tipo === 'IATF' || base.tipo === 'FIV' ? contarPor((e) => e.toro) : [],
      porDonante: base.tipo === 'FIV' ? contarPor((e) => e.donante) : [],
      sexos: { hembra: evs.filter((e) => e.sexoFeto === 'Hembra').length, macho: evs.filter((e) => e.sexoFeto === 'Macho').length },
      columnas: base.columnas,
      asistencia,
      sinAplicar: todos.size - delPrograma.size,
      enCurso,
      refugo: {
        dia0: esProtocolo ? refugoDia0(evs) : null,
        transferencia: base.tipo === 'FIV' ? refugoDe(asistencia.find((d) => d.etiqueta === 'Transferencia')) : null,
      },
      ovocitos: base.tipo === 'Aspiración'
        ? servs.reduce((o, e) => ({ aspirados: o.aspirados + numero(e.datos?.aspirados), viables: o.viables + numero(e.datos?.viables) }), { aspirados: 0, viables: 0 })
        : null,
    });
  }
  return programas.sort((p, q) => ((p.desde ?? '9') < (q.desde ?? '9') ? -1 : (p.desde ?? '9') > (q.desde ?? '9') ? 1 : 0));
}

/**
 * Subgrupos de un protocolo IATF: cada «Día 0» que aparece después de otro (o después de una inseminación) empieza un
 * grupo nuevo; la calificación, el Día 8 y la inseminación que le siguen son de ese grupo. Lo demás (pre-servicios,
 * resultado final, confirmación de preñez, toro asignado, peso, CC) es de todo el protocolo.
 */
function subgruposIatf(cols: Col[]): SubGrupo[] {
  const subs: SubGrupo[] = [];
  let cur: SubGrupo | null = null;
  for (const c of cols) {
    const k = c.rol === 'dia0' ? 'dia0' : c.rol === 'calificacion' ? 'calif' : c.rol === 'dia8' ? 'dia8' : c.rol === 'inseminacion' ? 'ia' : null;
    if (!k) continue;
    if (!cur || cur[k] || cur.ia || (k === 'dia0' && (cur.calif || cur.dia8))) {
      cur = { etiqueta: '' };
      subs.push(cur);
    }
    cur[k] = c;
  }
  subs.forEach((g, n) => {
    const m = /GRUPO\s*(\d+)\s*(?:\(([^)]+)\))?/i.exec(g.dia0?.titulo ?? '');
    g.etiqueta = m ? `Grupo ${m[1]}${m[2] ? ` (${m[2].trim().toLowerCase()})` : ''}` : `Grupo ${n + 1}`;
  });
  return subs.length ? subs : [{ etiqueta: 'Grupo 1' }];
}

/** Calificación del Día 0 en el Excel: BUENA / REGULAR entran; REFUGO, DESCARTE o PREÑADA no; ASISTENCIA = vino sin aplicar. */
function calificacionIatf(v: Celda): { entra: boolean; texto: string; asistencia: string; raro: boolean } {
  const c = compacto(v);
  const nada = { entra: false, texto: '', asistencia: '', raro: false };
  if (!c) return nada;
  if (c.startsWith('BUENA')) return { ...nada, entra: true, texto: 'Buena' };
  if (c.startsWith('REGULAR')) return { ...nada, entra: true, texto: 'Regular' };
  if (c.startsWith('REFUG') || c.startsWith('MALA')) return { ...nada, texto: 'Refugo' };
  if (c.startsWith('DESCARTE')) return { ...nada, texto: 'Descarte' };
  if (c.startsWith('PRENADA')) return { ...nada, texto: 'Preñada' };
  const x = asistencia(v);
  if (x.r === TRABAJADA) return { ...nada, entra: true };
  if (x.r) return { ...nada, asistencia: x.r };
  return { ...nada, raro: true };
}

export function historialDelExcel(
  enc: { grupos: string[]; titulos: string[] },
  animales: AnimalHistorial[],
  op: OpcionesHistorial,
): ResultadoHistorial {
  const G = enc.grupos;
  const H = enc.titulos;
  const toros = op.toros ?? {};
  const hoy = op.hoy;

  // ---- 1) bloques: un grupo del Excel = un bloque, hasta el próximo grupo
  const bloques: Blq[] = [];
  let actual: Blq | null = null;
  for (let i = Math.max(0, op.inicio); i < H.length; i++) {
    const g = s(G[i]);
    if (g) {
      actual = { tipo: tipoBloque(g), grupo: g.replace(/\s+/g, ' ').trim(), nombre: '', anio: null, cols: [], fiv: null, subs: [] };
      bloques.push(actual);
    }
    if (actual) actual.cols.push({ i, titulo: s(H[i]).replace(/\s+/g, ' ').trim(), rol: '', fecha: null });
  }
  // un ACASALAMIENTO es de la FIV que lo precede; si no sigue a una FIV, no es de embriones (se ignora)
  bloques.forEach((b, k) => {
    if (b.tipo === 'ACASALAMIENTO' && bloques[k - 1]?.tipo !== 'FIV') b.tipo = '';
  });
  let ultimoFiv: Blq | null = null;
  const nombres = new Map<string, number>();
  for (const b of bloques) {
    // año para las fechas sin año (27/5): primero el de otra fecha completa del bloque, después el del grupo
    b.anio = null;
    for (const c of b.cols) {
      const f = fechaDeTitulo(c.titulo);
      if (f) { b.anio = Number(f.slice(0, 4)); break; }
    }
    const y = /(20\d\d)/.exec(b.grupo);
    if (b.anio === null && y) b.anio = Number(y[1]);
    let nombre = nombreBloque(b.tipo, b.grupo, b.anio);
    const n = (nombres.get(nombre) ?? 0) + 1;
    nombres.set(nombre, n);
    if (n > 1) nombre += ` (${n})`;
    b.nombre = nombre;
    for (const c of b.cols) {
      c.rol = rolColumna(b.tipo, compacto(c.titulo));
      c.fecha = fechaTitulo(c.titulo, b.anio, hoy);
    }
    if (b.tipo === 'FIV') ultimoFiv = b;
    else if (b.tipo === 'ACASALAMIENTO') b.fiv = ultimoFiv;
    if (b.tipo === 'IATF') b.subs = subgruposIatf(b.cols);
  }

  // ---- 2) eventos por animal
  const eventos: EventoExcel[] = [];
  const raros = new Map<string, Map<string, number>>();
  const anotarRaro = (b: Blq, c: Col, v: Celda) => {
    const k = `${letraColumna(c.i)} · ${c.titulo}`;
    if (!raros.has(k)) raros.set(k, new Map());
    const m = raros.get(k)!;
    m.set(s(v), (m.get(s(v)) ?? 0) + 1);
    void b;
  };
  const porReg = new Map<string, string>();
  for (const a of animales) for (const r of [a.rgn, a.rgd, a.la]) if (r) porReg.set(regNorm(r), a.clave);
  const cel = (a: AnimalHistorial, i: number): Celda => (i < a.origen.length ? a.origen[i] : null);
  // fechas de trabajo por animal (columnas «FECHA DE TRABAJO», ya corregidas)
  const fechasTrabajo = new Map<number, Map<string, Fecha | null>>();
  for (const b of bloques) {
    for (const c of b.cols) {
      if (c.rol !== 'fechaTrabajo') continue;
      const f = fechasDeColumna(animales.map((a) => cel(a, c.i)), hoy);
      fechasTrabajo.set(c.i, new Map(animales.map((a, k) => [a.clave, f[k]])));
    }
  }
  const origenTxt = (b: Blq, c: Col) => `Excel · ${b.grupo} · ${c.titulo || 'sin título'} (columna ${letraColumna(c.i)})`;
  const toroNombre = (v: Celda): string => {
    const raw = s(v);
    if (!raw || raw === '✔') return '';
    return raw
      .split('/')
      .map((p) => {
        const k = toroKey(p);
        return toros[k] ?? p.trim().split(/\s+/).map(capitalizar).join(' ');
      })
      .filter(Boolean)
      .join(' / ');
  };
  const nuevo = (a: AnimalHistorial, b: Blq, c: Col, x: Partial<EventoExcel> & Pick<EventoExcel, 'tipo' | 'titulo'>): number => {
    eventos.push({
      animal: a.clave, fecha: null, fechaAprox: false, resultado: '', toro: '', donante: '', donanteAnimal: '', sexoFeto: '',
      programa: b.nombre, detalle: '', origen: origenTxt(b, c), vieneDe: null, ...x,
    });
    return eventos.length - 1;
  };
  const rol = (b: Blq, r: string) => b.cols.find((c) => c.rol === r);
  const roles = (b: Blq, r: string) => b.cols.filter((c) => c.rol === r);

  for (const a of animales) {
    for (const b of bloques) {
      if (b.tipo === 'IATF') {
        for (const c of roles(b, 'preservicio')) {
          const v = cel(a, c.i);
          const x = asistencia(v);
          if (x.raro) anotarRaro(b, c, v);
          if (!x.r) continue;
          nuevo(a, b, c, { tipo: 'preservicio', fecha: c.fecha, titulo: `${b.nombre} · ${etiquetaPreservicio(c.titulo)}`, resultado: x.r });
        }
        const cToroA = rol(b, 'toroAsignado');
        const toroAsignado = cToroA ? toroNombre(cel(a, cToroA.i)) : '';
        const cFinal = rol(b, 'resultadoFinal');
        const cMotivo = rol(b, 'motivo');
        const final = cFinal ? s(cel(a, cFinal.i)).trim() : '';
        const motivo = cMotivo ? s(cel(a, cMotivo.i)).trim() : '';
        const varios = b.subs.length > 1;
        // cómo le fue en el Día 0 de cada grupo
        const dia0De = b.subs.map((sg) => {
          const v0 = sg.dia0 ? cel(a, sg.dia0.i) : null;
          const x0 = asistencia(v0);
          if (x0.raro && sg.dia0) anotarRaro(b, sg.dia0, v0);
          const vc = sg.calif ? cel(a, sg.calif.i) : null;
          const cf = calificacionIatf(vc);
          if (cf.raro && sg.calif) anotarRaro(b, sg.calif, vc);
          let r = '';
          if (cf.entra) r = TRABAJADA;
          else if (cf.texto) r = REFUGADA;
          else if (cf.asistencia) r = cf.asistencia;
          else r = x0.r;
          return { r, calif: cf.texto };
        });
        // el grupo del animal: donde se trabajó o se refugó; si no, el último donde tiene algo; si no, el primero
        let propio = -1;
        dia0De.forEach((d, k) => { if (d.r === TRABAJADA || d.r === REFUGADA) propio = k; });
        if (propio < 0) {
          b.subs.forEach((sg, k) => {
            const algo = [sg.dia8, sg.ia].some((c) => c && s(cel(a, c.i)));
            if (algo || dia0De[k].r) propio = k;
          });
        }
        if (propio < 0) propio = 0;
        let iServ: number | null = null;
        b.subs.forEach((sg, k) => {
          const fIA = sg.ia?.fecha ?? null;
          const f0 = sg.dia0?.fecha ?? null;
          const d = dia0De[k];
          const cBase = sg.dia0 ?? sg.calif;
          if (d.r && cBase) {
            const calc = !f0 && fIA ? sumarDias(fIA, -10) : null;
            const det = [
              varios ? sg.etiqueta : '',
              d.calif ? `Calificación: ${d.calif}` : '',
              k === propio && d.r === REFUGADA && final ? `Resultado final: ${capitalizar(final)}` : '',
              k === propio && motivo && compacto(motivo) !== compacto(final) ? `Motivo: ${motivo}` : '',
              k === propio && toroAsignado && d.r === TRABAJADA ? `Toro asignado: ${toroAsignado}` : '',
              varios && k !== propio && d.r === SIN_APLICAR ? 'Vino, pero se trabajó en otro grupo' : '',
            ].filter(Boolean).join(' · ');
            nuevo(a, b, cBase, {
              tipo: 'protocolo', fecha: f0 ?? calc, fechaAprox: !!calc, titulo: `${b.nombre} · Día 0`, resultado: d.r, detalle: det,
              toro: k === propio ? toroAsignado : '',
            });
          }
          if (k !== propio) return;
          if (sg.dia8) {
            const v = cel(a, sg.dia8.i);
            const x = asistencia(v);
            if (x.raro) anotarRaro(b, sg.dia8, v);
            if (x.r) {
              const calc = !sg.dia8.fecha ? (f0 ? sumarDias(f0, 8) : fIA ? sumarDias(fIA, -2) : null) : null;
              nuevo(a, b, sg.dia8, {
                tipo: 'protocolo', fecha: sg.dia8.fecha ?? calc, fechaAprox: !!calc, titulo: `${b.nombre} · Día 8`, resultado: x.r, detalle: varios ? sg.etiqueta : '',
              });
            }
          }
          if (sg.ia) {
            const v = cel(a, sg.ia.i);
            const x = asistencia(v);
            const calc = !fIA && f0 ? sumarDias(f0, 10) : null;
            const fecha = fIA ?? calc;
            if (NO_TRABAJADA.has(x.r)) {
              // en la columna de la inseminación: no se inseminó (faltó, no aplicaba…)
              nuevo(a, b, sg.ia, { tipo: 'protocolo', fecha, fechaAprox: !!calc, titulo: `${b.nombre} · Inseminación`, resultado: x.r, detalle: varios ? sg.etiqueta : '' });
            } else if (s(v)) {
              const toro = toroNombre(v) || toroAsignado;
              iServ = nuevo(a, b, sg.ia, {
                tipo: 'inseminacion', fecha, fechaAprox: !!calc, titulo: `IATF · ${toro ? 'toro ' + toro : 'toro sin anotar'}`, toro, resultado: 'Inseminada',
                detalle: varios ? sg.etiqueta : '',
              });
            }
          }
        });
        const dg = rol(b, 'diagnostico');
        if (dg) {
          const v = cel(a, dg.i);
          const d = diagnostico(v);
          if (d.raro) anotarRaro(b, dg, v);
          if (d.r) {
            const fBase = iServ !== null ? eventos[iServ].fecha : null;
            const calc = !dg.fecha && fBase ? sumarDias(fBase, 35) : null;
            nuevo(a, b, dg, {
              tipo: 'diagnostico', fecha: dg.fecha ?? calc, fechaAprox: !!calc, titulo: `Diagnóstico: ${d.r.toLowerCase()}`, resultado: d.r,
              vieneDe: iServ, toro: iServ !== null ? eventos[iServ].toro : '',
            });
          }
        }
      } else if (b.tipo === 'FIV') {
        const tr = rol(b, 'transferencia');
        const fv = rol(b, 'fiv');
        const dg = rol(b, 'diagnostico');
        const sx = rol(b, 'sexo');
        for (const c of roles(b, 'preservicio')) {
          const v = cel(a, c.i);
          const x = asistencia(v);
          if (x.raro) anotarRaro(b, c, v);
          if (x.r) nuevo(a, b, c, { tipo: 'preservicio', fecha: c.fecha, titulo: `${b.nombre} · ${etiquetaPreservicio(c.titulo)}`, resultado: x.r });
        }
        for (const [r0, etiqueta] of [['dia0', 'Día 0'], ['dia8', 'Día 8']] as const) {
          const c = rol(b, r0);
          if (!c) continue;
          const v = cel(a, c.i);
          const x = asistencia(v);
          if (x.raro) anotarRaro(b, c, v);
          if (x.r) nuevo(a, b, c, { tipo: 'protocolo', fecha: c.fecha, titulo: `${b.nombre} · ${etiqueta}`, resultado: x.r });
        }
        const fFiv = fv?.fecha ?? null;
        const calcTr = !tr?.fecha && fFiv ? sumarDias(fFiv, 7) : null;
        const fTr = tr?.fecha ?? calcTr;
        const vTr = tr ? cel(a, tr.i) : null;
        const vFv = fv ? cel(a, fv.i) : null;
        const vDg = dg ? cel(a, dg.i) : null;
        const xTr = asistencia(vTr);
        const xFv = asistencia(vFv);
        // transferida: ✔ o el resultado escrito en la columna de la transferencia; ASISTENCIA, FALTÓ o PENDIENTE no
        const transferida = !!s(vTr) && !NO_TRABAJADA.has(xTr.r);
        const enFiv = !!s(vFv) && !NO_TRABAJADA.has(xFv.r);
        if (!transferida && !enFiv && !s(vDg)) {
          if (tr && NO_TRABAJADA.has(xTr.r)) {
            nuevo(a, b, tr, { tipo: 'protocolo', fecha: fTr, fechaAprox: !!calcTr, titulo: `${b.nombre} · Transferencia`, resultado: xTr.r });
          } else if (fv && NO_TRABAJADA.has(xFv.r)) {
            nuevo(a, b, fv, { tipo: 'protocolo', fecha: fFiv, titulo: `${b.nombre} · FIV`, resultado: xFv.r });
          }
          continue;
        }
        const acs = bloques.find((x) => x.tipo === 'ACASALAMIENTO' && x.fiv === b) ?? null;
        const cDon = acs ? rol(acs, 'donante') : undefined;
        const cToro = acs ? rol(acs, 'toro') : undefined;
        const donante = cDon ? s(cel(a, cDon.i)) : '';
        const toro = cToro ? toroNombre(cel(a, cToro.i)) : '';
        const cBase = tr ?? fv ?? dg!;
        const iServ = nuevo(a, b, cBase, {
          tipo: 'transferencia', fecha: fTr, fechaAprox: !!calcTr,
          titulo: 'Transferencia de embrión' + (donante || toro ? ` · ${[donante, toro].filter(Boolean).join(' × ')}` : ''),
          resultado: 'Transferida', donante, donanteAnimal: donante ? porReg.get(regNorm(donante)) ?? '' : '', toro,
          detalle: [fFiv ? `FIV del ${fmt(fFiv)}` : '', acs && (donante || toro) ? 'acasalamiento del Excel' : ''].filter(Boolean).join(' · '),
        });
        let d = dg ? diagnostico(vDg) : { r: '', raro: false };
        if (d.raro && dg) anotarRaro(b, dg, vDg);
        let cDiag = dg;
        if (!d.r && tr) {
          const dTr = diagnostico(vTr);
          if (dTr.r) { d = dTr; cDiag = tr; }
          else if (dTr.raro && !['✔', '✓'].includes(s(vTr))) anotarRaro(b, tr, vTr);
        }
        if (d.r && cDiag) {
          const sexo = sx && d.r.startsWith('Preñada') ? sexoDe(cel(a, sx.i)) : '';
          const fD = cDiag === dg ? dg.fecha : null;
          const calc = !fD && fTr ? sumarDias(fTr, 35) : null;
          nuevo(a, b, cDiag, {
            tipo: 'diagnostico', fecha: fD ?? calc, fechaAprox: !!calc,
            titulo: `Diagnóstico: ${d.r.toLowerCase()}${sexo ? ' · ' + capitalizar(sexo) : ''}`, resultado: d.r, sexoFeto: sexo,
            vieneDe: iServ, toro, donante, donanteAnimal: eventos[iServ].donanteAnimal,
          });
        }
      } else if (b.tipo === 'CONTROL') {
        const c = rol(b, 'control');
        if (!c) continue;
        const v = cel(a, c.i);
        const d = diagnostico(v);
        if (d.raro) anotarRaro(b, c, v);
        if (!d.r) continue;
        const prev = rol(b, 'previo');
        const pv = prev ? s(cel(a, prev.i)) : '';
        const f = mesDeGrupo(b.grupo);
        nuevo(a, b, c, {
          tipo: 'control', fecha: c.fecha ?? f, fechaAprox: !c.fecha && !!f, titulo: `${b.nombre}: ${d.r.toLowerCase()}`, resultado: d.r,
          detalle: [pv ? `Antes del control: ${pv}` : '', compacto(v) !== compacto(d.r) ? `En el Excel: ${s(v)}` : ''].filter(Boolean).join(' · '),
        });
      } else if (b.tipo === 'DIAGNOSTICO' || b.tipo === 'PRESERVICIO') {
        const obs = rol(b, 'observacion');
        const ov = obs ? s(cel(a, obs.i)) : '';
        for (const c of roles(b, 'preservicio')) {
          const v = cel(a, c.i);
          const x = asistencia(v);
          if (x.raro) anotarRaro(b, c, v);
          if (!x.r) continue;
          nuevo(a, b, c, { tipo: 'preservicio', fecha: c.fecha, titulo: `Pre-servicio · ${c.titulo}`, resultado: x.r, programa: `Pre-servicio · ${c.titulo}` });
        }
        for (const c of roles(b, 'diagnostico')) {
          const v = cel(a, c.i);
          const d = diagnostico(v);
          if (d.raro) anotarRaro(b, c, v);
          if (!d.r) continue;
          nuevo(a, b, c, {
            tipo: 'diagnostico', fecha: c.fecha, titulo: `Diagnóstico reproductivo: ${d.r.toLowerCase()}`, resultado: d.r,
            programa: `${b.nombre} · ${c.titulo}`, detalle: ov ? `Observación: ${ov}` : '',
          });
        }
      } else if (b.tipo === 'ECOGRAFIA') {
        b.cols.forEach((c, k) => {
          if (c.rol !== 'ecografia') return;
          const v = cel(a, c.i);
          const d = diagnostico(v);
          if (d.raro) anotarRaro(b, c, v);
          if (!d.r) return;
          let fc: Col | undefined;
          for (let j = k - 1; j >= 0; j--) if (b.cols[j].rol === 'fechaTrabajo') { fc = b.cols[j]; break; }
          const f = fc ? fechasTrabajo.get(fc.i)?.get(a.clave) ?? null : null;
          nuevo(a, b, c, { tipo: 'diagnostico', fecha: f ?? c.fecha, titulo: `Ecografía: ${d.r.toLowerCase()}`, resultado: d.r });
        });
      }
    }
  }

  // ---- 3) punto de partida: preñadas sin un servicio que explique su preñez
  const porAnimal = new Map<string, EventoExcel[]>();
  for (const ev of eventos) {
    if (!porAnimal.has(ev.animal)) porAnimal.set(ev.animal, []);
    porAnimal.get(ev.animal)!.push(ev);
  }
  let puntosDePartida = 0;
  for (const a of animales) {
    if (a.estado !== 'Activo' || !compacto(a.estadoRepro).includes('PRENADA')) continue;
    const evs = porAnimal.get(a.clave) ?? [];
    const vaciaDespues = (f: Fecha) =>
      evs.some((e) => (e.tipo === 'diagnostico' || e.tipo === 'control') && (e.resultado === 'Vacía' || e.resultado === 'Anestro') && !!e.fecha && e.fecha > f);
    const explicada = evs.some(
      (e) => (e.tipo === 'inseminacion' || e.tipo === 'transferencia') && !!e.fecha && diasEntre(e.fecha, hoy) <= 300 && diasEntre(e.fecha, hoy) >= 0 && !vaciaDespues(e.fecha),
    );
    if (explicada) continue;
    puntosDePartida++;
    eventos.push({
      animal: a.clave, fecha: hoy, fechaAprox: false, tipo: 'punto_partida', titulo: 'Punto de partida: preñada según el inventario',
      resultado: 'Preñada', toro: '', donante: '', donanteAnimal: '', sexoFeto: '', programa: '',
      detalle: [
        a.estadoRepro,
        a.fechaServicio ? `servicio ${fmt(a.fechaServicio)}` : 'sin fecha de servicio',
        a.partoProbable ? `parto probable ${fmt(a.partoProbable)}` : 'sin parto probable',
      ].join(' · '),
      origen: 'Excel · INVENTARIO GENERAL · ESTADO REPRODUCTIVO', vieneDe: null,
    });
  }

  // ---- 4) resumen por programa
  const tipoProg: Record<Bloque, TipoPrograma | null> = {
    IATF: 'IATF', FIV: 'FIV', ACASALAMIENTO: null, CONTROL: 'Control', DIAGNOSTICO: 'Diagnóstico', PRESERVICIO: 'Pre-servicio', ECOGRAFIA: 'Ecografía', '': null,
  };
  const infoPrograma = new Map<string, InfoPrograma>();
  for (const b of bloques) {
    const t = tipoProg[b.tipo];
    const cols = b.cols.filter((c) => !['', 'vacia', 'otro', 'fechaTrabajo'].includes(c.rol)).map((c) => `${letraColumna(c.i)} · ${c.titulo}`);
    if (b.tipo === 'ACASALAMIENTO' && b.fiv) {
      const x = infoPrograma.get(b.fiv.nombre);
      if (x) x.columnas.push(...cols);
      continue;
    }
    if (!t) continue;
    infoPrograma.set(b.nombre, { tipo: t, descripcion: b.grupo, columnas: cols });
  }
  const programas = resumirProgramas(
    eventos.map((ev, k) => ({ ...ev, id: String(k), vieneDe: ev.vieneDe === null ? null : String(ev.vieneDe) })),
    infoPrograma,
    hoy,
  );

  // ---- 5) lo que no se entendió
  const sinUsar: ColumnaSinUsar[] = [];
  for (const b of bloques) {
    if (!b.tipo) continue;
    for (const c of b.cols) {
      if (c.rol !== '') continue;
      const n = animales.filter((a) => s(cel(a, c.i)) !== '').length;
      if (n) sinUsar.push({ columna: letraColumna(c.i), grupo: b.grupo, titulo: c.titulo, n });
    }
  }
  const valoresRaros = [...raros.entries()].flatMap(([columna, m]) => [...m.entries()].map(([valor, n]) => ({ columna, valor, n })));

  return { eventos, programas, sinUsar, valoresRaros, puntosDePartida };
}
