// Excel de ANIMALES (v0.9.22: es el que el dueño le manda a su jefe). Hoja «Resumen» con el nombre de la cabaña, la fecha,
// la vista y los filtros, los números principales, animales por tropa (con un gráfico de barras), por categoría, por raza
// y por estado reproductivo. Hoja «Animales» con todas las columnas de la tabla: encabezado en color, chip congelado,
// filtros de Excel, filas alternadas, fechas como fechas y números como números (el chip y los registros quedan texto).
import { grupoRepro } from '../../packages/reglas/src/preguntas.ts';
import { fmt, frases } from '../../packages/reglas/src/texto.ts';
import type { Animal } from './tipos.ts';
import type { CeldaX, Estilo, GraficoBarras, HojaX } from './xlsxEstilo.ts';
import { libroConEstilo } from './xlsxEstilo.ts';

export const CABANA = 'Cabaña El Reino';

/** Columnas de ANIMALES que son fechas o números (las demás van como texto; el chip y los registros, siempre texto). */
const FECHAS = new Set(['nacimiento', 'fechaServicio', 'partoProbable', 'fechaIngreso', 'fechaPeso', 'fechaCC', 'servFecha', 'diagFecha', 'partoEsperado', 'ultParto', 'ultManga']);
const NUMEROS = new Set(['pesoNacimiento', 'carimbo', 'diasParto', 'diasAbierta', 'diasAlParto', 'ultPeso', 'ganancia', 'ultCC', 'partos', 'abortos', 'sinTernero', 'diasSinVenir']);

export interface ColumnaExcel { clave: string; titulo: string; ancho: number }
export interface OpcionesExcelAnimales {
  hoy: string;
  /** «Activos», «Dados de baja» o «Todos». */
  vista: string;
  /** Los filtros aplicados en palabras (vacío = sin filtros). */
  filtros: string;
  columnas: ColumnaExcel[];
  /** El texto de cada celda, como se ve en la tabla (mismo orden que `animales`). */
  filas: string[][];
  animales: Animal[];
}

/** «dd/mm/aaaa» → fecha de Excel; «452,5» → número; lo demás, texto. */
function celda(clave: string, t: string): CeldaX {
  const x = t.trim();
  if (!x) return null;
  if (FECHAS.has(clave)) {
    const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(x);
    if (m) return { t: 'n', v: (Date.UTC(+m[3], +m[2] - 1, +m[1]) - Date.UTC(1899, 11, 30)) / 86400000, z: 'dd/mm/yyyy' };
  }
  if (NUMEROS.has(clave) && /^-?\d+(,\d+)?$/.test(x)) return Number(x.replace(',', '.'));
  return x;
}

const contar = <T,>(l: T[], k: (x: T) => string) => {
  const m = new Map<string, number>();
  for (const x of l) { const v = k(x) || 'Sin dato'; m.set(v, (m.get(v) ?? 0) + 1); }
  return [...m.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'es'));
};
const pct = (n: number, d: number): CeldaX => (d ? { t: 'n', v: n / d, z: '0%' } : null);
/** Cantidad con punto de miles (1.748). */
const ent = (n: number): CeldaX => ({ t: 'n', v: n, z: '#,##0' });

