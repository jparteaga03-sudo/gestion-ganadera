// Candidatas a descarte (v0.9.16): las manuales (calificación DESCARTE, la marca de la manga, el «Resultado final:
// Descarte» del Excel) y las automáticas (2 abortos o 3 servicios seguidos sin ternero). Una sola fuente para INICIO,
// CANDIDATAS A DESCARTE, la manga y «Preguntar a la app». Se calcula una vez por cada cambio de los datos.
// v0.9.31: cada una con su estado (lista para venta / en protocolo / preñada); ver packages/reglas/src/venta.ts.
import { avisoPartoReciente, eventosDescarte, marcasDescarte, TIPO_DESCARTE_CLASE, TIPO_DESCARTE_QUITADO } from '../../packages/reglas/src/descarte.ts';
import { DIAS_EMBRION, DIAS_GESTACION } from '../../packages/reglas/src/gestacion.ts';
import { ESTADO_PENDIENTE } from '../../packages/reglas/src/reproManga.ts';
import { diasEntre, sumarDias } from '../../packages/reglas/src/texto.ts';
import type { PlanCampana } from '../../packages/reglas/src/tipoTrabajo.ts';
import type { EvVenta, HoyVaca, Liberada, MarcaDescarte, PartoVenta, SituacionDescarte, TipoProtocolo } from '../../packages/reglas/src/venta.ts';
import { situacionDescartes } from '../../packages/reglas/src/venta.ts';
import { indiceFamilia } from '../../packages/reglas/src/familia.ts';
import type { InfoInfertilidad } from '../../packages/reglas/src/infertilidad.ts';
import { candidatasAutomaticas, infertilidad } from '../../packages/reglas/src/infertilidad.ts';
import type { Parto } from '../../packages/reglas/src/nacimientos.ts';
import type { Fecha } from '../../packages/reglas/src/texto.ts';
import type { Animal, EventoRepro, EventoTrabajo } from './tipos.ts';

interface DatosCand {
  animales: Animal[];
  eventos: EventoRepro[];
  trabajos: EventoTrabajo[];
  partos?: Parto[];
  campanas?: { plan?: PlanCampana | null }[];
  hoy: string;
}

/** Fechas de parto de cada vaca: sus crías con fecha de nacimiento y los partos de NACIMIENTOS (sin abortos). */
export function nacimientosPorMadre(animales: Animal[], partos: Parto[]): Map<string, Fecha[]> {
  const fam = indiceFamilia(animales);
  const porId = new Map(animales.map((a) => [a.id, a]));
  const m = new Map<string, Fecha[]>();
  for (const [madre, hijos] of fam.hijosParidos) for (const h of hijos) { const n = porId.get(h)?.nacimiento; if (n) m.set(madre, [...(m.get(madre) ?? []), n]); }
  for (const p of partos) if (p.tipo !== 'Aborto' && p.crias.length) m.set(p.madreId, [...(m.get(p.madreId) ?? []), p.fecha]);
  return m;
}

let ultimo: { clave: unknown[]; info: Map<string, InfoInfertilidad> } | null = null;

/** Abortos y servicios improductivos de cada vaca (con caché). */
export function infertilidadDe(d: DatosCand): Map<string, InfoInfertilidad> {
  const partos = d.partos ?? [];
  const clave = [d.animales, d.eventos, d.partos, d.hoy];
  if (ultimo && ultimo.clave.every((x, i) => x === clave[i])) return ultimo.info;
  const evs = d.eventos.map((e) => ({ id: e.id, animal: e.animalId, tipo: e.tipo, fecha: e.fecha, resultado: e.resultado, vieneDe: e.vieneDe, programa: e.programa, toro: e.toro }));
  const abortosApp = partos.filter((p) => p.tipo === 'Aborto').map((p) => ({ animal: p.madreId, fecha: p.fecha }));
  const info = infertilidad(evs, nacimientosPorMadre(d.animales, partos), abortosApp, d.hoy);
  ultimo = { clave, info };
  return info;
}

