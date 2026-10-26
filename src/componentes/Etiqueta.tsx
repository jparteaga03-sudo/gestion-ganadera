// Etiquetas de color como en la manga (v0.9): la tropa, el estado, la categoría, las funciones y el estado reproductivo
// se ven como píldoras con el color propio de cada variante (src/colores.ts). TablaDatos y la planilla las ponen solas
// según el título de la columna; cualquier pantalla puede usar <Etiqueta> o celdaDato().
import type { CSSProperties, ReactNode } from 'react';
import { frases } from '../../packages/reglas/src/texto.ts';
import { COLOR_CATEGORIA, COLOR_ESTADO, COLOR_FUNCION, colorRepro, colorTropa } from '../colores.ts';

let tropas: string[] = [];
/** Todas las tropas de la base: así cada tropa tiene el mismo color en toda la app (lo fija App al cargar). */
export function fijarTropas(lotes: string[]) {
  tropas = [...new Set(lotes.filter(Boolean))];
}
export const colorDeTropa = (lote: string) => colorTropa(lote, tropas);

export function Etiqueta({ color, children, titulo }: { color: string; children: ReactNode; titulo?: string }) {
  return <span className="etq" style={{ '--c': color } as CSSProperties} title={titulo}>{typeof children === 'string' ? frases(children) : children}</span>;
}

type Clase = 'tropa' | 'estado' | 'categoria' | 'funciones' | 'repro';
const sinTilde = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();

/** Qué clase de dato tiene una columna, por su título («Lote», «Tropa (lote)», «Estado reprod.», «Funciones»…). */
export function claseDeTitulo(titulo: string): Clase | null {
  const t = sinTilde(titulo).replace(/[.:]/g, '');
  if (/^(estado repro|repro|estado reproductivo)/.test(t)) return 'repro';
  if (/^(tropa|lote)( \(lote\)| actual| de destino| destino)?$/.test(t) || t === 'tropa (lote)' || t === 'va a la tropa') return 'tropa';
  if (/^estado( actual)?$/.test(t)) return 'estado';
  if (/^categoria( actual)?$/.test(t)) return 'categoria';
  if (/^funcion(es)?$/.test(t)) return 'funciones';
  return null;
}

function color(clase: Clase, v: string): string | null {
  if (clase === 'tropa') return colorDeTropa(v);
  if (clase === 'estado') return COLOR_ESTADO[v] ?? null;
  if (clase === 'categoria') return COLOR_CATEGORIA[v] ?? null;
  if (clase === 'funciones') return COLOR_FUNCION[v] ?? null;
  return colorRepro(v);
}

/** La celda con su píldora de color, o null si la columna o el valor no llevan color. */
export function celdaDato(titulo: string, valor: unknown): ReactNode | null {
  const clase = claseDeTitulo(titulo);
  if (!clase || typeof valor !== 'string' || !valor.trim()) return null;
  const v = valor.trim();
  if (clase === 'funciones') {
    const partes = v.split(/\s*[,·+/]\s*/).filter(Boolean);
    if (!partes.length || !partes.every((p) => COLOR_FUNCION[p])) return null;
    return <span className="etqs">{partes.map((p) => <Etiqueta key={p} color={COLOR_FUNCION[p]}>{p}</Etiqueta>)}</span>;
  }
  const c = color(clase, v);
  return c ? <Etiqueta color={c}>{v}</Etiqueta> : null;
}
