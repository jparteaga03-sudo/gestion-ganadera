import { limpiarToro } from '../packages/reglas/src/importador.ts';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ALERTA, alertasDe, contextoAlertas } from '../packages/reglas/src/alertas.ts';
import { cumplimientoDe } from './datos/cumplimiento.ts';
import type { FilaCumplimiento } from './datos/cumplimiento.ts';
import { diasEntre, fmt, hoyLocal, sumarDias } from '../packages/reglas/src/texto.ts';
import { abortosDetectados } from '../packages/reglas/src/infertilidad.ts';
import { DIAS_GESTACION, diasGestacion, partoProbableAjustado } from '../packages/reglas/src/gestacion.ts';
import { esAspiracion, trabajosDe } from '../packages/reglas/src/tipoTrabajo.ts';
import { GESTACION_ESTIMADA, TIPO_ANULADO, claveAnulacion, revisarPorGestacion, revisarRepro, textoErrorDiagnostico, textoErrorGestacion, textoImposible } from '../packages/reglas/src/revisionRepro.ts';
import type { Palpacion } from '../packages/reglas/src/revisionRepro.ts';
import { nacimientosPorMadre } from './datos/candidatas.ts';
import { aplicaRepro } from '../packages/reglas/src/campos.ts';
import { indiceFamilia, ultimoParto } from '../packages/reglas/src/familia.ts';
import { ESTADO_PENDIENTE, pendienteConfirmacion, reproDeManga, rotuloTecnico } from '../packages/reglas/src/reproManga.ts';
import { claveEvento, eventosProtocoloManga, fueraDelProtocolo, listaDelDia, situacionesDia0 } from '../packages/reglas/src/protocolo.ts';
import { esFueraDeManga } from '../packages/reglas/src/jornada.ts';
import { DatosPartosCtx } from './pantallas/partosHoja.ts';
import { conRazaEsperada, cruzasDe } from './datos/razaTernero.ts';
import { aspiracionesDeSesiones, transferenciasDeSesiones } from '../packages/reglas/src/asocebu.ts';
import type { SesionAso } from './datos/asocebu.ts';
import { leerSesionesFiv } from './datos/asocebu.ts';
import * as api from './datos/api.ts';
import { hayPendientes, useEdicion } from './planilla/edicion.ts';
import type { AlertaSilenciada, Animal, EventoRepro, EventoSanidad, EventoTrabajo, Importacion, Info, Jornada, Pasada, ProductoSanitario, RegistroAsocebuBD, Toro } from './datos/tipos.ts';
import Inicio from './pantallas/Inicio.tsx';
import Importar from './pantallas/Importar.tsx';
import Animales from './pantallas/Animales.tsx';
import Reproduccion from './pantallas/Reproduccion.tsx';
import Sanidad from './pantallas/Sanidad.tsx';
import Pesajes from './pantallas/Pesajes.tsx';
import Bajas from './pantallas/Bajas.tsx';
import Asistencias from './pantallas/Asistencias.tsx';
import Descartes from './pantallas/Descartes.tsx';
import Leche from './pantallas/Leche.tsx';
import Nacimientos from './pantallas/Nacimientos.tsx';
import Asocebu from './pantallas/Asocebu.tsx';
import Calendario from './pantallas/Calendario.tsx';
import JornadaPantalla from './pantallas/Jornada.tsx';
import EditarAnimal from './pantallas/EditarAnimal.tsx';
import { EditorAnimal } from './pantallas/editorContexto.ts';
import { EVENTO_GUARDADO, VolverLocal } from './componentes/volverLocal.ts';
import type { ModoEditor } from './pantallas/editorContexto.ts';
import { fijarTropas } from './componentes/Etiqueta.tsx';
import { tipoAlerta } from '../packages/reglas/src/alertas.ts';
import type { Campana, MiembroCampana } from '../packages/reglas/src/campanas.ts';
import type { Parto } from '../packages/reglas/src/nacimientos.ts';
import type { PlanPesaje } from '../packages/reglas/src/planes.ts';

export type Pantalla = 'inicio' | 'jornada' | 'animales' | 'reproduccion' | 'sanidad' | 'pesajes' | 'bajas' | 'descartes' | 'leche' | 'asocebu' | 'nacimientos' | 'calendario' | 'importar' | 'asistencias';

/** Título de cada pantalla (las migas de la cabecera), como en el lienzo. */
export const TITULOS: Record<Pantalla, string> = {
  inicio: 'Inicio', jornada: 'Jornada de trabajo', animales: 'Animales', reproduccion: 'Reproducción', sanidad: 'Sanidad', pesajes: 'Pesajes',
  bajas: 'Muertes, descartes y ventas', descartes: 'Para venta y descartes', leche: 'Producción lechera', asocebu: 'ASOCEBÚ', nacimientos: 'Nacimientos', calendario: 'Calendario de trabajo', importar: 'Importar el Excel', asistencias: 'Asistencias',
};

const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
/** «martes 20 de octubre de 2026». */
export function fechaLarga(f: string): string {
  const [y, m, d] = f.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return `${DIAS[dt.getUTCDay()]} ${d} de ${MESES[m - 1]} de ${y}`;
}

export interface Datos {
  info: Info | null;
  animales: Animal[];
  alertas: Map<string, string[]>;
  asocebu: RegistroAsocebuBD[];
  importaciones: Importacion[];
  /** Hoja de vida reproductiva (eventos vigentes). */
  eventos: EventoRepro[];
  toros: Toro[];
  /** SANIDAD: aplicaciones, tratamientos y pruebas vigentes, y los productos. */
  sanidad: EventoSanidad[];
  productos: ProductoSanitario[];
  /** PESAJES: pesos, condición corporal, calificación para el servicio y asistencias (vigentes). */
  trabajos: EventoTrabajo[];
  /** JORNADA DE TRABAJO: las jornadas y cada pasada por la manga (vigentes). */
  jornadas: Jornada[];
  pasadas: Pasada[];
  /**
   * 27/11/2026: los trabajos aislados anotados fuera de la manga (ANIMALES y los módulos) van en jornadas ocultas, una por
   * fecha: no están en `jornadas` ni en `pasadas` (no son asistencias ni faltas); lo que dejan sí va a la hoja de vida.
   */
  aisladas: { jornadas: Jornada[]; pasadas: Pasada[] };
  /** Alertas que el dueño desactivó (no corresponden); ya no salen en `alertas`. */
  silenciadas: AlertaSilenciada[];
  /** CAMPAÑAS (trabajos de varios días) y sus animales con tropa de destino y toro. */
  campanas: Campana[];
  miembros: MiembroCampana[];
  /** NACIMIENTOS: partos registrados en la app (con sus crías). */
  partos: Parto[];
  /** 23/11/2026: el estado reproductivo guardado en la ficha y desde cuándo (lo usa Cumplimiento de partos). */
  fichas: Map<string, { repro: string; desde: string | null }>;
  /** PESAJES: planes de pesaje (un grupo que se pesa cada tantos días) con sus animales. */
  planes: PlanPesaje[];
  hoy: string;
}

