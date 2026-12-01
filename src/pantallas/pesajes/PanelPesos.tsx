// PANEL de PESAJES (01/12/2026): lo principal del hato de un vistazo. El peso promedio usa SOLO el último peso válido
// de cada animal activo (nunca todos sus pesos como si fueran animales distintos). La ganancia compara el último peso
// de cada animal con el anterior; el que tiene un solo peso no cuenta como ganancia cero.
import { useMemo, useState } from 'react';
import type { Comparacion } from '../../../packages/reglas/src/analisisPesos.ts';
import { comparar, evolucionPromedio, resumirGrupo, ultimoClaro } from '../../../packages/reglas/src/analisisPesos.ts';
import { fmt, toDate } from '../../../packages/reglas/src/texto.ts';
import type { Datos } from '../../App.tsx';
import { GraficoLinea } from '../../componentes/Graficos.tsx';
import { conBaja } from '../../datos/identidad.ts';
import { num } from '../../util.ts';
import { FiltroPeriodo } from './AnalisisGrupal.tsx';
import type { BasePesos } from './base.ts';
import { claseSigno, gdpTxt, kg } from './base.ts';

export function PanelPesos({ datos, base, abrirTrabajo }: { datos: Datos; base: BasePesos; abrirTrabajo: (nombre: string) => void }) {
  const [desdeTxt, setDesdeTxt] = useState('');
  const [hastaTxt, setHastaTxt] = useState('');
  const [tropa, setTropa] = useState('');
  const desde = desdeTxt.trim() ? toDate(desdeTxt.trim()) : null;
  const hasta = hastaTxt.trim() ? toDate(hastaTxt.trim()) : null;
  const tropas = useMemo(() => [...new Set(datos.animales.filter((a) => !conBaja(a)).map((a) => a.lote).filter(Boolean))].sort(), [datos.animales]);
  const c = useMemo(() => {
    const activos = datos.animales.filter((a) => !conBaja(a) && (!tropa || a.lote === tropa));
    const ult: number[] = [];
    const comps: (Comparacion & { lote: string })[] = [];
    let sinPeso = 0;
    for (const a of activos) {
      const u = ultimoClaro(base.hist, a.id, hasta ?? undefined);
      if (!u || (desde && u.fecha < desde)) { if (!u) sinPeso++; continue; }
      ult.push(u.valor!);
      comps.push({ ...comparar(base.hist, a.id, u.fecha, u.regs), lote: a.lote || 'Sin tropa' });
    }
    const r = resumirGrupo(comps);
    const porTropa = new Map<string, Comparacion[]>();
    for (const x of comps) if (x.estado === 'comparable') porTropa.set(x.lote, [...(porTropa.get(x.lote) ?? []), x]);
    const gdpTropa = [...porTropa.entries()].map(([t, l]) => ({ t, n: l.length, gdp: resumirGrupo(l).gdpProm! })).sort((a, b) => b.gdp - a.gdp);
    const evol = evolucionPromedio(base.validos, base.hist, (x) => base.activo(x.animal) && (!desde || x.fecha >= desde) && (!hasta || x.fecha <= hasta) && (!tropa || base.tropaDe(x.animal, x.fecha) === tropa));
    return {
      conPeso: ult.length, sinPeso, total: activos.length,
      promedio: ult.length ? Math.round((ult.reduce((p, q) => p + q, 0) / ult.length) * 10) / 10 : null,
      r, gdpTropa, evol,
    };
  }, [datos.animales, base, desde, hasta, tropa]);
  const ultimo = base.trabajos.find((t) => t.pesados > 0 && (!hasta || (t.fecha ?? '') <= hasta));
  const maxAbs = Math.max(0.001, ...c.gdpTropa.map((x) => Math.abs(x.gdp)));
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div className="tarjeta selector-trabajo filtro-pesajes">
        <FiltroPeriodo desdeTxt={desdeTxt} hastaTxt={hastaTxt} setDesde={setDesdeTxt} setHasta={setHastaTxt} hoy={datos.hoy} />
        <label className="campo-selector fila-corta" style={{ flex: '1 1 220px' }}><span>Tropa</span>
          <select value={tropa} onChange={(e) => setTropa(e.currentTarget.value)}><option value="">Todo el hato</option>{tropas.map((t) => <option key={t}>{t}</option>)}</select>
        </label>
        <span className="suave" style={{ flexBasis: '100%' }}>Solo animales activos. {desde || hasta ? 'Con fechas: el último peso de cada animal dentro del período.' : 'Sin fechas: el último peso de cada animal.'}</span>
      </div>
      <div className="cuadros-pesos">
        <div className="cuadro destacado"><span className="k">Peso promedio actual</span><span className="v">{kg(c.promedio)}</span><span className="d">Último peso de {num(c.conPeso)} animales</span></div>
        <div className="cuadro destacado"><span className="k">Ganancia diaria promedio</span><span className={'v ' + claseSigno(c.r.gdpProm)}>{gdpTxt(c.r.gdpProm)}</span><span className="d">{num(c.r.comparables)} animales con dos pesos o más</span></div>
        <div className="cuadro"><span className="k">Con al menos un peso</span><span className="v">{num(c.conPeso)}</span><span className="d">De {num(c.total)} activos{tropa ? ` en ${tropa}` : ''}</span></div>
        <div className="cuadro"><span className="k">Sin ningún peso</span><span className="v">{num(c.sinPeso)}</span><span className="d">Nunca se pesaron</span></div>
        <div className="cuadro"><span className="k">Entre sus dos últimos pesos</span><span className="v"><span className="sube">▲ {num(c.r.aumentaron)}</span> · <span className="baja">▼ {num(c.r.disminuyeron)}</span> · = {num(c.r.sinVariacion)}</span><span className="d">Aumentaron · disminuyeron · sin variación</span></div>
        {ultimo && (
          <button className="cuadro boton-cuadro" onClick={() => abrirTrabajo(ultimo.nombre)}>
            <span className="k">Último trabajo de pesaje</span><span className="v chico">{ultimo.nombre}</span>
            <span className="d">{fmt(ultimo.fecha)} · {num(ultimo.pesados)} pesados · {kg(ultimo.promedio)} · ver ›</span>
          </button>
        )}
      </div>
      <div className="dos-col-pesos">
        <div className="tarjeta">
          <GraficoLinea titulo="Evolución del peso promedio (kg)" unidad="kg" alto={220}
            puntos={c.evol.map((p) => ({ fecha: p.fecha, valor: p.promedio, detalle: `${fmt(p.fecha)} · ${p.trabajo}: ${kg(p.promedio)} de ${num(p.n)} ${p.n === 1 ? 'animal' : 'animales'}` }))} />
          <span className="suave">Un punto por trabajo de pesaje, con cuántos animales se calculó (los grupos cambian de un trabajo a otro).</span>
        </div>
        <div className="tarjeta" style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <span className="grafico-titulo">Ganancia diaria promedio por tropa</span>
          {!c.gdpTropa.length && <p className="suave" style={{ margin: 0 }}>Ninguna tropa con animales de dos pesos o más.</p>}
          <div className="barras-gdp">
            {c.gdpTropa.map((x) => (
              <div key={x.t} className="barra-gdp" title={`${x.t}: ${gdpTxt(x.gdp)} (promedio de ${x.n} animales)`}>
                <span className="t">{x.t}</span>
                <span className="b"><i className={x.gdp < 0 ? 'neg' : ''} style={{ width: `${(Math.abs(x.gdp) / maxAbs) * 100}%` }} /></span>
                <span className={'v ' + claseSigno(x.gdp)}>{gdpTxt(x.gdp)} <small>({num(x.n)})</small></span>
              </div>
            ))}
          </div>
          <span className="suave">Tropa de hoy · último peso de cada animal contra el anterior · entre paréntesis, cuántos animales.</span>
        </div>
      </div>
    </div>
  );
}
