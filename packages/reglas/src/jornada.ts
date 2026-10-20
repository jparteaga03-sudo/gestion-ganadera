// JORNADA DE TRABAJO: la manga. Reglas puras: qué se hace en cada jornada, quién está en la lista, cómo se lee lo que
// escribe el bastón o el operador (chip, número, calificación con 1/2/3), qué queda en la hoja de vida de cada pasada
// y el resumen en tiempo real (en lista, vinieron, faltan).
import type { Identificable } from './identificar.ts';
import { buscar } from './identificar.ts';
import type { EventoTrabajo, EventoTrabajoResumen, PesoAnimal } from './pesajes.ts';
import { CALIFICACIONES, ultimoPeso } from './pesajes.ts';
import type { Fecha } from './texto.ts';
import { diasEntre, fmt } from './texto.ts';

export interface ActividadesJornada {
  /** Calificación para el servicio (Buena, Regular, Mala = Refugo), con 1/2/3 en el teclado. */
  calif: boolean;
  peso: boolean;
  cc: boolean;
}

/** Quiénes están en la lista. Sin lotes ni animales = todos los activos. */
export interface AlcanceJornada {
  lotes: string[];
  animales: string[];
}

export interface Jornada {
  id: string;
  nombre: string;
  tipo: string;
  fecha: Fecha;
  actividades: ActividadesJornada;
  alcance: AlcanceJornada;
  nota: string;
  estado: 'abierta' | 'cerrada';
  cerradaEn: string | null;
}

export interface NoTrabajar {
  motivo: string;
  /** Calificación «Mala» del Día 0: queda refugada (no entra al servicio). */
  refugo?: boolean;
  /** Se escapó de la manga: si vuelve a pasar hoy, se trabaja. */
  escapo?: boolean;
}

export interface DatosPasada {
  /** Lo que se leyó o escribió (el chip del bastón, los 4 números, el lomo…). */
  leido: string;
  por: string;
  peso: number | null;
  cc: number | null;
  calif: string | null;
  nota: string;
  noTrab: NoTrabajar | null;
  /** No estaba en la lista de la jornada (otro lote): se trabajó igual. */
  fueraDeLista: boolean;
}

export interface Pasada {
  id: string;
  jornadaId: string;
  animalId: string;
  hora: string;
  orden: number;
  datos: DatosPasada;
}

export const TIPOS_JORNADA: { tipo: string; actividades: ActividadesJornada; ayuda: string }[] = [
  { tipo: 'Día 0', actividades: { calif: true, peso: true, cc: true }, ayuda: 'Calificación para el servicio (Buena, Regular o Mala = refugo), peso y condición corporal.' },
  { tipo: 'Pesaje', actividades: { calif: false, peso: true, cc: true }, ayuda: 'Peso y condición corporal.' },
  { tipo: 'Asistencia', actividades: { calif: false, peso: false, cc: false }, ayuda: 'Solo quién vino (pre-servicio, Día 8, Día 10, destete…).' },
];

/** Motivos para no trabajar un animal que pasó por la manga. */
export const MOTIVOS_NO_TRABAJAR = ['Se escapó de la manga', 'Preñada', 'Enferma o en tratamiento', 'Condición corporal baja', 'Parió hace poco', 'Temperamento peligroso', 'Revisar en otra jornada'];
/** Motivos de refugo cuando la calificación del Día 0 es Mala. */
export const MOTIVOS_REFUGO = ['Preñada', 'Sin cuerpo lúteo', 'Condición corporal baja', 'Ovarios inactivos', 'Enferma o en tratamiento', 'Temperamento peligroso', 'Problema de útero o vagina', 'Vieja o sin dientes'];
export const MOTIVO_ESCAPO = 'Se escapó de la manga';

/** Las tres teclas de la calificación: 1 Buena, 2 Regular, 3 Mala (refugo). */
export const CALIF_TECLAS = ['Buena', 'Regular', 'Mala'];

export const nombreJornada = (tipo: string, fecha: Fecha, lotes: string[]): string =>
  `${tipo}${lotes.length === 1 ? ' ' + lotes[0] : ''} · ${fmt(fecha)}`;

