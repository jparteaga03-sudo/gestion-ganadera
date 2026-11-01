// Escritor mínimo de Excel (.xlsx) con estilos y gráficos (v0.9.22). La versión comunitaria de SheetJS no escribe colores,
// bordes ni gráficos; este arma el OOXML a mano (hojas, estilos, textos compartidos, fila congelada, filtros, celdas
// combinadas y gráfico de barras de DrawingML) y lo comprime con el zip de SheetJS (XLSX.CFB, el mismo que usa para sus
// propios .xlsx). Sin dependencias nuevas. Las celdas son las mismas de exportar.ts (`Celda`): texto, número, null o un
// CellObject de SheetJS ({ t: 'n', v, z: 'dd/mm/yyyy' } para fechas, z '0%' para porcentajes, { t: 's', v } texto).
import * as XLSX from 'xlsx';

export type CeldaX = XLSX.CellObject | string | number | boolean | null | undefined;

/** Papel de una fila: define fuente, relleno y borde. */
export type Estilo = 'normal' | 'cebra' | 'encabezado' | 'titulo' | 'subtitulo' | 'seccion' | 'total' | 'nota' | 'clave';
const ESTILOS: Estilo[] = ['normal', 'cebra', 'encabezado', 'titulo', 'subtitulo', 'seccion', 'total', 'nota', 'clave'];
type Formato = 'general' | 'fecha' | 'pct' | 'entero' | 'decimal';
const FORMATOS: Formato[] = ['general', 'fecha', 'pct', 'entero', 'decimal'];

export interface GraficoBarras {
  titulo: string;
  /** Rango de las categorías y de los valores, en la misma hoja: columna (0 = A) y filas (0 = 1) desde–hasta. */
  categorias: { col: number; desde: number; hasta: number };
  valores: { col: number; desde: number; hasta: number };
  serie: string;
  /** Esquinas (columna, fila; 0 = A1) donde va el gráfico. */
  desde: { col: number; fila: number };
  hasta: { col: number; fila: number };
  /** Barras acostadas (mejor para nombres largos de tropas). */
  horizontal?: boolean;
  color?: string;
}

export interface HojaX {
  nombre: string;
  filas: CeldaX[][];
  /** Ancho de cada columna en caracteres. */
  anchos?: number[];
  /** Estilo de cada fila (sin estilo = normal). */
  estilos?: (Estilo | undefined)[];
  /** Fila de títulos de la tabla (0 = primera): se congela lo de arriba y lleva filtros de Excel hasta el final. */
  encabezado?: number;
  /** Columnas congeladas a la izquierda (con `encabezado`). */
  congelarCols?: number;
  /** Filas de datos alternadas en gris claro, debajo del encabezado. */
  cebra?: boolean;
  /** Celdas combinadas: «A1:F1». */
  combinar?: string[];
  /** Alto de filas en puntos (índice → alto). */
  altos?: Record<number, number>;
  graficos?: GraficoBarras[];
  /** Hoja apaisada al imprimir. */
  apaisada?: boolean;
  /** Al imprimir, todo el ancho en una página (para el resumen; no para tablas con muchas columnas). */
  unaPaginaDeAncho?: boolean;
}

