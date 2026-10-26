// Cada comunicación de ASOCEBÚ → lo que va en cada etiqueta y en cada fila de su formulario oficial (CDS de IA, MN y FIV;
// CDN y CDN de Girolando). Si el dueño todavía no cargó la plantilla, sale un Excel simple con los mismos datos.
import * as XLSX from 'xlsx';
import { CODIGO_RAZA, CRIADOR } from '../../packages/reglas/src/asocebu.ts';
import { fmt } from '../../packages/reglas/src/texto.ts';
import type { Encabezado, Tabla, Valor } from './plantillaAsocebu.ts';

export type ClavePlantilla = 'CDS-IA' | 'CDS-MN' | 'CDS-FIV' | 'CDN' | 'CDN-Girolando';
export const PLANTILLAS: { clave: ClavePlantilla; t: string; etiquetas: string[] }[] = [
  { clave: 'CDS-IA', t: 'Comunicación de servicio · Inseminación artificial', etiquetas: ['CDS Nro', 'RAZA:', 'Nº', 'RGN'] },
  { clave: 'CDS-MN', t: 'Comunicación de servicio · Monta natural', etiquetas: ['CDS Nro', 'RAZA:', 'Nº', 'RGN'] },
  { clave: 'CDS-FIV', t: 'Comunicación de servicio · FIV', etiquetas: ['RAZA:', 'AC', 'RECEPTORA'] },
  { clave: 'CDN', t: 'Comunicación de nacimiento (Nelore y Gyr)', etiquetas: ['CDN Nº', 'RAZA:', 'Nº', 'Sexo'] },
  { clave: 'CDN-Girolando', t: 'Comunicación de nacimiento · Girolando (con arete)', etiquetas: ['CDN Nº', 'RAZA:', 'ARETE', 'Sexo'] },
];

const MESES = ['ENERO', 'FEBRERO', 'MARZO', 'ABRIL', 'MAYO', 'JUNIO', 'JULIO', 'AGOSTO', 'SEPTIEMBRE', 'OCTUBRE', 'NOVIEMBRE', 'DICIEMBRE'];
const mesDe = (f: string) => MESES[Number(f.slice(5, 7)) - 1] ?? '';

export interface FilaCds { rgn: string; rgd: string; fecha: string; observacion: string }
export interface DocCds {
  metodo: 'IA' | 'MN';
  raza: string;
  numero: number | null;
  fechaEnvio: string;
  desde: string;
  hasta: string;
  toro: string;
  toroRgd: string;
  filas: FilaCds[];
}
export interface ParFiv { toro: string; toroRgd: string; dosis: number | null; donadora: string; donadoraRgd: string; congelados: number | null; viables: number | null; stock: number | null }
export interface DocFiv {
  raza: string;
  numero: number | null;
  fechaEnvio: string;
  fechaOpu: string;
  fechaFiv: string;
  pares: ParFiv[];
  receptoras: { ac: number; receptora: string; fecha: string }[];
}
export interface FilaCdn { nombre: string; rgn: string; arete: string; sexo: string; nacimiento: string; peso: number | null; padre: string; padreRgd: string; recp: string; madreRgn: string; madreRgd: string; cds: string }
export interface DocCdn {
  metodo: string;
  raza: string;
  numero: number | null;
  anio: string;
  filas: FilaCdn[];
}

const comun = (raza: string): Encabezado[] => [
  { etiqueta: 'RAZA:', valor: raza.toUpperCase() },
  { etiqueta: 'CATEGORÍA:|CATEGORIA:', valor: CRIADOR.categoria },
  { etiqueta: 'CRIADOR:', valor: CRIADOR.nombre },
  { etiqueta: 'CÓDIGO:|CODIGO:', valor: CODIGO_RAZA[raza] ?? '' },
  { etiqueta: 'CABAÑA:', valor: CRIADOR.cabana },
];
const num = (n: number | null) => (n === null ? '' : n);

