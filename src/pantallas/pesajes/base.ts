// PESAJES (01/12/2026): lo que comparten las pantallas. Solo pesos: la CC, la calificación del Día 0 y las asistencias
// siguen guardadas (son de REPRODUCCIÓN y ASISTENCIAS) pero PESAJES no las cuenta.
import { useMemo } from 'react';
import type { Comparacion, IndiceHistorial, PesoInvalido, RegPeso } from '../../../packages/reglas/src/analisisPesos.ts';
import { DURANTE_REPRO, indiceHistorial, pesosValidos, resumirGrupo, tipoPesajeDe } from '../../../packages/reglas/src/analisisPesos.ts';
import { tropaEnFecha } from '../../../packages/reglas/src/asistencias.ts';
import type { Jornada } from '../../../packages/reglas/src/jornada.ts';
import type { Fecha } from '../../../packages/reglas/src/texto.ts';
import type { Datos } from '../../App.tsx';
import { useCambiosTropa } from '../../datos/asistencias.ts';
import { conBaja } from '../../datos/identidad.ts';
import type { Animal } from '../../datos/tipos.ts';
import { num } from '../../util.ts';
import { textoAnimal } from '../Identidad.tsx';

export interface MetaTrabajo {
  nombre: string;
  /** Fecha más común de sus pesos (o la de la jornada). */
  fecha: Fecha | null;
  desde: Fecha | null;
  hasta: Fecha | null;
  tipo: string;
  /** En preparación (jornada abierta) o Finalizado. */
  estado: 'En preparación' | 'Finalizado';
  jornada: Jornada | null;
  /** Animales con un peso en el trabajo (con baja incluidos). */
  pesados: number;
  /** Peso promedio sin los que tienen baja. */
  promedio: number | null;
  origen: string;
  observaciones: string;
}

export interface BasePesos {
  validos: RegPeso[];
  invalidos: PesoInvalido[];
  hist: IndiceHistorial;
  porId: Map<string, Animal>;
  trabajos: MetaTrabajo[];
  /** La tropa que tenía el animal ese día (por los cambios de tropa guardados; si no, la de hoy). */
  tropaDe: (animal: string, fecha: Fecha) => string;
  activo: (animal: string) => boolean;
}

/** Jornadas que pesan (también la de los trabajos aislados, que es el «pesaje individual»). */
export const jornadaPesa = (j: Jornada) => !!j.actividades.peso || (j.actividades.trabajos ?? []).some((t) => t.clase === 'pesaje');

