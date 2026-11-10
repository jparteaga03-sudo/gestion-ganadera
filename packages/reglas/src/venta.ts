// PARA VENTA (v0.9.31, pedido del 10/11/2026): los animales que podrían venderse —torillos, positivas a brucelosis y
// descartes— y las refugadas de los protocolos recientes (posibles descartes). Reglas puras, sin React.
//
// Decisiones del dueño (10/11/2026):
// - Torillos: todos los activos con categoría Torillo (los toros no).
// - Positivas a brucelosis: siempre, aunque estén preñadas (única excepción a «una preñada no se vende»).
// - Un descarte (manual o automático) que entró a un protocolo (última oportunidad) sigue en la hoja de descartes pero
//   aparte, «En protocolo», hasta su diagnóstico: Vacía → vuelve a la venta; Preñada → «Preñada: no se vende».
// - Solo sale por completo de los descartes al parir un ternero vivo, y solo si el motivo era reproductivo. Con un motivo
//   que no es reproductivo (leche, temperamento, habilidad materna, salud hereditaria…) el parto no la libera: después
//   del parto vuelve a la venta.
// - Refugadas: las de los Días 0 (y las no servidas el día del servicio) desde la fecha que elija el dueño, con su
//   motivo; sin las refugadas por «Preñada» ni las que hoy están preñadas.
import type { Fecha } from './texto.ts';
import { diasEntre, fmt } from './texto.ts';
import { etiquetaDia, REFUGADA, SIN_APLICAR, TRABAJADA } from './historial.ts';

export type EstadoDescarte = 'venta' | 'protocolo' | 'prenada';

export const TEXTO_ESTADO: Record<EstadoDescarte, string> = {
  venta: 'Lista para venta',
  protocolo: 'En protocolo: esperando diagnóstico',
  prenada: 'Preñada: no se vende',
};

/**
 * Motivos reproductivos (aprobado el 10/11/2026): no preña o repetidora, abortos, servicios sin ternero, anestro,
 * ovarios inactivos, metritis, cérvix torcido, canal estrecho, problemas de útero o vagina, y las reglas automáticas.
 */
export const MOTIVO_REPRO = /repet|no pre[ñn]|vac[ií]a|inf[eé]rtil|abort|sin ternero|servicios seguidos|anestro|no cicl|no queda|ovari|metritis|endometr|c[eé]rvi[xc]|cuello uterino|canal estrecho|[uú]tero|vagin|quiste|infantil/i;
export const esMotivoReproductivo = (motivo: string) => MOTIVO_REPRO.test(motivo);

/** Tiempo máximo entre la entrada al protocolo (Día 0) y el servicio: más tarde, ese protocolo ya terminó para ella. */
export const DIAS_PROTOCOLO = 30;

export interface MarcaDescarte {
  animalId: string;
  fecha: Fecha | null;
  trabajo: string;
  motivo: string;
  /** Regla automática (2 abortos o 3 servicios seguidos sin ternero). */
  automatica: boolean;
  aviso?: string;
}

/** Lo que pasó con la vaca (hoja de vida reproductiva, la manga y las calificaciones de PESAJES). */
export interface EvVenta {
  animalId: string;
  /** inseminacion, transferencia, monta, diagnostico, control, protocolo, calificacion, aborto… */
  tipo: string;
  fecha: Fecha | null;
  resultado: string;
  programa: string;
  titulo: string;
  detalle: string;
}

export interface PartoVenta {
  fecha: Fecha;
  vivo: boolean;
}

/** Cómo está hoy (lo que calcula la app: estado reproductivo efectivo y parto esperado). */
export interface HoyVaca {
  prenada: boolean;
  /** Servida y sin diagnóstico («Pendiente de confirmación»). */
  pendiente: boolean;
  servicio: Fecha | null;
  partoEsperado: Fecha | null;
}

export interface SituacionDescarte extends MarcaDescarte {
  reproductivo: boolean;
  /** El dueño cambió a mano si el motivo es reproductivo. */
  claseManual: boolean;
  estado: EstadoDescarte;
  /** Por qué está en ese estado, en una frase. */
  detalle: string;
  /** Protocolo en que está o en que estuvo (si lo hubo después de la marca). */
  programa: string;
  partoEsperado: Fecha | null;
  /** El último parto después de la marca. */
  pario: PartoVenta | null;
}

