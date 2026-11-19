// Reconocimiento de columnas por su título. La app ya no supone que cada dato está en una columna fija:
// busca el título (EID, RAZA, GENERO…) en la fila de títulos y muestra el resultado para revisarlo.
import type { Celda, Hoja } from './texto.ts';
import { esFechaCelda, fmt, s } from './texto.ts';

/** Título normalizado: mayúsculas, sin tildes ni signos (°, ., /, saltos de línea) y con espacios simples. */
export function normTitulo(v: Celda): string {
  return s(v)
    .toUpperCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[°ºª.]/g, '')
    .replace(/[^A-Z0-9Ñ]+/g, ' ')
    .trim();
}

/** 0 → A, 25 → Z, 26 → AA. */
export function letraColumna(i: number): string {
  let n = i + 1;
  let r = '';
  while (n > 0) {
    const m = (n - 1) % 26;
    r = String.fromCharCode(65 + m) + r;
    n = Math.floor((n - 1) / 26);
  }
  return r;
}

export interface DefCampo<K extends string = string> {
  campo: K;
  /** Nombre del campo en la app. */
  nombre: string;
  obligatorio?: boolean;
  /** ¿Este título (normalizado) corresponde al campo? */
  reconoce: (t: string) => boolean;
  /** Columna donde estaba en la base del 13/10/2026 (solo para las pruebas). */
  fijo: number | null;
}

// Iguales también si el título viene sin espacios («ESTADOREPRODUCTIVO» = «ESTADO REPRODUCTIVO»).
const sinEsp = (t: string) => t.replace(/ /g, '');
const eq = (...xs: string[]) => (t: string) => xs.includes(t) || xs.some((x) => x.includes(' ') && sinEsp(x) === sinEsp(t));
const palabra = (t: string, w: string) => new RegExp(`(^| )${w}( |$)`).test(t);
const esTernero = (t: string) => /^(N |NUM |NUMERO |NRO )?(DE )?TERNERO( N| NUM| NUMERO| NRO)?$/.test(t);

export type CampoInventario =
  | 'num' | 'eid' | 'lid' | 'ternero' | 'rgn' | 'rgd' | 'la' | 'areteA' | 'raza' | 'nacimiento' | 'categoria' | 'lote'
  | 'madreEid' | 'madreLid' | 'donante' | 'padre' | 'estado' | 'sexo' | 'nota' | 'fpp' | 'servicio' | 'repro' | 'pesoNac' | 'carimbo';

export const CAMPOS_INVENTARIO: DefCampo<CampoInventario>[] = [
  { campo: 'num', nombre: 'N.º de orden', reconoce: eq('NUM', 'N', 'NRO', 'NUMERO'), fijo: 0 },
  { campo: 'eid', nombre: 'Chip (EID)', obligatorio: true, reconoce: eq('EID', 'CHIP', 'EID CHIP'), fijo: 1 },
  { campo: 'lid', nombre: 'Lomo (LID)', obligatorio: true, reconoce: eq('LID', 'LOMO', 'LID LOMO', 'NUMERO DE LOMO'), fijo: 2 },
  { campo: 'ternero', nombre: 'N.º de ternero', obligatorio: true, reconoce: esTernero, fijo: 3 },
  { campo: 'rgn', nombre: 'RGN', obligatorio: true, reconoce: eq('RGN'), fijo: 4 },
  { campo: 'rgd', nombre: 'RGD', obligatorio: true, reconoce: eq('RGD'), fijo: 5 },
  { campo: 'la', nombre: 'Registro L.A.', obligatorio: true, reconoce: (t) => /^(REGISTRO |REG )?(LA|L A)$/.test(t), fijo: 6 },
  {
    campo: 'areteA', nombre: 'Arete ASOCEBÚ',
    reconoce: (t) => palabra(t, 'ARETE') && (t.includes('ASOCEBU') || palabra(t, 'A')), fijo: null,
  },
  { campo: 'raza', nombre: 'Raza', obligatorio: true, reconoce: eq('RAZA'), fijo: 7 },
  { campo: 'nacimiento', nombre: 'Fecha de nacimiento', reconoce: (t) => /^(FECHA (DE )?)?NAC(IMIENTO)?$/.test(t), fijo: 8 },
  { campo: 'carimbo', nombre: 'Carimbo (año de nacimiento)', reconoce: (t) => palabra(t, 'CARIMBO'), fijo: null },
  { campo: 'pesoNac', nombre: 'Peso al nacimiento', reconoce: (t) => palabra(t, 'PESO') && t.includes('NAC'), fijo: null },
  { campo: 'categoria', nombre: 'Categoría', obligatorio: true, reconoce: eq('CATEGORIA'), fijo: 12 },
  { campo: 'lote', nombre: 'Lote', obligatorio: true, reconoce: (t) => palabra(t, 'LOTE') || t === 'GRUPO' || t === 'TROPA', fijo: 13 },
  { campo: 'madreEid', nombre: 'Madre (chip)', reconoce: (t) => palabra(t, 'MADRE') && palabra(t, 'EID') && !t.includes('DONANTE'), fijo: 14 },
  {
    campo: 'madreLid', nombre: 'Madre (lomo)',
    reconoce: (t) => palabra(t, 'MADRE') && (palabra(t, 'LID') || palabra(t, 'LOMO')) && !t.includes('DONANTE'), fijo: 15,
  },
  { campo: 'donante', nombre: 'Madre donante', reconoce: eq('MADRE DONANTE', 'DONANTE'), fijo: 16 },
  { campo: 'padre', nombre: 'Padre', reconoce: eq('PADRE', 'TORO PADRE'), fijo: 17 },
  { campo: 'estado', nombre: 'Estado', obligatorio: true, reconoce: eq('ESTADO'), fijo: 18 },
  { campo: 'sexo', nombre: 'Sexo', obligatorio: true, reconoce: eq('GENERO', 'SEXO'), fijo: 19 },
  { campo: 'nota', nombre: 'Nota', reconoce: eq('NOTA', 'NOTAS'), fijo: 20 },
  {
    campo: 'fpp', nombre: 'Parto probable',
    reconoce: (t) => t === 'FPP' || (palabra(t, 'PARTO') && (t.includes('PROB') || t.startsWith('FECHA'))), fijo: 21,
  },
  { campo: 'servicio', nombre: 'Fecha de servicio', reconoce: (t) => /^(FECHA (DE )?)?SERVICIO$/.test(t), fijo: 22 },
  { campo: 'repro', nombre: 'Estado reproductivo', reconoce: eq('ESTADO REPRODUCTIVO', 'ESTADO REPROD'), fijo: 23 },
];

