// Panel de PESAJES: cuántos animales tienen peso, el último pesaje, el último Día 0, los que nunca se pesaron y los que
// bajaron de peso entre sus dos últimos pesajes.
import { useMemo } from 'react';
import { resumirTrabajosPesos, ultimoPeso } from '../../../packages/reglas/src/pesajes.ts';
import { diasEntre, fmt } from '../../../packages/reglas/src/texto.ts';
import type { Datos } from '../../App.tsx';
import { conBaja } from '../../datos/identidad.ts';
import { num } from '../../util.ts';
import { ChipAnimal } from '../Identidad.tsx';
import { rango } from '../repro/comun.tsx';
import type { IndicePesos } from './comun.tsx';
import { gananciaTxt } from './comun.tsx';

export type PestanaPes = 'panel' | 'trabajos' | 'dia0' | 'hoja';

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
    return { trabajos, pesajes, dias0, actuales, conPeso, sinPeso, bajaron, viejos, ultimoD0, entran };
  }, [datos, ix, hoy]);
  const ultimo = c.pesajes[c.pesajes.length - 1];
  const Tile = ({ et, v, d, rojo, p }: { et: string; v: string; d: string; rojo?: boolean; p: PestanaPes }) => (
    <button className={'tarjeta dato tile' + (rojo ? ' rojo' : '')} onClick={() => ir(p)}>
      <span className="etiqueta">{et}</span>
      <span className="valor">{v}</span>
      <span className="detalle">{d}</span>
    </button>
  );
  const MAX = 30;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div className="rejilla">
        <Tile et="Animales con peso" v={num(c.conPeso.length)} d={`de ${num(c.actuales.length)} en el hato · ${num(c.viejos)} con el último peso de hace más de 90 días`} p="hoja" />
        <Tile et="Último pesaje" v={ultimo ? num(ultimo.pesados) : '—'} d={ultimo ? `${ultimo.nombre} · promedio ${num(ultimo.promedio ?? 0, 1)} kg` : 'todavía no hay'} p="trabajos" />
        <Tile et="Último Día 0" v={c.ultimoD0 ? num(c.entran) : '—'} d={c.ultimoD0 ? `entran al pre-servicio de ${num(Object.values(c.ultimoD0.calificaciones).reduce((a, b) => a + b, 0))} calificadas · ${rango(c.ultimoD0.desde, c.ultimoD0.hasta)}` : 'sin calificaciones'} p="dia0" />
        <Tile et="Bajaron de peso" v={num(c.bajaron.length)} d="entre sus dos últimos pesajes" rojo={c.bajaron.length > 0} p="hoja" />
        <Tile et="Nunca se pesaron" v={num(c.sinPeso.length)} d="animales del hato sin ningún peso" p="hoja" />
        <Tile et="Trabajos" v={num(c.trabajos.length)} d={`${num(c.pesajes.length)} pesajes · ${num(c.dias0.length)} ${c.dias0.length === 1 ? 'Día 0' : 'Días 0'}`} p="trabajos" />
      </div>

      <div className="tarjeta" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <h2>Los que bajaron de peso</h2>
        {!c.bajaron.length && <p className="muted" style={{ margin: 0 }}>Ningún animal del hato bajó de peso entre sus dos últimos pesajes.</p>}
        {c.bajaron.length > 0 && (
          <table className="tabla compacta">
            <thead><tr><th>Animal</th><th>Categoría · lote</th><th>Peso anterior</th><th>Último peso</th><th>Ganancia diaria</th></tr></thead>
            <tbody>
              {c.bajaron.slice(0, MAX).map((x) => {
                const a = ix.porId.get(x.id);
                return (
                  <tr key={x.id} onClick={() => ir('hoja')}>
                    <td>{a ? <ChipAnimal a={a} /> : '—'}</td>
                    <td>{a ? [a.categoria, a.lote].filter(Boolean).join(' · ') : ''}</td>
                    <td>{x.anterior ? <>{num(x.anterior.valor, 1).replace(',0', '')} kg <span className="suave">({fmt(x.anterior.fecha)})</span></> : ''}</td>
                    <td>{num(x.valor, 1).replace(',0', '')} kg <span className="suave">({fmt(x.ultimo)})</span></td>
                    <td className="resultado mal">{gananciaTxt(x.ganancia)}{x.anterior ? <span className="suave"> · {num(diasEntre(x.anterior.fecha, x.ultimo))} días</span> : null}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
        {c.bajaron.length > MAX && <span className="suave">Se muestran los primeros {num(MAX)} de {num(c.bajaron.length)}.</span>}
        {c.bajaron.length > 0 && <span className="suave">Entre pesajes muy seguidos (menos de 15 días) una diferencia chica puede ser de la balanza o de lo que comió ese día; mira la hoja de pesos antes de decidir.</span>}
      </div>

      <div className="tarjeta" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <h2>Trabajos</h2>
        <table className="tabla compacta">
          <thead><tr><th>Trabajo</th><th>Fechas</th><th className="num">Animales</th><th>Qué tiene</th></tr></thead>
          <tbody>
            {[...c.trabajos].reverse().map((t) => (
              <tr key={t.nombre} onClick={() => ir(Object.keys(t.calificaciones).length ? 'dia0' : 'trabajos')}>
                <td><strong>{t.nombre}</strong></td>
                <td>{rango(t.desde, t.hasta)}</td>
                <td className="num">{num(t.animales)}</td>
                <td>
                  {[
                    t.pesados ? `${num(t.pesados)} pesos · promedio ${num(t.promedio ?? 0, 1)} kg` : '',
                    t.conCc ? `CC ${num(t.promedioCc ?? 0, 1)}` : '',
                    Object.keys(t.calificaciones).length ? Object.entries(t.calificaciones).map(([k, n]) => `${k} ${num(n)}`).join(' · ') : '',
                    Object.keys(t.asistencias).length ? Object.entries(t.asistencias).map(([k, n]) => `${k.toLowerCase()} ${num(n)}`).join(' · ') : '',
                  ].filter(Boolean).join(' · ')}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
