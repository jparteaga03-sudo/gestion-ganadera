// Vacunas obligatorias (v0.9): el calendario sanitario de la cabaña como reglas. Cada regla dice a quiénes (sexo,
// categorías, raza, «sin tal vacuna»), con qué productos se reconoce lo aplicado (palabras del nombre, sin importar
// mayúsculas ni tildes, o el tipo del producto) y la serie de dosis: la 1.ª en una ventana de edad (o antes del
// servicio), la 2.ª N–M días después de la anterior y luego un refuerzo cada N días (o antes de cada servicio). Con lo
// aplicado en SANIDAD se alerta sí o sí, de lo más urgente a lo menos: las vencidas, las que ya se pueden aplicar y
// las de los próximos 30 días («Tienes 12 terneras a las que ya les puedes aplicar la vacuna de brucelosis cepa 19»).
import { edadMeses } from './sanidad.ts';
import { diasEntre, sumarDias } from './texto.ts';

export interface DosisRegla {
  /** «1.ª dosis», «Refuerzo». */
  nombre: string;
  /** Ventana de edad en meses cumplidos (hasta inclusive: «3 a 8 meses» llega hasta el día antes de cumplir 9). */
  edadDesde: number | null;
  edadHasta: number | null;
  /** Días después de la dosis anterior. */
  diasDesde: number | null;
  diasHasta: number | null;
  /** Días antes del servicio (60 y 30: entre 60 y 30 días antes). Sin fecha de servicio, desde la edad de servicio de la regla. */
  antesServicioDesde: number | null;
  antesServicioHasta: number | null;
}

export interface ReglaVacuna {
  id: string;
  /** Nombre completo: «Clostridiales (polivalente: carbunco sintomático, edema maligno, enterotoxemia)». */
  vacuna: string;
  /** Nombre corto para las alertas: «clostridiales». */
  corto: string;
  /** A quiénes, en palabras (si está vacío se arma solo). */
  quienes: string;
  /** '' = machos y hembras. */
  sexo: '' | 'Hembra' | 'Macho';
  /** Vacío = todas las categorías. */
  categorias: string[];
  /** Vacío = todas las razas. */
  raza: string;
  /** Solo los que NO tienen ninguna aplicación de estas otras reglas (RB51: sin B19). */
  sinReglas: string[];
  /** Palabras del nombre del producto (cualquiera); las de 3 letras o menos, como palabra entera. */
  palabras: string[];
  /** Palabras que lo descartan (B19: «RB51»). */
  excluir: string[];
  /** También cuenta todo producto de este tipo de SANIDAD («Desparasitación»); vacío = solo por palabras. */
  tipoProducto: string;
  dosis: DosisRegla[];
  /** Después de la serie, refuerzo cada N días (null = no se repite). */
  cadaDias: number | null;
  /** El refuerzo también toca entre 60 y 30 días antes de cada servicio programado. */
  refuerzoAntesServicio: boolean;
  /** Edad habitual de servicio (meses) cuando no hay un servicio programado. */
  edadServicioMeses: number | null;
  /** Fuera de la ventana ya no se aplica (B19): pasada la edad, no alerta. */
  soloEnVentana: boolean;
  nota: string;
  porConfirmar: boolean;
  activa: boolean;
}

export interface AnimalVacuna {
  id: string;
  estado: string;
  sexo: string;
  categoria: string;
  raza: string;
  nacimiento: string | null;
}

/** Una aplicación de SANIDAD con lo que se sabe de su producto. */
export interface AplicacionVacuna {
  animalId: string;
  fecha: string | null;
  /** Nombre y clave del producto (y el texto del Excel) para reconocerlo por palabras. */
  producto: string;
  tipoProducto: string;
}

export type EstadoVacuna = 'vencida' | 'ya' | 'pronto' | 'fuera' | 'sinFecha' | 'alDia';

