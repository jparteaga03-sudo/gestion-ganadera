// Resultado de un grupo de pesos (un trabajo de pesaje o una tropa en un período): cuadros arriba, cada animal con su
// comparación automática contra su propio peso anterior, y los rankings de ganancia diaria. Los animales con baja se
// ven en rojo y no cuentan.
import { useState } from 'react';
import type { Comparacion } from '../../../packages/reglas/src/analisisPesos.ts';
import { TEXTO_ESTADO, ranking } from '../../../packages/reglas/src/analisisPesos.ts';
import { fmt } from '../../../packages/reglas/src/texto.ts';
import TablaDatos from '../../componentes/TablaDatos.tsx';
import { libroPesos } from '../../datos/libroPesos.ts';
import { num } from '../../util.ts';
import { ChipAnimal } from '../Identidad.tsx';
import { BotonExcel } from '../sanidad/comun.tsx';
import type { BasePesos } from './base.ts';
import { claseSigno, gdpTxt, kg, kgSigno, pct, resumenSinBajas, textoDe } from './base.ts';

export function CuadrosGrupo({ comps, base, etiquetaActual = 'Peso promedio del trabajo' }: { comps: Comparacion[]; base: BasePesos; etiquetaActual?: string }) {
  const r = resumenSinBajas(comps, base.activo);
  const conBaja = comps.length - r.total;
  return (
    <>
      <div className="cuadros-pesos">
        <div className="cuadro destacado">
          <span className="k">{etiquetaActual}</span><span className="v">{kg(r.promedioTodos)}</span>
          <span className="d">{num(r.total)} {r.total === 1 ? 'animal' : 'animales'}{r.min !== null ? ` · mín. ${kg(r.min)} · máx. ${kg(r.max)}` : ''}</span>
        </div>
        <div className="cuadro destacado">
          <span className="k">Ganancia diaria promedio</span><span className={'v ' + claseSigno(r.gdpProm)}>{gdpTxt(r.gdpProm)}</span>
          <span className="d">De {num(r.comparables)} comparables{r.diasProm !== null ? ` · ${num(r.diasProm)} días en promedio desde su peso anterior` : ''}</span>
        </div>
        <div className="cuadro">
          <span className="k">Peso promedio comparable</span>
          <span className="v">{kg(r.promAnterior)} → {kg(r.promActual)}</span>
          <span className={'d ' + claseSigno(r.variacion)}>{r.variacion === null ? 'Sin animales comparables' : `${kgSigno(r.variacion)} (${pct(r.variacionPct)}) · los mismos ${num(r.comparables)} animales`}</span>
        </div>
        <div className="cuadro">
          <span className="k">Cómo les fue</span>
          <span className="v"><span className="sube">▲ {num(r.aumentaron)}</span> · <span className="baja">▼ {num(r.disminuyeron)}</span> · = {num(r.sinVariacion)}</span>
          <span className="d">Aumentaron · disminuyeron · sin variación</span>
        </div>
      </div>
      <p className="suave nota-pesos">
        {num(r.comparables)} comparables · {num(r.sinAnterior)} sin pesaje anterior (aparecen, pero no cuentan en la ganancia)
        {r.ambiguos ? ` · ${num(r.ambiguos)} para revisar (dos pesos distintos el mismo día: no se comparan)` : ''}
        {conBaja ? ` · ${num(conBaja)} con baja (en rojo, no cuentan)` : ''}.
      </p>
    </>
  );
}

const TOPES: [number | null, string][] = [[5, 'Top 5'], [10, 'Top 10'], [20, 'Top 20'], [null, 'Todos']];

