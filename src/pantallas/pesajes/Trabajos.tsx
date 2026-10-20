// Trabajos de pesaje: se elige uno en la lista desplegable y se ve su resumen (pesados, promedio, mínimo y máximo,
// condición corporal, calificaciones o asistencias) y después sus animales, cada uno con su peso, su condición
// corporal y la ganancia diaria desde el pesaje anterior.
import { useMemo, useState } from 'react';
import type { ResumenTrabajoPesos } from '../../../packages/reglas/src/pesajes.ts';
import { gananciaDiaria, pesosDe, resumirTrabajosPesos } from '../../../packages/reglas/src/pesajes.ts';
import type { Datos } from '../../App.tsx';
import { excelTrabajoPesos } from '../../datos/exportarPesos.ts';
import { nombreArchivo } from '../../datos/exportarSanidad.ts';
import { conBaja } from '../../datos/identidad.ts';
import type { EventoTrabajo } from '../../datos/tipos.ts';
import { num, ordenarConteo } from '../../util.ts';
import { ChipAnimal, coincideAnimal } from '../Identidad.tsx';
import { Buscador, pct, rango } from '../repro/comun.tsx';
import { BotonExcel } from '../sanidad/comun.tsx';
import type { IndicePesos } from './comun.tsx';
import { fechaTxt, gananciaTxt, valorTxt } from './comun.tsx';

export function PestanaTrabajos({ datos, ix }: { datos: Datos; ix: IndicePesos }) {
  const trabajos = useMemo(() => resumirTrabajosPesos(ix.resumen).reverse(), [ix]);
  const [sel, setSel] = useState('');
  const t = trabajos.find((x) => x.nombre === sel) ?? trabajos[0];
  if (!t) return <div className="tarjeta"><p className="muted" style={{ margin: 0 }}>Todavía no hay pesajes.</p></div>;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div className="tarjeta selector-trabajo">
        <label className="campo-selector" style={{ flex: '1 1 520px' }}>
          <span>Trabajo</span>
          <select value={t.nombre} onChange={(e) => setSel(e.currentTarget.value)} aria-label="Trabajo de pesaje">
            {trabajos.map((x) => <option key={x.nombre} value={x.nombre}>{x.nombre} — {rango(x.desde, x.hasta)} · {num(x.animales)} animales</option>)}
          </select>
        </label>
        <span className="suave" style={{ alignSelf: 'flex-end' }}>{num(trabajos.length)} trabajos · pasados de tu Excel</span>
      </div>
      <TrabajoPesos key={t.nombre} t={t} datos={datos} ix={ix} />
    </div>
  );
}

