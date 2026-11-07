// Trabajos de reproducción (IATF, FIV, aspiraciones, controles, diagnósticos): se elige uno en la lista desplegable
// y se ve primero su resumen (lo que se inseminó, transfirió o aspiró, destacado; el refugo y la asistencia de cada
// día) y después la lista de sus animales.
import { ComparacionTrabajo, useDiasProtocolo } from '../jornada/Protocolo.tsx';
import { semenDelServicio } from '../../../packages/reglas/src/toroAsignado.ts';
import { AnalisisProtocolo } from './AnalisisProtocolo.tsx';
import { tecnicoDe } from '../../../packages/reglas/src/analisisProtocolo.ts';
import { textoCuenta, tieneBaja } from '../../componentes/marcaBaja.ts';
import { useMemo, useState } from 'react';
import type { DiaAsistencia, Refugo, ResumenPrograma } from '../../../packages/reglas/src/historial.ts';
import { REFUGADA, SE_PASO, SIN_APLICAR, esServicio, etiquetaDia, ordenarEventos, resumirProgramas, textoResultado } from '../../../packages/reglas/src/historial.ts';
import { fmt, frases, mayusculaInicial } from '../../../packages/reglas/src/texto.ts';
import * as api from '../../datos/api.ts';
import { excelDelTrabajo, nombreExcel } from '../../datos/exportar.ts';
import type { IndiceToros } from '../../datos/toros.ts';
import type { Animal, EventoRepro } from '../../datos/tipos.ts';
import { num } from '../../util.ts';
import TablaDatos from '../../componentes/TablaDatos.tsx';
import { ChipAnimal, coincideAnimal, conBaja, textoAnimal } from '../Identidad.tsx';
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
                  <option key={x.nombre} value={x.nombre}>{frases(x.nombre)} — {estadoDe(x)} · {rango(x.desde, x.hasta)}</option>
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
  const filas = useMemo(() => programas.map((p) => {
    const m = [...miembros(eventos.filter((e) => e.programa === p.nombre))];
    return { p, nBaja: m.filter((id) => conBaja(porId.get(id))).length, base: p.servidas || p.prenadas + p.vacias };
  }), [programas, eventos, porId]);
  type F = (typeof filas)[number];
  const refugoTxt = (p: ResumenPrograma) => [p.refugo.dia0 && 'Día 0: ' + textoRefugo(p.refugo.dia0), p.refugo.transferencia && 'Transf.: ' + textoRefugo(p.refugo.transferencia)].filter(Boolean) as string[];
  return (
    <div style={{ marginTop: 10 }}>
      <TablaDatos<F>
        filas={filas} clave={(f) => f.p.nombre} alFila={(f) => elegir(f.p.nombre)}
        columnas={[
          { titulo: 'Trabajo', valor: (f) => f.p.nombre, celda: (f) => <><span className="pill">{f.p.tipo}</span> <strong>{frases(f.p.nombre)}</strong></> },
          { titulo: 'Tipo', valor: (f) => f.p.tipo },
          { titulo: 'Estado', valor: (f) => estadoDe(f.p), celda: (f) => (f.p.enCurso ? <span className="pill en-curso">En curso</span> : 'Terminado') },
          { titulo: 'Fechas', valor: (f) => f.p.desde ?? '', celda: (f) => rango(f.p.desde, f.p.hasta) },
          {
            titulo: 'Animales', num: true, valor: (f) => (f.p.enCurso ? f.p.animales - f.nBaja : f.p.animales),
            celda: (f) => <>{num(f.p.enCurso ? f.p.animales - f.nBaja : f.p.animales)}{f.nBaja > 0 && <div className="suave">{f.p.enCurso ? `+${num(f.nBaja)} con baja` : `${num(f.nBaja)} hoy con baja`}</div>}</>,
          },
          {
            titulo: 'Servicio', num: true, valor: (f) => f.p.servidas || null,
            celda: (f) => <>{f.p.servidas ? <strong>{num(f.p.servidas)}</strong> : '—'}{SERVICIO[f.p.tipo] && f.p.servidas > 0 && <div className="suave">{SERVICIO[f.p.tipo].plural.toLowerCase()}</div>}</>,
          },
          {
            titulo: 'Preñadas', num: true, valor: (f) => (f.p.tipo !== 'Aspiración' && f.base ? f.p.prenadas : null),
            celda: (f) => (f.p.tipo !== 'Aspiración' && f.base ? <>{num(f.p.prenadas)} <span className="suave">{pct(f.p.prenadas, f.base)}</span></> : '—'),
          },
          { titulo: 'Vacías', num: true, valor: (f) => (f.p.tipo !== 'Aspiración' && f.base ? f.p.vacias : null), celda: (f) => (f.p.tipo !== 'Aspiración' && f.base ? num(f.p.vacias) : '—') },
          {
            titulo: 'Refugo', valor: (f) => refugoTxt(f.p).join(' · '), clase: () => 'refugo-celda',
            celda: (f) => <>{refugoTxt(f.p).map((t) => <div key={t}>{t}</div>)}{!refugoTxt(f.p).length && '—'}</>,
          },
        ]}
      />
    </div>
  );
}

