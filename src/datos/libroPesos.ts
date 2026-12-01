// Excel de PESAJES (01/12/2026): una hoja «Resumen» (dato y valor, con título) y hojas de animales con la identificación
// de siempre y las columnas de cada reporte. Con el escritor con estilos (encabezado en color, filtros, chip congelado).
import { fmt } from '../../packages/reglas/src/texto.ts';
import type { Celda } from './exportar.ts';
import { TITULOS_ID, fecha, identificacion } from './exportar.ts';
import type { Estilo, HojaX } from './xlsxEstilo.ts';
import { libroConEstilo } from './xlsxEstilo.ts';
import type { Animal } from './tipos.ts';

export type ValorX = string | number | null | { fecha: string | null };

export type HojaPesos =
  | { nombre: string; titulo: string; resumen: [string, ValorX][] }
  | { nombre: string; titulos: string[]; filas: { a: Animal | undefined; resto: ValorX[] }[] }
  | { nombre: string; titulos: string[]; tabla: ValorX[][] };

const celda = (v: ValorX): Celda => (v !== null && typeof v === 'object' ? fecha(v.fecha) : v);

export function libroPesos(hojas: HojaPesos[], hoy: string): Uint8Array {
  return libroConEstilo(hojas.map((h): HojaX => {
    if ('resumen' in h) {
      const filas: Celda[][] = [[h.titulo], [`Cabaña El Reino · ${fmt(hoy)}`], [], ['Dato', 'Valor'], ...h.resumen.map(([k, v]) => [k, celda(v)])];
      const estilos: (Estilo | undefined)[] = ['titulo', 'subtitulo', undefined, 'encabezado', ...h.resumen.map(() => undefined)];
      return { nombre: h.nombre.slice(0, 31), filas, estilos, anchos: [46, 28], unaPaginaDeAncho: true };
    }
    if ('tabla' in h) {
      return { nombre: h.nombre.slice(0, 31), filas: [h.titulos, ...h.tabla.map((f) => f.map(celda))], anchos: h.titulos.map((t) => Math.max(14, t.length + 4)), encabezado: 0, cebra: true };
    }
    const A: Celda[][] = [[...TITULOS_ID, ...h.titulos]];
    for (const f of h.filas) A.push([...identificacion(f.a), ...f.resto.map(celda)]);
    return { nombre: h.nombre.slice(0, 31), filas: A, anchos: [18, 16, 10, 8, 14, 12, 16, 16, ...h.titulos.map((t) => Math.max(14, t.length + 3))], encabezado: 0, congelarCols: 1, cebra: true, apaisada: true };
  }));
}
