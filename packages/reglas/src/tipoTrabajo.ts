// TIPO DE TRABAJO (v0.9): una jornada (un día) o una campaña (varias fechas) lleva uno o más TRABAJOS del catálogo
// (reproductivo, sanitario, pesaje, control lechero, ASOCEBÚ, baja, alta, solo asistencia, dividir tropas). Cada trabajo
// dice qué datos se registran en la manga, o solo el check de «trabajado / pasó por la manga». Reglas puras: el
// catálogo, qué se carga en la manga por la unión de los trabajos, las jornadas viejas (sin trabajos) como trabajos,
// lo sanitario de cada pasada, la tropa recomendada por rangos de peso y los datos extra que se ven en la manga.
import type { EtapaDia, ProtocoloCampana } from './protocolo.ts';
import type { Fecha } from './texto.ts';
import { fmt, sumarDias } from './texto.ts';

export type ClaseTrabajo = 'reproductivo' | 'sanitario' | 'pesaje' | 'leche' | 'asocebu' | 'baja' | 'alta' | 'asistencia' | 'dividir';

/** Datos que un trabajo puede registrar en la manga. */
export type DatoTrabajo =
  | 'calif' | 'toro' | 'peso' | 'cc' | 'leche' | 'opu' | 'servicio' | 'transferencia' | 'diagnostico' | 'aplicacion' | 'asocebu'
  | 'baja' | 'alta' | 'tropa' | 'aborto' | 'secado' | 'celo' | 'gineco' | 'enfermedad' | 'curacion' | 'ubre';

export const NOMBRE_DATO: Record<DatoTrabajo, string> = {
  calif: 'Calificación (Buena, Regular, Refugo, Descarte)', toro: 'Toro o semen asignado', peso: 'Peso', cc: 'Condición corporal',
  leche: 'Leche mañana y tarde', opu: 'Ovocitos totales y viables', servicio: 'Toro o semen usado', transferencia: 'Embrión transferido',
  diagnostico: 'Resultado (preñada o vacía)', aplicacion: 'Aplicado (producto y dosis)', asocebu: 'Revisión ASOCEBÚ', baja: 'Baja (venta o descarte)',
  alta: 'Alta del animal nuevo', tropa: 'Tropa nueva', aborto: 'Fecha y nota del aborto',
  secado: 'Secado', celo: 'Celo observado', gineco: 'Revisión ginecológica', enfermedad: 'Diagnóstico de enfermedad o problema', curacion: 'Curación',
  ubre: 'Potencial maternal (Buena, Regular o Mala)',
};

/** Potencial maternal (27/11/2026): por la observación de la ubre, su capacidad para producir leche. */
export const CALIF_UBRE = ['Buena', 'Regular', 'Mala'] as const;
export type CalifUbre = typeof CALIF_UBRE[number];

export interface RangoPeso {
  /** kg desde (incluido); null = sin mínimo. */
  desde: number | null;
  /** kg hasta (sin incluir); null = sin máximo. */
  hasta: number | null;
  tropa: string;
}

export interface TrabajoJornada {
  /** Único dentro de la jornada o campaña. */
  id: string;
  clase: ClaseTrabajo;
  /** Variante: dia0, preservicio, inseminacion, transferencia, diagnostico, aspiracion; el tipo de producto en sanitario; venta o descarte… */
  sub: string;
  /** Lo que se ve («Vacuna · Aftosa», «Día 0», «Pesaje»). */
  nombre: string;
  /** Datos que se registran; vacío = solo el check. */
  datos: DatoTrabajo[];
  /** Sanitario: producto del catálogo y dosis. */
  producto?: { id: string | null; nombre: string; tipo: string; dosis: string } | null;
  /** Detalle (día del protocolo, qué se hace). */
  detalle?: string;
  /** Tratamiento: por qué se trata (lo que tiene el animal). */
  motivo?: string;
  /** Sanitario (trabajo aislado, 01/11/2026): vía de aplicación. */
  via?: string;
  /** Aspiración (19/11/2026): empresa que aspiró (FERTILIZA…); se anota al crear la jornada o al cargar los ovocitos. */
  empresa?: string;
  /** Dividir tropas: tropas nuevas o existentes, rangos de peso y lo asignado antes de empezar (animal → tropa). */
  tropas?: string[];
  rangos?: RangoPeso[];
  asignados?: Record<string, string>;
  /** Alta: lo que llevan los animales nuevos por defecto. */
  procedencia?: string;
  marca?: string;
  /** v0.9.21: tratamiento hormonal (reproductivo, va a SANIDAD) y el caso abierto al que se une un tratamiento. */
  hormonal?: boolean;
  caso?: string | null;
}

/** Datos extra que se ven en la manga (además de lo fijo): columnas del animal y participación en trabajos. */
export interface VerManga {
  campos: string[];
  trabajos: { clave: string; nombre: string }[];
}

export interface SubTrabajo {
  sub: string;
  nombre: string;
  ayuda: string;
  /** Datos por defecto. */
  datos: DatoTrabajo[];
  /** Datos que se pueden agregar o quitar. */
  opcionales: DatoTrabajo[];
  /** Solo como trabajo aislado de un animal en la manga (no aparece al armar una jornada). */
  soloAislado?: boolean;
}

export interface ClaseCatalogo {
  clase: ClaseTrabajo;
  nombre: string;
  ayuda: string;
  subs: SubTrabajo[];
}

