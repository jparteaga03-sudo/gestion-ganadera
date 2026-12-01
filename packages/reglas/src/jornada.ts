// JORNADA DE TRABAJO: la manga. Reglas puras: qué se hace en cada jornada, quién está en la lista, cómo se lee lo que
// escribe el bastón o el operador (chip, número, calificación con 1/2/3), qué queda en la hoja de vida de cada pasada
// y el resumen en tiempo real (en lista, vinieron, faltan).
import type { Identificable } from './identificar.ts';
import { buscar } from './identificar.ts';
import type { EventoTrabajo, EventoTrabajoResumen, PesoAnimal } from './pesajes.ts';
import { CALIFICACIONES, ultimoPeso } from './pesajes.ts';
import type { Fecha } from './texto.ts';
import { diasEntre, fmt, sumarDias } from './texto.ts';
import { aplicaRepro } from './campos.ts';
import type { TrabajoJornada, VerManga } from './tipoTrabajo.ts';
import { cargasDe, datosDeAislados, esAspiracion, esJornadaDia0, hechoEnPasada, hechosAlPasar, nombreTrabajo, pasadaConTrabajo, situacionDia0, soloCheck, trabajosDe } from './tipoTrabajo.ts';
import type { ProtocoloJornada } from './protocolo.ts';
import { servicioEstimado, textoGestacion } from './gestacion.ts';

export interface ActividadesJornada {
  /** Calificación para el servicio (Buena, Regular, Refugo o Descarte, estas dos con su motivo). */
  calif: boolean;
  peso: boolean;
  cc: boolean;
  /** Control lechero: litros de la mañana y de la tarde. */
  leche?: boolean;
  /** Aspiración de donantes (OPU): ovocitos totales y viables. */
  opu?: boolean;
  /** Trabajo de ASOCEBÚ: inspección (RGN, RGD, L.A.), muestra de ADN, marca de fuego y arete ASOCEBÚ. */
  asocebu?: boolean;
  /** TIPO DE TRABAJO (v0.9): los trabajos de la jornada; las casillas de arriba son su unión (las jornadas viejas no los traen). */
  trabajos?: TrabajoJornada[];
  /** Datos extra que se ven en la manga. */
  ver?: VerManga;
  /** Día del protocolo de esta jornada (campaña que es un protocolo): etapa y grupo. */
  protocolo?: ProtocoloJornada | null;
  /**
   * 27/11/2026: jornada oculta que junta los trabajos aislados anotados fuera de la manga (desde ANIMALES o un módulo), una
   * por fecha. No se ve entre las jornadas, no cuenta asistencias ni faltas; lo que deja va a la hoja de vida como siempre.
   */
  fueraDeManga?: boolean;
  /** 01/12/2026: trabajo de pesaje creado en PESAJES: su tipo (Pesaje rutinario, de destetes, de selección…). */
  tipoPesaje?: string;
}

/** ¿Es la jornada oculta de los trabajos anotados fuera de la manga? */
export const esFueraDeManga = (j: { actividades: { fueraDeManga?: boolean } }): boolean => !!j.actividades.fueraDeManga;
export const NOMBRE_FUERA_DE_MANGA = 'Trabajos aislados';

/** Quiénes están en la lista. Sin lotes ni animales = todos los activos. */
export interface AlcanceJornada {
  lotes: string[];
  animales: string[];
}

export interface Jornada {
  id: string;
  nombre: string;
  tipo: string;
  fecha: Fecha;
  actividades: ActividadesJornada;
  alcance: AlcanceJornada;
  nota: string;
  estado: 'abierta' | 'cerrada';
  cerradaEn: string | null;
  /** Campaña a la que pertenece (sus animales son la lista); vacío = jornada suelta. */
  campanaId?: string | null;
}

export interface NoTrabajar {
  motivo: string;
  /** Calificación «Mala» del Día 0: queda refugada (no entra al servicio). */
  refugo?: boolean;
  /** Se escapó de la manga: si vuelve a pasar hoy, se trabaja. */
  escapo?: boolean;
}

export interface DatosPasada {
  /** Lo que se leyó o escribió (el chip del bastón, los 4 números, el lomo…). */
  leido: string;
  por: string;
  peso: number | null;
  cc: number | null;
  calif: string | null;
  nota: string;
  /** Observación de este día del protocolo (texto libre: «Perdió implante»). */
  obs?: string;
  noTrab: NoTrabajar | null;
  /** No estaba en la lista de la jornada (otro lote): se trabajó igual. */
  fueraDeLista: boolean;
  /** Los `hechos` los marcó la persona (desde la v0.9.34, al que pasa fuera de la lista elegida no se le marca nada solo). */
  hechosAMano?: boolean;
  /** Control lechero: litros de la mañana y de la tarde (vacía = seca). */
  leche?: { am: number | null; pm: number | null; seca?: boolean } | null;
  /** Día 0: toro o semen asignado para el servicio (nombre y RGD). */
  toro?: string;
  /** Día 0: tipo de semen del toro asignado (convencional o sexado; 06/11/2026). */
  semen?: '' | 'Convencional' | 'Sexado';
  /** Aspiración: ovocitos totales y viables de la donante. */
  opu?: { aspirados: number | null; viables: number | null } | null;
  /** Trabajos marcados como hechos (lo sanitario aplicado y los de solo el check). */
  hechos?: string[];
  /** Inseminación / IATF: toro o semen usado. */
  servicio?: { toro: string; semen?: '' | 'Convencional' | 'Sexado' } | null;
  /** Transferencia: embrión transferido (donante × toro). */
  /**
   * Transferencia: el embrión (donante × toro). Desde el 23/11/2026 la donante y el toro van en casillas separadas (para la
   * comunicación de servicio); `embrion` sigue siendo «donante × toro».
   */
  /** Transferencia: el embrión «DONANTE x TORO»; desde el 23/11/2026 donante y toro aparte. 25/11/2026 (corregir
   *  acasalamientos): tipo de semen, y de una donante de otra cabaña (que no está en el hato) su nombre y la raza. */
  transferencia?: { embrion: string; donante?: string; toro?: string; semen?: string; donanteNombre?: string; raza?: string; razaDonante?: string } | null;
  /** Quién inseminó, transfirió o aspiró (v0.9.17; se repite solo de la pasada anterior de la jornada). */
  tecnico?: string;
  /** Diagnóstico de preñez; si se palpó preñada sin fecha de servicio, la gestación que estimó el veterinario (días). */
  diag?: { resultado: 'Preñada' | 'Vacía'; dias?: number | null; metodo?: 'Palpación rectal' | 'Ecografía'; fecha?: Fecha | null } | null;
  /** Aborto anotado como trabajo aislado (v0.9.16): fecha y nota. */
  aborto?: { fecha: Fecha; nota: string } | null;
  /** v0.9.21, trabajos aislados: secado (queda Seca), celo observado, revisión ginecológica (un hallazgo abre un caso),
   *  diagnóstico de enfermedad o problema (abre un caso) y curaciones. `trabajo` = el id del trabajo aislado. */
  secado?: { fecha: Fecha; nota: string } | null;
  celo?: { fecha: Fecha; nota: string } | null;
  gineco?: { fecha: Fecha; hallazgo: string; nota: string; caso: string | null } | null;
  casos?: { id: string; trabajo: string; enfermedad: string; parte: string; nota: string }[];
  curaciones?: { id: string; trabajo: string; parte: string; producto: string; caso: string | null }[];
  /** Marcada en la manga como candidata a descarte (con su motivo), sea cual sea el trabajo de la jornada. */
  descarte?: { motivo: string } | null;
  /** Potencial maternal por la observación de la ubre (27/11/2026). */
  ubre?: { calif: 'Buena' | 'Regular' | 'Mala'; nota?: string } | null;
  /** Trabajos aislados de esta pasada (fuera de lo planeado para la jornada): cualquier trabajo del catálogo. */
  extras?: TrabajoJornada[];
  /** Dividir tropas: tropa a la que va, y cómo se eligió (recomendada por el peso, a mano o antes de empezar con filtros). */
  tropa?: string;
  /** 01/12/2026: «madre» = el ternero al pie va a la tropa a la que se mandó a su madre. */
  tropaPor?: 'peso' | 'mano' | 'antes' | 'madre';
  /** Se dio de baja en la manga (Vendido o Descarte). */
  baja?: string;
  /** Se dio de alta en la manga (animal nuevo). */
  alta?: boolean;
  /** ASOCEBÚ: lo que se revisó en la manga (lo llena su componente). */
  asocebu?: Record<string, unknown> | null;
}

