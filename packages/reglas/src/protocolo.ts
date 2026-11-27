// PROTOCOLOS en la manga (v0.9.13). Un protocolo (IATF o FIV de receptoras) es una campaña cuyo plan dice qué etapa es
// cada día (pre-servicios, Día 0, Día 8, IATF o transferencia) y de qué grupo. Puede ser uno nuevo de la app o la
// continuación de uno que empezó en el Excel (la IATF N.º 8, con sus grupos): en ese caso lo de la manga va al mismo
// trabajo de REPRODUCCIÓN. La jornada de la manga sabe qué día del protocolo es (`actividades.protocolo`) y cada pasada
// queda como un evento de ese día (trabajada, vino sin aplicar, refugada, se pasó; y «No asistió» para las de la lista
// que no vinieron, cuando la jornada termina). Solo se trabaja un grupo a la vez: la lista de un día son las del grupo
// que entraron en su Día 0, y la manga avisa si pasa una de otro grupo o una refugada.
import type { Pasada } from './jornada.ts';
import { REFUGADA, SE_PASO, SIN_APLICAR, TRABAJADA, NO_ASISTIO, etiquetaDia, noAsistio } from './historial.ts';
import type { Fecha } from './texto.ts';
import { diasEntre, fmt, sumarDias } from './texto.ts';
import type { DiaPlan, TrabajoJornada } from './tipoTrabajo.ts';
import { nuevoTrabajo } from './tipoTrabajo.ts';

/** Qué se hace en una etapa: pre-servicio, Día 0 (calificación), un día de solo el check (Día 8), el servicio. */
export type TipoEtapa = 'preservicio' | 'dia0' | 'dia' | 'inseminacion' | 'transferencia';

/** Un día del protocolo: la etapa («Día 8», «Pre-servicio 2», «IATF (Día 10)») y el grupo (vacío = un solo grupo). */
export interface EtapaDia {
  etapa: string;
  grupo: string;
  tipo: TipoEtapa;
}

export interface GrupoProtocolo {
  /** «Grupo 1 (rojo)»; vacío = el protocolo tiene un solo grupo. */
  nombre: string;
  dia0: Fecha;
}

/** Lo que hace de una campaña un protocolo (va en `campana.plan.protocolo`). */
export interface ProtocoloCampana {
  tipo: 'IATF' | 'FIV';
  /** Nombre del trabajo en REPRODUCCIÓN: el del Excel si sigue uno del Excel; si no, el de la campaña. */
  programa: string;
  /** Sigue un protocolo que empezó en el Excel. */
  deExcel: boolean;
  grupos: GrupoProtocolo[];
}

/** El día del protocolo de una jornada (va en `jornada.actividades.protocolo`). */
export interface ProtocoloJornada extends EtapaDia {
  campanaId: string;
}

/** Etapa de una plantilla: cuántos días después del Día 0. */
export interface PasoPlantilla {
  etapa: string;
  tipo: TipoEtapa;
  dias: number;
}

/**
 * El Día 8 de los protocolos que se arman en la app se llama así (pedido del 01/11/2026). Los del Excel siguen como
 * «Día 8» (así se llaman sus columnas y así se reconocen sus días): la plantilla queda con «Día 8».
 */
export const RETIRO_IMPLANTES = 'Retiro de implantes (Día 8)';

/** ¿Es el Día 8 (retiro de implantes)? Sirve para los del Excel («Día 8») y los nuevos («Retiro de implantes (Día 8)»). */
export const esDia8 = (etapa: string): boolean => /^D[ií]a 8$|^Retiro de implantes/i.test(etapa.trim());

/** Los protocolos de siempre (decisión del 26/10/2026: casi siempre son iguales; a veces se agregan pre-servicios). */
export const PLANTILLAS: Record<'IATF' | 'FIV', PasoPlantilla[]> = {
  IATF: [
    { etapa: 'Día 0', tipo: 'dia0', dias: 0 },
    { etapa: 'Día 8', tipo: 'dia', dias: 8 },
    { etapa: 'IATF (Día 10)', tipo: 'inseminacion', dias: 10 },
  ],
  FIV: [
    { etapa: 'Día 0', tipo: 'dia0', dias: 0 },
    { etapa: 'Día 8', tipo: 'dia', dias: 8 },
    { etapa: 'Transferencia (Día 17)', tipo: 'transferencia', dias: 17 },
  ],
};

/** Cómo se llama la etapa en los eventos de REPRODUCCIÓN (la del Excel): el servicio es «Inseminación» o «Transferencia». */
export const etiquetaEtapa = (e: { etapa: string; tipo: TipoEtapa }): string =>
  e.tipo === 'inseminacion' ? 'Inseminación' : e.tipo === 'transferencia' ? 'Transferencia' : e.etapa.trim();

/** Clave de un día del protocolo: etapa y grupo («Día 8|Grupo 1 (rojo)»). */
export const claveEtapa = (e: EtapaDia): string => `${etiquetaEtapa(e)}|${e.grupo}`;

/** «Día 8 · Grupo 1 (rojo)». */
export const textoEtapa = (e: EtapaDia): string => (e.grupo ? `${e.etapa} · ${e.grupo}` : e.etapa);

/** El grupo escrito al principio del detalle de un evento («Grupo 1 (rojo) · Calificación: Buena»); vacío si no tiene. */
export function grupoDeDetalle(detalle: string | null | undefined): string {
  const m = /^(Grupo \d+(?: \([^)]*\))?)/.exec((detalle ?? '').trim());
  return m ? m[1] : '';
}

/** El trabajo de la manga que corresponde a una etapa. */
export function trabajoDeEtapa(e: EtapaDia): TrabajoJornada {
  if (e.tipo === 'dia0') return nuevoTrabajo('reproductivo', 'dia0');
  if (e.tipo === 'inseminacion') return nuevoTrabajo('reproductivo', 'inseminacion');
  if (e.tipo === 'transferencia') return nuevoTrabajo('reproductivo', 'transferencia');
  return { ...nuevoTrabajo('reproductivo', 'preservicio'), detalle: e.etapa };
}

/** Un día del plan de la campaña para una etapa. */
export function diaDeEtapa(e: EtapaDia, fecha: Fecha): DiaPlan {
  return { fecha, detalle: textoEtapa(e), trabajos: [trabajoDeEtapa(e)], prot: { etapa: e.etapa, grupo: e.grupo, tipo: e.tipo } };
}

/**
 * Las fechas de un protocolo nuevo: los pre-servicios (días antes del primer Día 0, para todos) y, por cada grupo, las
 * etapas de la plantilla desde su Día 0. Ordenadas por fecha.
 */
export function diasDePlantilla(pasos: PasoPlantilla[], grupos: GrupoProtocolo[], preservicios: { etapa: string; dias: number }[] = []): DiaPlan[] {
  const L: DiaPlan[] = [];
  const primero = [...grupos].map((g) => g.dia0).sort()[0];
  if (primero) for (const p of preservicios) L.push(diaDeEtapa({ etapa: p.etapa, grupo: '', tipo: 'preservicio' }, sumarDias(primero, -Math.abs(p.dias))));
  for (const g of grupos) for (const p of pasos) L.push(diaDeEtapa({ etapa: p.etapa, grupo: grupos.length > 1 ? g.nombre : '', tipo: p.tipo }, sumarDias(g.dia0, p.dias)));
  return ordenarDias(L);
}

const RANGO_TIPO: Record<TipoEtapa, number> = { preservicio: 0, dia0: 1, dia: 2, inseminacion: 3, transferencia: 3 };
export function ordenarDias<T extends { fecha: Fecha; prot?: EtapaDia | null }>(l: T[]): T[] {
  return [...l].sort((a, b) => a.fecha.localeCompare(b.fecha) || (RANGO_TIPO[a.prot?.tipo ?? 'dia'] - RANGO_TIPO[b.prot?.tipo ?? 'dia']) || (a.prot?.grupo ?? '').localeCompare(b.prot?.grupo ?? ''));
}

