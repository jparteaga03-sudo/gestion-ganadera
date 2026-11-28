// PESAJES: los pesos, la condición corporal, la calificación para el servicio y las asistencias que ya están en el Excel
// de la cabaña. Las columnas se reconocen por su título (nunca por su posición): «PESAJE 20/08/26», «ASIST. Y PESAJE
// 1/10/26», «PESAJE COMERC. 2/10/26», «PESO DE INGRESO», «PESO», «CC» y «EVALUACIÓN REPROD. (DIA 0 L.A.)» del
// INVENTARIO GENERAL, y el archivo PESAJES_DESTETES (un ternero por fila, con sus pesos por fecha y su condición).
// Decisiones del 20/10/2026: el Día 0 de las L.A. fue el 19/10/2026 y el peso de ingreso de las donantes es del
// 14/08/2026 (el título no trae la fecha: el dueño la escribe y la app la recuerda); la HABILIDAD MATERNA y el LOTE
// ASIGNADO del archivo de destetes no se guardan.
import type { Celda, Fecha, Libro } from './texto.ts';
import { diasEntre, esAreteA, esFechaCelda, fechaDeTitulo, fmt, numNorm, s, toDate } from './texto.ts';
import { letraColumna, normTitulo } from './columnas.ts';

/** Cómo se guarda una columna. */
export type ComoPeso = 'PESO' | 'CC' | 'CALIF' | 'ASIST' | 'NAC' | 'NO';

export const TEXTO_COMO: Record<ComoPeso, string> = {
  PESO: 'Peso (kg)',
  CC: 'Condición corporal (1 a 5)',
  CALIF: 'Calificación para el servicio (Día 0)',
  ASIST: 'Solo asistencia (vino ese día)',
  NAC: 'Peso al nacimiento (con la fecha de nacimiento)',
  NO: 'No pasar',
};

export type TipoEventoTrabajo = 'peso' | 'cc' | 'calificacion' | 'asistencia' | 'leche' | 'toro' | 'aspiracion' | 'servicio' | 'diagnostico' | 'tropa' | 'trabajo' | 'aborto' | 'secado' | 'celo' | 'ginecologia' | 'caso' | 'casoCerrado' | 'curacion' | 'hormonal' | 'estadoProductivo' | 'potencialMaternal' | 'notaPermanente' | 'asocebuQuitado';

/** Un dato de un animal en un trabajo: un peso, una condición corporal, una calificación o una asistencia. */
export interface EventoTrabajo {
  animal: string;
  fecha: Fecha | null;
  fechaAprox: boolean;
  tipo: TipoEventoTrabajo;
  /** «Pesaje · 20/08/2026», «Día 0 L.A. · 19/10/2026», «Pesaje de destetes · 23/08/2026»… */
  trabajo: string;
  /** Peso en kg o condición corporal. */
  valor: number | null;
  /** Calificación: Buena, Regular, Refugo o Preñada. Asistencia: vacío. */
  texto: string;
  /** Lo que el Excel decía además («INSEMINAR SOLO EN EL DERECHO»). */
  nota: string;
  /** Asistencia: Vino sin pesarse, Se pasó. Calificación: Entra al servicio, Refugada. */
  resultado: string;
  origen: string;
  /** Leche: litros de la mañana y de la tarde ({ am, pm }). */
  datos?: Record<string, number | string | null>;
}

export interface ColumnaPeso {
  hoja: string;
  i: number;
  letra: string;
  /** Para recordar lo elegido aunque la columna cambie de lugar: hoja + título. */
  clave: string;
  titulo: string;
  sugerido: ComoPeso;
  fechaTitulo: Fecha | null;
  anioCorregido: boolean;
  /** El título no trae la fecha: la escribe el dueño («PESO DE INGRESO», el Día 0 de las L.A.). */
  necesitaFecha: boolean;
  /** Columnas que van juntas al mismo trabajo (el Día 0 de las L.A.: PESO, CC y EVALUACIÓN). */
  grupo: string;
  /** Nombre del trabajo que se propone. */
  trabajoSug: string;
}

export interface EleccionPeso {
  como: ComoPeso;
  /** Fecha escrita por el dueño cuando el título no la trae. */
  fecha: Fecha | null;
}
export type EleccionesPesos = Record<string, EleccionPeso>;

export interface AnimalPesos {
  clave: string;
  origen: Celda[];
  nacimiento?: Fecha | null;
}

export interface InfoColumnaPeso {
  clave: string;
  como: ComoPeso;
  /** Celdas con algo escrito. */
  n: number;
  /** Datos que se guardan (pesos, condiciones, calificaciones). */
  guardados: number;
  /** «ASISTENCIA», «SE PASÓ»: vino sin dato; se guarda la asistencia. */
  asistencias: number;
  /** «PENDIENTE», «FALTÓ», «NO», «-»: no vino; no se guarda nada. */
  sinVenir: number;
  /** Fuera de rango (un peso de 5 kg o de 2.000) o un texto que no se entiende. */
  raros: { valor: string; n: number }[];
  ejemplos: string[];
  trabajo: string;
  fechaTxt: string;
  /** Pesos o condiciones: mínimo, máximo y promedio. */
  min: number | null;
  max: number | null;
  promedio: number | null;
  /** Calificación: cuántas de cada una. */
  calificaciones: Record<string, number>;
  /** Archivo de destetes: terneros que no se encontraron en la base. */
  sinAnimal: number;
}

