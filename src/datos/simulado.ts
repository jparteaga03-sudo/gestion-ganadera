// Base simulada en memoria para abrir las pantallas en un navegador (sin la app de escritorio).
// Imita los comandos de src-tauri/src/lib.rs. No guarda nada al cerrar.
type Fila = Record<string, unknown>;

const tablas: Record<string, Fila[]> = {
  importaciones: [], animales: [], funciones: [], registros_asocebu: [], toros: [], eventos_repro: [], eventos_sanidad: [], productos_sanitarios: [], eventos_trabajo: [],
};
/** Una importación nueva no anula los productos sanitarios (como en lib.rs). */
const NO_SE_ANULAN = new Set(['productos_sanitarios']);
const config: Record<string, string> = {};
const archivosRespaldo: { nombre: string; bytes: number; modificado: number }[] = [];

function respaldar(nombre: string): string {
  let n = nombre;
  let i = 2;
  while (archivosRespaldo.some((r) => r.nombre === n + '.db')) n = `${nombre}-${i++}`;
  archivosRespaldo.unshift({ nombre: n + '.db', bytes: JSON.stringify(tablas).length, modificado: Math.floor(Date.now() / 1000) });
  return 'C:\\Usuarios\\(simulado)\\respaldos\\' + n + '.db';
}

const vivos = (t: string) => tablas[t].filter((f) => !f.anulado);

export async function simulado(cmd: string, args: Record<string, unknown> = {}): Promise<unknown> {
  await new Promise((r) => setTimeout(r, 30));
  switch (cmd) {
    case 'info': {
      const imps = vivos('importaciones');
      return {
        version: '0.4.2 (simulada)',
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
      if (t in tablas) return t === 'importaciones' ? [...tablas[t]].reverse() : vivos(t);
      throw new Error('Tabla desconocida: ' + t);
    }
    case 'importar': {
      const d = args.datos as Record<string, unknown>;
      const previos = vivos('animales').length;
      const respaldo = previos ? respaldar('antes-de-importar') : null;
      let anulados = 0;
      if (previos) for (const t of Object.keys(tablas)) if (!NO_SE_ANULAN.has(t)) for (const f of vivos(t)) { f.anulado = 1; anulados++; }
      const insertados: Record<string, number> = {};
      for (const t of Object.keys(tablas)) {
        if (NO_SE_ANULAN.has(t)) continue;
        const l = (d[t] as Fila[]) ?? [];
        tablas[t].push(...l.map((f) => ({ ...f })));
        insertados[t] = l.length;
      }
      return { insertados, anulados, respaldo };
    }
    case 'guardar_cambios': {
      const d = args.datos as Record<string, unknown>;
      const anim = tablas.animales;
      let nuevos = 0, cambiados = 0, anulados = 0;
      for (const f of (d.nuevos as Fila[]) ?? []) { anim.push({ ...f }); nuevos++; }
      for (const c of (d.cambios as { id: string; despues: Fila }[]) ?? []) {
        const a = anim.find((x) => x.id === c.id && !x.anulado);
        if (!a) throw new Error('No se encontró el animal ' + c.id);
        Object.assign(a, c.despues);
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
      const d = args.datos as { cambios: { id: string; rgd: string }[] };
      let cambiados = 0;
      for (const c of d.cambios) {
        const t = vivos('toros').find((x) => x.id === c.id);
        if (!t) throw new Error('No se encontró el toro ' + c.id);
        if ((t.rgd ?? '') !== c.rgd.trim()) { t.rgd = c.rgd.trim() || null; cambiados++; }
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
      const d = args.datos as { importacion_id: string; eventos: Fila[]; anular_origen: string; preferencias?: string };
      const respaldo = d.anular_origen ? respaldar('antes-de-pasar-pesos') : null;
      if (d.eventos.some((ev) => !vivos('animales').some((a) => a.id === ev.animal_id))) throw new Error('FOREIGN KEY constraint failed');
      let anulados = 0;
      if (d.anular_origen) {
        for (const f of vivos('eventos_trabajo')) {
          if (f.importacion_id === d.importacion_id && String(f.origen ?? '').startsWith(d.anular_origen)) { f.anulado = 1; anulados++; }
        }
      }
      tablas.eventos_trabajo.push(...d.eventos.map((f) => ({ ...f })));
      if (typeof d.preferencias === 'string') config.pesos_pasar = d.preferencias;
      return { insertados: d.eventos.length, anulados, respaldo };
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
