// Conversión entre el resultado del importador y las filas de la base (columnas en snake_case).
import type { ResultadoImportacion } from '../../packages/reglas/src/importador.ts';
import type { Animal, Importacion, RegistroAsocebuBD } from './tipos.ts';

type Fila = Record<string, unknown>;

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
}

export function filasParaGuardar(
  r: ResultadoImportacion,
  archivos: { inventario: string; asocebu: string },
  equipo: { cabanaId: string; dispositivoId: string },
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
      estado: a.estado, tipo_registro: a.tipoRegistro, num_registro: a.numRegistro, resultado_asocebu: a.resultadoAsocebu, arete_a: a.areteA,
      madre: a.madre, donante: a.donante, padre: a.padre, estado_repro: a.estadoRepro, fecha_servicio: a.fechaServicio,
      parto_probable: a.partoProbable, ultimo_trabajo: a.ultimoTrabajo, nacimiento: a.nacimiento, nota: a.nota, baja: a.baja,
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
  }];
  return { cuando, usuario: '', importaciones, animales, funciones, registros_asocebu, toros };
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
    estado: txt(f.estado), tipoRegistro: txt(f.tipo_registro), numRegistro: txt(f.num_registro), resultadoAsocebu: txt(f.resultado_asocebu),
    areteA: txt(f.arete_a), madre: txt(f.madre), donante: txt(f.donante), padre: txt(f.padre), estadoRepro: txt(f.estado_repro),
    fechaServicio: fecha(f.fecha_servicio), partoProbable: fecha(f.parto_probable), ultimoTrabajo: fecha(f.ultimo_trabajo),
    nacimiento: fecha(f.nacimiento), nota: txt(f.nota), baja: txt(f.baja), alertasImportacion: json<string[]>(f.alertas_importacion, []),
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
  };
}