export const actividadesDe = (tipo: string): ActividadesJornada => ({ ...(TIPOS_JORNADA.find((t) => t.tipo === tipo)?.actividades ?? { calif: false, peso: false, cc: false }) });

export interface AnimalJornada extends Identificable {
  id: string;
  lote: string;
}

/** ¿Está en la lista de la jornada? (activo y de un lote del alcance, o elegido a mano). */
export function enLista(j: Pick<Jornada, 'alcance'>, a: AnimalJornada): boolean {
  if (a.estado !== 'Activo') return false;
  const { lotes, animales } = j.alcance;
  if (!lotes.length && !animales.length) return true;
  return lotes.includes(a.lote) || animales.includes(a.id);
}

export type Lectura<T> =
  | { tipo: 'animal'; animal: T; por: string }
  | { tipo: 'varios'; animales: T[]; por: string }
  | { tipo: 'ninguno' }
  | { tipo: 'calif'; calif: string }
  | { tipo: 'vacio' };

/**
 * Qué llegó por la casilla de lectura: el chip del bastón (15 números + Enter), los 4 números del arete, un lomo, un
 * N.º de ternero o un registro; o una calificación (1, 2 o 3) para el animal que está en la manga.
 */
export function leerLectura<T extends Identificable>(texto: string, animales: T[], op: { calif: boolean }): Lectura<T> {
  const t = texto.trim();
  if (!t) return { tipo: 'vacio' };
  if (op.calif && /^[1-3]$/.test(t)) return { tipo: 'calif', calif: CALIF_TECLAS[Number(t) - 1] };
  const r = buscar(t, animales);
  if (!r.length) return { tipo: 'ninguno' };
  if (r.length === 1) return { tipo: 'animal', animal: r[0].animal, por: r[0].por };
  // si hay uno solo activo entre varios (un lomo repetido con uno muerto), es ese
  const activos = r.filter((x) => x.animal.estado === 'Activo');
  if (activos.length === 1) return { tipo: 'animal', animal: activos[0].animal, por: activos[0].por };
  return { tipo: 'varios', animales: r.map((x) => x.animal), por: r[0].por };
}

/** Un número escrito a mano («412», «3,5», «3.5»); un chip de 15 números no es un número. */
export function leerNumero(txt: string, rango: [number, number]): { ok: true; v: number | null } | { ok: false; chip: boolean; error: string } {
  const t = txt.trim();
  if (!t) return { ok: true, v: null };
  if (/^\d{15}$/.test(t)) return { ok: false, chip: true, error: 'Es un chip, no un número.' };
  if (!/^\d+([.,]\d+)?$/.test(t)) return { ok: false, chip: false, error: 'Escribe solo números (con coma para los decimales).' };
  const v = Number(t.replace(',', '.'));
  if (v < rango[0] || v > rango[1]) return { ok: false, chip: false, error: `Tiene que estar entre ${rango[0]} y ${rango[1]}.` };
  return { ok: true, v: Math.round(v * 10) / 10 };
}

export const RANGO_PESO: [number, number] = [20, 1300];
export const RANGO_CC: [number, number] = [1, 5];

/** ¿El peso difiere más del 15 % del último? Se pide confirmar (decisión del diseño). */
export function pesoRaro(ultimo: PesoAnimal | null, nuevo: number): boolean {
  if (!ultimo) return false;
  return Math.abs(nuevo - ultimo.valor) / ultimo.valor > 0.15;
}

export const identificable = (a: AnimalJornada): Identificable => a;

/** Lo que queda en la hoja de vida por una pasada (asistencia siempre; peso, CC y calificación si se cargaron). */
export function eventosDePasada(j: Jornada, p: Pasada): EventoTrabajo[] {
  const d = p.datos;
  const base = { animal: p.animalId, fecha: j.fecha, fechaAprox: false, trabajo: j.nombre, origen: `Manga · ${j.nombre} · ${p.hora.slice(0, 5)}` };
  const evs: EventoTrabajo[] = [];
  const trabajada = !d.noTrab || !!d.noTrab.refugo;
  evs.push({
    ...base, tipo: 'asistencia', valor: null, texto: '',
    nota: d.noTrab && !d.noTrab.refugo ? d.noTrab.motivo : d.nota,
    resultado: !d.noTrab ? 'Vino' : d.noTrab.escapo ? 'Se pasó' : d.noTrab.refugo ? 'Vino' : 'Vino sin aplicar',
  });
  if (trabajada && d.peso !== null) evs.push({ ...base, tipo: 'peso', valor: d.peso, texto: '', nota: '', resultado: '' });
  if (trabajada && d.cc !== null) evs.push({ ...base, tipo: 'cc', valor: d.cc, texto: '', nota: '', resultado: '' });
  if (d.calif) {
    const refugada = d.calif === 'Refugo' || d.calif === 'Preñada';
    evs.push({ ...base, tipo: 'calificacion', valor: null, texto: d.calif, nota: d.noTrab?.refugo ? d.noTrab.motivo : d.nota, resultado: refugada ? 'Refugada' : 'Entra al servicio' });
  }
  return evs;
}

