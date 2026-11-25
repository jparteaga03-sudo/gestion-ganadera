// Un submódulo de REPRODUCCIÓN por tipo de trabajo (IATF, FIV, monta natural, aspiraciones, controles): se filtra por
// fechas y por uno o más trabajos; arriba, la comparación de cada trabajo con su producción real de terneros (servidas,
// preñadas, paridas, mal paridas, destetaron y no destetaron); abajo, el detalle de un trabajo (asistencia por día, por
// toro, por donante y sus animales).
import { useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import type { Familia } from '../../../packages/reglas/src/familia.ts';
import type { ResumenPrograma } from '../../../packages/reglas/src/historial.ts';
import { resumirProgramas } from '../../../packages/reglas/src/historial.ts';
import type { CriaProd, Produccion } from '../../../packages/reglas/src/produccion.ts';
import { enRango, produccionPorTrabajo } from '../../../packages/reglas/src/produccion.ts';
import { frases, toDate } from '../../../packages/reglas/src/texto.ts';
import type { IndiceToros } from '../../datos/toros.ts';
import type { Animal, EventoRepro } from '../../datos/tipos.ts';
import { num } from '../../util.ts';
import TablaDatos from '../../componentes/TablaDatos.tsx';
import type { ColumnaTabla } from '../../componentes/TablaDatos.tsx';
import { pct, rango } from './comun.tsx';
import { Trabajo } from './Programas.tsx';

export type ClaseTrabajo = 'servicio' | 'aspiracion' | 'control';

/** Hijos paridos de cada vaca como crías (para la producción real). */
export function hijosDeFamilia(familia: Familia, porId: Map<string, Animal>): (vacaId: string) => CriaProd[] {
  return (vacaId) => (familia.hijosParidos.get(vacaId) ?? []).map((id) => porId.get(id)).filter((h): h is Animal => !!h)
    .map((h) => ({ id: h.id, nacimiento: h.nacimiento, estado: h.estado, categoria: h.categoria, bajaFecha: h.bajaFecha }));
}

export function SubTrabajos({ eventos, porId, hoy, toros, tipos, clase, familia, vacio, accion }: {
  eventos: EventoRepro[]; porId: Map<string, Animal>; hoy: string; toros: IndiceToros;
  /** Tipos de programa de este submódulo (IATF, FIV, Aspiración, Control…). */
  tipos: string[];
  clase: ClaseTrabajo;
  familia: Familia;
  /** Texto cuando no hay trabajos de este tipo. */
  vacio: string;
  /** Algo más para el trabajo elegido (FIV: corregir donantes y toros de sus transferencias). */
  accion?: (programa: string) => ReactNode;
}) {
  const [desdeTxt, setDesdeTxt] = useState('');
  const [hastaTxt, setHastaTxt] = useState('');
  const [elegidos, setElegidos] = useState<Set<string>>(new Set());
  const [sel, setSel] = useState('');
  const programas = useMemo(() => resumirProgramas(eventos.map((e) => ({ ...e, animal: e.animalId })), undefined, hoy).filter((p) => tipos.includes(p.tipo)).reverse(), [eventos, hoy, tipos.join('|')]);
  const f0 = desdeTxt.trim() ? toDate(desdeTxt.trim()) : null;
  const f1 = hastaTxt.trim() ? toDate(hastaTxt.trim()) : null;
  const errFecha = (desdeTxt.trim() && !f0) || (hastaTxt.trim() && !f1);
  const enFechas = programas.filter((p) => enRango(p.desde, p.hasta, f0, f1));
  const vis = elegidos.size ? enFechas.filter((p) => elegidos.has(p.nombre)) : enFechas;
  const produccion = useMemo(() => (clase === 'servicio' ? produccionPorTrabajo(eventos, hijosDeFamilia(familia, porId), hoy) : new Map<string, Produccion>()), [clase, eventos, familia, porId, hoy]);
  const p = vis.find((x) => x.nombre === sel) ?? vis[0];
  const suyos = useMemo(() => (p ? eventos.filter((e) => e.programa === p.nombre) : []), [eventos, p]);
  const tog = (n: string) => { const s = new Set(elegidos); if (s.has(n)) s.delete(n); else s.add(n); setElegidos(s); };

  if (!programas.length) return <div className="tarjeta vacio"><p className="muted" style={{ margin: 0, maxWidth: 640 }}>{vacio}</p></div>;

  const total = (k: keyof Produccion) => vis.reduce((s, x) => s + ((produccion.get(x.nombre)?.[k] as number) ?? 0), 0);
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div className="tarjeta filtros-trabajos">
        <div className="fila" style={{ gap: 10, alignItems: 'flex-end' }}>
          <label className="campo-selector"><span>Desde</span><input type="text" value={desdeTxt} onChange={(e) => setDesdeTxt(e.currentTarget.value)} placeholder="dd/mm/aaaa" aria-label="Desde" /></label>
          <label className="campo-selector"><span>Hasta</span><input type="text" value={hastaTxt} onChange={(e) => setHastaTxt(e.currentTarget.value)} placeholder="dd/mm/aaaa" aria-label="Hasta" /></label>
          {(desdeTxt || hastaTxt || elegidos.size > 0) && <button className="boton chico" onClick={() => { setDesdeTxt(''); setHastaTxt(''); setElegidos(new Set()); }}>Quitar filtros</button>}
          <span className="suave">{errFecha ? <span style={{ color: 'var(--rojo)' }}>Escribe las fechas como dd/mm/aaaa.</span> : `${num(vis.length)} de ${num(programas.length)} trabajos`}</span>
        </div>
        <div className="lista-trabajos">
          {enFechas.map((x) => (
            <label key={x.nombre} className={elegidos.has(x.nombre) ? 'on' : ''}>
              <input type="checkbox" checked={elegidos.has(x.nombre)} onChange={() => tog(x.nombre)} aria-label={'Elegir ' + x.nombre} />
              <span className="n">{frases(x.nombre)}{x.enCurso ? ' · En curso' : ''}</span>
              <span className="m">{rango(x.desde, x.hasta)} · {num(x.animales)} animales{x.servidas ? ` · ${num(x.servidas)} ${clase === 'aspiracion' ? 'aspiradas' : 'servidas'}` : ''}</span>
            </label>
          ))}
          {!enFechas.length && <span className="suave" style={{ padding: 8 }}>Ningún trabajo en esas fechas.</span>}
        </div>
        <span className="suave">Sin marcar ninguno se ven todos los trabajos de esas fechas; marca uno o más para compararlos.</span>
      </div>

      {clase === 'servicio' && vis.length > 0 && (
        <div className="rejilla">
          <div className="tarjeta dato"><span className="etiqueta">Servidas</span><span className="valor">{num(total('servidas'))}</span><span className="detalle">En {num(vis.length)} {vis.length === 1 ? 'trabajo' : 'trabajos'}</span></div>
          <div className="tarjeta dato"><span className="etiqueta">Preñadas</span><span className="valor">{num(total('prenadas'))}</span><span className="detalle">{pct(total('prenadas'), total('servidas'))} de las servidas</span></div>
          <div className="tarjeta dato"><span className="etiqueta">Paridas</span><span className="valor">{num(total('paridas'))}</span><span className="detalle">{pct(total('paridas'), total('prenadas'))} de las preñadas · {num(total('malParidas'))} mal paridas</span></div>
          <div className="tarjeta dato"><span className="etiqueta">Destetaron</span><span className="valor">{num(total('destetaron'))}</span><span className="detalle">{num(total('noDestetaron'))} terneros muertos antes del destete · {num(total('lactando'))} al pie</span></div>
        </div>
      )}

      {vis.length > 0 && <Comparacion clase={clase} programas={vis} produccion={produccion} elegir={(n) => setSel(n)} />}

      {vis.length > 1 && (
        <div className="tarjeta selector-trabajo">
          <label className="campo-selector" style={{ flex: '1 1 520px' }}>
            <span>Ver el detalle de</span>
            <select value={p?.nombre ?? ''} onChange={(e) => setSel(e.currentTarget.value)} aria-label="Trabajo">
              {vis.map((x) => <option key={x.nombre} value={x.nombre}>{frases(x.nombre)} — {rango(x.desde, x.hasta)}</option>)}
            </select>
          </label>
        </div>
      )}
      {p && accion && <div className="fila" style={{ justifyContent: 'flex-end' }}>{accion(p.nombre)}</div>}
      {p && <Trabajo key={p.nombre} p={p} eventos={suyos} porId={porId} hoy={hoy} toros={toros} />}
    </div>
  );
}

