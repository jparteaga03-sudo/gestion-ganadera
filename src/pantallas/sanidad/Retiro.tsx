// Tratamientos y retiro: hasta cuándo no va la leche (vacas en ordeño) o la carne de cada animal tratado, según el retiro
// anotado en Productos, y la lista de tratamientos.
import { useMemo, useState } from 'react';
import { fmt } from '../../../packages/reglas/src/texto.ts';
import type { Datos } from '../../App.tsx';
import { num } from '../../util.ts';
import { ChipAnimal, coincideAnimal, textoAnimal } from '../Identidad.tsx';
import TablaDatos from '../../componentes/TablaDatos.tsx';
import { Buscador } from '../repro/comun.tsx';
import type { IndiceSanidad } from './comun.tsx';
import { enOrdeno, fechaTxt, relativo, retirosHoy } from './comun.tsx';

export function PestanaRetiro({ datos, ix, irProductos, sinLista = false }: { datos: Datos; ix: IndiceSanidad; irProductos: () => void; sinLista?: boolean }) {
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
          <TablaDatos
            filas={ret} clave={(r) => r.evento} alto="50vh"
            columnas={[
              { titulo: 'Animal', valor: (r) => { const a = ix.porId.get(r.animal); return a ? textoAnimal(a) : ''; }, celda: (r) => { const a = ix.porId.get(r.animal); return <>{a ? <ChipAnimal a={a} /> : '—'}{enOrdeno(a) && <div><span className="pill rojo">en ordeño</span></div>}</>; } },
              { titulo: 'En ordeño', valor: (r) => (enOrdeno(ix.porId.get(r.animal)) ? 'Sí' : 'No') },
              { titulo: 'Producto', valor: (r) => ix.nombre(r.producto) },
              { titulo: 'Aplicado', valor: (r) => r.fecha, celda: (r) => fmt(r.fecha) },
              { titulo: 'Leche hasta', valor: (r) => r.leche ?? '', celda: (r) => (r.leche ? <>{fmt(r.leche)} <span className="suave">({relativo(r.leche, hoy)})</span></> : '—'), clase: (r) => (r.leche && enOrdeno(ix.porId.get(r.animal)) ? 'resultado mal' : '') },
              { titulo: 'Carne hasta', valor: (r) => r.carne ?? '', celda: (r) => (r.carne ? <>{fmt(r.carne)} <span className="suave">({relativo(r.carne, hoy)})</span></> : '—') },
            ]}
          />
        )}
      </div>
      {!sinLista && <div className="tarjeta" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <h2>Tratamientos ({num(tratamientos.length)})</h2>
        <div className="fila" style={{ alignItems: 'center' }}>
          <div style={{ flex: '1 1 300px', maxWidth: 460 }}><Buscador q={q} setQ={setQ} /></div>
          <select value={prod} onChange={(e) => setProd(e.currentTarget.value)} aria-label="Producto">
            <option value="">Todos los productos</option>
            {productosTrat.map((p) => <option key={p} value={p}>{ix.nombre(p)} ({num(tratamientos.filter((e) => e.productoId === p).length)})</option>)}
          </select>
        </div>
        <TablaDatos
          filas={vis} clave={(e) => e.id} vacio="Ningún tratamiento coincide." animal={(e) => ix.porId.get(e.animalId)}
          columnas={[
            { titulo: 'Animal', valor: (e) => { const a = ix.porId.get(e.animalId); return a ? textoAnimal(a) : ''; }, celda: (e) => { const a = ix.porId.get(e.animalId); return a ? <ChipAnimal a={a} /> : '—'; } },
            { titulo: 'Fecha', valor: (e) => e.fecha ?? '', celda: (e) => fechaTxt(e.fecha, e.fechaAprox) },
            { titulo: 'Producto', valor: (e) => ix.nombre(e.productoId, e.producto) },
            { titulo: 'Motivo', valor: (e) => e.motivo, celda: (e) => e.motivo || '—' },
            { titulo: 'Trabajo', valor: (e) => e.trabajo, clase: () => 'suave' },
          ]}
        />
      </div>}
    </div>
  );
}
