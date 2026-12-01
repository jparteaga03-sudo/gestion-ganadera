// REPRODUCCIÓN por submódulos (25/10/2026): al entrar se ven las tarjetas, por orden de importancia: historial de un
// animal (la principal), IATF, FIV, monta natural, aspiraciones, producción de embriones, controles, historial de
// partos, catálogo de toros y preñadas sin servicio; al final, donantes y acasalamiento y pasar el historial del Excel.
// Cada submódulo de trabajos filtra por fechas y por trabajo y compara cada trabajo con su producción real de terneros.
import { PestanaDia0 } from './pesajes/Dia0.tsx';
import { indicePesos } from './pesajes/comun.tsx';
import { AvisoRazas } from './repro/CompletarRazas.tsx';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { indiceFamilia } from '../../packages/reglas/src/familia.ts';
import { BotonAnularRegistro, RevisarRegistros, filasRevision } from './repro/Revision.tsx';
import { resumirProgramas } from '../../packages/reglas/src/historial.ts';
import type { NombreDibujo, Tarjeta } from '../componentes/Dibujos.tsx';
import { CabeceraSub, Submodulos } from '../componentes/Dibujos.tsx';
import type { DatosAsocebu } from '../datos/asocebu.ts';
import { leerAsocebu } from '../datos/asocebu.ts';
import { PestanaEmbriones } from './asocebu/Embriones.tsx';
import { HistorialPartos, partosDeDatos } from './repro/Partos.tsx';
import Aspiraciones from './repro/Aspiraciones.tsx';
import { SubTrabajos } from './repro/Trabajos.tsx';
import { BotonCorregirAcasalamientos, CorregirTransferencias } from './repro/CorregirAcasalamientos.tsx';
import { CampanasProtocolo } from './jornada/Protocolo.tsx';
import { EventosReproTodos, TrabajosRepro } from './repro/AnalisisProtocolo.tsx';
import type { ResultadoHistorial } from '../../packages/reglas/src/historial.ts';
import { fmt } from '../../packages/reglas/src/texto.ts';
import type { Datos, Pantalla } from '../App.tsx';
import * as api from '../datos/api.ts';
import { datosHistorial, historialDeLaBase } from '../datos/convertir.ts';
import { indiceToros } from '../datos/toros.ts';
import type { IndiceToros } from '../datos/toros.ts';
import type { Animal, EventoRepro, Importacion } from '../datos/tipos.ts';
import { num } from '../util.ts';
import { HojaDeVida } from './Ficha.tsx';
import TablaDatos from '../componentes/TablaDatos.tsx';
import { ChipAnimal, coincideAnimal, puntajeAnimal, textoAnimal } from './Identidad.tsx';
import { AYUDA_BUSCAR, Buscador, descripcionAnimal, rango } from './repro/comun.tsx';
import { PestanaDonantes } from './repro/Donantes.tsx';
import { InseminacionAislada } from './repro/InseminacionAislada.tsx';
import { PestanaToros } from './repro/Toros.tsx';
import { BotonTrabajoAislado } from './aislados/AccionesAnimal.tsx';
import { competenciaDe } from '../datos/aislados.ts';

interface Props {
  datos: Datos;
  ir: (p: Pantalla, alerta?: string) => void;
  recargar: () => Promise<void>;
}

type Sub = 'dia0' | 'revisar' | 'hoja' | 'iatf' | 'fiv' | 'monta' | 'aspiraciones' | 'embriones' | 'controles' | 'partos' | 'toros' | 'partida' | 'donantes';

