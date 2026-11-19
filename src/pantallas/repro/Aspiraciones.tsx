// REPRODUCCIÓN › Aspiraciones (rehecho el 19/11/2026, pedido del dueño): «¿cuántas donantes Nelore llevan 4 aspiraciones?»
// (lo recomendado es aspirar como máximo 4 veces seguidas y después servirla para preñarla) y ver cada fecha de aspiración
// con su raza, la empresa que aspiró y la producción de cada donante.
// Arriba, los ovocitos por anotar de la manga (OvocitosManga: se cierra sola al guardarlos todos). Debajo, filtros (raza,
// fechas, empresa) y dos vistas: «Aspiraciones por fecha» (cada sesión → sus donantes) y «Donantes» (aspiraciones seguidas
// sin servir, producción en el período).
import { useMemo, useState } from 'react';
import type { AspiracionDonante, DonanteAspirada, SesionAspiracion } from '../../../packages/reglas/src/aspiracion.ts';
import { MAX_ASPIRACIONES_SEGUIDAS, distribucionSeguidas, donantesAspiradas, numeroEnSerie, sesionesAspiracion } from '../../../packages/reglas/src/aspiracion.ts';
import { tecnicoDe } from '../../../packages/reglas/src/analisisProtocolo.ts';
import { esAspiracion, trabajosDe } from '../../../packages/reglas/src/tipoTrabajo.ts';
import { fmt, mayusculaInicial, toDate } from '../../../packages/reglas/src/texto.ts';
import type { Datos } from '../../App.tsx';
import * as api from '../../datos/api.ts';
import { infoAnimales } from '../../datos/infoAnimal.ts';
import { registroDe } from '../../datos/identidad.ts';
import { excelLista, nombreArchivo } from '../../datos/exportarSanidad.ts';
import type { Animal } from '../../datos/tipos.ts';
import { num } from '../../util.ts';
import TablaDatos from '../../componentes/TablaDatos.tsx';
import { ChipAnimal } from '../Identidad.tsx';
import { BotonExcel } from '../sanidad/comun.tsx';
import { pct } from './comun.tsx';
import OvocitosManga, { cambioEmpresa, empresaDeJornada } from './OvocitosManga.tsx';

const SERVICIOS = new Set(['inseminacion', 'transferencia', 'monta']);
const empresaBonita = (e: string) => (e ? mayusculaInicial(e.toLowerCase()) : '');
const prom = (a: number, n: number) => (n ? num(a / n, 1) : '—');

