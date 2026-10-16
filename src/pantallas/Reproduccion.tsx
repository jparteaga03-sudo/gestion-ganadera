// Reproducción: hoja de vida reproductiva de cada animal, trabajos (IATF, FIV, aspiraciones, controles, diagnósticos),
// donantes y aspiraciones, toros con su RGD y las preñadas que no tienen su servicio en el Excel. En la versión 0.3 los
// eventos salen de tu Excel y de la planilla de donantes; desde la 0.4 se agregan con la jornada de trabajo.
import { useMemo, useState } from 'react';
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
import { ChipAnimal, coincideAnimal, puntajeAnimal } from './Identidad.tsx';
import { AYUDA_BUSCAR, Buscador, descripcionAnimal, rango } from './repro/comun.tsx';
import { PestanaDonantes } from './repro/Donantes.tsx';
import { InseminacionAislada } from './repro/InseminacionAislada.tsx';
import { PestanaProgramas } from './repro/Programas.tsx';
import { PestanaToros } from './repro/Toros.tsx';

interface Props {
  datos: Datos;
  ir: (p: Pantalla, alerta?: string) => void;
  recargar: () => Promise<void>;
}

type Pestana = 'hoja' | 'trabajos' | 'donantes' | 'toros' | 'partida';
type Aviso = { ok: boolean; texto: string; ruta?: string };

/** Historial pasado con la versión 0.3.0, que tomaba ASISTENCIA como trabajada y no guardaba los PENDIENTE. */
export const historialViejo = (eventos: EventoRepro[]) =>
  eventos.some((e) => (e.tipo === 'preservicio' || e.tipo === 'protocolo') && e.resultado === 'Vino');

export default function Reproduccion({ datos, ir, recargar }: Props) {
  const [pestana, setPestana] = useState<Pestana>('hoja');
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
  const partida = useMemo(() => datos.eventos.filter((e) => e.tipo === 'punto_partida'), [datos.eventos]);
  const imp = datos.importaciones.find((i) => i.id === datos.info?.ultimaImportacion?.id) ?? datos.importaciones[0] ?? null;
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
            setPestana('hoja');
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

  const nAsp = datos.eventos.filter((e) => e.tipo === 'aspiracion').length;
  const sinRgd = datos.toros.filter((t) => !t.rgd).length;
  return (
    <div className="pagina">
      <div className="fila" style={{ justifyContent: 'space-between', alignItems: 'baseline' }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          <h1>REPRODUCCIÓN</h1>
          <span className="muted">
            {num(datos.eventos.length)} eventos de {num(porAnimal.size)} animales{imp ? `, leídos de tu Excel importado el ${fmt(imp.fecha)}` : ''}.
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
            ASISTENCIA es «vino sin aplicar» y FALTÓ o PENDIENTE es «no asistió», con la asistencia de cada día del protocolo.
          </span>
          <div><button className="boton chico primario" onClick={() => { setAviso(null); setPasar(true); }}>Volver a pasar el historial</button></div>
        </div>
      )}
      <div className="pestanas" role="tablist">
        {([
          ['hoja', 'Hoja de vida'],
          ['trabajos', 'Trabajos'],
          ['donantes', nAsp ? `Donantes y aspiraciones (${num(nAsp)})` : 'Donantes y aspiraciones'],
          ['toros', sinRgd ? `Toros · faltan ${num(sinRgd)} RGD` : 'Toros'],
          ['partida', `Preñadas sin servicio en el Excel (${num(partida.length)})`],
        ] as [Pestana, string][]).map(([p, t]) => (
          <button key={p} role="tab" aria-selected={pestana === p} className={pestana === p ? 'activa' : ''} onClick={() => setPestana(p)}>{t}</button>
        ))}
      </div>
      {pestana === 'hoja' && imp && (
        <PestanaHoja datos={datos} imp={imp} porAnimal={porAnimal} toros={toros} recargar={recargar} avisar={setAviso} />
      )}
      {pestana === 'trabajos' && <PestanaProgramas eventos={datos.eventos} porId={porId} hoy={datos.hoy} toros={toros} />}
      {pestana === 'donantes' && imp && <PestanaDonantes datos={datos} imp={imp} porId={porId} recargar={recargar} avisar={setAviso} />}
      {pestana === 'toros' && <PestanaToros toros={datos.toros} eventos={datos.eventos} recargar={recargar} />}
      {pestana === 'partida' && <PestanaPartida partida={partida} porId={porId} />}
    </div>
  );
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
            <HojaDeVida eventos={porAnimal.get(elegido.id) ?? []} toros={toros} />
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