export interface AnimalTocaVacuna<A> {
  a: A;
  estado: EstadoVacuna;
  meses: number | null;
  /** Qué dosis le toca (índice en `dosis`; igual al largo = refuerzo periódico). */
  dosis: number;
  dosisTxt: string;
  /** Última aplicación de esta vacuna (null: ninguna; «0000-01-01»: aplicada sin fecha). */
  ultima: string | null;
  /** Desde cuándo se le puede aplicar. */
  desde: string | null;
  /** Hasta cuándo (null: sin límite). */
  hasta: string | null;
  /** Días de atraso (vencidas). */
  atraso: number;
}

export interface ResultadoRegla<A> {
  regla: ReglaVacuna;
  vencidas: AnimalTocaVacuna<A>[];
  ya: AnimalTocaVacuna<A>[];
  pronto: AnimalTocaVacuna<A>[];
  /** Fuera de la edad sin la vacuna (o sin registro desde hace mucho): no alerta, se puede revisar. */
  fuera: AnimalTocaVacuna<A>[];
  sinFecha: AnimalTocaVacuna<A>[];
  alDia: number;
  universo: number;
}

export interface OpcionesEvaluar {
  /** Todas las reglas (para «sin B19»). */
  reglas?: ReglaVacuna[];
  /** Próximo servicio programado de cada animal (campaña reproductiva o Día 0). */
  servicios?: Map<string, string>;
  /** Días de aviso para «próximas» (30). */
  avisoDias?: number;
  /** Una ventana de edad o de días vencida hace más de esto pasa a «fuera» (180). */
  toleranciaDias?: number;
}

const D = (x: Partial<DosisRegla> & { nombre: string }): DosisRegla => ({ edadDesde: null, edadHasta: null, diasDesde: null, diasHasta: null, antesServicioDesde: null, antesServicioHasta: null, ...x });
const BASE = { sexo: '' as const, categorias: [], raza: '', sinReglas: [], excluir: [], tipoProducto: '', cadaDias: null, refuerzoAntesServicio: false, edadServicioMeses: null, soloEnVentana: false, porConfirmar: false, activa: true, quienes: '' };

/** Calendario de la cabaña (25/10/2026), sembrado por la migración 0019; se edita en SANIDAD › Vacunas obligatorias. */
export const REGLAS_BASE: ReglaVacuna[] = [
  {
    ...BASE, id: 'regla-clostridiales', vacuna: 'Clostridiales (polivalente: carbunco sintomático, edema maligno, enterotoxemia)', corto: 'clostridiales',
    palabras: ['clostrid', 'polivalente', 'carbunc', 'mancha', 'edema', 'enterotox'],
    dosis: [D({ nombre: '1.ª dosis', edadDesde: 2, edadHasta: 3 }), D({ nombre: 'Refuerzo', diasDesde: 21, diasHasta: 30 })],
    nota: 'Es clave en el oriente.',
  },
  {
    ...BASE, id: 'regla-rabia', vacuna: 'Rabia paresiante', corto: 'rabia', palabras: ['rabia'],
    dosis: [D({ nombre: '1.ª dosis', edadDesde: 3, edadHasta: 4 }), D({ nombre: 'Refuerzo', diasDesde: 30, diasHasta: 45 })], cadaDias: 365,
    nota: 'Endémica en Santa Cruz y Beni por el murciélago vampiro (Desmodus).',
  },
  {
    ...BASE, id: 'regla-brucelosis-c19', vacuna: 'Brucelosis cepa 19 (B19)', corto: 'brucelosis cepa 19', sexo: 'Hembra', quienes: 'Solo hembras (no vacunar machos)',
    palabras: ['b19', 'cepa 19', 'cepa19', 'brucel'], excluir: ['rb51', 'rb 51', 'rb-51'], soloEnVentana: true,
    dosis: [D({ nombre: 'Dosis única', edadDesde: 3, edadHasta: 8 })],
    nota: 'No vacunar machos. Identificar a las vacunadas.',
  },
  {
    ...BASE, id: 'regla-brucelosis-rb51', vacuna: 'Brucelosis RB51', corto: 'brucelosis RB51', sexo: 'Hembra', quienes: 'Hembras mayores de 8 meses sin B19 ni RB51',
    palabras: ['rb51', 'rb 51', 'rb-51'], sinReglas: ['regla-brucelosis-c19'],
    dosis: [D({ nombre: 'Dosis única', edadDesde: 9 })],
    nota: '',
  },
  {
    ...BASE, id: 'regla-reproductiva', vacuna: 'Vacuna reproductiva: IBR, DVB, leptospirosis', corto: 'la reproductiva (IBR, DVB, leptospirosis)',
    quienes: 'Hembras de reemplazo (nulíparas) y reproductores (vacas y toros)', categorias: ['Nulípara', 'Primípara', 'Multípara', 'Toro'],
    palabras: ['ibr', 'dvb', 'bvd', 'lepto', 'reproductiva'],
    dosis: [D({ nombre: '1.ª dosis (60 días antes del servicio)', antesServicioDesde: 60, antesServicioHasta: 30 }), D({ nombre: '2.ª dosis (30 días antes del servicio)', diasDesde: 21, diasHasta: 35 })],
    cadaDias: 365, refuerzoAntesServicio: true, edadServicioMeses: 18,
    nota: 'La primera vez, dos dosis: a los 60 y a los 30 días antes del primer servicio. Después, refuerzo anual antes de la monta.',
  },
];