export interface ResultadoPesos {
  columnas: ColumnaPeso[];
  info: Record<string, InfoColumnaPeso>;
  eventos: EventoTrabajo[];
}

// ---------------------------------------------------------------- reconocer las columnas

const compacto = (v: Celda) => normTitulo(v).replace(/ /g, '');

const GRUPO_DIA0 = 'dia0';

function fechaEnTitulo(t: string, hoy: Fecha): { fecha: Fecha; corregida: boolean } | null {
  const f = fechaDeTitulo(t);
  if (!f) return null;
  if (f <= hoy) return { fecha: f, corregida: false };
  // un año del título que queda en el futuro es el de este año
  const y = Number(hoy.slice(0, 4));
  const g = `${y}${f.slice(4)}`;
  return g <= hoy ? { fecha: g, corregida: true } : { fecha: f, corregida: false };
}

function columna(hoja: string, i: number, titulo: Celda, sugerido: ComoPeso, extra: Partial<ColumnaPeso>, vistas: Map<string, number>): ColumnaPeso {
  const base = `${hoja}|${compacto(titulo)}`;
  const n = (vistas.get(base) ?? 0) + 1;
  vistas.set(base, n);
  return {
    hoja, i, letra: letraColumna(i), clave: n > 1 ? `${base}#${n}` : base, titulo: s(titulo).replace(/\s+/g, ' '), sugerido,
    fechaTitulo: null, anioCorregido: false, necesitaFecha: false, grupo: '', trabajoSug: '', ...extra,
  };
}

/**
 * Columnas de pesos, condición, calificación y asistencia del INVENTARIO GENERAL (en toda la hoja: el PESO y la CC del
 * Día 0 están entre los datos del animal, los pesajes entre los trabajos).
 */
export function columnasPesos(titulos: Celda[], hoy: Fecha, hoja = 'INVENTARIO GENERAL'): ColumnaPeso[] {
  const cols: ColumnaPeso[] = [];
  const vistas = new Map<string, number>();
  // fecha del último «DIA 0 dd/mm/aa» visto: la calificación que le sigue es de ese Día 0 (IATF N.º 8 en tres grupos)
  let dia0: { fecha: Fecha; corregida: boolean } | null = null;
  for (let i = 0; i < titulos.length; i++) {
    const raw = s(titulos[i]);
    const t = compacto(raw);
    if (!t) continue;
    const ft = fechaEnTitulo(raw, hoy);
    const conFecha = ft ? { fechaTitulo: ft.fecha, anioCorregido: ft.corregida } : {};
    if (/^DIA0/.test(t) && ft) dia0 = ft;
    else if (/^PRESERV|^DIA\d/.test(t) && !/^DIA(8|10)/.test(t)) dia0 = null;
    if (/^CALIFICACION/.test(t)) {
      cols.push(columna(hoja, i, raw, 'CALIF', dia0
        ? { fechaTitulo: dia0.fecha, anioCorregido: dia0.corregida, trabajoSug: 'Día 0 L.A.' }
        : { necesitaFecha: true, grupo: GRUPO_DIA0, trabajoSug: 'Día 0 L.A.' }, vistas));
    } else if (t === 'PESO') {
      cols.push(columna(hoja, i, raw, 'PESO', { necesitaFecha: true, grupo: GRUPO_DIA0, trabajoSug: 'Día 0 L.A.' }, vistas));
    } else if (t === 'CC' || t === 'CONDICIONCORPORAL') {
      cols.push(columna(hoja, i, raw, 'CC', { necesitaFecha: true, grupo: GRUPO_DIA0, trabajoSug: 'Día 0 L.A.' }, vistas));
    } else if (/^EVALUACIONREPROD/.test(t)) {
      cols.push(columna(hoja, i, raw, 'CALIF', { necesitaFecha: true, grupo: GRUPO_DIA0, trabajoSug: 'Día 0 L.A.' }, vistas));
    } else if (/^PESOALNAC/.test(t)) {
      cols.push(columna(hoja, i, raw, 'NAC', { trabajoSug: 'Peso al nacimiento' }, vistas));
    } else if (/^PESODEINGRESO/.test(t)) {
      cols.push(columna(hoja, i, raw, 'PESO', { necesitaFecha: true, grupo: 'ingreso', trabajoSug: 'Peso de ingreso' }, vistas));
    } else if (/^(ASIST\w*Y)?PESAJE/.test(t) || /^PESOS?\d/.test(t)) {
      const comerc = /COMERC/.test(t);
      cols.push(columna(hoja, i, raw, 'PESO', { ...conFecha, necesitaFecha: !ft, trabajoSug: comerc ? 'Pesaje comerciales' : 'Pesaje' }, vistas));
    } else if (/^DESTETES?\d/.test(t) || (/^DESTETES?$/.test(t) && ft)) {
      cols.push(columna(hoja, i, raw, 'ASIST', { ...conFecha, necesitaFecha: !ft, trabajoSug: 'Destete' }, vistas));
    }
  }
  return cols;
}

