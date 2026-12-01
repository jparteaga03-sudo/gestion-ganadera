// Conversión entre el resultado del importador y las filas de la base (columnas en snake_case).
import type { ResultadoImportacion } from '../../packages/reglas/src/importador.ts';
import type { AnimalHistorial, EventoExcel, ResultadoHistorial } from '../../packages/reglas/src/historial.ts';
import { historialDelExcel } from '../../packages/reglas/src/historial.ts';
import type { EventoTrabajo as EventoTrabajoExcel } from '../../packages/reglas/src/pesajes.ts';
import type { Jornada, Pasada } from '../../packages/reglas/src/jornada.ts';
import type { Campana, MiembroCampana } from '../../packages/reglas/src/campanas.ts';
import type { CriaParto, Parto } from '../../packages/reglas/src/nacimientos.ts';
import { eventosDePasada, trabajosDePasada } from '../../packages/reglas/src/jornada.ts';
import { sanidadDePasada } from '../../packages/reglas/src/tipoTrabajo.ts';
import type { EventoSanitario } from '../../packages/reglas/src/sanidad.ts';
import { fmt as fmtFecha, numNorm, regNorm } from '../../packages/reglas/src/texto.ts';
import { textoGestacion } from '../../packages/reglas/src/gestacion.ts';
import { PRODUCTOS_BASE, productoBase } from '../../packages/reglas/src/sanidad.ts';
import type { AlertaSilenciada, Animal, EventoRepro, EventoSanidad, EventoTrabajo, Importacion, ProductoSanitario, RegistroAsocebuBD, Toro } from './tipos.ts';

type Fila = Record<string, unknown>;

/** Versión de la app que hizo la importación (las de la 0.1 leían columnas fijas). */
export const VERSION_APP = '0.9.51';

