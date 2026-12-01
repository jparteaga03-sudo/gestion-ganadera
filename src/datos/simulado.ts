// Base simulada en memoria para abrir las pantallas en un navegador (sin la app de escritorio).
// Imita los comandos de src-tauri/src/lib.rs. No guarda nada al cerrar.
import { REGLAS_BASE, reglaAFila } from '../../packages/reglas/src/vacunasObligatorias.ts';

type Fila = Record<string, unknown>;

const tablas: Record<string, Fila[]> = {
  importaciones: [], animales: [], funciones: [], registros_asocebu: [], toros: [], eventos_repro: [], eventos_sanidad: [], productos_sanitarios: [], eventos_trabajo: [],
  jornadas: [], pasadas: [], alertas_silenciadas: [], campanas: [], campana_animales: [],
  asocebu_documentos: [], asocebu_estados: [], embriones_fiv: [], asocebu_plantillas: [], partos: [], recordatorios: [], planes_pesaje: [], plan_animales: [], alertas_manga: [],
  // la migración 0019 siembra el calendario sanitario (el mismo REGLAS_BASE)
  vacunas_obligatorias: REGLAS_BASE.map((r) => ({ id: r.id, cabana_id: 'el-reino', ...reglaAFila(r), creado_en: '2026-10-25T00:00:00', anulado: 0 })),
};
/** Una importación nueva no anula los productos sanitarios ni las jornadas y pasadas (como en lib.rs). */
const NO_SE_ANULAN = new Set(['productos_sanitarios', 'jornadas', 'pasadas', 'alertas_silenciadas', 'campanas', 'campana_animales', 'asocebu_documentos', 'asocebu_estados', 'embriones_fiv', 'asocebu_plantillas', 'partos', 'recordatorios', 'planes_pesaje', 'plan_animales', 'vacunas_obligatorias', 'alertas_manga']);
const TABLAS_ASOCEBU = ['asocebu_documentos', 'asocebu_estados', 'embriones_fiv', 'asocebu_plantillas'];
const esManga = (f: Fila) => String(f.origen ?? '').startsWith('Manga');
const config: Record<string, string> = {};
/** Auditoría de los cambios de ANIMALES (como la tabla auditoria; v0.9.22 la lee ASISTENCIAS para los cambios de tropa). */
const auditoria: Fila[] = [];
const archivosRespaldo: { nombre: string; bytes: number; modificado: number }[] = [];

function respaldar(nombre: string): string {
  let n = nombre;
  let i = 2;
  while (archivosRespaldo.some((r) => r.nombre === n + '.db')) n = `${nombre}-${i++}`;
  archivosRespaldo.unshift({ nombre: n + '.db', bytes: JSON.stringify(tablas).length, modificado: Math.floor(Date.now() / 1000) });
  return 'C:\\Usuarios\\(simulado)\\respaldos\\' + n + '.db';
}

const vivos = (t: string) => tablas[t].filter((f) => !f.anulado);

/**
 * Solo para probar en el navegador con una copia de una base real (fuera del repositorio): carga sus filas vigentes,
 * la auditoría y la configuración. La app de escritorio nunca la usa.
 */
export function sembrar(d: { tablas: Record<string, Fila[]>; auditoria?: Fila[]; config?: Record<string, string> }): void {
  for (const [t, l] of Object.entries(d.tablas)) if (t in tablas) tablas[t] = l;
  if (d.auditoria) auditoria.push(...d.auditoria);
  if (d.config) Object.assign(config, d.config);
}