// ---------------------------------------------------------------- leer las celdas

const NO_VINO = /^(NO|FALSE|FALSO|PENDIENTE|FALTO|NOASISTIO|NOVINO|0|-|—)$/;

/** Un peso o una condición escritos en la celda (acepta «350», «350,5», «3.2»). */
function numero(v: Celda): number | null {
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  if (typeof v !== 'string') return null;
  const x = v.trim().replace(/\s*(KG|K)$/i, '').replace(',', '.');
  if (!/^\d+(\.\d+)?$/.test(x)) return null;
  return Number(x);
}

type Celdita = { k: 'num'; v: number } | { k: 'asist'; r: string } | { k: 'novino' } | { k: 'vacia' } | { k: 'calif'; t: string; nota: string } | { k: 'raro' };

function leerCelda(v: Celda, como: ComoPeso): Celdita {
  if (v === null || v === undefined || (typeof v === 'string' && !v.trim())) return { k: 'vacia' };
  if (typeof v === 'boolean') return v ? { k: 'asist', r: 'Vino' } : { k: 'novino' };
  if (esFechaCelda(v) || (typeof v === 'string' && toDate(v))) return { k: 'raro' };
  if (typeof v === 'string' && /^[-—–]+$/.test(v.trim())) return { k: 'novino' };
  const c = compacto(v);
  if (como === 'CALIF') {
    const raw = s(v).trim();
    const nota = /["“”«]([^"“”»]+)["“”»]/.exec(raw)?.[1]?.trim() ?? '';
    if (c.startsWith('BUENA')) return { k: 'calif', t: 'Buena', nota };
    if (c.startsWith('REGULAR')) return { k: 'calif', t: 'Regular', nota };
    if (c.startsWith('MALA') || c.startsWith('REFUG')) return { k: 'calif', t: 'Refugo', nota: nota || (c.startsWith('MALA') ? '' : raw.replace(/^REFUG\w*\s*/i, '').trim()) };
    if (c.startsWith('PRENADA') || c.startsWith('PREÑADA')) return { k: 'calif', t: 'Preñada', nota };
    if (c.startsWith('DESCARTE')) return { k: 'calif', t: 'Descarte', nota: nota || raw.replace(/^DESCARTE\w*\s*/i, '').trim() };
    if (/^(ASISTENCIA|ASISTIO|✔|✓|SI|X)$/.test(c)) return { k: 'asist', r: 'Vino sin aplicar' };
    if (c.startsWith('SEPASO')) return { k: 'asist', r: 'Se pasó' };
    if (NO_VINO.test(c)) return { k: 'novino' };
    return { k: 'raro' };
  }
  const n = numero(v);
  if (n !== null) {
    if (como === 'ASIST') return { k: 'asist', r: 'Vino' };
    return { k: 'num', v: n };
  }
  if (/^(ASISTENCIA|ASISTIO)$/.test(c)) return { k: 'asist', r: 'Vino sin pesarse' };
  if (c === '✔' || c === '✓' || /^(SI|X|TRUE|VERDADERO|OK)$/.test(c)) return { k: 'asist', r: 'Vino' };
  if (c.startsWith('SEPASO')) return { k: 'asist', r: 'Se pasó' };
  if (NO_VINO.test(c) || c.startsWith('PENDIENTE') || c.startsWith('SINASIST')) return { k: 'novino' };
  return { k: 'raro' };
}

const enRango = (como: ComoPeso, n: number) => (como === 'CC' ? n >= 1 && n <= 5 : como === 'NAC' ? n >= 10 && n <= 80 : n >= 20 && n <= 1300);

export interface OpcionesPesos {
  hoy: Fecha;
  elecciones?: EleccionesPesos;
  /** Archivo PESAJES_DESTETES, ya leído y enlazado. */
  destetes?: { p: PlanillaDestetes; enlace: Map<number, { clave: string | null; como: string }> };
}

function nombreTrabajo(c: ColumnaPeso, fecha: Fecha | null): string {
  return fecha ? `${c.trabajoSug} · ${fmt(fecha)}` : c.trabajoSug;
}

/**
 * Convierte las columnas de pesos en datos de cada animal, según lo elegido para cada columna. La fecha es la del
 * título o la que escribió el dueño; el peso al nacimiento lleva la fecha de nacimiento del animal.
 */