const TIPOS_PRODUCTO_SAN = ['Vacuna', 'Desparasitación', 'Vitamina o mineral', 'Tratamiento', 'Prueba'];

export const CATALOGO_TRABAJOS: ClaseCatalogo[] = [
  {
    clase: 'reproductivo', nombre: 'Reproductivo', ayuda: 'Día 0, días del protocolo, inseminación, transferencia, diagnóstico o aspiración.',
    subs: [
      { sub: 'dia0', nombre: 'Día 0', ayuda: 'Calificación para el servicio y toro asignado.', datos: ['calif', 'toro', 'peso', 'cc'], opcionales: ['calif', 'toro', 'peso', 'cc'] },
      { sub: 'preservicio', nombre: 'Pre-servicio o día del protocolo', ayuda: 'Implante, retiro, Día 8, Día 10… (solo el check si no se anota nada).', datos: [], opcionales: ['cc', 'peso'] },
      { sub: 'inseminacion', nombre: 'Inseminación / IATF', ayuda: 'Con el toro o semen usado (viene escrito si se asignó antes).', datos: ['servicio'], opcionales: ['servicio', 'cc'] },
      { sub: 'transferencia', nombre: 'Transferencia de embrión', ayuda: 'El embrión transferido (donante × toro).', datos: ['transferencia'], opcionales: ['transferencia', 'cc'] },
      { sub: 'diagnostico', nombre: 'Diagnóstico de preñez', ayuda: 'Preñada o vacía.', datos: ['diagnostico'], opcionales: ['diagnostico', 'cc'] },
      { sub: 'aspiracion', nombre: 'Aspiración (OPU)', ayuda: 'Ovocitos totales y viables de cada donante.', datos: ['opu'], opcionales: ['opu'] },
      // 27/11/2026: potencial maternal por la observación de la ubre (en una jornada o como trabajo aislado)
      { sub: 'ubre', nombre: 'Potencial maternal (ubre)', ayuda: 'Por la observación de la ubre, su capacidad para producir leche: Buena, Regular o Mala.', datos: ['ubre'], opcionales: ['ubre', 'cc'] },
      // solo como trabajo aislado (v0.9.16): no aparece al armar una jornada
      { sub: 'aborto', nombre: 'Aborto', ayuda: 'Fecha y nota del aborto. Dos abortos la dejan como candidata a descarte.', datos: ['aborto'], opcionales: ['aborto'], soloAislado: true },
      // v0.9.21: más trabajos aislados reproductivos
      { sub: 'celo', nombre: 'Celo observado', ayuda: 'Fecha y nota (por ejemplo, celo con moco claro).', datos: ['celo'], opcionales: ['celo'], soloAislado: true },
      { sub: 'gineco', nombre: 'Revisión ginecológica', ayuda: 'Lo que se encontró. Si es un problema, abre un caso en SANIDAD hasta que se resuelva.', datos: ['gineco'], opcionales: ['gineco'], soloAislado: true },
      { sub: 'hormonal', nombre: 'Tratamiento hormonal', ayuda: 'Producto, dosis y motivo. Va a SANIDAD como tratamiento hormonal y a la hoja de vida reproductiva.', datos: ['aplicacion'], opcionales: [], soloAislado: true },
    ],
  },
  {
    clase: 'sanitario', nombre: 'Sanitario', ayuda: 'Vacuna, desparasitación, suplemento o vitamina, tratamiento o prueba (producto y dosis del catálogo).',
    subs: [
      ...TIPOS_PRODUCTO_SAN.map((t) => ({ sub: t, nombre: t, ayuda: t === 'Prueba' ? 'En la manga solo se marca la muestra tomada; el resultado se anota después en SANIDAD › Resultados de pruebas.' : 'Queda en SANIDAD de cada animal que pasa (se puede desmarcar si no se aplicó).', datos: ['aplicacion'] as DatoTrabajo[], opcionales: [] as DatoTrabajo[] })),
      // v0.9.21: solo como trabajo aislado
      { sub: 'enfermedad', nombre: 'Diagnóstico de enfermedad o problema', ayuda: 'Abre un caso en SANIDAD con su alerta hasta que se marque «Resuelto». No hace falta registrar un tratamiento.', datos: ['enfermedad'] as DatoTrabajo[], opcionales: [] as DatoTrabajo[], soloAislado: true },
      { sub: 'curacion', nombre: 'Curación', ayuda: 'Parte del cuerpo y producto usado (la fecha se pone sola).', datos: ['curacion'] as DatoTrabajo[], opcionales: [] as DatoTrabajo[], soloAislado: true },
    ],
  },
  {
    clase: 'pesaje', nombre: 'Pesaje', ayuda: 'Peso y condición corporal.',
    subs: [{ sub: 'pesaje', nombre: 'Pesaje', ayuda: 'Peso y condición corporal.', datos: ['peso', 'cc'], opcionales: ['peso', 'cc'] }],
  },
  {
    clase: 'leche', nombre: 'Control lechero', ayuda: 'Litros de la mañana y de la tarde (o «Seca»).',
    subs: [
      { sub: 'control', nombre: 'Control lechero', ayuda: 'Litros de la mañana y de la tarde.', datos: ['leche'], opcionales: ['leche', 'cc'] },
      { sub: 'secado', nombre: 'Secar a esta vaca', ayuda: 'Queda Seca desde hoy, con su motivo (sigue siendo de ordeño).', datos: ['secado'], opcionales: ['secado'], soloAislado: true },
    ],
  },
  {
    clase: 'asocebu', nombre: 'ASOCEBÚ', ayuda: 'Revisión de ASOCEBÚ (registro, tatuaje, evaluación) en la manga.',
    subs: [{ sub: 'revision', nombre: 'Revisión ASOCEBÚ', ayuda: 'Lo que pide ASOCEBÚ de cada animal.', datos: ['asocebu'], opcionales: ['asocebu', 'peso'] }],
  },
  {
    clase: 'baja', nombre: 'Baja', ayuda: 'Venta o descarte, con destino, comprador, peso y precio.',
    subs: [
      { sub: 'venta', nombre: 'Venta', ayuda: 'Se da de baja como vendido (destino, comprador, peso y precio).', datos: ['baja'], opcionales: ['baja', 'peso'] },
      { sub: 'descarte', nombre: 'Descarte', ayuda: 'Se da de baja como descarte (destino y causa).', datos: ['baja'], opcionales: ['baja', 'peso'] },
    ],
  },
  {
    clase: 'alta', nombre: 'Alta de animales', ayuda: 'Animales que entran: procedencia, marca y fecha de ingreso.',
    subs: [{ sub: 'alta', nombre: 'Alta de animales', ayuda: 'Si el chip leído no está en la base, se da de alta ahí mismo.', datos: ['alta'], opcionales: ['alta', 'peso', 'cc'] }],
  },
  {
    clase: 'asistencia', nombre: 'Solo asistencia', ayuda: 'Solo el check de que pasó por la manga.',
    subs: [{ sub: 'asistencia', nombre: 'Solo asistencia', ayuda: 'Solo quién vino.', datos: [], opcionales: [] }],
  },
  {
    clase: 'dividir', nombre: 'DIVIDIR TROPAS', ayuda: 'Crear tropas y asignarlas al pasar, por filtros o por rangos de peso.',
    subs: [{ sub: 'dividir', nombre: 'Dividir tropas', ayuda: 'La tropa de cada animal: al pasar, elegida antes con filtros o recomendada por su peso.', datos: ['tropa'], opcionales: ['tropa', 'peso'] }],
  },
];