// ---------------------------------------------------------------- editar el plan de un protocolo (10/11/2026)

const TIPO_DE_SUB: Record<string, TipoEtapa> = { dia0: 'dia0', preservicio: 'dia', inseminacion: 'inseminacion', transferencia: 'transferencia' };
/** Pre-servicio y día del protocolo son la misma clase de día (solo el check): cambia según caiga antes o después del Día 0. */
const claseTipo = (t: TipoEtapa): TipoEtapa => (t === 'preservicio' ? 'dia' : t);

/** Qué etapa del protocolo es un día según su trabajo reproductivo (Día 0, día del protocolo, IATF, transferencia); null = ninguna. */
export function tipoDelDia(d: { trabajos: TrabajoJornada[] }): TipoEtapa | null {
  const t = d.trabajos.find((x) => x.clase === 'reproductivo' && x.sub in TIPO_DE_SUB);
  return t ? TIPO_DE_SUB[t.sub] : null;
}

export interface PlanDeProtocolo<T extends DiaPlan> {
  dias: T[];
  protocolo: ProtocoloCampana;
  errores: string[];
  /** En palabras, los días que cambian de etapa (para confirmar). */
  cambios: string[];
}

/**
 * Al editar el plan de un protocolo, la etapa de cada día (la que se ve en la línea de tiempo y abre la manga) sigue a lo
 * que se hace ese día. Error de la piloto del 10/11/2026: en la FIV N.º 9 el retiro pasó al 12/11 y la transferencia a un
 * día nuevo, el 21/11; el plan se guardaba, pero la línea de tiempo seguía con las etapas viejas (el día nuevo no tenía
 * etapa y el del 12/11 seguía siendo la transferencia).
 * - Un día que ya se abrió en la manga (`conJornada` = claves de etapa con jornada) conserva su etapa: se le pueden mover
 *   la fecha y los trabajos extra, pero no cambiar lo que se hace (error).
 * - Un día que sigue siendo de la misma clase conserva su etapa si es un Día 0 o si el protocolo viene del Excel (así sus
 *   columnas se siguen reconociendo). Si no, el nombre se rehace con los días desde su Día 0: «Retiro de implantes (Día 8)»
 *   (si lo que se hace dice retiro), «Día 5», «IATF (Día 10)», «Transferencia (Día 17)»; antes del Día 0, pre-servicio.
 * - Un día sin trabajo reproductivo del protocolo deja de ser un día del protocolo.
 * - El Día 0 de cada grupo sale de su día en el plan.
 */
export function protocoloDelPlan<T extends DiaPlan & { orig?: Fecha }>(protocolo: ProtocoloCampana, viejo: DiaPlan[], nuevo: T[], conJornada: Set<string> = new Set()): PlanDeProtocolo<T> {
  const errores: string[] = [];
  const cambios: string[] = [];
  const varios = protocolo.grupos.length > 1;
  type Paso = { d: T; op: EtapaDia | null; tipo: TipoEtapa | null; fija: EtapaDia | null; grupo: string };
  const pasos: Paso[] = nuevo.map((d) => {
    const op = (d.orig ? viejo.find((v) => v.fecha === d.orig)?.prot : null) ?? null;
    const tipo = tipoDelDia(d);
    let fija: EtapaDia | null = null;
    if (op && conJornada.has(claveEtapa(op))) {
      if (!tipo || claseTipo(tipo) !== claseTipo(op.tipo)) errores.push(`El ${fmt(d.fecha)} ya se abrió en la manga como «${textoEtapa(op)}»: no se puede cambiar lo que se hace ese día (sí se le pueden agregar trabajos extra).`);
      fija = op;
    } else if (op && tipo && claseTipo(tipo) === claseTipo(op.tipo) && (tipo === 'dia0' || protocolo.deExcel)) fija = op;
    return { d, op, tipo, fija, grupo: op?.grupo ?? '' };
  });
  // el Día 0 de cada grupo (del plan nuevo; si un grupo no tiene, el que tenía)
  const dia0 = new Map<string, Fecha>();
  for (const g of protocolo.grupos) dia0.set(varios ? g.nombre : '', g.dia0);
  const d0s = pasos.filter((p) => (p.fija ?? (p.tipo ? { tipo: p.tipo } : null))?.tipo === 'dia0');
  const vistos = new Set<string>();
  for (const p of [...d0s].sort((a, b) => a.d.fecha.localeCompare(b.d.fecha))) {
    if (!p.fija && !p.op && varios) p.grupo = protocolo.grupos.find((g) => !vistos.has(g.nombre))?.nombre ?? '';
    if (!vistos.has(p.grupo)) { vistos.add(p.grupo); dia0.set(p.grupo, p.d.fecha); }
  }
  // el grupo de un día nuevo: el del último Día 0 hasta esa fecha
  const grupoDe = (f: Fecha): string => [...dia0.entries()].filter(([, x]) => x <= f).sort((a, b) => b[1].localeCompare(a[1]))[0]?.[0]
    ?? [...dia0.entries()].sort((a, b) => a[1].localeCompare(b[1]))[0]?.[0] ?? '';
  const usadas = new Set(pasos.filter((p) => p.fija).map((p) => claveEtapa(p.fija!)));
  let nPre = pasos.filter((p) => p.op?.tipo === 'preservicio').length;
  const out = pasos.map((p): T => {
    let prot: EtapaDia | null = p.fija;
    if (!prot && p.tipo) {
      const grupo = p.op || !varios ? p.grupo : grupoDe(p.d.fecha);
      const d0 = dia0.get(grupo) ?? null;
      const n = d0 ? diasEntre(d0, p.d.fecha) : null;
      const dN = n !== null ? ` (Día ${n})` : '';
      if (p.tipo === 'dia0') prot = { etapa: 'Día 0', grupo, tipo: 'dia0' };
      else if (p.tipo === 'inseminacion') prot = { etapa: `IATF${dN}`, grupo, tipo: 'inseminacion' };
      else if (p.tipo === 'transferencia') prot = { etapa: `Transferencia${dN}`, grupo, tipo: 'transferencia' };
      else if (n !== null && n < 0) {
        prot = p.op?.tipo === 'preservicio' ? { ...p.op, grupo: '' } : { etapa: `Pre-servicio ${++nPre}`, grupo: '', tipo: 'preservicio' };
      } else {
        const texto = [p.d.detalle, ...p.d.trabajos.filter((t) => t.clase === 'reproductivo').map((t) => t.detalle ?? '')].join(' ');
        const etapa = n === null ? p.op?.etapa ?? 'Día del protocolo' : /retiro/i.test(texto) ? `Retiro de implantes (Día ${n})` : `Día ${n}`;
        prot = { etapa, grupo, tipo: 'dia' };
      }
      // dos días con el mismo nombre: el segundo lleva un número (los servicios y el Día 0 no se repiten: error abajo)
      if (prot.tipo === 'dia' || prot.tipo === 'preservicio') {
        let k = 2;
        const base = prot.etapa;
        while (usadas.has(claveEtapa(prot))) prot = { ...prot, etapa: `${base} (${k++})` };
      }
      usadas.add(claveEtapa(prot));
    }
    const igual = !!prot && !!p.op && claveEtapa(prot) === claveEtapa(p.op) && prot.etapa === p.op.etapa;
    if (!igual && (prot || p.op)) cambios.push(prot ? `${fmt(p.d.fecha)}: ${p.op ? `pasa de «${textoEtapa(p.op)}» a` : 'día nuevo del protocolo,'} «${textoEtapa(prot)}».` : `${fmt(p.d.fecha)}: deja de ser «${textoEtapa(p.op!)}» (no tiene un trabajo del protocolo).`);
    // el detalle que era el nombre de la etapa sigue al nombre nuevo (lo escrito a mano se respeta)
    const detalle = prot && p.op && (!p.d.detalle.trim() || p.d.detalle === textoEtapa(p.op)) ? textoEtapa(prot) : prot && !p.d.detalle.trim() ? textoEtapa(prot) : p.d.detalle;
    return { ...p.d, detalle, prot };
  });
  // un solo Día 0 y un solo servicio por grupo
  const conProt = out.filter((d) => d.prot);
  for (const t of ['dia0', 'inseminacion', 'transferencia'] as TipoEtapa[]) {
    const porGrupo = new Map<string, Fecha[]>();
    for (const d of conProt.filter((x) => x.prot!.tipo === t)) porGrupo.set(d.prot!.grupo, [...(porGrupo.get(d.prot!.grupo) ?? []), d.fecha]);
    for (const [g, fs] of porGrupo) if (fs.length > 1) errores.push(`Hay ${fs.length} días de ${t === 'dia0' ? 'Día 0' : t === 'inseminacion' ? 'inseminación' : 'transferencia'}${g ? ` en el ${g}` : ''} (${fs.map(fmt).join(', ')}): deja uno solo${t === 'dia0' ? '' : ' o pon otro trabajo en los demás'}.`);
  }
  const grupos = protocolo.grupos.map((g) => ({ ...g, dia0: dia0.get(varios ? g.nombre : '') ?? g.dia0 }));
  return { dias: out, protocolo: { ...protocolo, grupos }, errores, cambios };
}

