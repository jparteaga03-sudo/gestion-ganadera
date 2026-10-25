// ASOCEBÚ en la base: documentos emitidos, estados de registro, sesiones de embriones y plantillas (filas ↔ objetos),
// y cómo se arma lo que se guarda.
import type { EstadoRegistro, SesionEmbriones } from '../../packages/reglas/src/asocebu.ts';
import * as api from './api.ts';
import { ahoraLocal, nuevoId } from './convertir.ts';

type Fila = Record<string, unknown>;
const txt = (v: unknown) => (v === null || v === undefined ? '' : String(v));
const n = (v: unknown) => (v === null || v === undefined || v === '' ? null : Number(v));
const json = <T>(v: unknown, def: T): T => { try { return typeof v === 'string' && v ? (JSON.parse(v) as T) : def; } catch { return def; } };

export interface DocumentoAso {
  id: string;
  tipo: 'CDS' | 'CDN';
  metodo: string;
  raza: string;
  numero: number | null;
  fecha: string | null;
  titulo: string;
  datos: Record<string, unknown>;
  claves: string[];
  creadoEn: string;
}
export interface EstadoAso extends EstadoRegistro { id: string }
export interface SesionAso extends SesionEmbriones { creadoEn: string }
export interface PlantillaAso { id: string; clave: string; nombreArchivo: string; contenido: string; creadoEn: string }

export interface DatosAsocebu {
  documentos: DocumentoAso[];
  estados: EstadoAso[];
  sesiones: SesionAso[];
  plantillas: PlantillaAso[];
}

const sesionDeFila = (f: Fila): SesionAso => ({
  id: txt(f.id), fechaOpu: f.fecha_opu ? txt(f.fecha_opu) : null, fechaFiv: f.fecha_fiv ? txt(f.fecha_fiv) : null, donanteId: txt(f.donante_id), donanteTxt: txt(f.donante_txt),
  toro: txt(f.toro), toroRgd: txt(f.toro_rgd), dosis: n(f.dosis), viables: n(f.viables), transferidos: n(f.transferidos), congelados: n(f.congelados), stock: n(f.stock),
  receptoras: json(f.receptoras, []), empresa: txt(f.empresa), nota: txt(f.nota), creadoEn: txt(f.creado_en),
});

/** Solo las sesiones de embriones (para la hoja de vida reproductiva de las receptoras, sin leer las plantillas). */
export async function leerSesionesFiv(): Promise<SesionAso[]> {
  return (await api.listarFilas('embriones_fiv')).map(sesionDeFila);
}

export async function leerAsocebu(): Promise<DatosAsocebu> {
  const [d, e, s, p] = await Promise.all(['asocebu_documentos', 'asocebu_estados', 'embriones_fiv', 'asocebu_plantillas'].map((t) => api.listarFilas(t)));
  return {
    documentos: d.map((f: Fila) => ({
      id: txt(f.id), tipo: txt(f.tipo) as 'CDS' | 'CDN', metodo: txt(f.metodo), raza: txt(f.raza), numero: n(f.numero), fecha: f.fecha ? txt(f.fecha) : null,
      titulo: txt(f.titulo), datos: json(f.datos, {}), claves: json<string[]>(f.claves, []), creadoEn: txt(f.creado_en),
    })),
    estados: e.map((f: Fila) => ({
      id: txt(f.id), animalId: txt(f.animal_id), etapa: txt(f.etapa), estado: txt(f.estado), motivo: txt(f.motivo), fecha: f.fecha ? txt(f.fecha) : null,
      adn: txt(f.adn), observacion: txt(f.observacion), origen: txt(f.origen), creadoEn: txt(f.creado_en),
    })),
    sesiones: s.map(sesionDeFila),
    plantillas: p.map((f: Fila) => ({ id: txt(f.id), clave: txt(f.clave), nombreArchivo: txt(f.nombre_archivo), contenido: txt(f.contenido), creadoEn: txt(f.creado_en) })),
  };
}

export type Equipo = { cabanaId: string; dispositivoId: string };
const comun = (eq: Equipo, cuando: string) => ({ cabana_id: eq.cabanaId, creado_en: cuando, creado_por: '', dispositivo_id: eq.dispositivoId, anulado: 0 });

export function filaDocumento(d: Omit<DocumentoAso, 'id' | 'creadoEn'>, eq: Equipo, cuando = ahoraLocal()): Fila {
  return { ...comun(eq, cuando), id: nuevoId(), tipo: d.tipo, metodo: d.metodo, raza: d.raza, numero: d.numero, fecha: d.fecha, titulo: d.titulo, datos: JSON.stringify(d.datos), claves: JSON.stringify(d.claves) };
}

export function filaEstado(e: Omit<EstadoRegistro, 'creadoEn'>, eq: Equipo, cuando = ahoraLocal()): Fila {
  return { ...comun(eq, cuando), id: nuevoId(), animal_id: e.animalId, etapa: e.etapa, estado: e.estado, motivo: e.motivo, fecha: e.fecha, adn: e.adn, observacion: e.observacion, origen: e.origen };
}

export function filaSesion(s: Omit<SesionEmbriones, 'id'> & { id?: string }, eq: Equipo, cuando = ahoraLocal()): Fila {
  return {
    ...comun(eq, cuando), id: s.id || nuevoId(), fecha_opu: s.fechaOpu, fecha_fiv: s.fechaFiv, donante_id: s.donanteId || null, donante_txt: s.donanteTxt, toro: s.toro, toro_rgd: s.toroRgd,
    dosis: s.dosis, viables: s.viables, transferidos: s.transferidos, congelados: s.congelados, stock: s.stock, receptoras: JSON.stringify(s.receptoras), empresa: s.empresa, nota: s.nota,
  };
}

export function filaPlantilla(clave: string, nombreArchivo: string, bytes: Uint8Array, eq: Equipo, cuando = ahoraLocal()): Fila {
  return { ...comun(eq, cuando), id: nuevoId(), clave, nombre_archivo: nombreArchivo, contenido: aBase64(bytes) };
}

export function aBase64(b: Uint8Array): string {
  let s = '';
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000));
  return btoa(s);
}
export function deBase64(t: string): Uint8Array {
  const s = atob(t);
  const b = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i);
  return b;
}

export function guardar(accion: string, op: { insertar?: Record<string, Fila[]>; anular?: Record<string, string[]>; anular_origen?: { tabla: string; origen: string } }) {
  return api.guardarAsocebu({ cuando: ahoraLocal(), usuario: '', accion, ...op });
}
