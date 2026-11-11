// Cumplimiento de partos (v0.9.33, pedido del 11/11/2026): de las vacas que debían parir en un período (o que preñó un
// trabajo), cuántas ya parieron, cuántas abortaron y cuántas siguen sin parto anotado. Cada preñez se arma con la hoja de
// vida (un servicio con diagnóstico de preñez, la gestación estimada al palpar o la ficha), no con el estado de hoy: así
// una vaca que ya parió sigue contando en el mes en que le tocaba.
// Decisiones del dueño: gestación de 290 días (283 desde la transferencia); 30 días de tolerancia después de la fecha
// probable; pasado ese plazo sin parto anotado queda «Atrasada» y solo se avisa: no se cuenta como aborto hasta que él
// lo confirme (anotando el aborto o registrando el parto).
import { diasGestacion, DIAS_GESTACION } from './gestacion.ts';
import type { Fecha } from './texto.ts';
import { diasEntre, fmt, sumarDias } from './texto.ts';

/** Días después de la fecha probable en que todavía se espera el parto. */
export const TOLERANCIA_PARTO = 30;
/** Un parto entre estos días antes y después de la fecha probable es el de esa preñez. */
export const VENTANA_PARTO = [-60, 90] as const;
/** Un parto antes de estos días desde el servicio no es de ese servicio. */
const MIN_DIAS_PARTO = 230;
/** Un «vacía» hasta estos días después del servicio (o del diagnóstico de preñez) = aborto, como en abortosDetectados. */
const VACIA_ES_ABORTO = 265, VACIA_ES_ABORTO_DIAG = 245;

export type ResultadoParto = 'vivo' | 'muerta' | 'aborto' | 'plazo' | 'atrasada' | 'baja';
export const RESULTADOS: ResultadoParto[] = ['vivo', 'muerta', 'aborto', 'plazo', 'atrasada', 'baja'];
export const TEXTO_RESULTADO: Record<ResultadoParto, string> = {
  vivo: 'Parió: ternero vivo',
  muerta: 'Parió: cría muerta al nacer',
  aborto: 'Aborto',
  plazo: 'Pendiente: en plazo',
  atrasada: 'Atrasada: sin parto anotado',
  baja: 'Madre con baja',
};

export interface EvCump {
  id: string;
  animal: string;
  tipo: string;
  fecha: Fecha | null;
  resultado: string;
  vieneDe: string | null;
  programa: string;
  toro: string;
  donante?: string;
  razaEsperada?: string;
  titulo?: string;
  /** Servicio reconstruido desde un parto (nadie lo esperaba): no cuenta. */
  sinServicio?: boolean;
}

/** Un parto conocido: del inventario (cría con su madre) o de NACIMIENTOS. */
export interface PartoCump {
  fecha: Fecha;
  vivas: number;
  muertas: number;
  /** Parto registrado en NACIMIENTOS como «Aborto». */
  aborto?: boolean;
  tipo?: string;
  crias?: string[];
}

export interface MadreCump {
  id: string;
  estado: string;
  bajaFecha: Fecha | null;
  estadoRepro: string;
  fechaServicio: Fecha | null;
  partoProbable: Fecha | null;
}

/** La gestación que el veterinario estimó al palpar (manga o lápiz). */
export interface EstimadaCump { animal: string; fecha: Fecha; dias: number }

export interface PrenezEsperada {
  /** animal|fecha esperada. */
  id: string;
  animalId: string;
  servicio: Fecha | null;
  tipoServicio: string;
  /** IATF, IA, FIV, TE, MN o vacío. */
  metodo: string;
  programa: string;
  toro: string;
  donante: string;
  razaEsperada: string;
  diagnostico: Fecha | null;
  /** De dónde sale la preñez. */
  fuente: 'servicio' | 'gestacion' | 'ficha';
  esperado: Fecha;
  /** La fecha esperada es estimada (sin servicio anotado). */
  aprox: boolean;
  resultado: ResultadoParto;
  /** Fecha del parto, del aborto o de la baja. */
  fechaResultado: Fecha | null;
  /** Días del parto contra la fecha esperada (negativo = antes). */
  diferencia: number | null;
  /** Días que faltan para la fecha esperada (negativo = ya pasó). */
  faltan: number;
  /** Días de atraso (solo atrasadas). */
  atraso: number | null;
  detalle: string;
  crias: string[];
}