export interface Liberada extends MarcaDescarte {
  parto: PartoVenta;
}

const esPrenadaR = (r: string) => /^preñ/i.test(r.trim()) || /error de diagn/i.test(r);
const esVaciaR = (r: string) => /vac[ií]a/i.test(r);
const esAbortoR = (r: string) => /abort/i.test(r);
const esServ = (t: string) => t === 'inseminacion' || t === 'transferencia' || t === 'monta';
const esDia0 = (e: EvVenta) => e.tipo === 'protocolo' && /^D[ií]a 0\b/i.test(etiquetaDia(e));
/** Entró al protocolo: trabajada en su Día 0 o calificada Buena / Regular («Entra al servicio»). */
const entro = (e: EvVenta) => (esDia0(e) && e.resultado === TRABAJADA) || (e.tipo === 'calificacion' && e.resultado === 'Entra al servicio');
/** El día del servicio no se la sirvió (no inseminada / no transferida / refugada en la transferencia). */
const noServida = (e: EvVenta) => e.tipo === 'protocolo' && !esDia0(e) && /insemin|iatf|transfer/i.test(etiquetaDia(e)) && (e.resultado === SIN_APLICAR || e.resultado === REFUGADA);
const motivoDe = (detalle: string) => /Motivo: ([^·]+)/.exec(detalle)?.[1]?.trim() ?? '';

/**
 * Situación de cada descarte (los que siguen; los liberados por un parto con ternero vivo van aparte).
 * `clase` = reproductivo sí/no elegido a mano por animal (si no, sale del motivo).
 */
