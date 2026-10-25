// Trabajos sanitarios: se elige uno en la lista desplegable y se ve primero su resumen (los animales trabajados,
// destacado, y cada producto con cuándo volver a aplicar; en un muestreo, los resultados) y después sus animales.
import { useMemo, useState } from 'react';
import type { ResumenTrabajoSanidad } from '../../../packages/reglas/src/sanidad.ts';
import { resumirTrabajosSanidad, textoRepetir } from '../../../packages/reglas/src/sanidad.ts';
import type { Datos } from '../../App.tsx';
import { excelTrabajoSanitario, nombreArchivo } from '../../datos/exportarSanidad.ts';
import type { EventoSanidad } from '../../datos/tipos.ts';
import { num, ordenarConteo } from '../../util.ts';
import { ChipAnimal, coincideAnimal, conBaja, textoAnimal } from '../Identidad.tsx';
import type { ColumnaTabla } from '../../componentes/TablaDatos.tsx';
import TablaDatos from '../../componentes/TablaDatos.tsx';
import { columnaBaja, filaClaseBaja, textoCuenta } from '../../componentes/marcaBaja.ts';
import { Buscador, pct, rango } from '../repro/comun.tsx';
import type { IndiceSanidad } from './comun.tsx';
import { BotonExcel, fechaTxt } from './comun.tsx';

export function PestanaTrabajos({ datos, ix }: { datos: Datos; ix: IndiceSanidad }) {
  const trabajos = useMemo(() => resumirTrabajosSanidad(ix.resumen).reverse(), [ix]);
  const [sel, setSel] = useState('');
  const t = trabajos.find((x) => x.nombre === sel) ?? trabajos[0];
  if (!t) return <div className="tarjeta"><p className="muted" style={{ margin: 0 }}>Todavía no hay trabajos sanitarios.</p></div>;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div className="tarjeta selector-trabajo">
        <label className="campo-selector" style={{ flex: '1 1 520px' }}>
          <span>Trabajo sanitario</span>
          <select value={t.nombre} onChange={(e) => setSel(e.currentTarget.value)} aria-label="Trabajo sanitario">
            {trabajos.map((x) => <option key={x.nombre} value={x.nombre}>{x.nombre} — {rango(x.desde, x.hasta)} · {num(x.animales)} animales</option>)}
          </select>
        </label>
        <span className="suave" style={{ alignSelf: 'flex-end' }}>{num(trabajos.length)} trabajos · pasados de tu Excel</span>
      </div>
      <TrabajoSanitario key={t.nombre} t={t} datos={datos} ix={ix} />
    </div>
  );
}

