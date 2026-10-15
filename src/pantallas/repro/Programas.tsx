// Trabajos de reproducción (IATF, FIV, aspiraciones, controles, diagnósticos): se elige uno en la lista desplegable
// y se ve primero su resumen (lo que se inseminó, transfirió o aspiró, destacado; el refugo y la asistencia de cada
// día) y después la lista de sus animales.
import { useMemo, useState } from 'react';
import type { DiaAsistencia, Refugo, ResumenPrograma } from '../../../packages/reglas/src/historial.ts';
import { REFUGADA, SE_PASO, SIN_APLICAR, esServicio, etiquetaDia, ordenarEventos, resumirProgramas, textoResultado } from '../../../packages/reglas/src/historial.ts';
import { fmt } from '../../../packages/reglas/src/texto.ts';
import * as api from '../../datos/api.ts';
import { excelDelTrabajo, nombreExcel } from '../../datos/exportar.ts';
import type { IndiceToros } from '../../datos/toros.ts';
import type { Animal, EventoRepro } from '../../datos/tipos.ts';
import { num } from '../../util.ts';
import { ChipAnimal, coincideAnimal, conBaja } from '../Identidad.tsx';
import { AYUDA_SE_PASO, Buscador, claseAsis, noSeTrabajo, pct, rango, textoAsistencia } from './comun.tsx';

const TIPOS = ['IATF', 'FIV', 'Aspiración', 'Control', 'Diagnóstico', 'Ecografía', 'Pre-servicio'];
const estadoDe = (p: ResumenPrograma) => (p.enCurso ? 'En curso' : 'Terminado');
/** Cómo se llama lo que se destaca de cada tipo de trabajo. */
const SERVICIO: Record<string, { plural: string; dia: string }> = {
  IATF: { plural: 'Inseminadas', dia: 'Inseminación' },
  FIV: { plural: 'Transferidas', dia: 'Transferencia' },
  Aspiración: { plural: 'Donantes aspiradas', dia: 'Aspiración' },
};

/** Animales del trabajo (sin las que solo vinieron sin aplicar o fueron refugadas). */
const miembros = (eventos: EventoRepro[]) =>
  new Set(eventos.filter((e) => e.resultado !== SIN_APLICAR && e.resultado !== REFUGADA).map((e) => e.animalId));

export function PestanaProgramas({ eventos, porId, hoy, toros }: { eventos: EventoRepro[]; porId: Map<string, Animal>; hoy: string; toros: IndiceToros }) {
  const [tipo, setTipo] = useState('');
  const [sel, setSel] = useState('');
  const programas = useMemo(() => resumirProgramas(eventos.map((e) => ({ ...e, animal: e.animalId })), undefined, hoy).reverse(), [eventos, hoy]);
  const lista = programas.filter((p) => !tipo || p.tipo === tipo);
  const p = lista.find((x) => x.nombre === sel) ?? lista[0];
  const tipos = TIPOS.filter((t) => programas.some((x) => x.tipo === t));
  const suyos = useMemo(() => (p ? eventos.filter((e) => e.programa === p.nombre) : []), [eventos, p]);
  if (!programas.length) return <div className="tarjeta"><p className="muted" style={{ margin: 0 }}>Todavía no hay trabajos de reproducción.</p></div>;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div className="tarjeta selector-trabajo">
        <label className="campo-selector" style={{ flex: '1 1 520px' }}>
          <span>Trabajo</span>
          <select value={p?.nombre ?? ''} onChange={(e) => setSel(e.currentTarget.value)} aria-label="Trabajo">
            {tipos.filter((t) => !tipo || t === tipo).map((t) => (
              <optgroup key={t} label={t}>
                {lista.filter((x) => x.tipo === t).map((x) => (
                  <option key={x.nombre} value={x.nombre}>{x.nombre} — {estadoDe(x)} · {rango(x.desde, x.hasta)}</option>
                ))}
              </optgroup>
            ))}
          </select>
        </label>
        <label className="campo-selector">
          <span>Tipo</span>
          <select value={tipo} onChange={(e) => { setTipo(e.currentTarget.value); setSel(''); }} aria-label="Tipo de trabajo">
            <option value="">Todos ({num(programas.length)})</option>
            {tipos.map((t) => <option key={t} value={t}>{t} ({num(programas.filter((x) => x.tipo === t).length)})</option>)}
          </select>
        </label>
        <span className="suave" style={{ alignSelf: 'flex-end' }}>
          {num(programas.filter((x) => x.enCurso).length)} en curso · {num(programas.filter((x) => !x.enCurso).length)} terminados
        </span>
      </div>
      {p && <Trabajo key={p.nombre} p={p} eventos={suyos} porId={porId} hoy={hoy} toros={toros} />}
      <details className="tarjeta">
        <summary className="muted" style={{ cursor: 'pointer' }}>Comparar todos los trabajos en una tabla</summary>
        <TablaTrabajos programas={lista} eventos={eventos} porId={porId} elegir={(n) => { setSel(n); window.scrollTo({ top: 0, behavior: 'smooth' }); }} />
      </details>
    </div>
  );
}