export type CampoBaja = 'eid' | 'lid' | 'rg' | 'ternero' | 'raza' | 'categoria' | 'lote' | 'tipo' | 'causa' | 'fecha';
export const CAMPOS_BAJAS: DefCampo<CampoBaja>[] = [
  { campo: 'eid', nombre: 'Chip (EID)', reconoce: eq('EID', 'CHIP'), fijo: 1 },
  { campo: 'lid', nombre: 'Lomo (LID)', reconoce: eq('LID', 'LOMO'), fijo: 2 },
  { campo: 'rg', nombre: 'Registro', reconoce: (t) => palabra(t, 'RGN') || palabra(t, 'RGD') || t === 'RG' || t === 'REGISTRO', fijo: 3 },
  { campo: 'ternero', nombre: 'N.º de ternero', reconoce: esTernero, fijo: 4 },
  { campo: 'raza', nombre: 'Raza', reconoce: eq('RAZA'), fijo: 5 },
  { campo: 'categoria', nombre: 'Categoría', reconoce: eq('CATEGORIA'), fijo: 6 },
  { campo: 'lote', nombre: 'Lote', reconoce: (t) => palabra(t, 'LOTE') || t === 'GRUPO' || t === 'TROPA', fijo: 7 },
  {
    campo: 'tipo', nombre: 'Muerte, venta o descarte',
    reconoce: (t) => (palabra(t, 'MUERTE') && palabra(t, 'VENTA') && !t.startsWith('FECHA') && !t.startsWith('CAUSA')) || t === 'TIPO' || t === 'TIPO DE BAJA',
    fijo: 8,
  },
  { campo: 'causa', nombre: 'Causa', reconoce: (t) => t.startsWith('CAUSA'), fijo: 9 },
  { campo: 'fecha', nombre: 'Fecha', reconoce: (t) => t.startsWith('FECHA'), fijo: 10 },
];

export type CampoAsocebu =
  | 'ternero' | 'estadoRegistro' | 'registro' | 'ubicacion' | 'sexo' | 'tatuaje' | 'nacimiento' | 'padre' | 'receptora'
  | 'madre' | 'rgnMadre' | 'fiv' | 'evaluacion' | 'proporcion' | 'adn' | 'arete' | 'fechaRegistro';

