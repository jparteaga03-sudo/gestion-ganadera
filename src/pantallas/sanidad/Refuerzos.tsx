// Refuerzos: lo que toca volver a aplicar según lo contestado en cada trabajo («¿cuándo volver a aplicar?»), con los
// animales que todavía no lo recibieron otra vez; y los trabajos y productos sin contestar, para anotarlo.
import { useMemo, useState } from 'react';
import type { GrupoRefuerzo } from '../../../packages/reglas/src/sanidad.ts';
import { refuerzos, sinRecordatorio, textoRepetir } from '../../../packages/reglas/src/sanidad.ts';
import { fmt } from '../../../packages/reglas/src/texto.ts';
import type { Datos } from '../../App.tsx';
import * as api from '../../datos/api.ts';
import { ahoraLocal } from '../../datos/convertir.ts';
import { excelLista, nombreArchivo } from '../../datos/exportarSanidad.ts';
import { num } from '../../util.ts';
import { ChipAnimal, textoAnimal } from '../Identidad.tsx';
import TablaDatos from '../../componentes/TablaDatos.tsx';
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

  const claveG = (g: GrupoRefuerzo) => g.trabajo + '|' + g.producto;
  const elegido = pendientes.find((g) => claveG(g) === abierto) ?? null;

  const detalle = (g: GrupoRefuerzo) => (
    <div className="detalle-programa">
      <div className="fila" style={{ alignItems: 'center', justifyContent: 'space-between' }}>
        <span className="muted">Animales que todavía no recibieron <strong>{ix.nombre(g.producto)}</strong> otra vez · {g.trabajo} ({num(g.pendientes.length)}):</span>
        <span className="fila" style={{ gap: 6 }}>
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
          <button className="boton chico" onClick={() => setAbierto('')}>Cerrar</button>
        </span>
      </div>
      <TablaDatos
        filas={g.pendientes.filter((id) => ix.porId.has(id))} clave={(id) => id} alto="50vh"
        columnas={[
          { titulo: 'Animal', valor: (id) => textoAnimal(ix.porId.get(id)!), celda: (id) => <ChipAnimal a={ix.porId.get(id)!} /> },
          { titulo: 'Categoría', valor: (id) => ix.porId.get(id)!.categoria },
          { titulo: 'Lote', valor: (id) => ix.porId.get(id)!.lote },
          { titulo: 'Aplicado el', valor: (id) => ix.resumen.find((r) => r.animal === id && r.trabajo === g.trabajo && r.producto === g.producto)?.fecha ?? '', celda: (id) => fmt(ix.resumen.find((r) => r.animal === id && r.trabajo === g.trabajo && r.producto === g.producto)?.fecha ?? null) },
        ]}
      />
    </div>
  );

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
          <TablaDatos
            filas={pendientes} clave={claveG} alto="50vh" alFila={(g) => setAbierto(abierto === claveG(g) ? '' : claveG(g))} filaClase={(g) => (claveG(g) === abierto ? 'sel' : '')}
            columnas={[
              { titulo: 'Producto', valor: (g) => ix.nombre(g.producto), celda: (g) => <strong>{ix.nombre(g.producto)}</strong> },
              { titulo: 'Trabajo', valor: (g) => g.trabajo, celda: (g) => <>{g.trabajo}<div className="suave">Aplicado {rango(g.desde, g.hasta)}</div></> },
              {
                titulo: '¿Cuándo volver a aplicar?', valor: (g) => textoRepetir(g.dias), sinFiltro: true,
                celda: (g) => <span onClick={(e) => e.stopPropagation()}><ElegirRepetir key={claveG(g) + g.dias} valor={g.dias} cambiar={(v) => guardar(g.trabajo, g.producto, v)} /></span>,
              },
              { titulo: 'Toca desde', valor: (g) => g.toca ?? '', celda: (g) => (g.toca ? <>{fmt(g.toca)} <span className="suave">({relativo(g.toca, hoy)})</span></> : '—'), clase: (g) => (g.toca && g.toca <= hoy ? 'resultado mal' : '') },
              { titulo: 'Faltan', valor: (g) => g.pendientes.length, celda: (g) => <strong>{num(g.pendientes.length)}</strong>, num: true },
              { titulo: 'Notas', valor: (g) => [g.yaRecibieron ? `${num(g.yaRecibieron)} ya lo recibieron otra vez` : '', g.conBaja ? `${num(g.conBaja)} con baja (no cuentan)` : ''].filter(Boolean).join(' · '), clase: () => 'suave' },
            ]}
          />
        )}
        {elegido && detalle(elegido)}
        {completos.length > 0 && <span className="suave">{num(completos.length)} {completos.length === 1 ? 'refuerzo ya está completo' : 'refuerzos ya están completos'} (todos lo recibieron otra vez o tienen baja).</span>}
      </div>
      <div className="tarjeta" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
          <h2>Sin «¿cuándo volver a aplicar?» ({num(sinRec.length)})</h2>
          <span className="muted">Elige en la lista y se guarda al momento (queda en el historial de cambios). «Una sola vez» = no se repite (por ejemplo, la cepa 19).</span>
        </div>
        {!sinRec.length && <p className="muted" style={{ margin: 0 }}>Todos los trabajos tienen su respuesta.</p>}
        {sinRec.length > 0 && (
          <TablaDatos
            filas={sinRec} clave={(x) => x.trabajo + '|' + x.producto} alto="50vh"
            columnas={[
              { titulo: 'Producto', valor: (x) => ix.nombre(x.producto), celda: (x) => <strong>{ix.nombre(x.producto)}</strong> },
              { titulo: 'Trabajo', valor: (x) => x.trabajo },
              { titulo: 'Desde', valor: (x) => x.desde ?? '', celda: (x) => fmt(x.desde) },
              { titulo: 'Animales', valor: (x) => x.animales, celda: (x) => num(x.animales), num: true },
              { titulo: '¿Cuándo volver a aplicar?', valor: () => '', sinFiltro: true, celda: (x) => <ElegirRepetir key={x.trabajo + x.producto} valor={null} cambiar={(v) => { if (v !== null) guardar(x.trabajo, x.producto, v); }} /> },
            ]}
          />
        )}
      </div>
    </div>
  );
}
