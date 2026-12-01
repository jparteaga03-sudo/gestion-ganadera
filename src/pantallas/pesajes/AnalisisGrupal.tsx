// ANÁLISIS GRUPAL (01/12/2026): por tropa (la tropa que tenía cada animal el día que se pesó, en un período) o por
// trabajo de pesaje. Cada animal se compara solo con su propio peso anterior; los promedios anterior y actual son de
// los mismos animales.
import { useMemo, useState } from 'react';
import { compararTrabajo, compararTropa, evolucionPromedio } from '../../../packages/reglas/src/analisisPesos.ts';
import { fmt, sumarDias, toDate } from '../../../packages/reglas/src/texto.ts';
import type { Datos } from '../../App.tsx';
import { GraficoLinea } from '../../componentes/Graficos.tsx';
import TablaDatos from '../../componentes/TablaDatos.tsx';
import { num } from '../../util.ts';
import type { BasePesos } from './base.ts';
import { kg } from './base.ts';
import { BotonExcelGrupo, CuadrosGrupo, Rankings, TablaComparacion } from './ResultadoGrupo.tsx';

export function FiltroPeriodo({ desdeTxt, hastaTxt, setDesde, setHasta, hoy }: { desdeTxt: string; hastaTxt: string; setDesde: (x: string) => void; setHasta: (x: string) => void; hoy: string }) {
  const rapido = (d: number | null) => { setHasta(''); setDesde(d === null ? '' : fmt(sumarDias(hoy, -d))); };
  const desde = desdeTxt.trim() ? toDate(desdeTxt.trim()) : null;
  return (
    <>
      <label className="campo-selector fila-corta"><span>Desde</span><input type="text" value={desdeTxt} onChange={(e) => setDesde(e.currentTarget.value)} placeholder="dd/mm/aaaa" style={{ height: 36, width: 130, fontFamily: 'var(--mono)' }} /></label>
      <label className="campo-selector fila-corta"><span>Hasta</span><input type="text" value={hastaTxt} onChange={(e) => setHasta(e.currentTarget.value)} placeholder="dd/mm/aaaa" style={{ height: 36, width: 130, fontFamily: 'var(--mono)' }} /></label>
      <span className="lotes-elegir" style={{ alignSelf: 'flex-end' }}>
        {([[90, '90 días'], [180, '6 meses'], [365, '1 año'], [null, 'Todo']] as [number | null, string][]).map(([d, t]) => (
          <button key={t} type="button" className={(d === null ? !desdeTxt && !hastaTxt : desde === sumarDias(hoy, -d) && !hastaTxt) ? 'on' : ''} onClick={() => rapido(d)}>{t}</button>
        ))}
      </span>
    </>
  );
}