export const norm = (x: string) => x.toUpperCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ').trim();

/** El texto tiene la palabra: las cortas (≤ 3 letras, como «IBR» o «B19») como palabra entera. */
export function tienePalabra(texto: string, palabra: string): boolean {
  const t = norm(texto), p = norm(palabra);
  if (!p) return false;
  if (p.replace(/[^A-Z0-9]/g, '').length <= 3) return new RegExp(`(^|[^A-Z0-9])${p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}($|[^A-Z0-9])`).test(t);
  return t.includes(p);
}

/** La aplicación es de la vacuna de esta regla (por palabras o por tipo, y sin las palabras que la excluyen). */
export function esDeRegla(r: ReglaVacuna, ap: AplicacionVacuna): boolean {
  if (r.excluir.some((p) => tienePalabra(ap.producto, p))) return false;
  if (r.tipoProducto && norm(ap.tipoProducto) === norm(r.tipoProducto)) return true;
  return r.palabras.some((p) => tienePalabra(ap.producto, p));
}

/** El animal entra en la regla: activo, del sexo, de una de las categorías y de la raza (si se pusieron). */
export function entraEnRegla(r: ReglaVacuna, a: AnimalVacuna): boolean {
  if (a.estado !== 'Activo') return false;
  if (r.sexo && a.sexo !== r.sexo) return false;
  if (r.categorias.length && !r.categorias.some((c) => norm(c) === norm(a.categoria))) return false;
  if (r.raza.trim() && !norm(a.raza).includes(norm(r.raza))) return false;
  return true;
}

/** Fecha en que cumple `m` meses. */
export function cumpleMeses(nac: string, m: number): string {
  const [y, mm, d] = nac.split('-').map(Number);
  const t = y * 12 + (mm - 1) + Math.floor(m);
  const ny = Math.floor(t / 12), nm = (t % 12) + 1;
  const ult = new Date(Date.UTC(ny, nm, 0)).getUTCDate();
  const base = `${ny}-${String(nm).padStart(2, '0')}-${String(Math.min(d, ult)).padStart(2, '0')}`;
  const extra = Math.round((m - Math.floor(m)) * 30);
  return extra ? sumarDias(base, extra) : base;
}

const SIN_FECHA = '0000-01-01';
/** Categorías de animales grandes: sin fecha de nacimiento, ya pasaron una ventana de terneros. */
const ADULTAS = new Set(['NULIPARA', 'PRIMIPARA', 'MULTIPARA', 'TORO', 'TORILLO']);
const minF = (a: string | null, b: string | null) => (!a ? b : !b ? a : a < b ? a : b);

