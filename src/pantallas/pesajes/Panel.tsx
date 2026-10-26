// Panel de PESAJES: cuántos animales tienen peso, el último pesaje, el último Día 0, los que nunca se pesaron y los que
// bajaron de peso entre sus dos últimos pesajes.
import { useMemo } from 'react';
import { resumirTrabajosPesos, ultimoPeso } from '../../../packages/reglas/src/pesajes.ts';
import { diasEntre, fmt, frases } from '../../../packages/reglas/src/texto.ts';
import type { Datos } from '../../App.tsx';
import { conBaja } from '../../datos/identidad.ts';
import { num } from '../../util.ts';
import TablaDatos from '../../componentes/TablaDatos.tsx';
import { ChipAnimal, textoAnimal } from '../Identidad.tsx';
import { rango } from '../repro/comun.tsx';
import type { IndicePesos } from './comun.tsx';
import { gananciaTxt } from './comun.tsx';
import { GraficoLinea } from '../../componentes/Graficos.tsx';

export type PestanaPes = 'panel' | 'trabajos' | 'dia0' | 'hoja' | 'planes';

export function PestanaPanel({ datos, ix, ir }: { datos: Datos; ix: IndicePesos; ir: (p: PestanaPes) => void }) {
  const hoy = datos.hoy;
  const c = useMemo(() => {
    const trabajos = resumirTrabajosPesos(ix.resumen);
    const pesajes = trabajos.filter((t) => t.pesados > 0);
    const dias0 = trabajos.filter((t) => Object.keys(t.calificaciones).length > 0);
    const actuales = datos.animales.filter((a) => !conBaja(a));
    const conPeso: { id: string; ultimo: string; valor: number; ganancia: number | null; dias: number; anterior: { fecha: string; valor: number } | null }[] = [];
    const sinPeso: typeof actuales = [];
    for (const a of actuales) {
      const u = ultimoPeso((ix.porAnimal.get(a.id) ?? []).map((e) => ({ ...e, animal: e.animalId })));
      if (!u) sinPeso.push(a);
      else conPeso.push({ id: a.id, ultimo: u.ultimo.fecha, valor: u.ultimo.valor, ganancia: u.ganancia, dias: diasEntre(u.ultimo.fecha, hoy), anterior: u.anterior ? { fecha: u.anterior.fecha, valor: u.anterior.valor } : null });
    }
    const bajaron = conPeso.filter((x) => x.ganancia !== null && x.ganancia < 0).sort((x, y) => (x.ganancia ?? 0) - (y.ganancia ?? 0));
    const viejos = conPeso.filter((x) => x.dias > 90).length;
    const ultimoD0 = dias0[dias0.length - 1];
    const entran = ultimoD0 ? datos.trabajos.filter((e) => e.trabajo === ultimoD0.nombre && e.tipo === 'calificacion' && e.resultado !== 'Refugada').length : 0;
    const porTropa = new Map<string, { n: number; suma: number; conG: number; sumaG: number }>();
    for (const x of conPeso) {
      const lote = ix.porId.get(x.id)?.lote || 'Sin tropa';
      const t = porTropa.get(lote) ?? { n: 0, suma: 0, conG: 0, sumaG: 0 };
      t.n++; t.suma += x.valor;
      if (x.ganancia !== null) { t.conG++; t.sumaG += x.ganancia; }
      porTropa.set(lote, t);
    }
    const tropas = [...porTropa.entries()].map(([lote, t]) => ({ lote, n: t.n, promedio: t.suma / t.n, ganancia: t.conG ? t.sumaG / t.conG : null, conG: t.conG }))
      .sort((a, b) => (b.ganancia ?? -99) - (a.ganancia ?? -99));
    return { trabajos, pesajes, dias0, actuales, conPeso, sinPeso, bajaron, viejos, ultimoD0, entran, tropas };
  }, [datos, ix, hoy]);
  const ultimo = c.pesajes[c.pesajes.length - 1];
  const Tile = ({ et, v, d, rojo, p }: { et: string; v: string; d: string; rojo?: boolean; p: PestanaPes }) => (
    <button className={'tarjeta dato tile' + (rojo ? ' rojo' : '')} onClick={() => ir(p)}>
      <span className="etiqueta">{et}</span>
      <span className="valor">{v}</span>
      <span className="detalle">{frases(d)}</span>
    </button>
  );
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div className="rejilla">
        <Tile et="Animales con peso" v={num(c.conPeso.length)} d={`de ${num(c.actuales.length)} en el hato · ${num(c.viejos)} con el último peso de hace más de 90 días`} p="hoja" />
        <Tile et="Último pesaje" v={ultimo ? num(ultimo.pesados) : '—'} d={ultimo ? `${ultimo.nombre} · Promedio ${num(ultimo.promedio ?? 0, 1)} kg` : 'todavía no hay'} p="trabajos" />
        <Tile et="Último Día 0" v={c.ultimoD0 ? num(c.entran) : '—'} d={c.ultimoD0 ? `Entran al pre-servicio de ${num(Object.values(c.ultimoD0.calificaciones).reduce((a, b) => a + b, 0))} calificadas · ${rango(c.ultimoD0.desde, c.ultimoD0.hasta)}` : 'Sin calificaciones'} p="dia0" />
        <Tile et="Bajaron de peso" v={num(c.bajaron.length)} d="Entre sus dos últimos pesajes" rojo={c.bajaron.length > 0} p="hoja" />
        <Tile et="Nunca se pesaron" v={num(c.sinPeso.length)} d="Animales del hato sin ningún peso" p="hoja" />
        <Tile et="Trabajos" v={num(c.trabajos.length)} d={`${num(c.pesajes.length)} pesajes · ${num(c.dias0.length)} ${c.dias0.length === 1 ? 'Día 0' : 'Días 0'}`} p="trabajos" />
      </div>

      <div className="fila" style={{ alignItems: 'stretch' }}>
        <div className="tarjeta" style={{ flex: '1 1 380px' }}>
          <GraficoLinea titulo="Peso promedio en cada pesaje (kg)" unidad="kg" puntos={c.pesajes.filter((t) => t.desde && t.promedio !== null).map((t) => ({ fecha: t.desde!, valor: t.promedio!, detalle: `${t.nombre}: ${num(t.promedio ?? 0, 1)} kg de promedio en ${num(t.pesados)} animales` }))} />
          <span className="suave">Cada pesaje junta animales distintos (terneros, vacas…): mira la tendencia de una misma tropa en «Ganancia por tropa».</span>
        </div>
        <div className="tarjeta" style={{ flex: '1 1 380px', display: 'flex', flexDirection: 'column', gap: 8 }}>
          <h2>Ganancia por tropa</h2>
          <TablaDatos sinCuenta alto="300px" filas={c.tropas} clave={(t) => t.lote} columnas={[
            { titulo: 'Tropa', valor: (t) => t.lote },
            { titulo: 'Con peso', num: true, valor: (t) => t.n },
            { titulo: 'Peso promedio', num: true, valor: (t) => t.promedio, celda: (t) => `${num(t.promedio, 1)} kg` },
            { titulo: 'Ganancia diaria promedio', num: true, valor: (t) => t.ganancia, celda: (t) => (t.ganancia === null ? '—' : `${gananciaTxt(t.ganancia)} (${num(t.conG)})`), clase: (t) => (t.ganancia !== null && t.ganancia < 0 ? 'resultado mal' : '') },
          ]} />
          <span className="suave">Ganancia entre los dos últimos pesos de cada animal de la tropa (de los que tienen dos).</span>
        </div>
      </div>

      <div className="tarjeta" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <h2>Los que bajaron de peso</h2>
        {!c.bajaron.length && <p className="muted" style={{ margin: 0 }}>Ningún animal del hato bajó de peso entre sus dos últimos pesajes.</p>}
        {c.bajaron.length > 0 && (
          <TablaDatos filas={c.bajaron} clave={(x) => x.id} alFila={() => ir('hoja')} columnas={[
            { titulo: 'Animal', valor: (x) => { const a = ix.porId.get(x.id); return a ? textoAnimal(a) : ''; }, celda: (x) => { const a = ix.porId.get(x.id); return a ? <ChipAnimal a={a} /> : '—'; } },
            { titulo: 'Categoría', valor: (x) => ix.porId.get(x.id)?.categoria ?? '' },
            { titulo: 'Lote', valor: (x) => ix.porId.get(x.id)?.lote ?? '' },
            { titulo: 'Peso anterior', num: true, valor: (x) => x.anterior?.valor ?? null, celda: (x) => (x.anterior ? <>{num(x.anterior.valor, 1).replace(',0', '')} kg <span className="suave">({fmt(x.anterior.fecha)})</span></> : '') },
            { titulo: 'Último peso', num: true, valor: (x) => x.valor, celda: (x) => <>{num(x.valor, 1).replace(',0', '')} kg <span className="suave">({fmt(x.ultimo)})</span></> },
            { titulo: 'Fecha último', valor: (x) => x.ultimo, celda: (x) => fmt(x.ultimo) },
            { titulo: 'Ganancia diaria', num: true, valor: (x) => x.ganancia, clase: () => 'resultado mal', celda: (x) => <>{gananciaTxt(x.ganancia)}{x.anterior ? <span className="suave"> · {num(diasEntre(x.anterior.fecha, x.ultimo))} días</span> : null}</> },
          ]} />
        )}
        {c.bajaron.length > 0 && <span className="suave">Entre pesajes muy seguidos (menos de 15 días) una diferencia chica puede ser de la balanza o de lo que comió ese día; mira la hoja de pesos antes de decidir.</span>}
      </div>

      <div className="tarjeta" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <h2>Trabajos</h2>
        <TablaDatos sinCuenta alto="480px" filas={[...c.trabajos].reverse()} clave={(t) => t.nombre} alFila={(t) => ir(Object.keys(t.calificaciones).length ? 'dia0' : 'trabajos')} columnas={[
          { titulo: 'Trabajo', valor: (t) => t.nombre, celda: (t) => <strong>{t.nombre}</strong> },
          { titulo: 'Fechas', valor: (t) => t.desde, celda: (t) => rango(t.desde, t.hasta) },
          { titulo: 'Animales', num: true, valor: (t) => t.animales, celda: (t) => num(t.animales) },
          { titulo: 'Qué tiene', valor: (t) => [
            t.pesados ? `${num(t.pesados)} pesos · Promedio ${num(t.promedio ?? 0, 1)} kg` : '',
            t.conCc ? `CC ${num(t.promedioCc ?? 0, 1)}` : '',
            Object.keys(t.calificaciones).length ? Object.entries(t.calificaciones).map(([k, n]) => `${k} ${num(n)}`).join(' · ') : '',
            Object.keys(t.asistencias).length ? Object.entries(t.asistencias).map(([k, n]) => `${k.toLowerCase()} ${num(n)}`).join(' · ') : '',
          ].filter(Boolean).join(' · ') },
        ]} />
      </div>
    </div>
  );
}
