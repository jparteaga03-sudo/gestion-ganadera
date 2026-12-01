// ASOCEBÚ: reglas puras para las comunicaciones de servicio (CDS) y de nacimiento (CDN), los plazos, la numeración, el
// estado de registro de cada animal (RGN y RGD son etapas distintas) y la calificación de las donantes.
// Decisiones del dueño (25/10/2026): solo entran los cruzamientos con padre Y madre con registro (RGD, L.A., arete
// ASOCEBÚ de Girolando, Holstein ASOCRALE y RGN cuentan); en la CDS va todo servicio aunque el diagnóstico salga vacía;
// plazo de 15 días desde el servicio (CDS) y de 45 días desde el primer nacimiento de la camada (CDN), decisión del
// 25/10/2026; categoría siempre «PO»; numeración
// independiente por documento, método y raza (el primero lo escribe el dueño y la app propone el siguiente).
import type { AnimalFamilia, Familia } from './familia.ts';
import { claveRegistro, metodoConcepcion } from './familia.ts';
import type { Celda, Fecha, Libro } from './texto.ts';
import { esFechaCelda, fmt, s, sumarDias, diasEntre } from './texto.ts';
import { normTitulo } from './columnas.ts';
import { limpiarToro, toroKey } from './importador.ts';
import type { Cruzas } from './razaCria.ts';
import { RAZA_POR_DEFINIR, razaDeCria, textoFalta } from './razaCria.ts';

export const CRIADOR = {
  nombre: 'Agustin Adolfo Landivar Olmos',
  cabana: 'EL REINO',
  departamento: 'Santa Cruz',
  provincia: 'Ñuflo de Chavez',
  categoria: 'PO',
};
export const CODIGO_RAZA: Record<string, string> = { Nelore: 'REI', Gyr: 'REIG', Girolando: 'REIL' };
export const RAZAS_ASOCEBU = ['Nelore', 'Gyr', 'Girolando'];
/** Plazos (decisión del 25/10/2026): comunicación de servicio 15 días desde el servicio; de nacimiento 45 días desde el
 *  primer ternero de la camada. */
export const PLAZO_DIAS = { CDS: 15, CDN: 45 } as const;
/** Aviso «por vencer» cuando faltan estos días o menos. */
export const AVISO_DIAS = { CDS: 5, CDN: 10 } as const;
export type TipoComunicacion = keyof typeof PLAZO_DIAS;

export type MetodoCds = 'IA' | 'MN' | 'FIV';
export type MetodoCdn = 'IA' | 'MN' | 'TE' | 'FIV';
export const METODOS_CDS: MetodoCds[] = ['IA', 'MN', 'FIV'];
/** 25/11/2026: transferencia de embriones y FIV son lo mismo para el dueño: un solo apartado «FIV» (TE queda por lo guardado antes). */
export const METODOS_CDN: MetodoCdn[] = ['IA', 'MN', 'FIV'];
export const NOMBRE_METODO: Record<string, string> = { IA: 'Inseminación artificial', MN: 'Monta natural', TE: 'FIV', FIV: 'FIV' };
/** Filas de cada formulario oficial (las que entran en una hoja). */
export const FILAS_FORMULARIO = { 'CDS-IA': 20, 'CDS-MN': 20, 'CDS-FIV': 10, CDN: 15, 'CDN-Girolando': 15 } as const;

export interface AnimalAso extends AnimalFamilia {
  id: string;
  eid: string;
  eid4: string;
  lomo: string;
  ternero: string;
  rgn: string;
  rgd: string;
  la: string;
  areteA: string;
  tipoRegistro: string;
  raza: string;
  sexo: string;
  estado: string;
  categoria: string;
  nacimiento: string | null;
  padre: string;
  donante: string;
}

export interface EventoAso {
  id: string;
  animalId: string;
  tipo: string;
  fecha: string | null;
  titulo: string;
  resultado: string;
  toro: string;
  donante: string;
  programa: string;
  vieneDe: string | null;
  /** Raza esperada de la cría (acasalamiento) y la donante enlazada (FIV). */
  razaEsperada?: string;
  donanteId?: string | null;
  /** Nombre de una donante de otra cabaña (no está en el hato), anotado al corregir los acasalamientos (o en `datos`). */
  donanteNombre?: string;
  datos?: Record<string, unknown> | null;
}

/** ¿Tiene registro? RGD, L.A., RGN, arete ASOCEBÚ (Girolando) o Holstein ASOCRALE. */
export function tieneRegistro(a: Pick<AnimalAso, 'rgd' | 'la' | 'rgn' | 'areteA' | 'tipoRegistro'>): boolean {
  return !!(a.rgd || a.la || a.rgn || a.areteA) || a.tipoRegistro === 'Holstein (ASOCRALE)';
}

/** Raza del documento: la Holstein se insemina con Gyr (sale Girolando); las criollas sin raza definida no entran. */
export function razaAsocebu(raza: string): string {
  const r = raza.trim();
  if (r === 'Nelore' || r.startsWith('Nelore')) return 'Nelore';
  if (r === 'Gyr' || r === 'Criolla de Gyr') return 'Gyr';
  if (r === 'Girolando' || r === 'Holstein' || r === 'Criolla de Girolando' || r === 'Criolla de Holstein') return 'Girolando';
  return '';
}

/** Identificación que no cambia entre importaciones (para saber qué ya se comunicó). */
/** 25/11/2026: «PENDIENTE», «DESCONOCIDO», «S/D», «?», «-» escritos en el padre o la madre = no se sabe. */
export const sinDato = (t: string): string => (/^(pendientes?|desconocid[oa]s?|no se sabe|sin dato|s\s*\/?\s*d|n\s*\/?\s*a|\?+|-+|0+)$/i.test(t.trim()) ? '' : t.trim());

/** 25/11/2026: la receptora va en los documentos con los últimos 4 números de su chip (si no tiene chip, su lomo o registro). */
export const identReceptora = (a: Pick<AnimalAso, 'eid' | 'eid4' | 'lomo' | 'rgd' | 'la' | 'rgn' | 'ternero'>): string =>
  (a.eid.replace(/\D/g, '').length >= 4 ? a.eid.replace(/\D/g, '').slice(-4) : '') || a.eid4 || a.lomo || a.rgd || a.la || a.rgn || a.ternero || '';

export const identEstable = (a: Pick<AnimalAso, 'eid' | 'eid4' | 'ternero' | 'lomo' | 'rgd' | 'la' | 'rgn' | 'id'>): string =>
  a.eid || (a.eid4 ? '…' + a.eid4 : '') || (a.ternero ? 'T' + a.ternero : '') || (a.lomo ? 'L' + a.lomo : '') || a.rgd || a.la || a.rgn || a.id;

export interface Plazo {
  desde: Fecha;
  vence: Fecha;
  dias: number;
  estado: 'vencido' | 'por vencer' | 'a tiempo';
  /** Días de plazo que tiene ese tipo de comunicación (15 o 45). */
  plazo: number;
  tipo: TipoComunicacion;
}

/** Plazo de una comunicación: CDS 15 días desde el servicio; CDN 45 días desde el primer ternero de la camada. */
export function plazoComunicacion(tipo: TipoComunicacion, desde: Fecha, hoy: Fecha): Plazo {
  const vence = sumarDias(desde, PLAZO_DIAS[tipo]);
  const dias = diasEntre(hoy, vence);
  return { desde, vence, dias, plazo: PLAZO_DIAS[tipo], tipo, estado: dias < 0 ? 'vencido' : dias <= AVISO_DIAS[tipo] ? 'por vencer' : 'a tiempo' };
}

/** Compatibilidad: sin tipo es una comunicación de servicio (15 días). */
export const plazoDe = (desde: Fecha, hoy: Fecha, tipo: TipoComunicacion = 'CDS'): Plazo => plazoComunicacion(tipo, desde, hoy);

// ---------------------------------------------------------------- servicios con dos toros

/** Toros que mandan cuando un servicio dice dos toros juntos (decisión del 25/10/2026: «El Criador / Carcaza» = Carcaza). */
export const TOROS_PREFERIDOS = ['CARCAZA'];

/**
 * Toro de la comunicación cuando el Excel tiene dos toros juntos («El Criador / Carcaza»): si uno de ellos es Carcaza,
 * va Carcaza; si no, el dueño elige (`elegido`) y mientras tanto quedan los dos y se avisa.
 */
