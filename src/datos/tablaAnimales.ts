// Más datos por animal para la tabla de ANIMALES y su Excel (pedido del 01/11/2026: «que se muestre la mayor cantidad de
// datos relevantes posibles»): edad, último peso y condición, ganancia diaria, último servicio y diagnóstico, partos,
// hijos, ternero al pie, abortos y servicios sin ternero, candidata a descarte, toro asignado, última calificación y la
// última vez que pasó por la manga. Se calcula una sola vez por cada cambio de los datos (caché como infoAnimal.ts).
import { aplicaRepro } from '../../packages/reglas/src/campos.ts';
import { contarHijos, indiceFamilia, terneroAlPie } from '../../packages/reglas/src/familia.ts';
import { partosDeVaca } from '../../packages/reglas/src/nacimientos.ts';
import { diasEntre, fmt } from '../../packages/reglas/src/texto.ts';
import { toroAsignado } from '../../packages/reglas/src/toroAsignado.ts';
import type { Datos } from '../App.tsx';
import { candidatasDe, infertilidadDe } from './candidatas.ts';
import { TEXTO_ESTADO } from '../../packages/reglas/src/venta.ts';
import type { Animal, EventoRepro, EventoTrabajo } from './tipos.ts';

export interface DatoTabla {
  edadDias: number | null;
  ultPeso: number | null;
  fechaPeso: string | null;
  /** kg por día entre los dos últimos pesos (al menos 7 días entre ellos). */
  gananciaDia: number | null;
  ultCC: number | null;
  fechaCC: string | null;
  servFecha: string | null;
  servMetodo: string;
  servToro: string;
  servTrabajo: string;
  diagResultado: string;
  diagFecha: string | null;
  partos: number | null;
  alPie: string;
  hijos: string;
  abortos: number | null;
  sinTernero: number | null;
  candidata: string;
  toroAsignado: string;
  ultCalif: string;
  ultMangaFecha: string | null;
  ultMangaJornada: string;
  diasSinManga: number | null;
  /** Potencial maternal (ubre) más nuevo: Buena, Regular o Mala (27/11/2026). */
  ubre: string;
  ubreFecha: string | null;
}

type D = Pick<Datos, 'animales' | 'eventos' | 'trabajos' | 'partos' | 'jornadas' | 'pasadas' | 'hoy'>;
let ultimo: { clave: unknown[]; m: Map<string, DatoTabla> } | null = null;

const metodo = (e: EventoRepro) => (e.tipo === 'transferencia' ? (e.donante ? 'FIV' : 'TE') : e.tipo === 'monta' ? 'Monta natural' : /IATF/i.test(e.programa) ? 'IATF' : 'IA');
const porFecha = (x: { fecha: string | null }, y: { fecha: string | null }) => (x.fecha ?? '').localeCompare(y.fecha ?? '');

/** Edad en años y meses: «3 años y 2 meses», «8 meses», «12 días». */
export function textoEdad(dias: number | null): string {
  if (dias === null || dias < 0) return '';
  if (dias < 31) return `${dias} ${dias === 1 ? 'día' : 'días'}`;
  const meses = Math.floor(dias / 30.4375);
  const a = Math.floor(meses / 12), m = meses % 12;
  const tm = m ? `${m} ${m === 1 ? 'mes' : 'meses'}` : '';
  if (!a) return tm;
  return `${a} ${a === 1 ? 'año' : 'años'}${tm ? ' y ' + tm : ''}`;
}

