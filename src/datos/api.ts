// Acceso a la base. Dentro de la app de escritorio usa los comandos de Tauri (SQLite local);
// en un navegador común usa una base simulada en memoria, solo para probar pantallas.
import { invoke } from '@tauri-apps/api/core';
import type { DatosCampana, DatosCambios, DatosGuardar, DatosHistorial, DatosJornada, DatosPasadaGuardar, DatosProductos, DatosRefuerzo, DatosSanidad, DatosToros, DatosTrabajos } from './convertir.ts';
import {
  ahoraLocal, nuevoId, alertaSilenciadaDeFila, campanaDeFila, miembroDeFila, partoDeFila, animalDeFila, asocebuDeFila, eventoDeFila, eventoSanidadDeFila, eventoTrabajoDeFila, importacionDeFila, jornadaDeFila, pasadaDeFila, productoDeFila, toroDeFila,
} from './convertir.ts';
import type { Campana, MiembroCampana } from '../../packages/reglas/src/campanas.ts';
import type { Parto } from '../../packages/reglas/src/nacimientos.ts';
import type { PlanPesaje } from '../../packages/reglas/src/planes.ts';
import type {
  AlertaSilenciada, Animal, EventoRepro, EventoSanidad, EventoTrabajo, Importacion, Info, Jornada, Pasada, ProductoSanitario, RegistroAsocebuBD, Respaldo, ResultadoCambios, ResultadoGuardar,
  ResultadoHistorialGuardado, Toro,
} from './tipos.ts';
import type { ReglaVacuna } from '../../packages/reglas/src/vacunasObligatorias.ts';
import { reglaAFila, reglaDeFila } from '../../packages/reglas/src/vacunasObligatorias.ts';
import { simulado } from './simulado.ts';
import { descargaEmpieza, descargaFallo, descargaLista } from '../componentes/avisoDescarga.ts';

export const enEscritorio = typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;

type Fila = Record<string, unknown>;

/** Comandos que guardan algo (un aviso «✓ Guardado» lo confirma); la manga ya muestra su propio GUARDADO. */
const AVISA_GUARDADO = (cmd: string) => /^(guardar_|anular_|importar$|respaldo_crear$)/.test(cmd) && cmd !== 'guardar_pasada' && cmd !== 'anular_pasada';

async function llamar<T>(cmd: string, args?: Record<string, unknown>): Promise<T> {
  const r = enEscritorio ? await invoke<T>(cmd, args) : ((await simulado(cmd, args)) as T);
  if (AVISA_GUARDADO(cmd) && typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('app-guardado', { detail: cmd }));
  return r;
}

export async function info(): Promise<Info> {
  const r = await llamar<Fila>('info');
  return { ...(r as unknown as Info), ultimaImportacion: importacionDeFila(r.ultimaImportacion as Fila | null) };
}

export async function animales(): Promise<Animal[]> {
  return (await llamar<Fila[]>('listar', { tabla: 'animales' })).map(animalDeFila);
}

export async function registrosAsocebu(): Promise<RegistroAsocebuBD[]> {
  return (await llamar<Fila[]>('listar', { tabla: 'registros_asocebu' })).map(asocebuDeFila);
}

export async function importaciones(): Promise<Importacion[]> {
  return (await llamar<Fila[]>('listar', { tabla: 'importaciones' })).map((f) => importacionDeFila(f)!);
}

export async function eventosRepro(): Promise<EventoRepro[]> {
  return (await llamar<Fila[]>('listar', { tabla: 'eventos_repro' })).map(eventoDeFila);
}

export async function toros(): Promise<Toro[]> {
  return (await llamar<Fila[]>('listar', { tabla: 'toros' })).map(toroDeFila);
}

export async function productosSanitarios(): Promise<ProductoSanitario[]> {
  return (await llamar<Fila[]>('listar', { tabla: 'productos_sanitarios' })).map(productoDeFila);
}

export async function eventosSanidad(): Promise<EventoSanidad[]> {
  return (await llamar<Fila[]>('listar', { tabla: 'eventos_sanidad' })).map(eventoSanidadDeFila);
}

