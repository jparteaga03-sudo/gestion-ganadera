// Llena un formulario oficial de ASOCEBÚ (.xlsx) sin perder su formato: SheetJS lee dónde está cada etiqueta («RAZA:»,
// «CDS Nro», «RGN», «FECHA»…) y los valores se escriben directo en el XML de la hoja dentro del zip, conservando el
// estilo de cada celda. Las plantillas no van en la app: el dueño las carga una vez (las guarda como .xlsx desde Excel).
import * as XLSX from 'xlsx';

export type Valor = string | number;

/** Una etiqueta del encabezado y su valor: va en la primera celda libre a su derecha (o debajo, si `abajo`). */
export interface Encabezado {
  etiqueta: string;
  /** Si la etiqueta se repite («del», «RGD:»), cuál (1 = la primera). */
  n?: number;
  /** La celda empieza con este texto (para etiquetas largas: «Comunico que durante el mes de»). */
  empieza?: boolean;
  abajo?: boolean;
  valor: Valor;
}

export interface Tabla {
  /** Columna que numera las filas (Nº, AC). Si falta, se usan las filas que tienen el marcador «/ /» en `marcador`. */
  numero?: { etiqueta: string; n?: number };
  marcador?: { etiqueta: string; n?: number };
  columnas: { etiqueta: string; n?: number; empieza?: boolean }[];
  filas: Valor[][];
}

const norm = (v: unknown) => String(v ?? '').toUpperCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Z0-9Ñ/]/g, '');

interface Hoja {
  ws: XLSX.WorkSheet;
  rango: XLSX.Range;
  merges: XLSX.Range[];
}

function abrir(bytes: Uint8Array): Hoja {
  const wb = XLSX.read(bytes, { type: 'array' });
  return deHoja(wb.Sheets[wb.SheetNames[0]]);
}
const deHoja = (ws: XLSX.WorkSheet): Hoja => ({ ws, rango: XLSX.utils.decode_range(ws['!ref'] ?? 'A1'), merges: ws['!merges'] ?? [] });

const texto = (h: Hoja, r: number, c: number) => {
  const x = h.ws[XLSX.utils.encode_cell({ r, c })];
  return x && x.v !== undefined && x.v !== null ? String(x.v) : '';
};
const mergeDe = (h: Hoja, r: number, c: number) => h.merges.find((m) => r >= m.s.r && r <= m.e.r && c >= m.s.c && c <= m.e.c);
const esMarcador = (t: string) => /^\s*\/\s*\/\s*$/.test(t);

function buscar(h: Hoja, etiqueta: string, n = 1, empieza = false): { r: number; c: number } | null {
  // «CÓDIGO:|CODIGO:»: la primera variante que esté en la plantilla
  if (etiqueta.includes('|')) {
    for (const v of etiqueta.split('|')) { const p = buscar(h, v, n, empieza); if (p) return p; }
    return null;
  }
  const e = norm(etiqueta);
  let k = 0;
  for (let r = h.rango.s.r; r <= h.rango.e.r; r++) {
    for (let c = h.rango.s.c; c <= h.rango.e.c; c++) {
      const t = norm(texto(h, r, c));
      if (!t) continue;
      if (t === e || (empieza && t.startsWith(e))) {
        k++;
        if (k === n) return { r, c };
      }
    }
  }
  return null;
}

/** La celda de valor de una etiqueta: el primer bloque combinado a su derecha antes de la próxima etiqueta; si no hay,
 *  la primera celda libre. Con `abajo`, la celda bajo el bloque de la etiqueta. */
function destino(h: Hoja, p: { r: number; c: number }, abajo = false): string | null {
  const m = mergeDe(h, p.r, p.c);
  if (abajo) return XLSX.utils.encode_cell({ r: (m ? m.e.r : p.r) + 1, c: m ? m.s.c : p.c });
  let libre: string | null = null;
  for (let c = (m ? m.e.c : p.c) + 1; c <= h.rango.e.c; c++) {
    const t = texto(h, p.r, c);
    if (t && !esMarcador(t)) break;
    const mm = mergeDe(h, p.r, c);
    if (mm && mm.s.c === c && mm.s.r === p.r) return XLSX.utils.encode_cell({ r: p.r, c });
    if (!mm && !libre) libre = XLSX.utils.encode_cell({ r: p.r, c });
  }
  return libre;
}

/** Calcula qué valor va en cada celda (sin tocar el archivo). Devuelve también lo que no se encontró. */
export function ubicar(bytes: Uint8Array, encabezados: Encabezado[], tablas: Tabla[]): { celdas: Map<string, Valor>; faltan: string[]; capacidad: number[] } {
  return ubicarEnHoja(abrir(bytes).ws, encabezados, tablas);
}

