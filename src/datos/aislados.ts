// Trabajos aislados anotados fuera de la manga (pedido del 27/11/2026): desde ANIMALES (todo lo que se hace en la manga) y
// desde cada módulo (solo lo suyo: SANIDAD lo sanitario, REPRODUCCIÓN lo reproductivo…). Para que valgan igual que en la
// manga, cada uno queda en una pasada de una jornada oculta por fecha («Trabajos aislados · dd/mm/aaaa»): así van a la hoja
// de vida, a SANIDAD, PESAJES y PRODUCCIÓN LECHERA con las mismas reglas. Esas jornadas no se ven entre las jornadas ni
// cuentan asistencias. Un diagnóstico o un aborto actualiza el estado reproductivo al momento (en la manga, al terminar).
import { NOMBRE_FUERA_DE_MANGA, POR_FUERA_DE_MANGA, cambiosReproDeJornada, pasadaFueraConAlgo, quitarAislado } from '../../packages/reglas/src/jornada.ts';
import type { DatosPasada, Jornada, Pasada } from '../../packages/reglas/src/jornada.ts';
import type { ClaseTrabajo, TrabajoJornada } from '../../packages/reglas/src/tipoTrabajo.ts';
import { soloCheck } from '../../packages/reglas/src/tipoTrabajo.ts';
import { normTitulo } from '../../packages/reglas/src/columnas.ts';
import { fmt } from '../../packages/reglas/src/texto.ts';
import type { Fecha } from '../../packages/reglas/src/texto.ts';
import type { Datos } from '../App.tsx';
import * as api from './api.ts';
import { ahoraLocal, cambiosParaGuardar, datosJornadaNueva, datosPasada, nuevoId } from './convertir.ts';
import { conBaja } from './identidad.ts';

export const equipoDe = (datos: Pick<Datos, 'info'>) => ({ cabanaId: datos.info?.cabanaId ?? 'el-reino', dispositivoId: datos.info?.dispositivoId ?? '' });

/** Lo que cada pantalla deja anotar como trabajo aislado (vacío = nada). `subs` limita los trabajos de una clase. */
export interface Competencia { clases: ClaseTrabajo[]; subs?: string[]; descarte?: boolean; titulo: string }

/** Las competencias de cada pantalla: ANIMALES, todo lo de la manga; cada módulo, solo lo suyo. */
export function competenciaDe(pantalla: string): Competencia | null {
  switch (pantalla) {
    case 'animales': return { clases: ['reproductivo', 'sanitario', 'pesaje', 'leche'], descarte: true, titulo: 'ANIMALES' };
    case 'sanidad': return { clases: ['sanitario'], titulo: 'SANIDAD' };
    case 'reproduccion': return { clases: ['reproductivo'], titulo: 'REPRODUCCIÓN' };
    case 'pesajes': return { clases: ['pesaje'], titulo: 'PESAJES' };
    case 'leche': return { clases: ['leche'], titulo: 'PRODUCCIÓN LECHERA' };
    case 'nacimientos': return { clases: ['reproductivo'], subs: ['ubre'], titulo: 'NACIMIENTOS' };
    case 'descartes': return { clases: [], descarte: true, titulo: 'PARA VENTA Y DESCARTES' };
    default: return null;
  }
}

/** El último servicio conocido de un animal hasta una fecha (manga o Excel), para el estado reproductivo. */
export function ultimoServicioHasta(datos: Pick<Datos, 'trabajos' | 'eventos'>, fecha: Fecha) {
  return (id: string) => {
    const l = [
      ...datos.trabajos.filter((e) => e.animalId === id && e.tipo === 'servicio' && e.fecha && e.fecha < fecha).map((e) => ({ tipo: ((e.datos as { tipo?: string } | undefined)?.tipo === 'transferencia' ? 'transferencia' : 'inseminacion') as 'inseminacion' | 'transferencia', fecha: e.fecha! })),
      ...datos.eventos.filter((e) => e.animalId === id && (e.tipo === 'inseminacion' || e.tipo === 'transferencia') && e.fecha && e.fecha <= fecha).map((e) => ({ tipo: e.tipo as 'inseminacion' | 'transferencia', fecha: e.fecha! })),
    ].sort((p, q) => p.fecha.localeCompare(q.fecha));
    return l.pop() ?? null;
  };
}

/** La jornada oculta de esa fecha (la crea si no existe). */
async function jornadaDe(datos: Datos, fecha: Fecha): Promise<Jornada> {
  const ya = datos.aisladas.jornadas.find((j) => j.fecha === fecha);
  if (ya) return ya;
  const j: Jornada = {
    id: nuevoId(), nombre: `${NOMBRE_FUERA_DE_MANGA} · ${fmt(fecha)}`, tipo: NOMBRE_FUERA_DE_MANGA, fecha,
    actividades: { calif: false, peso: false, cc: false, trabajos: [], fueraDeManga: true },
    alcance: { lotes: [], animales: [] }, nota: 'Trabajos anotados fuera de la manga (ANIMALES y los módulos).',
    estado: 'cerrada', cerradaEn: ahoraLocal(), campanaId: null,
  };
  await api.guardarJornada(datosJornadaNueva(j, equipoDe(datos)));
  return j;
}

export interface ResultadoAislado { repro: number }

/**
 * Guarda un trabajo aislado (y/o datos sueltos, como la marca de candidata a descarte o el potencial maternal) de un
 * animal en una fecha. Se suma a lo que ya tenía anotado ese día fuera de la manga.
 */