/** Qué le toca a un animal con una regla, con sus aplicaciones de esa vacuna (fechas; «0000-01-01» = sin fecha). */
export function estadoVacuna<A extends AnimalVacuna>(r: ReglaVacuna, a: A, fechas: string[], hoy: string, op: OpcionesEvaluar = {}): AnimalTocaVacuna<A> {
  const aviso = op.avisoDias ?? 30, tol = op.toleranciaDias ?? 180;
  const apl = [...fechas].sort();
  const ultima = apl.length ? apl[apl.length - 1] : null;
  const meses = a.nacimiento ? edadMeses(a.nacimiento, hoy) : null;
  const servicio = op.servicios?.get(a.id) ?? null;
  // Primera aplicación registrada ya de grande (6 meses después de la ventana de la 1.ª dosis): se vacunó antes de los
  // registros; la serie se toma como hecha y solo cuenta el refuerzo periódico (si no, un trabajo de todo el hato
  // pediría el «refuerzo de la primovacunación» a cada vaca adulta).
  const d0 = r.dosis[0];
  const serieVieja = !!d0 && d0.edadHasta !== null && apl.length > 0 && (a.nacimiento
    ? apl[0] !== SIN_FECHA && diasEntre(sumarDias(cumpleMeses(a.nacimiento, Math.floor(d0.edadHasta) + 1), -1), apl[0]) > tol
    : d0.edadHasta <= 12 && ADULTAS.has(norm(a.categoria)));
  const k = serieVieja ? r.dosis.length : Math.min(apl.length, r.dosis.length);
  const dosisTxt = k < r.dosis.length ? r.dosis[k].nombre : 'Refuerzo';
  const sal = (estado: EstadoVacuna, desde: string | null = null, hasta: string | null = null, atraso = 0): AnimalTocaVacuna<A> =>
    ({ a, estado, meses, dosis: k, dosisTxt, ultima, desde, hasta, atraso });
  /** Estado por ventana [ini, fin]; `periodico`: vencida sin tolerancia (un refuerzo anual atrasado sigue haciendo falta). */
  const porVentana = (ini: string, fin: string | null, periodico: boolean, soloVentana: boolean): AnimalTocaVacuna<A> => {
    if (hoy < ini) return diasEntre(hoy, ini) <= aviso ? sal('pronto', ini, fin) : sal('alDia', ini, fin);
    if (!fin || hoy <= fin) return sal('ya', ini, fin);
    if (soloVentana) return sal('fuera', ini, fin);
    const atraso = diasEntre(fin, hoy);
    if (periodico || atraso <= tol) return sal('vencida', ini, fin, atraso);
    return sal('fuera', ini, fin, atraso);
  };
  if (k < r.dosis.length) {
    const d = r.dosis[k];
    const prev = k > 0 ? apl[k - 1] : null;
    if (d.antesServicioDesde !== null) {
      if (servicio) {
        const ini = sumarDias(servicio, -d.antesServicioDesde);
        const fin = sumarDias(servicio, -(d.antesServicioHasta ?? 0));
        return porVentana(ini, fin, false, false);
      }
      if (r.edadServicioMeses !== null) {
        if (!a.nacimiento) return sal('sinFecha');
        return porVentana(sumarDias(cumpleMeses(a.nacimiento, r.edadServicioMeses), -d.antesServicioDesde), null, false, false);
      }
      return sal('ya', hoy, null);
    }
    if (d.diasDesde !== null) {
      if (!prev || prev === SIN_FECHA) return sal('alDia');
      let fin: string | null = sumarDias(prev, d.diasHasta ?? d.diasDesde);
      if (servicio && servicio > prev) fin = minF(fin, servicio);
      return porVentana(sumarDias(prev, d.diasDesde), fin, false, false);
    }
    if (d.edadDesde !== null || d.edadHasta !== null) {
      if (!a.nacimiento) return d.edadHasta !== null && d.edadHasta <= 12 && ADULTAS.has(norm(a.categoria)) ? sal('fuera') : sal('sinFecha');
      const ini = d.edadDesde !== null ? cumpleMeses(a.nacimiento, d.edadDesde) : a.nacimiento;
      const fin = d.edadHasta !== null ? sumarDias(cumpleMeses(a.nacimiento, Math.floor(d.edadHasta) + 1), -1) : null;
      return porVentana(ini, fin, false, r.soloEnVentana);
    }
    return sal('ya', hoy, null);
  }
  // serie completa: refuerzo periódico
  if (!r.cadaDias && !r.refuerzoAntesServicio) return sal('alDia');
  if (!ultima || ultima === SIN_FECHA) return sal('alDia');
  let ini: string | null = r.cadaDias ? sumarDias(ultima, r.cadaDias) : null;
  let fin: string | null = null;
  if (r.refuerzoAntesServicio && servicio && servicio > ultima && diasEntre(ultima, servicio) > 60) {
    const iniS = sumarDias(servicio, -60);
    if (!ini || iniS <= ini) { ini = iniS; fin = sumarDias(servicio, -30); }
  }
  if (!ini) return sal('alDia');
  if (!fin) {
    if (hoy < ini) return diasEntre(hoy, ini) <= aviso ? sal('pronto', ini, null) : sal('alDia', ini, null);
    return ini === hoy ? sal('ya', ini, null) : sal('vencida', ini, null, diasEntre(ini, hoy));
  }
  return porVentana(ini, fin, true, false);
}