export interface Pasada {
  id: string;
  jornadaId: string;
  animalId: string;
  hora: string;
  orden: number;
  datos: DatosPasada;
  /** Cuándo pasó de verdad (fecha y hora en que se leyó; una corrección no la cambia). */
  creadoEn?: string;
}

/**
 * 23/11/2026: el día en que pasó el animal. Una jornada abierta un día antes (o que siguió al día siguiente) tiene otra
 * fecha: el servicio va con el día real (la transferencia de la FIV N°9 se hizo el 21/11 en una jornada del 20/11).
 */
export const diaDePasada = (p: Pick<Pasada, 'creadoEn'>, j: { fecha: Fecha }): Fecha => (p.creadoEn && /^\d{4}-\d{2}-\d{2}/.test(p.creadoEn) ? p.creadoEn.slice(0, 10) : j.fecha);

export const TIPOS_JORNADA: { tipo: string; actividades: ActividadesJornada; ayuda: string }[] = [
  { tipo: 'Día 0', actividades: { calif: true, peso: true, cc: true }, ayuda: 'Calificación para el servicio (Buena, Regular, Refugo o Descarte), peso y condición corporal.' },
  { tipo: 'Pesaje', actividades: { calif: false, peso: true, cc: true }, ayuda: 'Peso y condición corporal.' },
  { tipo: 'Control lechero', actividades: { calif: false, peso: false, cc: false, leche: true }, ayuda: 'Litros de la mañana y de la tarde de cada vaca (o «Seca»).' },
  { tipo: 'Aspiración', actividades: { calif: false, peso: false, cc: false, opu: true }, ayuda: 'Ovocitos totales y viables de cada donante (OPU).' },
  { tipo: 'ASOCEBÚ', actividades: { calif: false, peso: false, cc: false, asocebu: true }, ayuda: 'Inspección del técnico de ASOCEBÚ: RGN, RGD o libro abierto, muestra de ADN, marca de fuego y arete ASOCEBÚ.' },
  { tipo: 'Asistencia', actividades: { calif: false, peso: false, cc: false }, ayuda: 'Solo quién vino (pre-servicio, Día 8, Día 10, destete…).' },
];

/** Motivos para no trabajar un animal que pasó por la manga. */
export const MOTIVOS_NO_TRABAJAR = ['Se escapó de la manga', 'Preñada', 'Enferma o en tratamiento', 'Condición corporal baja', 'Parió hace poco', 'Temperamento peligroso', 'Revisar en otra jornada'];
/** Motivos de refugo (no entra a este servicio; se puede volver a revisar en otro). */
// Motivos de refugo (pedido del 01/11/2026: sin «Sin cuerpo lúteo», «Problema de útero o vagina» ni «Vieja o sin dientes»;
// lo guardado con esos motivos se sigue leyendo tal cual).
export const MOTIVOS_REFUGO = ['Preñada', 'Recién parida', 'Condición corporal baja', 'Ovarios inactivos', 'Anestro profundo', 'Metritis', 'Cérvix torcido', 'Canal estrecho', 'Enferma o en tratamiento', 'Temperamento peligroso', 'Animal geriátrico'];
export const MOTIVO_ESCAPO = 'Se escapó de la manga';

/** Motivos de descarte (no sigue en la reproducción: pasa a la lista de candidatas a descarte). */
export const MOTIVOS_DESCARTE = ['Vieja o sin dientes', 'Repetidora (no preña)', 'Problema de útero o vagina', 'Ubre dañada o mastitis', 'Problema de patas', 'Temperamento peligroso', 'Enfermedad crónica', 'Baja producción'];

/** Las calificaciones del Día 0, en el orden de la lista desplegable (y de las teclas 1 a 4 en la casilla). */
export const CALIF_OPCIONES = ['Buena', 'Regular', 'Refugo', 'Descarte'];
/** Compatibilidad: las teclas son las mismas opciones. */
export const CALIF_TECLAS = CALIF_OPCIONES;
/** Refugo y Descarte llevan motivo. «Preñada» (de los Excel viejos) cuenta como refugo. */
export const califConMotivo = (c: string | null | undefined): boolean => c === 'Refugo' || c === 'Descarte';
export const esRefugo = (c: string | null | undefined): boolean => c === 'Refugo' || c === 'Preñada';