/**
 * v0.9.22: antes de buscar abortos se revisa la hoja de vida contra los partos (`revisarRepro`): un diagnóstico VACÍA de
 * una vaca que parió menos de 240 días después era un error de diagnóstico (queda «Preñada (error de diagnóstico)» con
 * la explicación); un servicio anotado mientras estaba preñada de otro que terminó en parto es un registro imposible
 * (pasa a ser un aviso: no cuenta como servicio); un parto sin servicio que cuadre, en una vaca en control, suma
 * «Servicio no registrado (monta natural)» con la fecha estimada. Los registros que el dueño anuló desde la app
 * (eventos_trabajo «reproAnulado») no se muestran. Nada de lo guardado cambia.
 */
function conRevisionRepro(l0: EventoRepro[], animales: Animal[], partos: Parto[], trabajos: EventoTrabajo[]): EventoRepro[] {
  const anul = new Set(trabajos.filter((t) => t.tipo === TIPO_ANULADO).map((t) => String((t.datos as { clave?: string } | null)?.clave ?? '')));
  const l1 = anul.size ? l0.filter((e) => !anul.has(claveAnulacion({ animal: e.animalId, tipo: e.tipo, fecha: e.fecha }))) : l0;
  const nac = nacimientosPorMadre(animales, partos);
  const rev = revisarRepro(l1.map((e) => ({ id: e.id, animal: e.animalId, tipo: e.tipo, fecha: e.fecha, resultado: e.resultado, toro: e.toro })), nac);
  const err = new Map(rev.errores.map((x) => [x.diagnostico.id, x]));
  const imp = new Map(rev.imposibles.map((x) => [x.servicio.id, x]));
  const l = !err.size && !imp.size && !rev.sinServicio.length ? l1 : [
    ...l1.map((e): EventoRepro => {
      const x = err.get(e.id);
      if (x) return { ...e, resultado: 'Preñada (error de diagnóstico)', titulo: 'Error de diagnóstico: se anotó vacía', toro: x.servicio?.toro || e.toro, vieneDe: x.servicio?.id ?? e.vieneDe, detalle: [textoErrorDiagnostico(x), e.detalle].filter(Boolean).join(' · '), datos: { ...e.datos, errorDiagnostico: x.parto, anotado: e.resultado } };
      const y = imp.get(e.id);
      if (y) return { ...e, tipo: 'control', resultado: 'Registro imposible', titulo: `Registro imposible: ${e.titulo}`, detalle: [textoImposible(y), e.detalle].filter(Boolean).join(' · '), datos: { ...e.datos, imposible: e.tipo, fechaOriginal: e.fecha ?? '' } };
      return e;
    }),
    ...rev.sinServicio.map((x): EventoRepro => ({
      id: `sinserv|${x.animal}|${x.parto}`, animalId: x.animal, importacionId: '', fecha: x.estimado, fechaAprox: true, tipo: 'monta',
      titulo: 'Servicio no registrado (monta natural)', resultado: 'Preñada', toro: '', donante: '', donanteId: null, sexoFeto: '', razaEsperada: '', empresa: '', programa: '',
      detalle: `Parió el ${fmt(x.parto)} y ningún servicio de su hoja de vida cuadra con ese parto: un toro la sirvió sin que se anotara. Fecha estimada (parto − 290 días); padre desconocido`,
      vieneDe: null, origen: 'Regla: parto sin servicio registrado', datos: { sinServicio: x.parto },
    })),
  ];
  return conAbortosDetectados(conRevisionGestacion(l, trabajos, nac), nac);
}

/** Las palpaciones con gestación estimada (manga, lápiz o historial de la manga): id = el del evento de trabajo. */
function palpacionesDe(trabajos: EventoTrabajo[]): Palpacion[] {
  const out: Palpacion[] = [];
  for (const t of trabajos) {
    const dias = (t.datos as { gestacionDias?: unknown } | null | undefined)?.gestacionDias;
    if (t.tipo === 'diagnostico' && t.fecha && typeof dias === 'number' && dias > 0) out.push({ id: t.id, animal: t.animalId, fecha: t.fecha, dias });
  }
  return out;
}

/**
 * 23/11/2026 (pedido del dueño): la gestación palpada contra la hoja de vida (`revisarPorGestacion`). Un vacío o aborto
 * imposible y un «preñada» de un servicio viejo quedan como «Error de diagnóstico» (se ven en la hoja de vida y en Registros
 * para revisar, pero ya no cuentan como aborto ni como preñez); la palpación se enlaza al servicio que la preñó o a una
 * monta natural no registrada; un servicio anotado estando preñada es un registro imposible. Nada guardado cambia.
 */