export function excelAnimales(o: OpcionesExcelAnimales): Uint8Array {
  const n = o.animales.length;
  const titulo = `${CABANA} · Animales`;
  const generado = `Generado el ${fmt(o.hoy)} con Gestión Ganadera`;
  const lineaVista = `Vista: ${o.vista} · ${n.toLocaleString('es-BO')} ${n === 1 ? 'animal' : 'animales'}`;
  const lineaFiltros = o.filtros ? `Filtros: ${frases(o.filtros)}` : 'Sin filtros: todos los animales de la vista.';

  // ---------------------------------------------------------------- Resumen
  const R: CeldaX[][] = [];
  const E: (Estilo | undefined)[] = [];
  const fila = (f: CeldaX[], e?: Estilo) => { R.push(f); E.push(e); return R.length - 1; };
  fila([titulo], 'titulo');
  fila([generado], 'subtitulo');
  fila([lineaVista], 'subtitulo');
  fila([lineaFiltros], 'subtitulo');
  fila([]);
  const hembras = o.animales.filter((a) => a.sexo === 'Hembra').length;
  const machos = o.animales.filter((a) => a.sexo === 'Macho').length;
  const tropas = contar(o.animales, (a) => a.lote);
  const reproductivas = o.animales.filter((a) => grupoRepro(a) !== 'No aplica');
  const grupos = contar(reproductivas, (a) => grupoRepro(a));
  const prenadas = grupos.find(([g]) => g === 'Preñada')?.[1] ?? 0;
  fila(['Lo principal'], 'seccion');
  fila(['Animales en esta lista', ent(n)], 'clave');
  fila(['Hembras', ent(hembras), pct(hembras, n)], 'clave');
  fila(['Machos', ent(machos), pct(machos, n)], 'clave');
  fila(['Tropas', ent(tropas.length)], 'clave');
  if (reproductivas.length) fila(['Preñadas (de las hembras en edad reproductiva)', ent(prenadas), pct(prenadas, reproductivas.length)], 'clave');
  fila([]);

  // por tropa, con el gráfico a la derecha
  const inicioTropas = fila(['Animales por tropa'], 'seccion');
  fila(['Tropa', 'Animales', '%', 'Hembras', 'Machos'], 'encabezado');
  const primeraTropa = R.length;
  for (const [t, c] of tropas) {
    const l = o.animales.filter((a) => (a.lote || 'Sin dato') === t);
    fila([t, ent(c), pct(c, n), ent(l.filter((a) => a.sexo === 'Hembra').length), ent(l.filter((a) => a.sexo === 'Macho').length)]);
  }
  const ultimaTropa = R.length - 1;
  fila(['Total', ent(n), pct(n, n), ent(hembras), ent(machos)], 'total');
  fila([]);
  const graficos: GraficoBarras[] = [];
  if (tropas.length) {
    const alto = Math.max(16, Math.ceil(tropas.length * 1.6) + 4);
    graficos.push({
      titulo: 'Animales por tropa', serie: 'Animales', horizontal: true,
      categorias: { col: 0, desde: primeraTropa, hasta: ultimaTropa }, valores: { col: 1, desde: primeraTropa, hasta: ultimaTropa },
      desde: { col: 6, fila: inicioTropas }, hasta: { col: 15, fila: inicioTropas + alto },
    });
    // que la tabla de abajo no quede debajo del gráfico: se deja el lugar en blanco si hace falta
    while (R.length < inicioTropas + alto + 1) fila([]);
  }
  const tabla = (tituloSec: string, cabeza: string, l: [string, number][], total: number) => {
    fila([tituloSec], 'seccion');
    fila([cabeza, 'Animales', '%'], 'encabezado');
    for (const [k, c] of l) fila([frases(k), ent(c), pct(c, total)]);
    fila(['Total', ent(total), pct(total, total)], 'total');
    fila([]);
  };
  tabla('Por categoría', 'Categoría', contar(o.animales, (a) => a.categoria), n);
  tabla('Por raza', 'Raza', contar(o.animales, (a) => a.raza), n);
  if (reproductivas.length) tabla('Estado reproductivo (hembras en edad reproductiva)', 'Estado', grupos, reproductivas.length);
  fila(['Los números cuentan solo los animales de esta lista (la vista y los filtros de arriba). La hoja «Animales» tiene cada uno con todos sus datos.'], 'nota');

  const resumen: HojaX = {
    nombre: 'Resumen', filas: R, estilos: E, anchos: [46, 11, 9, 10, 10, 3], combinar: ['A1:E1'], graficos, apaisada: true, unaPaginaDeAncho: true,
  };

  // ---------------------------------------------------------------- Animales
  const A: CeldaX[][] = [
    [titulo],
    [`${lineaVista} · ${lineaFiltros} · ${generado}`],
    [],
    o.columnas.map((c) => c.titulo),
    ...o.filas.map((f) => f.map((t, i) => celda(o.columnas[i]?.clave ?? '', t))),
  ];
  const animales: HojaX = {
    nombre: 'Animales', filas: A, estilos: ['titulo', 'subtitulo'], encabezado: 3, congelarCols: 1, cebra: true, apaisada: true,
    anchos: o.columnas.map((c) => Math.max(8, Math.min(45, Math.round(c.ancho / 7)))),
  };
  return libroConEstilo([resumen, animales], titulo);
}