/** Lo mínimo de un evento reproductivo para estas reglas (los del Excel y los de la manga). */
export interface EvProt {
  id: string;
  animal: string;
  programa: string;
  tipo: string;
  titulo: string;
  resultado: string;
  detalle: string;
  fecha: Fecha | null;
  toro: string;
  vieneDe: string | null;
  /** Transferencia: la donante del embrión (para el análisis del protocolo). */
  donante?: string;
}

/** ¿Es un evento de esa etapa y grupo? */
export function deEtapa(e: EvProt, x: EtapaDia): boolean {
  const et = etiquetaDia(e);
  if (et !== etiquetaEtapa(x)) return false;
  // un protocolo de un solo grupo (grupo vacío) toma todo lo de esa etapa
  return x.tipo === 'preservicio' || !x.grupo || grupoDeDetalle(e.detalle) === x.grupo;
}

const moda = (l: Fecha[]): Fecha | null => {
  const m = new Map<Fecha, number>();
  for (const f of l) m.set(f, (m.get(f) ?? 0) + 1);
  return [...m.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0]?.[0] ?? null;
};

/**
 * Un protocolo que está en el Excel (IATF o FIV), armado como plan: sus grupos (por el Día 0 de cada uno), los
 * pre-servicios que ya hubo, y por grupo el Día 0, el Día 8 y el servicio, con la fecha del Excel o, si todavía no se
 * hizo, la de la plantilla. Sus animales = los que tienen algo en ese trabajo.
 */
export function protocoloDesdeExcel(programa: string, tipo: 'IATF' | 'FIV', evs: EvProt[]): { protocolo: ProtocoloCampana; dias: DiaPlan[]; animales: string[] } {
  const suyos = evs.filter((e) => e.programa === programa);
  const d0 = suyos.filter((e) => e.tipo === 'protocolo' && etiquetaDia(e) === 'Día 0' && e.fecha);
  const porGrupo = new Map<string, Fecha[]>();
  for (const e of d0) {
    const g = grupoDeDetalle(e.detalle);
    // la fecha del grupo sale de las que se trabajaron o refugaron ahí (no de las que solo vinieron)
    const peso = e.resultado === TRABAJADA || e.resultado === REFUGADA ? 3 : 1;
    porGrupo.set(g, [...(porGrupo.get(g) ?? []), ...Array<Fecha>(peso).fill(e.fecha!)]);
  }
  const grupos: GrupoProtocolo[] = [...porGrupo.entries()].map(([nombre, fs]) => ({ nombre, dia0: moda(fs)! })).sort((a, b) => a.dia0.localeCompare(b.dia0) || a.nombre.localeCompare(b.nombre, 'es', { numeric: true }));
  if (!grupos.length) {
    const f = moda(suyos.filter((e) => e.fecha).map((e) => e.fecha!));
    if (f) grupos.push({ nombre: '', dia0: f });
  }
  const pasos = PLANTILLAS[tipo];
  const dias: DiaPlan[] = [];
  // pre-servicios del Excel (para todos)
  const pre = new Map<string, Fecha[]>();
  for (const e of suyos.filter((x) => x.tipo === 'preservicio' && x.fecha)) { const et = etiquetaDia(e); pre.set(et, [...(pre.get(et) ?? []), e.fecha!]); }
  for (const [et, fs] of pre) dias.push(diaDeEtapa({ etapa: et, grupo: '', tipo: 'preservicio' }, moda(fs)!));
  const varios = grupos.length > 1;
  for (const g of grupos) {
    const grupo = varios ? g.nombre : '';
    for (const p of pasos) {
      const x: EtapaDia = { etapa: p.etapa, grupo, tipo: p.tipo };
      const hechos = suyos.filter((e) => e.fecha && deEtapa(e, x));
      const f = moda(hechos.filter((e) => e.resultado === TRABAJADA || e.tipo === 'inseminacion' || e.tipo === 'transferencia').map((e) => e.fecha!)) ?? moda(hechos.map((e) => e.fecha!)) ?? sumarDias(g.dia0, p.dias);
      dias.push(diaDeEtapa(x, p.tipo === 'dia0' ? g.dia0 : f));
    }
  }
  return {
    protocolo: { tipo, programa, deExcel: true, grupos: grupos.map((g) => ({ ...g, nombre: varios ? g.nombre : '' })) },
    dias: ordenarDias(dias),
    animales: [...new Set(suyos.map((e) => e.animal))],
  };
}

/** Cómo le fue a cada animal en su Día 0: el grupo donde se trabajó (o se refugó) y el detalle (calificación, motivo). */
export interface SituacionDia0 {
  grupo: string;
  resultado: typeof TRABAJADA | typeof REFUGADA;
  detalle: string;
  fecha: Fecha | null;
}

export function situacionesDia0(evs: EvProt[], programa: string): Map<string, SituacionDia0> {
  const m = new Map<string, SituacionDia0>();
  const l = evs.filter((e) => e.programa === programa && e.tipo === 'protocolo' && etiquetaDia(e) === 'Día 0' && (e.resultado === TRABAJADA || e.resultado === REFUGADA))
    .sort((a, b) => (a.fecha ?? '').localeCompare(b.fecha ?? ''));
  for (const e of l) {
    const ya = m.get(e.animal);
    // trabajada manda sobre refugada (una refugada en el grupo 1 puede entrar en el grupo 2)
    if (ya && ya.resultado === TRABAJADA && e.resultado === REFUGADA) continue;
    m.set(e.animal, { grupo: grupoDeDetalle(e.detalle), resultado: e.resultado as SituacionDia0['resultado'], detalle: e.detalle, fecha: e.fecha });
  }
  return m;
}

/**
 * La lista de un día del protocolo. Pre-servicio: todos los del protocolo. Día 0 de un grupo: los que no se trabajaron
 * en el Día 0 de otro grupo. Día 8 y servicio: las que entraron (trabajadas) en el Día 0 de ese grupo. Si el protocolo
 * todavía no tiene ningún Día 0 anotado, todos.
 */
/**
 * Los animales del protocolo: los de la campaña más los que se trabajaron (Buena o Regular) en su Día 0 aunque no
 * estuvieran en la lista (otra tropa, «fuera de la lista del día»): entraron al protocolo y siguen en él (06/11/2026).
 */
export function miembrosDelProtocolo(animales: string[], sit: Map<string, SituacionDia0>): string[] {
  const set = new Set(animales);
  const out = [...animales];
  for (const [a, s] of sit) if (s.resultado === TRABAJADA && !set.has(a)) { set.add(a); out.push(a); }
  return out;
}