function conRevisionGestacion(l: EventoRepro[], trabajos: EventoTrabajo[], nac: Map<string, string[]>): EventoRepro[] {
  const palp = palpacionesDe(trabajos);
  if (!palp.length) return l;
  const rev = revisarPorGestacion(l.map((e) => ({ id: e.id, animal: e.animalId, tipo: e.tipo, fecha: e.fecha, resultado: e.resultado, toro: e.toro })), palp, nac);
  if (!rev.errores.length && !rev.imposibles.length && !rev.prenadas.length) return l;
  const err = new Map(rev.errores.map((x) => [x.evento.id, x]));
  const imp = new Map(rev.imposibles.map((x) => [x.servicio.id, x]));
  const pre = new Map(rev.prenadas.map((x) => ['manga-' + x.palpacion.id, x]));
  const porId = new Map(l.map((e) => [e.id, e]));
  const nuevos: EventoRepro[] = [];
  const out = l.map((e): EventoRepro => {
    const x = err.get(e.id);
    if (x) {
      return {
        ...e, tipo: e.tipo === 'aborto' ? 'control' : e.tipo, resultado: 'Error de diagnóstico',
        titulo: x.que === 'vacia' ? `Error de diagnóstico: se anotó ${/abort/i.test(e.resultado) ? 'un aborto' : 'vacía'}` : 'Error de diagnóstico: se anotó preñada',
        detalle: [textoErrorGestacion(x), e.detalle].filter(Boolean).join(' · '),
        datos: { ...e.datos, errorGestacion: x.palpacion.fecha, anotado: e.resultado },
      };
    }
    const y = imp.get(e.id);
    if (y) return { ...e, tipo: 'control', resultado: 'Registro imposible', titulo: `Registro imposible: ${e.titulo}`, detalle: [`Ya estaba preñada (la palpación dice que se preñó cerca del ${fmt(sumarDias(y.parto, -GESTACION_ESTIMADA))}): este servicio no pudo ocurrir. Revisa tu registro`, e.detalle].filter(Boolean).join(' · '), datos: { ...e.datos, imposible: e.tipo, fechaOriginal: e.fecha ?? '' } };
    const z = pre.get(e.id);
    if (z) {
      if (z.servicio) {
        const sv = porId.get(z.servicio.id);
        return { ...e, vieneDe: z.servicio.id, toro: sv?.toro || e.toro, programa: sv?.programa || e.programa, detalle: [`Preñada del servicio del ${fmt(z.servicio.fecha)}${sv?.toro ? ` (${sv.toro})` : ''}: cuadra con la gestación palpada`, e.detalle].filter(Boolean).join(' · ') };
      }
      const id = `palp|${z.animal}|${z.concepcion}`;
      nuevos.push({
        id, animalId: z.animal, importacionId: '', fecha: z.concepcion, fechaAprox: true, tipo: 'monta',
        titulo: 'Servicio no registrado (monta natural)', resultado: 'Preñada', toro: '', donante: '', donanteId: null, sexoFeto: '', razaEsperada: '', empresa: '', programa: '',
        detalle: `La palpación del ${fmt(z.palpacion.fecha)} (${z.palpacion.dias} días de gestación) dice que se preñó cerca del ${fmt(z.concepcion)} y ningún servicio anotado cuadra: monta natural no registrada (aprox.); padre desconocido`,
        vieneDe: null, origen: 'Regla: gestación palpada sin servicio registrado', datos: { desdePalpacion: z.palpacion.fecha },
      });
      return { ...e, vieneDe: id, detalle: ['Preñada de una monta natural no registrada (cuadra con la gestación palpada)', e.detalle].filter(Boolean).join(' · ') };
    }
    return e;
  });
  return nuevos.length ? [...out, ...nuevos] : out;
}

/**
 * v0.9.16: una vaca que estaba preñada y sale vacía sin haber parido suma un aborto (regla del dueño): se agrega a su hoja
 * de vida como «Aborto (detectado)», así cuenta en el historial de partos, la producción y las candidatas a descarte.
 */
function conAbortosDetectados(l: EventoRepro[], nac: Map<string, string[]>): EventoRepro[] {
  const det = abortosDetectados(l.map((e) => ({ id: e.id, animal: e.animalId, tipo: e.tipo, fecha: e.fecha, resultado: e.resultado, vieneDe: e.vieneDe, programa: e.programa, toro: e.toro, origen: e.origen })), nac);
  if (!det.length) return l;
  return [...l, ...det.map((a): EventoRepro => ({
    id: `abort|${a.animal}|${a.fecha}`, animalId: a.animal, importacionId: '', fecha: a.fecha, fechaAprox: false, tipo: 'control',
    titulo: 'Aborto: estaba preñada y salió vacía', resultado: 'Aborto (detectado)', toro: a.servicio?.toro ?? '', donante: '', donanteId: null, sexoFeto: '',
    razaEsperada: '', empresa: '', programa: a.servicio?.programa ?? '', detalle: `Preñada el ${fmt(a.prenadaEl)} · Vacía el ${fmt(a.fecha)} · Sin parto en el medio`,
    vieneDe: a.servicio?.id ?? null, origen: 'Regla: preñada que sale vacía = aborto', datos: {},
  }))];
}