export async function guardarFueraDeManga(datos: Datos, animalId: string, fecha: Fecha, t: TrabajoJornada | null, valores: Partial<DatosPasada> = {}): Promise<ResultadoAislado> {
  const eq = equipoDe(datos);
  const j = await jornadaDe(datos, fecha);
  const ya = datos.aisladas.pasadas.find((p) => p.jornadaId === j.id && p.animalId === animalId);
  const base: Pasada = ya ?? {
    id: nuevoId(), jornadaId: j.id, animalId, hora: ahoraLocal().slice(11, 19),
    orden: Math.max(0, ...datos.aisladas.pasadas.filter((p) => p.jornadaId === j.id).map((p) => p.orden)) + 1,
    datos: { leido: '', por: POR_FUERA_DE_MANGA, peso: null, cc: null, calif: null, nota: '', noTrab: null, fueraDeLista: false },
  };
  const d = base.datos;
  const v: Partial<DatosPasada> = { ...valores };
  if (valores.casos) v.casos = [...(d.casos ?? []), ...valores.casos];
  if (valores.curaciones) v.curaciones = [...(d.curaciones ?? []), ...valores.curaciones];
  if (t) {
    const marcar = t.clase === 'sanitario' || soloCheck(t) || !!t.producto;
    v.extras = [...(d.extras ?? []), t];
    if (marcar) v.hechos = [...(d.hechos ?? []), t.id];
  }
  const p: Pasada = { ...base, datos: { ...d, ...v } };
  await api.guardarPasada(datosPasada(j, p, eq));
  // un diagnóstico o un aborto: el estado reproductivo de la ficha se actualiza ya (en la manga, al terminar la jornada)
  let repro = 0;
  if (valores.diag || valores.aborto) {
    const a = datos.animales.find((x) => x.id === animalId);
    const cambiosR = cambiosReproDeJornada(fecha, [p], (id) => (id === animalId && a && !conBaja(a) ? a : undefined), ultimoServicioHasta(datos, fecha));
    if (cambiosR.length && a) {
      const { animalId: _id, que: _que, ...resto } = cambiosR[0];
      await api.guardarCambios(cambiosParaGuardar(new Map([[a.id, a]]), new Map([[a.id, resto]]) as never, [], new Set(), datos.hoy, eq));
      repro = 1;
    }
  }
  return { repro };
}

/** Quitar un trabajo aislado anotado fuera de la manga (con lo que dejó); la pasada que queda vacía se anula. */
export async function quitarFueraDeManga(datos: Datos, pasada: Pasada, trabajoId: string | 'descarte' | 'ubre'): Promise<void> {
  const j = datos.aisladas.jornadas.find((x) => x.id === pasada.jornadaId);
  if (!j) throw new Error('No se encontró el día de ese trabajo.');
  const d = pasada.datos;
  const cambios: Partial<DatosPasada> = trabajoId === 'descarte' ? { descarte: null } : trabajoId === 'ubre' ? { ubre: null } : quitarAislado(d, trabajoId);
  const nuevo: DatosPasada = { ...d, ...cambios };
  if (!pasadaFueraConAlgo(nuevo)) { await api.anularPasada(pasada.id, 'Trabajo aislado quitado'); return; }
  await api.guardarPasada(datosPasada(j, { ...pasada, datos: nuevo }, equipoDe(datos)));
}

/** Lo anotado fuera de la manga de un animal, del más nuevo al más viejo (para verlo y quitarlo). */
export function aisladosDelAnimal(datos: Pick<Datos, 'aisladas'>, animalId: string): { pasada: Pasada; jornada: Jornada }[] {
  const js = new Map(datos.aisladas.jornadas.map((j) => [j.id, j]));
  return datos.aisladas.pasadas.filter((p) => p.animalId === animalId && js.has(p.jornadaId)).map((p) => ({ pasada: p, jornada: js.get(p.jornadaId)! }))
    .sort((a, b) => b.jornada.fecha.localeCompare(a.jornada.fecha) || b.pasada.orden - a.pasada.orden);
}

/**
 * Pedido del 01/11/2026 (manga; desde el 27/11/2026 también fuera de ella): el producto escrito que no estaba va al
 * catálogo de SANIDAD (y el retiro que le faltaba). Devuelve el id del producto.
 */
export async function productoAlCatalogo(datos: Pick<Datos, 'productos' | 'info'>, p: { id: string | null; nombre: string; tipo: string; retiroLeche: number | null; retiroCarne: number | null }, nota = 'Agregado desde la manga'): Promise<{ id: string | null; cambio: boolean }> {
  const cuando = ahoraLocal();
  const eq = equipoDe(datos);
  if (p.id) {
    const ya = datos.productos.find((x) => x.id === p.id);
    const despues: Record<string, unknown> = {};
    if (ya && ya.retiroLeche === null && p.retiroLeche !== null) despues.retiro_leche = p.retiroLeche;
    if (ya && ya.retiroCarne === null && p.retiroCarne !== null) despues.retiro_carne = p.retiroCarne;
    if (Object.keys(despues).length) { await api.guardarProductos({ cuando, usuario: '', nuevos: [], cambios: [{ id: p.id, despues }] }); return { id: p.id, cambio: true }; }
    return { id: p.id, cambio: false };
  }
  const clave = 'MANUAL-' + normTitulo(p.nombre).replace(/ /g, '-');
  const ya = datos.productos.find((x) => x.clave === clave);
  if (ya) return { id: ya.id, cambio: false };
  const id = nuevoId();
  await api.guardarProductos({
    cuando, usuario: '', cambios: [],
    nuevos: [{ id, cabana_id: eq.cabanaId, clave, nombre: p.nombre, tipo: p.tipo, laboratorio: '', dosis: '', retiro_leche: p.retiroLeche, retiro_carne: p.retiroCarne, nota, creado_en: cuando, creado_por: '', dispositivo_id: eq.dispositivoId, anulado: 0 }],
  });
  return { id, cambio: true };
}
