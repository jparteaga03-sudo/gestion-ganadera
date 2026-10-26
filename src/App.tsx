import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { alertasDe, contextoAlertas } from '../packages/reglas/src/alertas.ts';
import { hoyLocal } from '../packages/reglas/src/texto.ts';
import { aplicaRepro } from '../packages/reglas/src/campos.ts';
import { indiceFamilia, ultimoParto } from '../packages/reglas/src/familia.ts';
import { ESTADO_PENDIENTE, pendienteConfirmacion, reproDeManga } from '../packages/reglas/src/reproManga.ts';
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

export type Pantalla = 'inicio' | 'jornada' | 'animales' | 'reproduccion' | 'sanidad' | 'pesajes' | 'bajas' | 'descartes' | 'leche' | 'asocebu' | 'nacimientos' | 'calendario' | 'importar';

/** Título de cada pantalla (las migas de la cabecera), como en el lienzo. */
export const TITULOS: Record<Pantalla, string> = {
  inicio: 'Inicio', jornada: 'Jornada de trabajo', animales: 'Animales', reproduccion: 'Reproducción', sanidad: 'Sanidad', pesajes: 'Pesajes',
  bajas: 'Muertes, descartes y ventas', descartes: 'Candidatas a descarte', leche: 'Producción lechera', asocebu: 'ASOCEBÚ', nacimientos: 'Nacimientos', calendario: 'Calendario de trabajo', importar: 'Importar el Excel',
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
    const base = deSesiones.length ? [...eventos, ...deSesiones] : eventos;
    const deManga = trabajos.filter((t) => (t.tipo === 'servicio' || t.tipo === 'diagnostico') && t.origen.startsWith('Manga'));
    if (!deManga.length) return base;
    const nombreCampana = new Map(campanas.map((c) => [c.id, c.nombre]));
    const programa = new Map(jornadas.map((j) => [j.nombre, j.campanaId ? nombreCampana.get(j.campanaId) ?? j.nombre : j.nombre]));
    const m = reproDeManga(deManga, (n) => programa.get(n) ?? n, base.map((e) => ({ id: e.id, animalId: e.animalId, fecha: e.fecha, tipo: e.tipo, toro: e.toro })));
    return [...base, ...m.map((x) => ({ ...x, importacionId: '', fechaAprox: false, donante: '', donanteId: null, sexoFeto: '', razaEsperada: '', empresa: '', detalle: 'Registrado en la manga', datos: {} }))];
  }, [eventos, trabajos, jornadas, campanas, sesionesFiv]);
  // servida y sin diagnóstico: «Pendiente de confirmación» con la fecha del servicio (no se guarda: se calcula)
  const animalesEf = useMemo(() => {
    const por = new Map<string, EventoRepro[]>();
    for (const e of eventosEf) { const l = por.get(e.animalId); if (l) l.push(e); else por.set(e.animalId, [e]); }
    const familia = indiceFamilia(animales);
    const porId = new Map(animales.map((a) => [a.id, a]));
    const partosApp = new Map<string, string>();
    for (const p of partos) if (!partosApp.get(p.madreId) || partosApp.get(p.madreId)! < p.fecha) partosApp.set(p.madreId, p.fecha);
    let cambio = false;
    const l = animales.map((a) => {
      if (a.estado !== 'Activo' || !aplicaRepro(a) || /pre/i.test(a.estadoRepro) || !por.has(a.id)) return a;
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
    return jornadas.map((j) => (j.campanaId ? { ...j, alcance: { lotes: [], animales: por.get(j.campanaId) ?? [] } } : j));
  }, [jornadas, miembros]);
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
        {!cargando && pantalla === 'descartes' && <Descartes datos={datos} ir={ir} />}
        {!cargando && pantalla === 'asocebu' && <Asocebu datos={datos} ir={ir} recargar={recargar} />}
        {!cargando && pantalla === 'nacimientos' && <Nacimientos datos={datos} ir={ir} recargar={recargar} />}
        {!cargando && pantalla === 'calendario' && <Calendario datos={datos} ir={ir} />}
        {!cargando && pantalla === 'leche' && <Leche datos={datos} ir={ir} recargar={recargar} vistaInicial={filtroAlerta} />}
        {!cargando && pantalla === 'jornada' && <JornadaPantalla key={'jornada-' + filtroAlerta} datos={datos} ir={ir} recargar={recargar} vistaInicial={filtroAlerta} />}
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