/** Columnas del registro de terneros de ASOCEBÚ. `fijo` depende de la hoja (GYR tiene el registro en D). */
export function camposAsocebu(hoja: string): DefCampo<CampoAsocebu>[] {
  const gir = hoja === 'GIROLANDO';
  const gyr = hoja === 'GYR';
  return [
    { campo: 'ternero', nombre: 'N.º de ternero', reconoce: esTernero, fijo: 0 },
    { campo: 'estadoRegistro', nombre: 'Estado del registro', reconoce: (t) => /^(ESTADO|CHECK) DE REGISTRO$/.test(t), fijo: 1 },
    { campo: 'registro', nombre: 'Registro', reconoce: (t) => /^N (REI|REIL|REILY|REIG|REGISTRO)$/.test(t), fijo: gyr ? 3 : 2 },
    { campo: 'ubicacion', nombre: 'Ubicación', reconoce: eq('UBICACION'), fijo: 4 },
    { campo: 'sexo', nombre: 'Sexo', reconoce: eq('SEXO', 'GENERO'), fijo: 6 },
    { campo: 'tatuaje', nombre: 'Tatuaje', reconoce: eq('TATUAJE'), fijo: 7 },
    { campo: 'nacimiento', nombre: 'Nacimiento', reconoce: (t) => /^(FECHA (DE )?)?NAC(IMIENTO)?$/.test(t), fijo: 8 },
    { campo: 'padre', nombre: 'Padre', reconoce: eq('PADRE'), fijo: 9 },
    { campo: 'receptora', nombre: 'Receptora', reconoce: eq('RECEPTORA'), fijo: gir ? 11 : 10 },
    { campo: 'madre', nombre: 'Madre', reconoce: (t) => t === 'MADRE' || t === 'RGN MADRE DONANTE', fijo: gir ? 12 : 11 },
    { campo: 'rgnMadre', nombre: 'RGN de la madre', reconoce: eq('RGN MADRE'), fijo: gir ? null : 12 },
    { campo: 'fiv', nombre: 'FIV', reconoce: (t) => /^FIV( N| NO| NUM)?$/.test(t), fijo: 13 },
    { campo: 'evaluacion', nombre: 'Evaluación', reconoce: (t) => t.startsWith('EVALUACION'), fijo: 14 },
    { campo: 'proporcion', nombre: 'Proporción racial', reconoce: (t) => t.startsWith('PROPORCION'), fijo: 15 },
    { campo: 'adn', nombre: 'Muestra de ADN', reconoce: (t) => palabra(t, 'ADN'), fijo: 16 },
    { campo: 'arete', nombre: 'Arete ASOCEBÚ', reconoce: (t) => palabra(t, 'ARETE'), fijo: gir ? 17 : null },
    { campo: 'fechaRegistro', nombre: 'Fecha de registro', reconoce: (t) => t === 'FECHA DE REGISTRO' || t === 'FECHA REGISTRO', fijo: gir ? 18 : 17 },
  ];
}

export type Mapa<K extends string> = Record<K, number | null>;

/**
 * Busca cada campo por el título de su columna (de izquierda a derecha, cada columna una sola vez).
 * Si un título no aparece, el campo queda sin columna (null): nunca se adivina por posición.
 */
export function detectarColumnas<K extends string>(titulos: Celda[], campos: DefCampo<K>[]): Mapa<K> {
  const norm = titulos.map(normTitulo);
  const usadas = new Set<number>();
  const mapa = {} as Mapa<K>;
  for (const c of campos) {
    let idx: number | null = null;
    for (let i = 0; i < norm.length; i++) {
      if (!usadas.has(i) && norm[i] && c.reconoce(norm[i])) {
        idx = i;
        break;
      }
    }
    if (idx !== null) usadas.add(idx);
    mapa[c.campo] = idx;
  }
  return mapa;
}

/** Fila de títulos: la primera (de las 10 primeras) que tenga EID y RAZA; si no, la segunda fila. */
export function filaDeTitulos(hoja: Hoja): number {
  for (let i = 0; i < Math.min(10, hoja.length); i++) {
    const n = (hoja[i] ?? []).map(normTitulo);
    if (n.includes('EID') && n.includes('RAZA')) return i;
  }
  return 1;
}

export interface ColumnaDetectada {
  campo: string;
  nombre: string;
  obligatorio: boolean;
  indice: number | null;
  letra: string;
  tituloExcel: string;
  ejemplos: string[];
}

function textoEjemplo(v: Celda): string {
  if (esFechaCelda(v)) return fmt(v.f);
  return s(v);
}

/** Para la pantalla de revisión: cada campo con su columna y algunos valores de ejemplo. */
export function describirColumnas<K extends string>(
  hoja: Hoja, filaTitulos: number, campos: DefCampo<K>[], mapa: Mapa<K>,
): ColumnaDetectada[] {
  const H = hoja[filaTitulos] ?? [];
  return campos.map((c) => {
    const i = mapa[c.campo];
    const ejemplos: string[] = [];
    if (i !== null) {
      const vistos = new Set<string>();
      for (let k = filaTitulos + 1; k < hoja.length && ejemplos.length < 4; k++) {
        const t = textoEjemplo((hoja[k] ?? [])[i]);
        if (t && !vistos.has(t)) {
          vistos.add(t);
          ejemplos.push(t);
        }
      }
    }
    return {
      campo: c.campo, nombre: c.nombre, obligatorio: Boolean(c.obligatorio), indice: i,
      letra: i === null ? '' : letraColumna(i), tituloExcel: i === null ? '' : s(H[i]).replace(/\s+/g, ' '), ejemplos,
    };
  });
}

/** Columnas de toros: el padre y los trabajos cuyo título empieza con INSEMINACIÓN o TORO. */
export function columnasToro(titulos: Celda[], padre: number | null, desde: number): number[] {
  const r: number[] = [];
  if (padre !== null) r.push(padre);
  for (let i = desde; i < titulos.length; i++) {
    const t = normTitulo(titulos[i]).replace(/ /g, '');
    if (i !== padre && (t.startsWith('INSEMINACION') || t.startsWith('TORO'))) r.push(i);
  }
  return r;
}