const SUBS: Record<Sub, { t: string; dibujo: NombreDibujo; color: string }> = {
  hoja: { t: 'Historial reproductivo de un animal', dibujo: 'lupa', color: '#2F6FC0' },
  iatf: { t: 'IATF', dibujo: 'pajuela', color: '#1F4E9A' },
  fiv: { t: 'FIV', dibujo: 'probeta', color: '#7C3AED' },
  monta: { t: 'Monta natural', dibujo: 'monta', color: '#C2477E' },
  aspiraciones: { t: 'Aspiraciones', dibujo: 'ovocito', color: '#9D174D' },
  embriones: { t: 'Producción de embriones', dibujo: 'embrion', color: '#0E7490' },
  controles: { t: 'Controles reproductivos', dibujo: 'ecografo', color: '#0F766E' },
  dia0: { t: 'Día 0: calificación y condición corporal', dibujo: 'medalla', color: '#1D4ED8' },
  partos: { t: 'Historial de partos', dibujo: 'parto', color: '#C98A12' },
  toros: { t: 'Catálogo de toros', dibujo: 'catalogo', color: '#7C2D12' },
  partida: { t: 'Preñadas sin servicio (revisar)', dibujo: 'pregunta', color: '#B42318' },
  revisar: { t: 'Registros para revisar', dibujo: 'alerta', color: '#B54708' },
  donantes: { t: 'Donantes y acasalamiento', dibujo: 'arbol', color: '#4D7C0F' },
};
type Aviso = { ok: boolean; texto: string; ruta?: string };

/**
 * Historial pasado antes de la 0.9.8, que no leía los protocolos IATF en varios grupos (IATF N.º 8: tres Día 0) ni el
 * TORO ASIGNADO del Excel: sus Día 0 de un «GRUPO» no traen el grupo en el detalle.
 */
export const historialSinGrupos = (eventos: EventoRepro[]) =>
  eventos.some((e) => e.tipo === 'protocolo' && /GRUPO\s*\d/i.test(e.origen) && !/Grupo \d/.test(e.detalle));

/** Historial pasado con la versión 0.3.0, que tomaba ASISTENCIA como trabajada y no guardaba los PENDIENTE. */
export const historialViejo = (eventos: EventoRepro[]) =>
  eventos.some((e) => (e.tipo === 'preservicio' || e.tipo === 'protocolo') && e.resultado === 'Vino');