/** Lo mismo sobre una hoja ya leída (o armada desde el formato del formulario, para el PDF). */
export function ubicarEnHoja(ws: XLSX.WorkSheet, encabezados: Encabezado[], tablas: Tabla[]): { celdas: Map<string, Valor>; faltan: string[]; capacidad: number[] } {
  const h = deHoja(ws);
  const celdas = new Map<string, Valor>();
  const faltan: string[] = [];
  for (const e of encabezados) {
    const p = buscar(h, e.etiqueta, e.n ?? 1, e.empieza);
    const d = p ? destino(h, p, e.abajo) : null;
    if (!d) { faltan.push(e.etiqueta); continue; }
    if (e.valor !== '') celdas.set(d, e.valor);
  }
  const capacidad: number[] = [];
  for (const t of tablas) {
    const cols = t.columnas.map((c) => buscar(h, c.etiqueta, c.n ?? 1, c.empieza));
    cols.forEach((c, i) => { if (!c) faltan.push(t.columnas[i].etiqueta); });
    const filas: number[] = [];
    if (t.numero) {
      const p = buscar(h, t.numero.etiqueta, t.numero.n ?? 1);
      if (!p) { faltan.push(t.numero.etiqueta); capacidad.push(0); continue; }
      let esperado = 1;
      for (let r = p.r + 1; r <= h.rango.e.r; r++) {
        const v = texto(h, r, p.c).trim();
        if (v === String(esperado)) { filas.push(r); esperado++; } else if (filas.length && v) break;
      }
    } else if (t.marcador) {
      const p = buscar(h, t.marcador.etiqueta, t.marcador.n ?? 1);
      if (!p) { faltan.push(t.marcador.etiqueta); capacidad.push(0); continue; }
      for (let r = p.r + 1; r <= h.rango.e.r; r++) {
        if (esMarcador(texto(h, r, p.c))) filas.push(r);
        else if (filas.length) break;
      }
    }
    capacidad.push(filas.length);
    t.filas.slice(0, filas.length).forEach((valores, i) => {
      valores.forEach((v, j) => {
        const c = cols[j];
        if (!c || v === '') return;
        celdas.set(XLSX.utils.encode_cell({ r: filas[i], c: c.c }), v);
      });
    });
  }
  return { celdas, faltan, capacidad };
}

const esc = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const colNum = (ref: string) => XLSX.utils.decode_cell(ref).c;

function celdaXml(ref: string, attrs: string, v: Valor): string {
  const st = / s="\d+"/.exec(attrs)?.[0] ?? '';
  return typeof v === 'number'
    ? `<c r="${ref}"${st}><v>${v}</v></c>`
    : `<c r="${ref}"${st} t="inlineStr"><is><t xml:space="preserve">${esc(v)}</t></is></c>`;
}

/** Escribe valores en el XML de una hoja, conservando el estilo de cada celda. */
export function escribirEnXml(xml: string, celdas: Map<string, Valor>): string {
  let out = xml;
  for (const [ref, v] of celdas) {
    const re = new RegExp(`<c r="${ref}"(?=[ />])([^>]*?)(?:/>|>[\\s\\S]*?</c>)`);
    if (re.test(out)) { out = out.replace(re, (_m, attrs: string) => celdaXml(ref, attrs, v)); continue; }
    const fila = XLSX.utils.decode_cell(ref).r + 1;
    const reFila = new RegExp(`<row r="${fila}"([^>]*?)(/>|>([\\s\\S]*?)</row>)`);
    const mf = reFila.exec(out);
    if (mf) {
      const attrs = mf[1];
      const cuerpo = mf[3] ?? '';
      const partes: string[] = [...(cuerpo.match(/<c r="[A-Z]+\d+"[\s\S]*?(?:\/>|<\/c>)/g) ?? [])];
      const nueva = celdaXml(ref, '', v);
      const i = partes.findIndex((p: string) => colNum(/r="([A-Z]+\d+)"/.exec(p)![1]) > colNum(ref));
      if (i < 0) partes.push(nueva); else partes.splice(i, 0, nueva);
      out = out.replace(reFila, `<row r="${fila}"${attrs}>${partes.join('')}</row>`);
      continue;
    }
    const filas = [...out.matchAll(/<row r="(\d+)"/g)].map((m) => Number(m[1]));
    const sig = filas.find((n) => n > fila);
    const nuevaFila = `<row r="${fila}">${celdaXml(ref, '', v)}</row>`;
    out = sig ? out.replace(`<row r="${sig}"`, nuevaFila + `<row r="${sig}"`) : out.replace('</sheetData>', nuevaFila + '</sheetData>').replace('<sheetData/>', `<sheetData>${nuevaFila}</sheetData>`);
  }
  return out;
}

/** La plantilla llena: mismo formato, con los valores puestos. */
export function llenarPlantilla(bytes: Uint8Array, encabezados: Encabezado[], tablas: Tabla[]): { datos: Uint8Array; faltan: string[]; capacidad: number[] } {
  const { celdas, faltan, capacidad } = ubicar(bytes, encabezados, tablas);
  const cfb = XLSX.CFB.read(bytes, { type: 'array' }) as { FullPaths: string[]; FileIndex: { content: Uint8Array; size: number }[] };
  const i = cfb.FullPaths.findIndex((p: string) => /xl\/worksheets\/sheet1\.xml$/.test(p));
  if (i < 0) throw new Error('La plantilla no parece un Excel .xlsx (no tiene hoja).');
  const e = cfb.FileIndex[i];
  const xml = new TextDecoder().decode(new Uint8Array(e.content));
  const nuevo = new TextEncoder().encode(escribirEnXml(xml, celdas));
  e.content = nuevo;
  e.size = nuevo.length;
  const out = XLSX.CFB.write(cfb, { fileType: 'zip', type: 'array' }) as unknown as ArrayLike<number>;
  return { datos: out instanceof Uint8Array ? out : new Uint8Array(out), faltan, capacidad };
}

/** ¿Es un .xlsx que tiene estas etiquetas? (para revisar la plantilla que carga el dueño) */
export function revisarPlantilla(bytes: Uint8Array, etiquetas: string[]): string[] {
  try {
    const h = abrir(bytes);
    return etiquetas.filter((e) => !buscar(h, e));
  } catch {
    return etiquetas;
  }
}
