// NACIMIENTOS: reglas puras del parto. Qué se revisa al registrarlo (como el prototipo: N.º de ternero, peso entre 10 y
// 70 kg y sexo en cada cría viva), cómo queda la madre (vacía, con un parto más: Nulípara → Primípara → Multípara),
// qué se propone del último servicio (padre, método, donante en FIV), si las crías quedan al pie (nunca en lechería),
// los partos esperados y los resúmenes (nacidos por mes, peso al nacer por raza y sexo).
import { esLoteLecheria } from './familia.ts';
import type { Fecha } from './texto.ts';
import { diasEntre, sumarDias } from './texto.ts';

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
}

export interface CriaForm {
  ternero: string;
  eid: string;
  sexo: string;
  peso: string;
  viva: boolean;
  raza: string;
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

/** Categoría de la madre después de parir (un aborto no le suma un parto). */
export function categoriaTrasParto(categoria: string, tipo: string): string {
  if (tipo === 'Aborto') return categoria;
  if (categoria === 'Nulípara' || categoria === 'Por definir' || !categoria) return 'Primípara';
  if (categoria === 'Primípara') return 'Multípara';
  return categoria;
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
}

/** Lo que se propone del último servicio antes del parto: padre, método (IA, TE o FIV) y donante. */
export function propuestaDelServicio(servicios: ServicioMadre[], fechaParto: Fecha): { padre: string; metodo: string; donante: string; fecha: string | null } {
  const antes = servicios.filter((s) => s.fecha && s.fecha <= fechaParto && (s.tipo === 'inseminacion' || s.tipo === 'transferencia'))
    .sort((a, b) => (a.fecha ?? '').localeCompare(b.fecha ?? ''));
  const s = antes[antes.length - 1];
  if (!s) return { padre: '', metodo: '', donante: '', fecha: null };
  const metodo = s.tipo === 'transferencia' ? (s.donante ? 'FIV' : 'TE') : 'IA';
  return { padre: s.toro, metodo, donante: s.donante, fecha: s.fecha };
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
    const f = a.partoProbable ?? (a.fechaServicio && /preñ/i.test(a.estadoRepro) ? sumarDias(a.fechaServicio, 283) : null);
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
