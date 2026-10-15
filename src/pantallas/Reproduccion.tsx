// Reproducción: hoja de vida reproductiva de cada animal, resultados por programa (IATF, FIV, controles,
// diagnósticos) y las preñadas que no tienen su servicio en el Excel. En la versión 0.3 los eventos salen de
// las columnas de tu Excel; desde la 0.4 se agregan con la jornada de trabajo.
import { useMemo, useState } from 'react';
import type { DiaAsistencia, Refugo, ResultadoHistorial, ResumenPrograma } from '../../packages/reglas/src/historial.ts';
import { FALTO, PENDIENTE, REFUGADA, SE_PASO, SIN_APLICAR, TRABAJADA, ordenarEventos, resumirProgramas } from '../../packages/reglas/src/historial.ts';
import { fmt } from '../../packages/reglas/src/texto.ts';
import type { Datos, Pantalla } from '../App.tsx';
import * as api from '../datos/api.ts';
import { datosHistorial, historialDeLaBase } from '../datos/convertir.ts';
import { excelDelTrabajo, nombreExcel } from '../datos/exportar.ts';
import type { Animal, EventoRepro, Importacion } from '../datos/tipos.ts';
import { num } from '../util.ts';
import { HojaDeVida } from './Ficha.tsx';
import { ChipAnimal, coincideAnimal, conBaja, puntajeAnimal } from './Identidad.tsx';

interface Props {
  datos: Datos;
  ir: (p: Pantalla, alerta?: string) => void;
  recargar: () => Promise<void>;
}

type Pestana = 'hoja' | 'programas' | 'partida';

const pct = (n: number, d: number) => (d ? num((100 * n) / d) + ' %' : '—');
const rango = (desde: string | null, hasta: string | null) =>
  !desde ? 'sin fecha' : desde === hasta || !hasta ? fmt(desde) : `${fmt(desde)} al ${fmt(hasta)}`;
/** Historial pasado con la versión 0.3.0, que tomaba ASISTENCIA como trabajada y no guardaba los PENDIENTE. */
export const historialViejo = (eventos: EventoRepro[]) =>
  eventos.some((e) => (e.tipo === 'preservicio' || e.tipo === 'protocolo') && e.resultado === 'Vino');

const descripcionAnimal = (a: Animal) =>
  [a.raza + (a.grado ? ` ${a.grado}` : ''), a.categoria, a.lote && `lote ${a.lote}`].filter(Boolean).join(' · ');