export const nombreJornada = (tipo: string, fecha: Fecha, lotes: string[]): string =>
  `${tipo}${lotes.length === 1 ? ' ' + lotes[0] : ''} · ${fmt(fecha)}`;

export const actividadesDe = (tipo: string): ActividadesJornada => ({ ...(TIPOS_JORNADA.find((t) => t.tipo === tipo)?.actividades ?? { calif: false, peso: false, cc: false }) });

export interface AnimalJornada extends Identificable {
  id: string;
  lote: string;
}

/** ¿Está en la lista de la jornada? (activo y de un lote del alcance, o elegido a mano). */
/**
 * Pasadas que la manga dejó «No es de este día…» (vino sin aplicar) y que hoy SÍ son de la lista de su jornada (por ejemplo,
 * la vaca entró al protocolo fuera de la lista en su Día 0). Se devuelven corregidas: sin el «no trabajar», sin «fuera de
 * lista» y con los trabajos de solo el check marcados, como si se hubiera tocado «Trabajar de todos modos» (06/11/2026).
 * No se tocan las de un día de servicio (inseminación o transferencia): ahí falta saber el toro o el embrión.
 */
export function pasadasQueSonDelDia(jornadas: Jornada[], pasadas: Pasada[], animales: AnimalJornada[]): Pasada[] {
  const porJ = new Map(jornadas.map((j) => [j.id, j]));
  const porA = new Map(animales.map((a) => [a.id, a]));
  const out: Pasada[] = [];
  for (const p of pasadas) {
    const nt = p.datos.noTrab;
    if (!nt || nt.escapo || nt.refugo || !/^No es de este día/.test(nt.motivo ?? '')) continue;
    const j = porJ.get(p.jornadaId);
    const a = porA.get(p.animalId);
    if (!j || !a || !enLista(j, a)) continue;
    const ts = trabajosDe(j);
    const c = cargasDe(ts);
    if (c.servicio || c.transferencia) continue;
    out.push({ ...p, datos: { ...p.datos, noTrab: null, fueraDeLista: false, hechos: p.datos.hechos?.length ? p.datos.hechos : hechosAlPasar(ts) } });
  }
  return out;
}

export function enLista(j: Pick<Jornada, 'alcance'>, a: AnimalJornada): boolean {
  if (a.estado !== 'Activo') return false;
  const { lotes, animales } = j.alcance;
  if (!lotes.length && !animales.length) return true;
  return lotes.includes(a.lote) || animales.includes(a.id);
}

export type Lectura<T> =
  | { tipo: 'animal'; animal: T; por: string }
  | { tipo: 'varios'; animales: T[]; por: string }
  | { tipo: 'ninguno' }
  | { tipo: 'calif'; calif: string }
  | { tipo: 'vacio' };

/**
 * Qué llegó por la casilla de lectura: el chip del bastón (15 números + Enter), los 4 números del arete, un lomo, un
 * N.º de ternero o un registro; o una calificación (1 a 4) para el animal que está en la manga.
 */
export function leerLectura<T extends Identificable>(texto: string, animales: T[], op: { calif: boolean }): Lectura<T> {
  const t = texto.trim();
  if (!t) return { tipo: 'vacio' };
  if (op.calif && /^[1-4]$/.test(t)) return { tipo: 'calif', calif: CALIF_OPCIONES[Number(t) - 1] };
  const r = buscar(t, animales);
  if (!r.length) return { tipo: 'ninguno' };
  if (r.length === 1) return { tipo: 'animal', animal: r[0].animal, por: r[0].por };
  // si hay uno solo activo entre varios (un lomo repetido con uno muerto), es ese
  const activos = r.filter((x) => x.animal.estado === 'Activo');
  if (activos.length === 1) return { tipo: 'animal', animal: activos[0].animal, por: activos[0].por };
  return { tipo: 'varios', animales: r.map((x) => x.animal), por: r[0].por };
}

/** Un número escrito a mano («412», «3,5», «3.5»); un chip de 15 números no es un número. */
export function leerNumero(txt: string, rango: [number, number]): { ok: true; v: number | null } | { ok: false; chip: boolean; error: string } {
  const t = txt.trim();
  if (!t) return { ok: true, v: null };
  if (/^\d{15}$/.test(t)) return { ok: false, chip: true, error: 'Es un chip, no un número.' };
  if (!/^\d+([.,]\d+)?$/.test(t)) return { ok: false, chip: false, error: 'Escribe solo números (con coma para los decimales).' };
  const v = Number(t.replace(',', '.'));
  if (v < rango[0] || v > rango[1]) return { ok: false, chip: false, error: `Tiene que estar entre ${rango[0]} y ${rango[1]}.` };
  return { ok: true, v: Math.round(v * 10) / 10 };
}

export const RANGO_PESO: [number, number] = [20, 1300];
export const RANGO_CC: [number, number] = [1, 5];

/** ¿El peso difiere más del 15 % del último? Se pide confirmar (decisión del diseño). */
export function pesoRaro(ultimo: PesoAnimal | null, nuevo: number): boolean {
  if (!ultimo) return false;
  return Math.abs(nuevo - ultimo.valor) / ultimo.valor > 0.15;
}

export const identificable = (a: AnimalJornada): Identificable => a;

/** «08:30» o «8.30» o «8» → «08:30»; vacío = sin límite; null si no se entiende. */
export function leerHora(txt: string): string | null | '' {
  const x = txt.trim().replace('.', ':').replace(/\s*h(s|rs)?$/i, '');
  if (!x) return '';
  const m = /^(\d{1,2})(?::(\d{2}))?$/.exec(x);
  if (!m) return null;
  const h = Number(m[1]), mi = Number(m[2] ?? '0');
  if (h > 23 || mi > 59) return null;
  return `${String(h).padStart(2, '0')}:${String(mi).padStart(2, '0')}`;
}

/** ¿La hora de la pasada («09:13:05») cae entre `desde` y `hasta` (incluidas; vacías = sin límite)? */
export function enHorario(hora: string, desde: string, hasta: string): boolean {
  const h = hora.slice(0, 5);
  return (!desde || h >= desde) && (!hasta || h <= hasta);
}

/** Los trabajos de una pasada: los de la jornada y los aislados que se agregaron en la manga para ese animal. */
export function trabajosDePasada(j: { tipo: string; actividades: Jornada['actividades'] }, d: { extras?: TrabajoJornada[] } | null | undefined): TrabajoJornada[] {
  return [...trabajosDe(j), ...(d?.extras ?? [])];
}