export const claseDe = (c: ClaseTrabajo) => CATALOGO_TRABAJOS.find((x) => x.clase === c)!;
export const subDe = (c: ClaseTrabajo, sub: string) => claseDe(c).subs.find((s) => s.sub === sub) ?? claseDe(c).subs[0];

let contador = 0;
const idTrabajo = () => `t${Date.now().toString(36)}${(contador++).toString(36)}`;

/** Un trabajo nuevo del catálogo con sus datos por defecto. */
export function nuevoTrabajo(clase: ClaseTrabajo, sub?: string, id = idTrabajo()): TrabajoJornada {
  const s = subDe(clase, sub ?? claseDe(clase).subs[0].sub);
  const t: TrabajoJornada = { id, clase, sub: s.sub, nombre: s.nombre, datos: [...s.datos] };
  if (clase === 'sanitario') t.producto = null;
  if (clase === 'dividir') { t.tropas = []; t.rangos = []; t.asignados = {}; }
  if (clase === 'alta') { t.procedencia = ''; t.marca = ''; }
  return t;
}

/** Nombre que se ve: «Vacuna · Aftosa», «Pre-servicio · Día 8». */
export function nombreTrabajo(t: TrabajoJornada): string {
  if (t.clase === 'sanitario' && (t.sub === 'enfermedad' || t.sub === 'curacion')) return subDe(t.clase, t.sub).nombre;
  if (t.clase === 'sanitario') return (t.producto?.nombre ? `${t.sub} · ${t.producto.nombre}` : t.sub) + (t.motivo?.trim() ? ` (${t.motivo.trim()})` : '');
  const base = subDe(t.clase, t.sub).nombre;
  return t.detalle?.trim() ? `${base} · ${t.detalle.trim()}` : base;
}

/** Nombre corto para el nombre de la jornada: «Vacuna», «Día 0», «Pesaje». */
export const nombreCorto = (t: TrabajoJornada) => (t.clase === 'sanitario' ? t.sub : t.clase === 'reproductivo' && t.sub === 'preservicio' && t.detalle?.trim() ? t.detalle.trim() : subDe(t.clase, t.sub).nombre);

/** ¿Es solo el check («trabajado / pasó por la manga»)? */
export const soloCheck = (t: TrabajoJornada) => t.datos.length === 0;

/** Lo que se carga en la manga por la unión de los trabajos (las jornadas viejas guardaban solo estas casillas). */
export interface Cargas {
  calif: boolean; toro: boolean; peso: boolean; cc: boolean; leche: boolean; opu: boolean; servicio: boolean; transferencia: boolean;
  diagnostico: boolean; asocebu: boolean; baja: boolean; alta: boolean; tropa: boolean;
}