export async function simulado(cmd: string, args: Record<string, unknown> = {}): Promise<unknown> {
  await new Promise((r) => setTimeout(r, 30));
  switch (cmd) {
    case 'info': {
      const imps = vivos('importaciones');
      return {
        version: '0.9.51 (simulada)',
        rutaBd: 'C:\\Usuarios\\(simulado)\\ganadera.db',
        rutaRespaldos: 'C:\\Usuarios\\(simulado)\\respaldos',
        activos: vivos('animales').filter((a) => a.estado === 'Activo').length,
        total: vivos('animales').length,
        ultimaImportacion: imps[imps.length - 1] ?? null,
        respaldos: archivosRespaldo.length,
        ultimoRespaldo: archivosRespaldo[0] ?? null,
        dispositivoId: 'navegador',
        cabanaId: 'el-reino',
        preferenciasSanidad: config.sanidad_pasar ?? null,
        preferenciasPesos: config.pesos_pasar ?? null,
        lecheQuitados: config.leche_quitados ?? null,
        cruzasRaza: config.cruzas_raza ?? null,
      };
    }
    case 'listar': {
      const t = String(args.tabla);
      if (t === 'animales') {
        return vivos('animales').map((a) => ({
          ...a,
          funciones: JSON.stringify(vivos('funciones').filter((f) => f.animal_id === a.id && !f.hasta).map((f) => f.funcion)),
        }));
      }
      if (t === 'auditoria_lotes') return auditoria.filter((f) => String(f.detalle).includes('"lote"'));
      if (t === 'auditoria_repro') return auditoria.filter((f) => String(f.detalle).includes('"estado_repro"'));
      if (t in tablas) return t === 'importaciones' ? [...tablas[t]].reverse() : vivos(t);
      throw new Error('Tabla desconocida: ' + t);
    }
    case 'importar': {
      const d = args.datos as Record<string, unknown>;
      const previos = vivos('animales').length;
      const respaldo = previos ? respaldar('antes-de-importar') : null;
      let anulados = 0;
      if (previos) for (const t of Object.keys(tablas)) if (!NO_SE_ANULAN.has(t)) for (const f of vivos(t)) { if ((t === 'eventos_trabajo' || t === 'eventos_sanidad') && esManga(f)) continue; if (t === 'toros' && !f.importacion_id) continue; f.anulado = 1; anulados++; }
      const insertados: Record<string, number> = {};
      for (const t of Object.keys(tablas)) {
        if (NO_SE_ANULAN.has(t)) continue;
        const l = (d[t] as Fila[]) ?? [];
        tablas[t].push(...l.map((f) => ({ ...f })));
        insertados[t] = l.length;
      }
      // v0.9.27: lo cambiado en la app de cada toro se conserva (como el Rust)
      const nuevosT = ((d.toros as Fila[]) ?? []).map((f) => vivos('toros').find((x) => x.id === f.id)).filter(Boolean) as Fila[];
      for (const n of nuevosT) {
        const prev = tablas.toros.filter((t2) => t2.clave === n.clave && t2.id !== n.id && (t2.anulado || !t2.importacion_id)).pop();
        if (prev) for (const k of ['nombre', 'raza', 'tipo', 'nota', 'escrito_como', 'quitado', 'rgd', 'proporcion']) if (prev[k] != null && prev[k] !== '') n[k] = prev[k];
      }
      for (const f of vivos('toros')) if (!f.importacion_id && nuevosT.some((n) => n.clave === f.clave)) f.anulado = 1;
      // lo de la manga sigue al animal nuevo; lo que queda sin animal se anula
      let mangaReenlazados = 0, mangaSinAnimal = 0;
      for (const r of (d.reenlaces as { antes: string; despues: string }[]) ?? []) {
        for (const t of ['eventos_trabajo', 'eventos_sanidad']) for (const f of vivos(t)) if (f.animal_id === r.antes && esManga(f)) { f.animal_id = r.despues; mangaReenlazados++; }
        for (const f of vivos('pasadas')) if (f.animal_id === r.antes) f.animal_id = r.despues;
        for (const f of vivos('alertas_silenciadas')) if (f.animal_id === r.antes) f.animal_id = r.despues;
        for (const f of vivos('campana_animales')) if (f.animal_id === r.antes) f.animal_id = r.despues;
        for (const f of vivos('plan_animales')) if (f.animal_id === r.antes) f.animal_id = r.despues;
        for (const f of vivos('alertas_manga')) if (f.animal_id === r.antes) f.animal_id = r.despues;
        for (const f of vivos('partos')) if (f.madre_id === r.antes) f.madre_id = r.despues;
        for (const f of vivos('asocebu_estados')) if (f.animal_id === r.antes) f.animal_id = r.despues;
        for (const f of vivos('embriones_fiv')) if (f.donante_id === r.antes) f.donante_id = r.despues;
      }
      const activos = new Set(vivos('animales').map((a) => a.id));
      for (const t of ['eventos_trabajo', 'eventos_sanidad', 'pasadas', 'alertas_silenciadas', 'campana_animales', 'asocebu_estados', 'plan_animales', 'alertas_manga']) for (const f of vivos(t)) if (!activos.has(f.animal_id)) { f.anulado = 1; mangaSinAnimal++; }
      for (const f of vivos('partos')) if (!activos.has(f.madre_id)) { f.anulado = 1; mangaSinAnimal++; }
      return { insertados, anulados, respaldo, mangaReenlazados, mangaSinAnimal };
    }
    case 'guardar_asocebu': {
      const d = args.datos as { insertar?: Record<string, Fila[]>; anular?: Record<string, string[]>; anular_origen?: { tabla: string; origen: string } };
      let anulados = 0, insertados = 0;
      if (d.anular_origen) {
        if (d.anular_origen.tabla !== 'asocebu_estados' || !d.anular_origen.origen) throw new Error('No se puede anular eso');
        for (const f of vivos('asocebu_estados')) if (String(f.origen ?? '').startsWith(d.anular_origen.origen)) { f.anulado = 1; anulados++; }
      }
      for (const [t, ids] of Object.entries(d.anular ?? {})) {
        if (!TABLAS_ASOCEBU.includes(t)) throw new Error('Tabla no permitida: ' + t);
        for (const f of vivos(t)) if (ids.includes(String(f.id))) { f.anulado = 1; anulados++; }
      }
      for (const [t, filas] of Object.entries(d.insertar ?? {})) {
        if (!TABLAS_ASOCEBU.includes(t)) throw new Error('Tabla no permitida: ' + t);
        for (const f of filas) {
          if (t === 'asocebu_estados' && !vivos('animales').some((a) => a.id === f.animal_id)) throw new Error('FOREIGN KEY constraint failed');
          if (t === 'asocebu_plantillas') for (const p of vivos(t)) if (p.clave === f.clave) { p.anulado = 1; anulados++; }
          tablas[t].push({ ...f });
          insertados++;
        }
      }
      return { insertados, anulados };
    }
    case 'guardar_cambios': {
      const d = args.datos as Record<string, unknown>;
      const anim = tablas.animales;
      let nuevos = 0, cambiados = 0, anulados = 0;
      for (const f of (d.nuevos as Fila[]) ?? []) { anim.push({ ...f }); nuevos++; }
      for (const c of (d.cambios as { id: string; despues: Fila }[]) ?? []) {
        const a = anim.find((x) => x.id === c.id && !x.anulado);
        if (!a) throw new Error('No se encontró el animal ' + c.id);
        const antes = (c as { antes?: Fila }).antes ?? {};
        Object.assign(a, c.despues);
        auditoria.push({ id: auditoria.length + 1, fecha: String(d.cuando ?? ''), usuario: String(d.usuario ?? ''), accion: 'editar', tabla: 'animales', registro_id: c.id, detalle: JSON.stringify({ antes, despues: c.despues }) });
        cambiados++;
      }
      for (const f of (d.funcionesCerrar as { animal_id: string; funcion: string }[]) ?? []) {
        for (const x of tablas.funciones) if (x.animal_id === f.animal_id && x.funcion === f.funcion && !x.hasta) x.hasta = d.hoy;
      }
      for (const f of (d.funcionesNuevas as Fila[]) ?? []) tablas.funciones.push({ ...f });
      for (const id of (d.anular as string[]) ?? []) {
        const a = anim.find((x) => x.id === id && !x.anulado);
        if (a) { a.anulado = 1; anulados++; }
      }
      return { nuevos, cambiados, anulados };
    }
    case 'guardar_historial': {
      const d = args.datos as { importacion_id: string; eventos: Fila[]; anular_origen?: string };
      const origen = d.anular_origen ?? 'Excel';
      const respaldo = origen ? respaldar('antes-del-historial') : null;
      let anulados = 0;
      if (origen) {
        for (const f of vivos('eventos_repro')) {
          if (f.importacion_id === d.importacion_id && String(f.origen ?? '').startsWith(origen)) { f.anulado = 1; anulados++; }
        }
      }
      tablas.eventos_repro.push(...d.eventos.map((f) => ({ ...f })));
      return { insertados: d.eventos.length, anulados, respaldo };
    }
    case 'guardar_toros': {
      const d = args.datos as { cambios: Record<string, unknown>[] };
      let cambiados = 0;
      for (const c of d.cambios) {
        const t = vivos('toros').find((x) => x.id === c.id);
        if (!t) throw new Error('No se encontró el toro ' + c.id);
        let algo = false;
        for (const k of ['nombre', 'rgd', 'raza', 'tipo', 'nota', 'escrito_como', 'quitado', 'proporcion']) {
          if (!(k in c)) continue;
          let v = c[k];
          if (typeof v === 'string') v = v.trim() || (k === 'nombre' ? '' : null);
          if (k === 'nombre' && !v) throw new Error('El toro tiene que tener un nombre');
          if ((t[k] ?? null) !== v && !((t[k] ?? '') === '' && v === null)) { t[k] = v as never; algo = true; }
        }
        if (algo) { cambiados++; auditoria.push({ accion: Number(c.quitado) === 1 ? 'toro_quitado' : 'editar', tabla: 'toros', registro_id: String(c.id), detalle: JSON.stringify(c) }); }
      }
      for (const n of (args.datos as { nuevos?: Fila[] }).nuevos ?? []) {
        if (!String(n.nombre ?? '').trim()) throw new Error('Escribe el nombre del toro');
        tablas.toros.push({ escrito_como: '[]', veces: 0, anulado: 0, ...n });
        cambiados++;
      }
      return { cambiados };
    }
    case 'guardar_sanidad': {
      const d = args.datos as { importacion_id: string; productos: Fila[]; eventos: Fila[]; anular_origen: string; preferencias?: string };
      const respaldo = d.anular_origen ? respaldar('antes-de-pasar-sanidad') : null;
      if (d.eventos.some((ev) => !vivos('animales').some((a) => a.id === ev.animal_id))) throw new Error('FOREIGN KEY constraint failed');
      let anulados = 0;
      if (d.anular_origen) {
        for (const f of vivos('eventos_sanidad')) {
          if (f.importacion_id === d.importacion_id && String(f.origen ?? '').startsWith(d.anular_origen)) { f.anulado = 1; anulados++; }
        }
      }
      const usar = new Map<string, string>();
      let productosNuevos = 0;
      for (const p of d.productos ?? []) {
        const ya = vivos('productos_sanitarios').find((x) => x.clave === p.clave);
        if (ya) usar.set(String(p.id), String(ya.id));
        else { tablas.productos_sanitarios.push({ ...p }); productosNuevos++; }
      }
      tablas.eventos_sanidad.push(...d.eventos.map((f) => ({ ...f, producto_id: usar.get(String(f.producto_id)) ?? f.producto_id })));
      if (typeof d.preferencias === 'string') config.sanidad_pasar = d.preferencias;
      return { insertados: d.eventos.length, anulados, productosNuevos, respaldo };
    }
    case 'guardar_trabajos': {
      const d = args.datos as { importacion_id: string; eventos: Fila[]; anular_origen: string; preferencias?: string; anular_ids?: string[]; leche_quitados?: string };
      const respaldo = d.anular_origen ? respaldar('antes-de-pasar-pesos') : null;
      if (d.eventos.some((ev) => !vivos('animales').some((a) => a.id === ev.animal_id))) throw new Error('FOREIGN KEY constraint failed');
      let anulados = 0;
      if (d.anular_origen) {
        for (const f of vivos('eventos_trabajo')) {
          if (f.importacion_id === d.importacion_id && String(f.origen ?? '').startsWith(d.anular_origen)) { f.anulado = 1; anulados++; }
        }
      }
      for (const id of d.anular_ids ?? []) {
        const f = vivos('eventos_trabajo').find((x) => x.id === id);
        if (!f) throw new Error('No se encontró el dato ' + id);
        f.anulado = 1;
        anulados++;
      }
      tablas.eventos_trabajo.push(...d.eventos.map((f) => ({ ...f })));
      if (typeof d.leche_quitados === 'string') config.leche_quitados = d.leche_quitados;
      if (typeof (d as { cruzas_raza?: string }).cruzas_raza === 'string') config.cruzas_raza = (d as { cruzas_raza?: string }).cruzas_raza!;
      if (typeof d.preferencias === 'string') config.pesos_pasar = d.preferencias;
      return { insertados: d.eventos.length, anulados, respaldo };
    }
    case 'guardar_alerta_manga': {
      const d = args.datos as { cuando: string; nueva?: Fila; vista?: { id: string; jornada: string }; quitar?: string };
      if (d.nueva) {
        if (!String(d.nueva.texto ?? '').trim()) throw new Error('Escribe qué dice la alerta');
        tablas.alertas_manga.push({ ...d.nueva, vista: 0, anulado: 0 });
        return { id: d.nueva.id };
      }
      const id = d.vista ? d.vista.id : d.quitar;
      const f = vivos('alertas_manga').find((x) => x.id === id && (!d.vista || !Number(x.vista)));
      if (!f) throw new Error('No se encontró la alerta');
      if (d.vista) { f.vista = 1; f.vista_en = d.cuando; f.vista_jornada = d.vista.jornada; } else f.anulado = 1;
      f.modificado_en = d.cuando;
      return { id };
    }
    case 'guardar_recordatorio': {
      const d = args.datos as { cuando: string; nuevo?: Fila; hecho?: { id: string; hecho: boolean }; quitar?: string };
      if (d.nuevo) { tablas.recordatorios.push({ ...d.nuevo, hecho: 0, anulado: 0 }); return { id: d.nuevo.id }; }
      const id = d.hecho ? d.hecho.id : d.quitar;
      const f = vivos('recordatorios').find((x) => x.id === id);
      if (!f) throw new Error('No se encontró el recordatorio');
      if (d.hecho) f.hecho = d.hecho.hecho ? 1 : 0;
      else f.anulado = 1;
      f.modificado_en = d.cuando;
      return { id };
    }
    case 'guardar_vacuna_obligatoria': {
      const d = args.datos as { cuando: string; nueva?: Fila; cambio?: Fila; quitar?: string };
      const EDITABLES_VACUNA = ['vacuna', 'corto', 'quienes', 'sexo', 'categorias', 'raza', 'sin_reglas', 'palabras', 'excluir', 'tipo_producto', 'dosis', 'cada_dias', 'refuerzo_antes_servicio', 'edad_servicio_meses', 'solo_en_ventana', 'nota', 'por_confirmar', 'activa'];
      if (d.nueva) {
        if (!String(d.nueva.vacuna ?? '').trim()) throw new Error('La vacuna necesita un nombre');
        tablas.vacunas_obligatorias.push({ ...d.nueva, anulado: 0 });
        return { id: d.nueva.id };
      }
      const id = d.cambio ? String(d.cambio.id) : d.quitar;
      const f = vivos('vacunas_obligatorias').find((x) => x.id === id);
      if (!f) throw new Error('No se encontró la vacuna obligatoria');
      if (d.cambio) {
        for (const [k, v] of Object.entries(d.cambio)) {
          if (k === 'id') continue;
          if (!EDITABLES_VACUNA.includes(k)) throw new Error(`No se puede cambiar ${k} de una vacuna obligatoria`);
          f[k] = v;
        }
      } else f.anulado = 1;
      f.modificado_en = d.cuando;
      return { id };
    }
    case 'guardar_alerta': {
      const d = args.datos as { cuando: string; silenciar?: Fila; reactivar?: string };
      if (d.silenciar) {
        if (!vivos('animales').some((a) => a.id === d.silenciar!.animal_id)) throw new Error('FOREIGN KEY constraint failed');
        tablas.alertas_silenciadas.push({ ...d.silenciar });
        return { id: d.silenciar.id };
      }
      const f = vivos('alertas_silenciadas').find((x) => x.id === d.reactivar);
      if (!f) throw new Error('No se encontró la alerta desactivada');
      f.anulado = 1;
      return { id: d.reactivar };
    }
    case 'guardar_jornada': {
      const d = args.datos as { cuando: string; jornada: Fila };
      const ya = tablas.jornadas.find((j) => j.id === d.jornada.id);
      if (!ya) { tablas.jornadas.push({ ...d.jornada }); return { id: d.jornada.id, nueva: true }; }
      const EDIT = ['nombre', 'tipo', 'fecha', 'actividades', 'alcance', 'nota', 'estado', 'cerrada_en', 'campana_id'];
      for (const k of Object.keys(d.jornada)) { if (k === 'id') continue; if (!EDIT.includes(k)) throw new Error(`El campo ${k} no se puede cambiar`); ya[k] = d.jornada[k]; }
      ya.modificado_en = d.cuando;
      return { id: d.jornada.id, nueva: false };
    }
    case 'guardar_parto': {
      const d = args.datos as { cuando: string; parto?: Fila; anular?: string };
      if (d.parto) {
        if (!vivos('animales').some((a) => a.id === d.parto!.madre_id)) throw new Error('FOREIGN KEY constraint failed');
        tablas.partos.push({ ...d.parto });
        return { id: d.parto.id };
      }
      const f = vivos('partos').find((x) => x.id === d.anular);
      if (!f) throw new Error('No se encontró el parto');
      f.anulado = 1;
      f.modificado_en = d.cuando;
      return { id: d.anular };
    }
    case 'guardar_campana': {
      const d = args.datos as { cuando: string; campana: Fila; animales?: Fila[]; cambios_animales?: Fila[] };
      const id = String(d.campana.id);
      const ya = tablas.campanas.find((c) => c.id === id);
      if (!ya) tablas.campanas.push({ ...d.campana });
      else {
        const EDIT = ['nombre', 'tipo', 'desde', 'hasta', 'nota', 'seleccion', 'tropas', 'estado', 'cerrada_en', 'plan'];
        for (const k of Object.keys(d.campana)) { if (k === 'id') continue; if (!EDIT.includes(k)) throw new Error(`El campo ${k} no se puede cambiar`); ya[k] = d.campana[k]; }
        ya.modificado_en = d.cuando;
      }
      let animales = 0, cambiados = 0;
      if (d.animales) {
        if (d.animales.some((f) => !vivos('animales').some((a) => a.id === f.animal_id))) throw new Error('FOREIGN KEY constraint failed');
        for (const f of vivos('campana_animales')) if (f.campana_id === id) f.anulado = 1;
        tablas.campana_animales.push(...d.animales.map((f) => ({ ...f })));
        animales = d.animales.length;
      }
      for (const ch of d.cambios_animales ?? []) {
        const f = vivos('campana_animales').find((x) => x.id === ch.id && x.campana_id === id);
        if (!f) continue;
        for (const col of ['tropa_destino', 'toro', 'semen']) if (col in ch) { f[col] = ch[col]; cambiados++; }
      }
      return { id, nueva: !ya, animales, cambiados };
    }
    case 'guardar_plan_pesaje': {
      const d = args.datos as { cuando: string; plan: Fila; animales?: Fila[] };
      const id = String(d.plan.id);
      if ('frecuencia' in d.plan && !(Number(d.plan.frecuencia) >= 1)) throw new Error('La frecuencia del plan debe ser de 1 día o más');
      const ya = vivos('planes_pesaje').find((c) => c.id === id);
      if (!ya) tablas.planes_pesaje.push({ ...d.plan });
      else {
        const EDIT = ['nombre', 'frecuencia', 'desde', 'hasta', 'peso', 'cc', 'nota', 'seleccion', 'estado'];
        for (const k of Object.keys(d.plan)) if (EDIT.includes(k)) ya[k] = d.plan[k];
        ya.modificado_en = d.cuando;
      }
      let animales = 0;
      if (d.animales) {
        if (d.animales.some((f) => !vivos('animales').some((a) => a.id === f.animal_id))) throw new Error('FOREIGN KEY constraint failed');
        for (const f of vivos('plan_animales')) if (f.plan_id === id) f.anulado = 1;
        tablas.plan_animales.push(...d.animales.map((f) => ({ ...f })));
        animales = d.animales.length;
      }
      return { id, nuevo: !ya, animales };
    }
    case 'guardar_pasada': {
      const d = args.datos as { cuando: string; pasada: Fila; eventos: Fila[]; eventos_sanidad?: Fila[] };
      if (!vivos('animales').some((a) => a.id === d.pasada.animal_id)) throw new Error('FOREIGN KEY constraint failed');
      if (!vivos('jornadas').some((j) => j.id === d.pasada.jornada_id)) throw new Error('FOREIGN KEY constraint failed');
      const ya = tablas.pasadas.find((p) => p.id === d.pasada.id);
      if (!ya) tablas.pasadas.push({ ...d.pasada });
      else Object.assign(ya, { animal_id: d.pasada.animal_id, hora: d.pasada.hora, datos: d.pasada.datos, modificado_en: d.cuando, anulado: 0 });
      let anulados = 0;
      for (const f of vivos('eventos_trabajo')) if (f.pasada_id === d.pasada.id) { f.anulado = 1; anulados++; }
      tablas.eventos_trabajo.push(...d.eventos.map((f) => ({ ...f })));
      // lo sanitario de la manga (vacuna, desparasitación…), enlazado con la pasada
      let sanidadAnulados = 0;
      for (const f of vivos('eventos_sanidad')) if (f.pasada_id === d.pasada.id) { f.anulado = 1; sanidadAnulados++; }
      tablas.eventos_sanidad.push(...(d.eventos_sanidad ?? []).map((f) => ({ ...f, pasada_id: d.pasada.id })));
      return { id: d.pasada.id, eventos: d.eventos.length, anulados, sanidad: (d.eventos_sanidad ?? []).length, sanidad_anulados: sanidadAnulados };
    }
    case 'anular_pasada': {
      const d = args.datos as { cuando: string; id: string };
      const p = vivos('pasadas').find((x) => x.id === d.id);
      if (!p) throw new Error('No se encontró la pasada');
      p.anulado = 1;
      let anulados = 0;
      for (const f of vivos('eventos_trabajo')) if (f.pasada_id === d.id) { f.anulado = 1; anulados++; }
      let sanidad = 0;
      for (const f of vivos('eventos_sanidad')) if (f.pasada_id === d.id) { f.anulado = 1; sanidad++; }
      return { id: d.id, anulados, sanidad };
    }
    case 'anular_jornadas': {
      const d = args.datos as { cuando: string; jornadas: string[]; campana?: string; motivo?: string };
      const ids = new Set(d.jornadas ?? []);
      let campana = 0;
      if (d.campana) {
        const c = vivos('campanas').find((x) => x.id === d.campana);
        if (!c) throw new Error('No se encontró la campaña');
        c.anulado = 1; c.modificado_en = d.cuando; campana = 1;
        for (const f of vivos('campana_animales')) if (f.campana_id === d.campana) f.anulado = 1;
        for (const j of vivos('jornadas')) if (j.campana_id === d.campana) ids.add(String(j.id));
      }
      if (!ids.size && !campana) throw new Error('Nada que eliminar');
      let jornadas = 0, pasadas = 0, eventos = 0, sanidad = 0;
      for (const id of ids) {
        const j = vivos('jornadas').find((x) => x.id === id);
        if (!j) { if (!d.campana) throw new Error('No se encontró la jornada'); continue; }
        j.anulado = 1; j.modificado_en = d.cuando; jornadas++;
        const ps = new Set(vivos('pasadas').filter((p) => p.jornada_id === id).map((p) => String(p.id)));
        for (const f of vivos('eventos_trabajo')) if (ps.has(String(f.pasada_id))) { f.anulado = 1; eventos++; }
        for (const f of vivos('eventos_sanidad')) if (ps.has(String(f.pasada_id))) { f.anulado = 1; sanidad++; }
        for (const f of vivos('alertas_manga')) if (ps.has(String(f.pasada_id))) f.anulado = 1;
        for (const p of vivos('pasadas')) if (ps.has(String(p.id))) { p.anulado = 1; pasadas++; }
      }
      return { jornadas, pasadas, eventos, sanidad, campana };
    }
    case 'guardar_productos': {
      const d = args.datos as { nuevos: Fila[]; cambios: { id: string; despues: Fila }[] };
      for (const p of d.nuevos ?? []) {
        if (vivos('productos_sanitarios').some((x) => x.clave === p.clave)) throw new Error(`Ya hay un producto con la clave ${p.clave}. No se guardó nada.`);
      }
      for (const c of d.cambios ?? []) if (!vivos('productos_sanitarios').some((x) => x.id === c.id)) throw new Error('No se encontró el producto ' + c.id);
      tablas.productos_sanitarios.push(...(d.nuevos ?? []).map((p) => ({ ...p })));
      for (const c of d.cambios ?? []) Object.assign(vivos('productos_sanitarios').find((x) => x.id === c.id)!, c.despues);
      return { nuevos: (d.nuevos ?? []).length, cambiados: (d.cambios ?? []).length };
    }
    case 'guardar_resultados_pruebas': {
      const d = args.datos as { cuando: string; resultados: { id: string; resultado: string; nota?: string }[] };
      if (!d.resultados?.length) throw new Error('No hay resultados para guardar');
      for (const r of d.resultados) {
        if (!['', 'Negativo', 'Positivo', 'Sospechoso'].includes(r.resultado)) throw new Error(`Resultado no válido: ${r.resultado}. Usa Negativo, Positivo o Sospechoso.`);
        if (!vivos('eventos_sanidad').some((f) => f.id === r.id && f.tipo === 'prueba')) throw new Error(`No se encontró la prueba ${r.id}. No se guardó nada.`);
      }
      for (const r of d.resultados) {
        const f = vivos('eventos_sanidad').find((x) => x.id === r.id)!;
        f.resultado = r.resultado || null; f.motivo = r.nota ?? ''; f.modificado_en = d.cuando;
      }
      return { cambiados: d.resultados.length };
    }
    case 'guardar_refuerzo': {
      const d = args.datos as { trabajo: string; producto_id: string; repetir_dias: number | null };
      const l = vivos('eventos_sanidad').filter((f) => f.trabajo === d.trabajo && f.producto_id === d.producto_id);
      if (!l.length) throw new Error('No se encontraron aplicaciones de ese trabajo y producto. No se guardó nada.');
      for (const f of l) f.repetir_dias = d.repetir_dias;
      return { cambiados: l.length };
    }
    case 'respaldo_crear':
      return respaldar(String(args.nombre));
    case 'respaldo_diario': {
      const n = 'diario-' + String(args.fecha);
      if (!vivos('animales').length || archivosRespaldo.some((r) => r.nombre.startsWith(n))) return null;
      return respaldar(n);
    }
    case 'respaldos_listar':
      return archivosRespaldo;
    default:
      throw new Error('Comando desconocido: ' + cmd);
  }
}