/** Lo que queda en la hoja de vida por una pasada (asistencia siempre; peso, CC y calificación si se cargaron). */
export function eventosDePasada(j: Jornada, p: Pasada): EventoTrabajo[] {
  const d = p.datos;
  const base = { animal: p.animalId, fecha: j.fecha, fechaAprox: false, trabajo: j.nombre, origen: `Manga · ${j.nombre} · ${p.hora.slice(0, 5)}` };
  const evs: EventoTrabajo[] = [];
  const trabajada = !d.noTrab || !!d.noTrab.refugo;
  // 19/11/2026: lo de un trabajo aislado queda aunque el animal no se trabajó en la jornada («No es de este día»…)
  const ais = datosDeAislados(d);
  const ok = (k: string) => trabajada || ais.has(k);
  const esAislado = (t: TrabajoJornada) => (d.extras ?? []).some((x) => x.id === t.id);
  const tec = d.tecnico?.trim() ?? '';
  // 27/11/2026: lo anotado fuera de la manga no es una asistencia al corral
  if (!j.actividades.fueraDeManga) evs.push({
    ...base, tipo: 'asistencia', valor: null, texto: '',
    nota: [d.noTrab && !d.noTrab.refugo ? d.noTrab.motivo : d.nota, d.obs?.trim() ? `Observación: ${d.obs.trim()}` : ''].filter(Boolean).join(' · '),
    resultado: !d.noTrab ? 'Vino' : d.noTrab.escapo ? 'Se pasó' : d.noTrab.refugo ? 'Vino' : 'Vino sin aplicar',
  });
  if (ok('peso') && d.peso !== null) evs.push({ ...base, tipo: 'peso', valor: d.peso, texto: '', nota: '', resultado: '' });
  if (ok('cc') && d.cc !== null) evs.push({ ...base, tipo: 'cc', valor: d.cc, texto: '', nota: '', resultado: '' });
  if (trabajada && d.leche && (d.leche.seca || d.leche.am !== null || d.leche.pm !== null)) {
    const total = d.leche.seca ? 0 : Math.round(((d.leche.am ?? 0) + (d.leche.pm ?? 0)) * 100) / 100;
    // secada hoy después de ordeñarla: queda «Seca» y la nota guarda con cuántos litros se secó
    const conLitros = d.leche.seca && (d.leche.am !== null || d.leche.pm !== null) ? Math.round(((d.leche.am ?? 0) + (d.leche.pm ?? 0)) * 100) / 100 : null;
    evs.push({ ...base, tipo: 'leche', valor: total, texto: d.leche.seca || !total ? 'Seca' : 'En producción', nota: conLitros !== null ? `Secada con ${String(conLitros).replace('.', ',')} L` : '', resultado: '', datos: { am: d.leche.seca ? 0 : d.leche.am, pm: d.leche.seca ? 0 : d.leche.pm, ...(conLitros !== null ? { secadaCon: conLitros } : {}) } });
  }
  // 19/11/2026: la aspirada queda en REPRODUCCIÓN aunque todavía no tenga los ovocitos (llegan después, del laboratorio)
  const asp = trabajosDePasada(j, d).find(esAspiracion);
  if (trabajada && ((d.opu && (d.opu.aspirados !== null || d.opu.viables !== null)) || (asp && hechoEnPasada(j, asp, d)))) {
    const o = d.opu ?? { aspirados: null, viables: null };
    evs.push({ ...base, tipo: 'aspiracion', valor: o.viables, texto: '', nota: tec ? `Aspiró: ${tec}` : '', resultado: '', datos: { aspirados: o.aspirados, viables: o.viables, ...(tec ? { tecnico: tec } : {}) } });
  }
  if (trabajada && d.toro?.trim()) evs.push({ ...base, tipo: 'toro', valor: null, texto: d.toro.trim(), nota: d.semen ? `Semen ${d.semen.toLowerCase()}` : '', resultado: 'Asignado', ...(d.semen ? { datos: { semen: d.semen } } : {}) });
  if (trabajada && d.servicio?.toro.trim()) {
    const sem = d.servicio.semen ?? '';
    evs.push({ ...base, fecha: diaDePasada(p, j), tipo: 'servicio', valor: null, texto: d.servicio.toro.trim(), resultado: 'Inseminada', nota: [sem ? `Semen ${sem.toLowerCase()}` : '', tec ? `Inseminó: ${tec}` : ''].filter(Boolean).join(' · '), datos: { tipo: 'inseminacion', ...(tec ? { tecnico: tec } : {}), ...(sem ? { semen: sem } : {}) } });
  }
  if (trabajada && d.transferencia?.embrion.trim()) {
    const x = d.transferencia;
    evs.push({ ...base, fecha: diaDePasada(p, j), tipo: 'servicio', valor: null, texto: x.embrion.trim(), resultado: 'Transferida', nota: tec ? `Transfirió: ${tec}` : '', datos: { tipo: 'transferencia', ...(x.donante?.trim() ? { donante: x.donante.trim() } : {}), ...(x.toro?.trim() ? { toro: x.toro.trim() } : {}), ...(x.semen ? { semen: x.semen } : {}), ...(x.donanteNombre?.trim() ? { donanteNombre: x.donanteNombre.trim() } : {}), ...(x.raza ? { raza: x.raza } : {}), ...(x.razaDonante ? { razaDonante: x.razaDonante } : {}), ...(tec ? { tecnico: tec } : {}) } });
  }
  // v0.9.21: secado, celo, revisión ginecológica, casos, curaciones y tratamientos hormonales
  if (ok('secado') && d.secado?.fecha) evs.push({ ...base, fecha: d.secado.fecha, tipo: 'secado', valor: null, texto: 'Seca', nota: d.secado.nota, resultado: 'Seca' });
  if (ok('celo') && d.celo?.fecha) evs.push({ ...base, fecha: d.celo.fecha, tipo: 'celo', valor: null, texto: 'Celo observado', nota: d.celo.nota, resultado: '' });
  if (ok('gineco') && d.gineco?.hallazgo) {
    evs.push({ ...base, fecha: d.gineco.fecha, tipo: 'ginecologia', valor: null, texto: d.gineco.hallazgo, nota: d.gineco.nota, resultado: '', ...(d.gineco.caso ? { datos: { caso: d.gineco.caso } } : {}) });
    if (d.gineco.caso) evs.push({ ...base, fecha: d.gineco.fecha, tipo: 'caso', valor: null, texto: d.gineco.hallazgo, nota: d.gineco.nota, resultado: 'Abierto', datos: { caso: d.gineco.caso, parte: 'Aparato reproductor' } });
  }
  if (ok('enfermedad')) for (const c of d.casos ?? []) evs.push({ ...base, tipo: 'caso', valor: null, texto: c.enfermedad, nota: c.nota, resultado: 'Abierto', datos: { caso: c.id, parte: c.parte } });
  if (ok('curacion')) for (const c of d.curaciones ?? []) evs.push({ ...base, tipo: 'curacion', valor: null, texto: c.producto, nota: c.parte, resultado: '', datos: { parte: c.parte, producto: c.producto, ...(c.caso ? { caso: c.caso } : {}) } });
  {
    const hechos = new Set(d.hechos ?? []);
    for (const t of d.extras ?? []) if (t.hormonal && t.producto?.nombre && hechos.has(t.id)) evs.push({ ...base, tipo: 'hormonal', valor: null, texto: t.producto.nombre, nota: [t.producto.dosis, t.motivo].filter(Boolean).join(' · '), resultado: '', ...(t.caso ? { datos: { caso: t.caso } } : {}) });
  }
  if (ok('diagnostico') && d.diag?.resultado) {
    const dias = d.diag.resultado === 'Preñada' && d.diag.dias ? d.diag.dias : null;
    const fd = d.diag.fecha || j.fecha;
    evs.push({
      ...base, fecha: fd, tipo: 'diagnostico', valor: dias, texto: d.diag.resultado, resultado: d.diag.resultado,
      nota: [d.diag.metodo ?? '', dias ? `Gestación estimada: ${textoGestacion(dias)}` : ''].filter(Boolean).join(' · '),
      ...(dias || d.diag.metodo ? { datos: { ...(dias ? { gestacionDias: dias, servicioEstimado: servicioEstimado(fd, dias) } : {}), ...(d.diag.metodo ? { metodo: d.diag.metodo } : {}) } } : {}),
    });
  }
  if (ok('aborto') && d.aborto?.fecha) {
    evs.push({ ...base, fecha: d.aborto.fecha, tipo: 'aborto', valor: null, texto: 'Aborto', nota: d.aborto.nota, resultado: 'Aborto' });
  }
  if (ok('ubre') && d.ubre?.calif) evs.push({ ...base, tipo: 'potencialMaternal', valor: null, texto: d.ubre.calif, nota: d.ubre.nota?.trim() ?? '', resultado: d.ubre.calif });
  if (trabajada && d.tropa) evs.push({ ...base, tipo: 'tropa', valor: null, texto: d.tropa, nota: '', resultado: 'Asignada' });
  // los trabajos de solo el check (pre-servicio, día del protocolo, solo asistencia con detalle…)
  {
    for (const t of trabajosDePasada(j, d).filter((x) => (trabajada || esAislado(x)) && soloCheck(x) && x.clase !== 'asistencia' && (d.hechos ?? []).includes(x.id))) {
      evs.push({ ...base, tipo: 'trabajo', valor: null, texto: nombreTrabajo(t), nota: '', resultado: 'Trabajado' });
    }
  }
  if (d.descarte?.motivo.trim() && d.calif !== 'Descarte') {
    evs.push({ ...base, tipo: 'calificacion', valor: null, texto: 'Descarte', nota: d.descarte.motivo.trim(), resultado: 'Descarte' });
  }
  if (d.calif) {
    const resultado = d.calif === 'Descarte' ? 'Descarte' : esRefugo(d.calif) ? 'Refugada' : 'Entra al servicio';
    evs.push({ ...base, tipo: 'calificacion', valor: null, texto: d.calif, nota: d.noTrab?.refugo ? d.noTrab.motivo : d.nota, resultado });
  }
  return evs;
}