export function AnalisisGrupal({ datos, base }: { datos: Datos; base: BasePesos }) {
  const [modo, setModo] = useState<'tropa' | 'trabajo'>('tropa');
  const [tropa, setTropa] = useState('');
  const [trabajo, setTrabajo] = useState(base.trabajos.find((t) => t.pesados > 0)?.nombre ?? '');
  const [desdeTxt, setDesdeTxt] = useState(fmt(sumarDias(datos.hoy, -180)));
  const [hastaTxt, setHastaTxt] = useState('');
  const desde = desdeTxt.trim() ? toDate(desdeTxt.trim()) : null;
  const hasta = hastaTxt.trim() ? toDate(hastaTxt.trim()) : null;
  // tropas con algún peso (la que tenía cada animal ese día)
  const tropas = useMemo(() => {
    const m = new Map<string, Set<string>>();
    for (const r of base.validos) { const t = base.tropaDe(r.animal, r.fecha) || 'Sin tropa'; if (!m.has(t)) m.set(t, new Set()); m.get(t)!.add(r.animal); }
    return [...m.entries()].map(([t, s]) => ({ t, n: s.size })).sort((a, b) => a.t.localeCompare(b.t));
  }, [base]);
  // de entrada, la tropa con más animales pesados en el período
  const masPesada = useMemo(() => {
    const m = new Map<string, Set<string>>();
    for (const r of base.validos) { if ((desde && r.fecha < desde) || (hasta && r.fecha > hasta)) continue; const t = base.tropaDe(r.animal, r.fecha) || 'Sin tropa'; if (!m.has(t)) m.set(t, new Set()); m.get(t)!.add(r.animal); }
    return [...m.entries()].sort((a, b) => b[1].size - a[1].size)[0]?.[0] ?? '';
  }, [base, desde, hasta]);
  const tropaSel = tropa || masPesada || tropas[0]?.t || '';
  const compsTropa = useMemo(() => (modo === 'tropa' && tropaSel ? compararTropa(base.validos, base.hist, tropaSel, (a, f) => base.tropaDe(a, f) || 'Sin tropa', desde, hasta) : []), [modo, tropaSel, base, desde, hasta]);
  const evolTropa = useMemo(() => (modo === 'tropa' && tropaSel ? evolucionPromedio(base.validos, base.hist, (r) => (base.tropaDe(r.animal, r.fecha) || 'Sin tropa') === tropaSel && base.activo(r.animal) && (!desde || r.fecha >= desde) && (!hasta || r.fecha <= hasta)) : []), [modo, tropaSel, base, desde, hasta]);
  const compsTrabajo = useMemo(() => (modo === 'trabajo' && trabajo ? compararTrabajo(base.validos, base.hist, trabajo) : []), [modo, trabajo, base]);
  const comps = modo === 'tropa' ? compsTropa : compsTrabajo;
  const t = base.trabajos.find((x) => x.nombre === trabajo);
  const titulo = modo === 'tropa' ? `Tropa ${tropaSel}${desde || hasta ? ` · ${desde ? fmt(desde) : 'inicio'} al ${hasta ? fmt(hasta) : 'hoy'}` : ''}` : `${trabajo}${t ? ` · ${fmt(t.fecha)}` : ''}`;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div className="tarjeta selector-trabajo filtro-pesajes">
        <span className="lotes-elegir" style={{ alignSelf: 'flex-end' }}>
          <button type="button" className={modo === 'tropa' ? 'on' : ''} onClick={() => setModo('tropa')}>Por tropa</button>
          <button type="button" className={modo === 'trabajo' ? 'on' : ''} onClick={() => setModo('trabajo')}>Por trabajo de pesaje</button>
        </span>
        {modo === 'tropa' ? (
          <>
            <label className="campo-selector fila-corta" style={{ flex: '1 1 220px' }}><span>Tropa</span>
              <select value={tropaSel} onChange={(e) => setTropa(e.currentTarget.value)}>{tropas.map((x) => <option key={x.t} value={x.t}>{x.t} ({num(x.n)} con peso)</option>)}</select>
            </label>
            <FiltroPeriodo desdeTxt={desdeTxt} hastaTxt={hastaTxt} setDesde={setDesdeTxt} setHasta={setHastaTxt} hoy={datos.hoy} />
          </>
        ) : (
          <label className="campo-selector fila-corta" style={{ flex: '1 1 320px' }}><span>Trabajo de pesaje</span>
            <select value={trabajo} onChange={(e) => setTrabajo(e.currentTarget.value)}>{base.trabajos.filter((x) => x.pesados > 0).map((x) => <option key={x.nombre} value={x.nombre}>{fmt(x.fecha)} · {x.nombre} ({num(x.pesados)})</option>)}</select>
          </label>
        )}
        <span style={{ flex: 1 }} />
        <span style={{ alignSelf: 'flex-end' }}><BotonExcelGrupo titulo={titulo} comps={comps} base={base} archivo={`Análisis de pesos - ${titulo}`} hoy={datos.hoy} /></span>
        <span className="suave" style={{ flexBasis: '100%' }}>
          {modo === 'tropa'
            ? 'Entran los animales que estaban en esa tropa el día en que se pesaron (no la de hoy). De cada uno vale su último peso del período, comparado con su peso anterior.'
            : 'Cada animal del trabajo, comparado con su último peso anterior a la fecha del trabajo (cada uno con sus propios días).'}
        </span>
      </div>
      {!comps.length ? <div className="tarjeta"><p className="muted" style={{ margin: 0 }}>Sin pesos para este grupo{modo === 'tropa' ? ' en el período' : ''}.</p></div> : (
        <>
          <CuadrosGrupo comps={comps} base={base} etiquetaActual={modo === 'tropa' ? 'Peso promedio actual' : 'Peso promedio del trabajo'} />
          {modo === 'tropa' && evolTropa.length > 0 && (
            <div className="tarjeta" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <GraficoLinea titulo={`Peso promedio de la tropa en cada pesaje (kg)`} unidad="kg" alto={200}
                puntos={evolTropa.map((p) => ({ fecha: p.fecha, valor: p.promedio, detalle: `${fmt(p.fecha)} · ${p.trabajo}: ${kg(p.promedio)} de ${num(p.n)} ${p.n === 1 ? 'animal' : 'animales'}` }))} />
              <TablaDatos sinCuenta compacta filas={[...evolTropa].reverse()} clave={(p) => p.trabajo} alto="260px" columnas={[
                { titulo: 'Fecha', valor: (p) => p.fecha }, { titulo: 'Trabajo', valor: (p) => p.trabajo },
                { titulo: 'Animales', num: true, valor: (p) => p.n }, { titulo: 'Peso promedio', num: true, valor: (p) => p.promedio, celda: (p) => kg(p.promedio) },
              ]} />
              <span className="suave">Cada punto cuenta a los animales que estaban en la tropa ese día (el grupo puede cambiar de un pesaje a otro: mira cuántos).</span>
            </div>
          )}
          <Rankings comps={comps} base={base} />
          <div className="tarjeta" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <h3 style={{ margin: 0 }}>Cada animal</h3>
            <TablaComparacion comps={comps} base={base} />
          </div>
        </>
      )}
    </div>
  );
}