export function pesosDelExcel(titulos: Celda[], animales: AnimalPesos[], op: OpcionesPesos): ResultadoPesos {
  const hoy = op.hoy;
  const columnas = columnasPesos(titulos, hoy);
  const info: Record<string, InfoColumnaPeso> = {};
  const eventos: EventoTrabajo[] = [];
  const nuevaInfo = (c: ColumnaPeso, como: ComoPeso): InfoColumnaPeso => ({
    clave: c.clave, como, n: 0, guardados: 0, asistencias: 0, sinVenir: 0, raros: [], ejemplos: [], trabajo: '', fechaTxt: '', min: null, max: null, promedio: null,
    calificaciones: {}, sinAnimal: 0,
  });
  const anotarRaro = (x: InfoColumnaPeso, v: Celda) => {
    const t = esFechaCelda(v) ? fmt(v.f) : s(v);
    const r = x.raros.find((y) => y.valor === t);
    if (r) r.n++;
    else x.raros.push({ valor: t, n: 1 });
  };
  const ejemplo = (x: InfoColumnaPeso, v: Celda) => {
    const t = esFechaCelda(v) ? fmt(v.f) : s(v);
    if (t && x.ejemplos.length < 3 && !x.ejemplos.includes(t)) x.ejemplos.push(t);
  };
  const cerrar = (x: InfoColumnaPeso, valores: number[]) => {
    if (!valores.length) return;
    x.min = Math.min(...valores);
    x.max = Math.max(...valores);
    x.promedio = Math.round((valores.reduce((a, b) => a + b, 0) / valores.length) * 10) / 10;
  };
  // la fecha de un grupo (el Día 0) es una sola: la de la primera columna del grupo que la tenga
  const fechaGrupo = new Map<string, Fecha | null>();
  for (const c of columnas) {
    if (!c.grupo) continue;
    const el = op.elecciones?.[c.clave];
    if (el?.fecha && !fechaGrupo.get(c.grupo)) fechaGrupo.set(c.grupo, el.fecha);
  }
  // Día 0 de cada animal cuando el protocolo tuvo varios grupos con su fecha: el peso y la CC del Día 0 van con la
  // fecha del grupo en que se calificó (BUENA, REGULAR, REFUGO, DESCARTE; no la ASISTENCIA de otro grupo)
  const dia0Animal = new Map<string, Fecha>();
  const califConFecha = columnas.filter((c) => c.sugerido === 'CALIF' && c.fechaTitulo && (op.elecciones?.[c.clave]?.como ?? 'CALIF') === 'CALIF');
  if (califConFecha.length) {
    for (const a of animales) {
      for (const c of califConFecha) {
        const cel = leerCelda(c.i < a.origen.length ? a.origen[c.i] : null, 'CALIF');
        if (cel.k === 'calif') dia0Animal.set(a.clave, c.fechaTitulo!);
      }
    }
  }
  const procesar = (c: ColumnaPeso, como: ComoPeso, fecha: Fecha | null, fechaAprox: boolean, filas: { clave: string | null; v: Celda; nacimiento?: Fecha | null; sinAnimal?: boolean }[], trabajo: string, origenDe: (k: number) => string, porAnimal?: Map<string, Fecha>) => {
    const x = nuevaInfo(c, como);
    info[c.clave] = x;
    const valores: number[] = [];
    filas.forEach((f, k) => {
      const v = f.v;
      const cel = leerCelda(v, como);
      if (cel.k === 'vacia') return;
      x.n++;
      ejemplo(x, v);
      if (como === 'NO') return;
      if (f.sinAnimal || !f.clave) { x.sinAnimal++; return; }
      if (cel.k === 'novino') { x.sinVenir++; return; }
      if (cel.k === 'raro') { anotarRaro(x, v); return; }
      const propia = porAnimal?.get(f.clave) ?? null;
      const fe = como === 'NAC' ? f.nacimiento ?? null : propia ?? fecha;
      if (!fe && como !== 'NAC' && porAnimal) { x.sinVenir++; return; }
      const aprox = como === 'NAC' ? false : fechaAprox;
      const tr = propia ? nombreTrabajo(c, propia) : trabajo;
      const base = { animal: f.clave, fecha: fe, fechaAprox: aprox, trabajo: tr, valor: null as number | null, texto: '', nota: '', resultado: '', origen: origenDe(k) };
      if (cel.k === 'asist') {
        x.asistencias++;
        eventos.push({ ...base, tipo: 'asistencia', resultado: cel.r });
        return;
      }
      if (cel.k === 'calif') {
        x.guardados++;
        x.calificaciones[cel.t] = (x.calificaciones[cel.t] ?? 0) + 1;
        const refugo = cel.t === 'Refugo' || cel.t === 'Preñada' || cel.t === 'Descarte';
        eventos.push({ ...base, tipo: 'calificacion', texto: cel.t, nota: cel.nota, resultado: refugo ? 'Refugada' : 'Entra al servicio' });
        return;
      }
      if (!enRango(como, cel.v)) { anotarRaro(x, v); return; }
      x.guardados++;
      valores.push(cel.v);
      eventos.push({ ...base, tipo: como === 'CC' ? 'cc' : 'peso', valor: cel.v });
    });
    cerrar(x, valores);
    x.trabajo = trabajo;
    return x;
  };

  for (const c of columnas) {
    const el = op.elecciones?.[c.clave];
    const como = el?.como ?? c.sugerido;
    let fecha: Fecha | null = c.fechaTitulo;
    let fechaTxt = c.fechaTitulo ? `La del título: ${fmt(c.fechaTitulo)}` + (c.anioCorregido ? ' (el año del título estaba en el futuro: se tomó el de este año)' : '') : '';
    if (como === 'NAC') fechaTxt = 'La fecha de nacimiento de cada animal';
    else if (c.necesitaFecha) {
      fecha = el?.fecha ?? (c.grupo ? fechaGrupo.get(c.grupo) ?? null : null);
      fechaTxt = fecha ? `La que escribiste: ${fmt(fecha)}` : 'El título no trae la fecha: escríbela';
    }
    const trabajo = como === 'NO' ? '' : nombreTrabajo(c, fecha);
    const porAnimal = c.grupo === GRUPO_DIA0 && (como === 'PESO' || como === 'CC') && dia0Animal.size ? dia0Animal : undefined;
    const x = procesar(
      c, como, fecha, false,
      animales.map((a) => ({ clave: a.clave, v: c.i < a.origen.length ? a.origen[c.i] : null, nacimiento: a.nacimiento })),
      trabajo, () => `Excel · ${c.hoja} · ${c.titulo} (columna ${c.letra})`, porAnimal,
    );
    x.fechaTxt = como === 'NO' ? 'No se pasa' : porAnimal
      ? `La del Día 0 de cada animal (${[...new Set(dia0Animal.values())].sort().map(fmt).join(', ')})` + (fecha ? `; si no se calificó, ${fmt(fecha)}` : '')
      : fechaTxt;
    if (como !== 'NO' && como !== 'NAC' && !fecha && !porAnimal) {
      // sin fecha no se guarda nada: se avisa
      for (let k = eventos.length - 1; k >= 0 && eventos[k].origen.endsWith(`(columna ${c.letra})`) && eventos[k].trabajo === trabajo; k--) eventos.splice(k, 1);
      x.guardados = 0;
      x.asistencias = 0;
    }
  }

  // ---- archivo PESAJES_DESTETES
  if (op.destetes) {
    const { p, enlace } = op.destetes;
    for (const c of p.columnas) {
      columnas.push(c);
      const el = op.elecciones?.[c.clave];
      const como = el?.como ?? c.sugerido;
      const fecha = c.fechaTitulo ?? el?.fecha ?? (como === 'CC' ? p.ultimaFecha : null);
      const aprox = como === 'CC' && !c.fechaTitulo && !el?.fecha && !!p.ultimaFecha;
      const trabajo = como === 'NO' ? '' : nombreTrabajo(c, fecha);
      const x = procesar(
        c, como, fecha, aprox,
        p.filas.map((f) => { const en = enlace.get(f.fila); return { clave: en?.clave ?? null, v: f.celdas[c.i], sinAnimal: !en?.clave }; }),
        trabajo, (k) => `Excel · ${p.hoja} · ${c.titulo} (columna ${c.letra}, fila ${p.filas[k].fila})`,
      );
      x.fechaTxt = como === 'NO' ? 'No se pasa' : c.fechaTitulo ? `La del título: ${fmt(c.fechaTitulo)}` : fecha ? (aprox ? `La del último pesaje del archivo: ${fmt(fecha)} (aprox.)` : `La que escribiste: ${fmt(fecha)}`) : 'El título no trae la fecha: escríbela';
      if (como !== 'NO' && !fecha) {
        for (let k = eventos.length - 1; k >= 0 && eventos[k].trabajo === trabajo && eventos[k].origen.startsWith(`Excel · ${p.hoja} · ${c.titulo}`); k--) eventos.splice(k, 1);
        x.guardados = 0;
        x.asistencias = 0;
      }
    }
  }
  return { columnas, info, eventos };
}

