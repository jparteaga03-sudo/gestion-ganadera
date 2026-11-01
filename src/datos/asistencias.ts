// ASISTENCIAS (v0.9.22): presencias y cambios de tropa para el AVANCE y el módulo ASISTENCIAS, y su Excel.
import { useEffect, useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import type { CambioTropa, FilaAuditoria, Presencia } from '../../packages/reglas/src/asistencias.ts';
import { cambiosDeTropa, presencias, ultimasPresencias } from '../../packages/reglas/src/asistencias.ts';
import type { Datos } from '../App.tsx';
import * as api from './api.ts';
import type { Celda } from './exportar.ts';
import { TITULOS_ID, hoja, identificacion } from './exportar.ts';
import type { Animal } from './tipos.ts';

/**
 * Los cambios de tropa guardados (auditoría de ANIMALES). Se vuelven a leer cuando cambian los animales (al terminar
 * una jornada que divide tropas, o al guardar en ANIMALES).
 */
export function useCambiosTropa(datos: Datos): { cambios: CambioTropa[]; cargando: boolean } {
  const [filas, setFilas] = useState<FilaAuditoria[] | null>(null);
  useEffect(() => {
    let vivo = true;
    void api.auditoriaTropas().then((l) => { if (vivo) setFilas(l); });
    return () => { vivo = false; };
  }, [datos.animales]);
  const cambios = useMemo(() => (filas ? cambiosDeTropa(filas, datos.pasadas, datos.jornadas, datos.campanas, datos.miembros) : []), [filas, datos.pasadas, datos.jornadas, datos.campanas, datos.miembros]);
  return { cambios, cargando: filas === null };
}

/** Todas las presencias (manga y Excel) y la última de cada animal. */
export function usePresencias(datos: Datos): { todas: Presencia[]; ultima: Map<string, Presencia> } {
  return useMemo(() => {
    const todas = presencias(
      datos.pasadas, datos.jornadas,
      datos.trabajos.map((e) => ({ id: e.id, animalId: e.animalId, fecha: e.fecha, tipo: e.tipo, resultado: e.resultado, trabajo: e.trabajo, pasadaId: e.pasadaId, origen: e.origen, valor: e.valor })),
      datos.eventos.map((e) => ({ id: e.id, animalId: e.animalId, fecha: e.fecha, tipo: e.tipo, resultado: e.resultado, programa: e.programa, titulo: e.titulo, origen: e.origen })),
    );
    return { todas, ultima: ultimasPresencias(todas) };
  }, [datos.pasadas, datos.jornadas, datos.trabajos, datos.eventos]);
}

/** Excel con hojas libres (sin columnas de identificación) y hojas de animales (con su identificación primero). */
export function excelHojas(hojas: ({ nombre: string; titulos: string[]; filas: Celda[][] } | { nombre: string; titulos: string[]; animales: { a: Animal | undefined; resto: Celda[] }[] })[]): Uint8Array {
  const wb = XLSX.utils.book_new();
  for (const h of hojas) {
    if ('filas' in h) {
      XLSX.utils.book_append_sheet(wb, hoja([h.titulos, ...h.filas], h.titulos.map((t) => Math.max(12, t.length + 4))), h.nombre.slice(0, 31));
    } else {
      const A: Celda[][] = [[...TITULOS_ID, ...h.titulos]];
      for (const f of h.animales) A.push([...identificacion(f.a), ...f.resto]);
      XLSX.utils.book_append_sheet(wb, hoja(A, [18, 16, 10, 8, 14, 12, 16, 16, ...h.titulos.map((t) => Math.max(14, t.length + 4))]), h.nombre.slice(0, 31));
    }
  }
  return new Uint8Array(XLSX.write(wb, { type: 'array', bookType: 'xlsx', compression: true }) as ArrayBuffer);
}