export default function Aspiraciones({ datos, porId, recargar }: { datos: Datos; porId: Map<string, Animal>; recargar: () => Promise<void> }) {
  // todas las aspiraciones de la hoja de vida (planilla de donantes, manga, sesiones de embriones)
  const todas = useMemo((): AspiracionDonante[] => datos.eventos.filter((e) => e.tipo === 'aspiracion' && e.fecha).map((e) => {
    const d = (e.datos ?? {}) as { aspirados?: unknown; viables?: unknown; tecnico?: unknown };
    return {
      id: e.id, animal: e.animalId, fecha: e.fecha!, programa: e.programa || 'Aspiración sin trabajo', empresa: e.empresa ?? '',
      tecnico: String(d.tecnico ?? '').trim() || tecnicoDe(e.detalle),
      aspirados: typeof d.aspirados === 'number' ? d.aspirados : null, viables: typeof d.viables === 'number' ? d.viables : null,
    };
  }), [datos.eventos]);
  // lo que corta la serie de aspiraciones: un servicio o un parto
  const cortesDe = useMemo(() => {
    const m = new Map<string, string[]>();
    for (const e of datos.eventos) if (SERVICIOS.has(e.tipo) && e.fecha && !(e.datos as { sinServicio?: unknown } | null)?.sinServicio) m.set(e.animalId, [...(m.get(e.animalId) ?? []), e.fecha]);
    const info = infoAnimales(datos);
    for (const [id, x] of info) if (x.ultimoParto) m.set(id, [...(m.get(id) ?? []), x.ultimoParto]);
    return (id: string) => m.get(id) ?? [];
  }, [datos]);
  const razaDe = (id: string) => porId.get(id)?.raza || 'Sin raza';

  const razas = useMemo(() => {
    const m = new Map<string, Set<string>>();
    for (const a of todas) { const r = razaDe(a.animal); m.set(r, (m.get(r) ?? new Set()).add(a.animal)); }
    return [...m].map(([r, s]) => [r, s.size] as const).sort((a, b) => b[1] - a[1]);
  }, [todas, porId]);
  const empresas = useMemo(() => [...new Set(todas.map((a) => a.empresa.trim()).filter(Boolean).map((e) => e.toUpperCase()))].sort(), [todas]);

  const [raza, setRaza] = useState('');
  const [empresa, setEmpresa] = useState('');
  const [desdeTxt, setDesdeTxt] = useState('');
  const [hastaTxt, setHastaTxt] = useState('');
  const [vista, setVista] = useState<'fechas' | 'donantes'>('fechas');
  const f0 = desdeTxt.trim() ? toDate(desdeTxt.trim()) : null;
  const f1 = hastaTxt.trim() ? toDate(hastaTxt.trim()) : null;
  const errFecha = (desdeTxt.trim() && !f0) || (hastaTxt.trim() && !f1);

  const periodo = useMemo(() => todas.filter((a) => (!raza || razaDe(a.animal) === raza) && (!empresa || a.empresa.trim().toUpperCase() === empresa)
    && (!f0 || a.fecha >= f0) && (!f1 || a.fecha <= f1)), [todas, raza, empresa, f0, f1, porId]);
  const sesiones = useMemo(() => sesionesAspiracion(periodo, razaDe), [periodo, porId]);
  const donantes = useMemo(() => donantesAspiradas(todas, periodo, cortesDe), [todas, periodo, cortesDe]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <OvocitosManga datos={datos} recargar={recargar} />
      {!todas.length ? (
        <div className="tarjeta vacio"><p className="muted" style={{ margin: 0, maxWidth: 640 }}>Todavía no hay aspiraciones: pasa tu planilla TRABAJOS_DONANTES en «Donantes y acasalamiento» o haz una jornada de Aspiración en la manga.</p></div>
      ) : (
        <>
          <div className="tarjeta filtros-trabajos" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div className="fila" style={{ gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
              <span className="etiqueta-seccion" style={{ marginRight: 4 }}>Raza</span>
              <button className={'boton chico' + (!raza ? ' oscuro' : '')} onClick={() => setRaza('')}>Todas</button>
              {razas.map(([r, n]) => <button key={r} className={'boton chico' + (raza === r ? ' oscuro' : '')} onClick={() => setRaza(raza === r ? '' : r)}>{r} · {num(n)} {n === 1 ? 'donante' : 'donantes'}</button>)}
            </div>
            <div className="fila" style={{ gap: 10, alignItems: 'flex-end', flexWrap: 'wrap' }}>
              <label className="campo-selector"><span>Desde</span><input type="text" value={desdeTxt} onChange={(e) => setDesdeTxt(e.currentTarget.value)} placeholder="dd/mm/aaaa" aria-label="Desde" /></label>
              <label className="campo-selector"><span>Hasta</span><input type="text" value={hastaTxt} onChange={(e) => setHastaTxt(e.currentTarget.value)} placeholder="dd/mm/aaaa" aria-label="Hasta" /></label>
              {empresas.length > 0 && (
                <label className="campo-selector"><span>Empresa</span>
                  <select value={empresa} onChange={(e) => setEmpresa(e.currentTarget.value)} aria-label="Empresa">
                    <option value="">Todas</option>
                    {empresas.map((e) => <option key={e} value={e}>{empresaBonita(e)}</option>)}
                  </select>
                </label>
              )}
              {(raza || empresa || desdeTxt || hastaTxt) && <button className="boton chico" onClick={() => { setRaza(''); setEmpresa(''); setDesdeTxt(''); setHastaTxt(''); }}>Quitar filtros</button>}
              <span className="suave">{errFecha ? <span style={{ color: 'var(--rojo)' }}>Escribe las fechas como dd/mm/aaaa.</span> : `${num(sesiones.length)} ${sesiones.length === 1 ? 'aspiración' : 'aspiraciones'} · ${num(donantes.length)} ${donantes.length === 1 ? 'donante' : 'donantes'}`}</span>
            </div>
          </div>

          <ResumenSeguidas donantes={donantes.filter((d) => porId.get(d.animal)?.estado === 'Activo')} raza={raza} irDonantes={() => setVista('donantes')} />

          <div className="pestanas">
            <button className={vista === 'fechas' ? 'activa' : ''} onClick={() => setVista('fechas')}>Aspiraciones por fecha ({num(sesiones.length)})</button>
            <button className={vista === 'donantes' ? 'activa' : ''} onClick={() => setVista('donantes')}>Donantes ({num(donantes.length)})</button>
          </div>
          {vista === 'fechas'
            ? <PorFecha sesiones={sesiones} todas={todas} cortesDe={cortesDe} porId={porId} datos={datos} recargar={recargar} />
            : <PorDonante donantes={donantes} porId={porId} hoy={datos.hoy} raza={raza} />}
        </>
      )}
    </div>
  );
}

/** Cuántas donantes (activas) llevan 1, 2, 3 o 4+ aspiraciones seguidas sin servir. */
function ResumenSeguidas({ donantes, raza, irDonantes }: { donantes: DonanteAspirada[]; raza: string; irDonantes: () => void }) {
  if (!donantes.length) return null;
  const dist = distribucionSeguidas(donantes);
  const tope = dist.find((x) => x.n >= MAX_ASPIRACIONES_SEGUIDAS)?.donantes ?? 0;
  return (
    <div className="rejilla">
      <div className="tarjeta dato" style={tope ? { borderLeft: '4px solid var(--rojo)' } : undefined}>
        <span className="etiqueta">Con {MAX_ASPIRACIONES_SEGUIDAS} o más aspiraciones seguidas{raza ? ` · ${raza}` : ''}</span>
        <span className="valor" style={{ color: tope ? 'var(--rojo)' : undefined }}>{num(tope)}</span>
        <span className="detalle">Donantes activas sin servir desde su último servicio o parto: ya les toca inseminar. <button className="boton chico" onClick={irDonantes}>Ver cuáles</button></span>
      </div>
      {[1, 2, 3].map((n) => (
        <div key={n} className="tarjeta dato">
          <span className="etiqueta">{n} {n === 1 ? 'aspiración seguida' : 'aspiraciones seguidas'}</span>
          <span className="valor">{num(dist.find((x) => x.n === n)?.donantes ?? 0)}</span>
          <span className="detalle">{n === MAX_ASPIRACIONES_SEGUIDAS - 1 ? 'Les queda una antes de servirlas' : 'Donantes activas'}</span>
        </div>
      ))}
    </div>
  );
}

function PorFecha({ sesiones, todas, cortesDe, porId, datos, recargar }: {
  sesiones: SesionAspiracion[]; todas: AspiracionDonante[]; cortesDe: (id: string) => string[]; porId: Map<string, Animal>; datos: Datos; recargar: () => Promise<void>;
}) {
  const [sel, setSel] = useState('');
  const s = sesiones.find((x) => x.clave === sel) ?? sesiones[0];
  const fechasDe = useMemo(() => {
    const m = new Map<string, string[]>();
    for (const a of todas) m.set(a.animal, [...(m.get(a.animal) ?? []), a.fecha]);
    return m;
  }, [todas]);
  if (!sesiones.length) return <div className="tarjeta vacio"><p className="muted" style={{ margin: 0 }}>Ninguna aspiración con esos filtros.</p></div>;
  const razasTxt = (x: SesionAspiracion) => x.razas.map(([r, n]) => (x.razas.length > 1 ? `${r} (${num(n)})` : r)).join(' · ');
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div className="panel">
        <span className="etiqueta-seccion">Cada aspiración: toca una para ver sus donantes</span>
        <TablaDatos<SesionAspiracion>
          filas={sesiones} clave={(x) => x.clave} alto="min(36vh, 340px)" alFila={(x) => setSel(x.clave)} filaClase={(x) => (x.clave === s?.clave ? 'seleccionada' : '')}
          columnas={[
            { titulo: 'Fecha', valor: (x) => x.fecha, celda: (x) => fmt(x.fecha) },
            { titulo: 'Trabajo', valor: (x) => x.programa },
            { titulo: 'Raza', valor: (x) => razasTxt(x) },
            { titulo: 'Empresa', valor: (x) => x.empresas.map(empresaBonita).join(' · ') || 'Sin anotar' },
            { titulo: 'Quién aspiró', valor: (x) => x.tecnicos.join(' · ') },
            { titulo: 'Donantes', num: true, valor: (x) => x.donantes },
            { titulo: 'Ovocitos', num: true, valor: (x) => (x.conOvocitos ? x.aspirados : null), celda: (x) => (x.conOvocitos ? num(x.aspirados) : <span className="suave">Por anotar</span>) },
            { titulo: 'Viables', num: true, valor: (x) => (x.conOvocitos ? x.viables : null), celda: (x) => (x.conOvocitos ? <>{num(x.viables)} <span className="suave">{pct(x.viables, x.aspirados)}</span></> : '') },
            { titulo: 'Viables por donante', num: true, valor: (x) => (x.conOvocitos ? x.viables / x.conOvocitos : null), celda: (x) => prom(x.viables, x.conOvocitos) },
          ]}
        />
      </div>
      {s && <DetalleSesion key={s.clave} s={s} fechasDe={fechasDe} cortesDe={cortesDe} porId={porId} datos={datos} recargar={recargar} razasTxt={razasTxt(s)} />}
    </div>
  );
}

function DetalleSesion({ s, fechasDe, cortesDe, porId, datos, recargar, razasTxt }: {
  s: SesionAspiracion; fechasDe: Map<string, string[]>; cortesDe: (id: string) => string[]; porId: Map<string, Animal>; datos: Datos; recargar: () => Promise<void>; razasTxt: string;
}) {
  // si la aspiración se hizo en la manga, la empresa se puede anotar o corregir aquí
  const j = datos.jornadas.find((x) => x.nombre === s.programa && trabajosDe(x).some(esAspiracion));
  const [emp, setEmp] = useState<string | null>(null);
  const [msg, setMsg] = useState('');
  const empJ = j ? empresaDeJornada(j) : '';
  const guardarEmp = async () => {
    if (!j || emp === null) return;
    try { await api.guardarJornada(cambioEmpresa(j, emp)); await recargar(); setEmp(null); setMsg('Empresa guardada.'); } catch (e) { setMsg('No se pudo guardar: ' + api.textoError(e)); }
  };
  const filas = s.aspiraciones.map((a) => ({ a, an: porId.get(a.animal), n: numeroEnSerie(a.fecha, fechasDe.get(a.animal) ?? [], cortesDe(a.animal)) }));
  return (
    <div className="panel" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div className="fila" style={{ justifyContent: 'space-between', alignItems: 'flex-start', gap: 10, flexWrap: 'wrap' }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
          <h2 style={{ margin: 0 }}>{fmt(s.fecha)} · {s.programa}</h2>
          <span className="muted">Raza: <strong>{razasTxt}</strong> · Empresa: <strong>{s.empresas.map(empresaBonita).join(' · ') || 'sin anotar'}</strong>{s.tecnicos.length ? <> · Quién aspiró: <strong>{s.tecnicos.join(' · ')}</strong></> : null}</span>
        </div>
        <BotonExcel texto="Descargar Excel de esta aspiración" armar={() => ({
          nombre: nombreArchivo(`Aspiración ${s.programa}`, s.fecha),
          datos: excelLista([{
            nombre: 'Donantes', titulos: ['Fecha', 'Trabajo', 'Raza', 'Empresa', 'Quién aspiró', 'Ovocitos totales', 'Viables', 'Aspiración seguida N.º'],
            filas: filas.map(({ a, an, n }) => ({ a: an, resto: [{ fecha: a.fecha }, s.programa, an?.raza ?? '', empresaBonita(a.empresa), a.tecnico, a.aspirados ?? '', a.viables ?? '', n] })),
          }]),
        })} />
      </div>
      {j && (
        <div className="fila" style={{ gap: 8, alignItems: 'flex-end', flexWrap: 'wrap' }}>
          <label className="campo-selector"><span>Empresa que aspiró</span><input type="text" value={emp ?? empJ} onChange={(e) => { setEmp(e.currentTarget.value); setMsg(''); }} placeholder="Ej. Fertiliza" aria-label="Empresa que aspiró" /></label>
          {emp !== null && emp.trim() !== empJ.trim() && <button className="boton chico primario" onClick={() => void guardarEmp()}>Guardar la empresa</button>}
          {msg && <span className="suave">{msg}</span>}
        </div>
      )}
      <div className="rejilla">
        <div className="tarjeta dato"><span className="etiqueta">Donantes aspiradas</span><span className="valor">{num(s.donantes)}</span><span className="detalle">{s.conOvocitos < s.donantes ? `${num(s.donantes - s.conOvocitos)} sin ovocitos anotados` : 'Todas con ovocitos'}</span></div>
        <div className="tarjeta dato"><span className="etiqueta">Ovocitos totales</span><span className="valor">{num(s.aspirados)}</span><span className="detalle">{prom(s.aspirados, s.conOvocitos)} por donante</span></div>
        <div className="tarjeta dato"><span className="etiqueta">Viables</span><span className="valor">{num(s.viables)}</span><span className="detalle">{pct(s.viables, s.aspirados)} de los totales · {prom(s.viables, s.conOvocitos)} por donante</span></div>
      </div>
      <TablaDatos
        filas={filas} clave={(f) => f.a.id} animal={(f) => f.an}
        columnas={[
          { titulo: 'Donante', valor: (f) => f.an?.eid || f.a.animal, celda: (f) => (f.an ? <ChipAnimal a={f.an} /> : '—') },
          { titulo: 'Registro', valor: (f) => (f.an ? registroDe(f.an) : '') },
          { titulo: 'Raza', valor: (f) => f.an?.raza ?? '' },
          { titulo: 'Tropa hoy', valor: (f) => f.an?.lote ?? '' },
          { titulo: 'Ovocitos totales', num: true, valor: (f) => f.a.aspirados, celda: (f) => (f.a.aspirados === null ? <span className="suave">Por anotar</span> : num(f.a.aspirados)) },
          { titulo: 'Viables', num: true, valor: (f) => f.a.viables, celda: (f) => (f.a.viables === null ? '' : <>{num(f.a.viables)} <span className="suave">{pct(f.a.viables, f.a.aspirados ?? 0)}</span></>) },
          { titulo: 'Aspiración seguida N.º', num: true, valor: (f) => f.n, clase: (f) => (f.n >= MAX_ASPIRACIONES_SEGUIDAS ? 'resultado mal' : ''), celda: (f) => `${num(f.n)}.ª` },
        ]}
      />
      <span className="suave">«Aspiración seguida N.º» = cuántas veces se la había aspirado sin servirla (desde su último servicio o parto), contando esta. Lo recomendado es {MAX_ASPIRACIONES_SEGUIDAS} como máximo.</span>
    </div>
  );
}

function PorDonante({ donantes, porId, hoy, raza }: { donantes: DonanteAspirada[]; porId: Map<string, Animal>; hoy: string; raza: string }) {
  const [solo, setSolo] = useState<'todas' | 'tope'>('tope');
  const activas = donantes.filter((d) => porId.get(d.animal)?.estado === 'Activo');
  const nTope = activas.filter((d) => d.seguidas >= MAX_ASPIRACIONES_SEGUIDAS).length;
  const filas = (solo === 'tope' && nTope ? donantes.filter((d) => d.seguidas >= MAX_ASPIRACIONES_SEGUIDAS) : donantes)
    .map((d) => ({ d, an: porId.get(d.animal) })).sort((x, y) => y.d.seguidas - x.d.seguidas || (y.d.ultima ?? '').localeCompare(x.d.ultima ?? ''));
  return (
    <div className="panel" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div className="fila" style={{ gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
        <button className={'boton chico' + (solo === 'tope' && nTope ? ' oscuro' : '')} disabled={!nTope} onClick={() => setSolo('tope')}>Con {MAX_ASPIRACIONES_SEGUIDAS} o más seguidas ({num(nTope)})</button>
        <button className={'boton chico' + (solo === 'todas' || !nTope ? ' oscuro' : '')} onClick={() => setSolo('todas')}>Todas ({num(donantes.length)})</button>
        <span style={{ flex: 1 }} />
        <BotonExcel texto="Descargar Excel" armar={() => ({
          nombre: nombreArchivo(`Donantes aspiradas${raza ? ' ' + raza : ''}`, hoy),
          datos: excelLista([{
            nombre: 'Donantes', titulos: ['Raza', 'Tropa hoy', 'Estado reproductivo', 'Aspiraciones seguidas sin servir', 'Desde (último servicio o parto)', 'Aspiraciones en el período', 'Ovocitos totales', 'Viables', 'Viables por aspiración', 'Última aspiración', 'Aspiraciones en total'],
            filas: filas.map(({ d, an }) => ({ a: an, resto: [an?.raza ?? '', an?.lote ?? '', an?.estadoRepro ?? '', d.seguidas, { fecha: d.corte }, d.enPeriodo.length, d.aspirados, d.viables, d.conOvocitos ? Math.round((d.viables / d.conOvocitos) * 10) / 10 : '', { fecha: d.ultima }, d.total] })),
          }]),
        })} />
      </div>
      <TablaDatos
        filas={filas} clave={(f) => f.d.animal} animal={(f) => f.an}
        columnas={[
          { titulo: 'Donante', valor: (f) => f.an?.eid || f.d.animal, celda: (f) => (f.an ? <ChipAnimal a={f.an} /> : '—') },
          { titulo: 'Registro', valor: (f) => (f.an ? registroDe(f.an) : '') },
          { titulo: 'Raza', valor: (f) => f.an?.raza ?? '' },
          { titulo: 'Tropa hoy', valor: (f) => f.an?.lote ?? '' },
          { titulo: 'Estado reproductivo', valor: (f) => f.an?.estadoRepro ?? '' },
          { titulo: 'Seguidas sin servir', num: true, valor: (f) => f.d.seguidas, clase: (f) => (f.d.seguidas >= MAX_ASPIRACIONES_SEGUIDAS ? 'resultado mal' : ''), celda: (f) => <strong>{num(f.d.seguidas)}{f.d.seguidas >= MAX_ASPIRACIONES_SEGUIDAS ? ' · servirla' : ''}</strong> },
          { titulo: 'Desde', valor: (f) => f.d.corte ?? '', celda: (f) => (f.d.corte ? `Servicio o parto del ${fmt(f.d.corte)}` : 'Sin servicio ni parto anotado') },
          { titulo: 'En el período', num: true, valor: (f) => f.d.enPeriodo.length },
          { titulo: 'Ovocitos', num: true, valor: (f) => f.d.aspirados },
          { titulo: 'Viables', num: true, valor: (f) => f.d.viables, celda: (f) => <>{num(f.d.viables)} <span className="suave">{pct(f.d.viables, f.d.aspirados)}</span></> },
          { titulo: 'Viables por aspiración', num: true, valor: (f) => (f.d.conOvocitos ? f.d.viables / f.d.conOvocitos : null), celda: (f) => prom(f.d.viables, f.d.conOvocitos) },
          { titulo: 'Última aspiración', valor: (f) => f.d.ultima ?? '', celda: (f) => (f.d.ultima ? fmt(f.d.ultima) : '') },
          { titulo: 'En total', num: true, valor: (f) => f.d.total },
        ]}
      />
      <span className="suave">«Seguidas sin servir» cuenta todas las aspiraciones desde su último servicio (inseminación, transferencia o monta) o parto, aunque estén fuera de las fechas elegidas. Con {MAX_ASPIRACIONES_SEGUIDAS} o más, lo recomendado es servirla para preñarla.</span>
    </div>
  );
}
