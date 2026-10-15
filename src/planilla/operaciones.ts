// Cambios pendientes de una planilla (antes de «Guardar»): funciones puras, sin React, para probarlas en Node.
// Nada toca la base hasta guardar; lo que no se pudo interpretar queda marcado y no se guarda.

export interface Escritura<F> {
  cambio?: Partial<F>;
  error?: string;
  aviso?: string;
}

export interface Revision {
  error?: string;
  aviso?: string;
}

export interface ColumnaPlanilla<F> {
  clave: string;
  titulo: string;
  ancho: number;
  ayuda?: string;
  texto: (f: F) => string;
  /** Sin escribir, la columna es solo de lectura. */
  escribir?: (texto: string, f: F) => Escritura<F>;
  revisar?: (f: F) => Revision | null;
  orden?: (f: F) => string;
  opciones?: string[];
  /** ¿El texto es el título de esta columna en Excel? (para no pegar la fila de títulos como dato) */
  esTitulo?: (texto: string) => boolean;
  /** Texto gris de sugerencia cuando la celda está vacía. */
  sugerencia?: (f: F) => string;
  /** Muestra en negrita los últimos N caracteres (los últimos 4 del chip). */
  resaltarFinal?: number;
}

export interface Edicion<F> {
  cambios: Map<string, Partial<F>>;
  nuevos: F[];
  anulados: Set<string>;
  /** id → clave → texto que no se pudo interpretar */
  invalidos: Map<string, Map<string, string>>;
}

export interface Operacion {
  id: string;
  clave: string;
  texto: string;
}

export interface ResumenEscritura {
  celdas: number;
  cambiaron: number;
  errores: number;
  avisos: Map<string, number>;
}

export const edicionVacia = <F>(): Edicion<F> => ({ cambios: new Map(), nuevos: [], anulados: new Set(), invalidos: new Map() });

export function igual(a: unknown, b: unknown): boolean {
  if (Array.isArray(a) || Array.isArray(b)) return JSON.stringify(a ?? []) === JSON.stringify(b ?? []);
  return (a ?? '') === (b ?? '');
}

export function hayPendientes<F>(ed: Edicion<F>): boolean {
  return ed.cambios.size > 0 || ed.nuevos.length > 0 || ed.anulados.size > 0 || ed.invalidos.size > 0;
}

export function efectiva<F extends { id: string }>(f: F, ed: Edicion<F>): F {
  const c = ed.cambios.get(f.id);
  return c ? { ...f, ...c } : f;
}

/**
 * Aplica textos escritos o pegados. Cada texto pasa por la columna (escribir), que lo interpreta;
 * lo que no se entiende queda como inválido en esa celda.
 */
export function aplicarTextos<F extends { id: string }>(
  ed: Edicion<F>, base: Map<string, F>, columnas: ColumnaPlanilla<F>[], ops: Operacion[], nuevas: F[],
): { ed: Edicion<F>; resumen: ResumenEscritura } {
  const cambios = new Map(ed.cambios);
  const nuevos = [...ed.nuevos, ...nuevas];
  const posNuevo = new Map(nuevos.map((f, i) => [f.id, i]));
  const invalidos = new Map(ed.invalidos);
  const col = new Map(columnas.map((c) => [c.clave, c]));
  const resumen: ResumenEscritura = { celdas: 0, cambiaron: 0, errores: 0, avisos: new Map() };
  const actual = (id: string): F | undefined => {
    const i = posNuevo.get(id);
    if (i !== undefined) return nuevos[i];
    const b = base.get(id);
    return b ? { ...b, ...(cambios.get(id) ?? {}) } : undefined;
  };
  const quitarInvalido = (id: string, clave: string) => {
    const m = invalidos.get(id);
    if (!m || !m.has(clave)) return;
    const m2 = new Map(m);
    m2.delete(clave);
    if (m2.size) invalidos.set(id, m2);
    else invalidos.delete(id);
  };
  for (const op of ops) {
    const c = col.get(op.clave);
    const fila = actual(op.id);
    if (!c?.escribir || !fila) continue;
    resumen.celdas++;
    const r = c.escribir(op.texto, fila);
    if (r.error || !r.cambio) {
      const m = new Map(invalidos.get(op.id) ?? []);
      m.set(op.clave, op.texto);
      invalidos.set(op.id, m);
      resumen.errores++;
      continue;
    }
    quitarInvalido(op.id, op.clave);
    if (r.aviso) resumen.avisos.set(r.aviso, (resumen.avisos.get(r.aviso) ?? 0) + 1);
    const cambioReal = Object.entries(r.cambio).some(([k, v]) => !igual((fila as Record<string, unknown>)[k], v));
    if (cambioReal) resumen.cambiaron++;
    const i = posNuevo.get(op.id);
    if (i !== undefined) {
      nuevos[i] = { ...nuevos[i], ...r.cambio };
      continue;
    }
    const b = base.get(op.id)!;
    const junto: Record<string, unknown> = { ...(cambios.get(op.id) ?? {}), ...r.cambio };
    for (const k of Object.keys(junto)) if (igual((b as Record<string, unknown>)[k], junto[k])) delete junto[k];
    if (Object.keys(junto).length) cambios.set(op.id, junto as Partial<F>);
    else cambios.delete(op.id);
  }
  return { ed: { cambios, nuevos, anulados: ed.anulados, invalidos }, resumen };
}

export function anularFilas<F extends { id: string }>(ed: Edicion<F>, ids: string[]): Edicion<F> {
  const quitar = new Set(ids);
  const nuevos = ed.nuevos.filter((f) => !quitar.has(f.id));
  const nuevosIds = new Set(ed.nuevos.map((f) => f.id));
  const anulados = new Set(ed.anulados);
  const invalidos = new Map(ed.invalidos);
  for (const id of ids) {
    if (nuevosIds.has(id)) invalidos.delete(id);
    else anulados.add(id);
  }
  return { ...ed, nuevos, anulados, invalidos };
}

export function recuperarFilas<F>(ed: Edicion<F>, ids: string[]): Edicion<F> {
  const anulados = new Set(ed.anulados);
  for (const id of ids) anulados.delete(id);
  return { ...ed, anulados };
}