/** Aplica una regla a todo el hato. */
export function evaluarRegla<A extends AnimalVacuna>(r: ReglaVacuna, animales: A[], aplicaciones: AplicacionVacuna[], hoy: string, op: OpcionesEvaluar = {}): ResultadoRegla<A> {
  const out: ResultadoRegla<A> = { regla: r, vencidas: [], ya: [], pronto: [], fuera: [], sinFecha: [], alDia: 0, universo: 0 };
  if (!r.activa) return out;
  const por = new Map<string, string[]>();
  const otras = (op.reglas ?? []).filter((x) => r.sinReglas.includes(x.id));
  const excluidos = new Set<string>();
  for (const ap of aplicaciones) {
    if (esDeRegla(r, ap)) {
      const l = por.get(ap.animalId) ?? [];
      l.push(ap.fecha ?? SIN_FECHA);
      por.set(ap.animalId, l);
    } else if (otras.some((o) => esDeRegla(o, ap))) excluidos.add(ap.animalId);
  }
  for (const a of animales) {
    if (!entraEnRegla(r, a)) continue;
    if (excluidos.has(a.id) && !por.has(a.id)) continue; // RB51: las que ya tienen B19 no entran
    out.universo++;
    const x = estadoVacuna(r, a, por.get(a.id) ?? [], hoy, op);
    if (x.estado === 'vencida') out.vencidas.push(x);
    else if (x.estado === 'ya') out.ya.push(x);
    else if (x.estado === 'pronto') out.pronto.push(x);
    else if (x.estado === 'fuera') out.fuera.push(x);
    else if (x.estado === 'sinFecha') out.sinFecha.push(x);
    else out.alDia++;
  }
  out.vencidas.sort((p, q) => q.atraso - p.atraso);
  out.ya.sort((p, q) => (p.hasta ?? '9999').localeCompare(q.hasta ?? '9999') || (q.meses ?? -1) - (p.meses ?? -1));
  out.pronto.sort((p, q) => (p.desde ?? '').localeCompare(q.desde ?? ''));
  return out;
}

/** Todas las reglas activas. */
export function evaluarReglas<A extends AnimalVacuna>(reglas: ReglaVacuna[], animales: A[], aplicaciones: AplicacionVacuna[], hoy: string, op: OpcionesEvaluar = {}): ResultadoRegla<A>[] {
  return reglas.filter((r) => r.activa).map((r) => evaluarRegla(r, animales, aplicaciones, hoy, { ...op, reglas }));
}