export default function Reproduccion({ datos, ir, recargar }: Props) {
  const [pestana, setPestana] = useState<Pestana>('hoja');
  const [pasar, setPasar] = useState(false);
  const [aviso, setAviso] = useState<{ ok: boolean; texto: string; ruta?: string } | null>(null);
  const porId = useMemo(() => new Map(datos.animales.map((a) => [a.id, a])), [datos.animales]);
  const porAnimal = useMemo(() => {
    const m = new Map<string, EventoRepro[]>();
    for (const e of datos.eventos) {
      if (!m.has(e.animalId)) m.set(e.animalId, []);
      m.get(e.animalId)!.push(e);
    }
    return m;
  }, [datos.eventos]);
  const partida = useMemo(() => datos.eventos.filter((e) => e.tipo === 'punto_partida'), [datos.eventos]);
  const imp = datos.importaciones.find((i) => i.id === datos.info?.ultimaImportacion?.id) ?? datos.importaciones[0] ?? null;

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

  if (imp && (pasar || !datos.eventos.length)) {
    return (
      <div className="pagina">
        {avisoCaja}
        <PasarHistorial
          datos={datos}
          imp={imp}
          hayEventos={datos.eventos.length > 0}
          volver={datos.eventos.length ? () => setPasar(false) : undefined}
          listo={async (r) => {
            await recargar();
            setPasar(false);
            setPestana('hoja');
            setAviso({
              ok: true,
              texto: `Historial guardado: ${num(r.insertados)} eventos.` + (r.anulados ? ` Los ${num(r.anulados)} eventos anteriores del Excel quedaron anulados.` : ''),
              ruta: r.respaldo,
            });
          }}
          fallo={(texto) => setAviso({ ok: false, texto: 'No se guardó nada (la base quedó como estaba): ' + texto })}
        />
      </div>
    );
  }

  const conHistoria = porAnimal.size;
  return (
    <div className="pagina">
      <div className="fila" style={{ justifyContent: 'space-between', alignItems: 'baseline' }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          <h1>Reproducción</h1>
          <span className="muted">
            {num(datos.eventos.length)} eventos de {num(conHistoria)} animales{imp ? `, leídos de tu Excel importado el ${fmt(imp.fecha)}` : ''}.
          </span>
        </div>
        <button className="boton chico" onClick={() => { setAviso(null); setPasar(true); }}>Volver a pasar el historial del Excel…</button>
      </div>
      {avisoCaja}
      {historialViejo(datos.eventos) && (
        <div className="aviso atencion">
          <strong>Vuelve a pasar el historial.</strong>
          <span>
            Se pasó con la versión 0.3.0, que tomaba «ASISTENCIA» como trabajada y no guardaba los «PENDIENTE». Ahora ✔ es trabajada,
            ASISTENCIA es «vino sin aplicar» y FALTÓ o PENDIENTE es «no vino», con la asistencia de cada día del protocolo.
          </span>
          <div><button className="boton chico primario" onClick={() => { setAviso(null); setPasar(true); }}>Volver a pasar el historial</button></div>
        </div>
      )}
      <div className="pestanas" role="tablist">
        {([
          ['hoja', 'Hoja de vida'],
          ['programas', 'Programas'],
          ['partida', `Preñadas sin servicio en el Excel (${num(partida.length)})`],
        ] as [Pestana, string][]).map(([p, t]) => (
          <button key={p} role="tab" aria-selected={pestana === p} className={pestana === p ? 'activa' : ''} onClick={() => setPestana(p)}>{t}</button>
        ))}
      </div>
      {pestana === 'hoja' && <PestanaHoja animales={datos.animales} porAnimal={porAnimal} />}
      {pestana === 'programas' && <PestanaProgramas eventos={datos.eventos} porId={porId} hoy={datos.hoy} />}
      {pestana === 'partida' && <PestanaPartida partida={partida} porId={porId} />}
    </div>
  );
}

// ---------------------------------------------------------------- buscador

function Buscador({ q, setQ, placeholder, autoFocus = false }: { q: string; setQ: (q: string) => void; placeholder: string; autoFocus?: boolean }) {
  return (
    <div className="buscador">
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
        <circle cx="11" cy="11" r="7" />
        <path d="m20 20-3.5-3.5" />
      </svg>
      <input
        value={q}
        autoFocus={autoFocus}
        onChange={(e) => setQ(e.currentTarget.value)}
        onKeyDown={(e) => { if (e.key === 'Escape') setQ(''); }}
        placeholder={placeholder}
        aria-label="Buscar animal"
      />
    </div>
  );
}

const AYUDA_BUSCAR = 'Buscar: chip, últimos 4, registro (L.A., RGD o RGN), N.º de ternero o lomo';

// ---------------------------------------------------------------- hoja de vida

function PestanaHoja({ animales, porAnimal }: { animales: Animal[]; porAnimal: Map<string, EventoRepro[]> }) {
  const [q, setQ] = useState('');
  const [sel, setSel] = useState<string | null>(null);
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
        <Buscador q={q} setQ={setQ} placeholder={AYUDA_BUSCAR} autoFocus />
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
              <button key={a.id} className={elegido?.id === a.id ? 'sel' : ''} onClick={() => setSel(a.id)}>
                <ChipAnimal a={a} />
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
            <div>
              <h2><ChipAnimal a={elegido} grande /></h2>
              <span className="muted">{descripcionAnimal(elegido)}</span>
            </div>
            <div className="fila" style={{ gap: 6 }}>
              <span className={'etiqueta-estado ' + (elegido.estado === 'Activo' ? 'activo' : 'baja')}>{elegido.estado}</span>
              {elegido.estadoRepro && <span className="pill">{elegido.estadoRepro}</span>}
              {elegido.fechaServicio && <span className="pill">Servicio {fmt(elegido.fechaServicio)}</span>}
              {elegido.partoProbable && <span className="pill">Parto probable {fmt(elegido.partoProbable)}</span>}
              {elegido.funciones.map((f) => <span key={f} className="pill por">{f}</span>)}
            </div>
            <HojaDeVida eventos={porAnimal.get(elegido.id) ?? []} />
          </div>
        )}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- programas

