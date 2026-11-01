// Panel de filtros por cada dato (v0.9.8): una lista desplegable por dato, como en Excel pero a la vista. Las listas
// tienen buscador (Enter deja solo lo que coincide), «Seleccionar todo», «(En blanco)» y cuántos hay de cada valor
// contando con los demás filtros puestos; los números y fechas, desde – hasta. Arriba, lo filtrado en palabras.
import { useEffect, useMemo, useRef, useState } from 'react';
import type { Dimension, Filtro, Filtros } from '../../packages/reglas/src/filtros.ts';
import { EN_BLANCO, aplicarFiltros, conteos, extremos, filtroVacio, textoFiltro } from '../../packages/reglas/src/filtros.ts';
import { fmt, toDate } from '../../packages/reglas/src/texto.ts';
import { num } from '../util.ts';

interface Props<T> {
  filas: T[];
  dims: Dimension<T>[];
  filtros: Filtros;
  setFiltros: (f: Filtros) => void;
  /** Grupos en orden; los primeros `abiertos` se ven de entrada, el resto con «Más filtros». */
  grupos: string[];
  abiertos?: number;
  /** Más chico: cada grupo en una línea, con su título a la izquierda (formulario de la jornada). */
  compacto?: boolean;
}

export default function FiltrosDatos<T>({ filas, dims, filtros, setFiltros, grupos, abiertos = 2, compacto = false }: Props<T>) {
  const [abierto, setAbierto] = useState<string | null>(null);
  const [mas, setMas] = useState(false);
  const activos = dims.filter((d) => !filtroVacio(filtros[d.clave]));
  const quedan = useMemo(() => aplicarFiltros(filas, dims, filtros).length, [filas, dims, filtros]);
  const poner = (clave: string, f: Filtro | null) => {
    const n = { ...filtros };
    if (f) n[clave] = f; else delete n[clave];
    setFiltros(n);
  };
  const visibles = mas ? grupos : grupos.slice(0, abiertos);
  return (
    <div className={'filtros-datos' + (compacto ? ' fd-compacto' : '')}>
      <div className="fd-cabeza">
        <span className="fd-total"><strong>{num(quedan)}</strong> de {num(filas.length)} animales</span>
        {activos.map((d) => (
          <span key={d.clave} className="fd-activo">
            <button type="button" onClick={() => setAbierto(d.clave)} title="Cambiar este filtro">{textoFiltro(d, filtros[d.clave], fmt)}</button>
            <button type="button" className="x" aria-label={`Quitar el filtro ${d.titulo}`} onClick={() => poner(d.clave, null)}>×</button>
          </span>
        ))}
        {activos.length > 1 && <button type="button" className="boton chico" onClick={() => setFiltros({})}>Quitar todos los filtros</button>}
      </div>
      {visibles.map((g) => {
        const ds = dims.filter((d) => d.grupo === g);
        if (!ds.length) return null;
        return (
          <div key={g} className="fd-grupo">
            <span className="fd-titulo">{g}</span>
            <div className="fd-botones">
              {ds.map((d) => (
                <div key={d.clave} className="fd-celda">
                  <button type="button" className={'fd-boton' + (!filtroVacio(filtros[d.clave]) ? ' on' : '') + (abierto === d.clave ? ' abierto' : '')} onClick={() => setAbierto(abierto === d.clave ? null : d.clave)} aria-expanded={abierto === d.clave}>
                    <span>{d.titulo}</span><span className="v">▾</span>
                  </button>
                  {abierto === d.clave && (
                    <Desplegable d={d} filas={aplicarFiltros(filas, dims, filtros, d.clave)} filtro={filtros[d.clave]} cerrar={() => setAbierto(null)} poner={(f) => { poner(d.clave, f); setAbierto(null); }} />
                  )}
                </div>
              ))}
            </div>
          </div>
        );
      })}
      {/* un filtro activo de un grupo cerrado se puede abrir desde su chip de arriba */}
      {abierto && !visibles.includes(dims.find((d) => d.clave === abierto)?.grupo ?? '') && (() => {
        const d = dims.find((x) => x.clave === abierto)!;
        return <div className="fd-celda suelta"><Desplegable d={d} filas={aplicarFiltros(filas, dims, filtros, d.clave)} filtro={filtros[d.clave]} cerrar={() => setAbierto(null)} poner={(f) => { poner(d.clave, f); setAbierto(null); }} /></div>;
      })()}
      {grupos.length > abiertos && (
        <button type="button" className="boton chico fd-mas" onClick={() => setMas((x) => !x)}>
          {mas ? 'Menos filtros' : `Más filtros (${num(dims.filter((d) => !grupos.slice(0, abiertos).includes(d.grupo)).length)} datos más: ${grupos.slice(abiertos).join(', ').toLowerCase()})`}
        </button>
      )}
    </div>
  );
}