/**
 * Quitar un trabajo aislado de una pasada (v0.9.21; desde el 27/11/2026 también fuera de la manga): se va con lo que dejó
 * (secado, celo, revisión, aborto, diagnóstico, potencial maternal, caso, curación). Devuelve los cambios de la pasada.
 */
export function quitarAislado(d: DatosPasada, id: string): Partial<DatosPasada> {
  const t = (d.extras ?? []).find((x) => x.id === id);
  const limpiar: Partial<DatosPasada> = {};
  if (t?.sub === 'secado') limpiar.secado = null;
  if (t?.sub === 'celo') limpiar.celo = null;
  if (t?.sub === 'gineco') limpiar.gineco = null;
  if (t?.sub === 'aborto') limpiar.aborto = null;
  if (t?.sub === 'ubre') limpiar.ubre = null;
  if (t?.sub === 'diagnostico' && d.extras?.filter((x) => x.sub === 'diagnostico').length === 1 && d.diag?.fecha) limpiar.diag = null;
  if (t?.sub === 'pesaje' && (d.extras ?? []).filter((x) => x.sub === 'pesaje').length === 1 && d.por === POR_FUERA_DE_MANGA) { limpiar.peso = null; limpiar.cc = null; }
  if (t?.sub === 'enfermedad') limpiar.casos = (d.casos ?? []).filter((c) => c.trabajo !== id);
  if (t?.sub === 'curacion') limpiar.curaciones = (d.curaciones ?? []).filter((c) => c.trabajo !== id);
  return { extras: (d.extras ?? []).filter((x) => x.id !== id), hechos: (d.hechos ?? []).filter((x) => x !== id), ...limpiar };
}

/** `por` de una pasada anotada fuera de la manga. */
export const POR_FUERA_DE_MANGA = 'Fuera de la manga';

/** ¿Le queda algo a una pasada anotada fuera de la manga? (si no, se anula). */
export const pasadaFueraConAlgo = (d: DatosPasada): boolean => !!(d.extras?.length || d.descarte?.motivo || d.ubre?.calif);