/**
 * Animales que entraron a un protocolo (trabajados en su Día 0) sin ser miembros de su campaña: vinieron de otra tropa y
 * se trabajaron «fuera de la lista del día». Se agregan a la campaña para que estén en todas partes (asignar toro o
 * tropa, listas, Avance, comparación) (06/11/2026).
 */
export function ajenasDelProtocolo(campana: { id: string; plan?: { protocolo?: ProtocoloCampana | null } | null }, miembros: string[], sit: Map<string, SituacionDia0>): string[] {
  if (!campana.plan?.protocolo) return [];
  const set = new Set(miembros);
  return [...sit].filter(([a, s]) => s.resultado === TRABAJADA && !set.has(a)).map(([a]) => a);
}

// ---------------------------------------------------------------- salir del protocolo (17/11/2026)

/** Comienzo del aviso de la manga para la vaca que salió del protocolo con el implante puesto. */
export const AVISO_IMPLANTE = 'Retirar implante';

/** Resultado del evento que deja en un protocolo la vaca que se trabajó en otro (se pasó al del día siguiente). */
export const PASO_OTRO = 'Pasó a otro protocolo';

/**
 * Por qué una vaca que entró al protocolo (trabajada en su Día 0) ya no está en él (pedido del 17/11/2026):
 * - `noAsistio`: no vino a un día del protocolo (después del Día 0) y no volvió después. Sale de la lista de los días que
 *   siguen. Si el día que faltó no era el del servicio, todavía tiene el implante de progesterona: se avisa en la manga.
 * - `otroProtocolo`: faltó y se trabajó en el mismo día de otro protocolo («Trabajar de todos modos»): sigue en ese.
 * `desde` = el primer día del que ya no es (los días con esa fecha o después no la cuentan).
 */
export interface FueraProtocolo {
  animal: string;
  motivo: 'noAsistio' | 'otroProtocolo';
  desde: Fecha;
  /** El día que faltó o el día en que se trabajó en el otro protocolo. */
  fecha: Fecha;
  /** La etapa que faltó («Día 6») o la del otro protocolo. */
  etapa: string;
  /** Faltó al día del servicio (inseminación o transferencia): ya no tiene implante. */
  servicio: boolean;
  /** El otro protocolo (solo `otroProtocolo`). */
  destino: string;
}

const ASISTE = new Set([TRABAJADA, SIN_APLICAR, REFUGADA, SE_PASO]);
const esServicioEv = (e: { tipo: string }) => e.tipo === 'inseminacion' || e.tipo === 'transferencia';
/** ¿Vino ese día a algo del protocolo? (trabajada, sin aplicar, refugada, se pasó o servida). */
const asistio = (e: EvProt) => esServicioEv(e) || ((e.tipo === 'protocolo' || e.tipo === 'preservicio') && ASISTE.has(e.resultado));

/** Las vacas que entraron al protocolo y salieron de él (`evs` = los eventos de ese protocolo). */
export function fueraDelProtocolo(evs: EvProt[], sit: Map<string, SituacionDia0>): Map<string, FueraProtocolo> {
  const out = new Map<string, FueraProtocolo>();
  const por = new Map<string, EvProt[]>();
  for (const e of evs) if (e.fecha && sit.get(e.animal)?.resultado === TRABAJADA) { const l = por.get(e.animal); if (l) l.push(e); else por.set(e.animal, [e]); }
  for (const [a, l0] of por) {
    const l = [...l0].sort((x, y) => x.fecha!.localeCompare(y.fecha!));
    const mov = [...l].reverse().find((e) => e.resultado === PASO_OTRO);
    if (mov) {
      const ultima = [...l].reverse().find((e) => e.fecha! < mov.fecha! && asistio(e));
      const m = /^A (.+?) el \d{2}\/\d{2}\/\d{4}(?: · (.*))?$/.exec(mov.detalle.trim());
      out.set(a, { animal: a, motivo: 'otroProtocolo', desde: ultima ? sumarDias(ultima.fecha!, 1) : mov.fecha!, fecha: mov.fecha!, etapa: m?.[2] ?? '', servicio: false, destino: m?.[1] ?? '' });
      continue;
    }
    // el primer día que faltó (después del Día 0) sin volver a venir después
    for (const e of l) {
      if (e.tipo !== 'protocolo' || !noAsistio(e.resultado) || etiquetaDia(e) === 'Día 0') continue;
      // volvió: se trabajó (o se sirvió) en un día posterior del protocolo («Trabajar de todos modos»); venir sin aplicar no
      if (l.some((y) => y.fecha! > e.fecha! && (esServicioEv(y) || (y.tipo === 'protocolo' && y.resultado === TRABAJADA)))) continue;
      const et = etiquetaDia(e);
      out.set(a, { animal: a, motivo: 'noAsistio', desde: sumarDias(e.fecha!, 1), fecha: e.fecha!, etapa: et, servicio: et === 'Inseminación' || et === 'Transferencia', destino: '' });
      break;
    }
  }
  return out;
}

/** ¿Ya no es del protocolo ese día? (salió antes de esa fecha). */
const salio = (f: FueraProtocolo | undefined, fecha: Fecha | null | undefined): boolean => !!f && !!fecha && f.desde <= fecha;

/** Lo que dice la manga de una vaca que salió del protocolo. */
export function textoFuera(f: FueraProtocolo): string {
  return f.motivo === 'otroProtocolo'
    ? `Pasó a ${f.destino || 'otro protocolo'} el ${fmt(f.fecha)}${f.etapa ? ` (${f.etapa})` : ''}`
    : `Salió del protocolo: no vino ${f.servicio ? 'a la' : 'al'} ${f.etapa} (${fmt(f.fecha)})`;
}

export function listaDelDia(x: EtapaDia, animalesCampana: string[], sit: Map<string, SituacionDia0>, fuera?: Map<string, FueraProtocolo>, fecha?: Fecha): string[] {
  const animales = miembrosDelProtocolo(animalesCampana, sit);
  if (x.tipo === 'preservicio') return animales;
  if (x.tipo === 'dia0') return animales.filter((a) => { const s = sit.get(a); return !s || s.resultado !== TRABAJADA || !x.grupo || s.grupo === x.grupo; });
  if (!sit.size) return animales;
  return animales.filter((a) => { const s = sit.get(a); return !!s && s.resultado === TRABAJADA && (!x.grupo || s.grupo === x.grupo) && !salio(fuera?.get(a), fecha); });
}

/** Por qué un animal que se leyó no está en la lista del día (para la banda de la manga); vacío si está. */
export function porQueNoEsDelDia(animal: string, x: EtapaDia, animales: Set<string>, sit: Map<string, SituacionDia0>, dias: DiaPlan[], fuera?: Map<string, FueraProtocolo>, fecha?: Fecha): string {
  const s = sit.get(animal);
  const f = fuera?.get(animal);
  if (x.tipo !== 'dia0' && x.tipo !== 'preservicio' && s?.resultado === TRABAJADA && salio(f, fecha)) return textoFuera(f!);
  if (!animales.has(animal) && !(s && s.resultado === TRABAJADA)) return 'No es de este protocolo';
  if (x.tipo === 'preservicio') return '';
  if (x.tipo === 'dia0') return s && s.resultado === TRABAJADA && x.grupo && s.grupo !== x.grupo ? `Ya entró en el Día 0 del ${s.grupo}${s.fecha ? ` (${fmt(s.fecha)})` : ''}` : '';
  if (!sit.size) return '';
  if (!s) return 'No pasó por el Día 0: no entró al protocolo';
  if (s.resultado === REFUGADA) {
    const motivo = /(?:Calificación|Motivo): ([^·]+)/.exec(s.detalle)?.[1]?.trim();
    return `Refugada en el Día 0${motivo ? ` (${motivo})` : ''}: no sigue en el protocolo`;
  }
  if (x.grupo && s.grupo !== x.grupo) {
    const suyo = dias.find((d) => d.prot && d.prot.grupo === s.grupo && etiquetaEtapa(d.prot) === etiquetaEtapa(x));
    return `Es del ${s.grupo || 'otro grupo'}${suyo ? `: su ${x.etapa} es el ${fmt(suyo.fecha)}` : ''}`;
  }
  return '';
}