const esServicio = (t: string) => t === 'inseminacion' || t === 'transferencia' || t === 'monta';
const esDiag = (t: string) => t === 'diagnostico' || t === 'control';
const esPrenada = (r: string) => /^preñ/i.test(r.trim());
const esVacia = (r: string) => /^vac[ií]a|anestro/i.test(r.trim());
const esAborto = (r: string) => /abort/i.test(r);

/** IATF, IA, FIV, TE o MN. */
export function metodoDe(e: Pick<EvCump, 'tipo' | 'donante' | 'programa' | 'titulo'>): string {
  if (e.tipo === 'transferencia') return e.donante ? 'FIV' : 'TE';
  if (e.tipo === 'monta') return 'MN';
  if (e.tipo === 'inseminacion') return /IATF/i.test(`${e.programa} ${e.titulo ?? ''}`) ? 'IATF' : 'IA';
  return '';
}

interface Base { servicio: EvCump | null; fechaServicio: Fecha | null; diag: Fecha | null; fuente: PrenezEsperada['fuente']; esperado: Fecha; aprox: boolean }

/** Las preñeces confirmadas de una vaca con su fecha esperada de parto. */
function prenecesDe(m: MadreCump, evs: EvCump[], estimadas: EstimadaCump[]): Base[] {
  const orden = [...evs].filter((e) => e.fecha).sort((a, b) => a.fecha!.localeCompare(b.fecha!));
  // servicios (dos a 5 días o menos = uno: doble inseminación)
  const servs: EvCump[] = [];
  const alias = new Map<string, string>();
  for (const e of orden) {
    if (!esServicio(e.tipo) || e.sinServicio) continue;
    const u = servs[servs.length - 1];
    if (u && diasEntre(u.fecha!, e.fecha!) <= 5) { alias.set(e.id, u.id); continue; }
    servs.push(e);
  }
  const diags = orden.filter((e) => esDiag(e.tipo) && esPrenada(e.resultado));
  /** El servicio al que el diagnóstico dice pertenecer (si está en la lista). */
  const propio = (x: EvCump): string | null => {
    if (!x.vieneDe) return null;
    const id = alias.get(x.vieneDe) ?? x.vieneDe;
    return servs.some((y) => y.id === id) ? id : null;
  };
  const out: Base[] = [];
  for (let i = 0; i < servs.length; i++) {
    const s = servs[i], sig = servs[i + 1];
    const hasta = sig ? sig.fecha! : sumarDias(s.fecha!, 260);
    const d = diags.find((x) => {
      const v = propio(x);
      if (v) return v === s.id;
      return x.fecha! > s.fecha! && x.fecha! <= hasta && diasEntre(s.fecha!, x.fecha!) >= 20;
    });
    if (!d) continue;
    out.push({ servicio: s, fechaServicio: s.fecha, diag: d.fecha, fuente: 'servicio', esperado: sumarDias(s.fecha!, diasGestacion(s.tipo)), aprox: false });
  }
  const cerca = (f: Fecha) => out.some((p) => Math.abs(diasEntre(p.esperado, f)) <= 45);
  // gestación estimada al palpar, si no hay un servicio que la explique
  for (const e of [...estimadas].sort((a, b) => a.fecha.localeCompare(b.fecha))) {
    const fs = sumarDias(e.fecha, -e.dias);
    const esp = sumarDias(fs, DIAS_GESTACION);
    if (!cerca(esp)) out.push({ servicio: null, fechaServicio: fs, diag: e.fecha, fuente: 'gestacion', esperado: esp, aprox: true });
  }
  // la ficha: preñada con parto probable (o fecha de servicio) que la hoja de vida no explica
  if (/preñ/i.test(m.estadoRepro)) {
    const te = /FIV|\bTE\b/i.test(m.estadoRepro);
    const esp = m.partoProbable ?? (m.fechaServicio ? sumarDias(m.fechaServicio, te ? diasGestacion('transferencia') : DIAS_GESTACION) : null);
    if (esp && !cerca(esp)) out.push({ servicio: null, fechaServicio: m.fechaServicio, diag: null, fuente: 'ficha', esperado: esp, aprox: !m.partoProbable && !m.fechaServicio });
  }
  return out.sort((a, b) => a.esperado.localeCompare(b.esperado));
}

