// «Preguntar a la app»: arma con los datos de la base lo que la regla pura necesita (tropas, productos, última vez en el
// corral, alertas y candidatas a descarte) y responde con la lista de animales. INICIO pregunta; ANIMALES abre la lista
// con el mismo filtro (llega como «pregunta:…» en el filtro de entrada).
import { tipoAlerta } from '../../packages/reglas/src/alertas.ts';
import { candidatasDe } from './candidatas.ts';
import type { ContextoPregunta, ExtraPregunta, Interpretacion } from '../../packages/reglas/src/preguntas.ts';
import { ALERTA_DESCARTE, cumplePregunta, interpretarPregunta } from '../../packages/reglas/src/preguntas.ts';
import type { Datos } from '../App.tsx';
import type { Animal } from './tipos.ts';

/** Prefijo del filtro de entrada de ANIMALES para abrirla con una pregunta («pregunta:¿cuántas…?»). */
export const PREFIJO_PREGUNTA = 'pregunta:';
/** Prefijo para abrir ANIMALES con una sola tropa («tropa:L.A. VACIAS»). */
export const PREFIJO_TROPA = 'tropa:';

type DatosPregunta = Pick<Datos, 'animales' | 'alertas' | 'trabajos' | 'sanidad' | 'productos' | 'eventos' | 'pasadas' | 'jornadas' | 'hoy'>;

const mayor = (a: string | null, b: string | null | undefined) => (b && (!a || b > a) ? b : a);

/** Por animal: la última vez que pasó por el corral, los productos que recibió y sus tipos de alerta. */
export function extrasDeAnimales(d: DatosPregunta, alertas: Map<string, string[]> = d.alertas): Map<string, ExtraPregunta> {
  const m = new Map<string, ExtraPregunta>();
  for (const a of d.animales) m.set(a.id, { ultimaVez: a.ultimoTrabajo ?? null, productos: [], alertas: (alertas.get(a.id) ?? []).map(tipoAlerta) });
  const x = (id: string) => m.get(id);
  for (const e of d.trabajos) { const o = x(e.animalId); if (o && !/se pas/i.test(e.texto)) o.ultimaVez = mayor(o.ultimaVez, e.fecha); }
  const nombre = new Map(d.productos.map((p) => [p.id, p.nombre]));
  for (const e of d.sanidad) {
    const o = x(e.animalId);
    if (!o) continue;
    o.ultimaVez = mayor(o.ultimaVez, e.fecha);
    o.productos.push({ producto: [e.producto, nombre.get(e.productoId) ?? ''].filter(Boolean).join(' · '), fecha: e.fecha });
  }
  // un día de protocolo al que faltó no cuenta como venida al corral
  // v0.9.22: el «punto de partida» lleva la fecha de la importación: no es una venida al corral
  for (const e of d.eventos) { const o = x(e.animalId); if (o && e.tipo !== 'punto_partida' && e.tipo !== 'recomendacion' && !/falt|no asist|pendiente|se pas/i.test(e.resultado)) o.ultimaVez = mayor(o.ultimaVez, e.fecha); }
  const fechaJ = new Map(d.jornadas.map((j) => [j.id, j.fecha]));
  for (const p of d.pasadas) { const o = x(p.animalId); if (o) o.ultimaVez = mayor(o.ultimaVez, fechaJ.get(p.jornadaId)); }
  const activos = new Set(d.animales.filter((a) => a.estado === 'Activo').map((a) => a.id));
  for (const c of candidatasDe(d, (id) => activos.has(id))) x(c.animalId)?.alertas.push(ALERTA_DESCARTE);
  return m;
}

export function contextoPregunta(d: Pick<Datos, 'animales' | 'productos' | 'sanidad' | 'hoy'>): ContextoPregunta {
  return {
    hoy: d.hoy,
    lotes: [...new Set(d.animales.map((a) => a.lote).filter(Boolean))],
    productos: [...new Set([...d.productos.map((p) => p.nombre), ...d.sanidad.map((e) => e.producto)].filter(Boolean))],
  };
}

export interface Respuesta {
  interp: Interpretacion;
  lista: Animal[];
  /** Para «¿cuántas tropas?»: tropa y animales activos, de la más grande a la más chica. */
  tropas: [string, number][];
}

export function responderPregunta(d: DatosPregunta, pregunta: string, extras = extrasDeAnimales(d)): Respuesta {
  const interp = interpretarPregunta(pregunta, contextoPregunta(d));
  if (!interp.ok) return { interp, lista: [], tropas: [] };
  if (interp.tipo === 'tropas') {
    const c = new Map<string, number>();
    for (const a of d.animales) if (a.estado === 'Activo') c.set(a.lote || 'Sin tropa', (c.get(a.lote || 'Sin tropa') ?? 0) + 1);
    return { interp, lista: [], tropas: [...c].sort((x, y) => y[1] - x[1]) };
  }
  const sin: ExtraPregunta = { ultimaVez: null, productos: [], alertas: [] };
  const lista = d.animales
    .filter((a) => cumplePregunta(a, interp.filtro, extras.get(a.id) ?? sin))
    .sort((x, y) => x.lote.localeCompare(y.lote, 'es') || x.identificacion.localeCompare(y.identificacion, 'es', { numeric: true }));
  return { interp, lista, tropas: [] };
}