export function situacionDescartes(
  marcas: MarcaDescarte[],
  eventos: EvVenta[],
  partos: Map<string, PartoVenta[]>,
  hoyDe: (animalId: string) => HoyVaca,
  hoy: Fecha,
  clase: Map<string, boolean> = new Map(),
): { descartes: SituacionDescarte[]; liberadas: Liberada[] } {
  const porAnimal = new Map<string, EvVenta[]>();
  for (const e of eventos) if (e.fecha) { const l = porAnimal.get(e.animalId); if (l) l.push(e); else porAnimal.set(e.animalId, [e]); }
  const descartes: SituacionDescarte[] = [];
  const liberadas: Liberada[] = [];
  for (const m of marcas) {
    const M = m.fecha ?? '0000-00-00';
    const manual = clase.has(m.animalId);
    const reproductivo = manual ? clase.get(m.animalId)! : (m.automatica || esMotivoReproductivo(m.motivo));
    const pdesp = (partos.get(m.animalId) ?? []).filter((p) => p.fecha > M).sort((a, b) => a.fecha.localeCompare(b.fecha));
    const vivo = pdesp.filter((p) => p.vivo).pop();
    if (reproductivo && vivo) { liberadas.push({ ...m, parto: vivo }); continue; }
    const pario = pdesp[pdesp.length - 1] ?? null;
    // después del parto (motivo no reproductivo, o ternero muerto) se mira lo que pasó desde el parto
    const ref = pario ? pario.fecha : M;
    const evs = (porAnimal.get(m.animalId) ?? []).filter((e) => e.fecha! >= ref).sort((a, b) => a.fecha!.localeCompare(b.fecha!));
    const h = hoyDe(m.animalId);
    const notaParto = pario ? `Parió el ${fmt(pario.fecha)} (${pario.vivo ? 'ternero vivo' : 'ternero muerto'})` : '';
    const diags = evs.filter((e) => (e.tipo === 'diagnostico' || e.tipo === 'control') && (esPrenadaR(e.resultado) || esVaciaR(e.resultado) || esAbortoR(e.resultado)));
    const abortos = evs.filter((e) => e.tipo === 'aborto' || esAbortoR(e.resultado));
    const ultDiag = diags[diags.length - 1] ?? null;
    const ultServ = [...evs].reverse().find((e) => esServ(e.tipo)) ?? null;
    const ultEntrada = [...evs].reverse().find(entro) ?? null;
    const base = { ...m, reproductivo, claseManual: manual, partoEsperado: null as Fecha | null, pario };
    const con = (estado: EstadoDescarte, detalle: string, programa = '', partoEsperado: Fecha | null = null) =>
      descartes.push({ ...base, estado, detalle: [notaParto, detalle].filter(Boolean).join(' · '), programa, partoEsperado });

    // 1) preñada hoy (diagnóstico de preñez después de la marca, o la ficha la da preñada): no se vende
    const ultAborto = abortos[abortos.length - 1]?.fecha ?? null;
    const prenadaDiag = !!ultDiag && esPrenadaR(ultDiag.resultado) && !(ultAborto && ultAborto >= ultDiag.fecha!);
    if (h.prenada || prenadaDiag) {
      const de = prenadaDiag ? ultDiag! : null;
      con('prenada', de ? `Diagnosticada preñada el ${fmt(de.fecha)}${de.programa ? ` (${de.programa})` : ''}` : 'Preñada según su ficha',
        de?.programa || ultServ?.programa || '', h.partoEsperado);
      continue;
    }
    // 2) servida y sin diagnóstico
    if (h.pendiente || (ultServ && (!ultDiag || ultDiag.fecha! < ultServ.fecha!) && diasEntre(ultServ.fecha!, hoy) <= 120)) {
      const s = ultServ;
      const f = s?.fecha ?? h.servicio;
      con('protocolo', `${s?.tipo === 'transferencia' ? 'Transferida' : s?.tipo === 'monta' ? 'Servida' : 'Inseminada'}${f ? ` el ${fmt(f)}` : ''}: falta el diagnóstico`, s?.programa ?? '');
      continue;
    }
    // 3) entró al protocolo (Día 0) y todavía no se sirvió
    if (ultEntrada && (!ultServ || ultServ.fecha! < ultEntrada.fecha!) && (!ultDiag || ultDiag.fecha! < ultEntrada.fecha!)) {
      const cortado = evs.find((e) => e.fecha! >= ultEntrada.fecha! && noServida(e) && (!ultEntrada.programa || e.programa === ultEntrada.programa));
      const dias = diasEntre(ultEntrada.fecha!, hoy);
      if (!cortado && dias <= DIAS_PROTOCOLO) {
        con('protocolo', `Entró al protocolo el ${fmt(ultEntrada.fecha)}: todavía sin inseminar ni transferir`, ultEntrada.programa);
        continue;
      }
      const porque = cortado ? `no se sirvió el ${fmt(cortado.fecha)}${motivoDe(cortado.detalle) ? ` (${motivoDe(cortado.detalle)})` : ''}` : 'no tiene servicio anotado';
      con('venta', `Entró al protocolo el ${fmt(ultEntrada.fecha)} y ${porque}: vuelve a la venta`, ultEntrada.programa);
      continue;
    }
    // 4) lista para venta, con lo último que pasó
    if (ultAborto && (!ultDiag || ultAborto >= ultDiag.fecha!)) con('venta', `Abortó el ${fmt(ultAborto)}`, abortos[abortos.length - 1].programa);
    else if (ultDiag && esVaciaR(ultDiag.resultado) && ultDiag.fecha! >= M) con('venta', `Diagnosticada vacía el ${fmt(ultDiag.fecha)}${ultDiag.programa ? ` (${ultDiag.programa})` : ''}`, ultDiag.programa);
    else con('venta', pario && !reproductivo ? 'Su motivo no es reproductivo: el parto no la saca del descarte' : '');
  }
  return { descartes, liberadas };
}

// ---------------------------------------------------------------- refugadas

export type TipoProtocolo = 'IATF' | 'FIV' | 'Otro';

export interface Refugada {
  animalId: string;
  fecha: Fecha;
  programa: string;
  tipo: TipoProtocolo;
  /** Día 0, Transferencia, Inseminación… */
  etapa: string;
  motivo: string;
  /** Si después entró a otro protocolo o se sirvió: «Entró a IATF N.º 10 el 03/11/2026». */
  despues: string;
}

