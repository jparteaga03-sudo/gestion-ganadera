// Lo que la app calcula de cada animal con todos sus datos (v0.9.21, pedidos del 29/10/2026): el estado productivo de las
// vacas de ordeño, los días desde el parto y los días abierta, la gestación de hoy y los días al parto, y sus casos
// sanitarios abiertos. Una sola fuente para ANIMALES, la manga, INICIO y SANIDAD (se calcula una vez por cambio de datos).
import type { Caso } from '../../packages/reglas/src/casos.ts';
import { casoAbierto, casosDe } from '../../packages/reglas/src/casos.ts';
import type { Prenez } from '../../packages/reglas/src/gestacion.ts';
import type { SituacionProductiva } from '../../packages/reglas/src/productivo.ts';
import { diasAbierta, diasDesdeParto, esDeOrdeno, estadoProductivo, hitosProductivos } from '../../packages/reglas/src/productivo.ts';
import { aplicaRepro } from '../../packages/reglas/src/campos.ts';
import type { Datos } from '../App.tsx';
import { nacimientosPorMadre } from './candidatas.ts';
import { prenezDe } from './gestacionAnimal.ts';
import type { EventoRepro, EventoSanidad, EventoTrabajo } from './tipos.ts';

export interface InfoAnimal {
  /** Solo las vacas con la función Ordeño. */
  productivo: SituacionProductiva | null;
  ultimoParto: string | null;
  diasParto: number | null;
  diasAbierta: number | null;
  prenez: Prenez | null;
  casos: Caso[];
}

type D = Pick<Datos, 'animales' | 'eventos' | 'trabajos' | 'sanidad' | 'partos' | 'hoy'>;
let ultimo: { clave: unknown[]; m: Map<string, InfoAnimal>; casos: Caso[] } | null = null;

function calcular(d: D) {
  const clave = [d.animales, d.eventos, d.trabajos, d.sanidad, d.partos, d.hoy];
  if (ultimo && ultimo.clave.every((x, i) => x === clave[i])) return ultimo;
  const agrupar = <T extends { animalId: string }>(l: T[]) => { const m = new Map<string, T[]>(); for (const e of l) { const x = m.get(e.animalId); if (x) x.push(e); else m.set(e.animalId, [e]); } return m; };
  const repro = agrupar<EventoRepro>(d.eventos);
  const trab = agrupar<EventoTrabajo>(d.trabajos);
  const nac = nacimientosPorMadre(d.animales, d.partos ?? []);
  const casos = casosDe(
    d.trabajos.filter((e) => e.tipo === 'caso' || e.tipo === 'casoCerrado' || e.tipo === 'curacion').map((e) => ({ id: e.id, animalId: e.animalId, fecha: e.fecha, tipo: e.tipo, texto: e.texto, nota: e.nota, origen: e.origen, datos: e.datos })),
    d.sanidad.filter((e: EventoSanidad) => !!e.datos?.caso).map((e) => ({ id: e.id, animalId: e.animalId, fecha: e.fecha, producto: e.producto, dosis: e.dosis, motivo: e.motivo, detalle: e.detalle, datos: e.datos })),
    d.animales,
  );
  const casosPor = new Map<string, Caso[]>();
  for (const c of casos) casosPor.set(c.animalId, [...(casosPor.get(c.animalId) ?? []), c]);
  const m = new Map<string, InfoAnimal>();
  for (const a of d.animales) {
    const partos = (nac.get(a.id) ?? []).filter((f) => f <= d.hoy).sort();
    const parto = partos[partos.length - 1] ?? null;
    const tr = trab.get(a.id) ?? [];
    const hembra = a.sexo === 'Hembra' && aplicaRepro(a);
    const prenez = hembra ? prenezDe(a, repro.get(a.id) ?? [], tr, d.hoy) : null;
    m.set(a.id, {
      productivo: esDeOrdeno(a) ? estadoProductivo(hitosProductivos(tr, partos), d.hoy) : null,
      ultimoParto: parto,
      diasParto: hembra ? diasDesdeParto(parto, d.hoy) : null,
      diasAbierta: hembra ? diasAbierta(parto, prenez?.servicio ?? null, d.hoy) : null,
      prenez: prenez && prenez.dias >= 0 && prenez.dias <= 300 ? prenez : null,
      casos: casosPor.get(a.id) ?? [],
    });
  }
  ultimo = { clave, m, casos };
  return ultimo;
}

export const infoAnimales = (d: D): Map<string, InfoAnimal> => calcular(d).m;
export const todosLosCasos = (d: D): Caso[] => calcular(d).casos;
export const casosAbiertos = (d: D): Caso[] => calcular(d).casos.filter(casoAbierto);

/** «7,8 meses (234 días)». */
export const textoGestacionHoy = (dias: number) => `${String(Math.round((dias / 30.4) * 10) / 10).replace('.', ',')} meses (${dias} días)`;