export function usePesos(datos: Datos): BasePesos {
  const { cambios } = useCambiosTropa(datos);
  return useMemo(() => {
    const porId = new Map(datos.animales.map((a) => [a.id, a]));
    const { validos, invalidos } = pesosValidos(datos.trabajos.map((e) => ({ id: e.id, animal: e.animalId, tipo: e.tipo, fecha: e.fecha, valor: e.valor, trabajo: e.trabajo, origen: e.origen })));
    const hist = indiceHistorial(validos);
    const activo = (id: string) => { const a = porId.get(id); return !!a && !conBaja(a); };
    const porAnimalCambios = new Map<string, typeof cambios>();
    for (const c of cambios) porAnimalCambios.set(c.animalId, [...(porAnimalCambios.get(c.animalId) ?? []), c]);
    const tropaDe = (animal: string, fecha: Fecha) => {
      const a = porId.get(animal);
      const cs = porAnimalCambios.get(animal);
      return cs ? tropaEnFecha(animal, a?.lote ?? '', fecha, cs) : a?.lote ?? '';
    };
    // trabajos: lo que tiene pesos, más las jornadas de pesaje abiertas sin pesos todavía
    const todasJ = [...datos.jornadas, ...datos.aisladas.jornadas];
    const jPorNombre = new Map(todasJ.map((j) => [j.nombre, j]));
    const por = new Map<string, RegPeso[]>();
    for (const r of validos) por.set(r.trabajo, [...(por.get(r.trabajo) ?? []), r]);
    const trabajos: MetaTrabajo[] = [];
    for (const [nombre, regs] of por) {
      const j = jPorNombre.get(nombre) ?? null;
      const cuenta = new Map<Fecha, number>();
      for (const r of regs) cuenta.set(r.fecha, (cuenta.get(r.fecha) ?? 0) + 1);
      const fechas = [...cuenta.keys()].sort();
      const ult = new Map<string, number>();
      for (const r of [...regs].sort((a, b) => a.fecha.localeCompare(b.fecha))) if (activo(r.animal)) ult.set(r.animal, r.valor);
      const vals = [...ult.values()];
      trabajos.push({
        nombre,
        fecha: [...cuenta.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0][0],
        desde: fechas[0], hasta: fechas[fechas.length - 1],
        tipo: j?.actividades.tipoPesaje || (j?.actividades.fueraDeManga ? 'Pesaje individual' : j && j.actividades.calif ? DURANTE_REPRO : tipoPesajeDe(nombre, regs[0].origen)),
        estado: j && j.estado === 'abierta' && !j.actividades.fueraDeManga ? 'En preparación' : 'Finalizado',
        jornada: j, pesados: new Set(regs.map((r) => r.animal)).size,
        promedio: vals.length ? Math.round((vals.reduce((a, b) => a + b, 0) / vals.length) * 10) / 10 : null,
        origen: regs[0].origen.startsWith('Manga') ? (j?.actividades.fueraDeManga ? 'Anotado fuera de la manga' : j ? 'Jornada de la app' : 'Anotado en la app') : 'Tu Excel',
        observaciones: j?.nota ?? '',
      });
    }
    for (const j of datos.jornadas) {
      if (por.has(j.nombre) || j.estado !== 'abierta' || !jornadaPesa(j)) continue;
      trabajos.push({ nombre: j.nombre, fecha: j.fecha, desde: j.fecha, hasta: j.fecha, tipo: j.actividades.tipoPesaje || (j.actividades.calif ? DURANTE_REPRO : tipoPesajeDe(j.nombre)), estado: 'En preparación', jornada: j, pesados: 0, promedio: null, origen: 'Jornada de la app', observaciones: j.nota });
    }
    trabajos.sort((a, b) => (b.fecha ?? '').localeCompare(a.fecha ?? '') || a.nombre.localeCompare(b.nombre));
    return { validos, invalidos, hist, porId, trabajos, tropaDe, activo };
  }, [datos.trabajos, datos.animales, datos.jornadas, datos.aisladas, cambios]);
}

/** El resumen de un grupo sin los animales con baja (siguen en la lista, en rojo, pero no cuentan). */
export const resumenSinBajas = (comps: Comparacion[], activo: (id: string) => boolean) => resumirGrupo(comps.filter((c) => activo(c.animal)));

export const kg = (v: number | null | undefined, dec = 1) => (v === null || v === undefined ? '—' : `${num(v, dec).replace(/,0+$/, '')} kg`);
export const kgSigno = (v: number | null | undefined) => (v === null || v === undefined ? '—' : `${v > 0 ? '+' : ''}${num(v, 1).replace(/,0$/, '')} kg`);
export const gdpTxt = (v: number | null | undefined) => (v === null || v === undefined ? '—' : `${v > 0 ? '+' : ''}${num(v, 3)} kg/día`);
export const pct = (v: number | null | undefined) => (v === null || v === undefined ? '—' : `${v > 0 ? '+' : ''}${num(v, 1)} %`);
export const claseSigno = (v: number | null | undefined) => (v === null || v === undefined ? '' : v > 0 ? 'sube' : v < 0 ? 'baja' : '');

/** Identificación de un animal como texto (para buscar y ordenar). */
export const textoDe = (b: Pick<BasePesos, 'porId'>, id: string) => { const a = b.porId.get(id); return a ? textoAnimal(a) : id; };