export function cargasDe(ts: TrabajoJornada[]): Cargas {
  const tiene = (d: DatoTrabajo) => ts.some((t) => t.datos.includes(d));
  const div = ts.some((t) => t.clase === 'dividir');
  return {
    calif: tiene('calif'), toro: tiene('toro'), peso: tiene('peso') || ts.some((t) => t.clase === 'dividir' && (t.rangos ?? []).length > 0),
    cc: tiene('cc'), leche: tiene('leche'), opu: tiene('opu'), servicio: tiene('servicio'), transferencia: tiene('transferencia'),
    diagnostico: tiene('diagnostico'), asocebu: tiene('asocebu'), baja: tiene('baja'), alta: tiene('alta'), tropa: div || tiene('tropa'),
  };
}

/** Casillas que guardaba una jornada (compatibilidad con las jornadas de la 0.8). */
export interface ActividadesViejas {
  calif: boolean; peso: boolean; cc: boolean; leche?: boolean; opu?: boolean;
  trabajos?: TrabajoJornada[];
}

/** Los trabajos de una jornada; las jornadas viejas (sin trabajos) se leen por su tipo y sus casillas. */
export function trabajosDe(j: { tipo: string; actividades: ActividadesViejas }): TrabajoJornada[] {
  if (j.actividades.trabajos?.length) return j.actividades.trabajos;
  const a = j.actividades;
  const L: TrabajoJornada[] = [];
  if (a.calif) L.push({ ...nuevoTrabajo('reproductivo', 'dia0', 'viejo-dia0'), datos: ['calif', 'toro', ...(a.peso ? ['peso' as const] : []), ...(a.cc ? ['cc' as const] : [])] });
  else if (a.peso || a.cc) L.push({ ...nuevoTrabajo('pesaje', 'pesaje', 'viejo-pesaje'), datos: [...(a.peso ? ['peso' as const] : []), ...(a.cc ? ['cc' as const] : [])] });
  if (a.leche) L.push(nuevoTrabajo('leche', 'control', 'viejo-leche'));
  if (a.opu) L.push(nuevoTrabajo('reproductivo', 'aspiracion', 'viejo-opu'));
  if (!L.length) L.push({ ...nuevoTrabajo('asistencia', 'asistencia', 'viejo-asis'), detalle: j.tipo !== 'Asistencia' ? j.tipo : '' });
  return L;
}

/** Las casillas (calif, peso, cc, leche, opu) que corresponden a unos trabajos: se guardan junto a los trabajos para que lo viejo siga andando. */
export function actividadesDeTrabajos(ts: TrabajoJornada[]): ActividadesViejas & { trabajos: TrabajoJornada[] } {
  const c = cargasDe(ts);
  return { calif: c.calif, peso: c.peso, cc: c.cc, leche: c.leche, opu: c.opu, trabajos: ts };
}

/** El tipo que se guarda (para las listas): el del primer trabajo, o «Varios» si son de distintas clases. */
export function tipoDeTrabajos(ts: TrabajoJornada[]): string {
  if (!ts.length) return 'Asistencia';
  if (ts.length === 1) {
    const t = ts[0];
    if (t.clase === 'reproductivo' && t.sub === 'dia0') return 'Día 0';
    if (t.clase === 'pesaje') return 'Pesaje';
    if (t.clase === 'leche') return 'Control lechero';
    if (t.clase === 'reproductivo' && t.sub === 'aspiracion') return 'Aspiración';
    if (t.clase === 'asistencia') return 'Asistencia';
    return nombreTrabajo(t);
  }
  const prim = ts[0].clase === 'reproductivo' && ts[0].sub === 'dia0' ? 'Día 0' : nombreTrabajo(ts[0]);
  return `${prim} + ${ts.length - 1}`;
}

/** Revisa lo que falta antes de crear: producto en lo sanitario, tropas al dividir, rangos que se pisan. */
export function revisarTrabajos(ts: TrabajoJornada[]): string[] {
  const e: string[] = [];
  if (!ts.length) e.push('Elige al menos un trabajo.');
  for (const t of ts) {
    if (t.clase === 'sanitario' && !t.producto?.nombre.trim()) e.push(`${t.sub}: elige el producto.`);
    if (t.clase === 'dividir') {
      if (!(t.tropas ?? []).length) e.push('Dividir tropas: crea o elige al menos una tropa.');
      const r = ordenarRangos(t.rangos ?? []);
      for (const x of r) if (!x.tropa) e.push('Dividir tropas: cada rango de peso necesita su tropa.');
      for (let i = 1; i < r.length; i++) {
        const a = r[i - 1], b = r[i];
        if (a.hasta === null || (b.desde ?? -Infinity) < a.hasta) e.push(`Dividir tropas: los rangos ${txtRango(a)} y ${txtRango(b)} se pisan.`);
      }
    }
  }
  return [...new Set(e)];
}

const ordenarRangos = (r: RangoPeso[]) => [...r].sort((a, b) => (a.desde ?? -Infinity) - (b.desde ?? -Infinity));
export const txtRango = (r: RangoPeso) => (r.desde === null ? `menos de ${r.hasta} kg` : r.hasta === null ? `${r.desde} kg o más` : `${r.desde} a ${r.hasta} kg`);

/** Tropa que corresponde a un peso según los rangos (null si ningún rango lo incluye). */
export function tropaPorPeso(rangos: RangoPeso[], peso: number | null): string | null {
  if (peso === null) return null;
  for (const r of ordenarRangos(rangos)) if ((r.desde === null || peso >= r.desde) && (r.hasta === null || peso < r.hasta) && r.tropa) return r.tropa;
  return null;
}