/** El día del plan para hoy: el de hoy, si no el último atrasado sin jornada, si no el próximo. */
export function diaParaHoy(dias: DiaPlan[], hoy: Fecha, hechos: Set<string> = new Set()): DiaPlan | null {
  const p = ordenarDias(dias.filter((d) => d.prot));
  return p.find((d) => d.fecha === hoy && !hechos.has(claveEtapa(d.prot!)))
    ?? p.find((d) => d.fecha === hoy)
    ?? [...p].reverse().find((d) => d.fecha < hoy && !hechos.has(claveEtapa(d.prot!)))
    ?? p.find((d) => d.fecha > hoy)
    ?? p[p.length - 1] ?? null;
}

// ---------------------------------------------------------------- lo de la manga como eventos del protocolo

export interface JornadaProt {
  id: string;
  nombre: string;
  fecha: Fecha;
  estado: 'abierta' | 'cerrada';
  campanaId?: string | null;
  actividades: { protocolo?: ProtocoloJornada | null };
}

export interface CampanaProt {
  id: string;
  plan?: { dias: DiaPlan[]; protocolo?: ProtocoloCampana | null } | null;
}

export interface EventoProtManga extends EvProt {
  fechaAprox: false;
  origen: string;
}

const califDe = (d: Pasada['datos']) => d.calif ?? (d.descarte?.motivo ? 'Descarte' : null);

/**
 * Lo que dejó cada pasada en un día del protocolo (la última pasada de cada animal manda) y «No asistió» para las de la
 * lista del día que no vinieron, cuando la jornada terminó o ya pasó su fecha. Los servicios (inseminada, transferida)
 * los da reproDeManga; aquí van solo los que no se sirvieron. `base` = los eventos que ya hay (el Excel), para saber el
 * grupo y el Día 0 de cada animal.
 */
/** La pasada solo tiene trabajos aislados: ningún ✓ del día, sin servicio ni transferencia (19/11/2026). */
function soloAisladoEn(d: Pasada['datos']): boolean {
  const ex = d.extras ?? [];
  if (!ex.length || d.servicio?.toro?.trim() || d.transferencia?.embrion?.trim()) return false;
  return (d.hechos ?? []).every((h) => ex.some((t) => t.id === h));
}

export function eventosProtocoloManga(e: {
  jornadas: JornadaProt[];
  pasadas: Pasada[];
  campanas: CampanaProt[];
  miembros: { campanaId: string; animalId: string }[];
  base: EvProt[];
  hoy: Fecha;
}): EventoProtManga[] {
  const out: EventoProtManga[] = [];
  const porJornada = new Map<string, Pasada[]>();
  for (const p of e.pasadas) { const l = porJornada.get(p.jornadaId); if (l) l.push(p); else porJornada.set(p.jornadaId, [p]); }
  const conProt = e.jornadas.filter((j) => j.actividades.protocolo && j.campanaId);
  // primero los Día 0 (dan el grupo de cada animal), después los demás días
  const orden = [...conProt].sort((a, b) => (a.actividades.protocolo!.tipo === 'dia0' ? 0 : 1) - (b.actividades.protocolo!.tipo === 'dia0' ? 0 : 1) || a.fecha.localeCompare(b.fecha));
  const hechoEn = new Map<string, Set<string>>(); // campaña|clave → animales que pasaron
  for (const j of orden) {
    const x = j.actividades.protocolo!;
    const c = e.campanas.find((k) => k.id === j.campanaId);
    const prot = c?.plan?.protocolo;
    if (!prot) continue;
    const et = etiquetaEtapa(x);
    const ultima = new Map<string, Pasada>();
    for (const p of [...(porJornada.get(j.id) ?? [])].sort((a, b) => a.orden - b.orden)) ultima.set(p.animalId, p);
    const k = `${prot.programa}|${claveEtapa(x)}`;
    const vinieron = hechoEn.get(k) ?? new Set<string>();
    hechoEn.set(k, vinieron);
    for (const p of ultima.values()) {
      const d = p.datos;
      vinieron.add(p.animalId);
      const cal = califDe(d);
      let resultado = '';
      const det: string[] = [x.grupo];
      if (d.noTrab?.escapo) resultado = SE_PASO;
      else if (d.noTrab?.refugo || (x.tipo === 'dia0' && !!cal && cal !== 'Buena' && cal !== 'Regular')) resultado = REFUGADA; // Día 0: solo Buena y Regular entran
      else if (x.tipo === 'dia0' && !cal) resultado = SIN_APLICAR; // sin calificar (solo otros trabajos): no es refugo (01/11/2026)
      else if (d.noTrab) resultado = SIN_APLICAR;
      // 19/11/2026: solo se le hizo un trabajo aislado (una palpación a una vaca de otra tropa): vino, pero no es del día
      else if (soloAisladoEn(d)) { resultado = SIN_APLICAR; det.push(`Solo trabajo aislado: ${(d.extras ?? []).map((t) => t.nombre).join(', ')}`); }
      else if (x.tipo === 'inseminacion' || x.tipo === 'transferencia') continue; // servida (o todavía sin cargar): lo da reproDeManga (con la observación)
      else resultado = TRABAJADA;
      if (x.tipo === 'dia0' && cal) det.push(`Calificación: ${cal}`);
      else if (x.tipo === 'dia0' && resultado === SIN_APLICAR && !d.noTrab) det.push(d.diag?.resultado === 'Preñada' ? 'No entró al protocolo: Preñada' : 'No entró al protocolo: Sin calificación');
      if (d.noTrab?.motivo && !d.noTrab.escapo) det.push(`Motivo: ${d.noTrab.motivo.replace(/^No (inseminada|transferida): /i, '').replace(/^Refugo en la transferencia:?\s*/i, '') || 'Sin motivo'}`);
      if (d.obs?.trim()) det.push(`Observación: ${d.obs.trim()}`);
      if (d.fueraDeLista) det.push('Fuera de la lista del día');
      if (x.tipo === 'dia0' && d.toro?.trim() && resultado === TRABAJADA) det.push(`Toro asignado: ${d.toro.trim()}${d.semen ? ` (semen ${d.semen.toLowerCase()})` : ''}`);
      out.push({
        id: `prot|${j.id}|${p.animalId}`, animal: p.animalId, programa: prot.programa, tipo: x.tipo === 'preservicio' ? 'preservicio' : 'protocolo',
        titulo: `${prot.programa} · ${et}`, resultado, detalle: det.filter(Boolean).join(' · '), fecha: j.fecha, fechaAprox: false,
        toro: x.tipo === 'dia0' && resultado === TRABAJADA ? d.toro?.trim() ?? '' : '', vieneDe: null, origen: `Manga · ${j.nombre} · ${p.hora.slice(0, 5)}`,
      });
    }
  }
  // 17/11/2026: la vaca de un protocolo que se trabajó en un día (después del Día 0) de OTRO protocolo («Trabajar de
  // todos modos»: faltó al suyo y vino al del día siguiente) se pasa a ese: entra a su Día 0 (con la calificación y la
  // fecha de su Día 0 de verdad) y en el suyo queda «Pasó a otro protocolo» (sale de sus listas desde el día que faltó)
  out.push(...movidasEntreProtocolos(orden, porJornada, e.campanas, [...e.base, ...out]));
  // «No asistió»: los de la lista del día que no pasaron por ninguna jornada de ese día (cuando el día terminó)
  const vistos = new Set<string>();
  for (const j of orden) {
    const x = j.actividades.protocolo!;
    const c = e.campanas.find((k) => k.id === j.campanaId)!;
    const prot = c.plan?.protocolo;
    if (!prot) continue;
    // por trabajo de REPRODUCCIÓN (si por error hubiera dos campañas del mismo protocolo, no se repite)
    const k = `${prot.programa}|${claveEtapa(x)}`;
    if (vistos.has(k)) continue;
    const progDe = (y: JornadaProt) => e.campanas.find((w) => w.id === y.campanaId)?.plan?.protocolo?.programa;
    const delDia = orden.filter((y) => progDe(y) === prot.programa && claveEtapa(y.actividades.protocolo!) === claveEtapa(x));
    // el día terminó (todas sus jornadas cerradas, o ya pasó la fecha de la última) y se trabajó en la manga: una
    // jornada de ese día sin ninguna pasada no deja «No asistió» a toda la lista (v0.9.15)
    if (!delDia.every((y) => y.estado === 'cerrada' || y.fecha < e.hoy)) continue;
    if (!(hechoEn.get(k)?.size)) continue;
    vistos.add(k);
    // con lo de los días anteriores ya anotado (las que faltaron antes ya salieron del protocolo)
    const todos = [...e.base, ...out].filter((y) => y.programa === prot.programa);
    const sit = situacionesDia0(todos, prot.programa);
    const animales = [...new Set(e.miembros.filter((m) => e.campanas.some((w) => w.id === m.campanaId && w.plan?.protocolo?.programa === prot.programa)).map((m) => m.animalId))];
    const vinieron = hechoEn.get(k) ?? new Set();
    const ult = delDia.map((y) => y.fecha).sort().pop()!;
    const ya = new Set(todos.filter((b) => deEtapa(b, x)).map((b) => b.animal));
    const desdeAntes = delDia.map((y) => y.fecha).sort()[0];
    for (const a of listaDelDia(x, animales, sit, fueraDelProtocolo(todos, sit), desdeAntes)) {
      if (vinieron.has(a) || ya.has(a)) continue;
      out.push({
        id: `prot-na|${c.id}|${claveEtapa(x)}|${a}`, animal: a, programa: prot.programa, tipo: x.tipo === 'preservicio' ? 'preservicio' : 'protocolo',
        titulo: `${prot.programa} · ${etiquetaEtapa(x)}`, resultado: NO_ASISTIO, detalle: x.grupo, fecha: ult, fechaAprox: false, toro: '', vieneDe: null,
        origen: `Manga · ${textoEtapa(x)} (no pasó por la manga)`,
      });
    }
  }
  return out;
}