// ---------------------------------------------------------------- archivo PESAJES_DESTETES

export interface FilaDestete {
  fila: number;
  /** N.º de ternero o arete ASOCEBÚ tal como está escrito. */
  ternero: string;
  raza: string;
  celdas: Celda[];
}

export interface PlanillaDestetes {
  hoja: string;
  columnas: ColumnaPeso[];
  filas: FilaDestete[];
  /** Fecha del último pesaje del archivo (para la CC, que no trae fecha). */
  ultimaFecha: Fecha | null;
}

/** Lee el archivo PESAJES_DESTETES: la primera hoja con N° TERNERO y columnas PESO (dd/mm/aa). */
export function leerDestetes(libro: Libro, hoy: Fecha): PlanillaDestetes | null {
  for (const nombre of Object.keys(libro)) {
    const ws = libro[nombre];
    for (let k = 0; k < Math.min(10, ws.length); k++) {
      const T = ws[k] ?? [];
      const n = T.map(compacto);
      const cTer = n.findIndex((x) => /^N?TERNERO/.test(x) || x === 'TERNERO');
      if (cTer < 0 || !n.some((x) => x.startsWith('PESO'))) continue;
      const cRaza = n.indexOf('RAZA');
      const vistas = new Map<string, number>();
      const columnas: ColumnaPeso[] = [];
      let ultima: Fecha | null = null;
      for (let j = 0; j < T.length; j++) {
        const raw = s(T[j]);
        const t = compacto(raw);
        if (!t) continue;
        const ft = fechaEnTitulo(raw, hoy);
        const conFecha = ft ? { fechaTitulo: ft.fecha, anioCorregido: ft.corregida } : {};
        if (/^PESO/.test(t) && !/NAC/.test(t)) {
          columnas.push(columna(nombre, j, raw, 'PESO', { ...conFecha, necesitaFecha: !ft, trabajoSug: 'Pesaje de destetes' }, vistas));
          if (ft && (!ultima || ft.fecha > ultima)) ultima = ft.fecha;
        } else if (t === 'CC' || t === 'CONDICIONCORPORAL') {
          columnas.push(columna(nombre, j, raw, 'CC', { trabajoSug: 'Pesaje de destetes' }, vistas));
        }
      }
      if (!columnas.length) continue;
      const filas: FilaDestete[] = [];
      for (let r = k + 1; r < ws.length; r++) {
        const f = ws[r] ?? [];
        const ter = s(f[cTer]).trim();
        if (!ter) continue;
        filas.push({ fila: r + 1, ternero: ter, raza: cRaza >= 0 ? s(f[cRaza]) : '', celdas: f });
      }
      return { hoja: nombre, columnas, filas, ultimaFecha: ultima };
    }
  }
  return null;
}