/** Tipo de evento sanitario según el tipo de producto. */
export const tipoEventoSanidad = (sub: string) => (sub === 'Tratamiento' ? 'tratamiento' : sub === 'Prueba' ? 'prueba' : 'aplicacion');

export interface EventoSanidadManga {
  animal: string;
  fecha: Fecha;
  tipo: string;
  productoId: string | null;
  producto: string;
  dosis: string;
  trabajo: string;
  origen: string;
  detalle: string;
  /** Tratamiento: el motivo (lo que tiene el animal). */
  motivo: string;
  /** v0.9.21: tratamiento hormonal, caso al que se une. */
  datos?: Record<string, unknown>;
}

/**
 * Lo sanitario que deja una pasada: cada trabajo sanitario marcado como hecho (al pasar se marcan todos; se puede
 * desmarcar si no se aplicó). Si no se trabajó (no trabajar, se escapó), nada.
 */
export function sanidadDePasada(
  j: { nombre: string; fecha: Fecha },
  p: { animalId: string; hora: string; datos: { noTrab: { refugo?: boolean } | null; hechos?: string[]; extras?: TrabajoJornada[] } },
  ts: TrabajoJornada[],
): EventoSanidadManga[] {
  // no trabajada: solo lo de sus trabajos aislados (19/11/2026: el trabajo aislado se hace aunque no aplique a la jornada)
  const noTrab = !!p.datos.noTrab && !p.datos.noTrab.refugo;
  const aislados = new Set((p.datos.extras ?? []).map((t) => t.id));
  const hechos = new Set(p.datos.hechos ?? []);
  return ts.filter((t) => (t.clase === 'sanitario' || t.hormonal) && t.producto?.nombre && hechos.has(t.id) && (!noTrab || aislados.has(t.id))).map((t) => ({
    animal: p.animalId, fecha: j.fecha, tipo: t.hormonal ? 'tratamiento' : tipoEventoSanidad(t.sub), productoId: t.producto!.id, producto: t.producto!.nombre,
    dosis: t.producto!.dosis, trabajo: j.nombre, origen: `Manga · ${j.nombre} · ${p.hora.slice(0, 5)}`, detalle: [t.hormonal ? 'Tratamiento hormonal' : t.sub, t.via ? `Vía ${t.via.toLowerCase()}` : ''].filter(Boolean).join(' · '), motivo: t.motivo?.trim() ?? '',
    ...(t.hormonal || t.caso || t.via ? { datos: { ...(t.hormonal ? { hormonal: true } : {}), ...(t.caso ? { caso: t.caso } : {}), ...(t.via ? { via: t.via } : {}) } } : {}),
  }));
}

/** Trabajos que se marcan solos al pasar (lo sanitario y los de solo el check). */
export const hechosAlPasar = (ts: TrabajoJornada[]) => ts.filter((t) => t.clase === 'sanitario' || soloCheck(t)).map((t) => t.id);

// ---------------------------------------------------------------- campañas con plan por fecha

export interface DiaPlan {
  fecha: Fecha;
  /** Qué se hace ese día, en palabras. */
  detalle: string;
  trabajos: TrabajoJornada[];
  /** Protocolo (v0.9.13): qué etapa es este día (Día 0, Día 8, IATF…) y de qué grupo. */
  prot?: EtapaDia | null;
}

export interface PlanCampana {
  dias: DiaPlan[];
  ver?: VerManga;
  /** La campaña es un protocolo IATF o FIV (con sus grupos); lo de la manga va a su trabajo de REPRODUCCIÓN. */
  protocolo?: ProtocoloCampana | null;
}

/** El día del plan que corresponde a una fecha (o el próximo pendiente). */
export function diaDelPlan(plan: PlanCampana | null | undefined, fecha: Fecha): DiaPlan | null {
  if (!plan?.dias.length) return null;
  return plan.dias.find((d) => d.fecha === fecha) ?? null;
}

export interface Programado {
  clave: string;
  /** campana-dia: un día de una campaña con su plan; campana: campaña abierta sin jornadas; recordatorio: del calendario. */
  tipo: 'campana-dia' | 'campana' | 'recordatorio';
  fecha: Fecha | null;
  nombre: string;
  detalle: string;
  campanaId?: string;
  dia?: DiaPlan;
  recordatorioId?: string;
}

/**
 * Trabajos ya programados en el calendario: días de campañas abiertas que todavía no tienen su jornada (de hoy en
 * adelante, o atrasados de la última semana), campañas abiertas sin ninguna jornada y recordatorios pendientes.
 */