export async function eventosTrabajo(): Promise<EventoTrabajo[]> {
  return (await llamar<Fila[]>('listar', { tabla: 'eventos_trabajo' })).map(eventoTrabajoDeFila);
}

export function guardarTrabajos(datos: DatosTrabajos): Promise<{ insertados: number; anulados: number; respaldo?: string | null }> {
  return llamar('guardar_trabajos', { datos });
}

export async function alertasSilenciadas(): Promise<AlertaSilenciada[]> {
  return (await llamar<Fila[]>('listar', { tabla: 'alertas_silenciadas' })).map(alertaSilenciadaDeFila);
}

export interface Recordatorio { id: string; fecha: string; texto: string; hecho: boolean }

export async function recordatorios(): Promise<Recordatorio[]> {
  return (await llamar<Fila[]>('listar', { tabla: 'recordatorios' })).map((f) => ({ id: String(f.id), fecha: String(f.fecha), texto: String(f.texto ?? ''), hecho: Number(f.hecho) === 1 }));
}

/** Recordatorio nuevo, marcado como hecho (o no), o quitado. */
export function guardarRecordatorio(op: { nuevo: { id: string; fecha: string; texto: string; cabanaId: string; dispositivoId: string } } | { hecho: { id: string; hecho: boolean } } | { quitar: string }): Promise<{ id: string }> {
  const cuando = ahoraLocal();
  const datos: Record<string, unknown> = { cuando, usuario: '' };
  if ('nuevo' in op) datos.nuevo = { id: op.nuevo.id, cabana_id: op.nuevo.cabanaId, fecha: op.nuevo.fecha, texto: op.nuevo.texto, hecho: 0, creado_en: cuando, creado_por: '', dispositivo_id: op.nuevo.dispositivoId, anulado: 0 };
  else if ('hecho' in op) datos.hecho = op.hecho;
  else datos.quitar = op.quitar;
  return llamar('guardar_recordatorio', { datos });
}

/** Alerta para la próxima pasada de un animal por la manga (texto libre). */
export interface AlertaManga { id: string; animalId: string; texto: string; fecha: string; jornada: string; pasadaId: string; vista: boolean; vistaEn: string; vistaJornada: string; creadoEn: string }

export async function alertasManga(): Promise<AlertaManga[]> {
  return (await llamar<Fila[]>('listar', { tabla: 'alertas_manga' })).map((f) => ({
    id: String(f.id), animalId: String(f.animal_id), texto: String(f.texto ?? ''), fecha: String(f.fecha ?? ''), jornada: String(f.jornada ?? ''), pasadaId: String(f.pasada_id ?? ''),
    vista: Number(f.vista) === 1, vistaEn: String(f.vista_en ?? ''), vistaJornada: String(f.vista_jornada ?? ''), creadoEn: String(f.creado_en ?? ''),
  }));
}

/** Alerta nueva, marcada como vista (en la jornada de hoy) o quitada. */
export function guardarAlertaManga(op: { nueva: { id: string; animalId: string; texto: string; fecha: string; jornada: string; pasadaId: string; cabanaId: string; dispositivoId: string } } | { vista: { id: string; jornada: string } } | { quitar: string }): Promise<{ id: string }> {
  const cuando = ahoraLocal();
  const datos: Record<string, unknown> = { cuando, usuario: '' };
  if ('nueva' in op) {
    const n = op.nueva;
    datos.nueva = { id: n.id, cabana_id: n.cabanaId, animal_id: n.animalId, texto: n.texto, fecha: n.fecha, jornada: n.jornada, pasada_id: n.pasadaId, vista: 0, creado_en: cuando, creado_por: '', dispositivo_id: n.dispositivoId, anulado: 0 };
  } else if ('vista' in op) datos.vista = op.vista;
  else datos.quitar = op.quitar;
  return llamar('guardar_alerta_manga', { datos });
}

export function silenciarAlerta(datos: { cuando: string; usuario: string; silenciar: Fila }): Promise<{ id: string }> {
  return llamar('guardar_alerta', { datos });
}