/** Calificación que queda por la tecla: Mala → Refugo (con motivo); «Preñada» como motivo → calificación Preñada. */
export function califDeTecla(tecla: string, motivo = ''): string {
  if (tecla !== 'Mala') return tecla;
  return motivo === 'Preñada' ? 'Preñada' : 'Refugo';
}

export interface ResumenJornada {
  enLista: number;
  vinieron: number;
  trabajadas: number;
  noTrabajadas: number;
  refugadas: number;
  fueraDeLista: number;
  faltan: string[];
  porCalif: Record<string, number>;
  pesados: number;
  promedio: number | null;
  porLote: { lote: string; enLista: number; vinieron: number }[];
}

export function resumirJornada(j: Jornada, pasadas: Pasada[], animales: AnimalJornada[]): ResumenJornada {
  const lista = animales.filter((a) => enLista(j, a));
  const suyas = pasadas.filter((p) => p.jornadaId === j.id);
  const vinieron = new Set(suyas.map((p) => p.animalId));
  const ultimaDe = new Map<string, Pasada>();
  for (const p of [...suyas].sort((x, y) => x.orden - y.orden)) ultimaDe.set(p.animalId, p);
  let trabajadas = 0, noTrabajadas = 0, refugadas = 0, fueraDeLista = 0, pesados = 0, suma = 0;
  const porCalif: Record<string, number> = {};
  for (const p of ultimaDe.values()) {
    const d = p.datos;
    if (d.fueraDeLista) fueraDeLista++;
    if (d.noTrab && !d.noTrab.refugo) noTrabajadas++;
    else trabajadas++;
    if (d.calif) {
      porCalif[d.calif] = (porCalif[d.calif] ?? 0) + 1;
      if (d.calif === 'Refugo' || d.calif === 'Preñada') refugadas++;
    }
    if (d.peso !== null && (!d.noTrab || d.noTrab.refugo)) { pesados++; suma += d.peso; }
  }
  const lotes = new Map<string, { enLista: number; vinieron: number }>();
  for (const a of lista) {
    const r = lotes.get(a.lote) ?? { enLista: 0, vinieron: 0 };
    r.enLista++;
    if (vinieron.has(a.id)) r.vinieron++;
    lotes.set(a.lote, r);
  }
  return {
    enLista: lista.length, vinieron: vinieron.size, trabajadas, noTrabajadas, refugadas, fueraDeLista,
    faltan: lista.filter((a) => !vinieron.has(a.id)).map((a) => a.id),
    porCalif: Object.fromEntries(CALIFICACIONES.filter((k) => porCalif[k]).map((k) => [k, porCalif[k]])),
    pesados, promedio: pesados ? Math.round((suma / pesados) * 10) / 10 : null,
    porLote: [...lotes.entries()].map(([lote, r]) => ({ lote, ...r })).sort((x, y) => y.enLista - x.enLista),
  };
}

/** Último peso antes de una fecha (para el contexto de la manga: no cuenta lo de hoy). */
export function ultimoPesoAntes<T extends EventoTrabajoResumen>(evs: T[], fecha: Fecha) {
  return ultimoPeso(evs.filter((e) => e.fecha && e.fecha < fecha));
}

export function diasTxt(a: Fecha, b: Fecha): string {
  const n = diasEntre(a, b);
  if (n < 60) return n === 1 ? '1 día' : `${n} días`;
  const m = Math.round(n / 30);
  return m === 1 ? '1 mes' : `${m} meses`;
}