export interface ResumenJornada {
  enLista: number;
  vinieron: number;
  /** De las de la lista, cuántas vinieron. */
  vinieronDeLista: number;
  trabajadas: number;
  noTrabajadas: number;
  /** Vinieron y no se les hizo nada (solo la asistencia): fuera de la lista elegida, o sin cargar nada todavía. */
  soloVinieron: number;
  refugadas: number;
  descartes: number;
  fueraDeLista: number;
  faltan: string[];
  porCalif: Record<string, number>;
  /** Por calificación, cuántas por cada motivo (Refugo y Descarte; «Sin motivo» si no se escribió). */
  motivosPorCalif: Record<string, Record<string, number>>;
  pesados: number;
  promedio: number | null;
  /** Control lechero: vacas ordeñadas (en producción), secas y litros. */
  leche: { enProduccion: number; secas: number; litros: number; promedio: number | null };
  porLote: { lote: string; enLista: number; vinieron: number }[];
  /** Cuántos trabajados en cada trabajo de la jornada (por su id). */
  porTrabajo: Record<string, number>;
  /** Dividir tropas: cuántos van a cada tropa. */
  porTropa: Record<string, number>;
  /** Diagnóstico: preñadas y vacías. */
  diag: { prenadas: number; vacias: number };
  /** Pasaron por la manga y hoy tienen baja (murieron, se vendieron o descartaron): no cuentan en nada de arriba. */
  conBaja: string[];
  /** Día 0 (v0.9.20): solo Buena y Regular son trabajadas; las demás que vinieron, refugadas con su motivo. */
  dia0: boolean;
  refugadasLista: { animalId: string; motivo: string }[];
  /** Día 0: vinieron sin calificación (solo otros trabajos): no entran al protocolo y no son refugo. */
  sinEntrarLista: { animalId: string; motivo: string }[];
  /**
   * 19/11/2026 (despacho de animales): los dados de baja EN ESTA JORNADA (venta o descarte), con el peso de la pasada. La
   * baja es el trabajo de esa pasada: cuentan en vinieron y trabajadas (no en conBaja).
   */
  bajas: { animalId: string; tipo: string; peso: number | null; hora: string }[];
}

export function resumirJornada(j: Jornada, pasadas: Pasada[], animales: AnimalJornada[]): ResumenJornada {
  const lista = animales.filter((a) => enLista(j, a));
  // los que pasaron y hoy tienen baja siguen en la historia, pero no cuentan en ningún conteo
  const estadoDe = new Map(animales.map((a) => [a.id, a.estado]));
  const deBaja = (id: string) => { const e = estadoDe.get(id); return !!e && e !== 'Activo'; };
  const todas = pasadas.filter((p) => p.jornadaId === j.id);
  // la baja registrada en esta jornada (despacho) es su trabajo: sí cuenta
  const bajaAqui = new Set(todas.filter((p) => p.datos.baja).map((p) => p.animalId));
  const conBaja = [...new Set(todas.filter((p) => deBaja(p.animalId) && !bajaAqui.has(p.animalId)).map((p) => p.animalId))];
  const suyas = todas.filter((p) => !deBaja(p.animalId) || bajaAqui.has(p.animalId));
  const vinieron = new Set(suyas.map((p) => p.animalId));
  const ultimaDe = new Map<string, Pasada>();
  for (const p of [...suyas].sort((x, y) => x.orden - y.orden)) ultimaDe.set(p.animalId, p);
  let lProd = 0, lSecas = 0, litrosT = 0;
  let trabajadas = 0, noTrabajadas = 0, soloVinieron = 0, refugadas = 0, descartes = 0, fueraDeLista = 0, pesados = 0, suma = 0;
  const porCalif: Record<string, number> = {};
  const motivos: Record<string, Record<string, number>> = {};
  const ts = trabajosDe(j);
  const porTrabajo: Record<string, number> = Object.fromEntries(ts.map((t) => [t.id, 0]));
  const porTropa: Record<string, number> = {};
  const diag = { prenadas: 0, vacias: 0 };
  const dia0 = esJornadaDia0(j);
  const refugadasLista: { animalId: string; motivo: string }[] = [];
  const sinEntrarLista: { animalId: string; motivo: string }[] = [];
  for (const p of ultimaDe.values()) {
    const d = p.datos;
    for (const t of ts) if (hechoEnPasada(j, t, d)) porTrabajo[t.id]++;
    if (d.tropa && (!d.noTrab || d.noTrab.refugo)) porTropa[d.tropa] = (porTropa[d.tropa] ?? 0) + 1;
    const ais = datosDeAislados(d);
    if (d.diag?.resultado === 'Preñada' && !ais.has('diagnostico')) diag.prenadas++;
    else if (d.diag?.resultado === 'Vacía' && !ais.has('diagnostico')) diag.vacias++;
    if (d.fueraDeLista) fueraDeLista++;
    if (dia0) {
      const sit = situacionDia0(d);
      if (sit.tipo === 'trabajada') trabajadas++;
      else if (sit.tipo === 'sin') noTrabajadas++;
      else if (sit.tipo === 'vino') sinEntrarLista.push({ animalId: p.animalId, motivo: sit.motivo });
      else { refugadas++; refugadasLista.push({ animalId: p.animalId, motivo: sit.motivo }); }
    } else if (d.noTrab && !d.noTrab.refugo) noTrabajadas++;
    // 23/11/2026: refugada el día de la transferencia (o del servicio): botón REFUGO de la manga
    else if (d.noTrab?.refugo && !d.calif) { refugadas++; refugadasLista.push({ animalId: p.animalId, motivo: d.noTrab.motivo.replace(/^Refugo en la transferencia:?\s*/i, '') || 'Sin motivo' }); }
    // 17/11/2026: trabajada = se le hizo algo; la que solo vino (fuera de la lista elegida, o sin cargar nada) no cuenta
    else if (pasadaConTrabajo(j, d)) trabajadas++;
    else soloVinieron++;
    if (d.calif) {
      porCalif[d.calif] = (porCalif[d.calif] ?? 0) + 1;
      if (!dia0 && esRefugo(d.calif)) refugadas++;
      if (d.calif === 'Descarte') descartes++;
      if (califConMotivo(d.calif) || d.calif === 'Preñada') {
        const m = d.calif === 'Preñada' ? 'Preñada' : d.noTrab?.motivo?.trim() || 'Sin motivo';
        const k = d.calif === 'Preñada' ? 'Refugo' : d.calif;
        motivos[k] = { ...(motivos[k] ?? {}), [m]: (motivos[k]?.[m] ?? 0) + 1 };
      }
    }
    if (d.peso !== null && (!d.noTrab || d.noTrab.refugo) && !ais.has('peso')) { pesados++; suma += d.peso; }
    if (d.leche && !d.noTrab) {
      const t = d.leche.seca ? 0 : (d.leche.am ?? 0) + (d.leche.pm ?? 0);
      if (d.leche.seca || (d.leche.am !== null || d.leche.pm !== null) && !t) lSecas++;
      else if (t) { lProd++; litrosT += t; }
    }
  }
  const lotes = new Map<string, { enLista: number; vinieron: number }>();
  for (const a of lista) {
    const r = lotes.get(a.lote) ?? { enLista: 0, vinieron: 0 };
    r.enLista++;
    if (vinieron.has(a.id)) r.vinieron++;
    lotes.set(a.lote, r);
  }
  // los que vinieron de otras tropas (fuera de lista) también cuentan en su tropa
  const enLaLista = new Set(lista.map((a) => a.id));
  for (const a of animales) {
    if (!vinieron.has(a.id) || enLaLista.has(a.id)) continue;
    const r = lotes.get(a.lote) ?? { enLista: 0, vinieron: 0 };
    r.vinieron++;
    lotes.set(a.lote, r);
  }
  return {
    enLista: lista.length, vinieron: vinieron.size, vinieronDeLista: lista.filter((a) => vinieron.has(a.id)).length, trabajadas, noTrabajadas, soloVinieron, refugadas, descartes, fueraDeLista,
    faltan: lista.filter((a) => !vinieron.has(a.id)).map((a) => a.id),
    porCalif: Object.fromEntries(CALIFICACIONES.filter((k) => porCalif[k]).map((k) => [k, porCalif[k]])),
    motivosPorCalif: motivos,
    pesados, promedio: pesados ? Math.round((suma / pesados) * 10) / 10 : null,
    leche: { enProduccion: lProd, secas: lSecas, litros: Math.round(litrosT * 10) / 10, promedio: lProd ? Math.round((litrosT / lProd) * 100) / 100 : null },
    porLote: [...lotes.entries()].map(([lote, r]) => ({ lote, ...r })).sort((x, y) => y.enLista - x.enLista),
    porTrabajo, porTropa, diag, conBaja, dia0, refugadasLista, sinEntrarLista,
    bajas: [...ultimaDe.values()].filter((p) => p.datos.baja && deBaja(p.animalId)).sort((x, y) => x.orden - y.orden)
      .map((p) => ({ animalId: p.animalId, tipo: estadoDe.get(p.animalId) ?? p.datos.baja!, peso: p.datos.peso, hora: p.hora.slice(0, 5) })),
  };
}

