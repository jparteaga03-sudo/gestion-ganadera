// CALENDARIO DE TRABAJO: reglas puras. Arma la grilla del mes (semanas de lunes a domingo) y la de la semana, junta en
// cada día lo que toca (campañas y jornadas, días de protocolo, partos probables, diagnósticos sugeridos, refuerzos y
// retiros, destetes, controles lecheros, plazos de ASOCEBÚ y recordatorios) y arma la lista de «Atención»: lo atrasado y
// lo que viene dentro de los días de aviso. Desde la v0.9 también lo que YA SE HIZO cada día (jornadas, aplicaciones
// sanitarias, pesajes, trabajos reproductivos, partos registrados, controles lecheros y comunicaciones de ASOCEBÚ), con su
// marca de hecho, y los planes de pesaje (las sesiones hechas y las fechas que tocan).
import type { Fecha } from './texto.ts';
import { diasEntre, fmt, sumarDias } from './texto.ts';

export type CapaCal = 'campanas' | 'protocolos' | 'partos' | 'diagnosticos' | 'sanidad' | 'pesajes' | 'manejo' | 'tramites' | 'record';

export const CAPAS_CAL: { k: CapaCal; t: string; color: string }[] = [
  { k: 'campanas', t: 'Campañas y jornadas', color: '#1F4E9A' },
  { k: 'protocolos', t: 'Reproducción y protocolos', color: '#6B4FBB' },
  { k: 'partos', t: 'Partos (probables y registrados)', color: '#C2477E' },
  { k: 'diagnosticos', t: 'Diagnósticos sugeridos', color: '#0E7490' },
  { k: 'sanidad', t: 'Sanidad: aplicaciones, refuerzos y retiros', color: '#1E7A4C' },
  { k: 'pesajes', t: 'Pesajes y planes de pesaje', color: '#8A5A12' },
  { k: 'manejo', t: 'Destetes y controles lecheros', color: '#C98A12' },
  { k: 'tramites', t: 'ASOCEBÚ (plazos y comunicaciones)', color: '#B42318' },
  { k: 'record', t: 'Recordatorios', color: '#475569' },
];

export interface ItemCal {
  id: string;
  capa: CapaCal;
  fecha: Fecha;
  /** Texto corto para la celda del día. */
  titulo: string;
  /** Detalle (cuántos, de qué trabajo). */
  detalle: string;
  /** Módulo al que lleva al tocarlo (pantalla de la app). */
  ir: string;
  /** Hasta cuándo dura (campañas de varios días). */
  hasta?: Fecha | null;
  /** Ya está hecho (jornada cerrada, recordatorio marcado): no pide atención. */
  hecho?: boolean;
  /** Para abrir algo concreto en el módulo (id de campaña, de recordatorio…). */
  ref?: string;
}

export const DIAS_SEMANA = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];
export const MESES_CAL = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

const pad = (n: number) => String(n).padStart(2, '0');
/** Día de la semana: 0 = lunes … 6 = domingo. */
export function diaSemana(f: Fecha): number {
  const [y, m, d] = f.split('-').map(Number);
  return (new Date(Date.UTC(y, m - 1, d)).getUTCDay() + 6) % 7;
}
export const lunesDe = (f: Fecha): Fecha => sumarDias(f, -diaSemana(f));
export const primeroDelMes = (anio: number, mes: number): Fecha => `${anio}-${pad(mes + 1)}-01`;
export function ultimoDelMes(anio: number, mes: number): Fecha {
  return sumarDias(mes === 11 ? `${anio + 1}-01-01` : `${anio}-${pad(mes + 2)}-01`, -1);
}

/** Semanas (de lunes a domingo) que cubren el mes. */
export function rejillaMes(anio: number, mes: number): Fecha[][] {
  const desde = lunesDe(primeroDelMes(anio, mes));
  const hasta = ultimoDelMes(anio, mes);
  const semanas: Fecha[][] = [];
  for (let l = desde; l <= hasta; l = sumarDias(l, 7)) semanas.push(Array.from({ length: 7 }, (_, i) => sumarDias(l, i)));
  return semanas;
}