/** Cómo nombrar a los animales: «terneras», «terneros», «hembras», «machos» o «animales». */
export function quienesDe(r: ReglaVacuna, n: number, dosis = 0, jovenes?: boolean): string {
  const uno = n === 1;
  const d = r.dosis[dosis];
  const joven = jovenes ?? (!!d && dosis < r.dosis.length && ((d.edadHasta !== null && d.edadHasta <= 12) || (dosis > 0 && r.dosis[0].edadHasta !== null && r.dosis[0].edadHasta <= 12)));
  if (r.sexo === 'Hembra') return joven ? (uno ? 'ternera' : 'terneras') : (uno ? 'hembra' : 'hembras');
  if (r.sexo === 'Macho') return joven ? (uno ? 'ternero' : 'terneros') : (uno ? 'macho' : 'machos');
  return joven ? (uno ? 'ternero' : 'terneros') : (uno ? 'animal' : 'animales');
}

export type NivelAlerta = 'vencida' | 'ya' | 'pronto';

export interface LineaAlerta {
  regla: ReglaVacuna;
  nivel: NivelAlerta;
  n: number;
  texto: string;
}

const esFem = (q: string) => /as?$/.test(q);
/** Todos tienen 12 meses o menos: «terneros»; si no, «animales». */
const sonJovenes = <A>(l: AnimalTocaVacuna<A>[]) => l.length > 0 && l.every((x) => x.meses !== null && x.meses <= 12);
const deLa = (r: ReglaVacuna, refuerzo: boolean) => {
  const c = (r.corto || r.vacuna).trim();
  const cc = c.charAt(0).toLowerCase() + c.slice(1);
  if (/^la /i.test(cc)) return refuerzo ? `el refuerzo de ${cc}` : cc;
  return refuerzo ? `el refuerzo de ${cc}` : `la vacuna de ${cc}`;
};

/** Grupos de una lista por dosis (1.ª dosis o refuerzo), para el texto. */
function porDosis<A>(l: AnimalTocaVacuna<A>[]): { refuerzo: boolean; l: AnimalTocaVacuna<A>[] }[] {
  const ini = l.filter((x) => x.dosis === 0), ref = l.filter((x) => x.dosis > 0);
  return [{ refuerzo: false, l: ini }, { refuerzo: true, l: ref }].filter((g) => g.l.length);
}

/** Las líneas de alerta de una regla, de la más urgente a la menos. */
export function lineasAlerta<A>(res: ResultadoRegla<A>): LineaAlerta[] {
  const r = res.regla;
  const out: LineaAlerta[] = [];
  const fmtN = (n: number) => n.toLocaleString('es-BO');
  for (const g of porDosis(res.vencidas)) {
    const n = g.l.length, q = quienesDe(r, n, g.l[0].dosis, sonJovenes(g.l));
    const max = Math.max(...g.l.map((x) => x.atraso));
    out.push({ regla: r, nivel: 'vencida', n, texto: `${fmtN(n)} ${q} ${n === 1 ? 'necesita' : 'necesitan'} ${deLa(r, g.refuerzo)} (${n === 1 ? 'venció' : 'la más atrasada venció'} hace ${fmtN(max)} ${max === 1 ? 'día' : 'días'}).` });
  }
  for (const g of porDosis(res.ya)) {
    const n = g.l.length, q = quienesDe(r, n, g.l[0].dosis, sonJovenes(g.l)), f = esFem(q);
    out.push({ regla: r, nivel: 'ya', n, texto: n === 1 ? `Tienes 1 ${q} ${f ? 'a la' : 'al'} que ya le puedes aplicar ${deLa(r, g.refuerzo)}.` : `Tienes ${fmtN(n)} ${q} a ${f ? 'las' : 'los'} que ya les puedes aplicar ${deLa(r, g.refuerzo)}.` });
  }
  if (res.pronto.length) {
    const n = res.pronto.length, q = quienesDe(r, n, res.pronto[0].dosis, sonJovenes(res.pronto));
    out.push({ regla: r, nivel: 'pronto', n, texto: `A ${fmtN(n)} ${q} les toca ${deLa(r, res.pronto.every((x) => x.dosis > 0))} en los próximos 30 días.` });
  }
  return out;
}