/**
 * Cada preñez confirmada de cada vaca con lo que pasó: parió (ternero vivo o cría muerta al nacer), abortó, la madre se
 * dio de baja, todavía está en plazo (hasta 30 días después de la fecha probable) o está atrasada sin parto anotado.
 */
export function cumplimientoPartos(
  madres: MadreCump[],
  eventos: EvCump[],
  partos: Map<string, PartoCump[]>,
  hoy: Fecha,
  estimadas: EstimadaCump[] = [],
): PrenezEsperada[] {
  const evPor = new Map<string, EvCump[]>();
  for (const e of eventos) { const l = evPor.get(e.animal); if (l) l.push(e); else evPor.set(e.animal, [e]); }
  const estPor = new Map<string, EstimadaCump[]>();
  for (const e of estimadas) estPor.set(e.animal, [...(estPor.get(e.animal) ?? []), e]);
  const out: PrenezEsperada[] = [];
  for (const m of madres) {
    const evs = evPor.get(m.id) ?? [];
    const base = prenecesDe(m, evs, estPor.get(m.id) ?? []);
    if (!base.length) continue;
    const nac = [...(partos.get(m.id) ?? [])].sort((a, b) => a.fecha.localeCompare(b.fecha));
    const usados = new Set<PartoCump>();
    const orden = evs.filter((e) => e.fecha).sort((a, b) => a.fecha!.localeCompare(b.fecha!));
    for (let i = 0; i < base.length; i++) {
      const p = base[i];
      const s = p.servicio;
      const desdeP = p.fechaServicio ?? sumarDias(p.esperado, -DIAS_GESTACION);
      const desde = sumarDias(p.esperado, VENTANA_PARTO[0]);
      const hasta = sumarDias(p.esperado, VENTANA_PARTO[1]);
      const minimo = p.fechaServicio ? sumarDias(p.fechaServicio, MIN_DIAS_PARTO) : desde;
      const parto = nac.find((n) => !usados.has(n) && n.fecha >= desde && n.fecha >= minimo && n.fecha <= hasta) ?? null;
      const fila: PrenezEsperada = {
        id: `${m.id}|${p.esperado}`, animalId: m.id, servicio: p.fechaServicio, tipoServicio: s?.tipo ?? '', metodo: s ? metodoDe(s) : /FIV/i.test(m.estadoRepro) ? 'FIV' : '',
        programa: s?.programa ?? '', toro: s?.toro ?? '', donante: s?.donante ?? '', razaEsperada: s?.razaEsperada ?? '', diagnostico: p.diag, fuente: p.fuente,
        esperado: p.esperado, aprox: p.aprox, resultado: 'plazo', fechaResultado: null, diferencia: null, faltan: diasEntre(hoy, p.esperado), atraso: null, detalle: '', crias: [],
      };
      out.push(fila);
      // un aborto, un vacío temprano o un servicio nuevo antes del parto (y antes de la preñez siguiente)
      // hasta el parto o, si no parió, hasta la preñez siguiente (un aborto que el dueño confirma tarde también cuenta)
      const finP = parto?.fecha ?? sumarDias(p.esperado, 300);
      const corte = base[i + 1]?.fechaServicio ?? null;
      const luego = orden.filter((e) => e.fecha! > (p.diag ?? desdeP) && e.fecha! <= finP && (!corte || e.fecha! <= corte));
      const abortoEv = luego.find((e) => esAborto(e.resultado) && (esDiag(e.tipo) || e.tipo === 'aborto'));
      const limiteVacia = p.fechaServicio ? sumarDias(p.fechaServicio, VACIA_ES_ABORTO) : sumarDias(p.diag ?? desdeP, VACIA_ES_ABORTO_DIAG);
      const vacia = luego.find((e) => esDiag(e.tipo) && esVacia(e.resultado));
      const reservida = luego.find((e) => esServicio(e.tipo) && !e.sinServicio && e.fecha! < sumarDias(p.esperado, -TOLERANCIA_PARTO) && (!s || diasEntre(s.fecha!, e.fecha!) > 5));
      const partoAborto = parto?.aborto ? parto : null;
      if (parto && !partoAborto && (!abortoEv || abortoEv.fecha! >= parto.fecha) && (!vacia || vacia.fecha! >= parto.fecha || vacia.fecha! > limiteVacia)) {
        usados.add(parto);
        fila.fechaResultado = parto.fecha;
        fila.diferencia = diasEntre(p.esperado, parto.fecha);
        fila.crias = parto.crias ?? [];
        const dif = fila.diferencia === 0 ? 'el día esperado' : `${Math.abs(fila.diferencia)} días ${fila.diferencia < 0 ? 'antes' : 'después'} de lo esperado`;
        if (parto.vivas > 0) {
          fila.resultado = 'vivo';
          fila.detalle = `Parió el ${fmt(parto.fecha)} (${dif})${parto.muertas ? ` · ${parto.vivas} viva${parto.vivas > 1 ? 's' : ''} y ${parto.muertas} muerta${parto.muertas > 1 ? 's' : ''}` : parto.vivas > 1 ? ` · ${parto.vivas} crías` : ''}`;
        } else {
          fila.resultado = 'muerta';
          fila.detalle = `Parió el ${fmt(parto.fecha)} (${dif})${parto.tipo === 'Mortinato' ? ' · mortinato' : ''} · cría muerta al nacer`;
        }
        continue;
      }
      if (partoAborto || abortoEv) {
        if (partoAborto) usados.add(partoAborto);
        const f = partoAborto?.fecha ?? abortoEv!.fecha!;
        fila.resultado = 'aborto';
        fila.fechaResultado = f;
        fila.detalle = `Aborto el ${fmt(f)}${partoAborto ? ' (registrado en NACIMIENTOS)' : /detectad/i.test(abortoEv!.resultado) ? ' (detectado: estaba preñada y salió vacía)' : /confirmado/i.test(abortoEv!.titulo ?? '') ? ' (lo confirmaste al revisar los partos)' : ' (anotado)'}`;
        continue;
      }
      // la primera señal de que perdió la preñez: salió vacía a tiempo o se volvió a servir
      const vaciaTemprana = vacia && vacia.fecha! <= limiteVacia ? vacia : null;
      if (vaciaTemprana || reservida) {
        const porVacia = !!vaciaTemprana && (!reservida || vaciaTemprana.fecha! <= reservida.fecha!);
        const f = porVacia ? vaciaTemprana!.fecha! : reservida!.fecha!;
        fila.resultado = 'aborto';
        fila.fechaResultado = f;
        fila.detalle = porVacia ? `Aborto (detectado): estaba preñada y salió vacía el ${fmt(f)}` : `Perdió la preñez: se volvió a servir el ${fmt(f)} sin parto en el medio`;
        continue;
      }
      if (m.estado !== 'Activo') {
        fila.resultado = 'baja';
        fila.fechaResultado = m.bajaFecha;
        const que = m.estado === 'Muerto' ? 'Murió' : m.estado === 'Vendido' ? 'Se vendió' : m.estado === 'Descarte' ? 'Se descartó' : `${m.estado}`;
        fila.detalle = `${que}${m.bajaFecha ? ` el ${fmt(m.bajaFecha)}` : ''} sin parto anotado de esta preñez (no cuenta)`;
        continue;
      }
      const pasado = -fila.faltan;
      if (vacia) {
        // salió vacía cerca del parto, sin parto anotado: ¿parió y no se anotó, o abortó tarde? Lo confirma el dueño
        fila.resultado = 'atrasada';
        fila.atraso = Math.max(0, pasado);
        fila.detalle = `Salió vacía el ${fmt(vacia.fecha!)} y no tiene parto anotado: ¿parió sin anotarse o abortó?`;
        continue;
      }
      if (pasado <= TOLERANCIA_PARTO) {
        fila.resultado = 'plazo';
        fila.detalle = pasado < 0 ? `Faltan ${-pasado} días` : pasado === 0 ? 'Hoy es su fecha probable' : `Pasó su fecha hace ${pasado} días (todavía en plazo)`;
        continue;
      }
      fila.resultado = 'atrasada';
      fila.atraso = pasado;
      fila.detalle = `Debía parir el ${fmt(p.esperado)}: ${pasado} días sin parto anotado (¿aborto o cría muerta?)`;
    }
  }
  return out.sort((a, b) => a.esperado.localeCompare(b.esperado) || a.animalId.localeCompare(b.animalId));
}