export function reactivarAlerta(id: string): Promise<{ id: string }> {
  return llamar('guardar_alerta', { datos: { cuando: ahoraLocal(), usuario: '', reactivar: id } });
}

export async function partos(): Promise<Parto[]> {
  return (await llamar<Fila[]>('listar', { tabla: 'partos' })).map(partoDeFila);
}

export function guardarParto(datos: { cuando: string; usuario: string; parto: Fila }): Promise<{ id: string }> {
  return llamar('guardar_parto', { datos });
}

export function anularParto(id: string, motivo: string): Promise<{ id: string }> {
  return llamar('guardar_parto', { datos: { cuando: ahoraLocal(), usuario: '', anular: id, motivo } });
}

export async function campanas(): Promise<Campana[]> {
  return (await llamar<Fila[]>('listar', { tabla: 'campanas' })).map(campanaDeFila);
}

export async function miembrosCampanas(): Promise<MiembroCampana[]> {
  return (await llamar<Fila[]>('listar', { tabla: 'campana_animales' })).map(miembroDeFila);
}

export function guardarCampana(datos: DatosCampana): Promise<{ id: string; nueva: boolean; animales: number; cambiados: number }> {
  return llamar('guardar_campana', { datos });
}

/** PLANES DE PESAJE con sus animales (los de plan_animales vigentes). */
export async function planesPesaje(): Promise<PlanPesaje[]> {
  const [ps, ms] = await Promise.all([llamar<Fila[]>('listar', { tabla: 'planes_pesaje' }), llamar<Fila[]>('listar', { tabla: 'plan_animales' })]);
  const por = new Map<string, string[]>();
  for (const m of ms) por.set(String(m.plan_id), [...(por.get(String(m.plan_id)) ?? []), String(m.animal_id)]);
  return ps.map((f) => ({
    id: String(f.id), nombre: String(f.nombre ?? ''), frecuencia: Number(f.frecuencia) || 15, desde: String(f.desde ?? ''), hasta: f.hasta ? String(f.hasta) : null,
    peso: Number(f.peso ?? 1) === 1, cc: Number(f.cc ?? 0) === 1, nota: String(f.nota ?? ''), seleccion: String(f.seleccion ?? ''),
    estado: f.estado === 'terminado' ? 'terminado' : 'activo', animales: por.get(String(f.id)) ?? [],
  }));
}

/** Plan de pesaje nuevo (con sus animales) o cambios a uno (frecuencia, fechas, qué se registra, terminarlo…). */
export function guardarPlanPesaje(op: { nuevo: PlanPesaje; equipo: { cabanaId: string; dispositivoId: string } } | { cambio: Partial<PlanPesaje> & { id: string } }): Promise<{ id: string; nuevo: boolean; animales: number }> {
  const cuando = ahoraLocal();
  if ('nuevo' in op) {
    const p = op.nuevo;
    const comun = { cabana_id: op.equipo.cabanaId, creado_en: cuando, creado_por: '', dispositivo_id: op.equipo.dispositivoId, anulado: 0 };
    return llamar('guardar_plan_pesaje', { datos: {
      cuando, usuario: '',
      plan: { ...comun, id: p.id, nombre: p.nombre, frecuencia: p.frecuencia, desde: p.desde, hasta: p.hasta, peso: p.peso ? 1 : 0, cc: p.cc ? 1 : 0, nota: p.nota, seleccion: p.seleccion, estado: p.estado },
      animales: p.animales.map((a) => ({ ...comun, id: nuevoId(), plan_id: p.id, animal_id: a })),
    } });
  }
  const c = op.cambio;
  const plan: Fila = { id: c.id };
  for (const k of ['nombre', 'frecuencia', 'desde', 'hasta', 'nota', 'estado'] as const) if (c[k] !== undefined) plan[k] = c[k];
  if (c.peso !== undefined) plan.peso = c.peso ? 1 : 0;
  if (c.cc !== undefined) plan.cc = c.cc ? 1 : 0;
  return llamar('guardar_plan_pesaje', { datos: { cuando, usuario: '', plan } });
}

