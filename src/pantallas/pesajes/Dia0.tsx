// Día 0 de cada programa: la calificación para el servicio de cada vaca (Buena, Regular, Refugo, Preñada) con su nota,
// su peso y su condición corporal de ese día. Las Buenas y Regulares entran al pre-servicio; las Refugo y las Preñadas no.
import { useMemo, useState } from 'react';
import { CALIFICACIONES, resumirTrabajosPesos } from '../../../packages/reglas/src/pesajes.ts';
import type { Datos } from '../../App.tsx';
import { excelLista, nombreArchivo } from '../../datos/exportarSanidad.ts';
import { conBaja } from '../../datos/identidad.ts';
import type { EventoTrabajo } from '../../datos/tipos.ts';
import { num } from '../../util.ts';
import TablaDatos from '../../componentes/TablaDatos.tsx';
import { columnaBaja, filaClaseBaja, textoCuenta } from '../../componentes/marcaBaja.ts';
import { ChipAnimal, coincideAnimal, textoAnimal } from '../Identidad.tsx';
import { Buscador, pct, rango } from '../repro/comun.tsx';
import { BotonExcel } from '../sanidad/comun.tsx';
import type { IndicePesos } from './comun.tsx';
import { fechaTxt, valorTxt } from './comun.tsx';