export default function Reproduccion({ datos, ir, recargar }: Props) {
  const [sub, setSub] = useState<Sub | null>(null);
  const [pasar, setPasar] = useState(false);
  const [aviso, setAviso] = useState<Aviso | null>(null);
  const porId = useMemo(() => new Map(datos.animales.map((a) => [a.id, a])), [datos.animales]);
  const porAnimal = useMemo(() => {
    const m = new Map<string, EventoRepro[]>();
    for (const e of datos.eventos) {
      if (!m.has(e.animalId)) m.set(e.animalId, []);
      m.get(e.animalId)!.push(e);
    }
    return m;
  }, [datos.eventos]);
  const toros = useMemo(() => indiceToros(datos.toros), [datos.toros]);
  const familia = useMemo(() => indiceFamilia(datos.animales), [datos.animales]);
  const programas = useMemo(() => resumirProgramas(datos.eventos.map((e) => ({ ...e, animal: e.animalId })), undefined, datos.hoy), [datos.eventos, datos.hoy]);
  const nPartos = useMemo(() => partosDeDatos(datos, familia, porId).filter((p) => p.criaId).length, [datos, familia, porId]);
  const partida = useMemo(() => datos.eventos.filter((e) => e.tipo === 'punto_partida'), [datos.eventos]);
  const imp = datos.importaciones.find((i) => i.id === datos.info?.ultimaImportacion?.id) ?? datos.importaciones[0] ?? null;
  const nRevisar = useMemo(() => filasRevision(datos, porId).filter((f) => f.tipo !== 'Anulado por ti').length, [datos, porId]);
  const delExcel = useMemo(() => datos.eventos.filter((e) => e.origen.startsWith('Excel')).length, [datos.eventos]);

  if (!datos.animales.length) {
    return (
      <div className="pagina">
        <div className="tarjeta vacio">
          <h2>Todavía no hay animales</h2>
          <p className="muted" style={{ maxWidth: 560, margin: 0 }}>
            Importa tu Excel: la app lee también las columnas de IATF, FIV, controles y diagnósticos y arma la hoja de vida de cada vaca.
          </p>
          <button className="boton primario" onClick={() => ir('importar')}>Importar mi base de Excel</button>
        </div>
      </div>
    );
  }

  if (imp && !imp.versionApp) {
    return (
      <div className="pagina">
        <div className="aviso error">
          <strong>Primero vuelve a importar tu Excel.</strong>
          <span>Estos datos se importaron con la versión 0.1, que leía las columnas por su posición. Con la importación nueva el historial sale bien.</span>
          <div><button className="boton chico" onClick={() => ir('importar')}>Importar de nuevo</button></div>
        </div>
      </div>
    );
  }

  const avisoCaja = aviso && (
    <div className={'aviso ' + (aviso.ok ? 'ok' : 'error')} onClick={() => setAviso(null)}>
      <strong>{aviso.texto}</strong>
      {aviso.ruta && <span className="ruta">Respaldo previo: {aviso.ruta}</span>}
    </div>
  );

  if (imp && (pasar || !delExcel)) {
    return (
      <div className="pagina">
        {avisoCaja}
        <PasarHistorial
          datos={datos}
          imp={imp}
          hayEventos={delExcel > 0}
          volver={delExcel ? () => setPasar(false) : undefined}
          listo={async (r) => {
            await recargar();
            setPasar(false);
            setSub(null);
            setAviso({
              ok: true,
              texto: `Historial guardado: ${num(r.insertados)} eventos.` + (r.anulados ? ` Los ${num(r.anulados)} eventos anteriores del Excel quedaron anulados.` : ''),
              ruta: r.respaldo ?? undefined,
            });
          }}
          fallo={(texto) => setAviso({ ok: false, texto: 'No se guardó nada (la base quedó como estaba): ' + texto })}
        />
      </div>
    );
  }

  const nAsp = new Set(datos.eventos.filter((e) => e.tipo === 'aspiracion').map((e) => e.programa)).size;
  const sinRgd = datos.toros.filter((t) => !t.quitado).filter((t) => !t.rgd).length;
  const deTipo = (tipos: string[]) => programas.filter((p) => tipos.includes(p.tipo));
  const lineaTrabajos = (tipos: string[], vacio: string) => {
    const l = deTipo(tipos);
    if (!l.length) return vacio;
    const enCurso = l.filter((p) => p.enCurso).length;
    return `${num(l.length)} ${l.length === 1 ? 'trabajo' : 'trabajos'}${enCurso ? ` · ${num(enCurso)} en curso` : ''}`;
  };
  const T = (k: Sub, n: string, extra: Partial<Tarjeta> = {}): Tarjeta => ({ ...SUBS[k], n, ir: () => { setAviso(null); setSub(k); }, ...extra });
  const tarjetas: Tarjeta[] = [
    T('hoja', `Busca cualquier animal: ${num(porAnimal.size)} tienen historia reproductiva`),
    T('iatf', lineaTrabajos(['IATF', 'Pre-servicio'], 'Todavía sin protocolos IATF')),
    T('fiv', lineaTrabajos(['FIV'], 'Todavía sin trabajos de FIV')),
    T('monta', lineaTrabajos(['Monta'], 'Sin servicios por monta todavía')),
    T('aspiraciones', nAsp ? `${num(nAsp)} sesiones de aspiración` : 'Pasa tu planilla de donantes'),
    T('embriones', 'Embriones de cada sesión de FIV'),
    T('controles', lineaTrabajos(['Control', 'Diagnóstico', 'Ecografía'], 'Todavía sin controles')),
    T('dia0', `${num(datos.trabajos.filter((e) => e.tipo === 'calificacion').length)} calificaciones y ${num(datos.trabajos.filter((e) => e.tipo === 'cc').length)} condiciones corporales`),
    T('partos', `${num(nPartos)} partos con su cría`),
    T('toros', `${num(datos.toros.filter((t) => !t.quitado).length)} toros con sus preñeces e hijos`, sinRgd ? { insignia: `${num(sinRgd)} sin RGD`, alerta: true } : {}),
    T('partida', `${num(partida.length)} preñadas sin su servicio en el Excel`, partida.length ? { insignia: num(partida.length), alerta: true } : {}),
    T('revisar', nRevisar ? 'Errores de diagnóstico, servicios imposibles y partos sin servicio' : 'Nada para revisar', nRevisar ? { insignia: num(nRevisar), alerta: true } : {}),
    T('donantes', nAsp ? 'Donantes, aspiraciones y toros recomendados' : 'Pasa tu planilla TRABAJOS_DONANTES'),
  ];
  const avisoGrupos = !historialViejo(datos.eventos) && historialSinGrupos(datos.eventos) && (
    <div className="aviso atencion">
      <strong>Vuelve a pasar el historial del Excel para leer la IATF N.º 8 completa.</strong>
      <span>Tu historial se pasó con una versión anterior, que no leía los tres grupos (Día 0 del 19, 20 y 23/10), la calificación, el resultado final ni el TORO ASIGNADO PARA LA INSEMINACIÓN. Al pasarlo de nuevo, en la manga aparece el toro asignado de cada vaca. Lo cargado en la manga no se toca.</span>
      <div><button className="boton chico primario" onClick={() => { setAviso(null); setPasar(true); }}>Volver a pasar el historial</button></div>
    </div>
  );
  const avisoViejo = historialViejo(datos.eventos) && (
    <div className="aviso atencion">
      <strong>Vuelve a pasar el historial.</strong>
      <span>
        Se pasó con la versión 0.3.0, que tomaba «ASISTENCIA» como trabajada y no guardaba los «PENDIENTE». Ahora ✔ es trabajada,
        ASISTENCIA es «vino sin aplicar» y FALTÓ o PENDIENTE es «no asistió», con la asistencia de cada día del protocolo.
      </span>
      <div><button className="boton chico primario" onClick={() => { setAviso(null); setPasar(true); }}>Volver a pasar el historial</button></div>
    </div>
  );

  if (!sub) {
    return (
      <div className="pagina">
        <div className="fila" style={{ justifyContent: 'space-between', alignItems: 'baseline' }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            <h1>REPRODUCCIÓN</h1>
            <span className="muted">
              {num(datos.eventos.length)} eventos de {num(porAnimal.size)} animales{imp ? `, de tu Excel importado el ${fmt(imp.fecha)}` : ''} y de la manga. Elige un submódulo.
            </span>
          </div>
          <div className="fila" style={{ gap: 8 }}>
            <BotonTrabajoAislado datos={datos} recargar={recargar} competencia={competenciaDe('reproduccion')!} />
            <button className="boton chico" onClick={() => { setAviso(null); setPasar(true); }}>Volver a pasar el historial del Excel…</button>
          </div>
        </div>
        {avisoCaja}
        {avisoViejo}
        {avisoGrupos}
        <AvisoRazas datos={datos} recargar={recargar} />
        <Submodulos tarjetas={tarjetas} />
      </div>
    );
  }

  const s = SUBS[sub];
  const corrCtx = { datos, recargar };
  const comun = { eventos: datos.eventos, porId, hoy: datos.hoy, toros, familia };
  return (
    <CampanasProtocolo.Provider value={datos.campanas}>
    <TrabajosRepro.Provider value={datos.trabajos}><EventosReproTodos.Provider value={datos.eventos}><CorregirTransferencias.Provider value={corrCtx}>
    <div className="pagina">
      <CabeceraSub modulo="Reproducción" titulo={s.t} dibujo={s.dibujo} color={s.color} volver={() => { setAviso(null); setSub(null); }} />
      {avisoCaja}
      {sub === 'hoja' && imp && <PestanaHoja datos={datos} imp={imp} porAnimal={porAnimal} toros={toros} recargar={recargar} avisar={setAviso} />}
      {sub === 'iatf' && <SubTrabajos {...comun} tipos={['IATF', 'Pre-servicio']} clase="servicio" vacio="Todavía no hay protocolos IATF: salen de las columnas de IATF de tu Excel (pasa el historial) y de las campañas." />}
      {sub === 'fiv' && <SubTrabajos {...comun} tipos={['FIV']} clase="servicio" vacio="Todavía no hay trabajos de FIV: salen de las columnas de FIV de tu Excel." accion={(prog) => <BotonCorregirAcasalamientos datos={datos} programa={prog} recargar={recargar} />} />}
      {sub === 'monta' && <SubTrabajos {...comun} tipos={['Monta']} clase="servicio" vacio="Todavía no hay servicios por monta natural: tu Excel no tiene columnas de monta. Cuando se registren (toro, vacas y período), aquí verás cada monta con su producción real de terneros, igual que en IATF y FIV." />}
      {sub === 'aspiraciones' && <Aspiraciones datos={datos} porId={porId} recargar={recargar} />}
      {sub === 'controles' && <SubTrabajos {...comun} tipos={['Control', 'Diagnóstico', 'Ecografía']} clase="control" vacio="Todavía no hay controles ni diagnósticos reproductivos." />}
      {sub === 'embriones' && <EmbrionesRepro datos={datos} porId={porId} familia={familia} toros={toros} />}
      {/* 01/12/2026: la calificación del Día 0 y la CC salieron de PESAJES (son de REPRODUCCIÓN); el peso sigue en PESAJES */}
      {sub === 'dia0' && <PestanaDia0 datos={datos} ix={indicePesos(datos)} />}
      {sub === 'partos' && <HistorialPartos datos={datos} familia={familia} porId={porId} />}
      {sub === 'toros' && <PestanaToros datos={datos} recargar={recargar} />}
      {sub === 'partida' && <PestanaPartida partida={partida} porId={porId} />}
      {sub === 'revisar' && <RevisarRegistros datos={datos} porId={porId} recargar={recargar} />}
      {sub === 'donantes' && imp && <PestanaDonantes datos={datos} imp={imp} porId={porId} recargar={recargar} avisar={setAviso} />}
    </div>
    </CorregirTransferencias.Provider></EventosReproTodos.Provider></TrabajosRepro.Provider>
    </CampanasProtocolo.Provider>
  );
}

/** Producción de embriones: las sesiones de FIV con sus embriones (los mismos datos que ASOCEBÚ › Embriones). */
function EmbrionesRepro({ datos, porId, familia, toros }: { datos: Datos; porId: Map<string, Animal>; familia: ReturnType<typeof indiceFamilia>; toros: IndiceToros }) {
  const [aso, setAso] = useState<DatosAsocebu | null>(null);
  const [error, setError] = useState('');
  const recargarAso = useCallback(async () => {
    try { setAso(await leerAsocebu()); } catch (err) { setError(api.textoError(err)); }
  }, []);
  useEffect(() => { void recargarAso(); }, [recargarAso]);
  if (error) return <div className="aviso error"><span>{error}</span></div>;
  if (!aso) return <p className="muted">Cargando…</p>;
  return <PestanaEmbriones ctx={{ datos, aso, recargarAso, equipo: { cabanaId: datos.info?.cabanaId ?? 'el-reino', dispositivoId: datos.info?.dispositivoId ?? '' }, porId, familia, toros }} />;
}

// ---------------------------------------------------------------- hoja de vida

function PestanaHoja({ datos, imp, porAnimal, toros, recargar, avisar }: {
  datos: Datos; imp: Importacion; porAnimal: Map<string, EventoRepro[]>; toros: IndiceToros; recargar: () => Promise<void>; avisar: (a: Aviso) => void;
}) {
  const animales = datos.animales;
  const [q, setQ] = useState('');
  const [sel, setSel] = useState<string | null>(null);
  const [anotar, setAnotar] = useState(false);
  const encontrados = useMemo(() => {
    if (!q.trim()) return [];
    return animales
      .filter((a) => coincideAnimal(a, q))
      .sort((x, y) => puntajeAnimal(x, q) - puntajeAnimal(y, q)
        || Number(y.estado === 'Activo') - Number(x.estado === 'Activo')
        || (porAnimal.get(y.id)?.length ?? 0) - (porAnimal.get(x.id)?.length ?? 0));
  }, [q, animales, porAnimal]);
  const elegido = (sel && animales.find((a) => a.id === sel)) || (encontrados.length === 1 ? encontrados[0] : null);
  const MAX = 60;
  return (
    <div className="repro-hoja">
      <div className="tarjeta repro-lista">
        <Buscador q={q} setQ={setQ} autoFocus />
        {!q.trim() && <p className="suave" style={{ margin: 0 }}>Escribe cualquier identificación de la vaca para ver su hoja de vida.</p>}
        {q.trim() && !encontrados.length && <p className="muted" style={{ margin: 0 }}>Ningún animal coincide con «{q.trim()}».</p>}
        {encontrados.length > 0 && (
          <span className="suave">
            {num(encontrados.length)} {encontrados.length === 1 ? 'animal' : 'animales'}{encontrados.length > MAX ? `; se muestran los primeros ${MAX}` : ''}
          </span>
        )}
        <div className="lista-animales">
          {encontrados.slice(0, MAX).map((a) => {
            const n = porAnimal.get(a.id)?.length ?? 0;
            return (
              <button key={a.id} className={elegido?.id === a.id ? 'sel' : ''} onClick={() => { setSel(a.id); setAnotar(false); }}>
                <ChipAnimal a={a} sinLapiz />
                <span className="suave" style={{ textAlign: 'right' }}>
                  {a.estado !== 'Activo' ? a.estado : a.estadoRepro || a.categoria}
                  <br />
                  {n ? `${num(n)} ${n === 1 ? 'evento' : 'eventos'}` : 'sin eventos'}
                </span>
              </button>
            );
          })}
        </div>
      </div>
      <div className="tarjeta">
        {!elegido && <p className="muted" style={{ margin: 0 }}>Elige un animal de la lista.</p>}
        {elegido && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div className="fila" style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
              <div>
                <h2><ChipAnimal a={elegido} grande /></h2>
                <span className="muted">{descripcionAnimal(elegido)}</span>
              </div>
              {!anotar && elegido.sexo !== 'Macho' && (
                <button className="boton chico" onClick={() => setAnotar(true)} title="Para vacas que llegaron preñadas de otro lugar">Registrar inseminación aislada…</button>
              )}
            </div>
            <div className="fila" style={{ gap: 6 }}>
              <span className={'etiqueta-estado ' + (elegido.estado === 'Activo' ? 'activo' : 'baja')}>{elegido.estado}</span>
              {elegido.estadoRepro && <span className="pill">{elegido.estadoRepro}</span>}
              {elegido.fechaServicio && <span className="pill">Servicio {fmt(elegido.fechaServicio)}</span>}
              {elegido.partoProbable && <span className="pill">Parto probable {fmt(elegido.partoProbable)}</span>}
              {elegido.funciones.map((f) => <span key={f} className="pill por">{f}</span>)}
            </div>
            {anotar && (
              <InseminacionAislada
                animal={elegido} imp={imp} hoy={datos.hoy} toros={datos.toros} indice={toros}
                equipo={{ cabanaId: datos.info?.cabanaId ?? 'el-reino', dispositivoId: datos.info?.dispositivoId ?? '' }}
                cancelar={() => setAnotar(false)}
                listo={async (texto) => { await recargar(); setAnotar(false); avisar({ ok: true, texto }); }}
              />
            )}
            <HojaDeVida eventos={porAnimal.get(elegido.id) ?? []} animalId={elegido.id} toros={toros} accion={(e) => (e.datos?.imposible ? <BotonAnularRegistro e={e} datos={datos} recargar={recargar} alListo={(t) => avisar({ ok: true, texto: t })} /> : null)} />
          </div>
        )}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- preñadas sin servicio

function PestanaPartida({ partida, porId }: { partida: EventoRepro[]; porId: Map<string, Animal> }) {
  const [q, setQ] = useState('');
  const [soloFaltan, setSoloFaltan] = useState(false);
  const falta = (e: EventoRepro) => e.detalle.includes('sin fecha de servicio') && e.detalle.includes('sin parto probable');
  const nFaltan = partida.filter(falta).length;
  const vis = partida.filter((e) => {
    const a = porId.get(e.animalId);
    if (soloFaltan && !falta(e)) return false;
    return !q.trim() || (!!a && coincideAnimal(a, q));
  });
  return (
    <div className="tarjeta" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <p className="muted" style={{ margin: 0 }}>
        Tu inventario las marca preñadas, pero su servicio no está en las columnas de IATF o FIV de los últimos 300 días. En su hoja de vida
        quedan con un <strong>punto de partida</strong>: el próximo control o el parto completan la historia.
        {nFaltan > 0 && <> {num(nFaltan)} no tienen fecha de servicio ni parto probable: conviene revisarlas en la manga.</>}
      </p>
      <div className="fila" style={{ alignItems: 'center' }}>
        <div style={{ flex: '1 1 300px', maxWidth: 460 }}><Buscador q={q} setQ={setQ} placeholder={AYUDA_BUSCAR} /></div>
        {nFaltan > 0 && (
          <label className="fila" style={{ gap: 6, alignItems: 'center', cursor: 'pointer' }}>
            <input type="checkbox" checked={soloFaltan} onChange={(e) => setSoloFaltan(e.currentTarget.checked)} />
            Solo sin servicio ni parto probable ({num(nFaltan)})
          </label>
        )}
      </div>
      <TablaDatos<(typeof vis)[number]>
        filas={vis} clave={(e) => e.id} vacio={partida.length ? 'Ninguna coincide.' : 'Todas las preñadas tienen su servicio en el Excel.'} animal={(e) => porId.get(e.animalId)}
        columnas={[
          { titulo: 'Animal', valor: (e) => { const a = porId.get(e.animalId); return a ? textoAnimal(a) : ''; }, celda: (e) => { const a = porId.get(e.animalId); return a ? <ChipAnimal a={a} /> : '—'; } },
          { titulo: 'Raza y categoría', valor: (e) => { const a = porId.get(e.animalId); return a ? descripcionAnimal(a) : ''; } },
          { titulo: 'Según el inventario', valor: (e) => e.detalle, clase: (e) => (falta(e) ? 'resultado falta' : '') },
        ]}
      />
    </div>
  );
}

// ---------------------------------------------------------------- pasar el historial del Excel

function PasarHistorial({ datos, imp, hayEventos, volver, listo, fallo }: {
  datos: Datos;
  imp: Importacion;
  hayEventos: boolean;
  volver?: () => void;
  listo: (r: { insertados: number; anulados: number; respaldo?: string }) => Promise<void>;
  fallo: (texto: string) => void;
}) {
  const [guardando, setGuardando] = useState(false);
  const leido = useMemo((): { h: ResultadoHistorial | null; error: string } => {
    try {
      return { h: historialDeLaBase(datos.animales, imp, datos.toros), error: '' };
    } catch (err) {
      return { h: null, error: api.textoError(err) };
    }
  }, [datos.animales, imp, datos.toros]);
  const h = leido.h;

  async function guardar() {
    if (!h) return;
    setGuardando(true);
    try {
      const r = await api.guardarHistorial(datosHistorial(h, imp, {
        cabanaId: datos.info?.cabanaId ?? 'el-reino', dispositivoId: datos.info?.dispositivoId ?? '',
      }));
      await listo(r);
    } catch (err) {
      fallo(api.textoError(err));
    } finally {
      setGuardando(false);
    }
  }

  const aprox = h ? h.eventos.filter((e) => e.fechaAprox).length : 0;
  const animalesConHistoria = h ? new Set(h.eventos.map((e) => e.animal)).size : 0;
  return (
    <div className="tarjeta" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        <h1>{hayEventos ? 'Volver a pasar el historial de tu Excel' : 'Pasar el historial reproductivo de tu Excel'}</h1>
        <p className="muted" style={{ margin: 0, maxWidth: 820 }}>
          La app lee las columnas de IATF, FIV, acasalamientos, controles, diagnósticos y ecografías de tu INVENTARIO GENERAL
          (importado el {fmt(imp.fecha)}) y arma la hoja de vida de cada vaca. Tu Excel no se toca y no hace falta volver a importarlo.
        </p>
      </div>
      {leido.error && <div className="aviso error"><strong>No se pudo leer el historial</strong><span>{leido.error}</span></div>}
      {h && (
        <>
          <div className="rejilla">
            <div className="tarjeta dato"><span className="etiqueta">Eventos</span><span className="valor">{num(h.eventos.length)}</span>
              <span className="detalle">Servicios, diagnósticos, controles…</span></div>
            <div className="tarjeta dato"><span className="etiqueta">Animales con historia</span><span className="valor">{num(animalesConHistoria)}</span>
              <span className="detalle">De {num(datos.animales.length)}</span></div>
            <div className="tarjeta dato"><span className="etiqueta">Programas</span><span className="valor">{num(h.programas.length)}</span>
              <span className="detalle">IATF, FIV, controles y diagnósticos</span></div>
            <div className="tarjeta dato"><span className="etiqueta">Preñadas sin servicio en el Excel</span><span className="valor">{num(h.puntosDePartida)}</span>
              <span className="detalle">Quedan con un punto de partida</span></div>
          </div>
          {aprox > 0 && (
            <div className="aviso info">
              <span>
                <strong>{num(aprox)} fechas calculadas.</strong> Cuando el Excel no tenía la fecha se calculó así: Día 0 = inseminación − 10 días,
                Día 8 = inseminación − 2, diagnóstico = servicio + 35, transferencia = FIV + 7, control = día 1 del mes. En la hoja de vida dicen «aprox.».
              </span>
            </div>
          )}
          {h.sinUsar.length === 0 && h.valoresRaros.length === 0 && (
            <div className="aviso ok"><span>Se entendieron todas las columnas y todos los valores de reproducción.</span></div>
          )}
          {h.sinUsar.length > 0 && (
            <div className="aviso atencion">
              <strong>Columnas de reproducción que no se entendieron (no se pasan):</strong>
              <ul style={{ margin: 0, paddingLeft: 18 }}>
                {h.sinUsar.map((c) => <li key={c.columna}>Columna {c.columna} · {c.grupo} · {c.titulo} ({num(c.n)} con datos)</li>)}
              </ul>
            </div>
          )}
          {h.valoresRaros.length > 0 && (
            <div className="aviso atencion">
              <strong>Valores que no se entendieron (esas celdas no se pasan):</strong>
              <ul style={{ margin: 0, paddingLeft: 18 }}>
                {h.valoresRaros.map((v) => <li key={v.columna + v.valor}>{v.columna}: «{v.valor}» ({num(v.n)} {v.n === 1 ? 'vez' : 'veces'})</li>)}
              </ul>
            </div>
          )}
          <details>
            <summary className="muted" style={{ cursor: 'pointer' }}>Ver los {num(h.programas.length)} programas y de qué columnas sale cada uno</summary>
            <div style={{ marginTop: 8 }}>
              <TablaDatos<ResultadoHistorial['programas'][number]>
                filas={[...h.programas].reverse()} clave={(p) => p.nombre}
                columnas={[
                  {
                    titulo: 'Programa', valor: (p) => p.nombre,
                    celda: (p) => <><span className="pill">{p.tipo}</span> {p.nombre}{p.enCurso && <span className="pill en-curso">En curso</span>}<div className="suave">{p.enCurso || p.descripcion}</div></>,
                  },
                  { titulo: 'Tipo', valor: (p) => p.tipo },
                  { titulo: 'Fechas', valor: (p) => p.desde ?? '', celda: (p) => rango(p.desde, p.hasta) },
                  { titulo: 'Animales', num: true, valor: (p) => p.animales },
                  { titulo: 'Servidas', num: true, valor: (p) => p.servidas || null, celda: (p) => (p.servidas ? num(p.servidas) : '—') },
                  { titulo: 'Preñadas', num: true, valor: (p) => p.prenadas },
                  { titulo: 'Vacías', num: true, valor: (p) => p.vacias },
                  { titulo: 'Columnas', valor: (p) => p.columnas.join(' · '), clase: () => 'suave' },
                ]}
              />
            </div>
          </details>
          <span className="suave">
            Antes de guardar se crea un respaldo.{hayEventos ? ' Los eventos que ya se pasaron del Excel se anulan (no se borran) y se reemplazan por estos.' : ''}
          </span>
          <div className="fila" style={{ gap: 8 }}>
            <button className="boton primario" onClick={guardar} disabled={guardando || !h.eventos.length}>
              {guardando ? 'Guardando…' : 'Guardar el historial en la app'}
            </button>
            {volver && <button className="boton" onClick={volver} disabled={guardando}>Volver</button>}
          </div>
        </>
      )}
    </div>
  );
}