/** IATF o FIV por el nombre del trabajo (o lo que diga el plan del protocolo). */
export function tipoProtocolo(programa: string, tipos?: Map<string, TipoProtocolo>): TipoProtocolo {
  const t = tipos?.get(programa);
  if (t) return t;
  if (/\bFIV\b|\bTE\b|transfer|receptora|embri/i.test(programa)) return 'FIV';
  if (/IATF|\bIA\b|insemin/i.test(programa)) return 'IATF';
  return 'Otro';
}

/** Motivo de un refugo: «Motivo: …», si no la calificación (Refugo, Descarte…). */
export function motivoRefugo(detalle: string): string {
  const m = motivoDe(detalle);
  if (m) return m;
  const c = /Calificación: ([^·]+)/.exec(detalle)?.[1]?.trim() ?? '';
  return c && !/^refug/i.test(c) ? c : '';
}

/**
 * Refugadas desde `desde`: en el Día 0 (no entraron) y el día del servicio (no se inseminaron o no se transfirieron, con
 * motivo). Una por animal y fecha. Sin las refugadas por «Preñada» ni las que hoy están preñadas (`prenada`); solo
 * activos (`activo`).
 */
export function refugadasDesde(
  eventos: EvVenta[],
  desde: Fecha,
  op: { activo: (id: string) => boolean; prenada: (id: string) => boolean; tipos?: Map<string, TipoProtocolo> },
): Refugada[] {
  const porClave = new Map<string, Refugada>();
  const porAnimal = new Map<string, EvVenta[]>();
  for (const e of eventos) if (e.fecha) { const l = porAnimal.get(e.animalId); if (l) l.push(e); else porAnimal.set(e.animalId, [e]); }
  for (const e of eventos) {
    if (!e.fecha || e.fecha < desde || !op.activo(e.animalId) || op.prenada(e.animalId)) continue;
    let etapa = '';
    if (esDia0(e) && e.resultado === REFUGADA) etapa = 'Día 0';
    else if (e.tipo === 'calificacion' && e.resultado === 'Refugada') etapa = 'Día 0';
    else if (noServida(e) && (e.resultado === REFUGADA || motivoDe(e.detalle))) etapa = etiquetaDia(e);
    if (!etapa) continue;
    const motivo = motivoRefugo(e.detalle);
    if (/^preñ/i.test(motivo)) continue;
    const k = `${e.animalId}|${e.fecha}`;
    const ya = porClave.get(k);
    if (ya) {
      if (!ya.motivo && motivo) ya.motivo = motivo;
      if ((!ya.programa || ya.tipo === 'Otro') && e.programa && tipoProtocolo(e.programa, op.tipos) !== 'Otro') { ya.programa = e.programa; ya.tipo = tipoProtocolo(e.programa, op.tipos); }
      continue;
    }
    porClave.set(k, { animalId: e.animalId, fecha: e.fecha, programa: e.programa, tipo: tipoProtocolo(e.programa, op.tipos), etapa, motivo, despues: '' });
  }
  const out = [...porClave.values()];
  for (const r of out) {
    const luego = (porAnimal.get(r.animalId) ?? []).filter((e) => e.fecha! > r.fecha && (entro(e) || esServ(e.tipo))).sort((a, b) => a.fecha!.localeCompare(b.fecha!))[0];
    if (luego) r.despues = `${esServ(luego.tipo) ? (luego.tipo === 'transferencia' ? 'Transferida' : 'Servida') : 'Entró'}${luego.programa ? ` a ${luego.programa}` : ''} el ${fmt(luego.fecha)}`;
  }
  // una fila por refugo (la misma vaca puede estar en varios protocolos), la más nueva primero
  return out.sort((a, b) => b.fecha.localeCompare(a.fecha) || a.animalId.localeCompare(b.animalId));
}

/** Cuántas veces se refugó cada animal en la lista. */
export function vecesRefugada(l: Refugada[]): Map<string, number> {
  const m = new Map<string, number>();
  for (const r of l) m.set(r.animalId, (m.get(r.animalId) ?? 0) + 1);
  return m;
}

/** Torillos para venta: activos con categoría Torillo. */
export const esTorillo = (a: { categoria: string; estado: string }) => a.estado === 'Activo' && /^torill/i.test(a.categoria.trim());
