// Lo de leche que se usa en varias pantallas: la producción de una vaca (cuadros, gráfica y sus controles).
import type { EventoLeche } from '../../../packages/reglas/src/leche.ts';
import { ESTADO_PRODUCCION, diasEnLeche, estadisticaVaca, ultimoPartoHasta } from '../../../packages/reglas/src/leche.ts';
import { fmt } from '../../../packages/reglas/src/texto.ts';
import type { EventoTrabajo } from '../../datos/tipos.ts';
import { num } from '../../util.ts';
import { GraficoLinea } from '../../componentes/Graficos.tsx';

export const litrosTxt = (v: number | null | undefined) => (v === null || v === undefined ? '—' : `${num(v, 1).replace(',0', '')} L`);
const n = (v: unknown) => (typeof v === 'number' ? v : null);

export const aLeche = (e: EventoTrabajo): EventoLeche => ({ animalId: e.animalId, fecha: e.fecha, valor: e.valor, texto: e.texto, datos: e.datos ?? null });

/** La producción de una vaca: último control, promedio y máximo en producción, la curva y cada control (con sus días en leche si se pasan sus partos). */
export function LecheDeVaca({ eventos, compacta = false, partos, quitar }: { eventos: EventoTrabajo[]; compacta?: boolean; partos?: (string | null | undefined)[]; /** «Quitar de este control» en cada fila. */ quitar?: (e: EventoTrabajo) => void }) {
  const evs = eventos.filter((e) => e.tipo === 'leche').sort((a, b) => (a.fecha ?? '').localeCompare(b.fecha ?? ''));
  if (!evs.length) return <p className="muted" style={{ margin: 0 }}>Sin controles lecheros.</p>;
  const st = estadisticaVaca(evs.map(aLeche));
  const u = evs[evs.length - 1];
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div className="cuadros-dato">
        <div className="cuadro"><span className="k">Último control</span><span className="v">{u.texto === ESTADO_PRODUCCION ? litrosTxt(u.valor) : u.texto || '—'}</span><span className="d">{fmt(u.fecha)}</span></div>
        <div className="cuadro"><span className="k">Promedio en producción</span><span className="v">{litrosTxt(st.promedio)}</span><span className="d">por día</span></div>
        <div className="cuadro"><span className="k">Máximo</span><span className="v">{litrosTxt(st.maximo)}</span><span className="d">{num(st.controles)} {st.controles === 1 ? 'control' : 'controles'}</span></div>
      </div>
      <GraficoLinea
        titulo="Litros por día en cada control" unidad="L" desdeCero alto={compacta ? 120 : 160}
        puntos={evs.filter((e) => e.fecha).map((e) => ({
          fecha: e.fecha!, valor: e.valor ?? 0,
          detalle: `${fmt(e.fecha)}: ${e.texto === ESTADO_PRODUCCION ? `${litrosTxt(e.valor)} (mañana ${litrosTxt(n(e.datos?.am))} · tarde ${litrosTxt(n(e.datos?.pm))})` : e.texto || 'sin dato'}`,
        }))}
      />
      {!compacta && (
        <table className="tabla-mini">
          <thead><tr><th>Fecha</th>{partos && <th className="num">Días en leche</th>}<th>Estado</th><th className="num">Mañana</th><th className="num">Tarde</th><th className="num">Total</th><th>Trabajo</th>{quitar && <th />}</tr></thead>
          <tbody>
            {[...evs].reverse().map((e) => (
              <tr key={e.id}><td>{fmt(e.fecha)}</td>{partos && <td className="num">{e.fecha && e.texto === ESTADO_PRODUCCION ? (diasEnLeche(ultimoPartoHasta(partos, e.fecha), e.fecha) ?? '—') : ''}</td>}<td>{e.texto}</td><td className="num">{litrosTxt(n(e.datos?.am))}</td><td className="num">{litrosTxt(n(e.datos?.pm))}</td><td className="num"><strong>{litrosTxt(e.valor)}</strong></td><td className="suave">{e.trabajo}</td>{quitar && <td><button className="boton chico" onClick={() => quitar(e)}>Quitar de este control…</button></td>}</tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