/** Último peso antes de una fecha (para el contexto de la manga: no cuenta lo de hoy). */
export function ultimoPesoAntes<T extends EventoTrabajoResumen>(evs: T[], fecha: Fecha) {
  return ultimoPeso(evs.filter((e) => e.fecha && e.fecha < fecha));
}

export function diasTxt(a: Fecha, b: Fecha): string {
  const n = diasEntre(a, b);
  if (n < 60) return n === 1 ? '1 día' : `${n} días`;
  const m = Math.round(n / 30);
  return m === 1 ? '1 mes' : `${m} meses`;
}

/** Lo que cambia en un animal al terminar una jornada con servicios o diagnósticos en la manga. */
export interface CambioRepro {
  animalId: string;
  estadoRepro?: string;
  fechaServicio?: Fecha | null;
  partoProbable?: Fecha | null;
  /** Para el aviso: «inseminada», «transferida», «preñada», «vacía». */
  que: string;
}

/** Días de gestación desde el servicio (inseminación); la transferencia lleva un embrión de 7 días. */
const GESTACION_DIAS = 290;
const EMBRION_DIAS = 7;

/**
 * Al terminar la jornada, la última pasada trabajada de cada animal actualiza su estado reproductivo:
 * inseminación o transferencia → «Pendiente de confirmación» con la fecha de servicio (= fecha de la jornada; sin parto
 * probable hasta el diagnóstico);
 * diagnóstico «Preñada» → preñada (FIV si el último servicio fue una transferencia, IATF si no) con su parto probable;
 * «Vacía» → vacía, sin parto probable. `ultimoServicio` = tipo y fecha del último servicio conocido (manga o Excel).
 */
export function cambiosReproDeJornada(
  fecha: Fecha,
  pasadas: Pasada[],
  animal: (id: string) => { estadoRepro: string; fechaServicio: Fecha | null; sexo?: string; categoria?: string } | undefined,
  ultimoServicio: (id: string) => { tipo: 'inseminacion' | 'transferencia'; fecha: Fecha } | null = () => null,
): CambioRepro[] {
  const ultima = new Map<string, Pasada>();
  for (const p of [...pasadas].sort((a, b) => a.orden - b.orden)) {
    const d = p.datos;
    // no trabajada: solo cuenta si un trabajo aislado le dejó un diagnóstico o un aborto (19/11/2026)
    const ais = datosDeAislados(d);
    if (d.noTrab && !d.noTrab.refugo && !(ais.has('diagnostico') && d.diag?.resultado) && !(ais.has('aborto') && d.aborto?.fecha)) { ultima.delete(p.animalId); continue; }
    ultima.set(p.animalId, p);
  }
  const out: CambioRepro[] = [];
  for (const [id, p] of ultima) {
    const a = animal(id);
    if (!a) continue;
    // lactantes, destetes y machos no llevan estado reproductivo
    if (a.sexo !== undefined && a.categoria !== undefined && !aplicaRepro({ sexo: a.sexo, categoria: a.categoria })) continue;
    const d = p.datos;
    if (d.diag?.resultado === 'Preñada' && d.diag.dias) {
      // sin fecha de servicio: la gestación que estimó el veterinario al palpar da la fecha de servicio y el parto
      const fs = servicioEstimado(d.diag.fecha || fecha, d.diag.dias);
      const prev = ultimoServicio(id);
      const te = !!prev && prev.tipo === 'transferencia' && Math.abs(diasEntre(prev.fecha, fs)) <= 21;
      out.push({ animalId: id, estadoRepro: te ? 'Preñada (FIV)' : 'Preñada', fechaServicio: fs, partoProbable: sumarDias(fs, te ? GESTACION_DIAS - EMBRION_DIAS : GESTACION_DIAS), que: 'preñada' });
    } else if (d.diag?.resultado === 'Preñada') {
      const prev = ultimoServicio(id);
      // un servicio de hace más de 300 días no explica esta preñez
      const reciente = prev && diasEntre(prev.fecha, fecha) <= 300 ? prev : null;
      const fp = diaDePasada(p, { fecha });
      const serv = d.transferencia?.embrion.trim() ? { tipo: 'transferencia' as const, fecha: fp } : d.servicio?.toro.trim() ? { tipo: 'inseminacion' as const, fecha: fp } : reciente;
      const fs = serv?.fecha ?? a.fechaServicio;
      const te = serv?.tipo === 'transferencia';
      out.push({ animalId: id, estadoRepro: te ? 'Preñada (FIV)' : 'Preñada (IATF)', fechaServicio: fs, partoProbable: fs ? sumarDias(fs, te ? GESTACION_DIAS - EMBRION_DIAS : GESTACION_DIAS) : null, que: 'preñada' });
    } else if (d.diag?.resultado === 'Vacía' || d.aborto?.fecha) {
      out.push({ animalId: id, estadoRepro: 'Vacía', partoProbable: null, que: 'vacía' });
    } else if (d.servicio?.toro.trim() || d.transferencia?.embrion.trim()) {
      out.push({ animalId: id, estadoRepro: 'Pendiente de confirmación', fechaServicio: diaDePasada(p, { fecha }), partoProbable: null, que: d.transferencia?.embrion.trim() ? 'transferida' : 'inseminada' });
    }
  }
  return out;
}