function Desplegable<T>({ d, filas, filtro, cerrar, poner }: { d: Dimension<T>; filas: T[]; filtro: Filtro | undefined; cerrar: () => void; poner: (f: Filtro | null) => void }) {
  const caja = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const fuera = (e: MouseEvent) => { if (caja.current && !caja.current.contains(e.target as Node) && !(e.target as HTMLElement).closest?.('.fd-boton, .fd-activo')) cerrar(); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') cerrar(); };
    document.addEventListener('mousedown', fuera);
    document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('mousedown', fuera); document.removeEventListener('keydown', esc); };
  }, [cerrar]);
  return (
    <div className="fd-menu" ref={caja} role="dialog" aria-label={`Filtro: ${d.titulo}`}>
      {d.tipo === 'lista' ? <MenuLista d={d} filas={filas} filtro={filtro} poner={poner} /> : <MenuRango d={d} filas={filas} filtro={filtro} poner={poner} />}
    </div>
  );
}

function MenuLista<T>({ d, filas, filtro, poner }: { d: Dimension<T>; filas: T[]; filtro: Filtro | undefined; poner: (f: Filtro | null) => void }) {
  const valores = useMemo(() => conteos(filas, d), [filas, d]);
  const todos = valores.map(([v]) => v);
  const [sel, setSel] = useState<Set<string>>(() => new Set(filtro?.tipo === 'lista' ? filtro.sel : todos));
  const [q, setQ] = useState('');
  const norm = (x: string) => x.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
  const vis = q.trim() ? valores.filter(([v]) => norm(v).includes(norm(q.trim()))) : valores;
  const tog = (v: string) => { const s = new Set(sel); if (s.has(v)) s.delete(v); else s.add(v); setSel(s); };
  const aceptar = (s: Set<string>) => {
    // todo marcado = sin filtro (como en Excel); se conservan los elegidos que hoy no aparecen por otros filtros
    const fuera = filtro?.tipo === 'lista' ? filtro.sel.filter((v) => !todos.includes(v)) : [];
    if (todos.every((v) => s.has(v)) && !fuera.length) poner(null);
    else poner({ tipo: 'lista', sel: [...new Set([...s, ...fuera])] });
  };
  return (
    <>
      <input type="search" autoFocus value={q} placeholder="Buscar… (Enter deja solo lo que coincide)" aria-label={`Buscar en ${d.titulo}`}
        onChange={(e) => setQ(e.currentTarget.value)}
        onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); if (q.trim()) aceptar(new Set(vis.map(([v]) => v))); else aceptar(sel); } }} />
      <div className="fd-acciones">
        <button type="button" onClick={() => setSel(new Set(todos))}>Seleccionar todo</button>
        <button type="button" onClick={() => setSel(new Set())}>Ninguno</button>
        {q.trim() && <button type="button" onClick={() => setSel(new Set(vis.map(([v]) => v)))}>Solo lo buscado ({num(vis.length)})</button>}
      </div>
      <div className="fd-lista">
        {vis.map(([v, n]) => (
          <label key={v} className={v === EN_BLANCO ? 'blanco' : ''}>
            <input type="checkbox" checked={sel.has(v)} onChange={() => tog(v)} />
            <span className="t">{v}</span>
            <span className="n">{num(n)}</span>
          </label>
        ))}
        {!vis.length && <span className="suave">Nada con «{q}».</span>}
      </div>
      <div className="fd-pie">
        <button type="button" className="boton chico primario" onClick={() => aceptar(sel)} disabled={!sel.size}>Aplicar</button>
        <button type="button" className="boton chico" onClick={() => poner(null)}>Quitar este filtro</button>
      </div>
    </>
  );
}