/** v0.9.31: un parto con su ternero vivo o muerto (cría muerta el día que nació = muerto). */
export function partosConCriaPorMadre(animales: Animal[], partos: Parto[]): Map<string, PartoVenta[]> {
  const fam = indiceFamilia(animales);
  const porId = new Map(animales.map((a) => [a.id, a]));
  const m = new Map<string, PartoVenta[]>();
  const add = (madre: string, p: PartoVenta) => m.set(madre, [...(m.get(madre) ?? []), p]);
  for (const [madre, hijos] of fam.hijosParidos) {
    for (const id of hijos) {
      const h = porId.get(id);
      if (!h?.nacimiento) continue;
      const muertoAlNacer = h.estado === 'Muerto' && (!h.bajaFecha || diasEntre(h.nacimiento, h.bajaFecha) <= 1);
      add(madre, { fecha: h.nacimiento, vivo: !muertoAlNacer });
    }
  }
  for (const p of partos) if (p.tipo !== 'Aborto' && p.crias.length) add(p.madreId, { fecha: p.fecha, vivo: p.tipo !== 'Mortinato' && p.crias.some((c) => c.viva) });
  return m;
}

/** Lo que el dueño anotó a mano sobre los descartes: quién ya no es descarte y si el motivo es reproductivo. */
export function anotacionesDescarte(trabajos: EventoTrabajo[]): { quitadas: Map<string, string>; clase: Map<string, boolean> } {
  const quitadas = new Map<string, string>();
  const ult = new Map<string, EventoTrabajo>();
  for (const e of trabajos) {
    if (e.tipo === TIPO_DESCARTE_QUITADO) { const f = e.fecha ?? ''; if ((quitadas.get(e.animalId) ?? '') <= f) quitadas.set(e.animalId, f); }
    if (e.tipo === TIPO_DESCARTE_CLASE) { const u = ult.get(e.animalId); if (!u || (e.fecha ?? '') + e.id >= (u.fecha ?? '') + u.id) ult.set(e.animalId, e); }
  }
  return { quitadas, clase: new Map([...ult].map(([k, e]) => [k, e.texto === 'Sí'])) };
}

/** Eventos para saber qué pasó con cada vaca después de su marca: la hoja de vida y las calificaciones del Día 0. */
export function eventosVenta(d: Pick<DatosCand, 'eventos' | 'trabajos'>): EvVenta[] {
  return [
    ...d.eventos.map((e) => ({ animalId: e.animalId, tipo: e.tipo, fecha: e.fecha, resultado: e.resultado, programa: e.programa, titulo: e.titulo, detalle: e.detalle })),
    ...d.trabajos.filter((e) => e.tipo === 'calificacion' || e.tipo === 'aborto').map((e) => ({
      animalId: e.animalId, tipo: e.tipo, fecha: e.fecha, resultado: e.resultado, programa: e.trabajo, titulo: e.trabajo,
      detalle: [e.texto ? `Calificación: ${e.texto}` : '', e.nota ? `Motivo: ${e.nota}` : ''].filter(Boolean).join(' · '),
    })),
  ];
}

/** IATF o FIV de cada protocolo armado en la app (por el nombre de su trabajo de REPRODUCCIÓN). */
export function tiposDeProtocolo(campanas: DatosCand['campanas']): Map<string, TipoProtocolo> {
  const m = new Map<string, TipoProtocolo>();
  for (const c of campanas ?? []) { const p = c.plan?.protocolo; if (p?.programa) m.set(p.programa, p.tipo === 'FIV' ? 'FIV' : 'IATF'); }
  return m;
}

