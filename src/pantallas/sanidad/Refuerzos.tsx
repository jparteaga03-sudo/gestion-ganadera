// Refuerzos: lo que toca volver a aplicar según lo contestado en cada trabajo («¿cuándo volver a aplicar?»), con los
// animales que todavía no lo recibieron otra vez; y los trabajos y productos sin contestar, para anotarlo.
import { Fragment, useMemo, useState } from 'react';
import type { GrupoRefuerzo } from '../../../packages/reglas/src/sanidad.ts';
import { refuerzos, sinRecordatorio, textoRepetir } from '../../../packages/reglas/src/sanidad.ts';
import { fmt } from '../../../packages/reglas/src/texto.ts';
import type { Datos } from '../../App.tsx';
import * as api from '../../datos/api.ts';
import { ahoraLocal } from '../../datos/convertir.ts';
import { excelLista, nombreArchivo } from '../../datos/exportarSanidad.ts';
import { num } from '../../util.ts';
import { ChipAnimal } from '../Identidad.tsx';
import { rango } from '../repro/comun.tsx';
import type { IndiceSanidad } from './comun.tsx';
import { BotonExcel, ElegirRepetir, relativo } from './comun.tsx';

export function PestanaRefuerzos({ datos, ix, recargar }: { datos: Datos; ix: IndiceSanidad; recargar: () => Promise<void> }) {
  const hoy = datos.hoy;
  const grupos = useMemo(() => refuerzos(ix.resumen, ix.esActual), [ix]);
  const sinRec = useMemo(() => sinRecordatorio(ix.resumen), [ix]);
  const [abierto, setAbierto] = useState('');
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null);
  const pendientes = grupos.filter((g) => g.pendientes.length);
  const completos = grupos.filter((g) => !g.pendientes.length);

  async function guardar(trabajo: string, producto: string, dias: number | null) {
    setMsg(null);
    try {
      const r = await api.guardarRefuerzo({ cuando: ahoraLocal(), usuario: '', trabajo, producto_id: producto, repetir_dias: dias });
      await recargar();
      setMsg({ ok: true, t: `Guardado: ${ix.nombre(producto)} de «${trabajo}» · ${textoRepetir(dias).toLowerCase()} (${num(r.cambiados)} aplicaciones).` });
    } catch (err) {
      setMsg({ ok: false, t: 'No se guardó: ' + api.textoError(err) });
    }
  }

  const fila = (g: GrupoRefuerzo) => {
    const k = g.trabajo + '|' + g.producto;
    const ya = g.toca && g.toca <= hoy;
    return (
      <Fragment key={k}>
        <tr onClick={() => setAbierto(abierto === k ? '' : k)} className={abierto === k ? 'sel' : ''}>
          <td><strong>{ix.nombre(g.producto)}</strong></td>
          <td>{g.trabajo}<div className="suave">aplicado {rango(g.desde, g.hasta)}</div></td>
          <td onClick={(e) => e.stopPropagation()}>
            <ElegirRepetir key={k + g.dias} valor={g.dias} cambiar={(v) => guardar(g.trabajo, g.producto, v)} />
          </td>
          <td className={ya ? 'resultado mal' : ''}>{g.toca ? <>{fmt(g.toca)} <span className="suave">({relativo(g.toca, hoy)})</span></> : '—'}</td>
          <td className="num"><strong>{num(g.pendientes.length)}</strong></td>
          <td className="suave">{[g.yaRecibieron ? `${num(g.yaRecibieron)} ya lo recibieron otra vez` : '', g.conBaja ? `${num(g.conBaja)} con baja (no cuentan)` : ''].filter(Boolean).join(' · ')}</td>
        </tr>
        {abierto === k && (
          <tr className="detalle-fila">
            <td colSpan={6}>
              <div className="detalle-programa">
                <div className="fila" style={{ alignItems: 'center', justifyContent: 'space-between' }}>
                  <span className="muted">Animales que todavía no recibieron {ix.nombre(g.producto)} otra vez ({num(g.pendientes.length)}):</span>
                  <BotonExcel texto="Descargar la lista" armar={() => ({
                    nombre: nombreArchivo(`Refuerzo ${ix.nombre(g.producto)} · ${g.trabajo}`, hoy),
                    datos: excelLista([{
                      nombre: 'Refuerzo', titulos: ['Producto', 'Aplicado el', 'Toca desde'],
                      filas: g.pendientes.map((id) => {
                        const e = ix.resumen.find((r) => r.animal === id && r.trabajo === g.trabajo && r.producto === g.producto);
                        return { a: ix.porId.get(id), resto: [ix.nombre(g.producto), { fecha: e?.fecha ?? null }, { fecha: g.toca }] };
                      }),
                    }]),
                  })} />
                </div>
                <div className="chips-animales">
                  {g.pendientes.slice(0, 300).map((id) => { const a = ix.porId.get(id); return a ? <span key={id} className="chip-caja"><ChipAnimal a={a} sub={a.categoria} /></span> : null; })}
                  {g.pendientes.length > 300 && <span className="suave">y {num(g.pendientes.length - 300)} más (están en el Excel).</span>}
                </div>
              </div>
            </td>
          </tr>
        )}
      </Fragment>
    );
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      {msg && <div className={'aviso ' + (msg.ok ? 'ok' : 'error')} onClick={() => setMsg(null)}><span>{msg.t}</span></div>}
      <div className="tarjeta" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
          <h2>Lo que toca volver a aplicar</h2>
          <span className="muted">
            Sale de lo contestado en cada trabajo («¿cuándo volver a aplicar?»). Un animal sale de la lista cuando recibe el mismo producto
            otra vez; los que tienen baja no cuentan. Toca una fila para ver los animales.
          </span>
        </div>
        {!pendientes.length && <p className="muted" style={{ margin: 0 }}>Nada pendiente.</p>}
        {pendientes.length > 0 && (
          <table className="tabla compacta">
            <thead><tr><th>Producto</th><th>Trabajo</th><th>¿Cuándo volver a aplicar?</th><th>Toca desde</th><th className="num">Faltan</th><th></th></tr></thead>
            <tbody>{pendientes.map(fila)}</tbody>
          </table>
        )}
        {completos.length > 0 && <span className="suave">{num(completos.length)} {completos.length === 1 ? 'refuerzo ya está completo' : 'refuerzos ya están completos'} (todos lo recibieron otra vez o tienen baja).</span>}
      </div>
      <div className="tarjeta" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
          <h2>Sin «¿cuándo volver a aplicar?» ({num(sinRec.length)})</h2>
          <span className="muted">Elige en la lista y se guarda al momento (queda en el historial de cambios). «Una sola vez» = no se repite (por ejemplo, la cepa 19).</span>
        </div>
        {!sinRec.length && <p className="muted" style={{ margin: 0 }}>Todos los trabajos tienen su respuesta.</p>}
        {sinRec.length > 0 && (
          <table className="tabla compacta">
            <thead><tr><th>Producto</th><th>Trabajo</th><th>Desde</th><th className="num">Animales</th><th>¿Cuándo volver a aplicar?</th></tr></thead>
            <tbody>
              {sinRec.map((x) => (
                <tr key={x.trabajo + '|' + x.producto}>
                  <td><strong>{ix.nombre(x.producto)}</strong></td>
                  <td>{x.trabajo}</td>
                  <td>{fmt(x.desde)}</td>
                  <td className="num">{num(x.animales)}</td>
                  <td><ElegirRepetir key={x.trabajo + x.producto} valor={null} cambiar={(v) => { if (v !== null) guardar(x.trabajo, x.producto, v); }} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
