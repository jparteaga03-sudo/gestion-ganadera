// Panel de SANIDAD: lo que hay que mirar hoy (refuerzos que tocan, positivas por salir, terneras sin cepa 19, retiros
// y productos sin retiro anotado) y lo que toca en los próximos 30 días.
import { useMemo } from 'react';
import { refuerzos, resumirTrabajosSanidad, sinRecordatorio, textoRepetir, ultimaPrueba } from '../../../packages/reglas/src/sanidad.ts';
import { diasEntre, fmt, frases } from '../../../packages/reglas/src/texto.ts';
import type { Datos } from '../../App.tsx';
import { num } from '../../util.ts';
import { rango } from '../repro/comun.tsx';
import TablaDatos from '../../componentes/TablaDatos.tsx';
import type { IndiceSanidad } from './comun.tsx';
import { enOrdeno, esLoteAislado, esPruebaBrucelosis, relativo, retirosHoy, ternerasSinCepa19 } from './comun.tsx';

export type PestanaSan = 'panel' | 'trabajos' | 'refuerzos' | 'brucelosis' | 'retiro' | 'productos' | 'hoja';

export function PestanaPanel({ datos, ix, ir }: { datos: Datos; ix: IndiceSanidad; ir: (p: PestanaSan) => void }) {
  const hoy = datos.hoy;
  const c = useMemo(() => {
    const trabajos = resumirTrabajosSanidad(ix.resumen);
    const grupos = refuerzos(ix.resumen, ix.esActual).filter((g) => g.pendientes.length);
    const ya = grupos.filter((g) => g.toca && g.toca <= hoy);
    const pronto = grupos.filter((g) => g.toca && g.toca > hoy && diasEntre(hoy, g.toca) <= 30);
    const pruebas = ultimaPrueba(ix.resumen.filter((r) => esPruebaBrucelosis(ix, r.e)));
    const positivas = [...pruebas.values()].filter((e) => e.resultado === 'Positivo');
    const porSalir = positivas.filter((e) => ix.esActual(e.animal));
    const fueraDelLote = porSalir.filter((e) => !esLoteAislado(ix.porId.get(e.animal)?.lote ?? '')).length;
    const ordeno = porSalir.filter((e) => enOrdeno(ix.porId.get(e.animal))).length;
    const terneras = ternerasSinCepa19(datos.animales, ix, hoy);
    const ret = retirosHoy(ix, hoy);
    const sinRetiro = datos.productos.filter((p) => p.tipo !== 'Prueba' && (p.retiroLeche === null || p.retiroCarne === null));
    return {
      trabajos, ya, pronto, sinRec: sinRecordatorio(ix.resumen), porSalir, fueraDelLote, ordeno, terneras, sinRetiro,
      leche: new Set(ret.filter((r) => r.leche && enOrdeno(ix.porId.get(r.animal))).map((r) => r.animal)).size,
      carne: new Set(ret.filter((r) => r.carne).map((r) => r.animal)).size,
    };
  }, [datos, ix, hoy]);
  const de3a8 = c.terneras.sin.filter((t) => t.edad === 'de3a8').length;
  const nYa = c.ya.reduce((t, g) => t + g.pendientes.length, 0);
  const ultimo = c.trabajos[c.trabajos.length - 1];
  const Tile = ({ et, v, d, rojo, p }: { et: string; v: string; d: string; rojo?: boolean; p: PestanaSan }) => (
    <button className={'tarjeta dato tile' + (rojo ? ' rojo' : '')} onClick={() => ir(p)}>
      <span className="etiqueta">{et}</span>
      <span className="valor">{v}</span>
      <span className="detalle">{frases(d)}</span>
    </button>
  );
  const proximos = [...c.ya, ...c.pronto];
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div className="rejilla">
        <Tile et="Trabajos sanitarios" v={num(c.trabajos.length)} d={ultimo ? `El último: ${ultimo.nombre}` : 'Todavía no hay'} p="trabajos" />
        <Tile et="Refuerzos que ya tocan" v={num(c.ya.length)} d={nYa ? `${num(nYa)} aplicaciones pendientes · ${num(c.pronto.length)} más en 30 días` : `${num(c.pronto.length)} en los próximos 30 días`} rojo={c.ya.length > 0} p="refuerzos" />
        <Tile et="Positivas a brucelosis por salir" v={num(c.porSalir.length)} d={c.porSalir.length ? `${c.fueraDelLote ? num(c.fueraDelLote) + ' fuera del lote aislado · ' : 'Todas en el lote aislado · '}${num(c.ordeno)} en ordeño` : 'ninguna'} rojo={c.porSalir.length > 0} p="brucelosis" />
        <Tile et="Terneras de 3 a 8 meses sin cepa 19" v={num(de3a8)} d={`${num(c.terneras.sin.filter((t) => t.edad === 'menos3').length)} menores de 3 meses les tocará`} rojo={de3a8 > 0} p="brucelosis" />
        <Tile et="Con retiro hoy" v={num(c.leche + c.carne)} d={`Leche: ${num(c.leche)} en ordeño · Carne: ${num(c.carne)}`} p="retiro" />
        <Tile et="Productos sin retiro anotado" v={num(c.sinRetiro.length)} d="Anótalo en Productos (0 si no tiene)" rojo={c.sinRetiro.length > 0} p="productos" />
      </div>

      <div className="tarjeta" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <h2>Lo que toca volver a aplicar</h2>
        {!proximos.length && <p className="muted" style={{ margin: 0 }}>Nada en los próximos 30 días.</p>}
        {proximos.length > 0 && (
          <TablaDatos
            filas={proximos} clave={(g) => g.trabajo + g.producto} alto="50vh" alFila={() => ir('refuerzos')}
            columnas={[
              { titulo: 'Producto', valor: (g) => ix.nombre(g.producto), celda: (g) => <><strong>{ix.nombre(g.producto)}</strong><div className="suave">{textoRepetir(g.dias)}</div></> },
              { titulo: 'Trabajo en que se aplicó', valor: (g) => g.trabajo, celda: (g) => <>{g.trabajo}<div className="suave">{rango(g.desde, g.hasta)}</div></> },
              { titulo: 'Desde cuándo toca', valor: (g) => g.toca ?? '', celda: (g) => <>{fmt(g.toca)} <span className="suave">({relativo(g.toca, hoy)})</span></>, clase: (g) => (g.toca && g.toca <= hoy ? 'resultado mal' : '') },
              { titulo: 'Animales', valor: (g) => g.pendientes.length, celda: (g) => num(g.pendientes.length), num: true },
            ]}
          />
        )}
        {c.sinRec.length > 0 && (
          <div className="aviso info">
            <span>
              <strong>{num(c.sinRec.length)} {c.sinRec.length === 1 ? 'producto de un trabajo no tiene' : 'productos de los trabajos no tienen'} «¿cuándo volver a aplicar?».</strong>{' '}
              Mientras no se conteste, no aparecen aquí.
            </span>
            <div><button className="boton chico" onClick={() => ir('refuerzos')}>Contestarlo en Refuerzos</button></div>
          </div>
        )}
      </div>
    </div>
  );
}
