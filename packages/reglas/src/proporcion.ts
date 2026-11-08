// Proporción racial Girolando (pedido del dueño del 08/11/2026): con la parte Holando del toro y la de la vaca se
// calcula la que van a tener sus hijos (el promedio de las dos). Se escribe como fracción de Holando: 1/2, 5/8, 3/4…
// (la otra parte es Gyr). Un Holstein puro es 1 y un Gyr puro es 0; un Girolando «PO» o «PC» (puro sintético) es 5/8.

/** Fracciones que se ofrecen en el catálogo de toros (parte Holando). */
export const PROPORCIONES_GIROLANDO = ['1/4', '3/8', '1/2', '5/8', '3/4', '7/8', '15/16', '31/32'];

/** Lee una proporción: «5/8», «0,625», «62,5 %», «PO» (Girolando puro sintético = 5/8). null si no se entiende. */
export function leerProporcion(txt: string | null | undefined): number | null {
  const x = (txt ?? '').trim().toUpperCase().replace(/\s+/g, '').replace(/HOL(ANDO|STEIN)?$/, '');
  if (!x) return null;
  if (x === 'PO' || x === 'PC' || x === 'PS' || x === 'PURO') return 5 / 8;
  const f = /^(\d+)\/(\d+)$/.exec(x);
  if (f) { const n = Number(f[1]), d = Number(f[2]); return d > 0 && n <= d ? n / d : null; }
  const p = /^(\d+(?:[.,]\d+)?)%$/.exec(x);
  if (p) { const v = Number(p[1].replace(',', '.')) / 100; return v >= 0 && v <= 1 ? v : null; }
  const d = /^(0(?:[.,]\d+)?|1(?:[.,]0+)?)$/.exec(x);
  return d ? Number(d[1].replace(',', '.')) : null;
}

/** Parte Holando de un animal o un toro por su raza y su grado (null = no se sabe). */
export function proporcionHolando(raza: string, grado = ''): number | null {
  const r = raza.trim().toUpperCase();
  if (/HOLST|HOLAND/.test(r) && !/CRIOLL/.test(r)) return 1;
  if (/^GYR$|^GIR$/.test(r)) return 0;
  if (/GIROLAND/.test(r) && !/CRIOLL/.test(r)) return leerProporcion(grado);
  return null;
}

/** La fracción más simple (denominador hasta 64): 0,625 → «5/8». */
export function fraccion(v: number): string {
  if (v <= 0) return '0';
  if (v >= 1) return '1';
  for (let d = 2; d <= 64; d *= 2) {
    const n = Math.round(v * d);
    if (Math.abs(n / d - v) < 1e-6) return `${n}/${d}`;
  }
  return `${Math.round(v * 1000) / 10} %`.replace('.', ',');
}

/** «5/8 Holando · 3/8 Gyr»; los puros: «Holstein puro» o «Gyr puro». */
export function textoProporcion(v: number | null): string {
  if (v === null) return '';
  if (v >= 1) return 'Holstein puro';
  if (v <= 0) return 'Gyr puro';
  return `${fraccion(v)} Holando · ${fraccion(1 - v)} Gyr`;
}

/** Los hijos: el promedio de la parte Holando del toro y de la vaca. */
export function proporcionCria(toro: number | null, madre: number | null): number | null {
  return toro === null || madre === null ? null : (toro + madre) / 2;
}

/** Lo que tiene que ver el dueño de la proporción esperada de una cría (o por qué no se puede calcular). */
export function proporcionEsperada(toro: { raza: string; proporcion: string } | null, madre: { raza: string; grado: string } | null):
  { valor: number | null; texto: string; falta: string } {
  const pt = toro ? (/GIROLAND/i.test(toro.raza) ? leerProporcion(toro.proporcion) : proporcionHolando(toro.raza)) : null;
  const pm = madre ? proporcionHolando(madre.raza, madre.grado) : null;
  const v = proporcionCria(pt, pm);
  if (v !== null) return { valor: v, texto: textoProporcion(v), falta: '' };
  const falta = !toro ? 'falta el toro'
    : pt === null ? (/GIROLAND/i.test(toro.raza) ? 'falta la proporción del toro' : 'falta la raza del toro')
    : !madre ? 'falta la madre'
    : 'falta el grado de la madre';
  return { valor: null, texto: '', falta };
}
