// HISTORIAL INDIVIDUAL (01/12/2026): los pesos de un animal en orden cronológico, sin importar el trabajo donde se
// tomaron, con la tropa que tenía ese día, la diferencia y la ganancia diaria; y la comparación de varios animales en
// un mismo gráfico.
import { useMemo, useState } from 'react';
import type { FilaHistorial } from '../../../packages/reglas/src/analisisPesos.ts';
import { historialDe } from '../../../packages/reglas/src/analisisPesos.ts';
import { fmt } from '../../../packages/reglas/src/texto.ts';
import type { Datos } from '../../App.tsx';
import { COLORES_SERIES, GraficoLineas } from '../../componentes/Graficos.tsx';
import TablaDatos from '../../componentes/TablaDatos.tsx';
import { libroPesos } from '../../datos/libroPesos.ts';
import { num } from '../../util.ts';
import { ChipAnimal, coincideAnimal, puntajeAnimal, textoAnimal } from '../Identidad.tsx';
import { Buscador, descripcionAnimal } from '../repro/comun.tsx';
import { BotonExcel } from '../sanidad/comun.tsx';
import type { BasePesos } from './base.ts';
import { claseSigno, gdpTxt, kg, kgSigno } from './base.ts';

const MAX_COMPARAR = 8;

export function HistorialIndividual({ datos, base }: { datos: Datos; base: BasePesos }) {
  const [q, setQ] = useState('');
  const [elegidos, setElegidos] = useState<string[]>([]);
  const encontrados = useMemo(() => {
    if (!q.trim()) return [];
    return datos.animales.filter((a) => coincideAnimal(a, q))
      .sort((x, y) => puntajeAnimal(x, q) - puntajeAnimal(y, q) || Number(y.estado === 'Activo') - Number(x.estado === 'Activo'));
  }, [q, datos.animales]);
  const principal = elegidos[0] ? base.porId.get(elegidos[0]) : null;
  const filas = principal ? historialDe(base.hist, principal.id) : [];
  const claros = filas.filter((f) => f.valor !== null);
  const u = claros[claros.length - 1];
  const ant = claros[claros.length - 2];
  const elegir = (id: string, sumar: boolean) => {
    setElegidos((l) => (sumar ? (l.includes(id) ? l.filter((x) => x !== id) : [...l, id].slice(0, MAX_COMPARAR)) : [id, ...l.filter((x) => x !== id).slice(0, MAX_COMPARAR - 1)].slice(0, l.length > 1 ? MAX_COMPARAR : 1)));
  };
  const series = elegidos.map((id, k) => {
    const a = base.porId.get(id);
    const l = historialDe(base.hist, id).filter((f) => f.valor !== null);
    return { nombre: a ? textoAnimal(a) : id, color: COLORES_SERIES[k % COLORES_SERIES.length], puntos: l.map((f) => ({ fecha: f.fecha, valor: f.valor!, detalle: `${fmt(f.fecha)}: ${kg(f.valor)} · ${f.trabajo}${f.gdp !== null ? ` · ${gdpTxt(f.gdp)}` : ''}` })) };
  });
  return (
    <div className="repro-hoja">
      <div className="tarjeta repro-lista">
        <Buscador q={q} setQ={setQ} autoFocus />
        {!q.trim() && <p className="suave" style={{ margin: 0 }}>Busca por chip, últimos 4, N.º de ternero, lomo, registro o nombre. Con «+ Comparar» sumas otro animal al gráfico (hasta {MAX_COMPARAR}).</p>}
        {q.trim() && !encontrados.length && <p className="muted" style={{ margin: 0 }}>Ningún animal coincide con «{q.trim()}».</p>}
        <div className="lista-animales">
          {encontrados.slice(0, 60).map((a) => {
            const n = (base.hist.get(a.id) ?? []).length;
            return (
              <div key={a.id} className={'fila-elegir' + (elegidos.includes(a.id) ? ' sel' : '')}>
                <button onClick={() => elegir(a.id, false)}>
                  <ChipAnimal a={a} sinLapiz />
                  <span className="suave" style={{ textAlign: 'right' }}>{a.lote}<br />{n ? `${num(n)} ${n === 1 ? 'pesaje' : 'pesajes'}` : 'sin pesos'}</span>
                </button>
                {elegidos.length > 0 && !elegidos.includes(a.id) && <button className="boton chico" onClick={() => elegir(a.id, true)} title="Sumar al gráfico">+ Comparar</button>}
              </div>
            );
          })}
        </div>
      </div>
      <div className="tarjeta" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        {!principal && <p className="muted" style={{ margin: 0 }}>Elige un animal de la lista.</p>}
        {principal && (
          <>
            <div className="fila" style={{ justifyContent: 'space-between', gap: 10, flexWrap: 'wrap', alignItems: 'flex-start' }}>
              <div>
                <h2 style={{ margin: 0 }}><ChipAnimal a={principal} grande /></h2>
                <span className="muted">{descripcionAnimal(principal)} · Tropa de hoy: {principal.lote || '—'}</span>
              </div>
              <BotonExcel armar={() => ({ nombre: `Pesos de ${textoAnimal(principal).replace(/[\\/:*?"<>|]/g, '-')}.xlsx`, datos: libroPesos([{ nombre: 'Pesos', titulos: ['Fecha', 'Trabajo', 'Tropa ese día', 'Peso (kg)', 'Diferencia (kg)', 'Días', 'Ganancia diaria (kg/día)'], filas: filas.map((f) => ({ a: principal, resto: [{ fecha: f.fecha }, f.trabajo, base.tropaDe(principal.id, f.fecha), f.valor ?? f.regs.map((r) => r.valor).join(' / '), f.dif, f.dias, f.gdp] })) }], datos.hoy) })} />
            </div>
            <div className="cuadros-pesos">
              <div className="cuadro destacado"><span className="k">Último peso</span><span className="v">{kg(u?.valor)}</span><span className="d">{u ? fmt(u.fecha) : 'Sin pesos'}</span></div>
              <div className="cuadro"><span className="k">Peso anterior</span><span className="v">{kg(ant?.valor)}</span><span className="d">{ant ? fmt(ant.fecha) : 'Solo un pesaje'}</span></div>
              <div className="cuadro"><span className="k">Diferencia</span><span className={'v ' + claseSigno(u?.dif)}>{kgSigno(u?.dif)}</span><span className="d">{u?.dias ? `En ${num(u.dias)} días` : ''}</span></div>
              <div className="cuadro"><span className="k">Ganancia diaria</span><span className={'v ' + claseSigno(u?.gdp)}>{gdpTxt(u?.gdp)}</span><span className="d">Desde el pesaje anterior</span></div>
              <div className="cuadro"><span className="k">Registros de peso</span><span className="v">{num(filas.length)}</span><span className="d">{filas.some((f) => f.ambiguo) ? 'Hay un día con dos pesos distintos' : 'En orden cronológico'}</span></div>
            </div>
            {elegidos.length > 1 && (
              <div className="fila" style={{ gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
                <span className="etiqueta-seccion">Comparando</span>
                {elegidos.map((id, k) => { const a = base.porId.get(id); return <span key={id} className="pill" style={{ borderLeft: `4px solid ${COLORES_SERIES[k % COLORES_SERIES.length]}` }}>{a ? textoAnimal(a) : id} <button className="boton-x" onClick={() => setElegidos((l) => l.filter((x) => x !== id))} aria-label="Quitar">×</button></span>; })}
              </div>
            )}
            <GraficoLineas titulo={elegidos.length > 1 ? 'Evolución del peso (kg)' : `Evolución del peso (${num(claros.length)} pesajes)`} unidad="kg" alto={240} series={series} />
            <TablaDatos sinCuenta filas={[...filas].reverse()} clave={(f) => f.fecha} vacio="Este animal no tiene pesos." alto="420px" columnas={[
              { titulo: 'Fecha', valor: (f: FilaHistorial) => f.fecha },
              { titulo: 'Trabajo', valor: (f) => f.trabajo },
              { titulo: 'Tropa ese día', valor: (f) => base.tropaDe(principal.id, f.fecha) },
              { titulo: 'Peso', num: true, valor: (f) => f.valor, celda: (f) => (f.ambiguo ? <span className="pill ambar" title="Dos pesos distintos el mismo día: revisa cuál es el correcto">{f.regs.map((r) => kg(r.valor)).join(' / ')}</span> : kg(f.valor)) },
              { titulo: 'Diferencia', num: true, valor: (f) => f.dif, celda: (f) => <span className={claseSigno(f.dif)}>{kgSigno(f.dif)}</span> },
              { titulo: 'Días', num: true, valor: (f) => f.dias },
              { titulo: 'Ganancia diaria', num: true, valor: (f) => f.gdp, celda: (f) => <strong className={claseSigno(f.gdp)}>{gdpTxt(f.gdp)}</strong> },
            ]} />
          </>
        )}
      </div>
    </div>
  );
}
