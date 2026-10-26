// Tipos básicos y normalizadores compartidos por el importador, la búsqueda y las alertas.
// Todo es TypeScript puro: corre igual en la app y en las pruebas de Node.

/** Una fecha leída de Excel: solo el día, en formato aaaa-mm-dd. */
export type FechaCelda = { f: string };
/** Valor de una celda tal como lo entrega leerExcel. */
export type Celda = string | number | boolean | null | undefined | FechaCelda;
/** Hoja completa: filas y columnas en posición absoluta desde A1. */
export type Hoja = Celda[][];
/** Libro: hojas por nombre. */
export type Libro = Record<string, Hoja>;
/** Fecha interna: aaaa-mm-dd (se muestra como dd/mm/aaaa). */
export type Fecha = string;

export function esFechaCelda(v: Celda): v is FechaCelda {
  return typeof v === 'object' && v !== null && typeof (v as FechaCelda).f === 'string';
}

/** Celda vacía: nada o texto vacío. */
export function vacia(v: Celda): boolean {
  return v === null || v === undefined || v === '';
}

/** Texto de una celda. Regla del 13/10/2026: donde diga HOLANDO se usa Holstein. */
export function s(v: Celda): string {
  if (v === null || v === undefined) return '';
  let x: string;
  if (typeof v === 'number') x = String(v);
  else if (typeof v === 'boolean') x = v ? 'True' : 'False';
  else if (esFechaCelda(v)) x = v.f + ' 00:00:00';
  else x = String(v);
  x = x.trim();
  return x.replace(/\bholand[oa]\b/gi, (m) => (m === m.toUpperCase() ? 'HOLSTEIN' : 'Holstein'));
}

/** Chip: sin espacios. */
export function eidNorm(v: Celda): string {
  return s(v).replace(/\s/g, '');
}

/** Lomo (LID): en mayúsculas; 0 y 0-000 cuentan como vacío. */
export function lomoNorm(v: Celda): string {
  const x = s(v).toUpperCase();
  return x === '' || x === '0' || x === '0-000' ? '' : x;
}

/** Número de ternero: sin «T-» ni ceros a la izquierda. */
export function numNorm(v: Celda): string {
  const x = s(v).toUpperCase().replaceAll('T-', '');
  if (/^\d+$/.test(x)) return String(BigInt(x));
  return x;
}

/** Registro: ABC-045 = ABC-0045 = abc 45. */
export function regNorm(v: Celda): string {
  const x = s(v).toUpperCase().replace(/\s/g, '');
  const m = /^([A-Z]+)-?0*(\d+)$/.exec(x);
  return m ? `${m[1]}-${m[2]}` : x;
}

/** Arete de ASOCEBÚ: 1234-A, 1234A. */
export function esAreteA(v: string): boolean {
  return /^\d+-?A$/.test(v);
}

// ---------------------------------------------------------------- fechas

const pad = (n: number, w = 2) => String(n).padStart(w, '0');

/** Construye una fecha válida o null (30/02 no existe). */
export function fechaDe(y: number, m: number, d: number): Fecha | null {
  if (!Number.isInteger(y) || !Number.isInteger(m) || !Number.isInteger(d)) return null;
  if (y < 1 || y > 9999 || m < 1 || m > 12 || d < 1) return null;
  const dt = new Date(Date.UTC(2000, 0, 1));
  dt.setUTCFullYear(y, m - 1, d);
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) return null;
  return `${pad(y, 4)}-${pad(m)}-${pad(d)}`;
}

export function partes(f: Fecha): [number, number, number] {
  const [y, m, d] = f.split('-').map(Number);
  return [y, m, d];
}

function aUTC(f: Fecha): Date {
  const [y, m, d] = partes(f);
  const dt = new Date(Date.UTC(2000, 0, 1));
  dt.setUTCFullYear(y, m - 1, d);
  return dt;
}

function deUTC(dt: Date): Fecha {
  return `${pad(dt.getUTCFullYear(), 4)}-${pad(dt.getUTCMonth() + 1)}-${pad(dt.getUTCDate())}`;
}

/** Días de a hasta b (b − a). */
export function diasEntre(a: Fecha, b: Fecha): number {
  return Math.round((aUTC(b).getTime() - aUTC(a).getTime()) / 86400000);
}

export function sumarDias(f: Fecha, n: number): Fecha {
  const dt = aUTC(f);
  dt.setUTCDate(dt.getUTCDate() + n);
  return deUTC(dt);
}

/** Fecha de una celda: fecha de Excel o texto dd/mm/aaaa (también dd-mm-aa). */
export function toDate(v: Celda): Fecha | null {
  if (esFechaCelda(v)) return v.f;
  const x = s(v);
  const m = /^(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})$/.exec(x);
  if (!m) return null;
  let y = Number(m[3]);
  if (y < 100) y += 2000;
  return fechaDe(y, Number(m[2]), Number(m[1]));
}

/** dd/mm/aaaa (vacío si no hay fecha). */
export function fmt(f: Fecha | null | undefined): string {
  if (!f) return '';
  const [y, m, d] = partes(f);
  return `${pad(d)}/${pad(m)}/${pad(y, 4)}`;
}

/** Fecha escrita en el título de una columna, por ejemplo «PESO 05/10/26». */
export function fechaDeTitulo(t: Celda): Fecha | null {
  const m = /(\d{1,2})\/(\d{1,2})\/(\d{2})(\d{0,2})/.exec(s(t));
  if (!m) return null;
  const y = m[4].length !== 2 ? Number(m[3]) + 2000 : Number(m[3] + m[4]);
  return fechaDe(y, Number(m[2]), Number(m[1]));
}

/** Hoy en la hora local del equipo, como aaaa-mm-dd. */
export function hoyLocal(): Fecha {
  const d = new Date();
  return `${pad(d.getFullYear(), 4)}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** Primera letra en mayúscula y el resto en minúscula (como capitalize de Python). */
export function capitalizar(w: string): string {
  if (!w) return w;
  return w[0].toUpperCase() + w.slice(1).toLowerCase();
}

/** Como title() de Python para una sola palabra o frase simple: «GIROLANDO» → «Girolando». */
export function titulo(w: string): string {
  return w.toLowerCase().replace(/(^|[^\p{L}])(\p{L})/gu, (_, a: string, b: string) => a + b.toUpperCase());
}

/** Primera letra en mayúscula (oración, frase o palabra suelta): «nueva» → «Nueva», «¿cuántas?» → «¿Cuántas?».
 *  No toca lo que empieza con número o símbolo («6 vacas», «…0636», «REI-41»). */
export function mayusculaInicial(t: string): string {
  const m = /^([\s¿¡("«'“]*)(\p{Ll})/u.exec(t);
  return m ? m[1] + m[2].toLocaleUpperCase('es') + t.slice(m[0].length) : t;
}

/** Cada fragmento separado por « · » es una frase: «mañana 39,7 L · tarde 34,6 L» → «Mañana 39,7 L · Tarde 34,6 L». */
export function frases(t: string): string {
  return t.split(' · ').map(mayusculaInicial).join(' · ');
}