export function toroDeComunicacion(toro: string, elegido = ''): { toro: string; dosToros: string[] } {
  const partes = toro.split('/').map((x) => x.trim()).filter(Boolean);
  if (partes.length < 2) return { toro: toro.trim(), dosToros: [] };
  const pref = partes.find((x) => TOROS_PREFERIDOS.some((p) => x.toUpperCase().replace(/^MR\.?\s*/, '').includes(p)));
  if (pref) return { toro: pref, dosToros: [] };
  const e = partes.find((x) => x.toUpperCase() === elegido.trim().toUpperCase());
  return e ? { toro: e, dosToros: [] } : { toro: partes.join(' / '), dosToros: partes };
}

// ---------------------------------------------------------------- comunicaciones de servicio (IA y MN)

export interface FilaServicio {
  clave: string;
  animalId: string;
  fecha: Fecha;
  metodo: MetodoCds;
  raza: string;
  toro: string;
  toroRgd: string;
  rgn: string;
  rgd: string;
  la: string;
  areteA: string;
  programa: string;
  /** Resultado del diagnóstico de ese servicio (va igual a la comunicación). */
  diagnostico: string;
  /** Servicio con dos toros juntos que el dueño todavía tiene que resolver (vacío si no). */
  dosToros: string[];
  /** El toro tal como estaba en el Excel. */
  toroExcel: string;
}

export interface GrupoServicio {
  clave: string;
  metodo: MetodoCds;
  raza: string;
  toro: string;
  toroRgd: string;
  /** IA: mes del servicio (aaaa-mm). MN: período desde–hasta. */
  mes: string;
  /** IA: el día del servicio (cada fecha de trabajo es su propia comunicación, v0.9.28); MN y otros: null. */
  fecha: Fecha | null;
  desde: Fecha;
  hasta: Fecha;
  filas: FilaServicio[];
  plazo: Plazo;
  /** Toros juntos sin resolver («elige cuál va en la comunicación»). */
  dosToros: string[];
}

const esMonta = (e: EventoAso) => /MONTA|\bMN\b/i.test(e.titulo) || /MONTA/i.test(e.programa);

/** Servicios con matriz registrada y toro conocido (todos los toros de la cabaña tienen registro), sin comunicar. */
export function serviciosParaCds(animales: AnimalAso[], eventos: EventoAso[], rgdToro: (toro: string) => string, comunicadas: Set<string>, elecciones: Record<string, string> = {},
  nombreToro: (toro: string) => string = limpiarToro): FilaServicio[] {
  const porId = new Map(animales.map((a) => [a.id, a]));
  const diag = new Map<string, string>();
  for (const e of eventos) if (e.vieneDe && (e.tipo === 'diagnostico' || e.tipo === 'control')) diag.set(e.vieneDe, e.resultado);
  const filas: FilaServicio[] = [];
  const vistas = new Set<string>();
  for (const e of eventos) {
    if (e.tipo !== 'inseminacion' || !e.fecha || !e.toro.trim()) continue;
    const a = porId.get(e.animalId);
    if (!a || !tieneRegistro(a)) continue;
    const raza = razaAsocebu(a.raza);
    if (!raza) continue;
    const metodo: MetodoCds = esMonta(e) ? 'MN' : 'IA';
    const clave = `CDS|${metodo}|${identEstable(a)}|${e.fecha}`;
    if (comunicadas.has(clave)) continue;
    // v0.9.22: el mismo servicio anotado en la manga y también en el Excel (otro nombre de trabajo) va una sola vez
    if (vistas.has(clave)) continue;
    vistas.add(clave);
    // v0.9.28: el toro sin «(RGD …)» / «(sin RGD)» y con su nombre del catálogo, así es uno solo con su RGD
    const toroTxt = e.toro.split('/').map((x) => limpiarToro(x)).filter(Boolean).join(' / ');
    const t0 = toroDeComunicacion(toroTxt, elecciones[toroTxt.toUpperCase()] ?? elecciones[e.toro.trim().toUpperCase()] ?? '');
    const t = t0.dosToros.length ? t0 : { ...t0, toro: nombreToro(t0.toro) || t0.toro };
    filas.push({
      clave, animalId: a.id, fecha: e.fecha, metodo, raza, toro: t.toro, toroRgd: t.dosToros.length ? '' : rgdToro(t.toro),
      rgn: a.rgn, rgd: a.rgd || a.la, la: a.la, areteA: a.areteA, programa: e.programa, diagnostico: diag.get(e.id) ?? '',
      dosToros: t.dosToros, toroExcel: toroTxt,
    });
  }
  return filas.sort((x, y) => x.fecha.localeCompare(y.fecha));
}

/** Inseminaciones de matrices con registro que no pueden ir a la comunicación porque no tienen el toro anotado
 *  (v0.9.22: antes quedaban fuera en silencio). */
export function serviciosSinToro(animales: AnimalAso[], eventos: EventoAso[]): { animalId: string; fecha: Fecha; programa: string }[] {
  const porId = new Map(animales.map((a) => [a.id, a]));
  const vistas = new Set<string>();
  const out: { animalId: string; fecha: Fecha; programa: string }[] = [];
  for (const e of eventos) {
    if (e.tipo !== 'inseminacion' || !e.fecha || e.toro.trim()) continue;
    const a = porId.get(e.animalId);
    if (!a || !tieneRegistro(a) || !razaAsocebu(a.raza)) continue;
    // si ese día también tiene el servicio con toro (manga y Excel), no falta nada
    if (eventos.some((x) => x.tipo === 'inseminacion' && x.animalId === e.animalId && x.fecha === e.fecha && x.toro.trim())) continue;
    const k = `${e.animalId}|${e.fecha}`;
    if (vistas.has(k)) continue;
    vistas.add(k);
    out.push({ animalId: e.animalId, fecha: e.fecha, programa: e.programa });
  }
  return out.sort((x, y) => x.fecha.localeCompare(y.fecha));
}

/** Un documento por raza, toro y mes (IA: «durante el mes de … con semen del reproductor …») o por período (MN). */
export function agruparServicios(filas: FilaServicio[], hoy: Fecha): GrupoServicio[] {
  const m = new Map<string, GrupoServicio>();
  for (const f of filas) {
    // v0.9.28 (08/11/2026): una comunicación por fecha de servicio en IA (antes por mes: juntaba trabajos de días
    // distintos) y por toro del catálogo (antes «X» y «X (sin RGD)» eran dos grupos)
    const mes = f.metodo === 'IA' ? f.fecha.slice(0, 7) : f.programa || f.fecha.slice(0, 7);
    const dia = f.metodo === 'IA' ? f.fecha : null;
    const tk = f.toro.split(' / ').map(toroKey).join('/');
    const k = `${f.metodo}|${f.raza}|${tk}|${dia ?? mes}`;
    let g = m.get(k);
    if (!g) {
      g = { clave: k, metodo: f.metodo, raza: f.raza, toro: f.toro, toroRgd: f.toroRgd, mes, fecha: dia, desde: f.fecha, hasta: f.fecha, filas: [], plazo: plazoComunicacion('CDS', f.fecha, hoy), dosToros: f.dosToros };
      m.set(k, g);
    }
    g.filas.push(f);
    if (!g.toroRgd && f.toroRgd) g.toroRgd = f.toroRgd;
    if (f.fecha < g.desde) { g.desde = f.fecha; g.plazo = plazoComunicacion('CDS', f.fecha, hoy); }
    if (f.fecha > g.hasta) g.hasta = f.fecha;
  }
  return [...m.values()].sort((a, b) => a.plazo.vence.localeCompare(b.plazo.vence));
}

// ---------------------------------------------------------------- comunicación de servicio FIV (sesiones de embriones)

export interface ReceptoraEmbrion {
  animalId: string;
  fecha: Fecha | null;
}

export interface SesionEmbriones {
  id: string;
  fechaOpu: Fecha | null;
  fechaFiv: Fecha | null;
  donanteId: string;
  /** Registro de la donante cuando no está en la base (o como se escribió). */
  donanteTxt: string;
  toro: string;
  toroRgd: string;
  dosis: number | null;
  viables: number | null;
  transferidos: number | null;
  congelados: number | null;
  stock: number | null;
  receptoras: ReceptoraEmbrion[];
  empresa: string;
  nota: string;
}