export interface AnimalDestete {
  clave: string;
  ternero: string;
  areteA: string;
  estado: string;
  lote: string;
  /** Para lo escrito de otra forma (v0.9.17): chip (últimos 4), lomo, registros y categoría. */
  eid?: string;
  lomo?: string;
  registros?: string[];
  categoria?: string;
}

/** Las partes de una identificación compuesta: «150 - REI-27», «72 (4702-A)», «PV-04 -279», «7310-A - 0913». */
export function partesIdentificacion(v: string): string[] {
  return v.toUpperCase().split(/\s+-\s*|\s*-\s+|[()\/,;]|\s+/).map((x) => x.trim().replace(/^-+|-+$/g, '')).filter(Boolean);
}

/**
 * Enlaza cada fila del archivo de destetes con un animal de la base: por el arete ASOCEBÚ («7321-A») o por el N.º de
 * ternero. Si el número está repetido, se prefiere el que sigue en el hato y está en DESTETES; si sigue repetido, no se
 * enlaza (se muestra para corregirlo).
 */
export function enlazarDestetes(p: PlanillaDestetes, animales: AnimalDestete[]): Map<number, { clave: string | null; como: string }> {
  const porArete = new Map<string, AnimalDestete[]>();
  const porTernero = new Map<string, AnimalDestete[]>();
  const norm = (v: string) => v.toUpperCase().replace(/\s+/g, '').replace(/-?A$/, '') + 'A';
  for (const a of animales) {
    if (a.areteA) porArete.set(norm(a.areteA), [...(porArete.get(norm(a.areteA)) ?? []), a]);
    const t = numNorm(a.ternero);
    if (t) porTernero.set(t, [...(porTernero.get(t) ?? []), a]);
  }
  const salida = new Map<number, { clave: string | null; como: string }>();
  for (const f of p.filas) {
    const t = f.ternero.toUpperCase().replace(/\s+/g, '');
    if (/^S\/?N$/.test(t)) { salida.set(f.fila, { clave: null, como: 'sin número (S/N)' }); continue; }
    let cand: AnimalDestete[] = [];
    let como = '';
    if (esAreteA(t)) { cand = porArete.get(norm(t)) ?? []; como = 'arete ASOCEBÚ'; }
    else { cand = porTernero.get(numNorm(t)) ?? []; como = 'N.º de ternero'; }
    // v0.9.22: el archivo es de terneros: una vaca adulta o un toro nunca recibe estos pesos (ni por su N.º de ternero de
    // cuando era cría, ni por su lomo, ni por los últimos números del chip).
    const adultos = cand.filter(adulto);
    cand = cand.filter((a) => !adulto(a));
    if (cand.length > 1) {
      const vivos = cand.filter((a) => a.estado === 'Activo');
      const dest = vivos.filter((a) => /DESTETE/.test(normTitulo(a.lote)));
      cand = dest.length === 1 ? dest : vivos.length === 1 ? vivos : cand;
    }
    if (cand.length === 1) { salida.set(f.fila, { clave: cand[0].clave, como }); continue; }
    // v0.9.17: escrito de otra forma (con el registro, el lomo, el arete entre paréntesis o los últimos 4 del chip)
    const otro = porOtraIdentificacion(f.ternero);
    if (otro) { salida.set(f.fila, otro); continue; }
    if (cand.length > 1) salida.set(f.fila, { clave: null, como: `${como} repetido (${cand.length} animales)` });
    else if (adultos.length || adultoDe(f.ternero)) salida.set(f.fila, { clave: null, como: `${como} no está en la base (${adultoTexto(adultos[0] ?? adultoDe(f.ternero)!)}; no se enlaza)` });
    else salida.set(f.fila, { clave: null, como: `${como} no está en la base` });
  }
  return salida;

  /** Una vaca (primípara o multípara) o un toro, salvo que esté en una tropa de terneros (categoría mal escrita en el Excel). */
  function adulto(a: AnimalDestete): boolean {
    return /MULTIPARA|PRIMIPARA|^TORO$|^VACA/.test(normTitulo(a.categoria ?? '').trim()) && !/DESTETE|LACTANTE|TERNER|TORILL/.test(normTitulo(a.lote));
  }
  function adultoTexto(a: AnimalDestete): string {
    const cat = (a.categoria ?? '').trim();
    return `ese número solo coincide con ${/TORO/i.test(cat) ? 'un toro' : 'una vaca adulta'}${a.lomo ? ` de lomo ${a.lomo}` : ''}${a.lote ? ` (${a.lote})` : ''}`;
  }
  /** El primer adulto que coincide con alguna parte (para explicar por qué no se enlazó). */
  function adultoDe(texto: string): AnimalDestete | null {
    for (const tk of partesIdentificacion(texto)) {
      const c = tk.replace(/\s+/g, '').toUpperCase();
      const a = animales.find((x) => adulto(x) && ((x.lomo && alnum(x.lomo) === alnum(c)) || (/^\d+$/.test(c) && numNorm(x.ternero) === numNorm(c)) || (x.registros ?? []).some((r) => r && regNorm(r) === regNorm(c))));
      if (a) return a;
    }
    return null;
  }

  function porOtraIdentificacion(texto: string): { clave: string; como: string } | null {
    const hallados = new Map<string, { a: AnimalDestete; como: string }>();
    for (const tk of partesIdentificacion(texto)) {
      const r = unoDe(tk);
      if (r && !hallados.has(r.a.clave)) hallados.set(r.a.clave, r);
    }
    let l = [...hallados.values()];
    // «72 (4702-A)», «171 - 280»: si una parte da un ternero y otra una vaca adulta, vale el ternero
    if (l.length > 1 && l.some((x) => !adulto(x.a))) l = l.filter((x) => !adulto(x.a));
    return l.length === 1 ? { clave: l[0].a.clave, como: l[0].como } : null;
  }
  /** Entre varios, solo los jóvenes (el archivo es de destetes; v0.9.22: nunca una vaca adulta ni un toro); después el
   *  activo, la cría o el de la tropa de destetes. */
  function unico(l: AnimalDestete[]): AnimalDestete | null {
    l = l.filter((a) => !adulto(a));
    if (l.length === 1) return l[0];
    const vivos = l.filter((a) => a.estado === 'Activo');
    if (vivos.length === 1) return vivos[0];
    const crias = vivos.filter((a) => /LACTANTE|DESTETE|TORILLO/.test(normTitulo(a.categoria ?? '')) || /DESTETE/.test(normTitulo(a.lote)));
    return crias.length === 1 ? crias[0] : null;
  }
  function alnum(v: string) { return v.toUpperCase().replace(/[^A-Z0-9]/g, ''); }
  // registro sin ceros a la izquierda en el número: «REIL-74» = «REIL-074»
  function regNorm(v: string) { return v.toUpperCase().replace(/\s+/g, '').replace(/-0+(\d)/g, '-$1'); }
  function unoDe(tk: string): { a: AnimalDestete; como: string } | null {
    const c = tk.replace(/\s+/g, '').toUpperCase();
    if (esAreteA(c)) { const a = unico(porArete.get(norm(c)) ?? []); if (a) return { a, como: 'arete ASOCEBÚ' }; }
    const reg = unico(animales.filter((a) => (a.registros ?? []).some((r) => r && regNorm(r) === regNorm(c))));
    if (reg) return { a: reg, como: 'registro' };
    if (/^\d+$/.test(c)) {
      const t = unico(porTernero.get(numNorm(c)) ?? []);
      if (t) return { a: t, como: 'N.º de ternero' };
      // el número del arete ASOCEBÚ escrito sin la «A» (7254 = 7254-A)
      const ar = unico(porArete.get(norm(c)) ?? []);
      if (ar) return { a: ar, como: 'arete ASOCEBÚ (sin la A)' };
      // los últimos números del chip (3 o 4), solo entre los jóvenes: nunca una vaca adulta ni un toro
      if (c.length >= 3 && c.length <= 4) {
        const u = unico(animales.filter((a) => (a.eid ?? '').replace(/\D/g, '').length >= 10 && (a.eid ?? '').replace(/\D/g, '').endsWith(c.padStart(4, '0'))));
        if (u) return { a: u, como: 'últimos números del chip' };
      }
    }
    const lomo = unico(animales.filter((a) => a.lomo && alnum(a.lomo) === alnum(c)));
    if (lomo) return { a: lomo, como: 'lomo' };
    return null;
  }
}