export function trabajosProgramados(e: {
  hoy: Fecha;
  campanas: { id: string; nombre: string; desde: Fecha | null; estado: string; plan?: PlanCampana | null }[];
  jornadas: { campanaId?: string | null; fecha: Fecha; actividades?: { protocolo?: EtapaDia | null } }[];
  recordatorios: { id: string; fecha: Fecha; texto: string; hecho: boolean }[];
}): Programado[] {
  const L: Programado[] = [];
  const semana = sumarDias(e.hoy, -7);
  for (const c of e.campanas) {
    if (c.estado !== 'abierta') continue;
    const suyas = e.jornadas.filter((j) => j.campanaId === c.id);
    const dias = c.plan?.dias ?? [];
    for (const d of dias) {
      // un día de un protocolo ya tiene su jornada si hay una de esa etapa y grupo (aunque se haya hecho otro día)
      const k = d.prot ? `${d.prot.tipo === 'inseminacion' ? 'Inseminación' : d.prot.tipo === 'transferencia' ? 'Transferencia' : d.prot.etapa}|${d.prot.grupo}` : '';
      const deEsa = (j: (typeof suyas)[number]) => { const x = j.actividades?.protocolo; return !!x && `${x.tipo === 'inseminacion' ? 'Inseminación' : x.tipo === 'transferencia' ? 'Transferencia' : x.etapa}|${x.grupo}` === k; };
      if ((d.prot ? suyas.some(deEsa) : suyas.some((j) => j.fecha === d.fecha)) || d.fecha < semana) continue;
      L.push({ clave: `c:${c.id}:${d.fecha}${k ? ':' + k : ''}`, tipo: 'campana-dia', fecha: d.fecha, nombre: c.nombre, detalle: d.detalle || d.trabajos.map(nombreTrabajo).join(' + '), campanaId: c.id, dia: d });
    }
    if (!dias.length && !suyas.length) L.push({ clave: `c:${c.id}`, tipo: 'campana', fecha: c.desde, nombre: c.nombre, detalle: 'Campaña sin jornadas todavía', campanaId: c.id });
  }
  for (const r of e.recordatorios) {
    if (r.hecho || r.fecha < semana) continue;
    L.push({ clave: `r:${r.id}`, tipo: 'recordatorio', fecha: r.fecha, nombre: r.texto, detalle: 'Recordatorio del calendario', recordatorioId: r.id });
  }
  return L.sort((a, b) => (a.fecha ?? '9999').localeCompare(b.fecha ?? '9999') || a.nombre.localeCompare(b.nombre));
}

/** Datos de una pasada que dicen si se hizo un trabajo (para «trabajado en X» y los conteos). */
export interface DatosHechos {
  noTrab: { refugo?: boolean } | null;
  calif: string | null;
  peso: number | null;
  cc: number | null;
  leche?: { am: number | null; pm: number | null; seca?: boolean } | null;
  opu?: { aspirados: number | null } | null;
  toro?: string;
  hechos?: string[];
  servicio?: { toro: string } | null;
  transferencia?: { embrion: string } | null;
  diag?: { resultado: string } | null;
  tropa?: string;
  baja?: string;
  alta?: boolean;
  asocebu?: unknown;
  aborto?: { fecha: string } | null;
  secado?: { fecha: string } | null;
  celo?: { fecha: string } | null;
  gineco?: { hallazgo: string } | null;
  casos?: unknown[];
  curaciones?: unknown[];
  ubre?: { calif: string } | null;
}

/**
 * Día 0 (pedido del 28/10/2026): solo cuentan como trabajadas las que reciben calificación BUENA o REGULAR (las que
 * entran al protocolo). Refugadas = solo las que se calificaron Refugo, Preñada o Descarte (pedido del 01/11/2026: en
 * una jornada que además pesa, diagnostica o divide tropas, la que pasó sin calificación no es refugo: vino, se le
 * hicieron los otros trabajos y no entró al protocolo; una diagnosticada preñada sin calificar, igual). «No trabajar»
 * y «se escapó» no son ni una cosa ni la otra.
 */
export type SituacionDia0 = { tipo: 'trabajada' | 'refugada' | 'vino' | 'sin'; motivo: string };
export function situacionDia0(d: DatosHechos & { noTrab: { refugo?: boolean; motivo?: string; escapo?: boolean } | null; descarte?: { motivo: string } | null }): SituacionDia0 {
  if (d.noTrab && !d.noTrab.refugo) return { tipo: 'sin', motivo: d.noTrab.motivo ?? '' };
  const cal = d.calif ?? (d.descarte?.motivo ? 'Descarte' : null);
  if (cal === 'Buena' || cal === 'Regular') return { tipo: 'trabajada', motivo: '' };
  if (cal === 'Preñada') return { tipo: 'refugada', motivo: 'Preñada' };
  if (cal || d.noTrab?.refugo) {
    const m = (d.noTrab?.motivo || d.descarte?.motivo || '').trim();
    return { tipo: 'refugada', motivo: cal === 'Descarte' ? `Descarte${m ? ': ' + m : ''}` : m || 'Refugo sin motivo' };
  }
  return { tipo: 'vino', motivo: d.diag?.resultado === 'Preñada' ? 'Preñada' : 'Sin calificación' };
}
/** ¿La jornada es un Día 0 (lleva calificación para el servicio)? */
export const esJornadaDia0 = (j: { tipo: string; actividades: ActividadesViejas & { protocolo?: { tipo?: string } | null } }): boolean =>
  j.actividades.protocolo?.tipo === 'dia0' || trabajosDe(j).some((t) => t.datos.includes('calif') || (t.clase === 'reproductivo' && t.sub === 'dia0'));