function TablaTrabajos({ programas, eventos, porId, elegir }: { programas: ResumenPrograma[]; eventos: EventoRepro[]; porId: Map<string, Animal>; elegir: (n: string) => void }) {
  return (
    <div className="tabla-caja" style={{ flex: 'none', marginTop: 10 }}>
      <table className="tabla compacta">
        <thead>
          <tr><th>Trabajo</th><th>Estado</th><th>Fechas</th><th className="num">Animales</th><th className="num">Servicio</th><th className="num">Preñadas</th><th className="num">Vacías</th><th>Refugo</th></tr>
        </thead>
        <tbody>
          {programas.map((p) => {
            const m = [...miembros(eventos.filter((e) => e.programa === p.nombre))];
            const nBaja = m.filter((id) => conBaja(porId.get(id))).length;
            const base = p.servidas || p.prenadas + p.vacias;
            return (
              <tr key={p.nombre} onClick={() => elegir(p.nombre)}>
                <td><span className="pill">{p.tipo}</span> <strong>{p.nombre}</strong></td>
                <td>{p.enCurso ? <span className="pill en-curso">En curso</span> : 'Terminado'}</td>
                <td>{rango(p.desde, p.hasta)}</td>
                <td className="num">{num(p.enCurso ? p.animales - nBaja : p.animales)}{nBaja > 0 && <div className="suave">{p.enCurso ? `+${num(nBaja)} con baja` : `${num(nBaja)} hoy con baja`}</div>}</td>
                <td className="num">{p.servidas ? <strong>{num(p.servidas)}</strong> : '—'}{SERVICIO[p.tipo] && p.servidas > 0 && <div className="suave">{SERVICIO[p.tipo].plural.toLowerCase()}</div>}</td>
                <td className="num">{p.tipo !== 'Aspiración' && base ? <>{num(p.prenadas)} <span className="suave">{pct(p.prenadas, base)}</span></> : '—'}</td>
                <td className="num">{p.tipo !== 'Aspiración' && base ? num(p.vacias) : '—'}</td>
                <td className="refugo-celda">{[p.refugo.dia0 && 'Día 0: ' + textoRefugo(p.refugo.dia0), p.refugo.transferencia && 'Transf.: ' + textoRefugo(p.refugo.transferencia)].filter(Boolean).map((t) => <div key={String(t)}>{t}</div>)}{!p.refugo.dia0 && !p.refugo.transferencia && '—'}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

const textoRefugo = (r: Refugo) => `${pct(r.refugadas, r.vinieron)} (${num(r.refugadas)} de ${num(r.vinieron)})`;

function Trabajo({ p, eventos, porId, hoy, toros }: { p: ResumenPrograma; eventos: EventoRepro[]; porId: Map<string, Animal>; hoy: string; toros: IndiceToros }) {
  const [guardando, setGuardando] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null);
  const nBaja = useMemo(() => [...miembros(eventos)].filter((id) => conBaja(porId.get(id))).length, [eventos, porId]);
  const soloAsistencia = !p.servidas && eventos.length > 0 && eventos.every((e) => e.tipo === 'preservicio' || e.tipo === 'protocolo');
  async function descargar() {
    setGuardando(true);
    setMsg(null);
    try {
      const ruta = await api.guardarExcel(nombreExcel(p, hoy), excelDelTrabajo(p, eventos, porId, hoy, toros));
      setMsg({ ok: true, t: 'Excel guardado: ' + ruta });
    } catch (err) {
      setMsg({ ok: false, t: 'No se pudo guardar el Excel: ' + api.textoError(err) });
    } finally {
      setGuardando(false);
    }
  }
  return (
    <div className="tarjeta" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div className="fila" style={{ alignItems: 'center', justifyContent: 'space-between' }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
          <h2 style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <span className="pill">{p.tipo}</span> {p.nombre}
            {p.enCurso ? <span className="pill en-curso">En curso</span> : <span className="pill">Terminado</span>}
          </h2>
          <span className="muted">{rango(p.desde, p.hasta)}{p.descripcion && p.descripcion !== p.nombre ? ' · ' + p.descripcion : ''}</span>
        </div>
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
      <ResumenArriba p={p} eventos={eventos} toros={toros} />
      {p.asistencia.length > 0 && <TablaAsistencia p={p} />}
      {soloAsistencia ? <AsistenciaPorAnimal p={p} eventos={eventos} porId={porId} /> : <ResultadosPrograma p={p} eventos={eventos} porId={porId} toros={toros} />}
    </div>
  );
}

/** Lo que se inseminó, transfirió o aspiró, destacado y con detalle; al lado, el refugo y el resultado. */
function ResumenArriba({ p, eventos, toros }: { p: ResumenPrograma; eventos: EventoRepro[]; toros: IndiceToros }) {
  const sv = SERVICIO[p.tipo];
  const base = p.servidas || p.prenadas + p.vacias;
  const dia0 = p.asistencia.find((d) => d.etiqueta === 'Día 0');
  const fechasServicio = [...new Set(eventos.filter(esServicio).map((e) => e.fecha).filter(Boolean) as string[])].sort();
  const empresa = [...new Set(eventos.map((e) => e.empresa).filter(Boolean))].join(', ');
  return (
    <div className="resumen-trabajo">
      {sv && (
        <div className="tarjeta-servicio">
          <span className="etiqueta">{sv.plural}{fechasServicio.length ? ' · ' + fechasServicio.map(fmt).join(', ') : ''}</span>
          {p.servidas ? <span className="valor-grande">{num(p.servidas)}</span> : <span className="valor-grande pendiente">Todavía no</span>}
          <div className="detalle-servicio">
            {p.tipo !== 'Aspiración' && dia0 && p.servidas > 0 && <div>de {num(dia0.trabajadas)} que entraron al Día 0 ({fmt(dia0.fecha)})</div>}
            {p.tipo === 'Aspiración' && p.ovocitos && (
              <>
                <div><strong>{num(p.ovocitos.aspirados)}</strong> ovocitos aspirados · <strong>{num(p.ovocitos.viables)}</strong> viables ({pct(p.ovocitos.viables, p.ovocitos.aspirados)})</div>
                <div>Promedio por donante: {num(p.servidas ? p.ovocitos.aspirados / p.servidas : 0, 1)} aspirados · {num(p.servidas ? p.ovocitos.viables / p.servidas : 0, 1)} viables</div>
              </>
            )}
            {p.tipo !== 'Aspiración' && base > 0 && (
              <div>
                Preñadas <strong>{num(p.prenadas)}</strong> ({pct(p.prenadas, base)}) · vacías {num(p.vacias)}
                {p.sinDiagnostico ? ` · sin diagnóstico ${num(p.sinDiagnostico)}` : ''}
              </div>
            )}
            {p.porToro.length > 0 && (
              <div className="por-toro">
                {p.porToro.map((t) => (
                  <span key={t.nombre}>{t.nombre === 'sin anotar' ? 'Toro sin anotar' : toros.texto(t.nombre)}: <strong>{num(t.servidas)}</strong>{t.prenadas ? ` · ${num(t.prenadas)} preñadas (${pct(t.prenadas, t.servidas)})` : ''}</span>
                ))}
              </div>
            )}
            {p.porDonante.length > 0 && (
              <details>
                <summary>Por donante ({num(p.porDonante.length)})</summary>
                <div className="por-toro">
                  {p.porDonante.map((d) => <span key={d.nombre}>{d.nombre}: {num(d.servidas)}{d.prenadas ? ` · ${num(d.prenadas)} preñadas` : ''}</span>)}
                </div>
              </details>
            )}
            {p.sexos.hembra + p.sexos.macho > 0 && <div>Fetos: {num(p.sexos.hembra)} hembras · {num(p.sexos.macho)} machos</div>}
            {empresa && <div>Empresa: {empresa}</div>}
          </div>
        </div>
      )}
      {!sv && base > 0 && (
        <div className="tarjeta-servicio neutra">
          <span className="etiqueta">Diagnosticadas</span>
          <span className="valor-grande">{num(base)}</span>
          <div className="detalle-servicio"><div>Preñadas <strong>{num(p.prenadas)}</strong> ({pct(p.prenadas, base)}) · vacías {num(p.vacias)}</div></div>
        </div>
      )}
      {([['Refugo en el Día 0', p.refugo.dia0], ['Refugo en la transferencia', p.refugo.transferencia]] as [string, Refugo | null][])
        .filter((x): x is [string, Refugo] => !!x[1])
        .map(([t, r]) => (
          <div key={t} className="tarjeta dato refugo">
            <span className="etiqueta">{t}{r.fecha ? ' · ' + fmt(r.fecha) : ''}</span>
            <span className="valor">{pct(r.refugadas, r.vinieron)}</span>
            <span className="detalle">{num(r.refugadas)} {r.refugadas === 1 ? 'refugada' : 'refugadas'} de {num(r.vinieron)} que vinieron</span>
          </div>
        ))}
    </div>
  );
}

function TablaAsistencia({ p }: { p: ResumenPrograma }) {
  const dias = p.asistencia;
  const hay = (k: keyof DiaAsistencia) => dias.some((d) => Number(d[k]) > 0);
  const n = (x: number) => (x ? num(x) : '—');
  const sv = SERVICIO[p.tipo];
  return (
    <div>
      <h3 className="titulo-seccion">Asistencia día por día</h3>
      <table className="tabla compacta" style={{ maxWidth: 900 }}>
        <thead>
          <tr>
            <th>Día</th><th>Fecha</th><th className="num">Trabajadas ✔</th>
            {hay('sinAplicar') && <th className="num" title="ASISTENCIA: vino, pero no aplicaba al trabajo (en el Día 0 y en la transferencia es refugo)">Vinieron sin aplicar</th>}
            {hay('refugadas') && <th className="num">Refugadas</th>}
            {hay('noAsistieron') && <th className="num" title="FALTÓ o PENDIENTE en tu Excel">No asistieron</th>}
            {hay('sePaso') && <th className="num" title={AYUDA_SE_PASO}>Se pasó</th>}
          </tr>
        </thead>
        <tbody>
          {dias.map((d) => {
            const esSv = !!sv && d.etiqueta === sv.dia;
            return (
              <tr key={`${d.fecha}|${d.etiqueta}`} className={esSv ? 'fila-servicio' : ''}>
                <td>{esSv ? <strong>{d.etiqueta}</strong> : d.etiqueta}</td><td>{d.fecha ? fmt(d.fecha) : 'sin fecha'}</td>
                <td className="num">{esSv ? <strong>{n(d.trabajadas)} {sv.plural.toLowerCase()}</strong> : n(d.trabajadas)}</td>
                {hay('sinAplicar') && <td className="num">{n(d.sinAplicar)}</td>}
                {hay('refugadas') && <td className="num">{n(d.refugadas)}</td>}
                {hay('noAsistieron') && <td className="num">{n(d.noAsistieron)}</td>}
                {hay('sePaso') && <td className="num">{n(d.sePaso)}</td>}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

/** Trabajo sin servicios todavía (pre-servicios, protocolo): una fila por animal y una columna por día. */
function AsistenciaPorAnimal({ p, eventos, porId }: { p: ResumenPrograma; eventos: EventoRepro[]; porId: Map<string, Animal> }) {
  const [q, setQ] = useState('');
  const [ver, setVer] = useState<'todas' | 'novino' | 'sinaplicar'>('todas');
  const clave = (d: { fecha: string | null; etiqueta: string }) => `${d.fecha ?? ''}|${d.etiqueta}`;
  const filas = useMemo(() => {
    const m = new Map<string, Map<string, string>>();
    for (const e of eventos) {
      if (!m.has(e.animalId)) m.set(e.animalId, new Map());
      m.get(e.animalId)!.set(clave({ fecha: e.fecha, etiqueta: etiquetaDia(e) }), e.resultado);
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
        <div style={{ flex: '1 1 300px', maxWidth: 460 }}><Buscador q={q} setQ={setQ} /></div>
        <select value={ver} onChange={(e) => setVer(e.currentTarget.value as typeof ver)} aria-label="Mostrar" style={{ maxWidth: 'none' }}>
          <option value="todas">Todas ({num(filas.length)})</option>
          <option value="novino">No se trabajaron algún día: no asistió o se pasó ({num(nNoVino)})</option>
          {p.sinAplicar > 0 && <option value="sinaplicar">Solo vinieron sin aplicar o refugadas ({num(p.sinAplicar)})</option>}
        </select>
      </div>
      <table className="tabla compacta">
        <thead><tr><th>Animal</th>{p.asistencia.map((d) => <th key={clave(d)}>{d.etiqueta}{d.fecha ? ' · ' + fmt(d.fecha) : ''}</th>)}</tr></thead>
        <tbody>
          {vis.map((f) => (
            <tr key={f.id}>
              <td>{f.animal ? <ChipAnimal a={f.animal} /> : '—'}</td>
              {p.asistencia.map((d) => {
                const r = f.dias.get(clave(d)) ?? '';
                return <td key={clave(d)} className={'resultado ' + claseAsis(r)} title={r === SE_PASO ? AYUDA_SE_PASO : undefined}>{textoAsistencia(r)}</td>;
              })}
            </tr>
          ))}
          {!vis.length && <tr><td colSpan={p.asistencia.length + 1} className="muted">Ningún animal coincide.</td></tr>}
        </tbody>
      </table>
    </>
  );
}

interface FilaResultado {
  id: string;
  animal: Animal | undefined;
  fecha: string | null;
  trabajo: string;
  resultado: string;
  clase: string;
}

function ResultadosPrograma({ p, eventos, porId, toros }: { p: ResumenPrograma; eventos: EventoRepro[]; porId: Map<string, Animal>; toros: IndiceToros }) {
  const [q, setQ] = useState('');
  const filas = useMemo((): FilaResultado[] => {
    const servs = eventos.filter(esServicio);
    const diagDe = new Map(eventos.filter((e) => e.vieneDe).map((e) => [e.vieneDe!, e]));
    const clase = (r: string) => (r.startsWith('Preñada') ? 'ok' : r === 'Vacía' ? 'mal' : '');
    if (servs.length) {
      return ordenarEventos(servs).map((sv) => {
        if (sv.tipo === 'aspiracion') {
          const a = Number(sv.datos.aspirados ?? 0), v = Number(sv.datos.viables ?? 0);
          return {
            id: sv.id, animal: porId.get(sv.animalId), fecha: sv.fecha, trabajo: a || v ? `${num(a)} ovocitos aspirados · ${num(v)} viables` : 'sin ovocitos anotados',
            resultado: a ? pct(v, a) + ' viables' : '—', clase: '',
          };
        }
        const d = diagDe.get(sv.id);
        const trabajo = sv.tipo === 'transferencia'
          ? [sv.donante && `donante ${sv.donante}`, sv.toro && `toro ${toros.texto(sv.toro)}`].filter(Boolean).join(' × ') || 'acasalamiento sin anotar'
          : sv.toro ? `toro ${toros.texto(sv.toro)}` : 'toro sin anotar';
        const resultado = d ? d.resultado + (d.sexoFeto ? ` · ${d.sexoFeto.toLowerCase()}` : '') : 'Sin diagnóstico';
        return { id: sv.id, animal: porId.get(sv.animalId), fecha: sv.fecha, trabajo, resultado, clase: d ? clase(d.resultado) : '' };
      });
    }
    return ordenarEventos(eventos).map((e) => ({
      id: e.id, animal: porId.get(e.animalId), fecha: e.fecha, trabajo: e.titulo, resultado: textoResultado(e.resultado),
      clase: clase(e.resultado) || claseAsis(e.resultado),
    }));
  }, [eventos, porId, toros]);
  const vis = q.trim() ? filas.filter((f) => f.animal && coincideAnimal(f.animal, q)) : filas;
  const tituloTrabajo = p.tipo === 'Aspiración' ? 'Ovocitos' : p.servidas ? 'Servicio' : 'Trabajo';
  return (
    <>
      <div className="fila" style={{ alignItems: 'center' }}>
        <h3 className="titulo-seccion" style={{ margin: 0 }}>Animales ({num(filas.length)})</h3>
        <div style={{ flex: '1 1 300px', maxWidth: 460 }}><Buscador q={q} setQ={setQ} /></div>
      </div>
      <table className="tabla compacta">
        <thead><tr><th>Animal</th><th>Fecha</th><th>{tituloTrabajo}</th><th>Resultado</th></tr></thead>
        <tbody>
          {vis.map((f) => (
            <tr key={f.id}>
              <td>{f.animal ? <ChipAnimal a={f.animal} /> : '—'}</td>
              <td>{f.fecha ? fmt(f.fecha) : 'sin fecha'}</td>
              <td>{f.trabajo}</td>
              <td className={'resultado ' + f.clase}>{f.resultado}</td>
            </tr>
          ))}
          {!vis.length && <tr><td colSpan={4} className="muted">Ningún animal de este trabajo coincide con «{q.trim()}».</td></tr>}
        </tbody>
      </table>
    </>
  );
}