/** Propuesta de sesiones a partir de las transferencias del Excel (por trabajo, donante y toro). */
export function sesionesDeTransferencias(eventos: EventoAso[], animales: AnimalAso[]): Omit<SesionEmbriones, 'id'>[] {
  const porReg = new Map<string, AnimalAso>();
  for (const a of animales) for (const r of [a.rgn, a.rgd, a.la, a.areteA]) if (r) porReg.set(claveRegistro(r), a);
  const m = new Map<string, Omit<SesionEmbriones, 'id'>>();
  for (const e of eventos) {
    // las que ya salen de una sesión anotada en la app no se vuelven a proponer
    if (e.tipo !== 'transferencia' || !e.donante.trim() || e.id.startsWith(PREFIJO_FIV)) continue;
    const k = `${e.programa}|${claveRegistro(e.donante)}|${e.toro.toUpperCase()}`;
    let x = m.get(k);
    if (!x) {
      const d = porReg.get(claveRegistro(e.donante));
      x = { fechaOpu: null, fechaFiv: null, donanteId: d?.id ?? '', donanteTxt: e.donante.trim(), toro: e.toro.trim(), toroRgd: '', dosis: null, viables: null, transferidos: 0, congelados: null, stock: null, receptoras: [], empresa: '', nota: e.programa };
      m.set(k, x);
    }
    x.receptoras.push({ animalId: e.animalId, fecha: e.fecha });
    x.transferidos = x.receptoras.length;
  }
  return [...m.values()];
}

// ---------------------------------------------------------------- CDS FIV desde las transferencias (25/11/2026)

/** Una receptora transferida que va en la CDS FIV. */
export interface TransferenciaCds {
  /** `CDS|FIV|<receptora>|<fecha>` (la misma clave que busca la CDN del ternero). */
  clave: string;
  /** Clave de la sesión de embriones de la que salió (`FIV|<sesión>`), si salió de una. */
  claveSesion: string;
  animalId: string;
  fecha: Fecha;
  donanteId: string;
  donante: string;
  toro: string;
}

/** Un acasalamiento (donante × toro) con sus receptoras. */
export interface ParTransferido { donanteId: string; donante: string; toro: string; receptoras: TransferenciaCds[]; /** Donante de otra cabaña: su nombre. */ nombre?: string }

/** Una CDS FIV por trabajo (FIV N°9…) y raza del embrión. */
export interface GrupoTransferencias {
  clave: string;
  raza: string;
  programa: string;
  desde: Fecha;
  hasta: Fecha;
  pares: ParTransferido[];
  plazo: Plazo;
  /** Transferencias sin toro anotado (van igual, con el toro vacío). */
  sinToro: number;
  /** 01/12/2026: raza «Por definir»: lo que falta (raza del toro, de la donante o el nombre de la cruza). */
  faltan?: string[];
}

/**
 * 25/11/2026 (pedido del dueño): la comunicación de servicio FIV sale solo de las TRANSFERENCIAS de embriones (del Excel,
 * de la manga o de una sesión anotada en la app); no hace falta anotar la aspiración ni la producción de embriones. Entra
 * cada transferencia con donante (la madre del embrión), una sola vez por receptora y día, que no esté comunicada.
 */
export function transferenciasParaCds(animales: AnimalAso[], eventos: EventoAso[], comunicadas: Set<string>, hoy: Fecha, razaToro: (toro: string) => string = () => '', cruzas: Cruzas = {}): GrupoTransferencias[] {
  const porId = new Map(animales.map((a) => [a.id, a]));
  const porReg = new Map<string, AnimalAso>();
  for (const a of animales) for (const r of [a.rgn, a.rgd, a.la, a.areteA]) if (r) porReg.set(claveRegistro(r), a);
  const vistas = new Set<string>();
  const m = new Map<string, GrupoTransferencias>();
  for (const e of [...eventos].sort((x, y) => (x.fecha ?? '').localeCompare(y.fecha ?? ''))) {
    if (e.tipo !== 'transferencia' || !e.fecha) continue;
    const rec = porId.get(e.animalId);
    if (!rec) continue;
    const donanteTxt = e.donante.trim();
    const don = (e.donanteId ? porId.get(e.donanteId) : undefined) ?? (donanteTxt ? porReg.get(claveRegistro(donanteTxt)) : undefined);
    if (!donanteTxt && !don) continue;
    const clave = `CDS|FIV|${identEstable(rec)}|${e.fecha}`;
    const claveSesion = claveCdsFiv(e.id);
    if (vistas.has(clave) || comunicadas.has(clave) || (claveSesion && comunicadas.has(claveSesion))) continue;
    vistas.add(clave);
    // 01/12/2026: la raza del embrión sale de la raza del toro y de la donante (antes, la de la donante o Gyr: un Gyr × Holstein
    // salía Gyr). Si falta alguna no se asume nada: «Por definir», con lo que falta, hasta completarla.
    const toro0 = limpiarToro(e.toro);
    const rc = razaDeCria(razaToro(toro0), don?.raza || String(e.datos?.razaDonante ?? ''), cruzas);
    const raza = rc.raza ? razaAsocebu(rc.raza) || rc.raza : RAZA_POR_DEFINIR;
    const programa = e.programa.trim() || `Transferencia · ${e.fecha.slice(0, 7)}`;
    const k = `${raza}|${programa}`;
    let g = m.get(k);
    if (!g) { g = { clave: k, raza, programa, desde: e.fecha, hasta: e.fecha, pares: [], plazo: plazoComunicacion('CDS', e.fecha, hoy), sinToro: 0, faltan: [] }; m.set(k, g); }
    if (!rc.raza) { const t = textoFalta(rc, toro0, donanteTxt || (don ? don.rgd || don.la || don.rgn : '')); if (!g.faltan!.includes(t)) g.faltan!.push(t); }
    const toro = limpiarToro(e.toro);
    if (!toro) g.sinToro++;
    const dk = don?.id ?? claveRegistro(donanteTxt);
    let par = g.pares.find((x) => (x.donanteId || claveRegistro(x.donante)) === dk && toroKey(x.toro) === toroKey(toro));
    if (!par) { par = { donanteId: don?.id ?? '', donante: donanteTxt || (don ? don.rgd || don.la || don.rgn : ''), toro, receptoras: [], ...(!don && (e.donanteNombre || e.datos?.donanteNombre) ? { nombre: String(e.donanteNombre || e.datos?.donanteNombre) } : {}) }; g.pares.push(par); }
    par.receptoras.push({ clave, claveSesion, animalId: rec.id, fecha: e.fecha, donanteId: don?.id ?? '', donante: par.donante, toro });
    if (e.fecha > g.hasta) g.hasta = e.fecha;
  }
  return [...m.values()].sort((a, b) => a.plazo.vence.localeCompare(b.plazo.vence));
}

/** Prefijo del id de una transferencia que sale de una sesión FIV: «fiv|<sesión>|<receptora>». */
export const PREFIJO_FIV = 'fiv|';
/** La clave de la CDS FIV de un servicio (la sesión), o vacío si el servicio no salió de una sesión. */
export const claveCdsFiv = (idServicio: string): string => (idServicio.startsWith(PREFIJO_FIV) ? `FIV|${idServicio.split('|')[1]}` : '');

/** Transferencia de embrión que sale de una sesión FIV anotada en ASOCEBÚ › Embriones FIV (una por receptora). */
export interface TransferenciaDeSesion extends EventoAso {
  /** Sesión de la que sale: su CDS FIV tiene la clave «FIV|<sesión>». */
  sesionId: string;
  donanteId: string;
}

/**
 * Las sesiones de embriones anotadas en la app como transferencias de la hoja de vida reproductiva de cada receptora
 * (para que la receptora quede «Pendiente de confirmación», NACIMIENTOS proponga donante, toro y método FIV, y la CDN
 * encuentre su CDS FIV). No repite una transferencia que ya está (la del Excel, misma receptora y fecha).
 */
export function transferenciasDeSesiones(
  sesiones: Pick<SesionEmbriones, 'id' | 'fechaOpu' | 'donanteId' | 'donanteTxt' | 'toro' | 'receptoras' | 'nota'>[],
  existentes: { animalId: string; tipo: string; fecha: string | null }[] = [],
): TransferenciaDeSesion[] {
  const ya = new Set(existentes.filter((e) => e.tipo === 'transferencia' && e.fecha).map((e) => `${e.animalId}|${e.fecha}`));
  const out: TransferenciaDeSesion[] = [];
  for (const s of sesiones) {
    const programa = s.nota.trim() || `FIV · OPU ${s.fechaOpu ? fmt(s.fechaOpu) : 'sin fecha'}`;
    for (const r of s.receptoras) {
      const fecha = r.fecha ?? (s.fechaOpu ? sumarDias(s.fechaOpu, 7) : null);
      if (!r.animalId || !fecha || ya.has(`${r.animalId}|${fecha}`)) continue;
      out.push({
        id: `${PREFIJO_FIV}${s.id}|${r.animalId}`, animalId: r.animalId, tipo: 'transferencia', fecha, resultado: 'Transferida', toro: s.toro.trim(), donante: s.donanteTxt.trim(),
        titulo: 'Transferencia de embrión' + (s.donanteTxt || s.toro ? ` · ${[s.donanteTxt.trim(), s.toro.trim()].filter(Boolean).join(' × ')}` : ''),
        programa, vieneDe: null, sesionId: s.id, donanteId: s.donanteId,
      });
    }
  }
  return out;
}