export function tituloMes(anio: number, mes: number): string {
  const m = MESES_CAL[mes];
  return `${m.charAt(0).toUpperCase()}${m.slice(1)} de ${anio}`;
}

export function tituloSemana(lunes: Fecha): string {
  const dom = sumarDias(lunes, 6);
  const [, m1, d1] = lunes.split('-').map(Number);
  const [y2, m2, d2] = dom.split('-').map(Number);
  return `Semana del ${d1}${m1 === m2 ? '' : ' de ' + MESES_CAL[m1 - 1]} al ${d2} de ${MESES_CAL[m2 - 1]} de ${y2}`;
}

export function fechaLargaCal(f: Fecha): string {
  const [y, m, d] = f.split('-').map(Number);
  const dia = ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'][diaSemana(f)];
  return `${dia} ${d} de ${MESES_CAL[m - 1]} de ${y}`;
}

/** Lo que toca cada día entre `desde` y `hasta` (una campaña de varios días aparece en cada día que dura). */
export function itemsPorDia(items: ItemCal[], desde: Fecha, hasta: Fecha, capas: Set<CapaCal>): Map<Fecha, ItemCal[]> {
  const m = new Map<Fecha, ItemCal[]>();
  const poner = (f: Fecha, it: ItemCal) => m.set(f, [...(m.get(f) ?? []), it]);
  for (const it of items) {
    if (!capas.has(it.capa)) continue;
    const fin = it.hasta && it.hasta > it.fecha ? it.hasta : it.fecha;
    if (fin < desde || it.fecha > hasta) continue;
    const ini = it.fecha < desde ? desde : it.fecha;
    const ult = fin > hasta ? hasta : fin;
    for (let f = ini; f <= ult; f = sumarDias(f, 1)) poner(f, it);
  }
  const orden = new Map(CAPAS_CAL.map((c, i) => [c.k, i]));
  for (const l of m.values()) l.sort((a, b) => (orden.get(a.capa)! - orden.get(b.capa)!) || a.titulo.localeCompare(b.titulo));
  return m;
}

export interface Atencion {
  item: ItemCal;
  nivel: 'rojo' | 'ambar' | 'info';
  texto: string;
}

/** Atrasado (rojo), hoy o dentro de los días de aviso (ámbar). Lo hecho y las campañas en curso no piden atención. */
export function atencion(items: ItemCal[], hoy: Fecha, avisoDias: number, capas: Set<CapaCal>): Atencion[] {
  const r: Atencion[] = [];
  for (const it of items) {
    if (it.hecho || !capas.has(it.capa)) continue;
    const d = diasEntre(hoy, it.fecha);
    // las campañas solo avisan al empezar; los atrasos se miran en partos, protocolos, diagnósticos, refuerzos, trámites y recordatorios
    if (it.capa === 'campanas') { if (d >= 0 && d <= avisoDias) r.push({ item: it, nivel: 'info', texto: d === 0 ? 'empieza hoy' : `empieza en ${d} ${d === 1 ? 'día' : 'días'}` }); continue; }
    if (d < 0 && (it.capa === 'manejo' || it.capa === 'sanidad' && it.id.startsWith('ret:'))) continue;
    if (d < 0 && d >= -180) r.push({ item: it, nivel: 'rojo', texto: `atrasado ${-d} ${d === -1 ? 'día' : 'días'} (${fmt(it.fecha)})` });
    else if (d >= 0 && d <= avisoDias) r.push({ item: it, nivel: 'ambar', texto: d === 0 ? 'hoy' : `en ${d} ${d === 1 ? 'día' : 'días'} (${fmt(it.fecha)})` });
  }
  return r.sort((a, b) => (a.nivel === b.nivel ? a.item.fecha.localeCompare(b.item.fecha) : a.nivel === 'rojo' ? -1 : b.nivel === 'rojo' ? 1 : a.nivel === 'ambar' ? -1 : 1));
}

// ---------------------------------------------------------------- de dónde sale cada cosa