export async function jornadas(): Promise<Jornada[]> {
  return (await llamar<Fila[]>('listar', { tabla: 'jornadas' })).map(jornadaDeFila);
}

export async function pasadas(): Promise<Pasada[]> {
  return (await llamar<Fila[]>('listar', { tabla: 'pasadas' })).map(pasadaDeFila);
}

export function guardarJornada(datos: DatosJornada): Promise<{ id: string; nueva: boolean }> {
  return llamar('guardar_jornada', { datos });
}

export function guardarPasada(datos: DatosPasadaGuardar): Promise<{ id: string; eventos: number; anulados: number }> {
  return llamar('guardar_pasada', { datos });
}

/**
 * Eliminar jornadas o una campaña (v0.9.22): se anulan (no se borran) con todo lo cargado en ellas (pasadas, datos de la
 * manga, lo sanitario y las alertas dejadas); una campaña, también sus animales y todas sus jornadas.
 */
export function anularJornadas(op: { jornadas: string[]; campana?: string; motivo: string }): Promise<{ jornadas: number; pasadas: number; eventos: number; sanidad: number; campana: number }> {
  return llamar('anular_jornadas', { datos: { cuando: ahoraLocal(), usuario: '', jornadas: op.jornadas, campana: op.campana ?? '', motivo: op.motivo } });
}

export function anularPasada(id: string, motivo = ''): Promise<{ id: string; anulados: number }> {
  return llamar('anular_pasada', { datos: { cuando: ahoraLocal(), usuario: '', id, motivo } });
}

export function guardarSanidad(datos: DatosSanidad): Promise<{ insertados: number; anulados: number; productosNuevos: number; respaldo?: string | null }> {
  return llamar('guardar_sanidad', { datos });
}

export function guardarProductos(datos: DatosProductos): Promise<{ nuevos: number; cambiados: number }> {
  return llamar('guardar_productos', { datos });
}

/** Resultados de pruebas cargados después de la manga (Negativo, Positivo, Sospechoso o vacío = sin resultado). */
export function guardarResultadosPruebas(resultados: { id: string; resultado: string; nota: string }[]): Promise<{ cambiados: number }> {
  return llamar('guardar_resultados_pruebas', { datos: { cuando: ahoraLocal(), usuario: '', resultados } });
}

export function guardarRefuerzo(datos: DatosRefuerzo): Promise<{ cambiados: number }> {
  return llamar('guardar_refuerzo', { datos });
}

export function guardarHistorial(datos: DatosHistorial): Promise<ResultadoHistorialGuardado> {
  return llamar<ResultadoHistorialGuardado>('guardar_historial', { datos });
}

export function guardarToros(datos: DatosToros): Promise<{ cambiados: number }> {
  return llamar<{ cambiados: number }>('guardar_toros', { datos });
}