function MenuRango<T>({ d, filas, filtro, poner }: { d: Dimension<T>; filas: T[]; filtro: Filtro | undefined; poner: (f: Filtro | null) => void }) {
  const ex = useMemo(() => extremos(filas, d), [filas, d]);
  const r = filtro?.tipo === 'rango' ? filtro : null;
  const aTxt = (v: number | string | null) => (v === null ? '' : d.tipo === 'fecha' ? fmt(String(v)) : String(v).replace('.', ','));
  const [desde, setDesde] = useState(aTxt(r?.desde ?? null));
  const [hasta, setHasta] = useState(aTxt(r?.hasta ?? null));
  const [blanco, setBlanco] = useState(r ? r.blanco : true);
  const [error, setError] = useState('');
  const leer = (t: string): number | string | null | 'error' => {
    if (!t.trim()) return null;
    if (d.tipo === 'fecha') return toDate(t.trim()) ?? 'error';
    const n = Number(t.trim().replace(',', '.'));
    return Number.isFinite(n) ? n : 'error';
  };
  const aplicar = () => {
    const a = leer(desde), b = leer(hasta);
    if (a === 'error' || b === 'error') { setError(d.tipo === 'fecha' ? 'Escribe las fechas como dd/mm/aaaa.' : 'Escribe solo números.'); return; }
    if (a === null && b === null && blanco) { poner(null); return; }
    poner({ tipo: 'rango', desde: a, hasta: b, blanco });
  };
  const atajos: [string, number | null, number | null][] = d.clave === 'r:gestacion'
    ? [['Menos de 3 meses', null, 2.99], ['3 a 5 meses', 3, 5.99], ['6 a 7 meses', 6, 7.99], ['8 meses o más', 8, null]]
    : [];
  return (
    <>
      <span className="suave">{ex.min !== null ? `Va de ${aTxt(ex.min)} a ${aTxt(ex.max)}${d.unidad ? ' ' + d.unidad : ''}` : 'Nadie tiene este dato con los filtros puestos.'}</span>
      {atajos.length > 0 && (
        <div className="fd-acciones">
          {atajos.map(([t, a, b]) => <button key={t} type="button" onClick={() => poner({ tipo: 'rango', desde: a, hasta: b, blanco: false })}>{t}</button>)}
        </div>
      )}
      <div className="fd-rango">
        <label>Desde<input autoFocus value={desde} placeholder={d.tipo === 'fecha' ? 'dd/mm/aaaa' : 'mínimo'} onChange={(e) => setDesde(e.currentTarget.value)} onKeyDown={(e) => { if (e.key === 'Enter') aplicar(); }} /></label>
        <label>Hasta<input value={hasta} placeholder={d.tipo === 'fecha' ? 'dd/mm/aaaa' : 'máximo'} onChange={(e) => setHasta(e.currentTarget.value)} onKeyDown={(e) => { if (e.key === 'Enter') aplicar(); }} /></label>
      </div>
      <label className="fd-check"><input type="checkbox" checked={blanco} onChange={() => setBlanco(!blanco)} /> Incluir los que no tienen el dato ({num(ex.enBlanco)})</label>
      {error && <span className="rojo-txt">{error}</span>}
      <div className="fd-pie">
        <button type="button" className="boton chico primario" onClick={aplicar}>Aplicar</button>
        <button type="button" className="boton chico" onClick={() => poner(null)}>Quitar este filtro</button>
      </div>
    </>
  );
}