/** Campañas (de desde a hasta) y sus jornadas, y las jornadas sueltas. */
export function itemsCampanas(
  campanas: { id: string; nombre: string; tipo: string; desde: Fecha | null; hasta: Fecha | null; estado: string; animales: number }[],
  jornadas: { id: string; nombre: string; tipo: string; fecha: Fecha; estado: string; campanaId?: string | null; vinieron: number }[],
): ItemCal[] {
  const r: ItemCal[] = [];
  for (const c of campanas) {
    if (!c.desde) continue;
    r.push({ id: 'c:' + c.id, capa: 'campanas', fecha: c.desde, hasta: c.hasta ?? c.desde, titulo: c.nombre, detalle: `${c.tipo} · ${c.animales} animales · ${c.estado === 'cerrada' ? 'terminada' : 'en curso'}`, ir: 'jornada', hecho: c.estado === 'cerrada', ref: c.id });
  }
  for (const j of jornadas) {
    r.push({ id: 'j:' + j.id, capa: 'campanas', fecha: j.fecha, titulo: 'Jornada · ' + j.tipo, detalle: `${j.nombre} · vinieron ${j.vinieron}${j.estado === 'cerrada' ? ' · terminada' : ' · abierta'}`, ir: 'jornada', hecho: j.estado === 'cerrada', ref: j.id });
  }
  return r;
}

/** Días que faltan de un protocolo IATF en curso (del Excel): Día 8 y la IATF (Día 10) a partir del Día 0. */
export function itemsProtocolos(programas: { nombre: string; dia0: Fecha | null; hechos: string[]; animales: number }[]): ItemCal[] {
  const r: ItemCal[] = [];
  for (const p of programas) {
    if (!p.dia0) continue;
    const pasos: [string, number][] = [['Día 8', 8], ['IATF (Día 10)', 10]];
    for (const [et, n] of pasos) {
      if (p.hechos.some((h) => h.startsWith(et.slice(0, 5)) || (n === 10 && /insemin|iatf/i.test(h)))) continue;
      r.push({ id: `p:${p.nombre}:${n}`, capa: 'protocolos', fecha: sumarDias(p.dia0, n), titulo: `${et} · ${p.nombre}`, detalle: `${p.animales} animales · Día 0 el ${fmt(p.dia0)}`, ir: 'reproduccion' });
    }
  }
  return r;
}

/** Partos probables por día y tropa. */
export function itemsPartos(vacas: { partoProbable: Fecha | null; lote: string }[]): ItemCal[] {
  const m = new Map<string, number>();
  for (const v of vacas) if (v.partoProbable) m.set(`${v.partoProbable}|${v.lote || 'Sin tropa'}`, (m.get(`${v.partoProbable}|${v.lote || 'Sin tropa'}`) ?? 0) + 1);
  return [...m.entries()].map(([k, n]) => {
    const [fecha, lote] = k.split('|');
    return { id: 'parto:' + k, capa: 'partos' as CapaCal, fecha, titulo: `${n} ${n === 1 ? 'parto' : 'partos'} · ${lote}`, detalle: `${n} ${n === 1 ? 'vaca preñada' : 'vacas preñadas'} de ${lote} con parto probable ese día`, ir: 'nacimientos' };
  });
}

/** Servicios sin diagnóstico: diagnóstico de preñez sugerido a los 35 días, por trabajo. */
export function itemsDiagnosticos(servicios: { fecha: Fecha; programa: string }[], dias = 35): ItemCal[] {
  const m = new Map<string, { fecha: Fecha; programa: string; n: number }>();
  for (const s of servicios) {
    const k = `${s.programa}|${s.fecha}`;
    const x = m.get(k) ?? { fecha: s.fecha, programa: s.programa, n: 0 };
    x.n++;
    m.set(k, x);
  }
  return [...m.values()].map((x) => ({
    id: `dg:${x.programa}:${x.fecha}`, capa: 'diagnosticos' as CapaCal, fecha: sumarDias(x.fecha, dias),
    titulo: `Diagnóstico · ${x.programa || 'servicio'}`, detalle: `${x.n} ${x.n === 1 ? 'vaca servida' : 'vacas servidas'} el ${fmt(x.fecha)} sin diagnóstico`, ir: 'reproduccion',
  }));
}