/**
 * La aspiración (OPU) de cada sesión de embriones como evento de la donante: cuenta en sus aspiraciones, en los
 * viables por aspiración y en su puntaje. No repite una aspiración que ya está (la del Excel, misma donante y fecha).
 */
export function aspiracionesDeSesiones(
  sesiones: Pick<SesionEmbriones, 'id' | 'fechaOpu' | 'donanteId' | 'donanteTxt' | 'toro' | 'viables' | 'empresa' | 'nota'>[],
  existentes: { animalId: string; tipo: string; fecha: string | null }[] = [],
): (EventoAso & { viables: number | null; empresa: string })[] {
  const ya = new Set(existentes.filter((e) => e.tipo === 'aspiracion' && e.fecha).map((e) => `${e.animalId}|${e.fecha}`));
  const vistas = new Set<string>();
  const out: (EventoAso & { viables: number | null; empresa: string })[] = [];
  for (const x of sesiones) {
    if (!x.donanteId || !x.fechaOpu) continue;
    const k = `${x.donanteId}|${x.fechaOpu}`;
    if (ya.has(k) || vistas.has(k)) continue;
    vistas.add(k);
    // la misma donante y fecha con varios toros: una sola aspiración con todos sus viables
    const viables = sesiones.filter((o) => o.donanteId === x.donanteId && o.fechaOpu === x.fechaOpu).reduce((a, o) => (o.viables === null ? a : (a ?? 0) + o.viables), null as number | null);
    out.push({
      id: `${PREFIJO_FIV}${x.id}|opu`, animalId: x.donanteId, tipo: 'aspiracion', fecha: x.fechaOpu, titulo: `Aspiración (OPU)${x.toro ? ' · FIV con ' + x.toro.trim() : ''}`,
      resultado: viables === null ? 'Aspirada' : `${viables} viables`, toro: x.toro.trim(), donante: '', programa: x.nota.trim() || `FIV · OPU ${fmt(x.fechaOpu)}`, vieneDe: null,
      viables, empresa: x.empresa,
    });
  }
  return out;
}

// ---------------------------------------------------------------- comunicaciones de nacimiento

export interface FilaNacimiento {
  clave: string;
  animalId: string;
  nacimiento: Fecha;
  sexo: string;
  raza: string;
  metodo: MetodoCdn | '';
  padre: string;
  padreRgd: string;
  /** Madre genética (donante en FIV) con su RGN y RGD; receptora si el embrión lo llevó otra vaca. */
  madreId: string;
  madreTxt: string;
  madreRgn: string;
  madreRgd: string;
  receptoraId: string;
  receptoraTxt: string;
  rgn: string;
  areteA: string;
  /** Trabajo reproductivo del que viene (la camada); vacío si no se sabe. */
  trabajo: string;
  /** Clave del servicio que lo originó (para poner el N.º de su CDS). */
  claveServicio: string;
  /**
   * Lo que falta para comunicarlo bien («falta el padre», «raza pendiente», «no se encontró la madre (chip …)»,
   * «método por definir», «murió el …»): el ternero queda en su documento, marcado, para corregirlo con el lápiz.
   */
  problemas: string[];
  muerto: boolean;
}

export interface GrupoNacimiento {
  clave: string;
  metodo: MetodoCdn | '';
  raza: string;
  trabajo: string;
  desde: Fecha;
  filas: FilaNacimiento[];
  plazo: Plazo;
}

const regTxt = (a: AnimalAso) => a.rgd || a.la || a.rgn || (a.areteA ? a.areteA : '');
const ADULTA = (a: AnimalAso) => a.sexo === 'Hembra' && a.categoria !== 'Lactante' && a.categoria !== 'Destete';
/** Días de gestación esperados y ventana en que un servicio puede ser el de este ternero. */
const GESTACION = 290;
const VENTANA = [240, 320] as const;

/** El servicio de la madre que dio este ternero: el más cercano a 290 días antes, entre 240 y 320 días. */
export function servicioDelTernero<T extends { fecha: string | null }>(servicios: T[], nacimiento: Fecha): T | null {
  let mejor: T | null = null, dist = Infinity;
  for (const e of servicios) {
    if (!e.fecha) continue;
    const d = diasEntre(e.fecha, nacimiento);
    if (d < VENTANA[0] || d > VENTANA[1]) continue;
    if (Math.abs(d - GESTACION) < dist) { dist = Math.abs(d - GESTACION); mejor = e; }
  }
  return mejor;
}

/**
 * Terneros que van en una comunicación de nacimiento: nacidos de padre y madre con registro (en FIV, la donante:
 * RGN, RGD, L.A., arete -A o ASOCRALE), que todavía no se comunicaron ni están en el archivo de terneros de ASOCEBÚ.
 * Ningún ternero registrable se pierde sin aviso: si falta el padre, la raza, el método o no se encuentra la madre, el
 * ternero igual sale, con su problema. Solo quedan fuera (sin mostrarse) los de madre encontrada y sin registro
 * (comerciales) y los de razas que ASOCEBÚ no registra. Con `hoy`, solo los nacidos en los últimos 12 meses.
 */