/** Todas las alertas de todas las reglas: vencidas primero, después las que ya se pueden aplicar y al final las próximas. */
export function alertasVacunas<A>(rs: ResultadoRegla<A>[]): LineaAlerta[] {
  const orden: Record<NivelAlerta, number> = { vencida: 0, ya: 1, pronto: 2 };
  return rs.flatMap(lineasAlerta).sort((a, b) => orden[a.nivel] - orden[b.nivel] || b.n - a.n);
}

/** Compatibilidad: «Tienes 12 terneras a las que ya les puedes aplicar la vacuna de brucelosis cepa 19.» */
export function textoAlerta(r: ReglaVacuna, n: number): string {
  const q = quienesDe(r, n), f = esFem(q);
  return n === 1 ? `Tienes 1 ${q} ${f ? 'a la' : 'al'} que ya le puedes aplicar ${deLa(r, false)}.` : `Tienes ${n.toLocaleString('es-BO')} ${q} a ${f ? 'las' : 'los'} que ya les puedes aplicar ${deLa(r, false)}.`;
}

const fmtNum = (n: number) => String(n).replace('.', ',');

/** Una dosis en palabras: «2 a 3 meses», «21 a 30 días después», «60 a 30 días antes del servicio». */
export function textoDosis(d: DosisRegla, r?: ReglaVacuna): string {
  if (d.antesServicioDesde !== null) return `${d.antesServicioDesde} a ${d.antesServicioHasta ?? 0} días antes del servicio${r?.edadServicioMeses ? ` (sin servicio programado: a los ${fmtNum(r.edadServicioMeses)} meses)` : ''}`;
  if (d.diasDesde !== null) return d.diasHasta !== null && d.diasHasta !== d.diasDesde ? `${d.diasDesde} a ${d.diasHasta} días después` : `a los ${d.diasDesde} días`;
  if (d.edadDesde !== null && d.edadHasta !== null) return `${fmtNum(d.edadDesde)} a ${fmtNum(d.edadHasta)} meses`;
  if (d.edadDesde !== null) return `desde ${fmtNum(d.edadDesde)} meses`;
  if (d.edadHasta !== null) return `hasta ${fmtNum(d.edadHasta)} meses`;
  return 'cuando sea';
}

/** Quiénes y cuándo, en una línea: «Solo hembras (no vacunar machos) · Dosis única: 3 a 8 meses». */
export function textoRegla(r: ReglaVacuna): string {
  const p: string[] = [];
  if (r.quienes.trim()) p.push(r.quienes.trim());
  else {
    p.push(r.sexo === 'Hembra' ? 'Hembras' : r.sexo === 'Macho' ? 'Machos' : 'Machos y hembras');
    if (r.categorias.length) p.push(r.categorias.join(', '));
  }
  if (r.raza.trim()) p.push(r.raza.trim());
  p.push(r.dosis.map((d) => `${d.nombre}: ${textoDosis(d, r)}`).join('; '));
  if (r.cadaDias) p.push(r.cadaDias === 365 ? 'Luego cada año' : `Luego cada ${r.cadaDias} días`);
  if (r.refuerzoAntesServicio) p.push('Y antes de cada servicio programado');
  return p.join(' · ');
}

/** Errores de una regla antes de guardarla (vacío = está bien). */
export function validarRegla(r: ReglaVacuna): string[] {
  const err: string[] = [];
  if (!r.vacuna.trim()) err.push('Escribe el nombre de la vacuna.');
  if (!r.palabras.some((p) => p.trim()) && !r.tipoProducto) err.push('Pon al menos una palabra del nombre del producto (así se sabe a quién ya se le aplicó).');
  if (!r.dosis.length) err.push('Pon al menos una dosis.');
  r.dosis.forEach((d, i) => {
    const n = `Dosis ${i + 1}`;
    const algo = d.edadDesde !== null || d.edadHasta !== null || d.diasDesde !== null || d.antesServicioDesde !== null;
    if (!algo) err.push(`${n}: pon una edad, los días después de la anterior o los días antes del servicio.`);
    if (i === 0 && d.diasDesde !== null) err.push('La 1.ª dosis no puede ir «días después de la anterior».');
    if ([d.edadDesde, d.edadHasta, d.diasDesde, d.diasHasta, d.antesServicioDesde, d.antesServicioHasta].some((x) => x !== null && (!Number.isFinite(x) || x < 0))) err.push(`${n}: los números no pueden ser negativos.`);
    if (d.edadDesde !== null && d.edadHasta !== null && d.edadHasta < d.edadDesde) err.push(`${n}: la edad «hasta» es menor que «desde».`);
    if (d.diasDesde !== null && d.diasHasta !== null && d.diasHasta < d.diasDesde) err.push(`${n}: los días «hasta» son menos que «desde».`);
    if (d.antesServicioDesde !== null && d.antesServicioHasta !== null && d.antesServicioHasta > d.antesServicioDesde) err.push(`${n}: antes del servicio va de más días a menos (60 a 30).`);
  });
  if (r.cadaDias !== null && r.cadaDias <= 0) err.push('«Cada cuántos días» debe ser mayor que cero.');
  return err;
}

