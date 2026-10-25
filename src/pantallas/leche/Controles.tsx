// Submódulo Controles: el resumen de cada control (fecha) en el filtro y, al tocar uno, sus vacas con los días en leche
// que tenían ese día. Y el submódulo Hoja de la vaca.
import { textoCuenta } from '../../componentes/marcaBaja.ts';
import { useMemo, useState } from 'react';
import { ESTADO_PRODUCCION, ESTADO_SECA, diasEnLeche, resumirControles, ultimoPartoHasta } from '../../../packages/reglas/src/leche.ts';
import type { ContextoVaca } from '../../../packages/reglas/src/leche.ts';
import { fmt } from '../../../packages/reglas/src/texto.ts';
import type { Datos } from '../../App.tsx';
import { conBaja } from '../../datos/identidad.ts';
import type { Animal, EventoTrabajo } from '../../datos/tipos.ts';
import { num } from '../../util.ts';
import TablaDatos from '../../componentes/TablaDatos.tsx';
import { ChipAnimal, coincideAnimal, puntajeAnimal, textoAnimal } from '../Identidad.tsx';
import { Buscador, descripcionAnimal } from '../repro/comun.tsx';
import { aLeche, LecheDeVaca, litrosTxt } from './comun.tsx';
import { textoAbiertos, textoPico } from './Vacas.tsx';
import type { FilaVaca } from './estado.ts';

const n = (v: unknown) => (typeof v === 'number' ? v : null);

export function Controles({ leche, porId, ctx, abrir }: { leche: EventoTrabajo[]; porId: Map<string, Animal>; ctx: Map<string, ContextoVaca>; abrir: (id: string) => void }) {
  const [sel, setSel] = useState<string | null>(null);
  const controles = useMemo(() => resumirControles(leche.map(aLeche)), [leche]);
  const trabajos = useMemo(() => {
    const m = new Map<string, Set<string>>();
    for (const e of leche) if (e.fecha) m.set(e.fecha, (m.get(e.fecha) ?? new Set()).add(e.trabajo || 'Sin trabajo'));
    return m;
  }, [leche]);
  const delMedio = (fecha: string) => {
    const d = leche.filter((e) => e.fecha === fecha && e.texto === ESTADO_PRODUCCION).map((e) => diasEnLeche(ultimoPartoHasta(ctx.get(e.animalId)?.partos ?? [], fecha), fecha)).filter((x): x is number => x !== null);
    return d.length ? Math.round(d.reduce((a, b) => a + b, 0) / d.length) : null;
  };
  const vacas = sel ? leche.filter((e) => e.fecha === sel && porId.has(e.animalId)) : [];
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div className="tarjeta" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <TablaDatos sinCuenta filas={[...controles].reverse()} clave={(c) => c.fecha} alFila={(c) => setSel(c.fecha === sel ? null : c.fecha)} filaClase={(c) => (c.fecha === sel ? 'sel' : '')} vacio="Ningún control en el filtro." columnas={[
          { titulo: 'Fecha', valor: (c) => c.fecha, celda: (c) => <strong>{fmt(c.fecha)}</strong> },
          { titulo: 'Trabajo', valor: (c) => [...(trabajos.get(c.fecha) ?? [])].join(' · ') },
          { titulo: 'En producción', num: true, valor: (c) => c.enProduccion },
          { titulo: 'Secas', num: true, valor: (c) => c.secas },
          { titulo: 'Días en leche (prom.)', num: true, valor: (c) => delMedio(c.fecha) },
          { titulo: 'Total mañana', num: true, valor: (c) => c.totalAm, celda: (c) => litrosTxt(c.totalAm) },
          { titulo: 'Total tarde', num: true, valor: (c) => c.totalPm, celda: (c) => litrosTxt(c.totalPm) },
          { titulo: 'Total del día', num: true, valor: (c) => c.total, celda: (c) => <strong>{litrosTxt(c.total)}</strong> },
          { titulo: 'Promedio vaca/día', num: true, valor: (c) => c.promedio, celda: (c) => litrosTxt(c.promedio) },
          { titulo: '< 2 L', num: true, valor: (c) => c.rangos.menos2 },
          { titulo: '< 5 L', num: true, valor: (c) => c.rangos.menos5 },
          { titulo: '≥ 5 L', num: true, valor: (c) => c.rangos.desde5 },
          { titulo: '≥ 8 L', num: true, valor: (c) => c.rangos.desde8 },
          { titulo: '≥ 10 L', num: true, valor: (c) => c.rangos.desde10 },
          { titulo: '≥ 12 L', num: true, valor: (c) => c.rangos.desde12 },
        ]} />
        <span className="suave">Solo cuentan las vacas en producción. Toca un control para ver sus vacas.</span>
      </div>
      {sel && (
        <div className="tarjeta" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <h2>Vacas del control del {fmt(sel)}: {textoCuenta(vacas, (e) => porId.get(e.animalId))}</h2>
          <TablaDatos filas={vacas.sort((a, b) => (b.valor ?? -1) - (a.valor ?? -1))} clave={(e) => e.id} alFila={(e) => abrir(e.animalId)} animal={(e) => porId.get(e.animalId)} columnas={[
            { titulo: 'Vaca', valor: (e) => textoAnimal(porId.get(e.animalId)!), celda: (e) => <ChipAnimal a={porId.get(e.animalId)!} /> },
            { titulo: 'Raza', valor: (e) => porId.get(e.animalId)!.raza },
            { titulo: 'Estado en el control', valor: (e) => e.texto, clase: (e) => (e.texto === ESTADO_SECA ? 'resultado falta' : '') },
            { titulo: 'Días en leche ese día', num: true, valor: (e) => (e.texto === ESTADO_PRODUCCION ? diasEnLeche(ultimoPartoHasta(ctx.get(e.animalId)?.partos ?? [], sel), sel) : null) },
            { titulo: 'Mañana', num: true, valor: (e) => n(e.datos?.am), celda: (e) => litrosTxt(n(e.datos?.am)) },
            { titulo: 'Tarde', num: true, valor: (e) => n(e.datos?.pm), celda: (e) => litrosTxt(n(e.datos?.pm)) },
            { titulo: 'Total', num: true, valor: (e) => e.valor, celda: (e) => <strong>{litrosTxt(e.valor)}</strong> },
            { titulo: 'Trabajo', valor: (e) => e.trabajo },
          ]} />
        </div>
      )}
    </div>
  );
}