export function nacimientosParaCdn(
  animales: (AnimalAso & { bajaFecha?: Fecha | null })[], eventos: EventoAso[], familia: Familia, rgdToro: (toro: string) => string, comunicados: Set<string>, yaEnAsocebu: Set<string>, hoy?: Fecha,
  /** Para revisar: por qué un ternero reciente no va (comercial, raza no registrable, sin padres anotados…). */
  fuera?: (animalId: string, motivo: string) => void,
): FilaNacimiento[] {
  const porId = new Map(animales.map((a) => [a.id, a]));
  const servPor = new Map<string, EventoAso[]>();
  for (const e of eventos) if ((e.tipo === 'inseminacion' || e.tipo === 'transferencia') && e.fecha) servPor.set(e.animalId, [...(servPor.get(e.animalId) ?? []), e]);
  // para resolver una madre ambigua (dos adultas con los mismos últimos 4 del chip, o el mismo lomo)
  const adultas = animales.filter(ADULTA);
  const porReg = new Map<string, AnimalAso & { bajaFecha?: Fecha | null }>();
  for (const x of animales) for (const r of [x.rgn, x.rgd, x.la, x.areteA]) if (r) porReg.set(claveRegistro(r), x);
  const desde = hoy ? sumarDias(hoy, -365) : null;
  const filas: FilaNacimiento[] = [];
  for (const a of animales) {
    if (!a.nacimiento) continue;
    if (desde && a.nacimiento < desde) continue;
    if (yaEnAsocebu.has(a.id)) { fuera?.(a.id, 'ya está en el archivo de terneros de ASOCEBÚ'); continue; }
    const clave = `CDN|${identEstable(a)}`;
    if (comunicados.has(clave)) { fuera?.(a.id, 'ya comunicado'); continue; }
    const problemas: string[] = [];
    let madreId = familia.madreId.get(a.id);
    const donanteId = familia.donanteId.get(a.id);
    // madre no enlazada: la que tiene un servicio que corresponde a este nacimiento entre las candidatas
    if (!madreId && (a.madreEid.trim() || a.madreLid.trim())) {
      const e = a.madreEid.replace(/\D/g, '');
      const cand = adultas.filter((m) => m.id !== a.id && ((e.length >= 4 && (m.eid.endsWith(e.slice(-4)) || m.eid4 === e.slice(-4))) || (!!a.madreLid.trim() && m.lomo.trim().toUpperCase() === a.madreLid.trim().toUpperCase())));
      const conServ = cand.filter((m) => servicioDelTernero(servPor.get(m.id) ?? [], a.nacimiento!));
      if (cand.length === 1) madreId = cand[0].id;
      else if (conServ.length === 1) madreId = conServ[0].id;
    }
    const madre = madreId ? porId.get(madreId) : undefined;
    // 25/11/2026: si la madre tuvo una transferencia que da este nacimiento, es la RECEPTORA aunque tenga registro (L.A.,
    // RGD…): la madre genética es la donante (de la ficha del ternero, de la transferencia o enlazada por su registro)
    const servMadre = madre ? servicioDelTernero(servPor.get(madre.id) ?? [], a.nacimiento) : null;
    const porTransf = servMadre?.tipo === 'transferencia';
    let donante = donanteId && donanteId !== madreId ? porId.get(donanteId) : undefined;
    if (!donante && porTransf) {
      donante = (servMadre!.donanteId ? porId.get(servMadre!.donanteId) : undefined) ?? (sinDato(servMadre!.donante) ? porReg.get(claveRegistro(servMadre!.donante)) : undefined);
      if (donante?.id === madre!.id) donante = undefined;
      // la donante de la transferencia tiene que ser de la raza del ternero (si no, la cría no es de ese embrión)
      if (donante && razaAsocebu(a.raza) && razaAsocebu(donante.raza) && razaAsocebu(a.raza) !== razaAsocebu(donante.raza)) donante = undefined;
    }
    const donanteTxt = sinDato(a.donante) || (porTransf && donante ? sinDato(servMadre!.donante) : '');
    const esFiv = (!!a.donante.trim() && (!donanteId || donanteId !== madreId)) || porTransf;
    const genetica = esFiv ? donante : madre;
    if (esFiv && !genetica && !donanteTxt) {
      fuera?.(a.id, `falta la donante: su madre …${madre?.eid.slice(-4) || madre?.lomo || ''} es receptora de una transferencia (anota la donante y el padre con el lápiz)`);
      continue;
    }
    // madre encontrada y sin registro: comercial, no va (decisión del 25/10/2026)
    if (genetica && !tieneRegistro(genetica)) {
      fuera?.(a.id, `${esFiv ? 'donante' : 'madre'} ${genetica.eid ? '…' + genetica.eid.slice(-4) : genetica.lomo || genetica.id} sin registro (comercial)`);
      continue;
    }
    if (esFiv && !genetica) problemas.push(`no se encontró la donante ${donanteTxt} en la base`);
    else if (!genetica) {
      const eid = sinDato(a.madreEid), lid = sinDato(a.madreLid);
      const dato = /\d/.test(eid) ? `chip ${eid}` : lid ? `lomo ${lid}` : eid ? `dice «${eid}»` : '';
      // 25/11/2026: sin madre conocida («PENDIENTE», vacío) no va a ASOCEBÚ (hacen falta padre y madre); con la madre escrita
      // pero no encontrada en la base, va marcado para corregirlo
      if (!dato) { fuera?.(a.id, 'madre desconocida (sin madre no se presenta a ASOCEBÚ)'); continue; }
      problemas.push(`no se encontró la madre (${dato})`);
    }
    // raza: la del ternero; si está pendiente, la de la madre genética
    let raza = razaAsocebu(a.raza);
    if (!raza) {
      const pendiente = !a.raza.trim() || /pendiente|por definir/i.test(a.raza);
      if (!pendiente) { fuera?.(a.id, `raza ${a.raza} (ASOCEBÚ no la registra)`); continue; }
      raza = genetica ? razaAsocebu(genetica.raza) : '';
      problemas.push('Raza pendiente');
    }
    const servs = madreId ? servPor.get(madreId) ?? [] : [];
    const serv = servicioDelTernero(servs, a.nacimiento);
    // en la CDN el padre va tal como está en el inventario («EL CRIADOR», «DELTA EAO»): la regla de Carcaza es solo de la CDS.
    // Si el inventario no lo trae, el toro del servicio que lo dio. 25/11/2026: sin padre conocido NO va a ASOCEBÚ
    // (para presentarlo hacen falta padre y madre)
    const padre = sinDato(a.padre) || sinDato(limpiarToro(serv?.toro ?? '').split(' / ').pop()!);
    if (!padre) { fuera?.(a.id, 'toro desconocido (sin padre no se presenta a ASOCEBÚ)'); continue; }
    const m = metodoConcepcion(a, donanteId, madreId, servs);
    let metodo: MetodoCdn | '' = esFiv ? 'FIV' : m === 'IA' ? 'IA' : m === 'TE' ? 'TE' : serv ? (serv.tipo === 'transferencia' ? 'TE' : 'IA') : '';
    // camada: el servicio que corresponde al nacimiento; si no, el último trabajo de la madre antes del parto
    const ultimo = [...servs].filter((e) => e.fecha! < a.nacimiento!).sort((x, y) => x.fecha!.localeCompare(y.fecha!)).pop();
    if (!metodo && ultimo) metodo = ultimo.tipo === 'transferencia' ? 'TE' : 'IA';
    if (/MONTA|\bMN\b/i.test((serv ?? ultimo)?.programa ?? '') && !esFiv) metodo = 'MN';
    if (metodo === 'TE') metodo = 'FIV'; // TE y FIV son lo mismo (25/11/2026)
    if (!metodo) problemas.push('Método por definir');
    const trabajo = serv?.programa || ultimo?.programa || '';
    // 25/11/2026: dos crías de la misma madre (o receptora) con menos de 200 días entre sí y no mellizos: una está mal anotada
    for (const h of madreId ? familia.hijosParidos.get(madreId) ?? [] : []) {
      const o = h !== a.id ? porId.get(h) : undefined;
      if (!o?.nacimiento) continue;
      const d = Math.abs(diasEntre(o.nacimiento, a.nacimiento));
      if (d > 2 && d < 200) problemas.push(`su madre también parió al ternero ${o.ternero || '…' + o.eid.slice(-4)} el ${fmt(o.nacimiento)}: revisa cuál es la madre de cada uno`);
    }
    const muerto = a.estado === 'Muerto';
    if (muerto) problemas.push(a.bajaFecha ? `murió el ${fmt(a.bajaFecha)}` : 'murió');
    filas.push({
      clave, animalId: a.id, nacimiento: a.nacimiento, sexo: a.sexo, raza, metodo, padre, padreRgd: padre ? rgdToro(padre) : '',
      madreId: genetica?.id ?? '', madreTxt: genetica ? regTxt(genetica) || genetica.eid : esFiv ? donanteTxt : a.madreEid.trim() || a.madreLid.trim(),
      madreRgn: genetica?.rgn ?? '', madreRgd: genetica ? genetica.rgd || genetica.la || genetica.areteA : esFiv ? donanteTxt : '',
      receptoraId: metodo === 'FIV' ? madre?.id ?? '' : '', receptoraTxt: metodo === 'FIV' ? (madre ? identReceptora(madre) : '') : '',
      rgn: a.rgn, areteA: a.areteA, trabajo,
      claveServicio: serv && claveCdsFiv(serv.id) ? claveCdsFiv(serv.id) : serv && madre ? `CDS|${serv.tipo === 'inseminacion' ? 'IA' : 'FIV'}|${identEstable(madre)}|${serv.fecha}` : '',
      problemas, muerto,
    });
  }
  return filas.sort((x, y) => x.nacimiento.localeCompare(y.nacimiento));
}

const DIAS_CAMADA = 20;

/**
 * Un documento por raza, método y camada (trabajo reproductivo). Un ternero sin trabajo conocido va con la camada de
 * su raza (y su método, si se sabe) que nació a ±20 días de él; si no hay, con los demás sin trabajo nacidos a ±20 días.
 * El plazo corre desde el primer ternero de la camada.
 */
