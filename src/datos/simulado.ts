// Base simulada en memoria para abrir las pantallas en un navegador (sin la app de escritorio).
// Imita los comandos de src-tauri/src/lib.rs. No guarda nada al cerrar.
type Fila = Record<string, unknown>;

const tablas: Record<string, Fila[]> = { importaciones: [], animales: [], funciones: [], registros_asocebu: [], toros: [], eventos_repro: [] };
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
        version: '0.3.3 (simulada)',
        rutaBd: 'C:\\Usuarios\\(simulado)\\ganadera.db',
        rutaRespaldos: 'C:\\Usuarios\\(simulado)\\respaldos',
        activos: vivos('animales').filter((a) => a.estado === 'Activo').length,
        total: vivos('animales').length,
        ultimaImportacion: imps[imps.length - 1] ?? null,
        respaldos: archivosRespaldo.length,
        ultimoRespaldo: archivosRespaldo[0] ?? null,
        dispositivoId: 'navegador',
        cabanaId: 'el-reino',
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
      if (previos) for (const t of Object.keys(tablas)) for (const f of vivos(t)) { f.anulado = 1; anulados++; }
      const insertados: Record<string, number> = {};
      for (const t of Object.keys(tablas)) {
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