// ---------------------------------------------------------------- filas de la base (lib.rs y la base simulada)

type FilaBD = Record<string, unknown>;
const lista = (v: unknown): string[] => { try { const x = JSON.parse(String(v ?? '[]')); return Array.isArray(x) ? x.map(String) : []; } catch { return []; } };
const numO = (v: unknown): number | null => (v === null || v === undefined || v === '' ? null : Number.isFinite(Number(v)) ? Number(v) : null);

export function reglaAFila(r: ReglaVacuna): FilaBD {
  return {
    vacuna: r.vacuna.trim(), corto: r.corto.trim(), quienes: r.quienes.trim(), sexo: r.sexo, categorias: JSON.stringify(r.categorias), raza: r.raza.trim(),
    sin_reglas: JSON.stringify(r.sinReglas), palabras: JSON.stringify(r.palabras.map((p) => p.trim()).filter(Boolean)), excluir: JSON.stringify(r.excluir.map((p) => p.trim()).filter(Boolean)),
    tipo_producto: r.tipoProducto, dosis: JSON.stringify(r.dosis), cada_dias: r.cadaDias, refuerzo_antes_servicio: r.refuerzoAntesServicio ? 1 : 0,
    edad_servicio_meses: r.edadServicioMeses, solo_en_ventana: r.soloEnVentana ? 1 : 0, nota: r.nota.trim(), por_confirmar: r.porConfirmar ? 1 : 0, activa: r.activa ? 1 : 0,
  };
}

export function reglaDeFila(f: FilaBD): ReglaVacuna {
  let dosis: DosisRegla[] = [];
  try {
    const x = JSON.parse(String(f.dosis ?? '[]'));
    if (Array.isArray(x)) dosis = x.map((d: Record<string, unknown>) => D({ nombre: String(d.nombre ?? ''), edadDesde: numO(d.edadDesde), edadHasta: numO(d.edadHasta), diasDesde: numO(d.diasDesde), diasHasta: numO(d.diasHasta), antesServicioDesde: numO(d.antesServicioDesde), antesServicioHasta: numO(d.antesServicioHasta) }));
  } catch { dosis = []; }
  const sexo = String(f.sexo ?? '');
  return {
    id: String(f.id), vacuna: String(f.vacuna ?? ''), corto: String(f.corto ?? ''), quienes: String(f.quienes ?? ''), sexo: sexo === 'Hembra' || sexo === 'Macho' ? sexo : '',
    categorias: lista(f.categorias), raza: String(f.raza ?? ''), sinReglas: lista(f.sin_reglas), palabras: lista(f.palabras), excluir: lista(f.excluir),
    tipoProducto: String(f.tipo_producto ?? ''), dosis, cadaDias: numO(f.cada_dias), refuerzoAntesServicio: Number(f.refuerzo_antes_servicio) === 1,
    edadServicioMeses: numO(f.edad_servicio_meses), soloEnVentana: Number(f.solo_en_ventana) === 1, nota: String(f.nota ?? ''),
    porConfirmar: Number(f.por_confirmar) === 1, activa: Number(f.activa ?? 1) === 1,
  };
}