export function datosTabla(d: D): Map<string, DatoTabla> {
  const clave = [d.animales, d.eventos, d.trabajos, d.partos, d.jornadas, d.pasadas, d.hoy];
  if (ultimo && ultimo.clave.every((x, i) => x === clave[i])) return ultimo.m;
  const agrupar = <T extends { animalId: string }>(l: T[]) => { const m = new Map<string, T[]>(); for (const e of l) { const x = m.get(e.animalId); if (x) x.push(e); else m.set(e.animalId, [e]); } return m; };
  const repro = agrupar<EventoRepro>(d.eventos);
  const trab = agrupar<EventoTrabajo>(d.trabajos);
  const familia = indiceFamilia(d.animales);
  const porId = new Map(d.animales.map((a) => [a.id, a]));
  const inf = infertilidadDe(d);
  const activos = new Set(d.animales.filter((a) => a.estado === 'Activo').map((a) => a.id));
  const cand = new Map(candidatasDe(d, (id) => activos.has(id)).map((c) => [c.animalId, c]));
  // última pasada por la manga (fecha de la jornada y su nombre)
  const jor = new Map(d.jornadas.map((j) => [j.id, j]));
  const manga = new Map<string, { fecha: string; nombre: string }>();
  for (const p of d.pasadas) {
    const j = jor.get(p.jornadaId);
    if (!j) continue;
    const u = manga.get(p.animalId);
    if (!u || j.fecha > u.fecha) manga.set(p.animalId, { fecha: j.fecha, nombre: j.nombre });
  }
  const m = new Map<string, DatoTabla>();
  for (const a of d.animales) m.set(a.id, calcular(a));
  ultimo = { clave, m };
  return m;

  function calcular(a: Animal): DatoTabla {
    const evs = repro.get(a.id) ?? [];
    const ts = trab.get(a.id) ?? [];
    const pesos = ts.filter((e) => e.tipo === 'peso' && e.valor !== null && e.fecha).sort(porFecha);
    const ccs = ts.filter((e) => e.tipo === 'cc' && e.valor !== null && e.fecha).sort(porFecha);
    const up = pesos[pesos.length - 1];
    let ganancia: number | null = null;
    if (up) {
      const ant = [...pesos].reverse().find((p) => diasEntre(p.fecha!, up.fecha!) >= 7);
      if (ant) ganancia = Math.round(((up.valor! - ant.valor!) / diasEntre(ant.fecha!, up.fecha!)) * 100) / 100;
    }
    const servs = evs.filter((e) => (e.tipo === 'inseminacion' || e.tipo === 'transferencia' || e.tipo === 'monta') && e.fecha).sort(porFecha);
    const us = servs[servs.length - 1];
    const diags = evs.filter((e) => (e.tipo === 'diagnostico' || e.tipo === 'control') && e.fecha && e.resultado && !/^aborto \(detectado\)$/i.test(e.resultado)).sort(porFecha);
    const ud = diags[diags.length - 1];
    const calif = ts.filter((e) => e.tipo === 'calificacion' && e.fecha).sort(porFecha).pop();
    const ubre = ts.filter((e) => e.tipo === 'potencialMaternal' && e.texto).sort(porFecha).pop();
    const hembra = a.sexo === 'Hembra' && aplicaRepro(a);
    const adulta = a.sexo === 'Hembra' && a.categoria !== 'Lactante' && a.categoria !== 'Destete';
    const alPie = adulta ? terneroAlPie(a, familia, porId) : null;
    const h = adulta ? contarHijos(a, familia, porId) : null;
    const i = hembra ? inf.get(a.id) : undefined;
    const toro = hembra ? toroAsignado(ts, evs, { antesDe: '9999-12-31' }) : null;
    const mg = manga.get(a.id);
    // como «Días sin venir al corral» de los filtros: la manga, lo cargado de cada trabajo y la hoja de vida (sin las faltas)
    const ultima = [mg?.fecha, a.ultimoTrabajo ?? undefined,
      ...ts.filter((e) => !/se pas/i.test(e.texto) && e.tipo !== 'notaPermanente').map((e) => e.fecha ?? undefined),
      // el «punto de partida» lleva la fecha de la importación: no es una venida al corral
      ...evs.filter((e) => e.tipo !== 'punto_partida' && e.tipo !== 'recomendacion' && !/falt|no asist|pendiente|se pas/i.test(e.resultado)).map((e) => e.fecha ?? undefined),
    ].filter((f): f is string => !!f && f <= d.hoy).sort().pop() ?? null;
    return {
      edadDias: a.nacimiento ? diasEntre(a.nacimiento, d.hoy) : null,
      ultPeso: up?.valor ?? null,
      fechaPeso: up?.fecha ?? null,
      gananciaDia: ganancia,
      ultCC: ccs.length ? ccs[ccs.length - 1].valor : null,
      fechaCC: ccs.length ? ccs[ccs.length - 1].fecha : null,
      servFecha: us?.fecha ?? null,
      servMetodo: us ? metodo(us) : '',
      servToro: us?.toro ?? '',
      servTrabajo: us?.programa ?? '',
      diagResultado: ud?.resultado ?? '',
      diagFecha: ud?.fecha ?? null,
      partos: adulta ? partosDeVaca(a, familia, porId, d.partos) : null,
      alPie: !adulta ? '' : alPie ? `Sí · ${alPie.ternero ? 'N.º ' + alPie.ternero : alPie.eid ? '…' + alPie.eid.slice(-4) : 'Sin número'}${alPie.nacimiento ? ' · Nació el ' + fmt(alPie.nacimiento) : ''}` : 'No',
      hijos: !h || h.vivos + h.muertos === 0 ? '' : [`${h.vivos} ${h.vivos === 1 ? 'vivo' : 'vivos'}`, h.muertos ? `${h.muertos} ${h.muertos === 1 ? 'muerto' : 'muertos'}` : ''].filter(Boolean).join(' · '),
      abortos: i ? i.abortos.length : hembra ? 0 : null,
      sinTernero: i ? i.racha.length : hembra ? 0 : null,
      candidata: (() => { const c = cand.get(a.id); return c ? c.motivo + (c.estado !== 'venta' ? ` (${TEXTO_ESTADO[c.estado]})` : '') : ''; })(),
      toroAsignado: toro?.toro ?? '',
      ultCalif: calif ? `${calif.texto}${calif.fecha ? ' · ' + fmt(calif.fecha) : ''}` : '',
      ultMangaFecha: mg?.fecha ?? null,
      ultMangaJornada: mg?.nombre ?? '',
      diasSinManga: ultima ? diasEntre(ultima, d.hoy) : null,
      ubre: ubre?.texto ?? '',
      ubreFecha: ubre?.fecha ?? null,
    };
  }
}