export function Rankings({ comps, base }: { comps: Comparacion[]; base: BasePesos }) {
  const [n, setN] = useState<number | null>(10);
  const [orden, setOrden] = useState<'mejores' | 'menores'>('mejores');
  const l = ranking(comps.filter((c) => base.activo(c.animal)), orden, n);
  return (
    <div className="tarjeta" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      <div className="fila" style={{ gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
        <h3 style={{ margin: 0 }}>Ranking de ganancia diaria</h3>
        <span className="lotes-elegir">
          <button type="button" className={orden === 'mejores' ? 'on' : ''} onClick={() => setOrden('mejores')}>Mejores ganancias</button>
          <button type="button" className={orden === 'menores' ? 'on' : ''} onClick={() => setOrden('menores')}>Menores ganancias</button>
        </span>
        <span className="lotes-elegir">{TOPES.map(([v, t]) => <button key={t} type="button" className={n === v ? 'on' : ''} onClick={() => setN(v)}>{t}</button>)}</span>
      </div>
      <TablaDatos sinCuenta alto="420px" filas={l} clave={(c) => c.animal} vacio="Ningún animal con un peso anterior para comparar." columnas={[
        { titulo: 'Posición', num: true, valor: (c) => l.indexOf(c) + 1 },
        { titulo: 'Animal', valor: (c) => textoDe(base, c.animal), celda: (c) => { const a = base.porId.get(c.animal); return a ? <ChipAnimal a={a} /> : c.animal; } },
        { titulo: 'Peso anterior', num: true, valor: (c) => c.anterior, celda: (c) => <>{kg(c.anterior)} <span className="suave">{fmt(c.fechaAnterior)}</span></> },
        { titulo: 'Peso actual', num: true, valor: (c) => c.actual, celda: (c) => kg(c.actual) },
        { titulo: 'Ganancia total', num: true, valor: (c) => c.dif, celda: (c) => <span className={claseSigno(c.dif)}>{kgSigno(c.dif)}</span> },
        { titulo: 'Días', num: true, valor: (c) => c.dias },
        { titulo: 'Ganancia diaria', num: true, valor: (c) => c.gdp, celda: (c) => <strong className={claseSigno(c.gdp)}>{gdpTxt(c.gdp)}</strong> },
      ]} />
    </div>
  );
}

/** Cada animal del grupo con su comparación (los que no se pueden comparar también, con el porqué). */
export function TablaComparacion({ comps, base, conTropa = true }: { comps: Comparacion[]; base: BasePesos; conTropa?: boolean }) {
  return (
    <TablaDatos filas={comps} clave={(c) => c.animal} animal={(c) => base.porId.get(c.animal)} alto="560px" vacio="Ningún animal con peso." columnas={[
      { titulo: 'Animal', valor: (c) => textoDe(base, c.animal), celda: (c) => { const a = base.porId.get(c.animal); return a ? <ChipAnimal a={a} /> : c.animal; } },
      { titulo: 'N.º / lomo', valor: (c) => { const a = base.porId.get(c.animal); return a ? a.ternero || a.lomo : ''; } },
      ...(conTropa ? [{ titulo: 'Tropa ese día', valor: (c: Comparacion) => base.tropaDe(c.animal, c.fecha) }] : []),
      { titulo: 'Fecha', valor: (c) => c.fecha },
      { titulo: 'Peso', num: true, valor: (c) => c.actual, celda: (c) => (c.actual === null ? <span className="pill ambar">{c.regs.map((r) => kg(r.valor)).join(' / ')}</span> : kg(c.actual)) },
      { titulo: 'Peso anterior', num: true, valor: (c) => c.anterior, celda: (c) => kg(c.anterior) },
      { titulo: 'Fecha anterior', valor: (c) => c.fechaAnterior ?? '' },
      { titulo: 'Días', num: true, valor: (c) => c.dias },
      { titulo: 'Diferencia', num: true, valor: (c) => c.dif, celda: (c) => <span className={claseSigno(c.dif)}>{kgSigno(c.dif)}</span> },
      { titulo: 'Ganancia diaria', num: true, valor: (c) => c.gdp, celda: (c) => <strong className={claseSigno(c.gdp)}>{gdpTxt(c.gdp)}</strong> },
      { titulo: 'Comparación', valor: (c) => TEXTO_ESTADO[c.estado], celda: (c) => (c.estado === 'comparable' ? '✓' : <span className={c.estado === 'sinAnterior' ? 'suave' : 'pill ambar'}>{TEXTO_ESTADO[c.estado]}</span>) },
    ]} />
  );
}

/** Excel de un grupo: resumen, todos los animales y el ranking completo. */
export function excelGrupo(titulo: string, comps: Comparacion[], base: BasePesos, hoy: string) {
  const r = resumenSinBajas(comps, base.activo);
  const fila = (c: Comparacion) => ({
    a: base.porId.get(c.animal),
    resto: [base.tropaDe(c.animal, c.fecha), { fecha: c.fecha }, c.actual ?? c.regs.map((x) => x.valor).join(' / '), c.anterior, { fecha: c.fechaAnterior }, c.dias, c.dif, c.gdp, TEXTO_ESTADO[c.estado], base.activo(c.animal) ? '' : 'Con baja (no cuenta)'],
  });
  const titulos = ['Tropa ese día', 'Fecha', 'Peso (kg)', 'Peso anterior (kg)', 'Fecha anterior', 'Días', 'Diferencia (kg)', 'Ganancia diaria (kg/día)', 'Comparación', 'Baja'];
  return libroPesos([
    {
      nombre: 'Resumen', titulo, resumen: [
        ['Animales (sin bajas)', r.total], ['Peso promedio de todos (kg)', r.promedioTodos], ['Peso mínimo (kg)', r.min], ['Peso máximo (kg)', r.max],
        ['Comparables', r.comparables], ['Sin pesaje anterior', r.sinAnterior], ['Para revisar (dos pesos distintos el mismo día)', r.ambiguos],
        ['Peso promedio anterior comparable (kg)', r.promAnterior], ['Peso promedio actual comparable (kg)', r.promActual],
        ['Variación del peso promedio (kg)', r.variacion], ['Variación (%)', r.variacionPct], ['Ganancia diaria promedio (kg/día)', r.gdpProm],
        ['Días promedio desde el peso anterior', r.diasProm], ['Aumentaron', r.aumentaron], ['Disminuyeron', r.disminuyeron], ['Sin variación', r.sinVariacion],
      ],
    },
    { nombre: 'Animales', titulos, filas: comps.map(fila) },
    { nombre: 'Ranking', titulos: ['Posición', ...titulos], filas: ranking(comps.filter((c) => base.activo(c.animal)), 'mejores', null).map((c, i) => { const f = fila(c); return { ...f, resto: [i + 1, ...f.resto] }; }) },
  ], hoy);
}

export function BotonExcelGrupo({ titulo, comps, base, archivo, hoy }: { titulo: string; comps: Comparacion[]; base: BasePesos; archivo: string; hoy: string }) {
  return <BotonExcel armar={() => ({ nombre: `${archivo.replace(/[\\/:*?"<>|]/g, '-')}.xlsx`, datos: excelGrupo(titulo, comps, base, hoy) })} />;
}