/** ¿Se le hizo este trabajo en la pasada? (el refugo cuenta como trabajado; «no trabajar» y «se escapó», no). */
export function trabajadaEn(t: TrabajoJornada, d: DatosHechos): boolean {
  if (d.noTrab && !d.noTrab.refugo) return false;
  if ((d.hechos ?? []).includes(t.id)) return true;
  if ((t.clase === 'sanitario' && !t.datos.includes('enfermedad') && !t.datos.includes('curacion')) || soloCheck(t)) return false;
  // Día 0 (pedido del 01/11/2026): el peso o la condición solos no lo dan por hecho; hace falta la calificación
  if (t.datos.includes('calif')) return !!d.calif;
  return t.datos.some((x) => {
    switch (x) {
      case 'calif': return !!d.calif;
      case 'toro': return !!d.toro?.trim();
      case 'peso': return d.peso !== null;
      case 'cc': return d.cc !== null;
      case 'leche': return !!d.leche && (!!d.leche.seca || d.leche.am !== null || d.leche.pm !== null);
      case 'opu': return !!d.opu && d.opu.aspirados !== null;
      case 'servicio': return !!d.servicio?.toro.trim();
      case 'transferencia': return !!d.transferencia?.embrion.trim();
      case 'diagnostico': return !!d.diag?.resultado;
      case 'tropa': return !!d.tropa;
      case 'baja': return !!d.baja;
      case 'alta': return !!d.alta;
      case 'asocebu': return !!d.asocebu;
      case 'aborto': return !!d.aborto?.fecha;
      case 'secado': return !!d.secado?.fecha;
      case 'celo': return !!d.celo?.fecha;
      case 'gineco': return !!d.gineco?.hallazgo;
      case 'enfermedad': return !!d.casos?.length;
      case 'curacion': return !!d.curaciones?.length;
      case 'ubre': return !!d.ubre?.calif;
      default: return false;
    }
  });
}

/**
 * La jornada tiene su lista elegida (con filtros, una lista de animales o una campaña): los que pasan sin estar en ella
 * vienen a tomar asistencia; solo cuentan como trabajados si se les hizo algo (17/11/2026, la OPU de las donantes Nelore
 * vacías: se leyó a toda la tropa y «Trabajadas» daba todas las que vinieron).
 */
export const listaElegida = (j: { alcance?: { animales: string[] } | null; campanaId?: string | null }): boolean => !!j.campanaId || !!j.alcance?.animales.length;

interface JornadaConTrabajos {
  tipo: string;
  actividades: ActividadesViejas & { protocolo?: unknown };
  alcance?: { animales: string[] } | null;
  campanaId?: string | null;
}
type DatosPasadaHechos = DatosHechos & { fueraDeLista?: boolean; hechosAMano?: boolean; alta?: boolean; extras?: TrabajoJornada[] };

/**
 * ¿Se le hizo este trabajo en la pasada? Como `trabajadaEn`, pero los ✓ que se ponían solos al pasar a un animal fuera de
 * la lista elegida (hasta la v0.9.33) no cuentan: desde la 0.9.34 a ese animal no se le marca nada solo (`hechosAMano`).
 */
export function hechoEnPasada(j: JornadaConTrabajos, t: TrabajoJornada, d: DatosPasadaHechos): boolean {
  // un trabajo aislado se marca a mano (o al guardarlo): nunca se le quitan sus ✓
  if ((d.extras ?? []).some((x) => x.id === t.id)) return esAspiracion(t) ? aspiradaEn(t, d) : trabajadaEn(t, d);
  const auto = !!d.fueraDeLista && !d.hechosAMano && !d.alta && !j.actividades.protocolo && listaElegida(j);
  const dd = auto ? { ...d, hechos: [] } : d;
  return esAspiracion(t) ? aspiradaEn(t, dd) : trabajadaEn(t, dd);
}

/** Lo que registran los trabajos aislados de una pasada: sus datos («diagnostico», «peso», «aborto»…) y su variante. */
export function datosDeAislados(d: { extras?: TrabajoJornada[] | null }): Set<string> {
  const s = new Set<string>();
  for (const t of d.extras ?? []) { for (const x of t.datos) s.add(x); s.add(t.sub); }
  return s;
}

/** ¿Es la aspiración folicular (OPU)? */
export const esAspiracion = (t: Pick<TrabajoJornada, 'clase' | 'sub'>): boolean => t.clase === 'reproductivo' && t.sub === 'aspiracion';

/**
 * Aspiración (19/11/2026): los ovocitos se conocen después, en el laboratorio. Trabajada = de la lista de la jornada y vino
 * (sin «No trabajar»); la que vino fuera de la lista (se lee a toda la tropa para separar) solo si se marcó a mano o ya
 * tiene ovocitos anotados. Los ovocitos se anotan en REPRODUCCIÓN › Aspiraciones.
 */
export function aspiradaEn(t: Pick<TrabajoJornada, 'id'>, d: DatosPasadaHechos): boolean {
  if (d.noTrab && !d.noTrab.refugo) return false;
  if (d.opu && (d.opu.aspirados !== null || (d.opu as { viables?: number | null }).viables != null)) return true;
  return !d.fueraDeLista || (d.hechos ?? []).includes(t.id);
}

/**
 * ¿Se trabajó en la pasada? Se le hizo al menos uno de los trabajos DE LA JORNADA (en una jornada de solo asistencia,
 * venir). 19/11/2026: los trabajos aislados no cuentan (una palpación aislada a una vaca de otra tropa no es una
 * «trabajada» del protocolo); se detallan aparte en el Avance (`aisladosDeJornada`).
 */
export function pasadaConTrabajo(j: JornadaConTrabajos, d: DatosPasadaHechos): boolean {
  if (d.noTrab && !d.noTrab.refugo) return false;
  const ts = trabajosDe(j).filter((t) => t.clase !== 'asistencia');
  if (!ts.length) return true;
  return ts.some((t) => hechoEnPasada(j, t, d));
}