export interface FiltroCumplimiento {
  desde: Fecha | null;
  hasta: Fecha | null;
  /** Trabajos (el programa del servicio); vacío = todos. «(sin trabajo)» = las que no tienen. */
  trabajos: string[];
}
export const SIN_TRABAJO = '(sin trabajo)';
export const trabajoDe = (p: Pick<PrenezEsperada, 'programa'>) => p.programa || SIN_TRABAJO;

export function filtrarCumplimiento<T extends PrenezEsperada>(l: T[], f: FiltroCumplimiento): T[] {
  return l.filter((p) => (!f.desde || p.esperado >= f.desde) && (!f.hasta || p.esperado <= f.hasta) && (!f.trabajos.length || f.trabajos.includes(trabajoDe(p))));
}

export interface ResumenCumplimiento {
  /** Debían parir (sin las madres con baja). */
  total: number;
  porResultado: Record<ResultadoParto, number>;
  /** Parieron (vivo + muerta) sobre el total. */
  parieron: number;
  /** Porcentajes sobre el total (0 a 100, con un decimal). */
  pct: Record<ResultadoParto | 'parieron', number>;
}

const pct = (n: number, t: number) => (t ? Math.round((n / t) * 1000) / 10 : 0);

export function resumirCumplimiento(l: Pick<PrenezEsperada, 'resultado'>[]): ResumenCumplimiento {
  const porResultado = Object.fromEntries(RESULTADOS.map((r) => [r, 0])) as Record<ResultadoParto, number>;
  for (const p of l) porResultado[p.resultado]++;
  const total = l.length - porResultado.baja;
  const parieron = porResultado.vivo + porResultado.muerta;
  return {
    total, porResultado, parieron,
    pct: { ...(Object.fromEntries(RESULTADOS.map((r) => [r, r === 'baja' ? pct(porResultado.baja, l.length) : pct(porResultado[r], total)])) as Record<ResultadoParto, number>), parieron: pct(parieron, total) },
  };
}