/**
 * Las vacas que se trabajaron en un día de un protocolo (después de su Día 0) sin haber entrado a él, y que sí entraron
 * (trabajadas) en el Día 0 de otro protocolo en los 40 días anteriores: se pasan al protocolo donde se trabajaron.
 * Devuelve, por cada una, el Día 0 que se le suma al protocolo nuevo y «Pasó a otro protocolo» en el de antes.
 */
function movidasEntreProtocolos(orden: JornadaProt[], porJornada: Map<string, Pasada[]>, campanas: CampanaProt[], evs: EvProt[]): EventoProtManga[] {
  const out: EventoProtManga[] = [];
  // Día 0 trabajado de cada vaca, en cada protocolo
  const d0 = new Map<string, EvProt[]>();
  for (const x of evs) if (x.tipo === 'protocolo' && x.resultado === TRABAJADA && x.fecha && etiquetaDia(x) === 'Día 0') { const l = d0.get(x.animal); if (l) l.push(x); else d0.set(x.animal, [x]); }
  const hechas = new Set<string>();
  for (const j of [...orden].sort((a, b) => a.fecha.localeCompare(b.fecha))) {
    const x = j.actividades.protocolo!;
    if (x.tipo === 'preservicio') continue;
    const prot = campanas.find((k) => k.id === j.campanaId)?.plan?.protocolo;
    if (!prot) continue;
    const ultima = new Map<string, Pasada>();
    for (const p of [...(porJornada.get(j.id) ?? [])].sort((a, b) => a.orden - b.orden)) ultima.set(p.animalId, p);
    if (x.tipo === 'dia0') {
      // entró (Buena o Regular) al Día 0 de este protocolo hasta 9 días después de entrar al de otro (antes de su servicio):
      // se pasó a este, que le pone su implante; en el otro queda «Pasó a otro protocolo» (sin aviso de implante)
      for (const p of ultima.values()) {
        const cal = califDe(p.datos);
        if ((p.datos.noTrab && !p.datos.noTrab.refugo) || (cal !== 'Buena' && cal !== 'Regular')) continue;
        const de = (d0.get(p.animalId) ?? []).filter((y) => y.programa !== prot.programa && y.fecha! < j.fecha && diasEntre(y.fecha!, j.fecha) <= 9).sort((a, b) => a.fecha!.localeCompare(b.fecha!)).pop();
        if (!de || hechas.has(`${p.animalId}|${de.programa}>`)) continue;
        hechas.add(`${p.animalId}|${de.programa}>`);
        out.push({
          id: `prot-mov|${de.programa}|${p.animalId}`, animal: p.animalId, programa: de.programa, tipo: 'protocolo', titulo: `${de.programa} · ${PASO_OTRO}`, resultado: PASO_OTRO,
          detalle: `A ${prot.programa} el ${fmt(j.fecha)} · ${textoEtapa(x)}`, fecha: j.fecha, fechaAprox: false, toro: '', vieneDe: null, origen: `Manga · ${j.nombre}`,
        });
      }
      continue;
    }
    for (const p of ultima.values()) {
      const d = p.datos;
      if (d.noTrab && !d.noTrab.refugo) continue;
      if ((x.tipo === 'inseminacion' && !d.servicio?.toro?.trim()) || (x.tipo === 'transferencia' && !d.transferencia?.embrion?.trim())) continue;
      const suyos = d0.get(p.animalId) ?? [];
      if (suyos.some((y) => y.programa === prot.programa) || hechas.has(`${p.animalId}|${prot.programa}`)) continue;
      const de = suyos.filter((y) => y.fecha! <= j.fecha && diasEntre(y.fecha!, j.fecha) <= 40).sort((a, b) => a.fecha!.localeCompare(b.fecha!)).pop();
      if (!de) continue;
      hechas.add(`${p.animalId}|${prot.programa}`);
      const calif = /Calificación: [^·]+/.exec(de.detalle)?.[0]?.trim();
      out.push({
        id: `prot-mov0|${prot.programa}|${p.animalId}`, animal: p.animalId, programa: prot.programa, tipo: 'protocolo', titulo: `${prot.programa} · Día 0`, resultado: TRABAJADA,
        detalle: [x.grupo, calif ?? '', `Día 0 en ${de.programa} (${fmt(de.fecha!)}): pasó a este protocolo el ${fmt(j.fecha)}`].filter(Boolean).join(' · '),
        fecha: de.fecha, fechaAprox: false, toro: de.toro, vieneDe: null, origen: `Manga · ${j.nombre} (trabajada de todos modos)`,
      });
      out.push({
        id: `prot-mov|${de.programa}|${p.animalId}`, animal: p.animalId, programa: de.programa, tipo: 'protocolo', titulo: `${de.programa} · ${PASO_OTRO}`, resultado: PASO_OTRO,
        detalle: `A ${prot.programa} el ${fmt(j.fecha)} · ${textoEtapa(x)}`, fecha: j.fecha, fechaAprox: false, toro: '', vieneDe: null, origen: `Manga · ${j.nombre}`,
      });
    }
  }
  return out;
}

// ---------------------------------------------------------------- comparar los días del protocolo

