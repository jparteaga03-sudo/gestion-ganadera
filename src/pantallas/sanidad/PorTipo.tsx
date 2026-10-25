// Submódulos de SANIDAD por tipo de producto (vacunas, desparasitaciones, suplementos y vitaminas, tratamientos): se
// filtra por uno o más trabajos y por un rango de fechas; arriba el resumen de cada trabajo (animales, productos, dosis,
// fecha y cuándo toca el refuerzo) y abajo cada aplicación con su animal (filtros tipo Excel en todas las columnas).
// Tocar un trabajo del resumen abre su detalle (el mismo de antes: resumen, por categoría y animales).
import { useMemo, useState } from 'react';
import { resumirTrabajosSanidad, textoRepetir } from '../../../packages/reglas/src/sanidad.ts';
import { fmt, sumarDias, toDate } from '../../../packages/reglas/src/texto.ts';
import type { Datos } from '../../App.tsx';
import { excelLista, nombreArchivo } from '../../datos/exportarSanidad.ts';
import type { EventoSanidad } from '../../datos/tipos.ts';
import { num } from '../../util.ts';
import TablaDatos from '../../componentes/TablaDatos.tsx';
import { columnaBaja, filaClaseBaja, textoCuenta } from '../../componentes/marcaBaja.ts';
import { ChipAnimal, textoAnimal } from '../Identidad.tsx';
import { rango } from '../repro/comun.tsx';
import type { IndiceSanidad } from './comun.tsx';
import { BotonExcel, fechaTxt, relativo } from './comun.tsx';
import { TrabajoSanitario } from './Trabajos.tsx';

/** Tipo de lo aplicado: el del producto en Productos; un tratamiento o una prueba, por su tipo de evento. */
export function tipoDeEvento(ix: IndiceSanidad, e: EventoSanidad): string {
  if (e.tipo === 'prueba') return 'Prueba';
  if (e.tipo === 'tratamiento') return 'Tratamiento';
  return ix.prodPorId.get(e.productoId)?.tipo ?? '';
}

export interface ResumenTrabajoTipo {
  trabajo: string;
  desde: string | null;
  hasta: string | null;
  /** Animales que siguen en el hato (los que tienen baja no cuentan). */
  animales: number;
  /** Animales del trabajo que ya tienen baja (siguen en la lista, en rojo). */
  conBaja: number;
  productos: string[];
  dosis: string[];
  /** Cuándo toca el refuerzo: la fecha más nueva del trabajo + los días anotados (null: sin recordatorio o una sola vez). */
  toca: string | null;
  repetir: string;
  eventos: EventoSanidad[];
}

export function resumirPorTrabajo(ix: IndiceSanidad, evs: EventoSanidad[]): ResumenTrabajoTipo[] {
  const por = new Map<string, EventoSanidad[]>();
  for (const e of evs) por.set(e.trabajo || 'Sin trabajo', [...(por.get(e.trabajo || 'Sin trabajo') ?? []), e]);
  return [...por.entries()].map(([trabajo, l]) => {
    const f = l.map((e) => e.fecha).filter((x): x is string => !!x).sort();
    const dias = l.map((e) => e.repetirDias).find((d) => d !== null && d > 0) ?? null;
    const rep = [...new Set(l.map((e) => textoRepetir(e.repetirDias)))];
    const ids = new Set(l.map((e) => e.animalId));
    const conBaja = [...ids].filter((id) => !ix.esActual(id) && ix.porId.has(id)).length;
    return {
      trabajo, desde: f[0] ?? null, hasta: f[f.length - 1] ?? null, animales: ids.size - conBaja, conBaja,
      productos: [...new Set(l.map((e) => ix.nombre(e.productoId, e.producto)))],
      dosis: [...new Set(l.map((e) => e.dosis || ix.prodPorId.get(e.productoId)?.dosis || '').filter(Boolean))],
      toca: dias !== null && f.length ? sumarDias(f[f.length - 1], dias) : null,
      repetir: rep.join(' · '), eventos: l,
    };
  }).sort((a, b) => (b.hasta ?? '').localeCompare(a.hasta ?? ''));
}