/** El resumen por un dato (trabajo, método, toro, tropa, raza), de mayor a menor. */
export function resumenPor<T extends PrenezEsperada>(l: T[], clave: (p: T) => string): { clave: string; r: ResumenCumplimiento }[] {
  const m = new Map<string, T[]>();
  for (const p of l) { const k = clave(p) || 'Sin dato'; m.set(k, [...(m.get(k) ?? []), p]); }
  return [...m].map(([k, x]) => ({ clave: k, r: resumirCumplimiento(x) })).sort((a, b) => b.r.total - a.r.total || a.clave.localeCompare(b.clave, 'es'));
}

/** Meses (aaaa-mm) con partos esperados, del más nuevo al más viejo. */
export function mesesConPartos(l: Pick<PrenezEsperada, 'esperado'>[]): string[] {
  return [...new Set(l.map((p) => p.esperado.slice(0, 7)))].sort().reverse();
}

/** Primer y último día de un mes «aaaa-mm». */
export function rangoMes(mes: string): { desde: Fecha; hasta: Fecha } {
  const [a, m] = mes.split('-').map(Number);
  const ultimo = new Date(Date.UTC(a, m, 0)).getUTCDate();
  return { desde: `${mes}-01`, hasta: `${mes}-${String(ultimo).padStart(2, '0')}` };
}
