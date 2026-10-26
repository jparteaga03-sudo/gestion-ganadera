// Excel de PESAJES: un trabajo (hoja «Resumen» y hoja «Animales» con peso, condición corporal, calificación, nota y
// asistencia de cada animal) con el chip como texto y las fechas como fechas.
import * as XLSX from 'xlsx';
import type { ResumenTrabajoPesos } from '../../packages/reglas/src/pesajes.ts';
import { fmt } from '../../packages/reglas/src/texto.ts';
import type { Celda } from './exportar.ts';
import { TITULOS_ID, fecha, hoja, identificacion, porcentaje } from './exportar.ts';
import { conBaja } from './identidad.ts';
import type { Animal, EventoTrabajo } from './tipos.ts';

const aBytes = (wb: XLSX.WorkBook) => new Uint8Array(XLSX.write(wb, { type: 'array', bookType: 'xlsx', compression: true }) as ArrayBuffer);

const decimal = (n: number | null): Celda => (n === null ? '' : { t: 'n', v: n, z: '0.0' });

/** Excel de un trabajo de pesaje o del Día 0: resumen y una fila por animal. */
export function excelTrabajoPesos(t: ResumenTrabajoPesos, eventos: EventoTrabajo[], porId: Map<string, Animal>, hoy: string): Uint8Array {
  const suyos = eventos.filter((e) => (e.trabajo || 'Sin trabajo') === t.nombre);
  const ids = [...new Set(suyos.map((e) => e.animalId))];
  const nBaja = ids.filter((id) => conBaja(porId.get(id))).length;
  const R: Celda[][] = [
    ['Trabajo', t.nombre],
    ['Fechas', t.desde ? (t.hasta && t.hasta !== t.desde ? `${fmt(t.desde)} al ${fmt(t.hasta)}` : fmt(t.desde)) : 'Sin fecha'],
    ['Animales', t.animales],
  ];
  if (nBaja) R.push(['De ellos, hoy con baja (muertos, vendidos o descarte)', nBaja, 'Se ven en la hoja Animales; no cuentan como animales actuales']);
  if (t.pesados) R.push([], ['Pesados', t.pesados], ['Peso promedio (kg)', decimal(t.promedio)], ['Peso mínimo (kg)', decimal(t.min)], ['Peso máximo (kg)', decimal(t.max)]);
  if (t.conCc) R.push([], ['Con condición corporal', t.conCc], ['Condición corporal promedio', decimal(t.promedioCc)]);
  const califs = Object.entries(t.calificaciones);
  if (califs.length) {
    const total = califs.reduce((a, [, n]) => a + n, 0);
    R.push([], ['Calificación', 'Animales', '%']);
    for (const [k, n] of califs) R.push([k, n, porcentaje(n, total)]);
  }
  const asis = Object.entries(t.asistencias);
  if (asis.length) {
    R.push([], ['Asistencia', 'Animales']);
    for (const [k, n] of asis) R.push([k, n]);
  }
  if (t.aprox) R.push([], [`${t.aprox} con fecha aproximada.`]);
  R.push([], [`Generado por Gestión Ganadera el ${fmt(hoy)}.`]);

  const A: Celda[][] = [[...TITULOS_ID, 'Fecha', 'Peso (kg)', 'Condición corporal', 'Calificación', 'Resultado', 'Nota', 'Asistencia', 'De dónde sale']];
  const filas = ids.map((id) => {
    const l = suyos.filter((e) => e.animalId === id);
    const f = l.map((e) => e.fecha).filter(Boolean).sort()[0] ?? null;
    const peso = l.find((e) => e.tipo === 'peso');
    const cc = l.find((e) => e.tipo === 'cc');
    const calif = l.find((e) => e.tipo === 'calificacion');
    const asist = l.find((e) => e.tipo === 'asistencia');
    return [
      ...identificacion(porId.get(id)), fecha(f),
      decimal(peso?.valor ?? null), decimal(cc?.valor ?? null),
      calif?.texto ?? '', calif?.resultado ?? '', [...new Set(l.map((e) => e.nota).filter(Boolean))].join(' · '),
      asist?.resultado ?? (peso || cc || calif ? 'Vino' : ''),
      (l.some((e) => e.fechaAprox) ? 'Fecha aprox. · ' : '') + [...new Set(l.map((e) => e.origen))].join(' · '),
    ] as Celda[];
  });
  A.push(...filas.sort((x, y) => String((x[0] as XLSX.CellObject)?.v ?? '').localeCompare(String((y[0] as XLSX.CellObject)?.v ?? ''))));
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, hoja(R, [46, 30, 26]), 'Resumen');
  XLSX.utils.book_append_sheet(wb, hoja(A, [18, 16, 10, 8, 14, 12, 16, 16, 12, 10, 12, 14, 16, 30, 16, 50]), 'Animales');
  return aBytes(wb);
}