export function SubmoduloTipo({ datos, ix, tipo, nombre }: { datos: Datos; ix: IndiceSanidad; tipo: string; nombre: string }) {
  const hoy = datos.hoy;
  const [desdeTxt, setDesdeTxt] = useState('');
  const [hastaTxt, setHastaTxt] = useState('');
  const [elegidos, setElegidos] = useState<Set<string>>(new Set());
  const [qT, setQT] = useState('');
  const [detalle, setDetalle] = useState<string | null>(null);
  const desde = desdeTxt.trim() ? toDate(desdeTxt.trim()) : null;
  const hasta = hastaTxt.trim() ? toDate(hastaTxt.trim()) : null;
  const errFecha = (desdeTxt.trim() && !desde) || (hastaTxt.trim() && !hasta);
  const delTipo = useMemo(() => datos.sanidad.filter((e) => tipoDeEvento(ix, e) === tipo), [datos.sanidad, ix, tipo]);
  const enRango = useMemo(() => delTipo.filter((e) => (!desde || (!!e.fecha && e.fecha >= desde)) && (!hasta || (!!e.fecha && e.fecha <= hasta))), [delTipo, desde, hasta]);
  const todos = useMemo(() => resumirPorTrabajo(ix, enRango), [ix, enRango]);
  const trabajos = elegidos.size ? todos.filter((t) => elegidos.has(t.trabajo)) : todos;
  const eventos = useMemo(() => trabajos.flatMap((t) => t.eventos).sort((a, b) => (b.fecha ?? '').localeCompare(a.fecha ?? '')), [trabajos]);
  const idsAnimales = [...new Set(eventos.map((e) => e.animalId))];
  const animales = idsAnimales.filter((id) => ix.esActual(id) || !ix.porId.has(id)).length;
  const cuentaAnimales = textoCuenta(idsAnimales, (id) => ix.porId.get(id));
  const tog = (k: string) => { const s = new Set(elegidos); if (s.has(k)) s.delete(k); else s.add(k); setElegidos(s); };
  const listaT = todos.filter((t) => !qT.trim() || t.trabajo.toLowerCase().includes(qT.trim().toLowerCase()));

  const resumenDetalle = useMemo(() => (detalle ? resumirTrabajosSanidad(ix.resumen).find((x) => x.nombre === detalle) ?? null : null), [detalle, ix]);
  if (detalle && resumenDetalle) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div><button className="boton chico" onClick={() => setDetalle(null)}>‹ Volver a {nombre.toLowerCase()}</button></div>
        <TrabajoSanitario t={resumenDetalle} datos={datos} ix={ix} />
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div className="tarjeta filtros-sub">
        <div className="fila" style={{ gap: 12, alignItems: 'flex-end' }}>
          <label className="campo-selector"><span>Desde</span><input type="text" value={desdeTxt} onChange={(e) => setDesdeTxt(e.currentTarget.value)} placeholder="dd/mm/aaaa" aria-label="Desde" /></label>
          <label className="campo-selector"><span>Hasta</span><input type="text" value={hastaTxt} onChange={(e) => setHastaTxt(e.currentTarget.value)} placeholder="dd/mm/aaaa" aria-label="Hasta" /></label>
          {(desdeTxt || hastaTxt || elegidos.size > 0) && <button className="boton chico" onClick={() => { setDesdeTxt(''); setHastaTxt(''); setElegidos(new Set()); }}>Quitar filtros</button>}
          <span className="suave" style={{ marginLeft: 'auto' }}>{num(todos.length)} trabajos{desde || hasta ? ' en esas fechas' : ''}{elegidos.size ? ` · ${num(elegidos.size)} elegidos` : ''}</span>
        </div>
        {errFecha && <span className="suave" style={{ color: 'var(--rojo)' }}>Escribe las fechas como dd/mm/aaaa.</span>}
        <div className="elegir-trabajos">
          <input type="search" className="buscar-trabajo" value={qT} onChange={(e) => setQT(e.currentTarget.value)} placeholder="Buscar un trabajo" aria-label="Buscar un trabajo" />
          <div className="lista-trabajos">
            {listaT.map((t) => (
              <label key={t.trabajo} className={elegidos.has(t.trabajo) ? 'on' : ''}>
                <input type="checkbox" checked={elegidos.has(t.trabajo)} onChange={() => tog(t.trabajo)} />
                <span className="n">{t.trabajo}</span>
                <span className="m">{rango(t.desde, t.hasta)} · {num(t.animales)} animales · {t.productos.join(', ')}</span>
              </label>
            ))}
            {!listaT.length && <span className="suave" style={{ padding: 8 }}>Ningún trabajo{qT.trim() ? ' con ese nombre' : ' de este tipo en esas fechas'}.</span>}
          </div>
          <span className="suave">Sin elegir ninguno, se ven todos. Marca uno o más para ver solo esos.</span>
        </div>
      </div>

      <div className="rejilla">
        <div className="tarjeta dato"><span className="etiqueta">Trabajos</span><span className="valor">{num(trabajos.length)}</span><span className="detalle">{trabajos[0] ? `el más nuevo: ${trabajos[0].trabajo}` : 'ninguno'}</span></div>
        <div className="tarjeta dato"><span className="etiqueta">Aplicaciones</span><span className="valor">{num(eventos.length)}</span><span className="detalle">a {cuentaAnimales} animales</span></div>
        <div className="tarjeta dato"><span className="etiqueta">Refuerzos que ya tocan</span><span className="valor">{num(trabajos.filter((t) => t.toca && t.toca <= hoy).length)}</span><span className="detalle">trabajos con la fecha de refuerzo pasada (detalle en Refuerzos)</span></div>
      </div>

      <div className="tarjeta" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <div className="fila" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
          <h2>Resumen por trabajo</h2>
          <BotonExcel texto={`Descargar Excel de ${nombre.toLowerCase()}`} armar={() => ({
            nombre: nombreArchivo(nombre, hoy),
            datos: excelLista([{ nombre, titulos: ['Fecha', 'Producto', 'Dosis', 'Trabajo', 'Motivo', 'Cuándo volver a aplicar'], filas: eventos.map((e) => ({ a: ix.porId.get(e.animalId), resto: [{ fecha: e.fecha }, ix.nombre(e.productoId, e.producto), e.dosis, e.trabajo, e.motivo, textoRepetir(e.repetirDias)] })) }]),
          })} />
        </div>
        <TablaDatos sinCuenta alto="320px" filas={trabajos} clave={(t) => t.trabajo} vacio={`No hay ${nombre.toLowerCase()} con estos filtros.`} alFila={(t) => setDetalle(t.trabajo)} columnas={[
          { titulo: 'Trabajo', valor: (t) => t.trabajo, celda: (t) => <strong>{t.trabajo}</strong> },
          { titulo: 'Fechas', valor: (t) => t.desde ?? '', celda: (t) => rango(t.desde, t.hasta) },
          { titulo: 'Animales', num: true, valor: (t) => t.animales, celda: (t) => <>{num(t.animales)}{t.conBaja ? <span className="suave"> (sin contar {num(t.conBaja)} con baja)</span> : null}</> },
          { titulo: 'Producto', valor: (t) => t.productos.join(', ') },
          { titulo: 'Dosis', valor: (t) => t.dosis.join(', ') },
          { titulo: 'Volver a aplicar', valor: (t) => t.repetir },
          { titulo: 'Refuerzo toca', valor: (t) => t.toca ?? '', celda: (t) => (t.toca ? <>{fmt(t.toca)} <span className="suave">({relativo(t.toca, hoy)})</span></> : '—'), clase: (t) => (t.toca && t.toca <= hoy ? 'resultado mal' : '') },
        ]} />
        <span className="suave">Toca un trabajo para ver su detalle (resumen, por categoría y animales).</span>
      </div>

      <div className="tarjeta" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <h2>Animales ({cuentaAnimales})</h2>
        <TablaDatos filas={eventos} clave={(e) => e.id} vacio="Ninguna aplicación con estos filtros." filaClase={(e) => filaClaseBaja(ix.porId.get(e.animalId))} columnas={[
          { titulo: 'Animal', valor: (e) => { const a = ix.porId.get(e.animalId); return a ? textoAnimal(a) : ''; }, celda: (e) => { const a = ix.porId.get(e.animalId); return a ? <ChipAnimal a={a} /> : '—'; } },
          { titulo: 'Categoría', valor: (e) => ix.porId.get(e.animalId)?.categoria ?? '' },
          { titulo: 'Lote', valor: (e) => ix.porId.get(e.animalId)?.lote ?? '' },
          { titulo: 'Fecha', valor: (e) => e.fecha ?? '', celda: (e) => fechaTxt(e.fecha, e.fechaAprox) },
          { titulo: 'Producto', valor: (e) => ix.nombre(e.productoId, e.producto) },
          { titulo: 'Dosis', valor: (e) => e.dosis },
          { titulo: 'Trabajo', valor: (e) => e.trabajo },
          ...(tipo === 'Tratamiento' ? [{ titulo: 'Motivo', valor: (e: EventoSanidad) => e.motivo }] : []),
          { titulo: 'Volver a aplicar', valor: (e) => textoRepetir(e.repetirDias) },
          columnaBaja((e: EventoSanidad) => ix.porId.get(e.animalId)),
        ]} />
        {idsAnimales.length > animales && <span className="suave">En rojo, los animales que ya tienen baja (muerte, venta o descarte): siguen aquí como historia y no cuentan.</span>}
      </div>
    </div>
  );
}