// ---------------------------------------------------------------- lo que se ve en el módulo

/** Lo mínimo de un dato guardado para los resúmenes. */
export interface EventoTrabajoResumen {
  id: string;
  animal: string;
  fecha: Fecha | null;
  fechaAprox: boolean;
  tipo: string;
  trabajo: string;
  valor: number | null;
  texto: string;
  resultado: string;
}

export interface ResumenTrabajoPesos {
  nombre: string;
  desde: Fecha | null;
  hasta: Fecha | null;
  /** Animales con algún dato o asistencia. */
  animales: number;
  pesados: number;
  promedio: number | null;
  min: number | null;
  max: number | null;
  conCc: number;
  promedioCc: number | null;
  calificaciones: Record<string, number>;
  asistencias: Record<string, number>;
  aprox: number;
}

export function resumirTrabajosPesos<T extends EventoTrabajoResumen>(evs: T[]): ResumenTrabajoPesos[] {
  const m = new Map<string, ResumenTrabajoPesos & { ids: Set<string>; pesos: number[]; ccs: number[] }>();
  for (const e of evs) {
    const k = e.trabajo || 'Sin trabajo';
    let r = m.get(k);
    if (!r) {
      r = { nombre: k, desde: null, hasta: null, animales: 0, pesados: 0, promedio: null, min: null, max: null, conCc: 0, promedioCc: null, calificaciones: {}, asistencias: {}, aprox: 0, ids: new Set(), pesos: [], ccs: [] };
      m.set(k, r);
    }
    r.ids.add(e.animal);
    if (e.fecha) {
      if (!r.desde || e.fecha < r.desde) r.desde = e.fecha;
      if (!r.hasta || e.fecha > r.hasta) r.hasta = e.fecha;
    }
    if (e.fechaAprox) r.aprox++;
    if (e.tipo === 'peso' && e.valor !== null) r.pesos.push(e.valor);
    if (e.tipo === 'cc' && e.valor !== null) r.ccs.push(e.valor);
    if (e.tipo === 'calificacion') r.calificaciones[e.texto] = (r.calificaciones[e.texto] ?? 0) + 1;
    if (e.tipo === 'asistencia') r.asistencias[e.resultado || 'Vino'] = (r.asistencias[e.resultado || 'Vino'] ?? 0) + 1;
  }
  const prom = (l: number[]) => (l.length ? Math.round((l.reduce((a, b) => a + b, 0) / l.length) * 10) / 10 : null);
  return [...m.values()]
    .map(({ ids, pesos, ccs, ...r }) => ({
      ...r, animales: ids.size, pesados: pesos.length, promedio: prom(pesos), min: pesos.length ? Math.min(...pesos) : null, max: pesos.length ? Math.max(...pesos) : null,
      conCc: ccs.length, promedioCc: prom(ccs),
    }))
    .sort((a, b) => (a.desde ?? '').localeCompare(b.desde ?? '') || a.nombre.localeCompare(b.nombre));
}