/** Embrión «donante × toro» con sus dos partes. */
export const embrionDe = (donante: string, toro: string) => ({ embrion: [donante.trim(), toro.trim()].filter(Boolean).join(' × '), donante: donante.trim(), toro: toro.trim() });

/**
 * El acasalamiento (donante × toro) de la última transferencia de la jornada: la siguiente vaca lo trae escrito hasta que
 * cambie (decisión del dueño, 23/11/2026).
 */
export function transferenciaAnterior(pasadasJornada: { orden: number; datos: { transferencia?: DatosPasada['transferencia'] } }[]): NonNullable<DatosPasada['transferencia']> | null {
  const l = pasadasJornada.filter((p) => p.datos.transferencia?.embrion.trim()).sort((a, b) => a.orden - b.orden);
  return l.length ? l[l.length - 1].datos.transferencia! : null;
}

/** El técnico de la pasada anterior de la jornada (quien insemina, transfiere o aspira suele ser el mismo todo el día). */
export function tecnicoAnterior(pasadasJornada: { orden: number; datos: { tecnico?: string } }[]): string {
  const l = pasadasJornada.filter((p) => p.datos.tecnico?.trim()).sort((a, b) => a.orden - b.orden);
  return l.length ? l[l.length - 1].datos.tecnico!.trim() : '';
}

/** Un trabajo aislado hecho en una jornada (para el Avance y su Excel). */
export interface AisladoJornada {
  pasadaId: string;
  animalId: string;
  hora: string;
  orden: number;
  clase: string;
  /** Qué se hizo («Diagnóstico de preñez», «Tratamiento · Oxitetraciclina (metritis)»). */
  trabajo: string;
  /** Lo que se registró («Vacía · palpación rectal», «412 kg · CC 3,5»). */
  detalle: string;
  /** El animal no se trabajó en la jornada (no era de la lista, no era de ese día, no trabajar…). */
  soloAislado: boolean;
}

const n1 = (v: number) => String(Math.round(v * 10) / 10).replace('.', ',');

/** Lo que registró un trabajo aislado en su pasada, en una línea. */
export function detalleAislado(t: TrabajoJornada, d: DatosPasada): string {
  if (t.clase === 'reproductivo' && t.sub === 'diagnostico' && d.diag?.resultado) {
    return [d.diag.resultado, d.diag.metodo?.toLowerCase() ?? '', d.diag.resultado === 'Preñada' && d.diag.dias ? `gestación ${textoGestacion(d.diag.dias)}` : ''].filter(Boolean).join(' · ');
  }
  if (t.sub === 'aborto' && d.aborto) return [`Aborto el ${fmt(d.aborto.fecha)}`, d.aborto.nota].filter(Boolean).join(' · ');
  if (t.sub === 'celo' && d.celo) return ['Celo observado', d.celo.nota].filter(Boolean).join(' · ');
  if (t.sub === 'gineco' && d.gineco) return [d.gineco.hallazgo, d.gineco.nota].filter(Boolean).join(' · ');
  if (t.sub === 'secado' && d.secado) return ['Seca', d.secado.nota].filter(Boolean).join(' · ');
  if (t.sub === 'ubre' && d.ubre) return [t.nombre.includes(d.ubre.calif) ? '' : d.ubre.calif, d.ubre.nota ?? ''].filter(Boolean).join(' · ');
  if (t.sub === 'enfermedad') return (d.casos ?? []).filter((c) => c.trabajo === t.id).map((c) => [c.enfermedad, c.parte, c.nota].filter(Boolean).join(' · ')).join('; ');
  if (t.sub === 'curacion') return (d.curaciones ?? []).filter((c) => c.trabajo === t.id).map((c) => [c.parte, c.producto].filter(Boolean).join(' · ')).join('; ');
  if (t.clase === 'pesaje') return [d.peso !== null ? `${n1(d.peso)} kg` : '', d.cc !== null ? `CC ${n1(d.cc)}` : ''].filter(Boolean).join(' · ');
  if (t.producto?.nombre) {
    const hecho = (d.hechos ?? []).includes(t.id);
    return [t.producto.dosis, t.via ? `vía ${t.via.toLowerCase()}` : '', hecho ? '' : 'no aplicado'].filter(Boolean).join(' · ');
  }
  return (d.hechos ?? []).includes(t.id) ? 'Hecho' : '';
}

/**
 * 19/11/2026 (pedido del dueño): los trabajos aislados no suman en «trabajadas»; al terminar la jornada se detallan aparte:
 * qué se hizo y a qué animal. Se toma la última pasada de cada animal (la que vale), sin los que hoy tienen baja.
 */
export function aisladosDeJornada(j: { id: string; tipo: string; actividades: Jornada['actividades'] }, pasadas: Pasada[]): AisladoJornada[] {
  const ultima = new Map<string, Pasada>();
  for (const p of pasadas.filter((x) => x.jornadaId === j.id).sort((a, b) => a.orden - b.orden)) ultima.set(p.animalId, p);
  const out: AisladoJornada[] = [];
  for (const p of ultima.values()) {
    const d = p.datos;
    if (!d.extras?.length) continue;
    const solo = !pasadaConTrabajo(j, d);
    for (const t of d.extras) {
      out.push({ pasadaId: p.id, animalId: p.animalId, hora: p.hora.slice(0, 5), orden: p.orden, clase: t.clase, trabajo: nombreTrabajo(t), detalle: detalleAislado(t, d), soloAislado: solo });
    }
  }
  return out.sort((a, b) => a.orden - b.orden);
}