/** Cómo está hoy cada vaca para la hoja de descartes (estado reproductivo efectivo de la app). */
export function hoyVaca(a: Animal | undefined): HoyVaca {
  if (!a) return { prenada: false, pendiente: false, servicio: null, partoEsperado: null };
  const pendiente = a.estadoRepro === ESTADO_PENDIENTE;
  const prenada = !pendiente && /^preñ/i.test(a.estadoRepro.trim());
  const largo = /FIV|TE\b/i.test(a.estadoRepro) ? DIAS_GESTACION - DIAS_EMBRION : DIAS_GESTACION;
  return { prenada, pendiente, servicio: a.fechaServicio, partoEsperado: prenada ? a.partoProbable ?? (a.fechaServicio ? sumarDias(a.fechaServicio, largo) : null) : null };
}

let ultimoDesc: { clave: unknown[]; r: { descartes: SituacionDescarte[]; liberadas: Liberada[] } } | null = null;

/**
 * La hoja de descartes (v0.9.31): las marcas manuales que siguen (una calificación posterior ya no las saca) y las
 * automáticas, cada una con su estado: lista para venta, en protocolo (esperando diagnóstico) o preñada (no se vende).
 * `liberadas` = las que salieron por un parto con ternero vivo (motivo reproductivo). Solo animales activos.
 */
export function descartesDe(d: DatosCand): { descartes: SituacionDescarte[]; liberadas: Liberada[] } {
  const clave = [d.animales, d.eventos, d.trabajos, d.partos, d.campanas, d.hoy];
  if (ultimoDesc && ultimoDesc.clave.every((x, i) => x === clave[i])) return ultimoDesc.r;
  const porId = new Map(d.animales.map((a) => [a.id, a]));
  const activo = (id: string) => porId.get(id)?.estado === 'Activo';
  const { quitadas, clase } = anotacionesDescarte(d.trabajos);
  const manuales = marcasDescarte(eventosDescarte(d.trabajos, d.eventos), activo, quitadas);
  const auto = candidatasAutomaticas(infertilidadDe(d), (id) => { const a = porId.get(id); return !!a && a.sexo === 'Hembra' && activo(id); })
    .filter((c) => { const q = quitadas.get(c.animalId); return q === undefined || q < (c.fecha ?? ''); });
  const m = new Map<string, MarcaDescarte>(manuales.map((c) => [c.animalId, { ...c, automatica: false }]));
  for (const c of auto) {
    const ya = m.get(c.animalId);
    // si está por las dos, se juntan los motivos y vale la marca más nueva
    m.set(c.animalId, ya
      ? { ...ya, motivo: `${ya.motivo} · ${c.motivo}`, fecha: (c.fecha ?? '') > (ya.fecha ?? '') ? c.fecha : ya.fecha, automatica: true, trabajo: (c.fecha ?? '') > (ya.fecha ?? '') ? c.trabajo : ya.trabajo }
      : { ...c, automatica: true });
  }
  const r = situacionDescartes([...m.values()], eventosVenta(d), partosConCriaPorMadre(d.animales, d.partos ?? []), (id) => hoyVaca(porId.get(id)), d.hoy, clase);
  // v0.9.22: una candidata por no preñar que parió hace poco (antes de la marca) se avisa
  const nac = nacimientosPorMadre(d.animales, d.partos ?? []);
  for (const c of r.descartes) { const aviso = avisoPartoReciente(c, nac.get(c.animalId) ?? []); if (aviso && !c.pario) c.aviso = aviso; }
  r.descartes.sort((x, y) => (y.fecha ?? '').localeCompare(x.fecha ?? ''));
  ultimoDesc = { clave, r };
  return r;
}

/**
 * Todas las candidatas a descarte (manuales y automáticas), con su estado (v0.9.31). Una sola fuente para INICIO,
 * CANDIDATAS A DESCARTE (PARA VENTA), la manga, ANIMALES y «Preguntar a la app».
 */
export function candidatasDe(d: DatosCand, activo: (id: string) => boolean): SituacionDescarte[] {
  return descartesDe(d).descartes.filter((c) => activo(c.animalId));
}