/** Refuerzos sanitarios que tocan (cuándo volver a aplicar) y fin de retiros de leche o carne. */
export function itemsSanidad(
  refuerzos: { trabajo: string; producto: string; toca: Fecha | null; pendientes: number }[],
  retiros: { producto: string; leche: Fecha | null; carne: Fecha | null }[],
): ItemCal[] {
  const r: ItemCal[] = [];
  for (const g of refuerzos) {
    if (!g.toca || !g.pendientes) continue;
    r.push({ id: `ref:${g.trabajo}:${g.producto}`, capa: 'sanidad', fecha: g.toca, titulo: `Refuerzo · ${g.producto}`, detalle: `${g.pendientes} animales · ${g.trabajo}`, ir: 'sanidad' });
  }
  const m = new Map<string, number>();
  for (const x of retiros) {
    if (x.leche) m.set(`${x.leche}|leche|${x.producto}`, (m.get(`${x.leche}|leche|${x.producto}`) ?? 0) + 1);
    if (x.carne) m.set(`${x.carne}|carne|${x.producto}`, (m.get(`${x.carne}|carne|${x.producto}`) ?? 0) + 1);
  }
  for (const [k, n] of m) {
    const [fecha, que, producto] = k.split('|');
    r.push({ id: `ret:${k}`, capa: 'sanidad', fecha: sumarDias(fecha, 1), titulo: `Fin del retiro de ${que} · ${producto}`, detalle: `${n} ${n === 1 ? 'animal' : 'animales'}: desde este día ya puede ir la ${que}`, ir: 'sanidad' });
  }
  return r;
}

/** Destetes: lactantes que cumplen `meses` (7 por defecto) agrupados por semana. */
export function itemsDestetes(lactantes: { nacimiento: Fecha | null; lote: string }[], meses = 7): ItemCal[] {
  const m = new Map<string, number>();
  for (const t of lactantes) {
    if (!t.nacimiento) continue;
    const f = lunesDe(sumarDias(t.nacimiento, Math.round(meses * 30.4)));
    const k = `${f}|${t.lote || 'Sin tropa'}`;
    m.set(k, (m.get(k) ?? 0) + 1);
  }
  return [...m.entries()].map(([k, n]) => {
    const [fecha, lote] = k.split('|');
    return { id: 'dest:' + k, capa: 'manejo' as CapaCal, fecha, titulo: `Destete · ${n} ${n === 1 ? 'ternero' : 'terneros'}`, detalle: `${n} lactantes de ${lote} cumplen ${meses} meses esa semana`, ir: 'animales' };
  });
}

/** Próximo control lechero: el último más el intervalo típico entre controles (o 30 días). */
export function itemControlLechero(fechas: Fecha[], hoy: Fecha): ItemCal | null {
  const f = [...new Set(fechas)].sort();
  if (!f.length) return null;
  const dif = f.slice(1).map((x, i) => diasEntre(f[i], x)).filter((d) => d > 0).sort((a, b) => a - b);
  const intervalo = dif.length ? dif[Math.floor(dif.length / 2)] : 30;
  let prox = sumarDias(f[f.length - 1], intervalo);
  if (prox < hoy) prox = hoy;
  return { id: 'leche:' + prox, capa: 'manejo', fecha: prox, titulo: 'Control lechero', detalle: `Último control el ${fmt(f[f.length - 1])}; cada ${intervalo} días`, ir: 'leche' };
}

/** Plazos de ASOCEBÚ: cada comunicación pendiente vence en su fecha. */
export function itemsTramites(plazos: { clave: string; tipo: 'CDS' | 'CDN'; titulo: string; vence: Fecha; n: number }[]): ItemCal[] {
  return plazos.map((p) => ({
    id: 'aso:' + p.clave, capa: 'tramites' as CapaCal, fecha: p.vence, titulo: `${p.tipo === 'CDS' ? 'Comunicar servicio' : 'Comunicar nacimiento'} · ${p.titulo}`,
    detalle: `${p.n} ${p.tipo === 'CDS' ? (p.n === 1 ? 'servicio' : 'servicios') : (p.n === 1 ? 'ternero' : 'terneros')} · vence el ${fmt(p.vence)}`, ir: 'asocebu',
  }));
}