const TIPOS = ['IATF', 'FIV', 'Control', 'Diagnóstico', 'Ecografía', 'Pre-servicio'];

function PestanaProgramas({ eventos, porId, hoy }: { eventos: EventoRepro[]; porId: Map<string, Animal>; hoy: string }) {
  const [tipo, setTipo] = useState('');
  const [abierto, setAbierto] = useState<string | null>(null);
  const programas = useMemo(() => resumirProgramas(eventos.map((e) => ({ ...e, animal: e.animalId })), undefined, hoy).reverse(), [eventos, hoy]);
  const lista = programas.filter((p) => !tipo || p.tipo === tipo);
  return (
    <div className="tarjeta" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div className="fila" style={{ alignItems: 'center', justifyContent: 'space-between' }}>
        <span className="muted">Del más reciente al más antiguo. Toca un programa para ver el detalle y sus animales.</span>
        <select value={tipo} onChange={(e) => setTipo(e.currentTarget.value)} aria-label="Tipo de programa">
          <option value="">Todos ({num(programas.length)})</option>
          {TIPOS.filter((t) => programas.some((p) => p.tipo === t)).map((t) => (
            <option key={t} value={t}>{t} ({num(programas.filter((p) => p.tipo === t).length)})</option>
          ))}
        </select>
      </div>
      <div className="tabla-caja" style={{ flex: 'none' }}>
        <table className="tabla">
          <thead>
            <tr>
              <th>Programa</th>
              <th>Fechas</th>
              <th className="num">Animales</th>
              <th className="num">Servidas</th>
              <th className="num">Preñadas</th>
              <th className="num">Vacías</th>
              <th className="num">Sin diagnóstico</th>
              <th title="Las que vinieron ese día y no entraron (ASISTENCIA o REFUGO): en el Día 0 y, en las FIV, en la transferencia">Refugo</th>
            </tr>
          </thead>
          <tbody>
            {lista.map((p) => (
              <FilaPrograma key={p.nombre} p={p} abierto={abierto === p.nombre} alternar={() => setAbierto(abierto === p.nombre ? null : p.nombre)}
                eventos={eventos} porId={porId} hoy={hoy} />
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/** Animales del programa (sin las que solo vinieron sin aplicar o refugadas). */
const miembros = (eventos: EventoRepro[]) =>
  new Set(eventos.filter((e) => e.resultado !== SIN_APLICAR && e.resultado !== REFUGADA).map((e) => e.animalId));

const textoRefugo = (r: Refugo | null) => (r ? `${pct(r.refugadas, r.vinieron)} (${num(r.refugadas)} de ${num(r.vinieron)})` : '');

function FilaPrograma({ p, abierto, alternar, eventos, porId, hoy }: {
  p: ResumenPrograma; abierto: boolean; alternar: () => void; eventos: EventoRepro[]; porId: Map<string, Animal>; hoy: string;
}) {
  const base = p.servidas || p.prenadas + p.vacias;
  const suyos = useMemo(() => eventos.filter((e) => e.programa === p.nombre), [eventos, p.nombre]);
  const nBaja = useMemo(() => [...miembros(suyos)].filter((id) => conBaja(porId.get(id))).length, [suyos, porId]);
  const ref = [p.refugo.dia0 && 'Día 0: ' + textoRefugo(p.refugo.dia0), p.refugo.transferencia && 'Transf.: ' + textoRefugo(p.refugo.transferencia)].filter(Boolean);
  return (
    <>
      <tr className={abierto ? 'sel' : ''} onClick={alternar}>
        <td>
          <span className="pill">{p.tipo}</span> <strong>{p.nombre}</strong>
          {p.enCurso && <span className="pill en-curso" title={p.enCurso}>En curso</span>}
        </td>
        <td>{rango(p.desde, p.hasta)}</td>
        <td className="num">
          {/* en curso: solo las que siguen en el hato; terminado: todas las que participaron (es historia) */}
          {num(p.enCurso ? p.animales - nBaja : p.animales)}
          {nBaja > 0 && <div className="suave" title="Muertos, vendidos o descarte: se ven en la lista, pero no cuentan como animales actuales">{p.enCurso ? `+${num(nBaja)} con baja` : `${num(nBaja)} hoy con baja`}</div>}
        </td>
        <td className="num">{p.servidas ? num(p.servidas) : '—'}</td>
        <td className="num">{base ? <>{num(p.prenadas)} <span className="suave">{pct(p.prenadas, base)}</span></> : '—'}</td>
        <td className="num">{base ? num(p.vacias) : '—'}</td>
        <td className="num">{p.servidas ? num(p.sinDiagnostico) : '—'}</td>
        <td className="refugo-celda">{ref.length ? ref.map((t) => <div key={t}>{t}</div>) : '—'}</td>
      </tr>
      {abierto && (
        <tr className="detalle-fila">
          <td colSpan={8}>
            <DetallePrograma p={p} eventos={suyos} porId={porId} hoy={hoy} nBaja={nBaja} />
          </td>
        </tr>
      )}
    </>
  );
}

interface FilaAnimalPrograma {
  id: string;
  animal: Animal | undefined;
  fecha: string | null;
  trabajo: string;
  resultado: string;
  clase: string;
}

/** Texto corto de la asistencia de un animal en un día. */
const CORTO: Record<string, string> = {
  [TRABAJADA]: '✔', [SIN_APLICAR]: 'Asistencia', [REFUGADA]: 'Refugada', [FALTO]: 'Faltó', [PENDIENTE]: 'Pendiente', [SE_PASO]: 'Se pasó',
};
/** Era del trabajo y no se trabajó: faltó, quedó pendiente o vino y se escapó de la manga («se pasó»). */
const noSeTrabajo = (r: string) => r === FALTO || r === PENDIENTE || r === SE_PASO;
const claseAsis = (r: string) => (r === TRABAJADA ? 'ok' : noSeTrabajo(r) ? 'falta' : r ? 'gris' : '');
const AYUDA_SE_PASO = 'Era del trabajo y vino, pero se escapó de la manga sin trabajarse';
const claveDia = (d: { fecha: string | null; etiqueta: string }) => `${d.fecha ?? ''}|${d.etiqueta}`;
const tituloDia = (d: DiaAsistencia) => `${d.etiqueta}${d.fecha ? ' · ' + fmt(d.fecha) : ''}`;

function TablaAsistencia({ dias }: { dias: DiaAsistencia[] }) {
  const hay = (k: keyof DiaAsistencia) => dias.some((d) => Number(d[k]) > 0);
  const n = (x: number) => (x ? num(x) : '—');
  return (
    <div>
      <h3 className="titulo-seccion">Asistencia día por día</h3>
      <table className="tabla compacta" style={{ maxWidth: 820 }}>
        <thead>
          <tr>
            <th>Día</th><th>Fecha</th><th className="num">Trabajadas ✔</th>
            {hay('sinAplicar') && <th className="num" title="ASISTENCIA: vino, pero no aplicaba al trabajo (en el Día 0 y en la transferencia es refugo)">Vinieron sin aplicar</th>}
            {hay('refugadas') && <th className="num">Refugadas</th>}
            {hay('faltaron') && <th className="num">Faltaron</th>}
            {hay('pendientes') && <th className="num">Pendientes</th>}
            {hay('sePaso') && <th className="num" title={AYUDA_SE_PASO}>Se pasó</th>}
          </tr>
        </thead>
        <tbody>
          {dias.map((d) => (
            <tr key={claveDia(d)}>
              <td>{d.etiqueta}</td><td>{d.fecha ? fmt(d.fecha) : 'sin fecha'}</td><td className="num">{n(d.trabajadas)}</td>
              {hay('sinAplicar') && <td className="num">{n(d.sinAplicar)}</td>}
              {hay('refugadas') && <td className="num">{n(d.refugadas)}</td>}
              {hay('faltaron') && <td className="num">{n(d.faltaron)}</td>}
              {hay('pendientes') && <td className="num">{n(d.pendientes)}</td>}
              {hay('sePaso') && <td className="num">{n(d.sePaso)}</td>}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Programa sin servicios todavía (pre-servicios, protocolo): una fila por animal y una columna por día. */
function AsistenciaPorAnimal({ p, eventos, porId }: { p: ResumenPrograma; eventos: EventoRepro[]; porId: Map<string, Animal> }) {
  const [q, setQ] = useState('');
  const [ver, setVer] = useState<'todas' | 'novino' | 'sinaplicar'>('todas');
  const filas = useMemo(() => {
    const m = new Map<string, Map<string, string>>();
    for (const e of eventos) {
      const k = claveDia({ fecha: e.fecha, etiqueta: e.titulo.split(' · ').pop() || e.titulo });
      if (!m.has(e.animalId)) m.set(e.animalId, new Map());
      m.get(e.animalId)!.set(k, e.resultado);
    }
    return [...m.entries()].map(([id, dias]) => ({ id, animal: porId.get(id), dias }));
  }, [eventos, porId]);
  const vis = filas.filter((f) => {
    const r = [...f.dias.values()];
    if (ver === 'novino' && !r.some(noSeTrabajo)) return false;
    if (ver === 'sinaplicar' && !r.every((x) => x === SIN_APLICAR || x === REFUGADA)) return false;
    return !q.trim() || (!!f.animal && coincideAnimal(f.animal, q));
  });
  const nNoVino = filas.filter((f) => [...f.dias.values()].some(noSeTrabajo)).length;
  return (
    <>
      <div className="fila" style={{ alignItems: 'center' }}>
        <h3 className="titulo-seccion" style={{ margin: 0 }}>Animales ({num(p.animales)}{p.sinAplicar ? ` + ${num(p.sinAplicar)} que solo vinieron sin aplicar o refugadas` : ''})</h3>
        <div style={{ flex: '1 1 300px', maxWidth: 460 }}><Buscador q={q} setQ={setQ} placeholder={AYUDA_BUSCAR} /></div>
        <select value={ver} onChange={(e) => setVer(e.currentTarget.value as typeof ver)} aria-label="Mostrar" style={{ maxWidth: 'none' }}>
          <option value="todas">Todas ({num(filas.length)})</option>
          <option value="novino">No se trabajaron algún día: faltó, pendiente o se pasó ({num(nNoVino)})</option>
          {p.sinAplicar > 0 && <option value="sinaplicar">Solo vinieron sin aplicar o refugadas ({num(p.sinAplicar)})</option>}
        </select>
      </div>
      <table className="tabla compacta">
        <thead><tr><th>Animal</th>{p.asistencia.map((d) => <th key={claveDia(d)}>{tituloDia(d)}</th>)}</tr></thead>
        <tbody>
          {vis.map((f) => (
            <tr key={f.id}>
              <td>{f.animal ? <ChipAnimal a={f.animal} /> : '—'}</td>
              {p.asistencia.map((d) => {
                const r = f.dias.get(claveDia(d)) ?? '';
                return <td key={claveDia(d)} className={'resultado ' + claseAsis(r)} title={r === SE_PASO ? AYUDA_SE_PASO : undefined}>{CORTO[r] ?? r}</td>;
              })}
            </tr>
          ))}
          {!vis.length && <tr><td colSpan={p.asistencia.length + 1} className="muted">Ningún animal coincide.</td></tr>}
        </tbody>
      </table>
    </>
  );
}

function TarjetasRefugo({ p }: { p: ResumenPrograma }) {
  const items = ([['Refugo en el Día 0', p.refugo.dia0], ['Refugo en la transferencia', p.refugo.transferencia]] as [string, Refugo | null][])
    .filter((x): x is [string, Refugo] => !!x[1]);
  if (!items.length) return null;
  return (
    <div className="fila" style={{ gap: 12 }}>
      {items.map(([t, r]) => (
        <div key={t} className="tarjeta dato refugo">
          <span className="etiqueta">{t}{r.fecha ? ' · ' + fmt(r.fecha) : ''}</span>
          <span className="valor">{pct(r.refugadas, r.vinieron)}</span>
          <span className="detalle">{num(r.refugadas)} {r.refugadas === 1 ? 'refugada' : 'refugadas'} de {num(r.vinieron)} que vinieron</span>
        </div>
      ))}
    </div>
  );
}

function DetallePrograma({ p, eventos, porId, hoy, nBaja }: { p: ResumenPrograma; eventos: EventoRepro[]; porId: Map<string, Animal>; hoy: string; nBaja: number }) {
  const soloAsistencia = !p.servidas && eventos.length > 0 && eventos.every((e) => e.tipo === 'preservicio' || e.tipo === 'protocolo');
  const [guardando, setGuardando] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null);
  async function descargar() {
    setGuardando(true);
    setMsg(null);
    try {
      const ruta = await api.guardarExcel(nombreExcel(p, hoy), excelDelTrabajo(p, eventos, porId, hoy));
      setMsg({ ok: true, t: 'Excel guardado: ' + ruta });
    } catch (err) {
      setMsg({ ok: false, t: 'No se pudo guardar el Excel: ' + api.textoError(err) });
    } finally {
      setGuardando(false);
    }
  }
  return (
    <div className="detalle-programa" onClick={(e) => e.stopPropagation()}>
      <div className="fila" style={{ alignItems: 'center', justifyContent: 'space-between' }}>
        <span className="muted">{p.descripcion !== p.nombre ? p.descripcion : ''}</span>
        <button className="boton chico" onClick={descargar} disabled={guardando}>{guardando ? 'Armando el Excel…' : 'Descargar Excel del trabajo'}</button>
      </div>
      {msg && <div className={'aviso ' + (msg.ok ? 'ok' : 'error')}><span className={msg.ok ? 'ruta' : ''}>{msg.t}</span></div>}
      {p.enCurso && <div className="aviso info"><span><strong>En curso.</strong> {p.enCurso}.</span></div>}
      {nBaja > 0 && (
        <div className="aviso atencion">
          <span>
            {num(nBaja)} {nBaja === 1 ? 'animal de este trabajo ya tiene' : 'animales de este trabajo ya tienen'} baja (muerte, venta o descarte):
            siguen en la lista con su marca, como historia, y no cuentan como animales actuales.
          </span>
        </div>
      )}
      <TarjetasRefugo p={p} />
      {p.asistencia.length > 0 && <TablaAsistencia dias={p.asistencia} />}
      {soloAsistencia ? <AsistenciaPorAnimal p={p} eventos={eventos} porId={porId} /> : <ResultadosPrograma p={p} eventos={eventos} porId={porId} />}
    </div>
  );
}

function ResultadosPrograma({ p, eventos, porId }: { p: ResumenPrograma; eventos: EventoRepro[]; porId: Map<string, Animal> }) {
  const [q, setQ] = useState('');
  const filas = useMemo((): FilaAnimalPrograma[] => {
    const servs = eventos.filter((e) => e.tipo === 'inseminacion' || e.tipo === 'transferencia');
    const diagDe = new Map(eventos.filter((e) => e.vieneDe).map((e) => [e.vieneDe!, e]));
    const clase = (r: string) => (r.startsWith('Preñada') ? 'ok' : r === 'Vacía' ? 'mal' : '');
    if (servs.length) {
      return ordenarEventos(servs).map((sv) => {
        const d = diagDe.get(sv.id);
        const trabajo = sv.tipo === 'transferencia'
          ? [sv.donante && `donante ${sv.donante}`, sv.toro && `toro ${sv.toro}`].filter(Boolean).join(' × ') || 'acasalamiento sin anotar'
          : sv.toro ? `toro ${sv.toro}` : 'toro sin anotar';
        const resultado = d ? d.resultado + (d.sexoFeto ? ` · ${d.sexoFeto.toLowerCase()}` : '') : 'Sin diagnóstico';
        return { id: sv.id, animal: porId.get(sv.animalId), fecha: sv.fecha, trabajo, resultado, clase: d ? clase(d.resultado) : '' };
      });
    }
    return ordenarEventos(eventos).map((e) => ({
      id: e.id, animal: porId.get(e.animalId), fecha: e.fecha, trabajo: e.titulo, resultado: e.resultado,
      clase: clase(e.resultado) || claseAsis(e.resultado),
    }));
  }, [eventos, porId]);
  const vis = q.trim() ? filas.filter((f) => f.animal && coincideAnimal(f.animal, q)) : filas;
  const tablaPor = (titulo: string, columna: string, l: ResumenPrograma['porToro']) =>
    l.length > 0 && (
      <div style={{ flex: '0 1 460px' }}>
        <h3 className="titulo-seccion">{titulo}</h3>
        <table className="tabla compacta">
          <thead><tr><th>{columna}</th><th className="num">Servidas</th><th className="num">Preñadas</th><th className="num">%</th></tr></thead>
          <tbody>
            {l.map((x) => (
              <tr key={x.nombre}><td>{x.nombre}</td><td className="num">{num(x.servidas)}</td><td className="num">{num(x.prenadas)}</td><td className="num">{pct(x.prenadas, x.servidas)}</td></tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  return (
    <>
      {(p.porToro.length > 0 || p.porDonante.length > 0 || p.sexos.hembra + p.sexos.macho > 0) && (
        <div className="fila" style={{ alignItems: 'flex-start' }}>
          {tablaPor('Por toro', 'Toro', p.porToro)}
          {tablaPor('Por donante', 'Donante', p.porDonante)}
          {p.sexos.hembra + p.sexos.macho > 0 && (
            <div style={{ flex: '0 1 200px' }}>
              <h3 className="titulo-seccion">Sexo de los fetos</h3>
              <div>{num(p.sexos.hembra)} hembras · {num(p.sexos.macho)} machos</div>
            </div>
          )}
        </div>
      )}
      <div className="fila" style={{ alignItems: 'center' }}>
        <h3 className="titulo-seccion" style={{ margin: 0 }}>Animales ({num(filas.length)})</h3>
        <div style={{ flex: '1 1 300px', maxWidth: 460 }}><Buscador q={q} setQ={setQ} placeholder={AYUDA_BUSCAR} /></div>
      </div>
      <table className="tabla compacta">
        <thead><tr><th>Animal</th><th>Fecha</th><th>{p.servidas ? 'Servicio' : 'Trabajo'}</th><th>Resultado</th></tr></thead>
        <tbody>
          {vis.map((f) => (
            <tr key={f.id}>
              <td>{f.animal ? <ChipAnimal a={f.animal} /> : '—'}</td>
              <td>{f.fecha ? fmt(f.fecha) : 'sin fecha'}</td>
              <td>{f.trabajo}</td>
              <td className={'resultado ' + f.clase}>{f.resultado}</td>
            </tr>
          ))}
          {!vis.length && <tr><td colSpan={4} className="muted">Ningún animal de este programa coincide con «{q.trim()}».</td></tr>}
        </tbody>
      </table>
    </>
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
      <div className="tabla-caja" style={{ flex: 'none' }}>
        <table className="tabla compacta">
          <thead><tr><th>Animal</th><th>Raza y categoría</th><th>Según el inventario</th></tr></thead>
          <tbody>
            {vis.map((e) => {
              const a = porId.get(e.animalId);
              return (
                <tr key={e.id}>
                  <td>{a ? <ChipAnimal a={a} /> : '—'}</td>
                  <td>{a ? descripcionAnimal(a) : ''}</td>
                  <td className={falta(e) ? 'resultado falta' : ''}>{e.detalle}</td>
                </tr>
              );
            })}
            {!vis.length && <tr><td colSpan={3} className="muted">{partida.length ? 'Ninguna coincide.' : 'Todas las preñadas tienen su servicio en el Excel.'}</td></tr>}
          </tbody>
        </table>
      </div>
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
              <span className="detalle">servicios, diagnósticos, controles…</span></div>
            <div className="tarjeta dato"><span className="etiqueta">Animales con historia</span><span className="valor">{num(animalesConHistoria)}</span>
              <span className="detalle">de {num(datos.animales.length)}</span></div>
            <div className="tarjeta dato"><span className="etiqueta">Programas</span><span className="valor">{num(h.programas.length)}</span>
              <span className="detalle">IATF, FIV, controles y diagnósticos</span></div>
            <div className="tarjeta dato"><span className="etiqueta">Preñadas sin servicio en el Excel</span><span className="valor">{num(h.puntosDePartida)}</span>
              <span className="detalle">quedan con un punto de partida</span></div>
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
            <table className="tabla compacta" style={{ marginTop: 8 }}>
              <thead><tr><th>Programa</th><th>Fechas</th><th className="num">Animales</th><th className="num">Servidas</th><th className="num">Preñadas</th><th className="num">Vacías</th><th>Columnas</th></tr></thead>
              <tbody>
                {[...h.programas].reverse().map((p) => (
                  <tr key={p.nombre}>
                    <td>
                      <span className="pill">{p.tipo}</span> {p.nombre}
                      {p.enCurso && <span className="pill en-curso">En curso</span>}
                      <div className="suave">{p.enCurso || p.descripcion}</div>
                    </td>
                    <td>{rango(p.desde, p.hasta)}</td>
                    <td className="num">{num(p.animales)}</td>
                    <td className="num">{p.servidas ? num(p.servidas) : '—'}</td>
                    <td className="num">{num(p.prenadas)}</td>
                    <td className="num">{num(p.vacias)}</td>
                    <td className="suave">{p.columnas.join(' · ')}</td>
                  </tr>
                ))}
              </tbody>
            </table>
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