export function formularioCds(d: DocCds): { encabezados: Encabezado[]; tablas: Tabla[] } {
  const enc: Encabezado[] = [
    { etiqueta: 'CDS Nro', valor: num(d.numero) },
    ...comun(d.raza),
    { etiqueta: 'DEPARMENTO:|DEPARTAMENTO:', valor: CRIADOR.departamento },
    { etiqueta: 'PROVINCIA:', valor: CRIADOR.provincia },
    { etiqueta: 'Fecha envío:', valor: d.fechaEnvio ? fmt(d.fechaEnvio) : '' },
  ];
  if (d.metodo === 'IA') {
    enc.push(
      { etiqueta: 'Comunico que durante el mes de', empieza: true, valor: mesDe(d.desde) },
      { etiqueta: 'del', valor: d.desde.slice(0, 4) },
      { etiqueta: 'con semen del reproductor', empieza: true, valor: d.toro.toUpperCase() },
      { etiqueta: 'RGD:', valor: d.toroRgd },
    );
    return { encabezados: enc, tablas: [{ numero: { etiqueta: 'Nº' }, columnas: [{ etiqueta: 'RGN' }, { etiqueta: 'RGD', n: 2 }, { etiqueta: 'FECHA' }, { etiqueta: 'OBSERVACIÓN' }], filas: d.filas.map((f) => [f.rgn, f.rgd, fmt(f.fecha), f.observacion]) }] };
  }
  enc.push(
    { etiqueta: 'Comunico que a partir del', empieza: true, valor: d.desde.slice(8, 10) },
    { etiqueta: 'de', valor: mesDe(d.desde) },
    { etiqueta: 'del', valor: d.desde.slice(0, 4) },
    { etiqueta: 'servicio las vacas abajo mencionadas', empieza: true, valor: d.hasta.slice(8, 10) },
    { etiqueta: 'de', n: 2, valor: mesDe(d.hasta) },
    { etiqueta: 'del', n: 2, valor: d.hasta.slice(0, 4) },
    { etiqueta: 'Para ser cubiertas por el Toro', empieza: true, valor: d.toro.toUpperCase() },
    { etiqueta: 'RGD:', n: 2, valor: d.toroRgd },
  );
  return { encabezados: enc, tablas: [{ numero: { etiqueta: 'Nº' }, columnas: [{ etiqueta: 'RGN' }, { etiqueta: 'RGD' }, { etiqueta: 'DÍA/MES' }, { etiqueta: 'OBSERVACIÓN' }], filas: d.filas.map((f) => [f.rgn, f.rgd, fmt(f.fecha).slice(0, 5), f.observacion]) }] };
}

export function formularioFiv(d: DocFiv): { encabezados: Encabezado[]; tablas: Tabla[] } {
  const enc: Encabezado[] = [
    { etiqueta: 'CDC - CDS FIV NRO', valor: num(d.numero) },
    { etiqueta: 'FECHA DE ASPIRACIÓN DE OVOCITOS', empieza: true, abajo: true, valor: d.fechaOpu ? fmt(d.fechaOpu) : '' },
    { etiqueta: 'FECHA DE FIV', abajo: true, valor: d.fechaFiv ? fmt(d.fechaFiv) : '' },
    ...comun(d.raza),
    { etiqueta: 'PROPIETARIO:', valor: CRIADOR.nombre },
    { etiqueta: 'PROVINCIA:', valor: CRIADOR.provincia },
    { etiqueta: 'DEPARTAMENTO:', valor: CRIADOR.departamento },
    { etiqueta: 'Fecha:', n: 6, valor: d.fechaEnvio ? fmt(d.fechaEnvio) : '' },
  ];
  const tablas: Tabla[] = [{
    numero: { etiqueta: 'AC' },
    columnas: [{ etiqueta: 'NOMBRE DEL TORO' }, { etiqueta: 'RGD' }, { etiqueta: 'DOSIS USADAS' }, { etiqueta: 'NOMBRE DE LA VACA' }, { etiqueta: 'RGD', n: 2 },
      { etiqueta: 'CANTIDAD DE EMBRIONES CONGELADOS', empieza: true }, { etiqueta: 'CANTIDAD DE EMBRIONES VIABLES', empieza: true }, { etiqueta: 'STOCK A TRANSFERIR' }],
    filas: d.pares.map((p) => [p.toro.toUpperCase(), p.toroRgd, num(p.dosis), p.donadora, p.donadoraRgd, num(p.congelados), num(p.viables), num(p.stock)]),
  }];
  // cinco bloques de receptoras (AC, RECEPTORA, FECHA) de 15 filas cada uno
  for (let k = 0; k < 5; k++) {
    tablas.push({
      marcador: { etiqueta: 'FECHA', n: k + 1 },
      columnas: [{ etiqueta: 'AC', n: k + 2 }, { etiqueta: 'RECEPTORA', n: k + 1 }, { etiqueta: 'FECHA', n: k + 1 }],
      filas: d.receptoras.slice(k * 15, k * 15 + 15).map((r) => [r.ac, r.receptora, r.fecha ? fmt(r.fecha) : '']),
    });
  }
  return { encabezados: enc, tablas };
}