export function PestanaDia0({ datos, ix }: { datos: Datos; ix: IndicePesos }) {
  const trabajos = useMemo(
    () => resumirTrabajosPesos(ix.resumen).filter((t) => Object.keys(t.calificaciones).length > 0).reverse(),
    [ix],
  );
  const [sel, setSel] = useState('');
  const [filtro, setFiltro] = useState('');
  const [q, setQ] = useState('');
  const t = trabajos.find((x) => x.nombre === sel) ?? trabajos[0];
  const suyos = useMemo(() => (t ? datos.trabajos.filter((e) => (e.trabajo || 'Sin trabajo') === t.nombre) : []), [datos.trabajos, t]);
  const porAnimal = useMemo(() => {
    const m = new Map<string, EventoTrabajo[]>();
    for (const e of suyos) m.set(e.animalId, [...(m.get(e.animalId) ?? []), e]);
    return m;
  }, [suyos]);
  if (!t) {
    return (
      <div className="tarjeta">
        <p className="muted" style={{ margin: 0 }}>
          Todavía no hay calificaciones del Día 0. Salen de la columna EVALUACIÓN REPROD. de tu Excel (al pasar los pesos) y, con la jornada de trabajo, de la manga.
        </p>
      </div>
    );
  }
  const orden = (k: string) => { const i = CALIFICACIONES.indexOf(k); return i < 0 ? 99 : i; };
  const califs = Object.entries(t.calificaciones).sort((x, y) => orden(x[0]) - orden(y[0]));
  const total = califs.reduce((a, [, n]) => a + n, 0);
  // las que tienen baja no cuentan (siguen en la lista, en rojo)
  const califHoy = suyos.filter((e) => e.tipo === 'calificacion' && !conBaja(ix.porId.get(e.animalId)));
  const entran = califHoy.filter((e) => e.resultado !== 'Refugada' && e.resultado !== 'Descarte').length;
  const refugadas = califHoy.length - entran;
  const ids = [...porAnimal.keys()].filter((id) => porAnimal.get(id)!.some((e) => e.tipo === 'calificacion'));
  const nBaja = ids.filter((id) => conBaja(ix.porId.get(id))).length;
  const fila = (id: string) => {
    const l = porAnimal.get(id) ?? [];
    return { a: ix.porId.get(id), l, calif: l.find((e) => e.tipo === 'calificacion'), peso: l.find((e) => e.tipo === 'peso'), cc: l.find((e) => e.tipo === 'cc') };
  };
  const vis = ids.map(fila).filter((f) => (!filtro || f.calif?.texto === filtro) && (!q.trim() || (!!f.a && coincideAnimal(f.a, q))));
  vis.sort((x, y) => orden(x.calif?.texto ?? '') - orden(y.calif?.texto ?? '') || (x.a?.eid ?? '').localeCompare(y.a?.eid ?? ''));
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div className="tarjeta selector-trabajo">
        <label className="campo-selector" style={{ flex: '1 1 520px' }}>
          <span>Día 0</span>
          <select value={t.nombre} onChange={(e) => { setSel(e.currentTarget.value); setFiltro(''); }} aria-label="Día 0">
            {trabajos.map((x) => <option key={x.nombre} value={x.nombre}>{x.nombre} — {rango(x.desde, x.hasta)} · {num(x.animales)} animales</option>)}
          </select>
        </label>
        <span className="suave" style={{ alignSelf: 'flex-end' }}>{num(trabajos.length)} {trabajos.length === 1 ? 'Día 0 con calificación' : 'Días 0 con calificación'}</span>
      </div>
      <div className="tarjeta" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div className="fila" style={{ alignItems: 'center', justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
            <h2>{t.nombre}</h2>
            <span className="muted">{rango(t.desde, t.hasta)} · calificación para el servicio</span>
          </div>
          <BotonExcel texto="Descargar Excel del Día 0" armar={() => ({
            nombre: nombreArchivo(t.nombre, datos.hoy),
            datos: excelLista([{
              nombre: 'Día 0',
              titulos: ['Fecha', 'Calificación', 'Entra al servicio', 'Nota', 'Peso (kg)', 'Condición corporal'],
              filas: ids.map(fila).map((f) => ({
                a: f.a,
                resto: [{ fecha: f.calif?.fecha ?? null }, f.calif?.texto ?? '', f.calif?.resultado === 'Refugada' ? 'No' : 'Sí', f.calif?.nota ?? '', f.peso?.valor ?? '', f.cc?.valor ?? ''],
              })),
            }]),
          })} />
        </div>
        {nBaja > 0 && (
          <div className="aviso atencion">
            <span>{num(nBaja)} {nBaja === 1 ? 'animal de este Día 0 ya tiene' : 'animales de este Día 0 ya tienen'} baja: siguen en la lista con su marca, como historia.</span>
          </div>
        )}
        <div className="resumen-trabajo">
          <div className="tarjeta-servicio">
            <span className="etiqueta">Entran al pre-servicio</span>
            <span className="valor-grande">{num(entran)}</span>
            {nBaja > 0 && <span className="suave">sin contar {num(nBaja)} con baja</span>}
            <div className="detalle-servicio">
              <div className="por-toro">
                {califs.filter(([k]) => k === 'Buena' || k === 'Regular').map(([k, n]) => <span key={k}>{k}: <strong>{num(n)}</strong> ({pct(n, total)})</span>)}
              </div>
              {t.pesados > 0 && <div>Pesadas ese día: {num(t.pesados)} · promedio <strong>{num(t.promedio ?? 0, 1)} kg</strong></div>}
              {t.conCc > 0 && <div>Condición corporal: {num(t.conCc)} · promedio <strong>{num(t.promedioCc ?? 0, 1)}</strong></div>}
            </div>
          </div>
          <div className={'tarjeta-servicio ' + (refugadas ? 'mala' : 'neutra')}>
            <span className="etiqueta">No entran</span>
            <span className="valor-grande">{num(refugadas)}</span>
            <div className="detalle-servicio">
              <div className="por-toro">
                {califs.filter(([k]) => k !== 'Buena' && k !== 'Regular').map(([k, n]) => <span key={k}>{k}: <strong>{num(n)}</strong> ({pct(n, total)})</span>)}
              </div>
              <div className="suave">Refugo: no sirve para este servicio. Preñada: ya estaba preñada al calificarla.</div>
            </div>
          </div>
        </div>
        <div className="fila" style={{ alignItems: 'center', gap: 10 }}>
          <h3 className="titulo-seccion" style={{ margin: 0 }}>Vacas ({textoCuenta(vis, (f) => f.a)})</h3>
          <div className="pestanas chicas" role="tablist">
            {['', ...califs.map(([k]) => k)].map((k) => (
              <button key={k} role="tab" aria-selected={filtro === k} className={filtro === k ? 'activa' : ''} onClick={() => setFiltro(k)}>
                {k || 'Todas'}{k ? ` (${num(t.calificaciones[k])})` : ''}
              </button>
            ))}
          </div>
          <div style={{ flex: '1 1 260px', maxWidth: 420 }}><Buscador q={q} setQ={setQ} /></div>
        </div>
        <TablaDatos filas={vis} clave={(f) => f.calif?.id ?? f.a?.id ?? ''} vacio="Ninguna vaca coincide." filaClase={(f) => filaClaseBaja(f.a)} columnas={[
          { titulo: 'Animal', valor: (f) => (f.a ? textoAnimal(f.a) : ''), celda: (f) => (f.a ? <ChipAnimal a={f.a} /> : '—') },
          { titulo: 'Categoría', valor: (f) => f.a?.categoria ?? '' },
          { titulo: 'Lote', valor: (f) => f.a?.lote ?? '' },
          { titulo: 'Fecha', valor: (f) => f.calif?.fecha ?? null, celda: (f) => fechaTxt(f.calif?.fecha ?? null, !!f.calif?.fechaAprox) },
          { titulo: 'Calificación', valor: (f) => f.calif?.texto ?? '', clase: (f) => 'resultado ' + (f.calif?.resultado === 'Refugada' ? 'mal' : 'ok') },
          { titulo: 'Nota', valor: (f) => f.calif?.nota ?? '' },
          { titulo: 'Peso', num: true, valor: (f) => f.peso?.valor ?? null, celda: (f) => (f.peso ? valorTxt(f.peso) : '') },
          { titulo: 'CC', num: true, valor: (f) => f.cc?.valor ?? null, celda: (f) => (f.cc ? valorTxt(f.cc) : '') },
          columnaBaja((f: (typeof vis)[number]) => f.a),
        ]} />
      </div>
    </div>
  );
}