export interface ColumnaDia {
  clave: string;
  etapa: EtapaDia;
  fecha: Fecha;
  estado: 'hecho' | 'hoy' | 'pendiente' | 'atrasado';
  /** En lista: las que se esperaban ese día (las que vinieron más las que no asistieron). */
  enLista: number;
  vinieron: number;
  trabajadas: number;
  sinAplicar: number;
  /** Vinieron sin ser de la lista de este día (en el Día 0: entraron en el Día 0 de otro grupo; después: de otro grupo o
   *  refugadas). No cuentan en la lista ni en el refugo. */
  otroGrupo: number;
  refugadas: number;
  sePaso: number;
  noAsistieron: number;
  /** Faltaron a un día anterior y se trabajaron en otro protocolo: desde este día ya no son de este (17/11/2026). */
  pasaron: number;
  /** Las que vinieron y no entraron (vino sin aplicar o refugada) sobre las que vinieron; solo Día 0 y servicio. */
  refugo: { n: number; pct: number } | null;
  /** Día 0: Buena, Regular, Refugo, Descarte. */
  calif: Record<string, number> | null;
  /** Servicio: inseminadas o transferidas, por toro. */
  servicios: { total: number; porToro: [string, number][] } | null;
}

const pct = (n: number, de: number) => (de ? Math.round((n * 1000) / de) / 10 : 0);

/**
 * Los números de cada día del protocolo, lado a lado. `listas` = cuántas había en la lista de los días de la manga que
 * siguen abiertos (todavía no hay «No asistió»). Los que tienen baja no cuentan (`cuenta`).
 */
export function compararDias(dias: DiaPlan[], evs: EvProt[], hoy: Fecha, cuenta: (animal: string) => boolean = () => true, listas: Map<string, number> = new Map()): ColumnaDia[] {
  const L: ColumnaDia[] = [];
  const sitDe = new Map<string, Map<string, SituacionDia0>>();
  const fueraDe = new Map<string, Map<string, FueraProtocolo>>();
  const ordenados = ordenarDias(dias.filter((x) => x.prot));
  // el primer día (después del Día 0, del mismo grupo) en que cada vaca pasada a otro protocolo ya no es de este
  const primerDiaSin = (f: FueraProtocolo, grupo: string): Fecha | null =>
    ordenados.find((y) => y.prot!.tipo !== 'dia0' && y.prot!.tipo !== 'preservicio' && (!grupo || !y.prot!.grupo || y.prot!.grupo === grupo) && y.fecha >= f.desde)?.fecha ?? null;
  for (const d of ordenados) {
    const x = d.prot!;
    const clave = claveEtapa(x);
    // un evento por animal: el último
    const por = new Map<string, EvProt>();
    for (const e of evs.filter((e) => deEtapa(e, x) && cuenta(e.animal)).sort((a, b) => (a.fecha ?? '').localeCompare(b.fecha ?? ''))) por.set(e.animal, e);
    const l = [...por.values()];
    const serv = l.filter((e) => e.tipo === 'inseminacion' || e.tipo === 'transferencia');
    // las que vinieron sin ser de este día (de otro grupo, refugadas en el Día 0…) no cuentan en la lista ni en el refugo
    const prog = l[0]?.programa ?? '';
    if (prog && !sitDe.has(prog)) sitDe.set(prog, situacionesDia0(evs, prog));
    const sit = sitDe.get(prog) ?? new Map<string, SituacionDia0>();
    if (prog && !fueraDe.has(prog)) fueraDe.set(prog, fueraDelProtocolo(evs.filter((e) => e.programa === prog), sit));
    const fuera = fueraDe.get(prog) ?? new Map<string, FueraProtocolo>();
    const ajena = (e: EvProt): boolean => {
      if (serv.includes(e) || x.tipo === 'preservicio') return false;
      const st = sit.get(e.animal);
      if (x.tipo === 'dia0') return !!x.grupo && e.resultado === SIN_APLICAR && st?.resultado === TRABAJADA && st.grupo !== x.grupo;
      if (!sit.size) return false;
      // salió del protocolo antes de este día (no vino a uno anterior, o se pasó a otro protocolo)
      if (salio(fuera.get(e.animal), d.fecha)) return true;
      return !(st && st.resultado === TRABAJADA && (!x.grupo || st.grupo === x.grupo));
    };
    const otroGrupo = l.filter((e) => ajena(e) && !noAsistio(e.resultado)).length;
    const r = (f: (e: EvProt) => boolean) => l.filter((e) => !serv.includes(e) && !ajena(e) && f(e)).length;
    const trabajadas = serv.length + r((e) => e.resultado === TRABAJADA);
    const sinAplicar = r((e) => e.resultado === SIN_APLICAR);
    const refugadas = r((e) => e.resultado === REFUGADA);
    const sePaso = r((e) => e.resultado === SE_PASO);
    const noAsistieron = r((e) => noAsistio(e.resultado));
    // vinieron = las de la lista de este día; las que vinieron sin ser de este día van aparte (17/11/2026: en la FIV N.º 10
    // decía «Vinieron 444» con 99 en la lista, porque se leyó a toda la tropa para tomar asistencia)
    const vinieron = trabajadas + sinAplicar + refugadas + sePaso;
    const pasaron = x.tipo === 'dia0' || x.tipo === 'preservicio' ? 0
      : [...fuera.values()].filter((f) => f.motivo === 'otroProtocolo' && cuenta(f.animal) && (!x.grupo || sit.get(f.animal)?.grupo === x.grupo) && primerDiaSin(f, sit.get(f.animal)?.grupo ?? '') === d.fecha).length;
    const algo = l.length > 0;
    const estado: ColumnaDia['estado'] = d.fecha === hoy ? 'hoy' : algo ? 'hecho' : d.fecha < hoy ? 'atrasado' : 'pendiente';
    const conRefugo = x.tipo === 'dia0' || x.tipo === 'inseminacion' || x.tipo === 'transferencia';
    let calif: Record<string, number> | null = null;
    if (x.tipo === 'dia0') {
      calif = {};
      for (const e of l) {
        const c = /Calificación: ([^·]+)/.exec(e.detalle)?.[1]?.trim();
        if (c) calif[c === 'Preñada' ? 'Refugo' : c] = (calif[c === 'Preñada' ? 'Refugo' : c] ?? 0) + 1;
      }
    }
    const toros = new Map<string, number>();
    for (const e of serv) { const t = e.toro || e.titulo.split(' · ').slice(1).join(' · ').replace(/^toro /, '') || 'sin anotar'; toros.set(t, (toros.get(t) ?? 0) + 1); }
    L.push({
      clave, etapa: x, fecha: d.fecha, estado,
      enLista: Math.max(vinieron + noAsistieron, listas.get(clave) ?? 0),
      vinieron, trabajadas, sinAplicar, otroGrupo, refugadas, sePaso, noAsistieron, pasaron,
      refugo: conRefugo && vinieron ? { n: sinAplicar + refugadas, pct: pct(sinAplicar + refugadas, vinieron) } : null,
      calif,
      servicios: x.tipo === 'inseminacion' || x.tipo === 'transferencia' ? { total: serv.length, porToro: [...toros.entries()].sort((a, b) => b[1] - a[1]) } : null,
    });
  }
  return L;
}

export interface EmbudoGrupo {
  grupo: string;
  dia0: Fecha | null;
  /** Entraron (trabajadas) en el Día 0. */
  entraron: number;
  /** De las que entraron, cuántas se trabajaron en cada día siguiente (Día 8…). */
  dias: { etapa: string; fecha: Fecha; trabajadas: number; perdidas: number }[];
  servidas: number;
  prenadas: number;
  vacias: number;
  sinDiagnostico: number;
}