// ---------------------------------------------------------------- cambiar el plan de una campaña ya creada

/** Un día del plan mientras se edita: `orig` = la fecha que tenía al abrir el editor (vacío = día nuevo). */
export interface DiaEditado extends DiaPlan {
  orig?: Fecha;
}

export interface JornadaDelPlan {
  id: string;
  fecha: Fecha;
  estado: 'abierta' | 'cerrada';
  nombre: string;
}

export interface CambiosPlan {
  /** Lo que no se puede hacer (no se guarda nada mientras haya alguno). */
  errores: string[];
  /** Lo que se hace además y hay que confirmar (jornadas abiertas que cambian). */
  confirmar: string[];
  /** Avisos que no frenan (jornadas ya terminadas que quedan como estaban…). */
  avisos: string[];
  /** Jornadas abiertas de la campaña que se actualizan con los trabajos (y la fecha) nuevos de su día. */
  jornadas: { id: string; fecha: Fecha; trabajos: TrabajoJornada[]; detalle: string }[];
  /** El plan nuevo, ordenado por fecha. */
  dias: DiaPlan[];
}

const igualesTrabajos = (a: TrabajoJornada[], b: TrabajoJornada[]) => JSON.stringify(a) === JSON.stringify(b);

/**
 * Qué pasa al guardar el plan cambiado. Un día que ya tiene su jornada la conserva: si sus trabajos cambian y la
 * jornada sigue abierta, la jornada se actualiza (se pide confirmación); si ya terminó, queda como estaba. Un día cuya
 * jornada ya tiene animales pasados no se puede quitar ni cambiar de fecha (lo hecho en la manga es de esa fecha).
 * `pasadas` = cuántos animales pasaron en cada jornada.
 */
export function cambiosDelPlan(viejo: DiaPlan[], nuevo: DiaEditado[], jornadas: JornadaDelPlan[], pasadas: Map<string, number>): CambiosPlan {
  const r: CambiosPlan = { errores: [], confirmar: [], avisos: [], jornadas: [], dias: [] };
  const fechas = nuevo.map((d) => d.fecha);
  const repetidas = [...new Set(fechas.filter((f, i) => fechas.indexOf(f) !== i))];
  for (const f of repetidas) r.errores.push(`La fecha ${fmt(f)} está dos veces: cada día del plan va en una fecha distinta.`);
  for (const d of nuevo) for (const e of revisarTrabajos(d.trabajos).filter((x) => x !== 'Elige al menos un trabajo.')) r.errores.push(`${fmt(d.fecha)}: ${e}`);
  const jDe = (f: Fecha) => jornadas.find((j) => j.fecha === f);
  for (const v of viejo) {
    const j = jDe(v.fecha);
    const n = nuevo.find((d) => (d.orig ?? null) === v.fecha);
    const pas = j ? pasadas.get(j.id) ?? 0 : 0;
    if (!n) {
      if (j && pas) r.errores.push(`No se puede quitar el día ${fmt(v.fecha)}: su jornada «${j.nombre}» ya tiene ${pas} ${pas === 1 ? 'animal pasado' : 'animales pasados'} por la manga (lo trabajado ese día queda guardado con esa fecha).`);
      else if (j) r.avisos.push(`Se quita el día ${fmt(v.fecha)} del plan; su jornada «${j.nombre}» (sin animales pasados) sigue en la campaña: anúlala o termínala si no se va a usar.`);
      continue;
    }
    if (!j) continue;
    const mueve = n.fecha !== v.fecha;
    const cambiaT = !igualesTrabajos(v.trabajos, n.trabajos);
    if (mueve && pas) { r.errores.push(`No se puede cambiar la fecha del ${fmt(v.fecha)}: su jornada ya tiene ${pas} ${pas === 1 ? 'animal pasado' : 'animales pasados'} por la manga.`); continue; }
    if (!mueve && !cambiaT && n.detalle === v.detalle) continue;
    if (j.estado === 'cerrada') { r.avisos.push(`La jornada del ${fmt(v.fecha)} ya terminó: queda como estaba (el cambio vale para el plan).`); continue; }
    r.jornadas.push({ id: j.id, fecha: n.fecha, trabajos: n.trabajos, detalle: n.detalle });
    r.confirmar.push(`La jornada abierta del ${fmt(v.fecha)} («${j.nombre}») pasa a ${[mueve ? `la fecha ${fmt(n.fecha)}` : '', cambiaT ? `los trabajos ${n.trabajos.map(nombreTrabajo).join(', ') || 'solo asistencia'}` : '', !mueve && !cambiaT ? 'el detalle nuevo' : ''].filter(Boolean).join(' y ')}.${cambiaT && pas ? ` Lo ya registrado de ${pas} ${pas === 1 ? 'animal' : 'animales'} se conserva.` : ''}`);
  }
  // un día nuevo en una fecha que ya tiene jornada (de un día quitado o suelta de la campaña): la toma
  for (const d of nuevo) if (!d.orig && jDe(d.fecha) && !viejo.some((v) => v.fecha === d.fecha)) r.avisos.push(`El ${fmt(d.fecha)} ya tiene una jornada de la campaña: el día nuevo la usa.`);
  r.dias = nuevo.map(({ orig: _o, ...d }) => d).sort((a, b) => a.fecha.localeCompare(b.fecha));
  return r;
}