const ESTADOS: Record<string, string> = { produccion: 'En producción', seca: 'Seca', parida: 'Parida (sin control todavía)', 'sin control': 'Sin controles en el filtro' };

export function HojaVaca({ datos, filas, leche, ctx, elegido, setSel }: { datos: Datos; filas: FilaVaca[]; leche: EventoTrabajo[]; ctx: Map<string, ContextoVaca>; elegido: Animal | null; setSel: (id: string) => void }) {
  const [q, setQ] = useState('');
  const porVaca = useMemo(() => {
    const m = new Map<string, EventoTrabajo[]>();
    for (const e of leche) m.set(e.animalId, [...(m.get(e.animalId) ?? []), e]);
    return m;
  }, [leche]);
  const fila = useMemo(() => new Map(filas.map((x) => [x.id, x])), [filas]);
  const encontrados = useMemo(() => {
    const base = q.trim() ? datos.animales.filter((a) => coincideAnimal(a, q)) : datos.animales.filter((a) => porVaca.has(a.id));
    return base.sort((x, y) => (q.trim() ? puntajeAnimal(x, q) - puntajeAnimal(y, q) : 0) || Number(porVaca.has(y.id)) - Number(porVaca.has(x.id))).slice(0, 80);
  }, [q, datos.animales, porVaca]);
  const a = elegido ?? (encontrados.length === 1 ? encontrados[0] : null);
  const v = a ? fila.get(a.id)?.v : undefined;
  return (
    <div className="repro-hoja">
      <div className="tarjeta repro-lista">
        <Buscador q={q} setQ={setQ} autoFocus />
        <div className="lista-animales">
          {encontrados.map((x) => (
            <button key={x.id} className={a?.id === x.id ? 'sel' : ''} onClick={() => setSel(x.id)}>
              <ChipAnimal a={x} sinLapiz />
              <span className="suave" style={{ textAlign: 'right' }}>{x.raza}<br />{fila.get(x.id)?.v.del != null ? `${num(fila.get(x.id)!.v.del!)} días en leche` : `${porVaca.get(x.id)?.length ?? 0} controles`}</span>
            </button>
          ))}
        </div>
      </div>
      <div className="tarjeta">
        {!a && <p className="muted" style={{ margin: 0 }}>Elige una vaca de la lista.</p>}
        {a && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div><h2><ChipAnimal a={a} grande /></h2><span className="muted">{descripcionAnimal(a)}{conBaja(a) ? ` · ${a.estado}` : ''}</span></div>
            {v && (
              <div className="cuadros-dato hoja-lactancia">
                <div className="cuadro"><span className="k">Estado</span><span className="v">{ESTADOS[v.estado]}</span><span className="d">{v.ultimo ? `último control ${fmt(v.ultimo.fecha)}` : ''}</span></div>
                <div className="cuadro"><span className="k">Días en leche</span><span className="v">{v.del === null ? '—' : num(v.del)}</span><span className="d">{v.parto ? `parió el ${fmt(v.parto)}` : 'sin parto registrado'}</span></div>
                <div className="cuadro"><span className="k">Pico productivo</span><span className="v">{textoPico(v) || 'No'}</span><span className="d">máximo de la lactancia {litrosTxt(v.maximoLactancia)}</span></div>
                <div className="cuadro"><span className="k">Días abiertos</span><span className="v" style={{ color: v.abiertaMas90 ? 'var(--rojo)' : undefined }}>{v.diasAbiertos === null ? '—' : num(v.diasAbiertos)}</span><span className="d">{textoAbiertos(v) || '—'}</span></div>
                <div className="cuadro"><span className="k">Parto probable</span><span className="v">{fmt(v.partoProbable) || '—'}</span><span className="d">{v.diasAlParto === null ? '' : v.diasAlParto < 0 ? `pasó hace ${num(-v.diasAlParto)} días` : `faltan ${num(v.diasAlParto)} días`}</span></div>
              </div>
            )}
            <LecheDeVaca eventos={porVaca.get(a.id) ?? []} partos={ctx.get(a.id)?.partos ?? []} />
          </div>
        )}
      </div>
    </div>
  );
}