/**
 * CDN como la que el dueño llenó a mano y dio por correcta (25/10/2026): nombre en mayúsculas, RGN, ARETE (N.º de
 * ternero), sexo HEMBRA / MACHO, fecha dd/mm/aaaa, peso al nacer, padre tal como está en el inventario con su RGD,
 * madre (receptora solo en FIV / TE, RGN y RGD o L.A.) y la CDS del servicio («IA-17»). Criador y cabaña en mayúsculas.
 */
export function formularioCdn(d: DocCdn): { encabezados: Encabezado[]; tablas: Tabla[] } {
  const enc: Encabezado[] = [
    { etiqueta: 'CDN Nº', valor: num(d.numero) },
    ...comun(d.raza).map((e) => (e.etiqueta === 'CRIADOR:' || e.etiqueta === 'CABAÑA:' ? { ...e, valor: String(e.valor).toUpperCase() } : e)),
    { etiqueta: 'AÑO:', valor: d.anio },
  ];
  const columnas = [
    { etiqueta: 'NOMBRE', empieza: true }, { etiqueta: 'RGN' }, { etiqueta: 'ARETE' }, { etiqueta: 'Sexo' }, { etiqueta: 'FECHA', empieza: true },
    { etiqueta: 'Peso' }, { etiqueta: 'NOMBRE', n: 2, empieza: true }, { etiqueta: 'RGD' }, { etiqueta: 'Recp' }, { etiqueta: 'RGN', n: 2 }, { etiqueta: 'RGD', n: 2 },
    { etiqueta: 'CDS', empieza: true },
  ];
  const filas: Valor[][] = d.filas.map((f) => [
    f.nombre.toUpperCase(), f.rgn.toUpperCase(), f.arete, f.sexo === 'Macho' ? 'MACHO' : f.sexo === 'Hembra' ? 'HEMBRA' : f.sexo.toUpperCase(), f.nacimiento ? fmt(f.nacimiento) : '', num(f.peso),
    f.padre.toUpperCase(), f.padreRgd, f.recp, f.madreRgn, f.madreRgd, f.cds,
  ]);
  return { encabezados: enc, tablas: [{ numero: { etiqueta: 'Nº' }, columnas, filas }] };
}

/** Sin plantilla cargada: un Excel simple con el encabezado y las filas (sin el formato oficial). */
export function excelSimple(titulo: string, encabezados: Encabezado[], tablas: Tabla[], titulos: string[][]): Uint8Array {
  const A: Valor[][] = [[titulo], []];
  for (const e of encabezados) if (e.valor !== '') A.push([e.etiqueta.split('|')[0].replace(/:$/, ''), e.valor]);
  tablas.forEach((t, i) => {
    if (!t.filas.length) return;
    A.push([]);
    A.push(['N.º', ...(titulos[i] ?? t.columnas.map((c) => c.etiqueta))]);
    t.filas.forEach((f, k) => A.push([k + 1, ...f]));
  });
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(A), 'Comunicación');
  return new Uint8Array(XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer);
}