function TrabajoPesos({ t, datos, ix }: { t: ResumenTrabajoPesos; datos: Datos; ix: IndicePesos }) {
  const [q, setQ] = useState('');
  const suyos = useMemo(() => datos.trabajos.filter((e) => (e.trabajo || 'Sin trabajo') === t.nombre), [datos.trabajos, t.nombre]);
  const porAnimal = useMemo(() => {
    const m = new Map<string, EventoTrabajo[]>();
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
  const hayPeso = t.pesados > 0;
  const hayCc = t.conCc > 0;
  const califs = Object.entries(t.calificaciones);
  const asis = Object.entries(t.asistencias);
  const totalCalif = califs.reduce((a, [, n]) => a + n, 0);
  // ganancia diaria desde el pesaje anterior (de toda la hoja de pesos del animal, no solo de este trabajo)
  const ganancia = (id: string, e: EventoTrabajo | undefined): string => {
    if (!e || !e.fecha || e.valor === null) return '';
    const l = pesosDe((ix.porAnimal.get(id) ?? []).map((x) => ({ ...x, animal: x.animalId })));
    const k = l.findIndex((p) => p.fecha === e.fecha && p.valor === e.valor);
    if (k <= 0) return '';
    return gananciaTxt(gananciaDiaria(l[k - 1], l[k]));
  };
  const vis = ids.filter((id) => { const a = ix.porId.get(id); return !q.trim() || (!!a && coincideAnimal(a, q)); });
  const MAX = 400;
  const columnas = 3 + (hayPeso ? 2 : 0) + (hayCc ? 1 : 0) + (califs.length ? 2 : 0) + (asis.length ? 1 : 0);
  return (
    <div className="tarjeta" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div className="fila" style={{ alignItems: 'center', justifyContent: 'space-between' }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
          <h2>{t.nombre}</h2>
          <span className="muted">{rango(t.desde, t.hasta)}{t.aprox ? ` · ${num(t.aprox)} con fecha aproximada` : ''}</span>
        </div>
        <BotonExcel texto="Descargar Excel del trabajo" armar={() => ({ nombre: nombreArchivo(t.nombre, datos.hoy), datos: excelTrabajoPesos(t, datos.trabajos, ix.porId, datos.hoy) })} />
      </div>
      {nBaja > 0 && (
        <div className="aviso atencion">
          <span>{num(nBaja)} {nBaja === 1 ? 'animal de este trabajo ya tiene' : 'animales de este trabajo ya tienen'} baja (muerte, venta o descarte): siguen en la lista con su marca, como historia, y no cuentan como animales actuales.</span>
        </div>
      )}
      <div className="resumen-trabajo">
        <div className="tarjeta-servicio">
          <span className="etiqueta">{hayPeso ? 'Pesados' : califs.length ? 'Calificados' : 'Animales trabajados'}</span>
          <span className="valor-grande">{num(hayPeso ? t.pesados : califs.length ? totalCalif : t.animales)}</span>
          <div className="detalle-servicio">
            {hayPeso && (
              <div className="por-toro">
                <span>Promedio: <strong>{num(t.promedio ?? 0, 1)} kg</strong></span>
                <span>Mínimo: <strong>{num(t.min ?? 0, 1).replace(',0', '')} kg</strong></span>
                <span>Máximo: <strong>{num(t.max ?? 0, 1).replace(',0', '')} kg</strong></span>
              </div>
            )}
            {hayCc && <div>Condición corporal: {num(t.conCc)} animales · promedio <strong>{num(t.promedioCc ?? 0, 1)}</strong></div>}
            {califs.length > 0 && (
              <div className="por-toro">
                {califs.map(([k, n]) => <span key={k}>{k}: <strong>{num(n)}</strong> ({pct(n, totalCalif)})</span>)}
              </div>
            )}
            {asis.length > 0 && (
              <div className="por-toro">
                {asis.map(([k, n]) => <span key={k}>{k}: <strong>{num(n)}</strong></span>)}
              </div>
            )}
            {t.animales > t.pesados && hayPeso && <div className="suave">{num(t.animales - t.pesados)} vinieron sin pesarse o con otro dato</div>}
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
        <h3 className="titulo-seccion" style={{ margin: 0 }}>Animales ({num(ids.length)})</h3>
        <div style={{ flex: '1 1 300px', maxWidth: 460 }}><Buscador q={q} setQ={setQ} /></div>
      </div>
      <div className="tabla-caja" style={{ flex: 'none', maxHeight: '70vh' }}>
        <table className="tabla compacta">
          <thead>
            <tr>
              <th>Animal</th><th>Categoría · lote</th><th>Fecha</th>
              {hayPeso && <><th className="num">Peso</th><th>Ganancia diaria</th></>}
              {hayCc && <th className="num">CC</th>}
              {califs.length > 0 && <><th>Calificación</th><th>Nota</th></>}
              {asis.length > 0 && <th>Asistencia</th>}
            </tr>
          </thead>
          <tbody>
            {vis.slice(0, MAX).map((id) => {
              const a = ix.porId.get(id);
              const l = porAnimal.get(id) ?? [];
              const f = l.map((e) => e.fecha).filter(Boolean).sort()[0] ?? null;
              const peso = l.find((e) => e.tipo === 'peso');
              const cc = l.find((e) => e.tipo === 'cc');
              const calif = l.find((e) => e.tipo === 'calificacion');
              const asist = l.find((e) => e.tipo === 'asistencia');
              const g = ganancia(id, peso);
              return (
                <tr key={id}>
                  <td>{a ? <ChipAnimal a={a} /> : '—'}</td>
                  <td>{a ? [a.categoria, a.lote].filter(Boolean).join(' · ') : ''}</td>
                  <td>{fechaTxt(f, l.some((e) => e.fechaAprox))}</td>
                  {hayPeso && <>
                    <td className="num">{peso ? <strong>{valorTxt(peso)}</strong> : <span className="suave">{asist ? asist.resultado : '—'}</span>}</td>
                    <td className={g.startsWith('-') ? 'resultado mal' : ''}>{g}</td>
                  </>}
                  {hayCc && <td className="num">{cc ? valorTxt(cc) : ''}</td>}
                  {califs.length > 0 && <>
                    <td className={'resultado ' + (calif?.resultado === 'Refugada' ? 'mal' : calif ? 'ok' : '')}>{calif ? calif.texto : asist ? asist.resultado : ''}</td>
                    <td>{calif?.nota ?? ''}</td>
                  </>}
                  {asis.length > 0 && <td>{asist?.resultado ?? (peso || cc || calif ? 'Vino' : '')}</td>}
                </tr>
              );
            })}
            {!vis.length && <tr><td colSpan={columnas} className="muted">Ningún animal coincide.</td></tr>}
          </tbody>
        </table>
      </div>
      {vis.length > MAX && <span className="suave">Se muestran los primeros {num(MAX)} de {num(vis.length)}: busca un animal o descarga el Excel para verlos todos.</span>}
    </div>
  );
}