export function agruparNacimientos(filas: FilaNacimiento[], hoy: Fecha): GrupoNacimiento[] {
  const m = new Map<string, GrupoNacimiento>();
  const poner = (k: string, base: Omit<GrupoNacimiento, 'filas' | 'plazo' | 'desde' | 'clave'>, f: FilaNacimiento) => {
    let g = m.get(k);
    if (!g) { g = { clave: k, ...base, desde: f.nacimiento, filas: [], plazo: plazoComunicacion('CDN', f.nacimiento, hoy) }; m.set(k, g); }
    g.filas.push(f);
    if (f.nacimiento < g.desde) { g.desde = f.nacimiento; g.plazo = plazoComunicacion('CDN', f.nacimiento, hoy); }
  };
  const ordenadas = [...filas].sort((x, y) => x.nacimiento.localeCompare(y.nacimiento));
  for (const f of ordenadas.filter((x) => x.trabajo)) poner(`${f.metodo}|${f.raza}|${f.trabajo}`, { metodo: f.metodo, raza: f.raza, trabajo: f.trabajo }, f);
  const conTrabajo = [...m.values()];
  const cerca = (g: GrupoNacimiento, f: FilaNacimiento) => {
    const fs = g.filas.map((x) => x.nacimiento).sort();
    return diasEntre(fs[fs.length - 1], f.nacimiento) <= DIAS_CAMADA && diasEntre(f.nacimiento, fs[0]) <= DIAS_CAMADA;
  };
  const sueltos: GrupoNacimiento[] = [];
  for (const f of ordenadas.filter((x) => !x.trabajo)) {
    // con la camada de su raza y método nacida a ±20 días (y del mismo toro, si se sabe el padre)
    const g = conTrabajo.find((x) => x.raza === f.raza && (!f.metodo || x.metodo === f.metodo) && (!f.padre || x.filas.some((o) => o.padre === f.padre)) && cerca(x, f));
    if (g) { g.filas.push(f); if (f.nacimiento < g.desde) { g.desde = f.nacimiento; g.plazo = plazoComunicacion('CDN', f.nacimiento, hoy); } continue; }
    let s = sueltos.find((x) => x.raza === f.raza && x.metodo === f.metodo && diasEntre(x.filas[x.filas.length - 1].nacimiento, f.nacimiento) <= DIAS_CAMADA);
    if (!s) { s = { clave: `${f.metodo}|${f.raza}|suelto|${f.nacimiento}`, metodo: f.metodo, raza: f.raza, trabajo: '', desde: f.nacimiento, filas: [], plazo: plazoComunicacion('CDN', f.nacimiento, hoy) }; sueltos.push(s); }
    s.filas.push(f);
  }
  for (const s of sueltos) {
    const a = s.filas[0].nacimiento, b = s.filas[s.filas.length - 1].nacimiento;
    s.trabajo = a === b ? `nacidos el ${fmt(a)}` : `nacidos del ${fmt(a)} al ${fmt(b)}`;
    m.set(s.clave, s);
  }
  for (const g of m.values()) g.filas.sort((x, y) => x.nacimiento.localeCompare(y.nacimiento));
  return [...m.values()].sort((a, b) => a.plazo.vence.localeCompare(b.plazo.vence));
}

// ---------------------------------------------------------------- RGN correlativos

/** El prefijo del RGN según la raza: REI (Nelore), REIG (Gyr), REIL (Girolando). */
export const prefijoRgn = (raza: string): string => CODIGO_RAZA[razaAsocebu(raza)] ?? '';

/** Lee un RGN de la cabaña: «REIL-036» → { prefijo REIL, n 36, cifras 3 }. Los RGD «REI-A-9» no son RGN. */
export function leerRgn(t: string): { prefijo: string; n: number; cifras: number } | null {
  const m = /^\s*(REIG|REIL|REI)\s*-?\s*(\d+)\s*$/i.exec(t);
  return m ? { prefijo: m[1].toUpperCase(), n: Number(m[2]), cifras: m[2].length } : null;
}

/** Con las mismas cifras del que se tomó de ejemplo («REI-41» → «REI-42»; «REIL-036» → «REIL-037»). */
export const escribirRgn = (prefijo: string, n: number, cifras = 3) => `${prefijo}-${String(n).padStart(cifras, '0')}`;

/** El que sigue en esa serie: el mayor RGN de ese prefijo que ya hay en el hato + 1 (null si no hay ninguno). */
export function siguienteRgn(prefijo: string, existentes: string[]): string | null {
  let max: { n: number; cifras: number } | null = null;
  for (const t of existentes) {
    const r = leerRgn(t);
    if (r && r.prefijo === prefijo && (!max || r.n > max.n)) max = r;
  }
  return max ? escribirRgn(prefijo, max.n + 1, max.cifras) : null;
}

/**
 * Propone los RGN de los terneros de un documento, en orden: cada serie (REI, REIG, REIL) sigue sola desde el que
 * escribió el dueño (el último escrito antes de cada ternero) o, si no escribió ninguno, desde el mayor del hato + 1.
 * Los ya escritos se respetan. Devuelve el RGN propuesto de cada ternero (vacío si no hay cómo proponerlo).
 */
export function proponerRgns(filas: { clave: string; raza: string }[], escritos: Record<string, string>, existentes: string[]): Record<string, string> {
  const out: Record<string, string> = {};
  const ult = new Map<string, { n: number; cifras: number }>();
  for (const f of filas) {
    const p = prefijoRgn(f.raza);
    const e = (escritos[f.clave] ?? '').trim();
    if (e) {
      out[f.clave] = e;
      const r = leerRgn(e);
      if (r) ult.set(r.prefijo, r);
      continue;
    }
    if (!p) { out[f.clave] = ''; continue; }
    const u = ult.get(p);
    if (u) { const r = { n: u.n + 1, cifras: u.cifras }; ult.set(p, r); out[f.clave] = escribirRgn(p, r.n, r.cifras); continue; }
    const s = siguienteRgn(p, [...existentes, ...Object.values(out)]);
    if (s) { const r = leerRgn(s)!; ult.set(p, r); out[f.clave] = s; } else out[f.clave] = '';
  }
  return out;
}

/** RGN repetidos: los que ya tiene otro animal (RGN o RGD) o que se repiten en la lista. */
export function rgnRepetidos(propuestos: Record<string, string>, usadosPorOtros: Map<string, string>, propios: Record<string, string> = {}): Record<string, string> {
  const norm = (t: string) => { const r = leerRgn(t); return r ? `${r.prefijo}-${r.n}` : t.trim().toUpperCase(); };
  const cuenta = new Map<string, number>();
  for (const v of Object.values(propuestos)) if (v.trim()) cuenta.set(norm(v), (cuenta.get(norm(v)) ?? 0) + 1);
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(propuestos)) {
    if (!v.trim()) continue;
    const n = norm(v);
    const otro = usadosPorOtros.get(n);
    if (otro && otro !== propios[k]) out[k] = `ya lo tiene ${otro}`;
    else if ((cuenta.get(n) ?? 0) > 1) out[k] = 'repetido en esta lista';
  }
  return out;
}

/** Clave para comparar RGN («REIL-036» = «reil 36»). */
export const claveRgn = (t: string): string => { const r = leerRgn(t); return r ? `${r.prefijo}-${r.n}` : t.trim().toUpperCase(); };

// ---------------------------------------------------------------- numeración

export interface DocumentoNumerado {
  tipo: string;
  metodo: string;
  raza: string;
  numero: number | null;
}

/** El correlativo que sigue en esa serie (tipo, método y raza); null si todavía no hay ninguno (lo escribe el dueño). */
export function siguienteNumero(docs: DocumentoNumerado[], tipo: string, metodo: string, raza: string): number | null {
  const ns = docs.filter((d) => d.tipo === tipo && d.metodo === metodo && d.raza === raza && d.numero !== null).map((d) => d.numero!);
  return ns.length ? Math.max(...ns) + 1 : null;
}

/** Parte una lista en hojas del formulario (20 servicios, 15 nacimientos…). */
export function enHojas<T>(filas: T[], porHoja: number): T[][] {
  const r: T[][] = [];
  for (let i = 0; i < filas.length; i += porHoja) r.push(filas.slice(i, i + porHoja));
  return r.length ? r : [[]];
}

/** ¿El nombre ya lo tiene otro animal o ya se usó en otra CDN? (sin mayúsculas ni espacios de más) */
export function nombreRepetido(nombre: string, usados: string[]): boolean {
  const n = nombre.trim().toUpperCase().replace(/\s+/g, ' ');
  return !!n && usados.some((u) => u.trim().toUpperCase().replace(/\s+/g, ' ') === n);
}

// ---------------------------------------------------------------- CDN: nombre, CDS de origen y orden (v0.9.3)

export const SUFIJO_NOMBRE = ' DEL REINO';

/** Nombre del ternero para la CDN: en mayúsculas y, si se pide, con «DEL REINO» al final (sin repetirlo). */
export function nombreCdn(nombre: string, conSufijo = true): string {
  const n = nombre.trim().toUpperCase().replace(/\s+/g, ' ');
  if (!n) return '';
  return conSufijo && !n.endsWith(SUFIJO_NOMBRE.trim()) ? n + SUFIJO_NOMBRE : n;
}

/**
 * La CDS que comunicó el servicio de la madre: «IA-17» (método y N.º). Busca el documento (armado o marcado como ya
 * enviado) que tiene la clave del servicio; un servicio de monta natural puede haberse comunicado como MN.
 */
export function cdsDeNacimiento(claveServicio: string, docs: (DocumentoNumerado & { claves: string[] })[]): string {
  if (!claveServicio) return '';
  const variantes = new Set([claveServicio, claveServicio.replace(/^CDS\|IA\|/, 'CDS|MN|'), claveServicio.replace(/^CDS\|MN\|/, 'CDS|IA|')]);
  const d = docs.find((x) => x.tipo === 'CDS' && x.numero !== null && x.claves.some((k) => variantes.has(k)));
  return d ? `${d.metodo}-${d.numero}` : '';
}

