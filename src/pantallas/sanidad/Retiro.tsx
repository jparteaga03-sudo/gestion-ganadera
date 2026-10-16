// Tratamientos y retiro: hasta cuándo no va la leche (vacas en ordeño) o la carne de cada animal tratado, según el retiro
// anotado en Productos, y la lista de tratamientos.
import { useMemo, useState } from 'react';
import { fmt } from '../../../packages/reglas/src/texto.ts';
import type { Datos } from '../../App.tsx';
import { num } from '../../util.ts';
import { ChipAnimal, coincideAnimal } from '../Identidad.tsx';
import { Buscador } from '../repro/comun.tsx';
import type { IndiceSanidad } from './comun.tsx';
import { enOrdeno, fechaTxt, relativo, retirosHoy } from './comun.tsx';

export function PestanaRetiro({ datos, ix, irProductos }: { datos: Datos; ix: IndiceSanidad; irProductos: () => void }) {
  const hoy = datos.hoy;
  const [q, setQ] = useState('');
  const [prod, setProd] = useState('');
  const ret = useMemo(() => retirosHoy(ix, hoy), [ix, hoy]);
  const tratamientos = useMemo(() => datos.sanidad.filter((e) => e.tipo === 'tratamiento').sort((a, b) => (b.fecha ?? '').localeCompare(a.fecha ?? '')), [datos.sanidad]);
  const productosTrat = [...new Set(tratamientos.map((e) => e.productoId))];
  const sinRetiro = datos.productos.filter((p) => p.tipo !== 'Prueba' && (p.retiroLeche === null || p.retiroCarne === null));
  const leche = ret.filter((r) => r.leche && enOrdeno(ix.porId.get(r.animal)));
  const carne = ret.filter((r) => r.carne);
  const vis = tratamientos.filter((e) => (!prod || e.productoId === prod) && (!q.trim() || (!!ix.porId.get(e.animalId) && coincideAnimal(ix.porId.get(e.animalId)!, q))));
  const MAX = 300;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div className="rejilla">
        <div className={'tarjeta dato' + (leche.length ? ' rojo' : '')}><span className="etiqueta">Con retiro de leche hoy</span><span className="valor">{num(new Set(leche.map((r) => r.animal)).size)}</span>
          <span className="detalle">vacas en ordeño: su leche no va a la venta</span></div>
        <div className="tarjeta dato"><span className="etiqueta">Con retiro de carne hoy</span><span className="valor">{num(new Set(carne.map((r) => r.animal)).size)}</span>
          <span className="detalle">no se venden para carne hasta su fecha</span></div>
        <button className="tarjeta dato tile" onClick={irProductos}><span className="etiqueta">Productos sin retiro anotado</span><span className="valor">{num(sinRetiro.length)}</span>
          <span className="detalle">sin ese dato no se puede avisar: anótalo en Productos</span></button>
      </div>
      {sinRetiro.length > 0 && (
        <div className="aviso atencion">
          <span><strong>Falta el retiro de:</strong> {sinRetiro.map((p) => p.nombre).join(', ')}. Escribe los días de la etiqueta (0 si no tiene). La manga avisará cuando una vaca en ordeño o un animal a la venta esté en retiro.</span>
        </div>
      )}
      <div className="tarjeta" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <h2>Retiros vigentes hoy</h2>
        {!ret.length && <p className="muted" style={{ margin: 0 }}>Ningún animal en retiro hoy (según el retiro anotado en Productos).</p>}
        {ret.length > 0 && (
          <table className="tabla compacta">
            <thead><tr><th>Animal</th><th>Producto</th><th>Aplicado</th><th>Leche hasta</th><th>Carne hasta</th></tr></thead>
            <tbody>
              {ret.map((r) => {
                const a = ix.porId.get(r.animal);
                return (
                  <tr key={r.evento}>
                    <td>{a ? <ChipAnimal a={a} /> : '—'}{enOrdeno(a) && <div><span className="pill rojo">en ordeño</span></div>}</td>
                    <td>{ix.nombre(r.producto)}</td><td>{fmt(r.fecha)}</td>
                    <td className={r.leche && enOrdeno(a) ? 'resultado mal' : ''}>{r.leche ? <>{fmt(r.leche)} <span className="suave">({relativo(r.leche, hoy)})</span></> : '—'}</td>
                    <td>{r.carne ? <>{fmt(r.carne)} <span className="suave">({relativo(r.carne, hoy)})</span></> : '—'}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
      <div className="tarjeta" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <h2>Tratamientos ({num(tratamientos.length)})</h2>
        <div className="fila" style={{ alignItems: 'center' }}>
          <div style={{ flex: '1 1 300px', maxWidth: 460 }}><Buscador q={q} setQ={setQ} /></div>
          <select value={prod} onChange={(e) => setProd(e.currentTarget.value)} aria-label="Producto">
            <option value="">Todos los productos</option>
            {productosTrat.map((p) => <option key={p} value={p}>{ix.nombre(p)} ({num(tratamientos.filter((e) => e.productoId === p).length)})</option>)}
          </select>
        </div>
        <table className="tabla compacta">
          <thead><tr><th>Animal</th><th>Fecha</th><th>Producto</th><th>Motivo</th><th>Trabajo</th></tr></thead>
          <tbody>
            {vis.slice(0, MAX).map((e) => {
              const a = ix.porId.get(e.animalId);
              return (
                <tr key={e.id}>
                  <td>{a ? <ChipAnimal a={a} /> : '—'}</td><td>{fechaTxt(e.fecha, e.fechaAprox)}</td><td>{ix.nombre(e.productoId, e.producto)}</td>
                  <td>{e.motivo || '—'}</td><td className="suave">{e.trabajo}</td>
                </tr>
              );
            })}
            {!vis.length && <tr><td colSpan={5} className="muted">Ningún tratamiento coincide.</td></tr>}
          </tbody>
        </table>
        {vis.length > MAX && <span className="suave">Se muestran los {num(MAX)} más nuevos de {num(vis.length)}: busca un animal para ver los suyos.</span>}
      </div>
    </div>
  );
}
