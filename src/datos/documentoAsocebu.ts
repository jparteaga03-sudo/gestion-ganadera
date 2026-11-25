// Documentos de ASOCEBÚ como en el formulario oficial (v0.9.2): cada formulario (CDS de IA, MN y FIV; CDN y CDN de
// Girolando) se dibuja en HTML con sus mismas medidas, textos, bordes y logo (formatosAsocebu.ts, generado de los
// formularios vacíos), se llena con los datos de la app en las mismas celdas que la plantilla de Excel (ubicar) y se
// imprime o se guarda como PDF. Si las filas no caben en una hoja, siguen en otra hoja con el mismo N.º de documento.
import * as XLSX from 'xlsx';
import type { Encabezado, Tabla, Valor } from './plantillaAsocebu.ts';
import { ubicarEnHoja } from './plantillaAsocebu.ts';

export interface EstiloF {
  /** Tamaño de letra (pt), negrita, cursiva, subrayado. */
  f: number; b?: number; i?: number; u?: number;
  /** Alineación: l | c | r y t | m | b (abajo, si falta). */
  h?: string; v?: string;
  /** Ajustar texto (varias líneas). */
  w?: number;
  /** Bordes arriba, derecha, abajo, izquierda: a fino, h muy fino, m medio, t grueso, d doble, o punteado, s rayado, - nada. */
  bd?: string;
  bg?: string; c?: string;
}

export interface FormatoAsocebu {
  clave: string;
  nombre: string;
  papel: 'letter' | 'legal' | 'A4';
  horizontal: boolean;
  /** Márgenes en pulgadas: arriba, derecha, abajo, izquierda. */
  margen: number[];
  /** Escala de impresión del formulario (%); con `ajustar`, se achica para que entre a lo ancho de la hoja. */
  escala: number;
  ajustar?: number;
  fuente: string;
  /** Ancho de cada columna (px a 7 por carácter) y alto de cada fila (px). */
  cols: number[];
  filas: number[];
  estilos: EstiloF[];
  /** [fila, columna, filas que ocupa, columnas que ocupa, estilo, texto impreso] desde 0. */
  celdas: (number | string)[][];
  /** Dónde va el logo de ASOCEBÚ (px desde la esquina del formulario); `con_texto`: el logo con «ASOCEBU · DESDE 1974». */
  logos: { x: number; y: number; w: number; h: number; con_texto: number }[];
}

/** El logo de ASOCEBÚ (los cuernos), el mismo dibujo vectorial de los formularios oficiales. */
export const LOGO_ASOCEBU_PATH = 'M336.3 611.9L334.2 568.0L325.2 567.3L305.7 562.1L263.8 517.5L240.2 436.8L227.2 382.9L213.9 323.8L200.4 262.7L193.8 232.2L187.1 202.1L174.2 144.8L150.6 85.7L115.8 44.3L75.4 17.9L35.2 4.1L1.0 0.0L0.0 0.0L0.3 44.0L19.0 45.9L57.9 58.3L100.7 91.3L131.3 154.8L144.2 211.8L157.5 272.1L171.1 334.2L184.7 394.2L198.0 449.4L210.8 496.6L222.7 533.1L245.7 572.0L275.3 596.1L332.4 612.0L335.1 612.0L336.3 611.9Z M542.5 51.3L528.3 46.4L491.9 36.8L436.1 27.4L363.7 23.2L291.6 27.4L237.0 36.9L202.0 46.6L188.4 51.5L205.5 92.0L216.7 88.0L248.1 79.5L297.7 71.0L363.7 67.2L430.1 71.0L481.3 79.6L514.3 88.2L526.3 92.2L536.2 67.2L542.5 51.3Z M736.1 0.0L735.1 0.0L700.9 4.1L660.7 17.9L620.3 44.3L585.4 85.7L561.9 144.8L549.0 202.0L522.2 323.6L508.9 382.7L495.9 436.7L483.6 482.6L453.3 547.2L411.1 567.5L402.0 568.0L399.7 611.9L401.0 612.0L403.7 612.0L460.8 596.1L490.4 572.0L513.4 533.1L525.3 496.6L538.1 449.2L551.4 394.1L565.0 333.9L578.7 271.8L585.3 241.5L591.9 211.7L604.7 154.8L635.3 91.3L678.2 58.3L717.1 45.9L735.8 44.0L736.1 0.0Z';
export const LOGO_ASOCEBU_VIEWBOX = '0 0 736.6 612.2';