/** N.º de una CDS escrita («IA-17», «17», «IA 17») para ordenar; sin número va al final. */
export const numeroCds = (t: string): number => { const m = /(\d+)\s*$/.exec(t.trim()); return m ? Number(m[1]) : Number.POSITIVE_INFINITY; };

/** Las filas de la CDN como en la que el dueño dio por correcta: por N.º de CDS y, dentro, por fecha de nacimiento. */
export function ordenarCdn<T extends { nacimiento: Fecha; cds: string }>(filas: T[]): T[] {
  return [...filas].sort((x, y) => numeroCds(x.cds) - numeroCds(y.cds) || x.nacimiento.localeCompare(y.nacimiento));
}

// ---------------------------------------------------------------- estado de registro (RGN, RGD, L.A.)

export type EtapaRegistro = 'RGN' | 'RGD' | 'LA';
export const ETAPAS: EtapaRegistro[] = ['RGN', 'RGD', 'LA'];
export const ESTADOS_REGISTRO = ['Pendiente', 'Aceptado', 'Descartado'];
/** Orden de los botones de decisión (lo más común primero). */
export const BOTONES_REGISTRO = ['Aceptado', 'Descartado', 'Pendiente'];

export interface EstadoRegistro {
  animalId: string;
  etapa: string;
  estado: string;
  motivo: string;
  fecha: Fecha | null;
  adn: string;
  observacion: string;
  origen: string;
  creadoEn: string;
}

/** El último estado de cada animal en cada etapa (las filas sin estado solo traen ADN u observación). */
export function estadosActuales(estados: EstadoRegistro[]): Map<string, Partial<Record<EtapaRegistro, EstadoRegistro>>> {
  const m = new Map<string, Partial<Record<EtapaRegistro, EstadoRegistro>>>();
  const ord = [...estados].sort((a, b) => (a.fecha ?? a.creadoEn.slice(0, 10)).localeCompare(b.fecha ?? b.creadoEn.slice(0, 10)) || a.creadoEn.localeCompare(b.creadoEn));
  for (const e of ord) {
    if (!e.estado) continue;
    const x = m.get(e.animalId) ?? {};
    x[e.etapa as EtapaRegistro] = e;
    m.set(e.animalId, x);
  }
  return m;
}

/** Estado del registro de nacimiento según el archivo de terneros de ASOCEBÚ (si la app todavía no tiene revisión). */
export function estadoDelArchivo(estadoRegistro: string): string {
  const t = estadoRegistro.toUpperCase();
  if (t.startsWith('REGISTR') || t.startsWith('APROB') || t.startsWith('ACEPT')) return 'Aceptado';
  if (t.startsWith('DESCART') || t.startsWith('RECHAZ')) return 'Descartado';
  if (t.startsWith('MUERT')) return '';
  return 'Pendiente';
}

// ---------------------------------------------------------------- hoja «ASOCEBÚ» de TRABAJOS_DONANTES (adultas)

export interface AdultaLeida {
  fila: number;
  chip: string;
  registro: string;
  estadoTxt: string;
  etapa: EtapaRegistro | '';
  estado: string;
  adn: string;
  observacion: string;
  fecha: Fecha | null;
}