export interface PesoAnimal {
  fecha: Fecha;
  valor: number;
  trabajo: string;
  aprox: boolean;
}

/** Pesos de un animal del más viejo al más nuevo (solo los que tienen fecha). */
export function pesosDe<T extends EventoTrabajoResumen>(evs: T[]): PesoAnimal[] {
  return evs
    .filter((e) => e.tipo === 'peso' && e.valor !== null && e.fecha)
    .map((e) => ({ fecha: e.fecha!, valor: e.valor!, trabajo: e.trabajo, aprox: e.fechaAprox }))
    .sort((a, b) => a.fecha.localeCompare(b.fecha));
}

/** Ganancia diaria entre dos pesos (kg por día), o null si son del mismo día. */
export function gananciaDiaria(a: PesoAnimal, b: PesoAnimal): number | null {
  const d = diasEntre(a.fecha, b.fecha);
  if (d <= 0) return null;
  return Math.round(((b.valor - a.valor) / d) * 1000) / 1000;
}

/** Último peso de un animal, con el anterior y la ganancia diaria entre ambos. */
export function ultimoPeso<T extends EventoTrabajoResumen>(evs: T[]): { ultimo: PesoAnimal; anterior: PesoAnimal | null; ganancia: number | null } | null {
  const l = pesosDe(evs);
  if (!l.length) return null;
  const ultimo = l[l.length - 1];
  const anterior = l.length > 1 ? l[l.length - 2] : null;
  return { ultimo, anterior, ganancia: anterior ? gananciaDiaria(anterior, ultimo) : null };
}

export const CALIFICACIONES = ['Buena', 'Regular', 'Refugo', 'Descarte', 'Preñada'];

/** Datos de la manga que no son de PESAJES (tienen su módulo): leche, toro asignado, aspiración, casos, secado… (v0.9.21). */
export const TIPOS_FUERA_DE_PESAJES = new Set(['leche', 'toro', 'aspiracion', 'caso', 'casoCerrado', 'curacion', 'secado', 'celo', 'ginecologia', 'hormonal', 'estadoProductivo', 'reproAnulado', 'descarteQuitado', 'descarteClase', 'potencialMaternal', 'notaPermanente', 'asocebuQuitado']);