/** Identificador único (UUID v4) con crypto.getRandomValues. */
export function nuevoId(): string {
  const b = new Uint8Array(16);
  crypto.getRandomValues(b);
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

/** Fecha y hora local: 2026-10-14T09:30:05 */
export function ahoraLocal(): string {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
}

export interface DatosGuardar {
  cuando: string;
  usuario: string;
  importaciones: Fila[];
  animales: Fila[];
  funciones: Fila[];
  registros_asocebu: Fila[];
  toros: Fila[];
  eventos_repro: Fila[];
  /** Qué animal nuevo sigue a cada animal anterior (lo cargado en la manga lo sigue). */
  reenlaces: { antes: string; despues: string }[];
}

type Comun = { cabana_id: string; creado_en: string; creado_por: string; dispositivo_id: string; anulado: number };

/** Primera columna de trabajos del Excel: la que sigue a ESTADO REPRODUCTIVO (o a la última columna conocida). */
export function inicioTrabajos(mapa: Partial<Record<string, number | null>>): number {
  const ult = mapa.repro ?? mapa.servicio ?? mapa.fpp ?? mapa.sexo ?? null;
  return ult === null || ult === undefined ? 0 : ult + 1;
}

/** Eventos del historial leído del Excel → filas de eventos_repro. `idDe` da el id del animal para cada clave. */
export function filasHistorial(h: ResultadoHistorial, idDe: (clave: string) => string | undefined, importacionId: string, comun: Comun): Fila[] {
  const ids = h.eventos.map(() => nuevoId());
  const filas: Fila[] = [];
  h.eventos.forEach((ev, k) => {
    const animalId = idDe(ev.animal);
    if (!animalId) return;
    filas.push({
      ...comun, id: ids[k], animal_id: animalId, importacion_id: importacionId, fecha: ev.fecha, fecha_aprox: ev.fechaAprox ? 1 : 0,
      tipo: ev.tipo, titulo: ev.titulo, resultado: ev.resultado, toro: ev.toro, donante: ev.donante,
      donante_id: ev.donanteAnimal ? idDe(ev.donanteAnimal) ?? null : null, sexo_feto: ev.sexoFeto, raza_esperada: '', empresa: ev.empresa ?? '',
      programa: ev.programa, detalle: ev.detalle, viene_de: ev.vieneDe !== null ? ids[ev.vieneDe] : null, origen: ev.origen,
      datos: ev.datos && Object.keys(ev.datos).length ? JSON.stringify(ev.datos) : null,
    });
  });
  return filas;
}

/** Historial reproductivo de los datos ya guardados (sin volver a importar): usa las celdas originales de cada animal. */
export function historialDeLaBase(animales: Animal[], imp: Importacion, toros: Toro[]): ResultadoHistorial {
  const delImp = animales.filter((a) => a.importacionId === imp.id);
  const datos: AnimalHistorial[] = delImp.map((a) => ({
    clave: a.id, origen: a.origen, estado: a.estado, estadoRepro: a.estadoRepro, fechaServicio: a.fechaServicio,
    partoProbable: a.partoProbable, rgn: a.rgn, rgd: a.rgd, la: a.la,
  }));
  return historialDelExcel(imp.encabezados, datos, {
    hoy: imp.fecha, inicio: inicioTrabajos(imp.mapa), toros: Object.fromEntries(toros.map((t) => [t.clave, t.nombre])),
  });
}

export interface DatosHistorial {
  cuando: string;
  usuario: string;
  importacion_id: string;
  eventos: Fila[];
  /** Origen de los eventos que se reemplazan («Excel», «Planilla de donantes»); vacío = solo agregar. */
  anular_origen?: string;
  /** Cómo queda en la auditoría. */
  accion?: string;
}

type Equipo = { cabanaId: string; dispositivoId: string };
const comunDe = (equipo: Equipo, cuando: string) => ({ cabana_id: equipo.cabanaId, creado_en: cuando, creado_por: '', dispositivo_id: equipo.dispositivoId, anulado: 0 });

export function datosHistorial(h: ResultadoHistorial, imp: Importacion, equipo: Equipo): DatosHistorial {
  const cuando = ahoraLocal();
  return { cuando, usuario: '', importacion_id: imp.id, eventos: filasHistorial(h, (clave) => clave, imp.id, comunDe(equipo, cuando)), anular_origen: 'Excel', accion: 'pasar_historial' };
}

/** Aspiraciones de la planilla de donantes: reemplazan las que se pasaron antes de la misma planilla. */
export function datosAspiraciones(eventos: EventoExcel[], imp: Importacion, equipo: Equipo): DatosHistorial {
  const cuando = ahoraLocal();
  const h: ResultadoHistorial = { eventos, programas: [], sinUsar: [], valoresRaros: [], puntosDePartida: 0 };
  return {
    cuando, usuario: '', importacion_id: imp.id, eventos: filasHistorial(h, (clave) => clave, imp.id, comunDe(equipo, cuando)),
    anular_origen: 'Planilla de donantes', accion: 'pasar_aspiraciones',
  };
}

/** Un evento suelto anotado a mano (por ejemplo, la inseminación de una vaca que llegó preñada): solo se agrega. */
export function datosEventoSuelto(ev: EventoExcel, imp: Importacion, equipo: Equipo): DatosHistorial {
  const cuando = ahoraLocal();
  const h: ResultadoHistorial = { eventos: [ev], programas: [], sinUsar: [], valoresRaros: [], puntosDePartida: 0 };
  return { cuando, usuario: '', importacion_id: imp.id, eventos: filasHistorial(h, (clave) => clave, imp.id, comunDe(equipo, cuando)), anular_origen: '', accion: 'agregar_evento' };
}

// ---------------------------------------------------------------- sanidad

export interface DatosSanidad {
  cuando: string;
  usuario: string;
  importacion_id: string;
  /** Productos que todavía no están en la base (si ya hay uno con la misma clave, la base usa ese). */
  productos: Fila[];
  eventos: Fila[];
  /** «Excel»: reemplaza lo pasado antes de esa importación; vacío: solo agrega. */
  anular_origen: string;
  accion: string;
  /** Lo elegido para cada columna (JSON), para la próxima vez. */
  preferencias?: string;
}

/**
 * Lo sanitario leído del Excel → filas para guardar. Cada producto se busca por su clave entre los de la base; los que
 * faltan se agregan con lo que se sabe (nombre, tipo, laboratorio); la dosis y el retiro se anotan después.
 */
export function datosSanidad(
  eventos: EventoSanitario[], productos: ProductoSanitario[], imp: Importacion, equipo: Equipo, preferencias: string,
): DatosSanidad {
  const cuando = ahoraLocal();
  const comun = comunDe(equipo, cuando);
  const porClave = new Map(productos.map((p) => [p.clave, p]));
  const nuevos: Fila[] = [];
  const idDe = (clave: string): { id: string; nombre: string } => {
    const ya = porClave.get(clave);
    if (ya) return { id: ya.id, nombre: ya.nombre };
    const b = productoBase(clave);
    const id = nuevoId();
    const nombre = b?.nombre ?? clave;
    nuevos.push({ ...comun, id, clave, nombre, tipo: b?.tipo ?? 'Vacuna', laboratorio: b?.laboratorio ?? '', dosis: '', retiro_leche: null, retiro_carne: null, nota: '' });
    porClave.set(clave, { id, clave, nombre, tipo: b?.tipo ?? 'Vacuna', laboratorio: b?.laboratorio ?? '', dosis: '', retiroLeche: null, retiroCarne: null, nota: '' });
    return { id, nombre };
  };
  const filas: Fila[] = eventos.map((ev) => {
    const p = idDe(ev.producto);
    return {
      ...comun, id: nuevoId(), animal_id: ev.animal, importacion_id: imp.id, producto_id: p.id, fecha: ev.fecha, fecha_aprox: ev.fechaAprox ? 1 : 0,
      tipo: ev.tipo, producto: p.nombre, trabajo: ev.trabajo, resultado: ev.resultado, motivo: ev.motivo, dosis: '',
      repetir_dias: ev.repetirDias, detalle: ev.detalle, origen: ev.origen,
    };
  });
  return { cuando, usuario: '', importacion_id: imp.id, productos: nuevos, eventos: filas, anular_origen: 'Excel', accion: 'pasar_sanidad', preferencias };
}

export interface DatosTrabajos {
  cuando: string;
  usuario: string;
  importacion_id: string;
  eventos: Fila[];
  /** «Excel»: reemplaza lo pasado antes de esa importación; vacío: solo agrega. */
  anular_origen: string;
  accion: string;
  /** Lo elegido para cada columna (JSON), para la próxima vez. */
  preferencias?: string;
  /** Quitar datos de un control (ids de eventos_trabajo) con su motivo. */
  anular_ids?: string[];
  motivo?: string;
  /** Vacas quitadas de controles lecheros («animalId|fecha», JSON): no vuelven al pasar otra vez el Excel. */
  leche_quitados?: string;
  /** 01/12/2026: nombres de las cruzas de razas (JSON). */
  cruzas_raza?: string;
}

/** Los pesos, condiciones, calificaciones y asistencias leídos del Excel → filas de eventos_trabajo. */
export function datosTrabajos(eventos: EventoTrabajoExcel[], imp: Importacion, equipo: Equipo, preferencias: string): DatosTrabajos {
  const cuando = ahoraLocal();
  const comun = comunDe(equipo, cuando);
  const filas: Fila[] = eventos.map((ev) => ({
    ...comun, id: nuevoId(), animal_id: ev.animal, importacion_id: imp.id, fecha: ev.fecha, fecha_aprox: ev.fechaAprox ? 1 : 0,
    tipo: ev.tipo, trabajo: ev.trabajo, valor: ev.valor, texto: ev.texto, nota: ev.nota, resultado: ev.resultado, origen: ev.origen,
    ...(ev.datos ? { datos: JSON.stringify(ev.datos) } : {}),
  }));
  return { cuando, usuario: '', importacion_id: imp.id, eventos: filas, anular_origen: 'Excel', accion: 'pasar_pesos', preferencias };
}

/**
 * La gestación que estimó el veterinario al palpar, anotada fuera de la manga (lápiz o historial): un diagnóstico
 * «Preñada» con los días estimados. Origen «Manga …» para que sobreviva a una importación nueva y siga al animal.
 */
export function datosGestacionEstimada(animalId: string, palpacion: string, dias: number, servicio: string, imp: string | null, equipo: Equipo): DatosTrabajos {
  const cuando = ahoraLocal();
  const comun = comunDe(equipo, cuando);
  return {
    cuando, usuario: '', importacion_id: imp ?? '', anular_origen: '', accion: 'gestacion_estimada',
    eventos: [{
      ...comun, id: nuevoId(), animal_id: animalId, importacion_id: imp, fecha: palpacion, fecha_aprox: 0, tipo: 'diagnostico',
      trabajo: `Palpación · ${fmtFecha(palpacion)}`, valor: dias, texto: 'Preñada', resultado: 'Preñada',
      nota: `Gestación estimada al palpar: ${textoGestacion(dias)}`, origen: 'Manga · Gestación estimada (anotada a mano)',
      datos: JSON.stringify({ gestacionDias: dias, servicioEstimado: servicio }),
    }],
  };
}

/**
 * v0.9.21: datos anotados en la app fuera de la manga (estado productivo corregido con el lápiz, casos sanitarios
 * abiertos o resueltos desde SANIDAD). Origen «Manga · …» para que sobrevivan a una importación nueva y sigan al animal.
 */
export function datosAnotados(l: { animalId: string; fecha: string; tipo: string; texto: string; nota: string; resultado?: string; datos?: Record<string, unknown> }[], origen: string, accion: string, imp: string | null, equipo: Equipo): DatosTrabajos {
  const cuando = ahoraLocal();
  const comun = comunDe(equipo, cuando);
  return {
    cuando, usuario: '', importacion_id: imp ?? '', anular_origen: '', accion,
    eventos: l.map((x) => ({
      ...comun, id: nuevoId(), animal_id: x.animalId, importacion_id: imp, fecha: x.fecha, fecha_aprox: 0, tipo: x.tipo, trabajo: '', valor: null,
      texto: x.texto, nota: x.nota, resultado: x.resultado ?? '', origen: `Manga · ${origen}`, ...(x.datos ? { datos: JSON.stringify(x.datos) } : {}),
    })),
  };
}

/**
 * Toros asignados (desde REPRODUCCIÓN › Toros asignados o la manga): un evento «toro» por vaca con origen «Manga …» (así
 * sobrevive a una importación nueva). Un toro vacío quita la asignación.
 */
export function datosToroAsignado(l: { animalId: string; toro: string; semen?: string }[], fecha: string, origen: string, imp: string | null, equipo: Equipo): DatosTrabajos {
  const cuando = ahoraLocal();
  const comun = comunDe(equipo, cuando);
  return {
    cuando, usuario: '', importacion_id: imp ?? '', anular_origen: '', accion: 'toro_asignado',
    eventos: l.map((x) => ({
      ...comun, id: nuevoId(), animal_id: x.animalId, importacion_id: imp, fecha, fecha_aprox: 0, tipo: 'toro',
      trabajo: 'Toro asignado', valor: null, texto: x.toro, nota: x.toro && x.semen ? `Semen ${x.semen.toLowerCase()}` : '', resultado: x.toro ? 'Asignado' : 'Quitado',
      ...(x.toro && x.semen ? { datos: JSON.stringify({ semen: x.semen }) } : {}), origen: origen.startsWith('Manga') ? origen + ' · Toro asignado' : 'Manga · ' + origen,
    })),
  };
}

/** Quitar datos cargados en la app (pesos, condición, leche, diagnósticos de la manga): se anulan con su motivo. */
export function datosQuitarTrabajos(ids: string[], motivo: string): DatosTrabajos {
  return { cuando: ahoraLocal(), usuario: '', importacion_id: '', eventos: [], anular_origen: '', accion: 'quitar_dato', anular_ids: ids, motivo };
}

/** Los controles lecheros de la hoja LECHERÍA → eventos «leche»; reemplazan los pasados antes para esa importación. */
export function datosLeche(eventos: EventoTrabajoExcel[], imp: Importacion, equipo: Equipo): DatosTrabajos {
  const d = datosTrabajos(eventos, imp, equipo, '');
  delete d.preferencias;
  return { ...d, anular_origen: 'Leche · Excel', accion: 'pasar_leche' };
}

export function eventoTrabajoDeFila(f: Fila): EventoTrabajo {
  return {
    id: txt(f.id), animalId: txt(f.animal_id), importacionId: txt(f.importacion_id), pasadaId: txt(f.pasada_id), fecha: fecha(f.fecha), fechaAprox: Number(f.fecha_aprox) === 1,
    tipo: txt(f.tipo), trabajo: txt(f.trabajo), valor: numONull(f.valor), texto: txt(f.texto), nota: txt(f.nota), resultado: txt(f.resultado), origen: txt(f.origen),
    datos: f.datos ? json<Record<string, unknown> | null>(f.datos, null) : null,
  };
}

/** Productos de la base, o los conocidos del Excel si todavía no hay ninguno guardado (para elegir en las listas). */
export function productosParaElegir(productos: ProductoSanitario[]): { clave: string; nombre: string; tipo: string }[] {
  const m = new Map<string, { clave: string; nombre: string; tipo: string }>();
  for (const p of PRODUCTOS_BASE) m.set(p.clave, { clave: p.clave, nombre: p.nombre, tipo: p.tipo });
  for (const p of productos) m.set(p.clave, { clave: p.clave, nombre: p.nombre, tipo: p.tipo });
  return [...m.values()];
}

export interface DatosProductos {
  cuando: string;
  usuario: string;
  nuevos: Fila[];
  cambios: { id: string; despues: Fila }[];
}

export interface DatosRefuerzo {
  cuando: string;
  usuario: string;
  trabajo: string;
  producto_id: string;
  repetir_dias: number | null;
}

const numONull = (v: unknown) => (v === null || v === undefined || v === '' ? null : Number(v));

export function productoDeFila(f: Fila): ProductoSanitario {
  return {
    id: txt(f.id), clave: txt(f.clave), nombre: txt(f.nombre), tipo: txt(f.tipo), laboratorio: txt(f.laboratorio), dosis: txt(f.dosis),
    retiroLeche: numONull(f.retiro_leche), retiroCarne: numONull(f.retiro_carne), nota: txt(f.nota),
  };
}

export function eventoSanidadDeFila(f: Fila): EventoSanidad {
  return {
    id: txt(f.id), animalId: txt(f.animal_id), importacionId: txt(f.importacion_id), productoId: txt(f.producto_id), fecha: fecha(f.fecha),
    fechaAprox: Number(f.fecha_aprox) === 1, tipo: txt(f.tipo), producto: txt(f.producto), trabajo: txt(f.trabajo), resultado: txt(f.resultado),
    motivo: txt(f.motivo), dosis: txt(f.dosis), repetirDias: numONull(f.repetir_dias), detalle: txt(f.detalle), origen: txt(f.origen),
    datos: json<Record<string, unknown> | null>(f.datos, null),
  };
}

export interface DatosToros {
  cuando: string;
  usuario: string;
  /** Cambios de un toro (v0.9.27: nombre, rgd, raza, tipo, nota, escrito_como, quitado; con `motivo` al quitar). */
  cambios: ({ id: string; motivo?: string } & Partial<Record<'nombre' | 'rgd' | 'raza' | 'tipo' | 'nota' | 'escrito_como' | 'proporcion', string> & { quitado: number }>)[];
  /** Toros que todavía no están en el catálogo (se agregan con su RGD). */
  nuevos?: Fila[];
}

export function filasParaGuardar(
  r: ResultadoImportacion,
  archivos: { inventario: string; asocebu: string },
  equipo: { cabanaId: string; dispositivoId: string },
  anteriores: Animal[] = [],
): DatosGuardar {
  const cuando = ahoraLocal();
  const comun = { cabana_id: equipo.cabanaId, creado_en: cuando, creado_por: '', dispositivo_id: equipo.dispositivoId, anulado: 0 };
  const impId = nuevoId();
  const idPorFila = new Map<number, string>();
  const animales: Fila[] = r.animales.map((a) => {
    const id = nuevoId();
    idPorFila.set(a.fila, id);
    return {
      ...comun, id, importacion_id: impId, fila_excel: a.fila, identificacion: a.identificacion, eid: a.eid, eid4: a.eid4, lomo: a.lomo,
      ternero: a.ternero, raza: a.raza, mocho: a.mocho ? 1 : 0, grado: a.grado, sexo: a.sexo, categoria: a.categoria, lote: a.lote,
      estado: a.estado, rgn: a.rgn, rgd: a.rgd, registro_la: a.la,
      tipo_registro: a.tipoRegistro, num_registro: a.numRegistro, resultado_asocebu: a.resultadoAsocebu, arete_a: a.areteA,
      madre_eid: a.madreEid, madre_lid: a.madreLid, madre: a.madre, donante: a.donante, padre: a.padre, estado_repro: a.estadoRepro, fecha_servicio: a.fechaServicio,
      parto_probable: a.partoProbable, ultimo_trabajo: a.ultimoTrabajo, nacimiento: a.nacimiento, nota: a.nota, baja: a.baja,
      baja_fecha: a.bajaFecha, baja_fecha_aprox: a.bajaFechaAprox ? 1 : 0, baja_causa: a.bajaCausa,
      baja_destino: a.bajaDestino, baja_comprador: a.bajaComprador, baja_peso: a.bajaPeso, baja_precio: a.bajaPrecio,
      peso_nacimiento: a.pesoNacimiento, separado_madre: a.separadoMadre ? 1 : 0, carimbo: a.carimbo ?? null, nombre: a.nombre ?? '',
      alertas_importacion: JSON.stringify(a.alertas), origen: JSON.stringify(a.origen),
    };
  });
  const funciones: Fila[] = r.animales.flatMap((a) =>
    a.funciones.map((f) => ({ ...comun, id: nuevoId(), animal_id: idPorFila.get(a.fila)!, funcion: f, desde: r.hoy, hasta: null, origen: 'importación' })),
  );
  const registros_asocebu: Fila[] = r.asocebu.map((x) => ({
    ...comun, id: nuevoId(), importacion_id: impId, animal_id: x.filaAnimal !== null ? idPorFila.get(x.filaAnimal) ?? null : null,
    hoja: x.hoja, fila: x.fila, ternero: x.ternero, registro: x.registro, arete: x.arete, estado_registro: x.estadoRegistro,
    ubicacion: x.ubicacion, sexo: x.sexo, nacimiento: x.nacimiento, padre: x.padre, receptora: x.receptora, madre: x.madre, fiv: x.fiv,
    proporcion: x.proporcion, adn: x.adn, tatuaje: x.tatuaje, evaluacion: x.evaluacion, estado: x.estado, resultado: x.resultado,
    muerto: x.muerto ? 1 : 0, fecha_registro: x.fechaRegistro, por: x.por, cambios: JSON.stringify(x.cambios), nota: x.nota,
    datos: JSON.stringify({ nacimiento: x.nacimientoTxt, fechaRegistro: x.fechaRegistroTxt }),
  }));
  const toros: Fila[] = r.toros.map((t) => ({
    ...comun, id: nuevoId(), importacion_id: impId, clave: t.clave, nombre: t.nombre, escrito_como: JSON.stringify(t.escritoComo), veces: t.veces,
  }));
  const importaciones: Fila[] = [{
    ...comun, id: impId, fecha: r.hoy, archivo_inventario: archivos.inventario, archivo_asocebu: archivos.asocebu,
    resumen: JSON.stringify(r.resumen), avisos: JSON.stringify(r.avisos), encabezados: JSON.stringify(r.encabezados),
    version_app: VERSION_APP, columnas: JSON.stringify(r.columnas),
  }];
  // historial reproductivo de las columnas de IATF, FIV, controles y diagnósticos
  const historial = historialDelExcel(
    r.encabezados,
    r.animales.map((a) => ({
      clave: String(a.fila), origen: a.origen, estado: a.estado, estadoRepro: a.estadoRepro, fechaServicio: a.fechaServicio,
      partoProbable: a.partoProbable, rgn: a.rgn, rgd: a.rgd, la: a.la,
    })),
    { hoy: r.hoy, inicio: inicioTrabajos(r.columnas.mapa), toros: Object.fromEntries(r.toros.map((t) => [t.clave, t.nombre])) },
  );
  const eventos_repro = filasHistorial(historial, (clave) => idPorFila.get(Number(clave)), impId, comun);
  const reenlaces = reenlacesDeImportacion(anteriores, r.animales.map((a) => ({
    id: idPorFila.get(a.fila)!, eid: a.eid, eid4: a.eid4, lomo: a.lomo, ternero: a.ternero, numRegistro: a.numRegistro, areteA: a.areteA,
  })));
  return { cuando, usuario: '', importaciones, animales, funciones, registros_asocebu, toros, eventos_repro, reenlaces };
}

const txt = (v: unknown) => (v === null || v === undefined ? '' : String(v));
const fecha = (v: unknown) => (typeof v === 'string' && v ? v : null);
function json<T>(v: unknown, def: T): T {
  if (typeof v !== 'string' || !v) return def;
  try {
    return JSON.parse(v) as T;
  } catch {
    return def;
  }
}

export function animalDeFila(f: Fila): Animal {
  return {
    id: txt(f.id), importacionId: txt(f.importacion_id), fila: Number(f.fila_excel ?? 0), identificacion: txt(f.identificacion),
    eid: txt(f.eid), eid4: txt(f.eid4), lomo: txt(f.lomo), ternero: txt(f.ternero), raza: txt(f.raza), mocho: Number(f.mocho) === 1,
    grado: txt(f.grado), sexo: txt(f.sexo), categoria: txt(f.categoria), funciones: json<string[]>(f.funciones, []), lote: txt(f.lote),
    estado: txt(f.estado), rgn: txt(f.rgn), rgd: txt(f.rgd), la: txt(f.registro_la), madreEid: txt(f.madre_eid), madreLid: txt(f.madre_lid),
    tipoRegistro: txt(f.tipo_registro), numRegistro: txt(f.num_registro), resultadoAsocebu: txt(f.resultado_asocebu),
    areteA: txt(f.arete_a), madre: txt(f.madre), donante: txt(f.donante), padre: txt(f.padre), estadoRepro: txt(f.estado_repro),
    fechaServicio: fecha(f.fecha_servicio), partoProbable: fecha(f.parto_probable), ultimoTrabajo: fecha(f.ultimo_trabajo),
    nacimiento: fecha(f.nacimiento), nota: txt(f.nota), baja: txt(f.baja), bajaFecha: fecha(f.baja_fecha), bajaFechaAprox: Number(f.baja_fecha_aprox) === 1,
    bajaCausa: txt(f.baja_causa), bajaDestino: txt(f.baja_destino), bajaComprador: txt(f.baja_comprador), bajaPeso: numONull(f.baja_peso), bajaPrecio: numONull(f.baja_precio),
    pesoNacimiento: numONull(f.peso_nacimiento), separadoMadre: Number(f.separado_madre) === 1,
    procedencia: txt(f.procedencia), marca: txt(f.marca), fechaIngreso: fecha(f.fecha_ingreso), carimbo: numONull(f.carimbo), nombre: txt(f.nombre),
    alertasImportacion: json<string[]>(f.alertas_importacion, []),
    origen: json(f.origen, []),
  };
}

export function asocebuDeFila(f: Fila): RegistroAsocebuBD {
  return {
    id: txt(f.id), animalId: f.animal_id ? txt(f.animal_id) : null, hoja: txt(f.hoja), fila: Number(f.fila ?? 0), ternero: txt(f.ternero),
    registro: txt(f.registro), arete: txt(f.arete), estadoRegistro: txt(f.estado_registro), ubicacion: txt(f.ubicacion),
    evaluacion: txt(f.evaluacion), estado: txt(f.estado), resultado: txt(f.resultado), muerto: Number(f.muerto) === 1,
    proporcion: txt(f.proporcion), fechaRegistro: fecha(f.fecha_registro), nacimiento: fecha(f.nacimiento), padre: txt(f.padre),
    madre: txt(f.madre), receptora: txt(f.receptora), fiv: txt(f.fiv), cambios: json<string[]>(f.cambios, []), nota: txt(f.nota),
  };
}

export function importacionDeFila(f: Fila | null | undefined): Importacion | null {
  if (!f) return null;
  return {
    id: txt(f.id), fecha: txt(f.fecha), archivoInventario: txt(f.archivo_inventario), archivoAsocebu: txt(f.archivo_asocebu),
    resumen: json(f.resumen, {} as Importacion['resumen']), avisos: json(f.avisos, []),
    encabezados: json(f.encabezados, { grupos: [], titulos: [] }), creadoEn: txt(f.creado_en),
    versionApp: txt(f.version_app),
    mapa: json<{ mapa?: Importacion['mapa'] }>(f.columnas, {}).mapa ?? {},
  };
}

export function eventoDeFila(f: Fila): EventoRepro {
  return {
    id: txt(f.id), animalId: txt(f.animal_id), importacionId: txt(f.importacion_id), fecha: fecha(f.fecha), fechaAprox: Number(f.fecha_aprox) === 1,
    tipo: txt(f.tipo), titulo: txt(f.titulo), resultado: txt(f.resultado), toro: txt(f.toro), donante: txt(f.donante),
    donanteId: f.donante_id ? txt(f.donante_id) : null, sexoFeto: txt(f.sexo_feto), razaEsperada: txt(f.raza_esperada), empresa: txt(f.empresa),
    programa: txt(f.programa), detalle: txt(f.detalle), vieneDe: f.viene_de ? txt(f.viene_de) : null, origen: txt(f.origen),
    datos: json<Record<string, number | string>>(f.datos, {}),
  };
}

export function toroDeFila(f: Fila): Toro {
  let escritoComo: string[] = [];
  try { const x = JSON.parse(txt(f.escrito_como) || '[]'); if (Array.isArray(x)) escritoComo = x.map(String); } catch { /* sin otros nombres */ }
  return {
    id: txt(f.id), clave: txt(f.clave), nombre: txt(f.nombre), veces: Number(f.veces ?? 0), rgd: txt(f.rgd), raza: txt(f.raza), tipo: txt(f.tipo), nota: txt(f.nota), proporcion: txt(f.proporcion),
    escritoComo, quitado: Number(f.quitado ?? 0) === 1, origen: txt(f.origen), importacionId: txt(f.importacion_id), creadoEn: txt(f.creado_en),
  };
}

// ---------------------------------------------------------------- cambios de la planilla

/** Campo de la app → columna de la base. */
export const COLUMNA_BD: Record<string, string> = {
  eid: 'eid', eid4: 'eid4', lomo: 'lomo', ternero: 'ternero', rgn: 'rgn', rgd: 'rgd', la: 'registro_la', areteA: 'arete_a',
  raza: 'raza', mocho: 'mocho', grado: 'grado', sexo: 'sexo', nacimiento: 'nacimiento', categoria: 'categoria', lote: 'lote',
  estado: 'estado', madreEid: 'madre_eid', madreLid: 'madre_lid', madre: 'madre', donante: 'donante', padre: 'padre',
  estadoRepro: 'estado_repro', fechaServicio: 'fecha_servicio', partoProbable: 'parto_probable', nota: 'nota',
  identificacion: 'identificacion', tipoRegistro: 'tipo_registro', numRegistro: 'num_registro',
  bajaFecha: 'baja_fecha', bajaFechaAprox: 'baja_fecha_aprox', bajaCausa: 'baja_causa', bajaDestino: 'baja_destino',
  bajaComprador: 'baja_comprador', bajaPeso: 'baja_peso', bajaPrecio: 'baja_precio',
  pesoNacimiento: 'peso_nacimiento', separadoMadre: 'separado_madre',
  procedencia: 'procedencia', marca: 'marca', fechaIngreso: 'fecha_ingreso', carimbo: 'carimbo', nombre: 'nombre',
};

const valorBD = (v: unknown) => (typeof v === 'boolean' ? (v ? 1 : 0) : v ?? null);

export interface DatosCambios {
  cuando: string;
  usuario: string;
  hoy: string;
  nuevos: Fila[];
  cambios: { id: string; antes: Fila; despues: Fila }[];
  funcionesNuevas: Fila[];
  funcionesCerrar: { animal_id: string; funcion: string }[];
  anular: string[];
}

/** Arma lo que se manda a la base al tocar «Guardar» en la planilla. */
export function cambiosParaGuardar(
  base: Map<string, Animal>,
  cambios: Map<string, Partial<Animal>>,
  nuevos: Animal[],
  anulados: Set<string>,
  hoy: string,
  equipo: { cabanaId: string; dispositivoId: string },
): DatosCambios {
  const cuando = ahoraLocal();
  const comun = { cabana_id: equipo.cabanaId, creado_en: cuando, creado_por: '', dispositivo_id: equipo.dispositivoId, anulado: 0 };
  const funcionesNuevas: Fila[] = [];
  const funcionesCerrar: { animal_id: string; funcion: string }[] = [];
  const salida: DatosCambios['cambios'] = [];
  for (const [id, c] of cambios) {
    if (anulados.has(id)) continue;
    const b = base.get(id);
    if (!b) continue;
    const antes: Fila = {};
    const despues: Fila = {};
    for (const [k, v] of Object.entries(c)) {
      if (k === 'funciones') continue;
      const col = COLUMNA_BD[k];
      if (!col) continue;
      antes[col] = valorBD((b as unknown as Fila)[k]);
      despues[col] = valorBD(v);
    }
    if (c.funciones) {
      const viejas = new Set(b.funciones);
      const nuevas = new Set(c.funciones);
      for (const f of viejas) if (!nuevas.has(f)) funcionesCerrar.push({ animal_id: id, funcion: f });
      for (const f of nuevas) if (!viejas.has(f)) funcionesNuevas.push({ ...comun, id: nuevoId(), animal_id: id, funcion: f, desde: hoy, hasta: null, origen: 'planilla' });
      antes.funciones = b.funciones.join(' · ');
      despues.funciones = c.funciones.join(' · ');
    }
    if (Object.keys(despues).length || c.funciones) {
      const soloCols = Object.fromEntries(Object.entries(despues).filter(([k]) => k !== 'funciones'));
      salida.push({ id, antes, despues: soloCols });
    }
  }
  const filasNuevas: Fila[] = nuevos.map((a) => {
    const f: Fila = { ...comun, id: a.id, fila_excel: a.fila, alertas_importacion: '[]', resultado_asocebu: '', baja: '', baja_fecha: null, baja_fecha_aprox: 0, baja_causa: '', baja_destino: '', baja_comprador: '', baja_peso: null, baja_precio: null };
    for (const [k, col] of Object.entries(COLUMNA_BD)) f[col] = valorBD((a as unknown as Fila)[k]);
    for (const fn of a.funciones) funcionesNuevas.push({ ...comun, id: nuevoId(), animal_id: a.id, funcion: fn, desde: hoy, hasta: null, origen: 'planilla' });
    return f;
  });
  return { cuando, usuario: '', hoy, nuevos: filasNuevas, cambios: salida, funcionesNuevas, funcionesCerrar, anular: [...anulados] };
}

// ---------------------------------------------------------------- JORNADA DE TRABAJO (la manga)

export interface DatosJornada {
  cuando: string;
  usuario: string;
  jornada: Fila;
}

/** Una jornada nueva, lista para `guardar_jornada`. */
export function datosJornadaNueva(j: Jornada, equipo: Equipo): DatosJornada {
  const cuando = ahoraLocal();
  return {
    cuando, usuario: '',
    jornada: {
      ...comunDe(equipo, cuando), id: j.id, nombre: j.nombre, tipo: j.tipo, fecha: j.fecha, actividades: JSON.stringify(j.actividades),
      alcance: JSON.stringify(j.alcance), nota: j.nota, estado: j.estado, cerrada_en: j.cerradaEn, campana_id: j.campanaId ?? null,
    },
  };
}

export interface DatosCampana {
  cuando: string;
  usuario: string;
  campana: Fila;
  animales?: Fila[];
  cambios_animales?: Fila[];
}

/** Una campaña nueva con sus animales (y la tropa de destino o el toro de cada uno, si ya se saben). */
export function datosCampanaNueva(c: Campana, miembros: Omit<MiembroCampana, 'id' | 'campanaId'>[], equipo: Equipo): DatosCampana {
  const cuando = ahoraLocal();
  const comun = comunDe(equipo, cuando);
  return {
    cuando, usuario: '',
    campana: {
      ...comun, id: c.id, nombre: c.nombre, tipo: c.tipo, desde: c.desde, hasta: c.hasta, nota: c.nota, seleccion: c.seleccion, tropas: JSON.stringify(c.tropas), estado: c.estado, cerrada_en: c.cerradaEn,
      ...(c.plan ? { plan: JSON.stringify(c.plan) } : {}),
    },
    animales: miembros.map((m) => ({ ...comun, id: nuevoId(), campana_id: c.id, animal_id: m.animalId, tropa_destino: m.tropaDestino, toro: m.toro, semen: m.semen ?? '' })),
  };
}

/** Cambios a una campaña: sus datos y la tropa de destino o el toro de algunos de sus animales. */
export function datosCampanaCambio(id: string, cambios: Partial<Pick<Campana, 'nombre' | 'tipo' | 'desde' | 'hasta' | 'nota' | 'seleccion' | 'tropas' | 'estado' | 'cerradaEn' | 'plan'>>, asignaciones: { id: string; tropaDestino?: string; toro?: string; semen?: string }[] = []): DatosCampana {
  const c: Fila = { id };
  for (const k of ['nombre', 'tipo', 'desde', 'hasta', 'nota', 'seleccion', 'estado'] as const) if (cambios[k] !== undefined) c[k] = cambios[k];
  if (cambios.tropas !== undefined) c.tropas = JSON.stringify(cambios.tropas);
  if (cambios.cerradaEn !== undefined) c.cerrada_en = cambios.cerradaEn;
  if (cambios.plan !== undefined) c.plan = cambios.plan ? JSON.stringify(cambios.plan) : null;
  return {
    cuando: ahoraLocal(), usuario: '', campana: c,
    cambios_animales: asignaciones.map((x) => ({ id: x.id, ...(x.tropaDestino !== undefined ? { tropa_destino: x.tropaDestino } : {}), ...(x.toro !== undefined ? { toro: x.toro } : {}), ...(x.semen !== undefined ? { semen: x.semen } : {}) })),
  };
}

/**
 * Cambiar los animales de una campaña ya creada (v0.9.22): la lista nueva reemplaza a la anterior (lo anterior se anula);
 * cada animal que ya estaba conserva su tropa de destino y su toro asignado.
 */
export function datosCampanaAnimales(id: string, cambios: Parameters<typeof datosCampanaCambio>[1], animales: Omit<MiembroCampana, 'id' | 'campanaId'>[], equipo: Equipo): DatosCampana {
  const d = datosCampanaCambio(id, cambios);
  const comun = comunDe(equipo, d.cuando);
  return { ...d, cambios_animales: [], animales: animales.map((m) => ({ ...comun, id: nuevoId(), campana_id: id, animal_id: m.animalId, tropa_destino: m.tropaDestino, toro: m.toro, semen: m.semen ?? '' })) };
}

export function campanaDeFila(f: Fila): Campana {
  return {
    id: txt(f.id), nombre: txt(f.nombre), tipo: txt(f.tipo), desde: fecha(f.desde), hasta: fecha(f.hasta), nota: txt(f.nota), seleccion: txt(f.seleccion),
    tropas: json<string[]>(f.tropas, []), estado: txt(f.estado) === 'cerrada' ? 'cerrada' : 'abierta', cerradaEn: f.cerrada_en ? txt(f.cerrada_en) : null,
    plan: json<Campana['plan']>(f.plan, null),
  };
}

/** NACIMIENTOS: un parto nuevo, listo para `guardar_parto` (las crías y la madre se guardan antes con guardar_cambios). */
export function datosPartoNuevo(p: Parto, equipo: Equipo): { cuando: string; usuario: string; parto: Fila } {
  const cuando = ahoraLocal();
  return {
    cuando, usuario: '',
    parto: {
      ...comunDe(equipo, cuando), id: p.id, madre_id: p.madreId, fecha: p.fecha, tipo: p.tipo, crias: JSON.stringify(p.crias),
      al_pie: p.alPie ? 1 : 0, separado: p.separado ? 1 : 0, padre: p.padre, metodo: p.metodo, donante: p.donante, nota: p.nota,
      categoria_antes: p.categoriaAntes ?? null, categoria_despues: p.categoriaDespues ?? null,
    },
  };
}

export function partoDeFila(f: Fila): Parto {
  return {
    id: txt(f.id), madreId: txt(f.madre_id), fecha: txt(f.fecha), tipo: txt(f.tipo), crias: json<CriaParto[]>(f.crias, []),
    alPie: Number(f.al_pie) === 1, separado: Number(f.separado) === 1, padre: txt(f.padre), metodo: txt(f.metodo), donante: txt(f.donante), nota: txt(f.nota),
    categoriaAntes: txt(f.categoria_antes), categoriaDespues: txt(f.categoria_despues),
  };
}

export function miembroDeFila(f: Fila): MiembroCampana {
  return { id: txt(f.id), campanaId: txt(f.campana_id), animalId: txt(f.animal_id), tropaDestino: txt(f.tropa_destino), toro: txt(f.toro), semen: txt(f.semen) };
}

/** Cambios a una jornada que existe (solo lo que se manda). */
export function datosJornadaCambio(id: string, cambios: Partial<Pick<Jornada, 'nombre' | 'tipo' | 'fecha' | 'actividades' | 'alcance' | 'nota' | 'estado' | 'cerradaEn' | 'campanaId'>>): DatosJornada {
  const j: Fila = { id };
  if (cambios.campanaId !== undefined) j.campana_id = cambios.campanaId;
  if (cambios.nombre !== undefined) j.nombre = cambios.nombre;
  if (cambios.tipo !== undefined) j.tipo = cambios.tipo;
  if (cambios.fecha !== undefined) j.fecha = cambios.fecha;
  if (cambios.actividades !== undefined) j.actividades = JSON.stringify(cambios.actividades);
  if (cambios.alcance !== undefined) j.alcance = JSON.stringify(cambios.alcance);
  if (cambios.nota !== undefined) j.nota = cambios.nota;
  if (cambios.estado !== undefined) j.estado = cambios.estado;
  if (cambios.cerradaEn !== undefined) j.cerrada_en = cambios.cerradaEn;
  return { cuando: ahoraLocal(), usuario: '', jornada: j };
}

export function jornadaDeFila(f: Fila): Jornada {
  return {
    id: txt(f.id), nombre: txt(f.nombre), tipo: txt(f.tipo), fecha: txt(f.fecha),
    actividades: { calif: false, peso: false, cc: false, ...json<Partial<Jornada['actividades']>>(f.actividades, {}) },
    alcance: { lotes: [], animales: [], ...json<Partial<Jornada['alcance']>>(f.alcance, {}) },
    nota: txt(f.nota), estado: txt(f.estado) === 'cerrada' ? 'cerrada' : 'abierta', cerradaEn: f.cerrada_en ? txt(f.cerrada_en) : null,
    campanaId: f.campana_id ? txt(f.campana_id) : null,
  };
}

export interface DatosPasadaGuardar {
  cuando: string;
  usuario: string;
  pasada: Fila;
  eventos: Fila[];
  /** Lo sanitario aplicado en la manga (vacuna, desparasitación…). */
  eventos_sanidad: Fila[];
}

/** Una pasada (nueva o corregida) con lo que deja en la hoja de vida, lista para `guardar_pasada`. */
export function datosPasada(j: Jornada, p0: Pasada, equipo: Equipo): DatosPasadaGuardar {
  const cuando = ahoraLocal();
  // una pasada nueva pasa ahora (para la fecha real del servicio); una corregida conserva cuándo pasó
  const p = p0.creadoEn ? p0 : { ...p0, creadoEn: cuando };
  const comun = comunDe(equipo, cuando);
  const eventos: Fila[] = eventosDePasada(j, p).map((ev) => ({
    ...comun, id: nuevoId(), animal_id: ev.animal, importacion_id: null, pasada_id: p.id, fecha: ev.fecha, fecha_aprox: 0,
    tipo: ev.tipo, trabajo: ev.trabajo, valor: ev.valor, texto: ev.texto, nota: ev.nota, resultado: ev.resultado, origen: ev.origen,
    ...(ev.datos ? { datos: JSON.stringify(ev.datos) } : {}),
  }));
  const eventos_sanidad: Fila[] = sanidadDePasada(j, p, trabajosDePasada(j, p.datos)).map((ev) => ({
    ...comun, id: nuevoId(), animal_id: ev.animal, importacion_id: null, producto_id: ev.productoId, fecha: ev.fecha, fecha_aprox: 0,
    tipo: ev.tipo, producto: ev.producto, trabajo: ev.trabajo, resultado: '', motivo: ev.motivo, dosis: ev.dosis, detalle: ev.detalle, origen: ev.origen,
    ...(ev.datos ? { datos: JSON.stringify(ev.datos) } : {}),
  }));
  return {
    cuando, usuario: '',
    pasada: { ...comun, id: p.id, jornada_id: p.jornadaId, animal_id: p.animalId, hora: p.hora, orden: p.orden, datos: JSON.stringify(p.datos) },
    eventos, eventos_sanidad,
  };
}

export function pasadaDeFila(f: Fila): Pasada {
  const d = json<Partial<Pasada['datos']>>(f.datos, {});
  return {
    id: txt(f.id), jornadaId: txt(f.jornada_id), animalId: txt(f.animal_id), hora: txt(f.hora), orden: Number(f.orden ?? 0),
    datos: { leido: '', por: '', peso: null, cc: null, calif: null, nota: '', noTrab: null, fueraDeLista: false, ...d },
    ...(f.creado_en ? { creadoEn: txt(f.creado_en) } : {}),
  };
}

/** Qué animal nuevo corresponde a cada animal de la importación anterior (mismo chip, arete del chip perdido y lomo,
 *  N.º de ternero o registro), para que lo cargado en la manga lo siga. */
export function reenlacesDeImportacion(anteriores: Animal[], nuevos: { id: string; eid: string; eid4: string; lomo: string; ternero: string; numRegistro: string; areteA: string }[]): { antes: string; despues: string }[] {
  const porEid = new Map<string, string[]>();
  const porEid4Lomo = new Map<string, string[]>();
  const porTernero = new Map<string, string[]>();
  const porReg = new Map<string, string[]>();
  const porArete = new Map<string, string[]>();
  const poner = (m: Map<string, string[]>, k: string, id: string) => { if (k) m.set(k, [...(m.get(k) ?? []), id]); };
  for (const n of nuevos) {
    if (n.eid.length === 15) poner(porEid, n.eid, n.id);
    if (n.eid4 && n.lomo) poner(porEid4Lomo, n.eid4 + '|' + n.lomo, n.id);
    poner(porTernero, numNorm(n.ternero), n.id);
    poner(porReg, regNorm(n.numRegistro), n.id);
    poner(porArete, n.areteA.replace(/-?A$/, ''), n.id);
  }
  const unico = (m: Map<string, string[]>, k: string) => { const l = k ? m.get(k) : undefined; return l && l.length === 1 ? l[0] : null; };
  const r: { antes: string; despues: string }[] = [];
  for (const a of anteriores) {
    const despues = (a.eid.length === 15 ? unico(porEid, a.eid) : null) ?? (a.eid4 && a.lomo ? unico(porEid4Lomo, a.eid4 + '|' + a.lomo) : null)
      ?? unico(porTernero, numNorm(a.ternero)) ?? unico(porReg, regNorm(a.numRegistro)) ?? (a.areteA ? unico(porArete, a.areteA.replace(/-?A$/, '')) : null);
    if (despues && despues !== a.id) r.push({ antes: a.id, despues });
  }
  return r;
}

// ---------------------------------------------------------------- alertas desactivadas

export function alertaSilenciadaDeFila(f: Fila): AlertaSilenciada {
  return { id: txt(f.id), animalId: txt(f.animal_id), tipo: txt(f.tipo), texto: txt(f.texto), motivo: txt(f.motivo), creadoEn: txt(f.creado_en) };
}

export function datosSilenciar(animalId: string, tipo: string, texto: string, motivo: string, equipo: Equipo) {
  const cuando = ahoraLocal();
  return { cuando, usuario: '', silenciar: { ...comunDe(equipo, cuando), id: nuevoId(), animal_id: animalId, tipo, texto, motivo } };
}
