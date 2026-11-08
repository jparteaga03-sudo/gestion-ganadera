// Lo que comparten las pestañas de ASOCEBÚ: el contexto (datos de la app + los de ASOCEBÚ), el aviso de plazo y cómo
// se arma y se guarda un documento (con la plantilla oficial si está cargada; si no, un Excel simple).
import type { Familia } from '../../../packages/reglas/src/familia.ts';
import type { Plazo } from '../../../packages/reglas/src/asocebu.ts';
import { fmt } from '../../../packages/reglas/src/texto.ts';
import type { Datos } from '../../App.tsx';
import * as api from '../../datos/api.ts';
import type { DatosAsocebu, Equipo } from '../../datos/asocebu.ts';
import { deBase64 } from '../../datos/asocebu.ts';
import type { ClavePlantilla } from '../../datos/formulariosAsocebu.ts';
import { excelSimple } from '../../datos/formulariosAsocebu.ts';
import type { Encabezado, Tabla } from '../../datos/plantillaAsocebu.ts';
import { llenarPlantilla } from '../../datos/plantillaAsocebu.ts';
import type { IndiceToros } from '../../datos/toros.ts';
import type { Animal } from '../../datos/tipos.ts';
import { num } from '../../util.ts';
import { descargaEmpieza } from '../../componentes/avisoDescarga.ts';
import { imprimirHtml } from '../../datos/imprimir.ts';
import { pdfDeHtml } from '../../datos/pdfDeHtml.ts';

export interface Ctx {
  datos: Datos;
  aso: DatosAsocebu;
  recargarAso: () => Promise<void>;
  /** Vuelve a leer los animales (después de guardarles el RGN). */
  recargarDatos?: () => Promise<void>;
  equipo: Equipo;
  porId: Map<string, Animal>;
  familia: Familia;
  toros: IndiceToros;
}

export function BadgePlazo({ p }: { p: Plazo }) {
  const t = p.estado === 'vencido' ? `Vencido hace ${num(-p.dias)} ${p.dias === -1 ? 'día' : 'días'}` : p.dias === 0 ? 'Vence hoy' : `Faltan ${num(p.dias)} ${p.dias === 1 ? 'día' : 'días'}`;
  return <span className={'pill ' + (p.estado === 'vencido' ? 'rojo' : p.estado === 'por vencer' ? 'ambar' : 'por')} title={`Desde el ${fmt(p.desde)}; vence el ${fmt(p.vence)} (${p.plazo} días: ${p.tipo === 'CDS' ? 'comunicación de servicio' : 'comunicación de nacimiento'})`}>{t}</span>;
}

/** Arma el archivo del documento: la plantilla llena (con su formato) o, sin plantilla, un Excel simple. */
export function armarArchivo(aso: DatosAsocebu, clave: ClavePlantilla, titulo: string, f: { encabezados: Encabezado[]; tablas: Tabla[] }, titulos: string[][]): { datos: Uint8Array; conPlantilla: boolean; faltan: string[] } {
  const p = aso.plantillas.find((x) => x.clave === clave);
  if (p) {
    const r = llenarPlantilla(deBase64(p.contenido), f.encabezados, f.tablas);
    return { datos: r.datos, conPlantilla: true, faltan: r.faltan.filter((x) => !x.startsWith('CÓDIGO')) };
  }
  return { datos: excelSimple(titulo, f.encabezados, f.tablas, titulos), conPlantilla: false, faltan: [] };
}

/** Cómo se entrega un documento recién armado: descargado en PDF (v0.9.29) o abierto para imprimir. */
export type ModoEntrega = 'pdf' | 'imprimir';

/** Descarga el documento en PDF (a la carpeta Descargas) o lo abre para imprimir; devuelve la frase para el aviso. */
export async function entregarDocumento(html: string, titulo: string, modo: ModoEntrega): Promise<string> {
  if (modo === 'imprimir') { imprimirHtml(html); return 'Se abrió para imprimirla'; }
  const nombre = titulo.replace(/[\\/:*?"<>|]/g, '-') + '.pdf';
  descargaEmpieza(nombre);
  await new Promise((r) => requestAnimationFrame(() => setTimeout(r, 30)));
  const ruta = await api.guardarArchivo(nombre, await pdfDeHtml(html, titulo), 'application/pdf');
  return `Se descargó en PDF (${ruta})`;
}

export async function bajar(nombre: string, datos: Uint8Array): Promise<string> {
  return api.guardarExcel(nombre.replace(/[\\/:*?"<>|]/g, '-') + '.xlsx', datos);
}

/** Identificación corta de un animal para los documentos: registro, lomo o los últimos 4 del chip. */
export const identCorta = (a: Animal | undefined): string => (a ? a.rgd || a.la || a.rgn || a.lomo || (a.eid ? '…' + a.eid.slice(-4) : a.ternero) : '');