// ---------------------------------------------------------------- utilidades
export function letraCol(i: number): string {
  let s = '';
  for (let n = i + 1; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s;
  return s;
}
const ref = (c: number, f: number) => letraCol(c) + (f + 1);
const absRef = (hoja: string, c: number, f1: number, f2: number) => `'${hoja.replace(/'/g, "''")}'!$${letraCol(c)}$${f1 + 1}:$${letraCol(c)}$${f2 + 1}`;
// caracteres que XML 1.0 no admite
// eslint-disable-next-line no-control-regex
const INVALIDOS = /[\u0000-\u0008\u000B\u000C\u000E-\u001F￾￿]/g;
export const esc = (t: string) => t.replace(INVALIDOS, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const nombreHoja = (n: string) => (n.replace(/[[\]:*?/\\]/g, '-').slice(0, 31) || 'Hoja');

function formatoDe(z: unknown): Formato {
  if (typeof z !== 'string') return 'general';
  if (/y{2}|d{2}\/m{2}/i.test(z)) return 'fecha';
  if (z.includes('%')) return 'pct';
  if (z === '0' || z === '#,##0') return 'entero';
  if (/0[.,]0/.test(z)) return 'decimal';
  return 'general';
}
const xf = (e: Estilo, f: Formato) => ESTILOS.indexOf(e) * FORMATOS.length + FORMATOS.indexOf(f);

// ---------------------------------------------------------------- estilos
const AZUL = '1F3A5F', AZUL_CLARO = 'DCE6F2', GRIS = 'F3F6F9', BORDE = 'C9D3DE';
function estilosXml(): string {
  // fuentes: 0 normal, 1 negrita blanca, 2 título, 3 subtítulo gris cursiva, 4 sección azul negrita, 5 negrita, 6 nota gris
  const fonts = [
    '<font><sz val="10"/><color rgb="FF1B2733"/><name val="Calibri"/><family val="2"/></font>',
    '<font><b/><sz val="10"/><color rgb="FFFFFFFF"/><name val="Calibri"/><family val="2"/></font>',
    `<font><b/><sz val="16"/><color rgb="FF${AZUL}"/><name val="Calibri"/><family val="2"/></font>`,
    '<font><i/><sz val="10"/><color rgb="FF5B6B7B"/><name val="Calibri"/><family val="2"/></font>',
    `<font><b/><sz val="12"/><color rgb="FF${AZUL}"/><name val="Calibri"/><family val="2"/></font>`,
    '<font><b/><sz val="10"/><color rgb="FF1B2733"/><name val="Calibri"/><family val="2"/></font>',
    '<font><sz val="9"/><color rgb="FF6B7785"/><name val="Calibri"/><family val="2"/></font>',
  ];
  const relleno = (c: string) => `<fill><patternFill patternType="solid"><fgColor rgb="FF${c}"/><bgColor indexed="64"/></patternFill></fill>`;
  // rellenos: 0 y 1 obligatorios, 2 azul, 3 gris cebra, 4 azul claro
  const fills = ['<fill><patternFill patternType="none"/></fill>', '<fill><patternFill patternType="gray125"/></fill>', relleno(AZUL), relleno(GRIS), relleno(AZUL_CLARO)];
  const lado = (n: string, s: string) => (s ? `<${n} style="${s}"><color rgb="FF${BORDE}"/></${n}>` : `<${n}/>`);
  const borde = (l: string, r: string, t: string, b: string) => `<border>${lado('left', l)}${lado('right', r)}${lado('top', t)}${lado('bottom', b)}<diagonal/></border>`;
  // bordes: 0 ninguno, 1 fino alrededor, 2 abajo grueso (sección), 3 arriba fino (total)
  const borders = [borde('', '', '', ''), borde('thin', 'thin', 'thin', 'thin'), borde('', '', '', 'medium'), borde('', '', 'thin', 'thin')];
  const numFmts = '<numFmts count="2"><numFmt numFmtId="164" formatCode="dd/mm/yyyy"/><numFmt numFmtId="165" formatCode="#,##0.0#"/></numFmts>';
  const idFmt: Record<Formato, number> = { general: 0, fecha: 164, pct: 9, entero: 3, decimal: 165 };
  const papel: Record<Estilo, { font: number; fill: number; border: number; alin?: string }> = {
    normal: { font: 0, fill: 0, border: 1, alin: '<alignment vertical="top"/>' },
    cebra: { font: 0, fill: 3, border: 1, alin: '<alignment vertical="top"/>' },
    encabezado: { font: 1, fill: 2, border: 1, alin: '<alignment horizontal="center" vertical="center" wrapText="1"/>' },
    titulo: { font: 2, fill: 0, border: 0, alin: '<alignment vertical="center"/>' },
    subtitulo: { font: 3, fill: 0, border: 0 },
    seccion: { font: 4, fill: 0, border: 2 },
    total: { font: 5, fill: 4, border: 3 },
    nota: { font: 6, fill: 0, border: 0, alin: '<alignment wrapText="0"/>' },
    clave: { font: 5, fill: 0, border: 1 },
  };
  const xfs: string[] = [];
  for (const e of ESTILOS) for (const f of FORMATOS) {
    const p = papel[e];
    xfs.push(`<xf numFmtId="${idFmt[f]}" fontId="${p.font}" fillId="${p.fill}" borderId="${p.border}" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1"${p.alin ? ' applyAlignment="1">' + p.alin + '</xf>' : '/>'}`);
  }
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">${numFmts}<fonts count="${fonts.length}">${fonts.join('')}</fonts><fills count="${fills.length}">${fills.join('')}</fills><borders count="${borders.length}">${borders.join('')}</borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="${xfs.length}">${xfs.join('')}</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;
}

// ---------------------------------------------------------------- hojas
interface Compartidos { lista: string[]; idx: Map<string, number>; usos: number }
function textoCompartido(sst: Compartidos, t: string): number {
  sst.usos++;
  let i = sst.idx.get(t);
  if (i === undefined) { i = sst.lista.length; sst.lista.push(t); sst.idx.set(t, i); }
  return i;
}

function celdaXml(c: CeldaX, col: number, fila: number, estilo: Estilo, sst: Compartidos, enTabla: boolean): string {
  if (c === null || c === undefined || c === '') {
    // en una tabla la celda vacía igual lleva su borde (si no, la grilla queda cortada)
    return !enTabla && (estilo === 'normal' || estilo === 'nota' || estilo === 'titulo' || estilo === 'subtitulo') ? '' : `<c r="${ref(col, fila)}" s="${xf(estilo, 'general')}"/>`;
  }
  const r = ref(col, fila);
  if (typeof c === 'string') return `<c r="${r}" s="${xf(estilo, 'general')}" t="s"><v>${textoCompartido(sst, c)}</v></c>`;
  if (typeof c === 'number') return Number.isFinite(c) ? `<c r="${r}" s="${xf(estilo, Number.isInteger(c) ? 'general' : 'decimal')}"><v>${c}</v></c>` : '';
  if (typeof c === 'boolean') return `<c r="${r}" s="${xf(estilo, 'general')}" t="b"><v>${c ? 1 : 0}</v></c>`;
  const o = c as XLSX.CellObject;
  if (o.v === undefined || o.v === null || o.v === '') return `<c r="${r}" s="${xf(estilo, 'general')}"/>`;
  if (o.t === 'n' && typeof o.v === 'number') return `<c r="${r}" s="${xf(estilo, formatoDe(o.z))}"><v>${o.v}</v></c>`;
  if (o.t === 'b') return `<c r="${r}" s="${xf(estilo, 'general')}" t="b"><v>${o.v ? 1 : 0}</v></c>`;
  return `<c r="${r}" s="${xf(estilo, 'general')}" t="s"><v>${textoCompartido(sst, String(o.v))}</v></c>`;
}

function hojaXml(h: HojaX, sst: Compartidos, conDibujo: boolean): string {
  const nCols = Math.max(1, h.anchos?.length ?? 0, ...h.filas.map((f) => f.length));
  const nFilas = Math.max(1, h.filas.length);
  const enc = h.encabezado;
  const partes: string[] = [];
  partes.push(`<sheetPr>${h.unaPaginaDeAncho ? '<pageSetUpPr fitToPage="1"/>' : ''}</sheetPr>`);
  partes.push(`<dimension ref="A1:${ref(nCols - 1, nFilas - 1)}"/>`);
  if (enc !== undefined) {
    const y = enc + 1, x = h.congelarCols ?? 0;
    const panel = x ? 'bottomRight' : 'bottomLeft';
    partes.push(`<sheetViews><sheetView workbookViewId="0" zoomScale="100"><pane${x ? ` xSplit="${x}"` : ''} ySplit="${y}" topLeftCell="${ref(x, y)}" activePane="${panel}" state="frozen"/><selection pane="${panel}" activeCell="${ref(x, y)}" sqref="${ref(x, y)}"/></sheetView></sheetViews>`);
  } else {
    partes.push('<sheetViews><sheetView workbookViewId="0"/></sheetViews>');
  }
  partes.push('<sheetFormatPr defaultRowHeight="15"/>');
  if (h.anchos?.length) partes.push(`<cols>${h.anchos.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${Math.max(3, Math.min(80, w)) + 0.7}" customWidth="1"/>`).join('')}</cols>`);
  const filas: string[] = [];
  h.filas.forEach((fila, i) => {
    let e: Estilo = h.estilos?.[i] ?? 'normal';
    if (e === 'normal' && h.cebra && enc !== undefined && i > enc && (i - enc) % 2 === 0) e = 'cebra';
    if (enc === i && !h.estilos?.[i]) e = 'encabezado';
    const enTabla = enc !== undefined && i > enc;
    const ancho = enTabla ? Math.max(fila.length, h.filas[enc!].length) : fila.length;
    const celdas = Array.from({ length: ancho }, (_, j) => celdaXml(fila[j], j, i, e, sst, enTabla)).join('');
    const alto = h.altos?.[i] ?? (e === 'titulo' ? 24 : e === 'encabezado' ? 30 : undefined);
    if (!celdas && alto === undefined) return;
    filas.push(`<row r="${i + 1}"${alto ? ` ht="${alto}" customHeight="1"` : ''}>${celdas}</row>`);
  });
  partes.push(`<sheetData>${filas.join('')}</sheetData>`);
  if (enc !== undefined && h.filas.length > enc + 1) {
    const ancho = h.filas[enc].length || nCols;
    partes.push(`<autoFilter ref="${ref(0, enc)}:${ref(ancho - 1, h.filas.length - 1)}"/>`);
  }
  if (h.combinar?.length) partes.push(`<mergeCells count="${h.combinar.length}">${h.combinar.map((m) => `<mergeCell ref="${m}"/>`).join('')}</mergeCells>`);
  partes.push('<pageMargins left="0.4" right="0.4" top="0.5" bottom="0.5" header="0.3" footer="0.3"/>');
  if (h.apaisada || h.unaPaginaDeAncho) partes.push(`<pageSetup orientation="${h.apaisada ? 'landscape' : 'portrait'}"${h.unaPaginaDeAncho ? ' fitToWidth="1" fitToHeight="0"' : ''}/>`);
  if (conDibujo) partes.push('<drawing r:id="rId1"/>');
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">${partes.join('')}</worksheet>`;
}

// ---------------------------------------------------------------- gráficos
const textoCelda = (c: CeldaX): string => {
  if (c === null || c === undefined) return '';
  if (typeof c === 'object') return String((c as XLSX.CellObject).v ?? '');
  return String(c);
};
const numeroCelda = (c: CeldaX): number => {
  const v = typeof c === 'object' && c !== null ? (c as XLSX.CellObject).v : c;
  return typeof v === 'number' ? v : Number(v) || 0;
};

function graficoXml(g: GraficoBarras, h: HojaX, nombre: string): string {
  const cats: string[] = [], vals: number[] = [];
  for (let f = g.categorias.desde; f <= g.categorias.hasta; f++) cats.push(textoCelda(h.filas[f]?.[g.categorias.col]));
  for (let f = g.valores.desde; f <= g.valores.hasta; f++) vals.push(numeroCelda(h.filas[f]?.[g.valores.col]));
  const color = g.color ?? '2F6DB5';
  const rich = (t: string, sz: number, b: boolean) => `<c:tx><c:rich><a:bodyPr/><a:lstStyle/><a:p><a:pPr><a:defRPr sz="${sz}" b="${b ? 1 : 0}"/></a:pPr><a:r><a:rPr lang="es-BO" sz="${sz}" b="${b ? 1 : 0}"><a:solidFill><a:srgbClr val="${AZUL}"/></a:solidFill></a:rPr><a:t>${esc(t)}</a:t></a:r></a:p></c:rich></c:tx>`;
  const txPr = (sz: number) => `<c:txPr><a:bodyPr/><a:lstStyle/><a:p><a:pPr><a:defRPr sz="${sz}"><a:solidFill><a:srgbClr val="333F4B"/></a:solidFill></a:defRPr></a:pPr><a:endParaRPr lang="es-BO"/></a:p></c:txPr>`;
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<c:chartSpace xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><c:roundedCorners val="0"/><c:chart><c:title>${rich(g.titulo, 1300, true)}<c:overlay val="0"/></c:title><c:autoTitleDeleted val="0"/><c:plotArea><c:layout/><c:barChart><c:barDir val="${g.horizontal ? 'bar' : 'col'}"/><c:grouping val="clustered"/><c:varyColors val="0"/><c:ser><c:idx val="0"/><c:order val="0"/><c:tx><c:v>${esc(g.serie)}</c:v></c:tx><c:spPr><a:solidFill><a:srgbClr val="${color}"/></a:solidFill></c:spPr><c:invertIfNegative val="0"/><c:dLbls><c:spPr><a:noFill/><a:ln><a:noFill/></a:ln></c:spPr>${txPr(900)}<c:showLegendKey val="0"/><c:showVal val="1"/><c:showCatName val="0"/><c:showSerName val="0"/><c:showPercent val="0"/><c:showBubbleSize val="0"/></c:dLbls><c:cat><c:strRef><c:f>${esc(absRef(nombre, g.categorias.col, g.categorias.desde, g.categorias.hasta))}</c:f><c:strCache><c:ptCount val="${cats.length}"/>${cats.map((t, i) => `<c:pt idx="${i}"><c:v>${esc(t)}</c:v></c:pt>`).join('')}</c:strCache></c:strRef></c:cat><c:val><c:numRef><c:f>${esc(absRef(nombre, g.valores.col, g.valores.desde, g.valores.hasta))}</c:f><c:numCache><c:formatCode>General</c:formatCode><c:ptCount val="${vals.length}"/>${vals.map((v, i) => `<c:pt idx="${i}"><c:v>${v}</c:v></c:pt>`).join('')}</c:numCache></c:numRef></c:val></c:ser><c:gapWidth val="60"/><c:axId val="5001"/><c:axId val="5002"/></c:barChart><c:catAx><c:axId val="5001"/><c:scaling><c:orientation val="${g.horizontal ? 'maxMin' : 'minMax'}"/></c:scaling><c:delete val="0"/><c:axPos val="${g.horizontal ? 'l' : 'b'}"/><c:numFmt formatCode="General" sourceLinked="0"/><c:majorTickMark val="none"/><c:minorTickMark val="none"/><c:tickLblPos val="nextTo"/><c:spPr><a:ln w="9525"><a:solidFill><a:srgbClr val="${BORDE}"/></a:solidFill></a:ln></c:spPr>${txPr(900)}<c:crossAx val="5002"/><c:crosses val="autoZero"/><c:auto val="1"/><c:lblAlgn val="ctr"/><c:lblOffset val="100"/><c:noMultiLvlLbl val="0"/></c:catAx><c:valAx><c:axId val="5002"/><c:scaling><c:orientation val="minMax"/></c:scaling><c:delete val="0"/><c:axPos val="${g.horizontal ? 'b' : 'l'}"/><c:majorGridlines><c:spPr><a:ln w="6350"><a:solidFill><a:srgbClr val="E3E8EE"/></a:solidFill></a:ln></c:spPr></c:majorGridlines><c:numFmt formatCode="General" sourceLinked="0"/><c:majorTickMark val="none"/><c:minorTickMark val="none"/><c:tickLblPos val="nextTo"/><c:spPr><a:ln><a:noFill/></a:ln></c:spPr>${txPr(900)}<c:crossAx val="5001"/><c:crosses val="${g.horizontal ? 'max' : 'autoZero'}"/><c:crossBetween val="between"/></c:valAx><c:spPr><a:noFill/></c:spPr></c:plotArea><c:plotVisOnly val="1"/><c:dispBlanksAs val="gap"/></c:chart><c:spPr><a:solidFill><a:srgbClr val="FFFFFF"/></a:solidFill><a:ln w="9525"><a:solidFill><a:srgbClr val="${BORDE}"/></a:solidFill></a:ln></c:spPr></c:chartSpace>`;
}

function dibujoXml(graficos: GraficoBarras[], primerId: number): string {
  const anclas = graficos.map((g, i) => `<xdr:twoCellAnchor editAs="oneCell"><xdr:from><xdr:col>${g.desde.col}</xdr:col><xdr:colOff>0</xdr:colOff><xdr:row>${g.desde.fila}</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:from><xdr:to><xdr:col>${g.hasta.col}</xdr:col><xdr:colOff>0</xdr:colOff><xdr:row>${g.hasta.fila}</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:to><xdr:graphicFrame macro=""><xdr:nvGraphicFramePr><xdr:cNvPr id="${i + 2}" name="Gráfico ${primerId + i}"/><xdr:cNvGraphicFramePr/></xdr:nvGraphicFramePr><xdr:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/></xdr:xfrm><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/chart"><c:chart xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart" r:id="rId${i + 1}"/></a:graphicData></a:graphic></xdr:graphicFrame><xdr:clientData/></xdr:twoCellAnchor>`);
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<xdr:wsDr xmlns:xdr="http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">${anclas.join('')}</xdr:wsDr>`;
}

// ---------------------------------------------------------------- libro
const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const rels = (l: [string, string, string][]) => `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${l.map(([id, tipo, destino]) => `<Relationship Id="${id}" Type="${tipo}" Target="${destino}"/>`).join('')}</Relationships>`;

/** Arma el .xlsx con todas las hojas. Devuelve los bytes listos para guardar. */
export function libroConEstilo(hojas: HojaX[], titulo = 'Gestión Ganadera'): Uint8Array {
  if (!hojas.length) throw new Error('El libro no tiene hojas');
  const usados = new Set<string>();
  const nombres = hojas.map((h) => {
    const base = nombreHoja(h.nombre);
    let n = base, k = 2;
    while (usados.has(n.toLowerCase())) n = `${base.slice(0, 28)} ${k++}`;
    usados.add(n.toLowerCase());
    return n;
  });
  const sst: Compartidos = { lista: [], idx: new Map(), usos: 0 };
  const archivos: [string, string][] = [];
  const tipos: string[] = [];
  let nGrafico = 0, nDibujo = 0;
  hojas.forEach((h, i) => {
    const graf = h.graficos ?? [];
    archivos.push([`xl/worksheets/sheet${i + 1}.xml`, hojaXml(h, sst, graf.length > 0)]);
    tipos.push(`<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`);
    if (!graf.length) return;
    nDibujo++;
    archivos.push([`xl/worksheets/_rels/sheet${i + 1}.xml.rels`, rels([['rId1', REL + '/drawing', `../drawings/drawing${nDibujo}.xml`]])]);
    archivos.push([`xl/drawings/drawing${nDibujo}.xml`, dibujoXml(graf, nGrafico + 1)]);
    tipos.push(`<Override PartName="/xl/drawings/drawing${nDibujo}.xml" ContentType="application/vnd.openxmlformats-officedocument.drawing+xml"/>`);
    const relsDibujo: [string, string, string][] = [];
    graf.forEach((g, k) => {
      nGrafico++;
      archivos.push([`xl/charts/chart${nGrafico}.xml`, graficoXml(g, h, nombres[i])]);
      tipos.push(`<Override PartName="/xl/charts/chart${nGrafico}.xml" ContentType="application/vnd.openxmlformats-officedocument.drawingml.chart+xml"/>`);
      relsDibujo.push([`rId${k + 1}`, REL + '/chart', `../charts/chart${nGrafico}.xml`]);
    });
    archivos.push([`xl/drawings/_rels/drawing${nDibujo}.xml.rels`, rels(relsDibujo)]);
  });
  // filtros de Excel: nombre oculto que Excel espera junto al autoFilter
  const nombresDef = hojas.map((h, i) => {
    if (h.encabezado === undefined || h.filas.length <= h.encabezado + 1) return '';
    const ancho = h.filas[h.encabezado].length || 1;
    const hoja = `'${esc(nombres[i].replace(/'/g, "''"))}'`;
    // filtros de Excel y, al imprimir, la fila de títulos repetida en cada página
    return `<definedName name="_xlnm._FilterDatabase" localSheetId="${i}" hidden="1">${hoja}!$A$${h.encabezado + 1}:$${letraCol(ancho - 1)}$${h.filas.length}</definedName>`
      + `<definedName name="_xlnm.Print_Titles" localSheetId="${i}">${hoja}!$${h.encabezado + 1}:$${h.encabezado + 1}</definedName>`;
  }).filter(Boolean);
  const libro = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><workbookPr date1904="0"/><bookViews><workbookView xWindow="0" yWindow="0" windowWidth="28800" windowHeight="16000" activeTab="0"/></bookViews><sheets>${nombres.map((n, i) => `<sheet name="${esc(n)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets>${nombresDef.length ? `<definedNames>${nombresDef.join('')}</definedNames>` : ''}<calcPr calcId="191029"/></workbook>`;
  const relsLibro = rels([
    ...hojas.map((_, i): [string, string, string] => [`rId${i + 1}`, REL + '/worksheet', `worksheets/sheet${i + 1}.xml`]),
    [`rId${hojas.length + 1}`, REL + '/styles', 'styles.xml'],
    [`rId${hojas.length + 2}`, REL + '/sharedStrings', 'sharedStrings.xml'],
  ]);
  const compartidos = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" count="${sst.usos}" uniqueCount="${sst.lista.length}">${sst.lista.map((t) => `<si><t xml:space="preserve">${esc(t)}</t></si>`).join('')}</sst>`;
  const ahora = new Date().toISOString().replace(/\.\d+Z$/, 'Z');
  const tiposXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>${tipos.join('')}<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/><Override PartName="/xl/sharedStrings.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sharedStrings+xml"/><Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/><Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/></Types>`;
  const todos: [string, string][] = [
    ['[Content_Types].xml', tiposXml],
    ['_rels/.rels', rels([['rId1', REL + '/officeDocument', 'xl/workbook.xml'], ['rId2', 'http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties', 'docProps/core.xml'], ['rId3', REL + '/extended-properties', 'docProps/app.xml']])],
    ['docProps/core.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>${esc(titulo)}</dc:title><dc:creator>Gestión Ganadera</dc:creator><dcterms:created xsi:type="dcterms:W3CDTF">${ahora}</dcterms:created><dcterms:modified xsi:type="dcterms:W3CDTF">${ahora}</dcterms:modified></cp:coreProperties>`],
    ['docProps/app.xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties"><Application>Gestión Ganadera</Application></Properties>'],
    ['xl/workbook.xml', libro],
    ['xl/_rels/workbook.xml.rels', relsLibro],
    ['xl/styles.xml', estilosXml()],
    ['xl/sharedStrings.xml', compartidos],
    ...archivos,
  ];
  return comprimir(todos);
}

/** Zip con deflate, con el mismo zip de SheetJS que arma sus .xlsx. */
function comprimir(archivos: [string, string][]): Uint8Array {
  const CFB = (XLSX as unknown as { CFB: { utils: { cfb_new: () => unknown; cfb_add: (c: unknown, n: string, d: Uint8Array) => void; cfb_del: (c: unknown, n: string) => void }; write: (c: unknown, o: Record<string, unknown>) => unknown } }).CFB;
  const zip = CFB.utils.cfb_new();
  const enc = new TextEncoder();
  for (const [n, t] of archivos) CFB.utils.cfb_add(zip, n, enc.encode(t));
  // cfb_new deja un archivo de marca (\u0001Sh33tJ5) que no va en un zip de Excel
  try { CFB.utils.cfb_del(zip, '\u0001Sh33tJ5'); } catch { /* no estaba */ }
  const r = CFB.write(zip, { fileType: 'zip', type: 'array', compression: true });
  return r instanceof Uint8Array ? r : new Uint8Array(r as ArrayLike<number>);
}