const textoRefugo = (r: Refugo) => `${pct(r.refugadas, r.vinieron)} (${num(r.refugadas)} de ${num(r.vinieron)})`;

export function Trabajo({ p, eventos, porId, hoy, toros }: { p: ResumenPrograma; eventos: EventoRepro[]; porId: Map<string, Animal>; hoy: string; toros: IndiceToros }) {
  const [guardando, setGuardando] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null);
  const nBaja = useMemo(() => [...miembros(eventos)].filter((id) => conBaja(porId.get(id))).length, [eventos, porId]);
  const soloAsistencia = !p.servidas && eventos.length > 0 && eventos.every((e) => e.tipo === 'preservicio' || e.tipo === 'protocolo');
  const esProtocolo = (p.tipo === 'IATF' || p.tipo === 'FIV') && p.asistencia.some((d) => d.etiqueta === 'Día 0');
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
            <span className="pill">{p.tipo}</span> {frases(p.nombre)}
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
      <ResumenArriba p={p} eventos={eventos} toros={toros} sinRefugo={esProtocolo} />
      {esProtocolo
        ? <>
          {/* v0.9.15: en REPRODUCCIÓN solo lo trabajado; asistencias, refugo y descartes quedan en la campaña y el Avance */}
          <ComparacionTrabajo programa={p.nombre} tipo={p.tipo as 'IATF' | 'FIV'} eventos={eventos} porId={porId} hoy={hoy} />
          <AnalisisDelTrabajo programa={p.nombre} tipo={p.tipo as 'IATF' | 'FIV'} eventos={eventos} porId={porId} hoy={hoy} />
        </>
        : <>
          {p.asistencia.length > 0 && <TablaAsistencia p={p} />}
          {soloAsistencia ? <AsistenciaPorAnimal p={p} eventos={eventos} porId={porId} /> : <ResultadosPrograma p={p} eventos={eventos} porId={porId} toros={toros} />}
        </>}
    </div>
  );
}

/** Quién inseminó, transfirió o aspiró (v0.9.17): lo anotado en la manga; en una aspiración también la empresa. */
export function quienHizo(e: EventoRepro): string {
  const t = String(e.datos?.tecnico ?? '').trim() || tecnicoDe(e.detalle);
  return e.tipo === 'aspiracion' ? [t, e.empresa ? mayusculaInicial(e.empresa.toLowerCase()) : ''].filter(Boolean).join(' · ') : t;
}
const ROTULO_QUIEN: Record<string, string> = { inseminacion: 'Inseminador', transferencia: 'Quién transfirió', aspiracion: 'Quién aspiró' };