/** Guarda un Excel exportado: en la app, en la carpeta Descargas sin pisar otro (devuelve la ruta); en el navegador, lo descarga. */
export function guardarExcel(nombre: string, datos: Uint8Array): Promise<string> {
  return guardarArchivo(nombre, datos, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
}

/** Guarda un archivo cualquiera (imagen, PDF…) en Descargas; en el navegador, lo descarga. */
export async function guardarArchivo(nombre: string, datos: Uint8Array, tipo: string): Promise<string> {
  // v0.9.22: aviso animado «Preparando…» → «✓ Descargado: nombre» en todas las descargas
  descargaEmpieza(nombre);
  try {
    const ruta = await guardarSinAviso(nombre, datos, tipo);
    descargaLista(nombre, ruta);
    return ruta;
  } catch (err) {
    descargaFallo(textoError(err));
    throw err;
  }
}
async function guardarSinAviso(nombre: string, datos: Uint8Array, tipo: string): Promise<string> {
  if (enEscritorio) return invoke<string>('guardar_archivo', { nombre, datos: Array.from(datos) });
  const url = URL.createObjectURL(new Blob([new Uint8Array(datos)], { type: tipo }));
  const a = document.createElement('a');
  a.href = url;
  a.download = nombre;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
  return 'Descargas · ' + nombre;
}

export function guardarImportacion(datos: DatosGuardar): Promise<ResultadoGuardar> {
  return llamar<ResultadoGuardar>('importar', { datos });
}

export function guardarCambios(datos: DatosCambios): Promise<ResultadoCambios> {
  return llamar<ResultadoCambios>('guardar_cambios', { datos });
}

export function crearRespaldo(nombre: string): Promise<string> {
  return llamar<string>('respaldo_crear', { nombre });
}

export function respaldoDiario(fecha: string): Promise<string | null> {
  return llamar<string | null>('respaldo_diario', { fecha });
}

export function respaldos(): Promise<Respaldo[]> {
  return llamar<Respaldo[]>('respaldos_listar');
}

/** Texto del error que devuelve Rust o JavaScript. */
export function textoError(err: unknown): string {
  if (typeof err === 'string') return err;
  if (err instanceof Error) return err.message;
  return JSON.stringify(err);
}

/** v0.9.22 ASISTENCIAS: ediciones de ANIMALES que cambiaron la tropa (auditoría, solo lectura). Una app vieja no la tiene. */
export async function auditoriaTropas(): Promise<{ id: number | string; fecha: string; usuario: string; registro_id: string; detalle: string }[]> {
  try {
    return (await llamar<Fila[]>('listar', { tabla: 'auditoria_lotes' })).map((f) => ({ id: f.id as number, fecha: String(f.fecha ?? ''), usuario: String(f.usuario ?? ''), registro_id: String(f.registro_id ?? ''), detalle: String(f.detalle ?? '') }));
  } catch {
    return [];
  }
}

/** 23/11/2026: ediciones de ANIMALES que cambiaron el estado reproductivo (para saber desde cuándo dice lo que dice la ficha). */
export async function auditoriaRepro(): Promise<{ fecha: string; registro_id: string; detalle: string }[]> {
  try {
    return (await llamar<Fila[]>('listar', { tabla: 'auditoria_repro' })).map((f) => ({ fecha: String(f.fecha ?? ''), registro_id: String(f.registro_id ?? ''), detalle: String(f.detalle ?? '') }));
  } catch {
    return [];
  }
}

/** Filas de una tabla tal como vienen de la base (ASOCEBÚ las convierte en src/datos/asocebu.ts). */
export function listarFilas(tabla: string): Promise<Fila[]> {
  return llamar<Fila[]>('listar', { tabla });
}

/** ASOCEBÚ: inserta y anula filas de sus tablas (documentos, estados, embriones, plantillas) en una sola vez. */
export function guardarAsocebu(datos: { cuando: string; usuario: string; accion: string; insertar?: Record<string, Fila[]>; anular?: Record<string, string[]>; anular_origen?: { tabla: string; origen: string } }): Promise<{ insertados: number; anulados: number }> {
  return llamar('guardar_asocebu', { datos });
}

// ---------------------------------------------------------------- vacunas obligatorias (v0.9)

/** Reglas de vacunas obligatorias de SANIDAD (el calendario viene sembrado por la migración 0019). */
export async function vacunasObligatorias(): Promise<ReglaVacuna[]> {
  return (await llamar<Fila[]>('listar', { tabla: 'vacunas_obligatorias' })).map(reglaDeFila);
}

/** Regla nueva, cambiada (todas sus columnas editables) o quitada (queda anulada). */
export function guardarVacunaObligatoria(op: { nueva: ReglaVacuna; cabanaId: string; dispositivoId: string } | { cambio: ReglaVacuna } | { quitar: string }): Promise<{ id: string }> {
  const cuando = ahoraLocal();
  const datos: Record<string, unknown> = { cuando, usuario: '' };
  if ('nueva' in op) datos.nueva = { id: op.nueva.id, cabana_id: op.cabanaId, ...reglaAFila(op.nueva), creado_en: cuando, creado_por: '', dispositivo_id: op.dispositivoId, anulado: 0 };
  else if ('cambio' in op) datos.cambio = { id: op.cambio.id, ...reglaAFila(op.cambio) };
  else datos.quitar = op.quitar;
  return llamar('guardar_vacuna_obligatoria', { datos });
}