export function TrabajoSanitario({ t, datos, ix }: { t: ResumenTrabajoSanidad; datos: Datos; ix: IndiceSanidad }) {
  const [q, setQ] = useState('');
  const suyos = useMemo(() => datos.sanidad.filter((e) => (e.trabajo || 'Sin trabajo') === t.nombre), [datos.sanidad, t.nombre]);
  const porAnimal = useMemo(() => {
    const m = new Map<string, EventoSanidad[]>();
    for (const e of suyos) m.set(e.animalId, [...(m.get(e.animalId) ?? []), e]);
    return m;
  }, [suyos]);
  const ids = [...porAnimal.keys()];
  const nBaja = ids.filter((id) => conBaja(ix.porId.get(id))).length;
  const categorias = ordenarConteo(ids.filter((id) => ix.esActual(id)).reduce((m, id) => {
    const k = ix.porId.get(id)?.categoria || 'Sin categoría';
    m[k] = (m[k] ?? 0) + 1;
    return m;
  }, {} as Record<string, number>));
  const productos = t.porProducto.map((p) => p.producto).filter((p) => suyos.some((e) => (e.productoId || e.producto) === p && e.tipo !== 'prueba'));
  const esMuestreo = !!t.pruebas;
  const total = t.pruebas ? Object.values(t.pruebas).reduce((a, b) => a + b, 0) : 0;
  const repetir = (p: string) => [...new Set(suyos.filter((e) => (e.productoId || e.producto) === p).map((e) => textoRepetir(e.repetirDias)))].join(' · ');
  const vis = ids.filter((id) => { const a = ix.porId.get(id); return !q.trim() || (!!a && coincideAnimal(a, q)); });
  // los que tienen baja no cuentan: animales y productos se cuentan solo con los que siguen en el hato
  const actuales = (l: EventoSanidad[]) => new Set(l.filter((e) => !conBaja(ix.porId.get(e.animalId))).map((e) => e.animalId)).size;
  const porProductoHoy = (p: string) => actuales(suyos.filter((e) => (e.productoId || e.producto) === p));
  return (
    <div className="tarjeta" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div className="fila" style={{ alignItems: 'center', justifyContent: 'space-between' }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
          <h2>{t.nombre}</h2>
          <span className="muted">{rango(t.desde, t.hasta)}{t.aprox ? ` · ${num(t.aprox)} con fecha aproximada` : ''}</span>
        </div>
        <BotonExcel texto="Descargar Excel del trabajo" armar={() => ({
          nombre: nombreArchivo(t.nombre, datos.hoy), datos: excelTrabajoSanitario(t, datos.sanidad, ix.porId, ix.nombre, datos.hoy),
        })} />
      </div>
      {nBaja > 0 && (
        <div className="aviso atencion">
          <span>{num(nBaja)} {nBaja === 1 ? 'animal de este trabajo ya tiene' : 'animales de este trabajo ya tienen'} baja (muerte, venta o descarte): siguen en la lista con su marca, como historia, y no cuentan como animales actuales.</span>
        </div>
      )}
      <div className="resumen-trabajo">
        <div className="tarjeta-servicio">
          <span className="etiqueta">{esMuestreo ? 'Muestras con resultado' : 'Animales trabajados'}</span>
          <span className="valor-grande">{num(esMuestreo ? total : ids.length - nBaja)}</span>
          {!esMuestreo && nBaja > 0 && <span className="suave">sin contar {num(nBaja)} con baja</span>}
          <div className="detalle-servicio">
            {esMuestreo && t.pruebas && (
              <div className="por-toro">
                {Object.entries(t.pruebas).map(([k, n]) => <span key={k}>{k}: <strong>{num(n)}</strong> ({pct(n, total)})</span>)}
              </div>
            )}
            {!esMuestreo && (
              <div className="por-toro">
                {productos.map((p) => (
                  <span key={p}>{ix.nombre(p)}: <strong>{num(porProductoHoy(p))}</strong> <span className="suave">· {repetir(p).toLowerCase()}</span></span>
                ))}
              </div>
            )}
            {t.tratamientos > 0 && <div>Tratamientos: {num(t.tratamientos)} {[...new Set(suyos.map((e) => e.motivo).filter(Boolean))].map((m) => `(${m.toLowerCase()})`).join(' ')}</div>}
          </div>
        </div>
        <div className="tarjeta-servicio neutra">
          <span className="etiqueta">Por categoría (hoy)</span>
          <div className="detalle-servicio">
            {categorias.map(([k, n]) => <div key={k}>{k}: <strong>{num(n)}</strong></div>)}
            {nBaja > 0 && <div className="suave">Con baja: {num(nBaja)} (no cuentan)</div>}
          </div>
        </div>
      </div>
      <div className="fila" style={{ alignItems: 'center' }}>
        <h3 className="titulo-seccion" style={{ margin: 0 }}>Animales ({textoCuenta(ids, (id) => ix.porId.get(id))})</h3>
        <div style={{ flex: '1 1 300px', maxWidth: 460 }}><Buscador q={q} setQ={setQ} /></div>
      </div>
      <TablaDatos
        filas={vis}
        clave={(id) => id}
        vacio="Ningún animal coincide."
        filaClase={(id) => filaClaseBaja(ix.porId.get(id))}
        columnas={[
          { titulo: 'Animal', valor: (id) => { const a = ix.porId.get(id); return a ? textoAnimal(a) : ''; }, celda: (id) => { const a = ix.porId.get(id); return a ? <ChipAnimal a={a} /> : '—'; } },
          { titulo: 'Categoría · lote', valor: (id) => { const a = ix.porId.get(id); return a ? [a.categoria, a.lote].filter(Boolean).join(' · ') : ''; } },
          {
            titulo: 'Fecha',
            valor: (id) => (porAnimal.get(id) ?? []).map((e) => e.fecha).filter(Boolean).sort()[0] ?? '',
            celda: (id) => { const l = porAnimal.get(id) ?? []; return fechaTxt(l.map((e) => e.fecha).filter(Boolean).sort()[0] ?? null, l.some((e) => e.fechaAprox)); },
          },
          ...(esMuestreo
            ? [{
              titulo: 'Resultado',
              valor: (id: string) => (porAnimal.get(id) ?? []).find((e) => e.tipo === 'prueba')?.resultado ?? '',
              clase: (id: string) => { const r = (porAnimal.get(id) ?? []).find((e) => e.tipo === 'prueba')?.resultado ?? ''; return 'resultado ' + (r === 'Positivo' ? 'mal' : r === 'Negativo' ? 'ok' : ''); },
            }]
            : productos.map((p) => ({
              titulo: ix.nombre(p),
              valor: (id: string) => ((porAnimal.get(id) ?? []).some((e) => (e.productoId || e.producto) === p) ? '✔' : ''),
              clase: () => 'centro',
            }))),
          columnaBaja((id: string) => ix.porId.get(id)),
        ] as ColumnaTabla<string>[]}
      />
    </div>
  );
}