/** Lo que se inseminó, transfirió o aspiró, destacado y con detalle; al lado, el refugo y el resultado. */
function ResumenArriba({ p, eventos, toros, sinRefugo = false }: { p: ResumenPrograma; eventos: EventoRepro[]; toros: IndiceToros; sinRefugo?: boolean }) {
  const sv = SERVICIO[p.tipo];
  const base = p.servidas || p.prenadas + p.vacias;
  const dias0 = p.asistencia.filter((d) => d.etiqueta === 'Día 0');
  const dia0 = dias0.length ? { trabajadas: dias0.reduce((n, d) => n + d.trabajadas, 0), fecha: dias0[0].fecha } : null;
  const fechasServicio = [...new Set(eventos.filter(esServicio).map((e) => e.fecha).filter(Boolean) as string[])].sort();
  const empresa = [...new Set(eventos.map((e) => e.empresa).filter(Boolean))].join(', ');
  // por inseminador / técnico: cuántas hizo cada uno y cuántas preñó
  const porQuien = useMemo(() => {
    const diag = new Map(eventos.filter((e) => e.vieneDe).map((e) => [e.vieneDe!, e]));
    const m = new Map<string, { n: number; p: number; d: number }>();
    for (const e of eventos.filter(esServicio)) {
      const q = String(e.datos?.tecnico ?? '').trim() || tecnicoDe(e.detalle);
      if (!q) continue;
      const x = m.get(q) ?? { n: 0, p: 0, d: 0 };
      x.n++;
      const dg = diag.get(e.id);
      if (dg && (dg.resultado.startsWith('Preñada') || dg.resultado === 'Vacía')) { x.d++; if (dg.resultado.startsWith('Preñada')) x.p++; }
      m.set(q, x);
    }
    return [...m.entries()].sort((a, b) => b[1].n - a[1].n);
  }, [eventos]);
  // por tipo de semen (06/11/2026): cuántas con convencional y con sexado, y cuántas preñaron
  const porSemen = useMemo(() => {
    const diag = new Map(eventos.filter((e) => e.vieneDe).map((e) => [e.vieneDe!, e]));
    const m = new Map<string, { n: number; p: number; d: number }>();
    for (const e of eventos.filter((x) => x.tipo === 'inseminacion')) {
      const s = semenDelServicio(e);
      if (!s) continue;
      const x = m.get(s) ?? { n: 0, p: 0, d: 0 };
      x.n++;
      const dg = diag.get(e.id);
      if (dg && (dg.resultado.startsWith('Preñada') || dg.resultado === 'Vacía')) { x.d++; if (dg.resultado.startsWith('Preñada')) x.p++; }
      m.set(s, x);
    }
    return [...m.entries()].sort((a, b) => b[1].n - a[1].n);
  }, [eventos]);
  const rotQuien = ROTULO_QUIEN[eventos.find(esServicio)?.tipo ?? ''] ?? 'Quién lo hizo';
  return (
    <div className="resumen-trabajo">
      {sv && (
        <div className="tarjeta-servicio">
          <span className="etiqueta">{sv.plural}{fechasServicio.length ? ' · ' + fechasServicio.map(fmt).join(', ') : ''}</span>
          {p.servidas ? <span className="valor-grande">{num(p.servidas)}</span> : <span className="valor-grande pendiente">Todavía no</span>}
          <div className="detalle-servicio">
            {p.tipo !== 'Aspiración' && dia0 && p.servidas > 0 && <div>De {num(dia0.trabajadas)} que entraron al Día 0 ({dias0.map((d) => fmt(d.fecha)).join(', ')})</div>}
            {p.tipo === 'Aspiración' && p.ovocitos && (
              <>
                <div><strong>{num(p.ovocitos.aspirados)}</strong> ovocitos aspirados · <strong>{num(p.ovocitos.viables)}</strong> viables ({pct(p.ovocitos.viables, p.ovocitos.aspirados)})</div>
                <div>Promedio por donante: {num(p.servidas ? p.ovocitos.aspirados / p.servidas : 0, 1)} aspirados · {num(p.servidas ? p.ovocitos.viables / p.servidas : 0, 1)} viables</div>
              </>
            )}
            {p.tipo !== 'Aspiración' && base > 0 && (
              <div>
                Preñadas <strong>{num(p.prenadas)}</strong> ({pct(p.prenadas, base)}) · Vacías {num(p.vacias)}
                {p.sinDiagnostico ? ` · Sin diagnóstico ${num(p.sinDiagnostico)}` : ''}
              </div>
            )}
            {p.porToro.length > 0 && (
              <div className="por-toro">
                {p.porToro.map((t) => (
                  <span key={t.nombre}>{t.nombre === 'sin anotar' ? 'Toro sin anotar' : toros.texto(t.nombre)}: <strong>{num(t.servidas)}</strong>{t.prenadas ? ` · ${num(t.prenadas)} preñadas (${pct(t.prenadas, t.servidas)})` : ''}</span>
                ))}
              </div>
            )}
            {porSemen.length > 0 && (
              <div className="por-toro">
                {porSemen.map(([s, x]) => <span key={s}>Semen {s.toLowerCase()}: <strong>{num(x.n)}</strong>{x.d ? ` · ${num(x.p)} preñadas (${pct(x.p, x.d)})` : ''}</span>)}
              </div>
            )}
            {p.porDonante.length > 0 && (
              <details>
                <summary>Por donante ({num(p.porDonante.length)})</summary>
                <div className="por-toro">
                  {p.porDonante.map((d) => <span key={d.nombre}>{mayusculaInicial(d.nombre)}: {num(d.servidas)}{d.prenadas ? ` · ${num(d.prenadas)} preñadas` : ''}</span>)}
                </div>
              </details>
            )}
            {p.sexos.hembra + p.sexos.macho > 0 && <div>Fetos: {num(p.sexos.hembra)} hembras · {num(p.sexos.macho)} machos</div>}
            {porQuien.length > 0 && (
              <div className="por-toro">
                {porQuien.map(([q, x]) => <span key={q}>{rotQuien}: {q} · <strong>{num(x.n)}</strong>{x.d ? ` · ${num(x.p)} preñadas (${pct(x.p, x.d)})` : ''}</span>)}
              </div>
            )}
            {empresa && <div>Empresa: {empresa}</div>}
          </div>
        </div>
      )}
      {!sv && base > 0 && (
        <div className="tarjeta-servicio neutra">
          <span className="etiqueta">Diagnosticadas</span>
          <span className="valor-grande">{num(base)}</span>
          <div className="detalle-servicio"><div>Preñadas <strong>{num(p.prenadas)}</strong> ({pct(p.prenadas, base)}) · Vacías {num(p.vacias)}</div></div>
        </div>
      )}
      {([['Refugo en el Día 0', p.refugo.dia0], ['Refugo en la transferencia', p.refugo.transferencia]] as [string, Refugo | null][])
        .filter((x): x is [string, Refugo] => !!x[1] && !sinRefugo)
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
      <div style={{ maxWidth: 900 }}>
        <TablaDatos<DiaAsistencia>
          filas={dias} clave={(d) => `${d.fecha}|${d.etiqueta}`} sinCuenta alto="min(50vh, 520px)"
          filaClase={(d) => (sv && d.etiqueta === sv.dia ? 'fila-servicio' : '')}
          columnas={[
            { titulo: 'Día', valor: (d) => d.etiqueta, celda: (d) => (sv && d.etiqueta === sv.dia ? <strong>{d.etiqueta}</strong> : d.etiqueta) },
            { titulo: 'Fecha', valor: (d) => d.fecha ?? '', celda: (d) => (d.fecha ? fmt(d.fecha) : 'sin fecha') },
            { titulo: 'Trabajadas ✔', num: true, valor: (d) => d.trabajadas || null, celda: (d) => (sv && d.etiqueta === sv.dia ? <strong>{n(d.trabajadas)} {sv.plural.toLowerCase()}</strong> : n(d.trabajadas)) },
            ...(hay('sinAplicar') ? [{ titulo: 'Vinieron sin aplicar', num: true, valor: (d: DiaAsistencia) => d.sinAplicar || null, celda: (d: DiaAsistencia) => n(d.sinAplicar) }] : []),
            ...(hay('refugadas') ? [{ titulo: 'Refugadas', num: true, valor: (d: DiaAsistencia) => d.refugadas || null, celda: (d: DiaAsistencia) => n(d.refugadas) }] : []),
            ...(hay('noAsistieron') ? [{ titulo: 'No asistieron', num: true, valor: (d: DiaAsistencia) => d.noAsistieron || null, celda: (d: DiaAsistencia) => n(d.noAsistieron) }] : []),
            ...(hay('sePaso') ? [{ titulo: 'Se pasó', num: true, valor: (d: DiaAsistencia) => d.sePaso || null, celda: (d: DiaAsistencia) => <span title={AYUDA_SE_PASO}>{n(d.sePaso)}</span> }] : []),
          ]}
        />
      </div>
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
  const nBajaAplic = filas.filter((f) => tieneBaja(f.animal) && ![...f.dias.values()].every((x) => x === SIN_APLICAR || x === REFUGADA)).length;
  return (
    <>
      <div className="fila" style={{ alignItems: 'center' }}>
        <h3 className="titulo-seccion" style={{ margin: 0 }}>Animales ({num(p.animales - nBajaAplic)}{nBajaAplic ? ` sin contar ${num(nBajaAplic)} con baja` : ''}{p.sinAplicar ? ` + ${num(p.sinAplicar)} que solo vinieron sin aplicar o refugadas` : ''})</h3>
        <div style={{ flex: '1 1 300px', maxWidth: 460 }}><Buscador q={q} setQ={setQ} /></div>
        <select value={ver} onChange={(e) => setVer(e.currentTarget.value as typeof ver)} aria-label="Mostrar" style={{ maxWidth: 'none' }}>
          <option value="todas">Todas ({num(filas.length)})</option>
          <option value="novino">No se trabajaron algún día: no asistió o se pasó ({num(nNoVino)})</option>
          {p.sinAplicar > 0 && <option value="sinaplicar">Solo vinieron sin aplicar o refugadas ({num(p.sinAplicar)})</option>}
        </select>
      </div>
      <TablaDatos<(typeof vis)[number]>
        filas={vis} clave={(f) => f.id} vacio="Ningún animal coincide." animal={(f) => f.animal}
        columnas={[
          { titulo: 'Animal', valor: (f) => (f.animal ? textoAnimal(f.animal) : ''), celda: (f) => (f.animal ? <ChipAnimal a={f.animal} /> : '—') },
          ...p.asistencia.map((d) => ({
            titulo: `${d.etiqueta}${d.fecha ? ' · ' + fmt(d.fecha) : ''}`,
            valor: (f: (typeof vis)[number]) => textoAsistencia(f.dias.get(clave(d)) ?? ''),
            celda: (f: (typeof vis)[number]) => { const r = f.dias.get(clave(d)) ?? ''; return <span title={r === SE_PASO ? AYUDA_SE_PASO : undefined}>{textoAsistencia(r)}</span>; },
            clase: (f: (typeof vis)[number]) => 'resultado ' + claseAsis(f.dias.get(clave(d)) ?? ''),
          })),
        ]}
      />
    </>
  );
}

interface FilaResultado {
  id: string;
  quien: string;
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
            id: sv.id, quien: quienHizo(sv), animal: porId.get(sv.animalId), fecha: sv.fecha, trabajo: a || v ? `${num(a)} ovocitos aspirados · ${num(v)} viables` : 'sin ovocitos anotados',
            resultado: a ? pct(v, a) + ' viables' : '—', clase: '',
          };
        }
        const d = diagDe.get(sv.id);
        const trabajo = sv.tipo === 'transferencia'
          ? [sv.donante && `Donante ${sv.donante}`, sv.toro && `toro ${toros.texto(sv.toro)}`].filter(Boolean).join(' × ').replace(/^toro/, 'Toro') || 'Acasalamiento sin anotar'
          : (sv.toro ? `Toro ${toros.texto(sv.toro)}` : 'Toro sin anotar') + (semenDelServicio(sv) ? ` · Semen ${semenDelServicio(sv).toLowerCase()}` : '');
        const resultado = d ? d.resultado + (d.sexoFeto ? ` · ${mayusculaInicial(d.sexoFeto.toLowerCase())}` : '') : 'Sin diagnóstico';
        return { id: sv.id, quien: quienHizo(sv), animal: porId.get(sv.animalId), fecha: sv.fecha, trabajo, resultado, clase: d ? clase(d.resultado) : '' };
      });
    }
    return ordenarEventos(eventos).map((e) => ({
      id: e.id, quien: '', animal: porId.get(e.animalId), fecha: e.fecha, trabajo: e.titulo, resultado: textoResultado(e.resultado),
      clase: clase(e.resultado) || claseAsis(e.resultado),
    }));
  }, [eventos, porId, toros]);
  const vis = q.trim() ? filas.filter((f) => f.animal && coincideAnimal(f.animal, q)) : filas;
  const tituloTrabajo = p.tipo === 'Aspiración' ? 'Ovocitos' : p.servidas ? 'Servicio' : 'Trabajo';
  return (
    <>
      <div className="fila" style={{ alignItems: 'center' }}>
        <h3 className="titulo-seccion" style={{ margin: 0 }}>Animales ({textoCuenta(filas, (f) => f.animal)})</h3>
        <div style={{ flex: '1 1 300px', maxWidth: 460 }}><Buscador q={q} setQ={setQ} /></div>
      </div>
      <TablaDatos<FilaResultado>
        filas={vis} clave={(f) => f.id} vacio={`Ningún animal de este trabajo coincide con «${q.trim()}».`} animal={(f) => f.animal}
        columnas={[
          { titulo: 'Animal', valor: (f) => (f.animal ? textoAnimal(f.animal) : ''), celda: (f) => (f.animal ? <ChipAnimal a={f.animal} /> : '—') },
          { titulo: 'Fecha', valor: (f) => f.fecha ?? '', celda: (f) => (f.fecha ? fmt(f.fecha) : 'sin fecha') },
          { titulo: tituloTrabajo, valor: (f) => f.trabajo },
          ...(filas.some((f) => f.quien) || p.tipo === 'Aspiración' ? [{ titulo: p.tipo === 'Aspiración' ? 'Quién aspiró' : ROTULO_QUIEN[eventos.find(esServicio)?.tipo ?? ''] ?? 'Quién lo hizo', valor: (f: FilaResultado) => f.quien, celda: (f: FilaResultado) => f.quien || <span className="suave">Sin anotar</span> }] : []),
          { titulo: 'Resultado', valor: (f) => f.resultado, clase: (f) => 'resultado ' + f.clase },
        ]}
      />
    </>
  );
}

/** El análisis de un protocolo con sus días (el plan de la campaña o lo que dice el Excel). */
function AnalisisDelTrabajo({ programa, tipo, eventos, porId, hoy }: { programa: string; tipo: 'IATF' | 'FIV'; eventos: EventoRepro[]; porId: Map<string, Animal>; hoy: string }) {
  const dias = useDiasProtocolo(programa, tipo, eventos);
  return <AnalisisProtocolo programa={programa} dias={dias} eventos={eventos} porId={porId} hoy={hoy} />;
}