export function itemsRecordatorios(recs: { id: string; fecha: Fecha; texto: string; hecho: boolean }[]): ItemCal[] {
  return recs.map((x) => ({ id: 'rec:' + x.id, capa: 'record' as CapaCal, fecha: x.fecha, titulo: x.texto, detalle: x.hecho ? 'Recordatorio · hecho' : 'Recordatorio', ir: 'calendario', hecho: x.hecho, ref: x.id }));
}

// ---------------------------------------------------------------- lo que ya se hizo (hecho = true)

const plural = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`;
function agrupar<T>(l: T[], clave: (x: T) => string | null): Map<string, T[]> {
  const m = new Map<string, T[]>();
  for (const x of l) {
    const k = clave(x);
    if (k === null) continue;
    const g = m.get(k);
    if (g) g.push(x);
    else m.set(k, [x]);
  }
  return m;
}

/** Aplicaciones, tratamientos y pruebas que ya se hicieron (del Excel y de la manga), por día y trabajo. */
export function itemsSanidadHecha(eventos: { animalId: string; fecha: Fecha | null; fechaAprox?: boolean; tipo: string; producto: string; trabajo: string }[]): ItemCal[] {
  return [...agrupar(eventos, (e) => (e.fecha ? `${e.fecha}|${e.trabajo || e.producto}` : null))].map(([k, l]) => {
    const [fecha, nombre] = [k.slice(0, 10), k.slice(11)];
    const productos = [...new Set(l.map((e) => e.producto).filter(Boolean))];
    const n = new Set(l.map((e) => e.animalId)).size;
    const que = l.every((e) => e.tipo === 'prueba') ? 'Prueba' : l.every((e) => e.tipo === 'tratamiento') ? 'Tratamiento' : 'Aplicación';
    return {
      id: `sh:${k}`, capa: 'sanidad' as CapaCal, fecha, titulo: `${que} · ${nombre || 'sanidad'}`, ir: 'sanidad', hecho: true,
      detalle: `${plural(n, 'animal', 'animales')}${productos.length ? ' · ' + productos.slice(0, 4).join(', ') + (productos.length > 4 ? '…' : '') : ''}${l.some((e) => e.fechaAprox) ? ' · fecha aprox.' : ''}`,
    };
  });
}

/** Pesajes y tomas de condición corporal que ya se hicieron, por día y trabajo. */
export function itemsPesajesHechos(eventos: { animalId: string; fecha: Fecha | null; fechaAprox?: boolean; tipo: string; trabajo: string }[]): ItemCal[] {
  const l = eventos.filter((e) => e.tipo === 'peso' || e.tipo === 'cc' || e.tipo === 'calificacion');
  return [...agrupar(l, (e) => (e.fecha ? `${e.fecha}|${e.trabajo}` : null))].map(([k, g]) => {
    const [fecha, trabajo] = [k.slice(0, 10), k.slice(11)];
    const pesos = new Set(g.filter((e) => e.tipo === 'peso').map((e) => e.animalId)).size;
    const cc = new Set(g.filter((e) => e.tipo === 'cc').map((e) => e.animalId)).size;
    const cal = new Set(g.filter((e) => e.tipo === 'calificacion').map((e) => e.animalId)).size;
    const partes = [pesos ? plural(pesos, 'pesado', 'pesados') : '', cc ? `${cc} con CC` : '', cal ? plural(cal, 'calificada', 'calificadas') : ''].filter(Boolean);
    return {
      id: `ph:${k}`, capa: 'pesajes' as CapaCal, fecha, ir: 'pesajes', hecho: true,
      titulo: /^(pes|d[ií]a 0|calif|condici)/i.test(trabajo) ? trabajo : `${pesos ? 'Pesaje' : cal ? 'Calificación' : 'Condición corporal'} · ${trabajo || 'sin nombre'}`,
      detalle: partes.join(' · ') + (g.some((e) => e.fechaAprox) ? ' · fecha aprox.' : ''),
    };
  });
}

/** Trabajos reproductivos que ya se hicieron (Día 0, Día 8, inseminaciones, diagnósticos…), por día, trabajo y etapa. */
export function itemsReproHecha(eventos: { animalId: string; fecha: Fecha | null; programa: string; etapa: string }[]): ItemCal[] {
  return [...agrupar(eventos, (e) => (e.fecha ? `${e.fecha}|${e.programa}|${e.etapa}` : null))].map(([k, g]) => {
    const [fecha, programa, etapa] = k.split('|');
    const n = new Set(g.map((e) => e.animalId)).size;
    return { id: `rh:${k}`, capa: 'protocolos' as CapaCal, fecha, titulo: `${etapa || 'Reproducción'} · ${programa || 'sin trabajo'}`, detalle: plural(n, 'animal', 'animales'), ir: 'reproduccion', hecho: true };
  });
}

/** Partos registrados en la app (NACIMIENTOS), por día. */
export function itemsPartosRegistrados(partos: { fecha: Fecha; crias: number }[]): ItemCal[] {
  return [...agrupar(partos, (p) => p.fecha)].map(([fecha, g]) => ({
    id: `pr:${fecha}`, capa: 'partos' as CapaCal, fecha, titulo: `${plural(g.length, 'parto registrado', 'partos registrados')}`,
    detalle: `${plural(g.reduce((a, p) => a + p.crias, 0), 'cría', 'crías')} anotadas en NACIMIENTOS`, ir: 'nacimientos', hecho: true,
  }));
}

/** Controles lecheros que ya se hicieron, por día. */
export function itemsControlesHechos(eventos: { animalId: string; fecha: Fecha | null; trabajo: string }[]): ItemCal[] {
  return [...agrupar(eventos, (e) => e.fecha)].map(([fecha, g]) => ({
    id: `lh:${fecha}`, capa: 'manejo' as CapaCal, fecha, titulo: 'Control lechero', ir: 'leche', hecho: true,
    detalle: `${plural(new Set(g.map((e) => e.animalId)).size, 'vaca controlada', 'vacas controladas')}${g[0].trabajo ? ' · ' + g[0].trabajo : ''}`,
  }));
}

/** Comunicaciones de ASOCEBÚ (CDS y CDN) ya creadas: en su fecha o, si no tiene, el día en que se crearon. */
export function itemsAsocebuHechos(docs: { id: string; tipo: string; numero: number | null; titulo: string; fecha: Fecha | null; creadoEn: string; filas: number }[]): ItemCal[] {
  return docs.filter((d) => d.fecha || d.creadoEn).map((d) => ({
    id: `ah:${d.id}`, capa: 'tramites' as CapaCal, fecha: (d.fecha || d.creadoEn).slice(0, 10), ir: 'asocebu', hecho: true,
    titulo: `${d.tipo === 'CDS' ? 'Comunicación de servicio' : 'Comunicación de nacimiento'}${d.numero !== null ? ' N.º ' + d.numero : ''}`,
    detalle: `${d.titulo}${d.filas ? ' · ' + plural(d.filas, d.tipo === 'CDS' ? 'servicio' : 'ternero', d.tipo === 'CDS' ? 'servicios' : 'terneros') : ''} · creada`,
  }));
}

/** Planes de pesaje: las sesiones hechas (hecho) y las fechas que tocan (la próxima, aunque esté atrasada, y las que siguen). */
export function itemsPlanes(planes: { id: string; nombre: string; frecuencia: number; animales: number; hechas: { fecha: Fecha; pesados: number; conCc: number }[]; tocan: Fecha[] }[]): ItemCal[] {
  const r: ItemCal[] = [];
  for (const p of planes) {
    for (const s of p.hechas) {
      r.push({ id: `plh:${p.id}:${s.fecha}`, capa: 'pesajes', fecha: s.fecha, titulo: `Plan · ${p.nombre}`, ir: 'pesajes', ref: p.id, hecho: true,
        detalle: `${[s.pesados ? plural(s.pesados, 'pesado', 'pesados') : '', s.conCc ? `${s.conCc} con CC` : ''].filter(Boolean).join(' · ')} de ${p.animales} del grupo` });
    }
    for (const f of p.tocan) {
      r.push({ id: `pl:${p.id}:${f}`, capa: 'pesajes', fecha: f, titulo: `Pesar · ${p.nombre}`, ir: 'pesajes', ref: p.id,
        detalle: `Plan de pesaje: ${p.animales} animales · cada ${p.frecuencia} días` });
    }
  }
  return r;
}