/** Tabla de comparación: una fila por trabajo. */
function Comparacion({ clase, programas, produccion, elegir }: { clase: ClaseTrabajo; programas: ResumenPrograma[]; produccion: Map<string, Produccion>; elegir: (n: string) => void }) {
  type F = { p: ResumenPrograma; r: Produccion | undefined };
  const filas: F[] = programas.map((p) => ({ p, r: produccion.get(p.nombre) }));
  const n = (f: F, k: keyof Produccion) => (f.r?.[k] as number) ?? 0;
  const base: ColumnaTabla<F>[] = [
    { titulo: 'Trabajo', valor: (f) => f.p.nombre, celda: (f) => <strong>{frases(f.p.nombre)}</strong> },
    { titulo: 'Fechas', valor: (f) => f.p.desde ?? '', celda: (f) => rango(f.p.desde, f.p.hasta) },
  ];
  let cols: ColumnaTabla<F>[];
  if (clase === 'servicio') {
    cols = [
      ...base,
      { titulo: 'Servidas', num: true, valor: (f) => n(f, 'servidas') },
      { titulo: 'Preñadas', num: true, valor: (f) => n(f, 'prenadas'), celda: (f) => <>{num(n(f, 'prenadas'))} <span className="suave">{pct(n(f, 'prenadas'), n(f, 'servidas'))}</span></> },
      { titulo: 'Vacías', num: true, valor: (f) => n(f, 'vacias') },
      { titulo: 'Sin diagnóstico', num: true, valor: (f) => n(f, 'sinDiagnostico') },
      { titulo: 'Paridas', num: true, valor: (f) => n(f, 'paridas'), celda: (f) => <>{num(n(f, 'paridas'))} <span className="suave">{pct(n(f, 'paridas'), n(f, 'prenadas'))}</span></> },
      { titulo: 'Mal paridas', num: true, valor: (f) => n(f, 'malParidas'), clase: (f) => (n(f, 'malParidas') ? 'resultado mal' : '') },
      { titulo: 'Destetaron', num: true, valor: (f) => n(f, 'destetaron'), clase: () => 'resultado ok' },
      { titulo: 'No destetaron', num: true, valor: (f) => n(f, 'noDestetaron'), clase: (f) => (n(f, 'noDestetaron') ? 'resultado mal' : '') },
      { titulo: 'Ternero al pie', num: true, valor: (f) => n(f, 'lactando') },
      { titulo: 'Por parir', num: true, valor: (f) => n(f, 'porParir') },
      { titulo: 'Preñadas sin parto (revisar)', num: true, valor: (f) => n(f, 'sinParto'), clase: (f) => (n(f, 'sinParto') ? 'resultado falta' : '') },
    ];
  } else if (clase === 'aspiracion') {
    cols = [
      ...base,
      { titulo: 'Donantes aspiradas', num: true, valor: (f) => f.p.servidas },
      { titulo: 'Ovocitos aspirados', num: true, valor: (f) => f.p.ovocitos?.aspirados ?? 0 },
      { titulo: 'Viables', num: true, valor: (f) => f.p.ovocitos?.viables ?? 0, celda: (f) => <>{num(f.p.ovocitos?.viables ?? 0)} <span className="suave">{pct(f.p.ovocitos?.viables ?? 0, f.p.ovocitos?.aspirados ?? 0)}</span></> },
      { titulo: 'Viables por donante', num: true, valor: (f) => (f.p.servidas ? (f.p.ovocitos?.viables ?? 0) / f.p.servidas : null), celda: (f) => (f.p.servidas ? num((f.p.ovocitos?.viables ?? 0) / f.p.servidas, 1) : '—') },
    ];
  } else {
    cols = [
      ...base,
      { titulo: 'Diagnosticadas', num: true, valor: (f) => f.p.prenadas + f.p.vacias },
      { titulo: 'Preñadas', num: true, valor: (f) => f.p.prenadas, celda: (f) => <>{num(f.p.prenadas)} <span className="suave">{pct(f.p.prenadas, f.p.prenadas + f.p.vacias)}</span></> },
      { titulo: 'Vacías', num: true, valor: (f) => f.p.vacias },
      { titulo: 'Animales', num: true, valor: (f) => f.p.animales },
    ];
  }
  return (
    <div className="tarjeta" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      <h2>{clase === 'servicio' ? 'Comparación con la producción real de terneros' : clase === 'aspiracion' ? 'Comparación de aspiraciones' : 'Comparación de controles'}</h2>
      <TablaDatos<F> sinCuenta filas={filas} clave={(f) => f.p.nombre} columnas={cols} alFila={(f) => elegir(f.p.nombre)} alto="380px" />
      {clase === 'servicio' && (
        <span className="suave">
          Parida = tiene un ternero nacido 265 a 300 días después del servicio (en FIV, la receptora). Mal parida = aborto anotado o ternero
          muerto el día que nació. Destetó = su ternero llegó a DESTETE (o vive con 8 meses o más). No destetó = el ternero murió de lactante.
          Toca una fila para ver su detalle abajo.
        </span>
      )}
    </div>
  );
}