const N = (v: Celda) => normTitulo(v).replace(/\s/g, '');
const fechaEnTexto = (t: string): Fecha | null => {
  const m = /(\d{1,2})\/(\d{1,2})\/(\d{2,4})/.exec(t);
  if (!m) return null;
  const y = m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3]);
  const mm = Number(m[2]), d = Number(m[1]);
  if (mm < 1 || mm > 12 || d < 1 || d > 31) return null;
  return `${y}-${String(mm).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
};

/**
 * Lee la hoja ASOCEBÚ (estado de registro de las adultas). Por títulos: EID, RGN - RGD, ESTADO DE REGISTRO, TOMA DE
 * MUESTRA DE ADN, OBSERVACIÓN. «INFORMACIÓN PREVIA A REVISIÓN» no se usa (eran anotaciones del dueño). Si la observación
 * es solo una fecha, ese animal no vino ese día: no se le tomó muestra de ADN aunque diga SI (decisión del 25/10/2026).
 */
export function leerAdultasAsocebu(libro: Libro): AdultaLeida[] | null {
  for (const [nombre, h] of Object.entries(libro)) {
    if (!N(nombre).startsWith('ASOCEB')) continue;
    let fT = -1;
    for (let i = 0; i < Math.min(10, h.length); i++) {
      const t = (h[i] ?? []).map(N);
      if (t.includes('EID') && t.some((x) => x.startsWith('ESTADODEREGISTRO'))) { fT = i; break; }
    }
    if (fT < 0) continue;
    const t = (h[fT] ?? []).map(N);
    const c = {
      eid: t.indexOf('EID'), reg: t.findIndex((x) => x.startsWith('RGN') || x === 'REGISTRO'), estado: t.findIndex((x) => x.startsWith('ESTADODEREGISTRO')),
      adn: t.findIndex((x) => x.includes('ADN')), obs: t.findIndex((x) => x.startsWith('OBSERVAC')),
    };
    const r: AdultaLeida[] = [];
    for (let i = fT + 1; i < h.length; i++) {
      const f = h[i] ?? [];
      const chipRaw = c.eid >= 0 ? s(f[c.eid]) : '';
      let chip = chipRaw.replace(/\D/g, '');
      if (chip.length === 14 && chip.startsWith('82')) chip = '9' + chip; // «82 000456588765»: le falta el 9
      if (chip === '0') chip = '';
      const registro = c.reg >= 0 ? s(f[c.reg]).trim() : '';
      if (!chip && !registro) continue;
      const estadoTxt = c.estado >= 0 ? s(f[c.estado]).trim().toUpperCase() : '';
      const adnTxt = c.adn >= 0 ? s(f[c.adn]).trim().toUpperCase() : '';
      const obsCelda = c.obs >= 0 ? f[c.obs] : null;
      const observacion = esFechaCelda(obsCelda) ? fmt(obsCelda.f) : s(obsCelda).trim();
      const soloFecha = /^\d{1,2}\/\d{1,2}\/\d{2,4}$/.test(observacion);
      let etapa: EtapaRegistro | '' = '', estado = '';
      if (estadoTxt === 'REGISTRADA' || estadoTxt === 'REGISTRADO') { etapa = 'RGD'; estado = 'Aceptado'; }
      else if (estadoTxt === 'LIBRO ABIERTO') { etapa = 'LA'; estado = 'Aceptado'; }
      else if (estadoTxt.startsWith('PENDIENTE LA') || estadoTxt === 'PENDIENTE DE LA') { etapa = 'LA'; estado = 'Pendiente'; }
      else if (estadoTxt.startsWith('PENDIENTE')) { etapa = 'RGD'; estado = 'Pendiente'; }
      const adn = soloFecha ? 'No' : adnTxt === 'SI' || adnTxt === 'SÍ' ? 'Sí' : adnTxt === 'NO' ? 'No' : adnTxt.startsWith('PEND') ? 'Pendiente' : '';
      r.push({
        fila: i + 1, chip, registro, estadoTxt, etapa, estado, adn,
        observacion: soloFecha ? `No vino el ${fmt(fechaEnTexto(observacion))}: no se le tomó muestra de ADN` : observacion,
        fecha: fechaEnTexto(observacion),
      });
    }
    return r;
  }
  return null;
}

export interface AnimalEnlace { id: string; eid: string; rgn: string; rgd: string; la: string; areteA: string; estado: string }

/** Enlaza cada adulta por chip y, si no, por su registro. */
export function enlazarAdultas<T extends AnimalEnlace>(filas: AdultaLeida[], animales: T[]): (AdultaLeida & { animalId: string | null; como: string })[] {
  const porEid = new Map<string, T>();
  const porReg = new Map<string, T[]>();
  for (const a of animales) {
    if (a.eid.length === 15) porEid.set(a.eid, a);
    for (const k of new Set([a.rgn, a.rgd, a.la, a.areteA].filter(Boolean).map(claveRegistro))) porReg.set(k, [...(porReg.get(k) ?? []), a]);
  }
  return filas.map((f) => {
    let a: T | undefined = f.chip.length === 15 ? porEid.get(f.chip) : undefined;
    let como = a ? 'chip' : '';
    if (!a && f.registro) {
      const l = porReg.get(claveRegistro(f.registro)) ?? [];
      const act = l.filter((x) => x.estado === 'Activo');
      a = l.length === 1 ? l[0] : act.length === 1 ? act[0] : undefined;
      if (a) como = 'registro';
    }
    return { ...f, animalId: a?.id ?? null, como };
  });
}

// ---------------------------------------------------------------- calificación de donantes

export interface DatosDonante {
  id: string;
  raza: string;
  /** Ovocitos viables de cada aspiración. */
  viables: number[];
  /** Embriones transferidos y preñeces confirmadas (receptoras con diagnóstico). */
  transferidos: number;
  prenadas: number;
  /** Promedio de litros por día de sus hijas (lecheras). */
  lecheHijas: number | null;
  /** Ganancia diaria promedio de sus hijos (kg/día). */
  gananciaHijos: number | null;
}

export interface Calificacion {
  id: string;
  puntaje: number | null;
  partes: { k: string; valor: number | null; percentil: number | null }[];
}

function percentil(v: number, todos: number[]): number {
  if (todos.length <= 1) return 100;
  const menores = todos.filter((x) => x < v).length;
  const iguales = todos.filter((x) => x === v).length;
  return Math.round(((menores + (iguales - 1) / 2) / (todos.length - 1)) * 100);
}

/**
 * Puntaje automático de 0 a 100 de cada donante, comparada con las de su raza: ovocitos viables por aspiración, preñez
 * por embrión transferido y, según la raza, la leche de sus hijas (Gyr y Girolando) o la ganancia de peso de sus hijos
 * (Nelore). Es el promedio de los percentiles que tienen dato.
 */
export function calificarDonantes(ds: DatosDonante[]): Calificacion[] {
  const porRaza = new Map<string, DatosDonante[]>();
  for (const d of ds) porRaza.set(razaAsocebu(d.raza) || d.raza, [...(porRaza.get(razaAsocebu(d.raza) || d.raza) ?? []), d]);
  const out: Calificacion[] = [];
  for (const [raza, l] of porRaza) {
    const viab = (d: DatosDonante) => (d.viables.length ? d.viables.reduce((a, b) => a + b, 0) / d.viables.length : null);
    const pren = (d: DatosDonante) => (d.transferidos ? d.prenadas / d.transferidos : null);
    const prod = (d: DatosDonante) => (raza === 'Nelore' ? d.gananciaHijos : d.lecheHijas);
    const metricas: [string, (d: DatosDonante) => number | null][] = [
      ['Ovocitos viables por aspiración', viab],
      ['Preñez por embrión', pren],
      [raza === 'Nelore' ? 'Ganancia de peso de sus hijos' : 'Leche de sus hijas', prod],
    ];
    for (const d of l) {
      const partes = metricas.map(([k, f]) => {
        const v = f(d);
        const todos = l.map(f).filter((x): x is number => x !== null);
        return { k, valor: v, percentil: v === null ? null : percentil(v, todos) };
      });
      const con = partes.filter((p) => p.percentil !== null);
      out.push({ id: d.id, puntaje: con.length ? Math.round(con.reduce((a, p) => a + p.percentil!, 0) / con.length) : null, partes });
    }
  }
  return out;
}

// ---------------------------------------------------------------- marcadas como enviadas, revisiones en bloque y manga

/**
 * Comunicación marcada como «ya enviada» (se mandó antes de usar la app o por fuera de ella): no se arma documento, pero
 * sus claves dejan de estar «por comunicar» y no vuelven a avisar. Si el dueño escribe el N.º, cuenta para la numeración.
 */
export const esMarcada = (d: { datos?: Record<string, unknown> | null }): boolean => d.datos?.marcada === true;

/** Título de una marca: «Marcada como enviada · CDS IA · Nelore · Carcaza · marzo 2026 (12)». */
export function tituloMarcada(tipo: string, metodo: string, raza: string, detalle: string, n: number, numero: number | null): string {
  return `Marcada como enviada · ${tipo} ${metodo}${numero !== null ? ` N.º ${numero}` : ''} · ${raza}${detalle ? ` · ${detalle}` : ''} (${n})`;
}

/** Revisión en bloque: a quién se le cambia el estado (sin repetir, y saltando a quienes ya tienen ese estado en esa etapa). */
export function revisionEnBloque(
  ids: string[], etapa: EtapaRegistro, estado: string, actuales: Map<string, Partial<Record<EtapaRegistro, EstadoRegistro>>>,
): { cambian: string[]; yaEstaban: string[] } {
  const cambian: string[] = [];
  const yaEstaban: string[] = [];
  for (const id of new Set(ids)) {
    if ((actuales.get(id)?.[etapa]?.estado ?? '') === estado) yaEstaban.push(id);
    else cambian.push(id);
  }
  return { cambian, yaEstaban };
}

/** Etapas extra que se anotan en la manga (en la misma tabla de estados). */
export const ETAPA_MARCA = 'MARCA';
export const ETAPA_ARETE = 'ARETE';

export interface PendienteAso { k: 'RGN' | 'RGD' | 'LA' | 'INSPECCION' | 'ADN' | 'MARCA' | 'ARETE'; texto: string }
export interface SituacionAso {
  /** Estado actual de cada etapa con dato (para mostrarlo en la manga). */
  etapas: { etapa: EtapaRegistro; estado: string; motivo: string; fecha: Fecha | null }[];
  adn: string;
  marca: boolean;
  arete: string;
  pendientes: PendienteAso[];
  /** El animal no tiene nada que ver con ASOCEBÚ (sin registro ni revisiones). */
  ajeno: boolean;
}

const JOVENES = new Set(['Lactante', 'Destete']);

/**
 * Lo que la manga muestra en un trabajo de ASOCEBÚ: el estado de RGN, RGD y L.A. y lo que le falta al animal
 * (inspección pendiente, muestra de ADN, marca de fuego cuando el RGD o el L.A. se aceptó en la app, arete ASOCEBÚ en Girolando).
 */
export function situacionAsocebu(
  a: { raza: string; categoria: string; rgn: string; rgd: string; la: string; areteA: string },
  estados: EstadoRegistro[],
): SituacionAso {
  const act = estadosActuales(estados).values().next().value ?? {};
  const etapas = ETAPAS.filter((k) => act[k]).map((k) => ({ etapa: k, estado: act[k]!.estado, motivo: act[k]!.motivo, fecha: act[k]!.fecha }));
  const ord = [...estados].sort((x, y) => x.creadoEn.localeCompare(y.creadoEn));
  const ultimo = <T>(l: T[]): T | undefined => l[l.length - 1];
  const adn = ultimo(ord.filter((e) => e.adn))?.adn ?? '';
  const marca = ord.some((e) => e.etapa === ETAPA_MARCA && e.estado === 'Hecha');
  const arete = a.areteA || (ultimo(ord.filter((e) => e.etapa === ETAPA_ARETE && e.observacion))?.observacion ?? '');
  const conRegistro = !!(a.rgn || a.rgd || a.la || a.areteA);
  const ajeno = !conRegistro && !estados.length;
  const pendientes: PendienteAso[] = [];
  for (const e of etapas) if (e.estado === 'Pendiente') pendientes.push({ k: e.etapa, texto: `Inspección ${e.etapa === 'LA' ? 'L.A.' : e.etapa} pendiente${e.motivo ? ` (${e.motivo})` : ''}` });
  const aceptado = (k: EtapaRegistro) => act[k]?.estado === 'Aceptado';
  const descartado = ETAPAS.some((k) => act[k]?.estado === 'Descartado');
  const definitivo = !!a.rgd || !!a.la || aceptado('RGD') || aceptado('LA');
  if (!ajeno && !descartado) {
    if (!definitivo && !act.RGD && (a.rgn || aceptado('RGN')) && !JOVENES.has(a.categoria)) pendientes.push({ k: 'INSPECCION', texto: 'Le toca la inspección para el RGD' });
    const enProceso = etapas.some((e) => e.estado === 'Pendiente') || pendientes.some((p) => p.k === 'INSPECCION');
    if (enProceso && adn !== 'Sí') pendientes.push({ k: 'ADN', texto: adn === 'No' ? 'Sin muestra de ADN: tomarla' : 'Falta la muestra de ADN' });
    // la marca de fuego se pide cuando el RGD o el L.A. se aceptó en la app o en la manga (lo que vino del Excel ya está marcado)
    const aceptadoAqui = (['RGD', 'LA'] as EtapaRegistro[]).some((k) => aceptado(k) && !act[k]!.origen.startsWith('Excel'));
    if (aceptadoAqui && !marca && !JOVENES.has(a.categoria)) pendientes.push({ k: 'MARCA', texto: 'Falta la marca de fuego' });
    if (/girolando/i.test(a.raza) && !arete) pendientes.push({ k: 'ARETE', texto: 'Falta el arete ASOCEBÚ' });
  }
  return { etapas, adn, marca, arete, pendientes, ajeno };
}