export function svgLogo(color = '#231f20', attrs = ''): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${LOGO_ASOCEBU_VIEWBOX}" ${attrs}><path fill="${color}" fill-rule="nonzero" d="${LOGO_ASOCEBU_PATH}"/></svg>`;
}

/** El logo con su texto (el de la cabecera del formulario de FIV). */
function svgLogoConTexto(): string {
  const v = '#2a3c2e';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 330 250" preserveAspectRatio="xMidYMid meet" width="100%" height="100%">
<g transform="translate(103 10) scale(0.17)"><path fill="${v}" d="${LOGO_ASOCEBU_PATH}"/></g>
<text x="165" y="172" text-anchor="middle" font-family="Arial, Helvetica, sans-serif" font-weight="900" font-size="46" fill="${v}" letter-spacing="1">ASOCEBU</text>
<text x="165" y="190" text-anchor="middle" font-family="Arial, Helvetica, sans-serif" font-size="12.5" fill="${v}">Asociación Boliviana de Criadores de Cebú</text>
<rect x="18" y="197" width="294" height="4" fill="#995054"/><rect x="18" y="202" width="294" height="4" fill="#aaa455"/><rect x="18" y="207" width="294" height="4" fill="${v}"/>
<text x="165" y="236" text-anchor="middle" font-family="Arial, Helvetica, sans-serif" font-size="19" fill="#1c1c1c" letter-spacing="9">DESDE 1974</text></svg>`;
}

/**
 * Ajuste fino de cada formulario, medido contra el formulario oficial impreso: píxeles por carácter de ancho de columna
 * y corrimiento del formulario en la hoja (pulgadas).
 */
const AJUSTE: Record<string, { px: number; dx: number; dy: number; z?: number }> = {
  'CDS-IA': { px: 7.38, dx: 0, dy: 0.118 },
  'CDS-MN': { px: 7.38, dx: 0, dy: 0.118 },
  'CDS-FIV': { px: 7.4, dx: 0, dy: -0.04 },
  CDN: { px: 7.38, dx: 0, dy: 0, z: 0.982 },
  'CDN-Girolando': { px: 7.38, dx: 0, dy: 0.138, z: 0.989 },
};

const ref = (r: number, c: number) => XLSX.utils.encode_cell({ r, c });

/** El formulario como hoja de SheetJS (solo textos y celdas combinadas): para ubicar dónde va cada dato. */
export function hojaDeFormato(f: FormatoAsocebu): XLSX.WorkSheet {
  const ws: XLSX.WorkSheet = {};
  const merges: XLSX.Range[] = [];
  for (const [r, c, rs, cs, , t] of f.celdas as [number, number, number, number, number, string?][]) {
    if (t !== undefined) ws[ref(r, c)] = { t: 's', v: t.replace(/\[\[|\]\]/g, '') };
    if ((rs as number) > 1 || (cs as number) > 1) merges.push({ s: { r, c }, e: { r: r + (rs as number) - 1, c: c + (cs as number) - 1 } });
  }
  ws['!ref'] = XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: f.filas.length - 1, c: f.cols.length - 1 } });
  ws['!merges'] = merges;
  return ws;
}

/** Dónde va cada dato en este formulario y cuántas filas entran en cada tabla. */
export function ubicarEnFormato(f: FormatoAsocebu, encabezados: Encabezado[], tablas: Tabla[]) {
  return ubicarEnHoja(hojaDeFormato(f), encabezados, tablas);
}

const esc = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const BORDE: Record<string, string> = { a: '1px solid #000', h: '0.6px solid #000', m: '2px solid #000', t: '3px solid #000', d: '3px double #000', o: '1px dotted #000', s: '1px dashed #000' };

/** Una hoja del formulario llena: `valores` por celda («C11» → «NELORE»). `pie` = «Hoja 2 de 3» (opcional). */
export function htmlHoja(f: FormatoAsocebu, valores: Map<string, Valor>, pie = ''): string {
  const aj = AJUSTE[f.clave] ?? { px: f.fuente === 'Calibri' ? 6.28 : 7.38, dx: 0, dy: 0 };
  const k = aj.px / 7;
  const cols = f.cols.map((w) => w * k);
  const ancho = cols.reduce((a, b) => a + b, 0);
  const alto = f.filas.reduce((a, b) => a + b, 0);
  const porFila = new Map<number, (number | string)[][]>();
  for (const c of f.celdas) porFila.set(c[0] as number, [...(porFila.get(c[0] as number) ?? []), c]);
  // celdas que tapa una combinada (no se dibujan)
  const tapadas = new Set<string>();
  for (const [r, c, rs, cs] of f.celdas as number[][]) for (let i = 0; i < rs; i++) for (let j = 0; j < cs; j++) if (i || j) tapadas.add(`${r + i},${c + j}`);
  const filas: string[] = [];
  for (let r = 0; r < f.filas.length; r++) {
    const tds: string[] = [];
    const deFila = new Map((porFila.get(r) ?? []).map((x) => [x[1] as number, x]));
    for (let c = 0; c < f.cols.length; c++) {
      if (tapadas.has(`${r},${c}`)) continue;
      const x = deFila.get(c);
      const v = valores.get(ref(r, c));
      if (!x && v === undefined) { tds.push('<td></td>'); continue; }
      const [, , rs, cs, ie, impreso] = (x ?? [r, c, 1, 1, -1]) as [number, number, number, number, number, string?];
      const e: EstiloF = f.estilos[ie] ?? { f: 10 };
      const st: string[] = [];
      if (e.bd) {
        const [t, d, b, i] = e.bd.split('');
        if (BORDE[t]) st.push(`border-top:${BORDE[t]}`);
        if (BORDE[d]) st.push(`border-right:${BORDE[d]}`);
        if (BORDE[b]) st.push(`border-bottom:${BORDE[b]}`);
        if (BORDE[i]) st.push(`border-left:${BORDE[i]}`);
      }
      if (e.bg) st.push(`background:${e.bg}`);
      // los números con coma decimal (28,6 kg)
      const texto = v !== undefined && v !== '' ? (typeof v === 'number' ? String(v).replace('.', ',') : String(v)) : impreso ?? '';
      let inner = '';
      if (texto) {
        const fs: string[] = [`font-size:${e.f}pt`];
        if (e.b) fs.push('font-weight:bold');
        if (e.i) fs.push('font-style:italic');
        if (e.u) fs.push('text-decoration:underline');
        if (e.c) fs.push(`color:${e.c}`);
        const h = e.h ?? (typeof v === 'number' ? 'r' : 'l');
        fs.push(`justify-content:${h === 'c' ? 'center' : h === 'r' ? 'flex-end' : 'flex-start'}`);
        fs.push(`text-align:${h === 'c' ? 'center' : h === 'r' ? 'right' : 'left'}`);
        fs.push(`align-items:${e.v === 't' ? 'flex-start' : e.v === 'm' ? 'center' : 'flex-end'}`);
        // «[[C D S]]»: un tramo más grande dentro de la misma casilla (como el texto con dos letras del formulario)
        const lineas = esc(texto).replace(/\[\[(.+?)\]\]/g, '<b style="font-size:1.45em">$1</b>').replace(/\n/g, '<br>');
        // un dato en una casilla con bordes a los lados se achica para caber; en una raya (sin bordes) sigue de largo, como en Excel
        const caja = !!e.bd && (e.bd[1] !== '-' || e.bd[3] !== '-');
        inner = `<div class="${(e.w ? 'w' : 'n') + (v !== undefined ? ' dato' + (caja ? ' caja' : '') : '')}" style="${fs.join(';')}"><span>${lineas}</span></div>`;
      }
      tds.push(`<td${rs > 1 ? ` rowspan="${rs}"` : ''}${cs > 1 ? ` colspan="${cs}"` : ''}${st.length ? ` style="${st.join(';')}"` : ''}>${inner}</td>`);
    }
    filas.push(`<tr style="height:${f.filas[r]}px">${tds.join('')}</tr>`);
  }
  // el logo va anclado a las columnas (se corre y se estira con ellas, como en la planilla)
  const logos = f.logos.map((l) => {
    const x0 = posX(l.x, f.cols, cols), x1 = posX(l.x + l.w, f.cols, cols);
    return `<div class="logo" style="left:${x0.toFixed(1)}px;top:${l.y}px;width:${(x1 - x0).toFixed(1)}px;height:${l.h}px">${l.con_texto ? svgLogoConTexto() : svgLogo('#231f20', 'width="100%" height="100%" preserveAspectRatio="none"')}</div>`;
  });
  // la hoja mide lo que entra en el papel (el formulario va encima, fuera del flujo: nunca empuja una hoja de más)
  const [mt, mr, mb, ml] = f.margen;
  const papel = { letter: [8.5, 11], legal: [8.5, 14], A4: [8.27, 11.69] }[f.papel] ?? [8.5, 11];
  const [pw, ph] = f.horizontal ? [papel[1], papel[0]] : papel;
  const z = (f.ajustar ? Math.min(f.escala / 100, ((pw - ml - mr) * 96) / ancho) : f.escala / 100) * (aj.z ?? 1);
  const altoHoja = Math.min(alto + (aj.dy * 96) / z, ((ph - mt - mb) * 96) / z - 2);
  // (unos píxeles más para que no se corte el borde derecho del formulario)
  const anchoHoja = Math.min(ancho + 6, ((pw - ml - mr) * 96) / z - 2);
  return `<section class="hoja" style="width:${anchoHoja.toFixed(1)}px;height:${altoHoja.toFixed(1)}px;zoom:${z}">
<div class="lienzo" style="left:${((aj.dx * 96) / z).toFixed(1)}px;top:${((aj.dy * 96) / z).toFixed(1)}px;width:${ancho}px;height:${alto}px">
<table class="form" style="width:${ancho}px"><colgroup>${cols.map((w) => `<col style="width:${w}px">`).join('')}</colgroup><tbody>${filas.join('')}</tbody></table>
${logos.join('')}</div>${pie ? `<div class="pie-hoja">${esc(pie)}</div>` : ''}</section>`;
}

/** Corre una posición x medida con las columnas originales a las columnas ajustadas. */
function posX(x: number, orig: number[], aj: number[]): number {
  let acc = 0, accAj = 0;
  for (let i = 0; i < orig.length; i++) {
    if (x <= acc + orig[i]) return accAj + ((x - acc) / (orig[i] || 1)) * aj[i];
    acc += orig[i]; accAj += aj[i];
  }
  return accAj + (x - acc);
}

/** El documento completo (una o varias hojas), listo para imprimir o guardar como PDF. */
export function htmlDocumento(f: FormatoAsocebu, titulo: string, hojas: Map<string, Valor>[]): string {
  const [mt, mr, mb, ml] = f.margen;
  const fuente = f.fuente === 'Calibri' ? "Calibri, Carlito, 'Segoe UI', Arial, sans-serif" : 'Arial, Helvetica, Liberation Sans, sans-serif';
  const pies = hojas.length > 1 ? hojas.map((_, i) => `Hoja ${i + 1} de ${hojas.length}`) : hojas.map(() => '');
  return `<!doctype html><html lang="es"><head><meta charset="utf-8"><title>${esc(titulo)}</title>
<style>
@page { size: ${f.papel} ${f.horizontal ? 'landscape' : 'portrait'}; margin: ${mt}in ${mr}in ${mb}in ${ml}in; }
* { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
html, body { margin: 0; padding: 0; background: #fff; color: #000; font-family: ${fuente}; }
.lienzo { position: absolute; }
.hoja { position: relative; overflow: hidden; break-after: page; page-break-after: always; }
.hoja:last-of-type { break-after: auto; page-break-after: auto; }
table.form { border-collapse: collapse; table-layout: fixed; }
table.form td { padding: 0; position: relative; overflow: visible; vertical-align: bottom; }
table.form td > div { position: absolute; inset: 0 2px 0 2px; display: flex; line-height: 1.12; }
table.form td > div.n { white-space: pre; }
table.form td > div.w { white-space: normal; }
table.form td > div.w > span { display: block; width: 100%; }
table.form td > div.dato { inset: 0 3px 1px 3px; }
.logo { position: absolute; }
.logo svg { display: block; }
.pie-hoja { position: absolute; right: 0; bottom: -2px; font-size: 7pt; color: #555; }
@media screen { body { background: #e9edf1; padding: 20px; } .hoja { background: #fff; margin: 0 auto 24px; box-shadow: 0 2px 10px rgba(0,0,0,.18); outline: 24px solid #fff; } .barra { position: sticky; top: 0; z-index: 2; margin: -20px -20px 20px; padding: 10px 20px; background: #12324a; color: #fff; font: 14px Arial; display: flex; gap: 12px; align-items: center; } .barra button { font: inherit; padding: 6px 14px; border-radius: 6px; border: 0; cursor: pointer; } }
@media print { .barra { display: none; } }
</style></head><body>
<div class="barra"><strong>${esc(titulo)}</strong><span>${hojas.length} ${hojas.length === 1 ? 'hoja' : 'hojas'}</span><button onclick="window.print()">Imprimir o guardar como PDF</button></div>
${hojas.map((v, i) => htmlHoja(f, v, pies[i])).join('\n')}
<script>
// un dato largo achica su letra hasta caber en su casilla (como «reducir hasta ajustar» de Excel)
document.querySelectorAll('td > div.dato.caja').forEach(function (d) {
  var s = d.firstElementChild; var px = parseFloat(getComputedStyle(d).fontSize);
  for (var k = 0; k < 30 && s && s.scrollWidth > d.clientWidth + 1 && px > 6; k++) { px -= 0.5; d.style.fontSize = px + 'px'; }
});
// 25/11/2026: un dato sobre una raya (el nombre del toro) puede seguir sobre las casillas vacías de al lado, como en Excel,
// pero nunca encima de un texto: si no entra, se achica la letra
document.querySelectorAll('td > div.dato.n:not(.caja)').forEach(function (d) {
  var s = d.firstElementChild; if (!s) return;
  var td = d.parentElement, libre = function (x, paso) { var w = 0; for (x = x[paso]; x && !x.querySelector('div'); x = x[paso]) w += x.offsetWidth; return w; };
  var der = libre(td, 'nextElementSibling'), izq = libre(td, 'previousElementSibling');
  var h = getComputedStyle(d).justifyContent;
  var cabe = d.clientWidth + (h === 'center' ? 2 * Math.min(izq, der) : h === 'flex-end' ? izq : der);
  var px = parseFloat(getComputedStyle(d).fontSize);
  for (var k = 0; k < 40 && s.offsetWidth > cabe + 1 && px > 5; k++) { px -= 0.5; d.style.fontSize = px + 'px'; }
});
</script></body></html>`;
}