/** v0.9.28: el toro de cada evento sin «(RGD …)» / «(sin RGD)» de la lista para elegir (así es el mismo toro en todos lados). */
const conSufijo = /\((?:RGD\b|sin RGD)/i;
function torosLimpios(l: EventoRepro[]): EventoRepro[] {
  return l.some((e) => conSufijo.test(e.toro)) ? l.map((e) => (conSufijo.test(e.toro) ? { ...e, toro: e.toro.split(' / ').map(limpiarToro).join(' / ') } : e)) : l;
}

export default function App() {
  const [pantalla, setPantalla] = useState<Pantalla>('inicio');
  const [filtroAlerta, setFiltroAlerta] = useState('');
  const [info, setInfo] = useState<Info | null>(null);
  const [animales, setAnimales] = useState<Animal[]>([]);
  const [asocebu, setAsocebu] = useState<RegistroAsocebuBD[]>([]);
  const [importaciones, setImportaciones] = useState<Importacion[]>([]);
  const [eventos, setEventos] = useState<EventoRepro[]>([]);
  const [toros, setToros] = useState<Toro[]>([]);
  const [sanidad, setSanidad] = useState<EventoSanidad[]>([]);
  const [productos, setProductos] = useState<ProductoSanitario[]>([]);
  const [trabajos, setTrabajos] = useState<EventoTrabajo[]>([]);
  const [jornadas, setJornadas] = useState<Jornada[]>([]);
  const [pasadas, setPasadas] = useState<Pasada[]>([]);
  const [silenciadas, setSilenciadas] = useState<AlertaSilenciada[]>([]);
  const [campanas, setCampanas] = useState<Campana[]>([]);
  const [miembros, setMiembros] = useState<MiembroCampana[]>([]);
  const [partos, setPartos] = useState<Parto[]>([]);
  const [planes, setPlanes] = useState<PlanPesaje[]>([]);
  const [sesionesFiv, setSesionesFiv] = useState<SesionAso[]>([]);
  const [auditRepro, setAuditRepro] = useState<{ fecha: string; registro_id: string; detalle: string }[]>([]);
  const [editando, setEditandoE] = useState<{ id: string; modo?: ModoEditor } | null>(null);
  const setEditando = useCallback((id: string | null, modo?: ModoEditor) => setEditandoE(id ? { id, modo } : null), []);
  const [error, setError] = useState('');
  const [cargando, setCargando] = useState(true);
  const [historial, setHistorial] = useState<Pantalla[]>([]);
  // los cambios de la planilla viven aquí: no se pierden al pasar a otra pantalla
  const edicion = useEdicion<Animal>();
  const pendientes = hayPendientes(edicion.ed);
  const hoy = hoyLocal();

  const recargar = useCallback(async () => {
    try {
      const [i, a, r, imp, ev, t, san, prod, trab, jor, pas, sil, cam, mie, par] = await Promise.all([
        api.info(), api.animales(), api.registrosAsocebu(), api.importaciones(), api.eventosRepro(), api.toros(),
        api.eventosSanidad(), api.productosSanitarios(), api.eventosTrabajo(), api.jornadas(), api.pasadas(), api.alertasSilenciadas(),
        api.campanas(), api.miembrosCampanas(), api.partos(),
      ]);
      setInfo(i);
      setAnimales(a);
      setAsocebu(r);
      setImportaciones(imp);
      setEventos(ev);
      setToros(t);
      setSanidad(san);
      setProductos(prod);
      setTrabajos(trab);
      setJornadas(jor);
      setPasadas(pas);
      setSilenciadas(sil);
      setCampanas(cam);
      setMiembros(mie);
      setPartos(par);
      setPlanes(await api.planesPesaje().catch(() => []));
      setSesionesFiv(await leerSesionesFiv().catch(() => []));
      setAuditRepro(await api.auditoriaRepro());
      setError('');
    } catch (err) {
      setError(api.textoError(err));
    } finally {
      setCargando(false);
    }
  }, []);

  // v0.9.14: después de guardar una pasada en la manga solo se vuelve a leer lo que cambia (pasadas y lo que dejan en la hoja
  // de vida; lo sanitario solo si esa pasada lleva algo sanitario). Antes se leía toda la base (los animales con sus celdas
  // del Excel, 17.000 aplicaciones…) en cada animal. Si llega otro pedido mientras se lee, se lee una vez más al terminar.
  const lecturaManga = useRef<{ corriendo: boolean; otra: boolean; sanidad: boolean }>({ corriendo: false, otra: false, sanidad: false });
  const recargarManga = useCallback(async (op: { sanidad?: boolean } = {}) => {
    const l = lecturaManga.current;
    l.sanidad = l.sanidad || !!op.sanidad;
    if (l.corriendo) { l.otra = true; return; }
    l.corriendo = true;
    try {
      do {
        l.otra = false;
        const conSan = l.sanidad;
        l.sanidad = false;
        const [pas, trab, san] = await Promise.all([api.pasadas(), api.eventosTrabajo(), conSan ? api.eventosSanidad() : Promise.resolve(null)]);
        setPasadas(pas);
        setTrabajos(trab);
        if (san) setSanidad(san);
      } while (l.otra);
      setError('');
    } catch (err) {
      setError(api.textoError(err));
    } finally {
      l.corriendo = false;
    }
  }, []);

  useEffect(() => {
    (async () => {
      try {
        await api.respaldoDiario(hoyLocal());
      } catch (err) {
        console.warn('respaldo diario', err);
      }
      await recargar();
    })();
  }, [recargar]);

  // Las alertas se calculan con los datos actuales: siguen mientras su causa siga.
  // lo reproductivo de la manga (inseminaciones, transferencias, diagnósticos) entra a la hoja de vida reproductiva:
  // aparece en REPRODUCCIÓN, la ficha, los toros, NACIMIENTOS… como los eventos del Excel
  const eventosEf = useMemo((): EventoRepro[] => {
    // las transferencias de las sesiones de embriones anotadas en ASOCEBÚ › Embriones FIV (una por receptora)
    const deSesiones: EventoRepro[] = transferenciasDeSesiones(sesionesFiv, eventos).map((x) => ({
      id: x.id, animalId: x.animalId, importacionId: '', fecha: x.fecha, fechaAprox: false, tipo: x.tipo, titulo: x.titulo, resultado: x.resultado, toro: x.toro,
      donante: x.donante, donanteId: x.donanteId || null, sexoFeto: '', razaEsperada: '', empresa: '', programa: x.programa, detalle: 'Sesión de embriones (ASOCEBÚ › Embriones FIV)',
      vieneDe: null, origen: 'ASOCEBÚ · Embriones FIV', datos: {},
    }));
    for (const x of aspiracionesDeSesiones(sesionesFiv, eventos)) {
      deSesiones.push({
        id: x.id, animalId: x.animalId, importacionId: '', fecha: x.fecha, fechaAprox: false, tipo: x.tipo, titulo: x.titulo, resultado: x.resultado, toro: x.toro,
        donante: '', donanteId: null, sexoFeto: '', razaEsperada: '', empresa: x.empresa, programa: x.programa, detalle: 'Sesión de embriones (ASOCEBÚ › Embriones FIV)',
        vieneDe: null, origen: 'ASOCEBÚ · Embriones FIV', datos: x.viables === null ? {} : { viables: x.viables },
      });
    }
    const base0 = deSesiones.length ? [...eventos, ...deSesiones] : eventos;
    // 23/11/2026: el servicio va con el día en que pasó de verdad la vaca (no el de la jornada, si se abrió otro día)
    const diaPas = new Map(pasadas.filter((p) => p.creadoEn).map((p) => [p.id, p.creadoEn!.slice(0, 10)]));
    const deManga = trabajos.filter((t) => (t.tipo === 'servicio' || t.tipo === 'diagnostico' || t.tipo === 'aborto' || t.tipo === 'aspiracion' || t.tipo === 'celo' || t.tipo === 'ginecologia' || t.tipo === 'hormonal') && t.origen.startsWith('Manga'))
      .map((t) => (t.tipo === 'servicio' && t.pasadaId && diaPas.get(t.pasadaId) && diaPas.get(t.pasadaId) !== t.fecha ? { ...t, fecha: diaPas.get(t.pasadaId)! } : t));
    const conProt = jornadas.some((j) => j.actividades.protocolo && j.campanaId);
    if (!deManga.length && !conProt) return torosLimpios(conRevisionRepro(base0, animales, partos, trabajos));
    const porCampana = new Map(campanas.map((c) => [c.id, c]));
    // el trabajo de REPRODUCCIÓN de cada jornada: el del protocolo (el del Excel si lo sigue), si no el de la campaña o la jornada
    const programa = new Map(jornadas.map((j) => {
      const c = j.campanaId ? porCampana.get(j.campanaId) : undefined;
      return [j.nombre, c?.plan?.protocolo?.programa ?? c?.nombre ?? j.nombre];
    }));
    const grupoDe = new Map(jornadas.filter((j) => j.actividades.protocolo).map((j) => [j.nombre, j.actividades.protocolo!.grupo]));
    const fueraNombres = new Set(jornadas.filter(esFueraDeManga).map((j) => j.nombre));
    const obsDe = new Map(pasadas.filter((p) => p.datos.obs?.trim()).map((p) => [p.id, p.datos.obs!.trim()]));
    // 19/11/2026: la empresa que aspiró (se anota en la jornada de aspiración)
    const empresaDe = new Map(jornadas.map((j) => [j.nombre, trabajosDe(j).find(esAspiracion)?.empresa?.trim() ?? '']));
    // v0.9.13: cada pasada de un día del protocolo es un evento de ese día (y «No asistió» al terminar el día)
    const aProt = (e: EventoRepro) => ({ id: e.id, animal: e.animalId, programa: e.programa, tipo: e.tipo, titulo: e.titulo, resultado: e.resultado, detalle: e.detalle, fecha: e.fecha, toro: e.toro, vieneDe: e.vieneDe });
    const deDias = conProt ? eventosProtocoloManga({ jornadas, pasadas, campanas, miembros, base: base0.map(aProt), hoy }) : [];
    const m = reproDeManga(deManga, (n) => programa.get(n) ?? n, base0.map((e) => ({ id: e.id, animalId: e.animalId, fecha: e.fecha, tipo: e.tipo, toro: e.toro })));
    const nuevos: EventoRepro[] = [
      ...m.map((x) => {
        const tm = deManga.find((t) => 'manga-' + t.id === x.id);
        const jn = tm?.trabajo ?? '';
        const g = x.tipo !== 'diagnostico' ? grupoDe.get(jn) ?? '' : '';
        const obs = tm?.pasadaId ? obsDe.get(tm.pasadaId) ?? '' : '';
        const { tecnico = '', ovocitos, semen = '', donante: donanteTe = '', donanteNombre = '', razaEsperada: razaTe = '', razaDonante = '', ...resto } = x;
        const datosEv: Record<string, number | string> = {};
        if (tecnico) datosEv.tecnico = tecnico;
        if (semen) datosEv.semen = semen;
        if (donanteNombre) datosEv.donanteNombre = donanteNombre;
        if (razaDonante) datosEv.razaDonante = razaDonante;
        if (ovocitos?.aspirados != null) datosEv.aspirados = ovocitos.aspirados;
        if (ovocitos?.viables != null) datosEv.viables = ovocitos.viables;
        return { ...resto, importacionId: '', fechaAprox: false, donante: donanteTe, donanteId: null, sexoFeto: '', razaEsperada: razaTe, empresa: x.tipo === 'aspiracion' ? empresaDe.get(jn) ?? '' : '', detalle: [g, semen ? `Semen ${semen.toLowerCase()}` : '', tecnico ? `${rotuloTecnico(x.tipo)}: ${tecnico}` : '', (x.tipo === 'celo' || x.tipo === 'revision' || x.tipo === 'tratamiento') && tm?.nota ? tm.nota : '', obs ? `Observación: ${obs}` : '', fueraNombres.has(jn) ? 'Anotado fuera de la manga' : 'Registrado en la manga'].filter(Boolean).join(' · '), datos: datosEv };
      }),
      ...deDias.map((x) => ({
        id: x.id, animalId: x.animal, importacionId: '', fecha: x.fecha, fechaAprox: false, tipo: x.tipo, titulo: x.titulo, resultado: x.resultado, toro: x.toro,
        donante: '', donanteId: null, sexoFeto: '', razaEsperada: '', empresa: '', programa: x.programa, detalle: x.detalle, vieneDe: null, origen: x.origen, datos: {},
      })),
    ];
    // lo de la manga reemplaza lo mismo del Excel (mismo animal, trabajo, etapa y grupo), si después se escribió también ahí
    const deLaManga = new Set(nuevos.filter((e) => e.tipo !== 'diagnostico').map((e) => claveEvento(aProt(e))));
    const base = deLaManga.size ? base0.filter((e) => e.tipo === 'diagnostico' || e.tipo === 'control' || !deLaManga.has(claveEvento(aProt(e))) || e.id.startsWith('manga-')) : base0;
    return torosLimpios(conRevisionRepro([...base, ...nuevos], animales, partos, trabajos));
  }, [eventos, trabajos, jornadas, campanas, sesionesFiv, pasadas, miembros, hoy, animales, partos]);
  // servida y sin diagnóstico: «Pendiente de confirmación» con la fecha del servicio (no se guarda: se calcula)
  // 23/11/2026: desde cuándo la ficha dice lo que dice (el último cambio del estado reproductivo o, si nunca se cambió en la
  // app, la importación): una ficha Vacía desde después de un diagnóstico de preñez = perdió esa preñez
  const fichas = useMemo(() => {
    const ult = new Map<string, string>();
    for (const f of auditRepro) {
      // solo los cambios de verdad (la auditoría también guarda el estado cuando se cambió otra cosa, como la categoría)
      let det: { antes?: Record<string, unknown>; despues?: Record<string, unknown> } = {};
      try { det = JSON.parse(f.detalle); } catch { continue; }
      if (!det.despues || !('estado_repro' in det.despues) || String(det.antes?.estado_repro ?? '') === String(det.despues.estado_repro ?? '')) continue;
      const d = f.fecha.slice(0, 10);
      if (d && (!ult.get(f.registro_id) || ult.get(f.registro_id)! < d)) ult.set(f.registro_id, d);
    }
    const imp = new Map(importaciones.map((i) => [i.id, i.fecha.slice(0, 10)]));
    return new Map(animales.map((a) => [a.id, { repro: a.estadoRepro, desde: ult.get(a.id) ?? imp.get(a.importacionId) ?? null }]));
  }, [animales, auditRepro, importaciones]);
  // 23/11/2026: la ficha que tomó la fecha de la jornada como fecha de servicio, cuando la vaca pasó otro día
  const servicioReal = useMemo(() => {
    const dia = new Map(pasadas.filter((p) => p.creadoEn).map((p) => [p.id, p.creadoEn!.slice(0, 10)]));
    const m = new Map<string, string>();
    for (const t of trabajos) if (t.tipo === 'servicio' && t.pasadaId && t.fecha && dia.get(t.pasadaId) && dia.get(t.pasadaId) !== t.fecha) m.set(`${t.animalId}|${t.fecha}`, dia.get(t.pasadaId)!);
    return m;
  }, [pasadas, trabajos]);
  const animalesBase = useMemo(() => {
    const por = new Map<string, EventoRepro[]>();
    for (const e of eventosEf) { const l = por.get(e.animalId); if (l) l.push(e); else por.set(e.animalId, [e]); }
    const familia = indiceFamilia(animales);
    const porId = new Map(animales.map((a) => [a.id, a]));
    const partosApp = new Map<string, string>();
    for (const p of partos) if (!partosApp.get(p.madreId) || partosApp.get(p.madreId)! < p.fecha) partosApp.set(p.madreId, p.fecha);
    let cambio = false;
    const l = animales.map((a0) => {
      // v0.9.33: gestación de 290 días; el parto probable del Excel (servicio + 283) se muestra con 290 (no se guarda)
      const pp = partoProbableAjustado(a0);
      let a = pp === a0.partoProbable ? a0 : ((cambio = true), { ...a0, partoProbable: pp });
      const real = a.fechaServicio ? servicioReal.get(`${a.id}|${a.fechaServicio}`) : undefined;
      if (real) { cambio = true; a = { ...a, fechaServicio: real, partoProbable: a.partoProbable ? sumarDias(a.partoProbable, diasEntre(a.fechaServicio!, real)) : null }; }
      if (a.estado !== 'Activo' || !aplicaRepro(a) || !por.has(a.id)) return a;
      const evs = por.get(a.id)!;
      const desdeFicha = fichas.get(a.id)?.desde ?? '';
      // 23/11/2026: lo último que dijo la manga después de que se guardó la ficha (diagnóstico o aborto) se ve al momento
      // (se guarda en la ficha al terminar la jornada): preñada con la gestación palpada, o vacía
      const ultManga = evs.filter((e) => e.fecha && /^Manga\b/.test(e.origen) && (e.tipo === 'diagnostico' || /abort/i.test(e.resultado)) && e.fecha >= desdeFicha)
        .sort((x, y) => x.fecha!.localeCompare(y.fecha!)).pop();
      if (/pre/i.test(a.estadoRepro)) {
        // 19/11/2026: la ficha dice preñada, pero en la manga se palpó vacía (o se anotó un aborto) después del servicio
        const desde = a.fechaServicio ?? (a.partoProbable ? sumarDias(a.partoProbable, -DIAS_GESTACION) : null);
        const ult = evs.filter((e) => e.fecha && /^Manga\b/.test(e.origen) && (e.tipo === 'diagnostico' || /abort/i.test(e.resultado))
          && (desde ? e.fecha > desde : diasEntre(e.fecha, hoy) <= 300)).sort((x, y) => x.fecha!.localeCompare(y.fecha!)).pop();
        if (ult && !/^preñ/i.test(ult.resultado) && !/^Error/i.test(ult.resultado)) { cambio = true; return { ...a, estadoRepro: 'Vacía', partoProbable: null }; }
      }
      // 23/11/2026: una palpación con gestación más nueva que la ficha manda sobre la fecha de servicio de la ficha (la
      // preñez de hoy puede venir de otro servicio, o de una monta no registrada)
      const palp = ultManga && /^preñ/i.test(ultManga.resultado) ? ultManga : null;
      const gdias = palp ? Number(trabajos.find((t) => 'manga-' + t.id === palp.id)?.datos?.gestacionDias ?? 0) : 0;
      if (palp && gdias > 0) {
        const conc = sumarDias(palp.fecha!, -gdias);
        const sv = palp.vieneDe ? evs.find((e) => e.id === palp.vieneDe) : null;
        const fs = sv?.fecha ?? conc;
        const ficha = a.fechaServicio ?? (a.partoProbable ? sumarDias(a.partoProbable, -DIAS_GESTACION) : null);
        if (!/pre/i.test(a.estadoRepro) || !ficha || Math.abs(diasEntre(ficha, fs)) > 20) {
          cambio = true;
          return { ...a, estadoRepro: /pre/i.test(a.estadoRepro) ? a.estadoRepro : 'Preñada', fechaServicio: fs, partoProbable: sumarDias(fs, diasGestacion(sv?.tipo ?? '')) };
        }
      }
      if (/pre/i.test(a.estadoRepro)) return a;
      const up = [ultimoParto(a, familia, porId), partosApp.get(a.id) ?? null].filter(Boolean).sort().pop() ?? null;
      const p = pendienteConfirmacion(evs, hoy, up);
      if (!p) return a;
      cambio = true;
      return { ...a, estadoRepro: ESTADO_PENDIENTE, fechaServicio: p.fecha, partoProbable: null };
    });
    return cambio ? l : animales;
  }, [animales, eventosEf, partos, trabajos, fichas, servicioReal, hoy]);
  // 23/11/2026: una sola «situación de la preñez» para toda la app (Partos pendientes, Cumplimiento, alertas, manga, ANIMALES,
  // INICIO): lo que dice Cumplimiento de partos sobre la última preñez de cada vaca
  const cumpBase = useMemo(() => cumplimientoDe({ animales: animalesBase, eventos: eventosEf, trabajos, partos, hoy, fichas }), [animalesBase, eventosEf, trabajos, partos, hoy, fichas]);
  const animalesEf = useMemo(() => {
    const ultima = new Map<string, FilaCumplimiento[]>();
    for (const f of cumpBase) ultima.set(f.animalId, [...(ultima.get(f.animalId) ?? []), f]);
    let cambio = false;
    const l = animalesBase.map((a) => {
      // punto 10: una vaca que no está preñada no tiene parto probable en ninguna parte de la app (INICIO, NACIMIENTOS,
      // ANIMALES, leche): el de la ficha queda de una preñez que ya terminó (no se borra: se ve al volver a preñarse)
      if (!/preñ/i.test(a.estadoRepro) && a.partoProbable) { cambio = true; return { ...a, partoProbable: null }; }
      if (a.estado !== 'Activo' || !/pre/i.test(a.estadoRepro)) return a;
      const filas = ultima.get(a.id);
      if (!filas) return a;
      const esp = a.partoProbable ?? (a.fechaServicio ? sumarDias(a.fechaServicio, /FIV|\bTE\b/i.test(a.estadoRepro) ? DIAS_GESTACION - 7 : DIAS_GESTACION) : null);
      // la preñez de la ficha: la que espera parto cerca de la misma fecha (o la última, si la ficha no tiene fechas)
      const f = esp ? filas.find((x) => Math.abs(diasEntre(x.esperado, esp)) <= 45) : filas[filas.length - 1];
      if (!f || f.porConfirmar || !['vivo', 'muerta', 'aborto'].includes(f.resultado)) return a;
      cambio = true;
      return { ...a, estadoRepro: 'Vacía', partoProbable: null };
    });
    return cambio ? l : animalesBase;
  }, [animalesBase, cumpBase]);
  // 23/11/2026: la preñez que se perdió sin un aborto anotado ni detectado (ficha Vacía, Día 0 de otro protocolo, servicio
  // nuevo, vacía tarde) suma su aborto en la hoja de vida (así lo cuentan la manga, las candidatas y el historial de partos)
  const eventosFin = useMemo(() => {
    const extra: EventoRepro[] = cumpBase.filter((f) => f.resultado === 'aborto' && f.perdida && f.fechaResultado && !f.porConfirmar).map((f) => ({
      id: `perd|${f.animalId}|${f.fechaResultado}`, animalId: f.animalId, importacionId: '', fecha: f.fechaResultado, fechaAprox: f.perdida === 'ficha', tipo: 'control',
      titulo: 'Aborto: perdió la preñez sin parto anotado', resultado: 'Aborto (detectado)', toro: f.toro, donante: '', donanteId: null, sexoFeto: '', razaEsperada: '', empresa: '',
      programa: f.programa, detalle: `${f.detalle} · Debía parir el ${fmt(f.esperado)}`, vieneDe: null, origen: 'Regla: preñada que perdió la preñez sin parto', datos: {},
    }));
    // 01/12/2026: la raza esperada del ternero de cada servicio = raza del toro × raza de la madre genética
    const l = conRazaEsperada(extra.length ? [...eventosEf, ...extra] : eventosEf, animales, toros, cruzasDe(info));
    // 23/11/2026 (punto 8): el tipo del protocolo (IATF o FIV) sale de la campaña, no del nombre del trabajo
    const tipoProt = new Map<string, 'IATF' | 'FIV'>();
    for (const c of campanas) if (c.plan?.protocolo?.programa) tipoProt.set(c.plan.protocolo.programa, c.plan.protocolo.tipo);
    return tipoProt.size ? l.map((e) => (tipoProt.has(e.programa) ? { ...e, tipoProt: tipoProt.get(e.programa) } : e)) : l;
  }, [eventosEf, cumpBase, campanas, animales, toros, info]);
  // las alertas «Parto atrasado» y «Preñez por confirmar» salen de la misma situación de la preñez (no de la ficha sola)
  const cumpFin = useMemo(() => cumplimientoDe({ animales: animalesEf, eventos: eventosFin, trabajos, partos, hoy, fichas }), [animalesEf, eventosFin, trabajos, partos, hoy, fichas]);
  const alertasTodas = useMemo(() => {
    const ctx = contextoAlertas(animalesEf, hoy);
    const atr = new Set<string>(), conf = new Set<string>();
    const ult = new Map<string, FilaCumplimiento>();
    for (const f of cumpFin) { const u = ult.get(f.animalId); if (!u || f.esperado > u.esperado) ult.set(f.animalId, f); }
    for (const f of cumpFin) if (f.resultado === 'atrasada' && f.a.estado === 'Activo') atr.add(f.animalId);
    for (const f of ult.values()) if (f.porConfirmar && f.a.estado === 'Activo') conf.add(f.animalId);
    return new Map(animalesEf.map((a) => {
      const l = alertasDe(a, ctx, { incluirBaja: false }).filter((t) => t !== ALERTA.partoAtrasado);
      if (atr.has(a.id)) l.push(ALERTA.partoAtrasado);
      if (conf.has(a.id)) l.push('Preñez por confirmar en la próxima palpación');
      return [a.id, l];
    }));
  }, [animalesEf, cumpFin, hoy]);
  // las desactivadas por el dueño (lápiz) no se muestran
  const alertas = useMemo(() => {
    if (!silenciadas.length) return alertasTodas;
    const sil = new Set(silenciadas.map((s) => s.animalId + '|' + s.tipo));
    return new Map([...alertasTodas].map(([id, l]) => [id, l.filter((t) => !sil.has(id + '|' + tipoAlerta(t)))]));
  }, [alertasTodas, silenciadas]);

  // una jornada de campaña tiene como lista a los animales de su campaña (se calcula: sigue al animal tras importar)
  const fueraIds = useMemo(() => new Set(jornadas.filter(esFueraDeManga).map((j) => j.id)), [jornadas]);
  const aisladas = useMemo(() => ({ jornadas: jornadas.filter((j) => fueraIds.has(j.id)), pasadas: pasadas.filter((p) => fueraIds.has(p.jornadaId)) }), [jornadas, pasadas, fueraIds]);
  const pasadasVis = useMemo(() => (fueraIds.size ? pasadas.filter((p) => !fueraIds.has(p.jornadaId)) : pasadas), [pasadas, fueraIds]);
  const jornadasEf = useMemo(() => {
    const jornadasVis = fueraIds.size ? jornadas.filter((j) => !fueraIds.has(j.id)) : jornadas;
    if (!jornadasVis.some((j) => j.campanaId)) return jornadasVis;
    const por = new Map<string, string[]>();
    for (const m of miembros) por.set(m.campanaId, [...(por.get(m.campanaId) ?? []), m.animalId]);
    // un día de un protocolo: las de ese grupo que entraron en su Día 0 (o todas, en un pre-servicio)
    const sitDe = new Map<string, ReturnType<typeof situacionesDia0>>();
    const fueraDe = new Map<string, ReturnType<typeof fueraDelProtocolo>>();
    const aProt = (e: EventoRepro) => ({ id: e.id, animal: e.animalId, programa: e.programa, tipo: e.tipo, titulo: e.titulo, resultado: e.resultado, detalle: e.detalle, fecha: e.fecha, toro: e.toro, vieneDe: e.vieneDe });
    return jornadasVis.map((j) => {
      if (!j.campanaId) return j;
      const todos = por.get(j.campanaId) ?? [];
      const x = j.actividades.protocolo;
      const prog = x ? campanas.find((c) => c.id === j.campanaId)?.plan?.protocolo?.programa : undefined;
      if (!x || !prog) return { ...j, alcance: { lotes: [], animales: todos } };
      if (!sitDe.has(prog)) {
        const evs = eventosEf.filter((e) => e.programa === prog).map(aProt);
        const sit = situacionesDia0(evs, prog);
        sitDe.set(prog, sit);
        fueraDe.set(prog, fueraDelProtocolo(evs, sit));
      }
      // 17/11/2026: las que faltaron a un día anterior (o se pasaron a otro protocolo) ya no están en la lista
      return { ...j, alcance: { lotes: [], animales: listaDelDia(x, todos, sitDe.get(prog)!, fueraDe.get(prog), j.fecha) } };
    });
  }, [jornadas, miembros, campanas, eventosEf, fueraIds]);
  // cada tropa con el mismo color en toda la app (píldoras de las tablas)
  useMemo(() => fijarTropas(animales.map((a) => a.lote)), [animales]);
  const datosPartos = useMemo(() => ({ animales: animalesEf, partos }), [animalesEf, partos]);
  const datos: Datos = { info, animales: animalesEf, alertas, asocebu, importaciones, eventos: eventosFin, fichas, toros, sanidad, productos, trabajos, jornadas: jornadasEf, pasadas: pasadasVis, aisladas, silenciadas, campanas, miembros, partos, planes, hoy };
  const ir = (p: Pantalla, alerta = '') => {
    setFiltroAlerta(alerta);
    if (p !== pantalla) setHistorial((h) => [...h.slice(-20), pantalla]);
    setPantalla(p);
  };
  // submódulo abierto: Volver vuelve a la cuadrícula de submódulos del módulo
  const volverLocal = useRef<(() => void)[]>([]);
  const registrarVolver = useCallback((f: () => void) => {
    volverLocal.current.push(f);
    return () => { volverLocal.current = volverLocal.current.filter((x) => x !== f); };
  }, []);
  // «✓ Guardado» cada vez que algo se guardó bien
  const [guardadoN, setGuardadoN] = useState(0);
  useEffect(() => {
    const f = () => setGuardadoN((n) => n + 1);
    window.addEventListener(EVENTO_GUARDADO, f);
    return () => window.removeEventListener(EVENTO_GUARDADO, f);
  }, []);
  useEffect(() => {
    if (!guardadoN) return;
    const t = setTimeout(() => setGuardadoN(0), 2200);
    return () => clearTimeout(t);
  }, [guardadoN]);
  const volver = () => {
    const top = volverLocal.current[volverLocal.current.length - 1];
    if (top) { top(); return; }
    const h = [...historial];
    const prev = h.pop() ?? 'inicio';
    setHistorial(h);
    setFiltroAlerta('');
    setPantalla(prev);
  };
  const anterior = historial[historial.length - 1];

  return (
    <EditorAnimal.Provider value={setEditando}>
    <DatosPartosCtx.Provider value={datosPartos}>
    <VolverLocal.Provider value={registrarVolver}>
    <div className="app">
      {guardadoN > 0 && <div key={guardadoN} className="aviso-guardado" role="status"><span className="check">✓</span> Guardado</div>}
      <header className="cabecera">
        {pantalla !== 'inicio' && (
          <>
            <button className="volver" onClick={volver} title={'Volver a ' + TITULOS[anterior ?? 'inicio']}>‹ Volver</button>
            <button className="inicio" onClick={() => ir('inicio')}>Inicio</button>
          </>
        )}
        <span className="marca"><Logo /><span className="marca-texto"><span>EL REINO</span></span></span>
        <span className="migas">{pantalla === 'inicio' ? 'Inicio' : <>Inicio › <b>{TITULOS[pantalla]}</b></>}</span>
        <span className="derecha">
          <span>Hoy, {fechaLarga(hoy)}</span>
          <span className={'punto' + (pendientes ? ' pendiente' : '')} />
          <span>{pendientes ? 'Cambios sin guardar en ANIMALES' : 'Todo guardado'}</span>
          <span className="version-firma">
            <span className="chip-version" title={info ? `Equipo ${info.dispositivoId}` : ''}>
              Versión {info?.version ?? ''}{api.enEscritorio ? '' : ' · Navegador'}
            </span>
            <span className="firma" title="Creador y responsable del sistema">MVZ. Juan Pablo Arteaga R.</span>
          </span>
        </span>
      </header>
      <main className="principal">
        {error && (
          <div className="pagina">
            <div className="aviso error">
              <strong>No se pudo leer la base de datos</strong>
              <span>{error}</span>
            </div>
          </div>
        )}
        {!cargando && pantalla === 'inicio' && <Inicio datos={datos} ir={ir} recargar={recargar} />}
        {!cargando && pantalla === 'reproduccion' && <Reproduccion datos={datos} ir={ir} recargar={recargar} />}
        {!cargando && pantalla === 'sanidad' && <Sanidad datos={datos} ir={ir} recargar={recargar} />}
        {!cargando && pantalla === 'pesajes' && <Pesajes datos={datos} ir={ir} recargar={recargar} />}
        {!cargando && pantalla === 'bajas' && <Bajas datos={datos} ir={ir} />}
        {!cargando && pantalla === 'asistencias' && <Asistencias datos={datos} ir={ir} />}
        {!cargando && pantalla === 'descartes' && <Descartes datos={datos} ir={ir} recargar={recargar} />}
        {!cargando && pantalla === 'asocebu' && <Asocebu datos={datos} ir={ir} recargar={recargar} />}
        {!cargando && pantalla === 'nacimientos' && <Nacimientos key={'nac-' + filtroAlerta} datos={datos} ir={ir} recargar={recargar} vistaInicial={filtroAlerta} />}
        {!cargando && pantalla === 'calendario' && <Calendario datos={datos} ir={ir} />}
        {!cargando && pantalla === 'leche' && <Leche datos={datos} ir={ir} recargar={recargar} vistaInicial={filtroAlerta} />}
        {!cargando && pantalla === 'jornada' && <JornadaPantalla key={'jornada-' + filtroAlerta} datos={datos} ir={ir} recargar={recargar} recargarManga={recargarManga} vistaInicial={filtroAlerta} />}
        {!cargando && pantalla === 'importar' && <Importar datos={datos} ir={ir} recargar={recargar} hayCambiosSinGuardar={pendientes} />}
        {!cargando && pantalla === 'animales' && (
          <Animales datos={datos} ir={ir} recargar={recargar} edicion={edicion} filtroAlertaInicial={filtroAlerta} />
        )}
      </main>
      {editando && <EditarAnimal key={editando.id + (editando.modo ?? '')} datos={datos} animalId={editando.id} modo={editando.modo} alertasTodas={alertasTodas.get(editando.id) ?? []} cerrar={() => setEditando(null)} recargar={recargar} pantalla={pantalla} donde={pantalla === 'jornada' ? 'Manga' : TITULOS[pantalla]} />}
    </div>
    </VolverLocal.Provider>
    </DatosPartosCtx.Provider>
    </EditorAnimal.Provider>
  );
}

function Logo() {
  return (
    <svg width="26" height="26" viewBox="0 0 64 64" aria-hidden="true">
      <rect width="64" height="64" rx="14" fill="#1c5d7a" />
      <path d="M12 18c4 6 9 8 14 8h12c5 0 10-2 14-8-1 8-6 13-11 14v12c0 6-4 10-9 10s-9-4-9-10V32c-5-1-10-6-11-14z" fill="#fff" />
      <circle cx="27" cy="38" r="2.4" fill="#1c5d7a" />
      <circle cx="37" cy="38" r="2.4" fill="#1c5d7a" />
    </svg>
  );
}