/** Del Día 0 al servicio y la preñez, por grupo: cuántas entraron, cuántas siguieron cada día, cuántas se sirvieron y preñaron. */
export function embudoGrupos(dias: DiaPlan[], evs: EvProt[], programa: string, cuenta: (animal: string) => boolean = () => true): EmbudoGrupo[] {
  const sit = situacionesDia0(evs, programa);
  const grupos = [...new Set(dias.filter((d) => d.prot && d.prot.tipo === 'dia0').map((d) => d.prot!.grupo))];
  const out: EmbudoGrupo[] = [];
  for (const g of grupos) {
    const entraron = [...sit.entries()].filter(([a, s]) => s.resultado === TRABAJADA && s.grupo === g && cuenta(a)).map(([a]) => a);
    const set = new Set(entraron);
    const d0 = dias.find((d) => d.prot?.tipo === 'dia0' && d.prot.grupo === g)?.fecha ?? null;
    const siguientes = ordenarDias(dias.filter((d) => d.prot && d.prot.grupo === g && d.prot.tipo === 'dia'));
    const deProg = evs.filter((e) => e.programa === programa && set.has(e.animal));
    const filas = siguientes.map((d) => {
      const t = new Set(deProg.filter((e) => deEtapa(e, d.prot!) && e.resultado === TRABAJADA).map((e) => e.animal)).size;
      return { etapa: d.prot!.etapa, fecha: d.fecha, trabajadas: t, perdidas: entraron.length - t };
    });
    const servs = deProg.filter((e) => (e.tipo === 'inseminacion' || e.tipo === 'transferencia') && (!g || grupoDeDetalle(e.detalle) === g));
    const diagDe = new Map<string, EvProt>();
    for (const e of evs) if (e.vieneDe && (e.tipo === 'diagnostico' || e.tipo === 'control')) diagDe.set(e.vieneDe, e);
    const servidas = new Set(servs.map((e) => e.animal)).size;
    let prenadas = 0, vacias = 0, sinDiagnostico = 0;
    for (const s of servs) {
      const dg = diagDe.get(s.id);
      if (!dg) sinDiagnostico++;
      else if (dg.resultado.startsWith('Preñada')) prenadas++;
      else if (dg.resultado === 'Vacía') vacias++;
      else sinDiagnostico++;
    }
    out.push({ grupo: g, dia0: d0, entraron: entraron.length, dias: filas, servidas, prenadas, vacias, sinDiagnostico });
  }
  return out;
}

/** ¿Este evento del Excel lo reemplaza uno de la manga? (mismo animal, trabajo, etapa y grupo). */
export const claveEvento = (e: EvProt): string => `${e.animal}|${e.programa}|${etiquetaDia(e)}|${e.tipo === 'preservicio' ? '' : grupoDeDetalle(e.detalle)}`;

// ---------------------------------------------------------------- protocolo activo de cada animal (25/11/2026)

/** Un protocolo (campaña abierta de IATF o FIV) en el que el animal sigue. */
export interface ProtocoloActivo {
  campanaId: string;
  /** Nombre de la campaña («FIV N°11 (FERTILIZA)»). */
  nombre: string;
  tipo: 'IATF' | 'FIV';
  programa: string;
  /** Su grupo («Grupo 2 (azul)»); vacío si el protocolo tiene un solo grupo o todavía no pasó por su Día 0. */
  grupo: string;
  /** El próximo día que le toca (hoy o después). */
  proximo: { etapa: string; fecha: Fecha } | null;
  /** Todavía no pasó por el Día 0: es de la lista de la campaña. */
  antesDelDia0: boolean;
}

/**
 * Los protocolos en los que sigue cada animal (pedido del 25/11/2026: dos FIV mezcladas, separar en la manga las de hoy
 * de las de mañana). Sigue en uno si la campaña está abierta y:
 * - entró (trabajada) en su Día 0, no salió (faltó a un día o se pasó a otro protocolo), todavía no se sirvió ni se dejó
 *   sin servir y el día del servicio de su grupo no pasó; o
 * - es de la lista de la campaña, no se refugó y todavía hay un Día 0 por delante.
 */
export function protocolosActivos(
  campanas: (CampanaProt & { nombre: string; estado: string })[],
  miembros: { campanaId: string; animalId: string }[],
  eventos: EvProt[],
  hoy: Fecha,
): Map<string, ProtocoloActivo[]> {
  const out = new Map<string, ProtocoloActivo[]>();
  const porProg = new Map<string, EvProt[]>();
  for (const e of eventos) { const l = porProg.get(e.programa); if (l) l.push(e); else porProg.set(e.programa, [e]); }
  const porCampana = new Map<string, string[]>();
  for (const m of miembros) { const l = porCampana.get(m.campanaId); if (l) l.push(m.animalId); else porCampana.set(m.campanaId, [m.animalId]); }
  for (const c of campanas) {
    const prot = c.plan?.protocolo;
    if (c.estado !== 'abierta' || !prot) continue;
    const dias = ordenarDias((c.plan?.dias ?? []).filter((d) => d.prot));
    if (!dias.some((d) => d.fecha >= hoy)) continue; // ya terminó
    const evs = porProg.get(prot.programa) ?? [];
    const sit = situacionesDia0(evs, prot.programa);
    const fuera = fueraDelProtocolo(evs, sit);
    const varios = prot.grupos.length > 1;
    const servidas = new Set<string>();
    for (const e of evs) {
      if (esServicioEv(e)) servidas.add(e.animal);
      // el día del servicio vino y no se sirvió (no inseminada, refugo en la transferencia): terminó
      else if (e.tipo === 'protocolo' && (etiquetaDia(e) === 'Inseminación' || etiquetaDia(e) === 'Transferencia') && e.resultado !== NO_ASISTIO) servidas.add(e.animal);
    }
    const diasDe = (g: string) => dias.filter((d) => d.prot!.tipo === 'preservicio' || !d.prot!.grupo || !varios || d.prot!.grupo === g);
    const d0Pendientes = dias.filter((d) => d.prot!.tipo === 'dia0' && d.fecha >= hoy);
    for (const a of new Set(miembrosDelProtocolo(porCampana.get(c.id) ?? [], sit))) {
      const s = sit.get(a);
      let grupo = '';
      let proximo: DiaPlan | undefined;
      if (s?.resultado === TRABAJADA) {
        if (salio(fuera.get(a), hoy) || servidas.has(a)) continue;
        grupo = varios ? s.grupo : '';
        const ds = diasDe(s.grupo);
        const serv = ds.find((d) => d.prot!.tipo === 'inseminacion' || d.prot!.tipo === 'transferencia');
        if (serv && serv.fecha < hoy) continue;
        proximo = ds.find((d) => d.fecha >= hoy && d.prot!.tipo !== 'dia0');
        if (!proximo) continue;
      } else {
        if (s?.resultado === REFUGADA || !d0Pendientes.length) continue;
        proximo = dias.find((d) => d.fecha >= hoy && (d.prot!.tipo === 'dia0' || d.prot!.tipo === 'preservicio'));
      }
      const x: ProtocoloActivo = {
        campanaId: c.id, nombre: c.nombre, tipo: prot.tipo, programa: prot.programa, grupo,
        proximo: proximo ? { etapa: textoEtapa(proximo.prot!), fecha: proximo.fecha } : null, antesDelDia0: s?.resultado !== TRABAJADA,
      };
      const l = out.get(a);
      if (l) l.push(x); else out.set(a, [x]);
    }
  }
  for (const l of out.values()) l.sort((a, b) => (a.proximo?.fecha ?? '9').localeCompare(b.proximo?.fecha ?? '9'));
  return out;
}

/** «FIV N°11 (FERTILIZA) · Grupo 1 · Transferencia el 26/11/2026 (mañana)». */
export function textoProtocoloActivo(p: ProtocoloActivo, hoy: Fecha): string {
  const cuando = (f: Fecha) => (f === hoy ? 'hoy' : f === sumarDias(hoy, 1) ? 'mañana' : '');
  const prox = p.proximo ? `${p.grupo ? p.proximo.etapa.replace(` · ${p.grupo}`, '') : p.proximo.etapa} el ${fmt(p.proximo.fecha)}${cuando(p.proximo.fecha) ? ` (${cuando(p.proximo.fecha)})` : ''}` : '';
  return [p.nombre, p.grupo, prox].filter(Boolean).join(' · ');
}
