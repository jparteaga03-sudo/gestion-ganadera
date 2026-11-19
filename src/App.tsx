import { limpiarToro } from '../packages/reglas/src/importador.ts';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { alertasDe, contextoAlertas } from '../packages/reglas/src/alertas.ts';
import { diasEntre, fmt, hoyLocal, sumarDias } from '../packages/reglas/src/texto.ts';
import { abortosDetectados } from '../packages/reglas/src/infertilidad.ts';
import { DIAS_GESTACION, partoProbableAjustado } from '../packages/reglas/src/gestacion.ts';
import { esAspiracion, trabajosDe } from '../packages/reglas/src/tipoTrabajo.ts';
import { TIPO_ANULADO, claveAnulacion, revisarRepro, textoErrorDiagnostico, textoImposible } from '../packages/reglas/src/revisionRepro.ts';
import { nacimientosPorMadre } from './datos/candidatas.ts';
import { aplicaRepro } from '../packages/reglas/src/campos.ts';
import { indiceFamilia, ultimoParto } from '../packages/reglas/src/familia.ts';
import { ESTADO_PENDIENTE, pendienteConfirmacion, reproDeManga, rotuloTecnico } from '../packages/reglas/src/reproManga.ts';
import { claveEvento, eventosProtocoloManga, fueraDelProtocolo, listaDelDia, situacionesDia0 } from '../packages/reglas/src/protocolo.ts';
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
  /** Alertas que el dueño desactivó (no corresponden); ya no salen en `alertas`. */
  silenciadas: AlertaSilenciada[];
  /** CAMPAÑAS (trabajos de varios días) y sus animales con tropa de destino y toro. */
  campanas: Campana[];
  miembros: MiembroCampana[];
  /** NACIMIENTOS: partos registrados en la app (con sus crías). */
  partos: Parto[];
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
  return conAbortosDetectados(l, nac);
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
    const deManga = trabajos.filter((t) => (t.tipo === 'servicio' || t.tipo === 'diagnostico' || t.tipo === 'aborto' || t.tipo === 'aspiracion' || t.tipo === 'celo' || t.tipo === 'ginecologia' || t.tipo === 'hormonal') && t.origen.startsWith('Manga'));
    const conProt = jornadas.some((j) => j.actividades.protocolo && j.campanaId);
    if (!deManga.length && !conProt) return torosLimpios(conRevisionRepro(base0, animales, partos, trabajos));
    const porCampana = new Map(campanas.map((c) => [c.id, c]));
    // el trabajo de REPRODUCCIÓN de cada jornada: el del protocolo (el del Excel si lo sigue), si no el de la campaña o la jornada
    const programa = new Map(jornadas.map((j) => {
      const c = j.campanaId ? porCampana.get(j.campanaId) : undefined;
      return [j.nombre, c?.plan?.protocolo?.programa ?? c?.nombre ?? j.nombre];
    }));
    const grupoDe = new Map(jornadas.filter((j) => j.actividades.protocolo).map((j) => [j.nombre, j.actividades.protocolo!.grupo]));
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
        const { tecnico = '', ovocitos, semen = '', ...resto } = x;
        const datosEv: Record<string, number | string> = {};
        if (tecnico) datosEv.tecnico = tecnico;
        if (semen) datosEv.semen = semen;
        if (ovocitos?.aspirados != null) datosEv.aspirados = ovocitos.aspirados;
        if (ovocitos?.viables != null) datosEv.viables = ovocitos.viables;
        return { ...resto, importacionId: '', fechaAprox: false, donante: '', donanteId: null, sexoFeto: '', razaEsperada: '', empresa: x.tipo === 'aspiracion' ? empresaDe.get(jn) ?? '' : '', detalle: [g, semen ? `Semen ${semen.toLowerCase()}` : '', tecnico ? `${rotuloTecnico(x.tipo)}: ${tecnico}` : '', (x.tipo === 'celo' || x.tipo === 'revision' || x.tipo === 'tratamiento') && tm?.nota ? tm.nota : '', obs ? `Observación: ${obs}` : '', 'Registrado en la manga'].filter(Boolean).join(' · '), datos: datosEv };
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
  const animalesEf = useMemo(() => {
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
      const a = pp === a0.partoProbable ? a0 : ((cambio = true), { ...a0, partoProbable: pp });
      if (a.estado !== 'Activo' || !aplicaRepro(a) || !por.has(a.id)) return a;
      if (/pre/i.test(a.estadoRepro)) {
        // 19/11/2026: la ficha dice preñada, pero en la manga se palpó vacía (o se anotó un aborto) después del servicio:
        // se ve Vacía al momento (se guarda en la ficha al terminar la jornada)
        const desde = a.fechaServicio ?? (a.partoProbable ? sumarDias(a.partoProbable, -DIAS_GESTACION) : null);
        const ult = por.get(a.id)!.filter((e) => e.fecha && /^Manga\b/.test(e.origen) && (e.tipo === 'diagnostico' || /abort/i.test(e.resultado))
          && (desde ? e.fecha > desde : diasEntre(e.fecha, hoy) <= 300)).sort((x, y) => x.fecha!.localeCompare(y.fecha!)).pop();
        if (!ult || /^preñ/i.test(ult.resultado)) return a;
        cambio = true;
        return { ...a, estadoRepro: 'Vacía', partoProbable: null };
      }
      const up = [ultimoParto(a, familia, porId), partosApp.get(a.id) ?? null].filter(Boolean).sort().pop() ?? null;
      const p = pendienteConfirmacion(por.get(a.id)!, hoy, up);
      if (!p) return a;
      cambio = true;
      return { ...a, estadoRepro: ESTADO_PENDIENTE, fechaServicio: p.fecha, partoProbable: null };
    });
    return cambio ? l : animales;
  }, [animales, eventosEf, partos, hoy]);
  const alertasTodas = useMemo(() => {
    const ctx = contextoAlertas(animalesEf, hoy);
    return new Map(animalesEf.map((a) => [a.id, alertasDe(a, ctx, { incluirBaja: false })]));
  }, [animalesEf, hoy]);
  // las desactivadas por el dueño (lápiz) no se muestran
  const alertas = useMemo(() => {
    if (!silenciadas.length) return alertasTodas;
    const sil = new Set(silenciadas.map((s) => s.animalId + '|' + s.tipo));
    return new Map([...alertasTodas].map(([id, l]) => [id, l.filter((t) => !sil.has(id + '|' + tipoAlerta(t)))]));
  }, [alertasTodas, silenciadas]);

  // una jornada de campaña tiene como lista a los animales de su campaña (se calcula: sigue al animal tras importar)
  const jornadasEf = useMemo(() => {
    if (!jornadas.some((j) => j.campanaId)) return jornadas;
    const por = new Map<string, string[]>();
    for (const m of miembros) por.set(m.campanaId, [...(por.get(m.campanaId) ?? []), m.animalId]);
    // un día de un protocolo: las de ese grupo que entraron en su Día 0 (o todas, en un pre-servicio)
    const sitDe = new Map<string, ReturnType<typeof situacionesDia0>>();
    const fueraDe = new Map<string, ReturnType<typeof fueraDelProtocolo>>();
    const aProt = (e: EventoRepro) => ({ id: e.id, animal: e.animalId, programa: e.programa, tipo: e.tipo, titulo: e.titulo, resultado: e.resultado, detalle: e.detalle, fecha: e.fecha, toro: e.toro, vieneDe: e.vieneDe });
    return jornadas.map((j) => {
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
  }, [jornadas, miembros, campanas, eventosEf]);
  // cada tropa con el mismo color en toda la app (píldoras de las tablas)
  useMemo(() => fijarTropas(animales.map((a) => a.lote)), [animales]);
  const datos: Datos = { info, animales: animalesEf, alertas, asocebu, importaciones, eventos: eventosEf, toros, sanidad, productos, trabajos, jornadas: jornadasEf, pasadas, silenciadas, campanas, miembros, partos, planes, hoy };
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
      {editando && <EditarAnimal key={editando.id + (editando.modo ?? '')} datos={datos} animalId={editando.id} modo={editando.modo} alertasTodas={alertasTodas.get(editando.id) ?? []} cerrar={() => setEditando(null)} recargar={recargar} />}
    </div>
    </VolverLocal.Provider>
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
