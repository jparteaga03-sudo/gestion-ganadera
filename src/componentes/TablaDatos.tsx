// La tabla de todas las listas de la app: cada columna con su filtro como en Excel (ordenar A→Z / Z→A, buscar, marcar o
// desmarcar cada valor, también «(Vacías)»), la cuenta «N de M» con «Quitar filtros», la cabecera fija y la barra para
// deslizarse de lado siempre a la vista (arriba de la tabla y abajo del cuadro, que tiene alto propio). Con muchas filas
// se muestran de a 300 con «Mostrar más».
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { MenuFiltro, VACIAS } from '../planilla/Planilla.tsx';
import { celdaDato, claseDeTitulo } from './Etiqueta.tsx';
import { num } from '../util.ts';
import { frases } from '../../packages/reglas/src/texto.ts';
import type { ConBaja } from './marcaBaja.ts';
import { columnaBaja, filaClaseBaja, tieneBaja } from './marcaBaja.ts';

export interface ColumnaTabla<T> {
  titulo: string;
  /** Texto (o número) con que se filtra y se ordena. */
  valor: (f: T) => string | number | null | undefined;
  /** Lo que se dibuja; si falta, el valor. */
  celda?: (f: T) => ReactNode;
  num?: boolean;
  clase?: (f: T) => string;
  /** Columna de botones o casillas: sin filtro. */
  sinFiltro?: boolean;
  ancho?: number;
}

interface Props<T> {
  filas: T[];
  columnas: ColumnaTabla<T>[];
  clave: (f: T, i: number) => string;
  vacio?: string;
  /** Alto máximo del cuadro (la barra horizontal queda siempre a la vista). */
  alto?: string;
  compacta?: boolean;
  porPagina?: number;
  filaClase?: (f: T) => string;
  alFila?: (f: T) => void;
  /** Sin la línea «N de M» (tablas cortas de resumen). */
  sinCuenta?: boolean;
  /** Para avisar afuera cuántas quedaron con los filtros. */
  alFiltrar?: (visibles: T[]) => void;
  /**
   * El animal de cada fila (listas de participación en trabajos): si murió, se vendió o se descartó, su fila va en
   * rojo con «murió el …» (columna «Baja», si la lista no la trae) y la cuenta dice cuántos no cuentan.
   */
  animal?: (f: T) => ConBaja | null | undefined;
}

/** Texto de una celda (y de los valores del filtro): las fechas aaaa-mm-dd se ven como dd/mm/aaaa y cada frase
 *  empieza con mayúscula (frases). */
const texto = (v: string | number | null | undefined) => {
  const t = (v === null || v === undefined ? '' : String(v)).trim();
  return /^\d{4}-\d{2}-\d{2}$/.test(t) ? `${t.slice(8, 10)}/${t.slice(5, 7)}/${t.slice(0, 4)}` : frases(t);
};

export default function TablaDatos<T>({ filas, columnas, clave, vacio = 'Nada para mostrar.', alto = 'min(70vh, 760px)', compacta = true, porPagina = 300, filaClase, alFila, sinCuenta = false, alFiltrar, animal }: Props<T>) {
  const hayBajas = useMemo(() => !!animal && filas.some((f) => tieneBaja(animal(f))), [filas, animal]);
  const columnasIn = columnas;
  columnas = useMemo(() => (hayBajas && animal && !columnasIn.some((c) => c.titulo === 'Baja') ? [...columnasIn, columnaBaja(animal)] : columnasIn), [columnasIn, hayBajas, animal]);
  const [filtros, setFiltros] = useState<Map<number, Set<string>>>(new Map());
  const [orden, setOrden] = useState<{ c: number; dir: 1 | -1 } | null>(null);
  const [menu, setMenu] = useState<{ c: number; x: number; y: number } | null>(null);
  const [limite, setLimite] = useState(porPagina);
  const caja = useRef<HTMLDivElement | null>(null);
  const arriba = useRef<HTMLDivElement | null>(null);
  const [ancho, setAncho] = useState(0);
  const [desborda, setDesborda] = useState(false);

  const vistas = useMemo(() => {
    let l = filas;
    for (const [c, sel] of filtros) {
      const col = columnas[c];
      if (!col) continue;
      l = l.filter((f) => sel.has(texto(col.valor(f)) || VACIAS));
    }
    if (orden) {
      const col = columnas[orden.c];
      l = [...l].sort((x, y) => {
        const a = col.valor(x), b = col.valor(y);
        const va = a === null || a === undefined || a === '', vb = b === null || b === undefined || b === '';
        if (va || vb) return va === vb ? 0 : va ? 1 : -1; // vacías al final
        if (typeof a === 'number' && typeof b === 'number') return (a - b) * orden.dir;
        return String(a).localeCompare(String(b), 'es', { numeric: true }) * orden.dir;
      });
    }
    return l;
  }, [filas, columnas, filtros, orden]);

  // avisa al dueño solo si cambiaron las filas que se ven (las columnas llegan nuevas en cada render: comparar por
  // contenido evita un bucle de renders cuando hay un filtro puesto)
  const ultimasAvisadas = useRef<T[] | null>(null);
  useEffect(() => {
    const u = ultimasAvisadas.current;
    if (u && u.length === vistas.length && u.every((x, i) => x === vistas[i])) return;
    ultimasAvisadas.current = vistas;
    alFiltrar?.(vistas);
  }, [vistas]);
  useEffect(() => { setLimite(porPagina); }, [filtros, orden, porPagina]);

  // barra de arriba: mismo ancho que la tabla y sincronizada con la de abajo
  useLayoutEffect(() => {
    const el = caja.current;
    if (!el) return;
    const medir = () => { setAncho(el.scrollWidth); setDesborda(el.scrollWidth > el.clientWidth + 2); };
    medir();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(medir) : null;
    ro?.observe(el);
    const t = el.querySelector('table');
    if (t && ro) ro.observe(t);
    return () => ro?.disconnect();
  }, [vistas, limite, columnas]);
  const sync = (de: 'caja' | 'arriba') => {
    const a = caja.current, b = arriba.current;
    if (!a || !b) return;
    if (de === 'caja') { if (b.scrollLeft !== a.scrollLeft) b.scrollLeft = a.scrollLeft; }
    else if (a.scrollLeft !== b.scrollLeft) a.scrollLeft = b.scrollLeft;
  };

  // Tropa, Estado, Categoría, Funciones y Estado reproductivo: píldoras de color como en la manga (por el título)
  const conColor = useMemo(() => columnas.map((c) => !c.celda && claseDeTitulo(c.titulo) !== null), [columnas]);
  const hayFiltros = filtros.size > 0;
  const mostradas = vistas.slice(0, limite);
  return (
    <div className="tabla-datos">
      {!sinCuenta && (
        <div className="tabla-cuenta">
          <span>{hayFiltros ? <><strong>{num(vistas.length)}</strong> de {num(filas.length)}</> : <><strong>{num(filas.length)}</strong> {filas.length === 1 ? 'fila' : 'filas'}</>}</span>
          {hayBajas && animal && (() => { const n = vistas.filter((f) => tieneBaja(animal(f))).length; return n ? <span className="cuenta-baja">{num(n)} con baja (en rojo, no cuentan)</span> : null; })()}
          {hayFiltros && <button className="boton chico" onClick={() => setFiltros(new Map())}>Quitar filtros</button>}
          {orden && <button className="boton chico" onClick={() => setOrden(null)}>Quitar orden</button>}
          <span className="suave">Toca ▾ en una columna para filtrar u ordenar, como en Excel.</span>
        </div>
      )}
      <div className="barra-arriba" ref={arriba} onScroll={() => sync('arriba')} style={{ display: desborda ? 'block' : 'none' }}>
        <div style={{ width: ancho, height: 1 }} />
      </div>
      <div className="tabla-caja" ref={caja} onScroll={() => sync('caja')} style={{ maxHeight: alto, flex: 'none' }}>
        <table className={'tabla' + (compacta ? ' compacta' : '')}>
          <thead>
            <tr>
              {columnas.map((c, i) => {
                const activo = filtros.has(i) || orden?.c === i;
                return (
                  <th key={i} className={c.num ? 'num' : ''} style={c.ancho ? { minWidth: c.ancho } : undefined}>
                    <span className="th-celda">
                      <span>{c.titulo}</span>
                      {!c.sinFiltro && (
                        <button
                          type="button" className={'th-filtro' + (activo ? ' activo' : '')} aria-label={`Filtrar ${c.titulo}`} title="Filtrar u ordenar"
                          onClick={(e) => {
                            const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
                            setMenu(menu?.c === i ? null : { c: i, x: Math.max(8, Math.min(r.left - 120, window.innerWidth - 300)), y: Math.min(r.bottom + 4, window.innerHeight - 380) });
                          }}
                        >
                          {filtros.has(i) ? '⚑' : orden?.c === i ? (orden.dir === 1 ? '▲' : '▼') : '▾'}
                        </button>
                      )}
                    </span>
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {mostradas.map((f, i) => (
              <tr key={clave(f, i)} className={[filaClase?.(f) ?? '', animal ? filaClaseBaja(animal(f)) : ''].join(' ').trim()} onClick={alFila ? () => alFila(f) : undefined} style={alFila ? undefined : { cursor: 'default' }}>
                {columnas.map((c, j) => <td key={j} className={[c.num ? 'num' : '', c.clase?.(f) ?? ''].join(' ')}>{c.celda ? c.celda(f) : conColor[j] ? celdaDato(c.titulo, c.valor(f)) ?? texto(c.valor(f)) : texto(c.valor(f))}</td>)}
              </tr>
            ))}
            {!vistas.length && <tr><td colSpan={columnas.length} className="muted">{hayFiltros ? 'Ninguna fila con estos filtros.' : vacio}</td></tr>}
          </tbody>
        </table>
      </div>
      {vistas.length > limite && (
        <div className="fila" style={{ gap: 8, alignItems: 'center' }}>
          <span className="suave">Se muestran {num(limite)} de {num(vistas.length)}.</span>
          <button className="boton chico" onClick={() => setLimite(limite + porPagina * 3)}>Mostrar más</button>
          <button className="boton chico" onClick={() => setLimite(vistas.length)}>Mostrar todas</button>
        </div>
      )}
      {menu && columnas[menu.c] && (
        <MenuFiltro
          col={{ titulo: columnas[menu.c].titulo, texto: (f: T) => texto(columnas[menu.c].valor(f)) }}
          filas={filas} x={menu.x} y={menu.y} seleccion={filtros.get(menu.c)} orden={orden?.c === menu.c ? orden.dir : 0}
          cerrar={() => setMenu(null)}
          ordenar={(dir) => { setOrden(dir ? { c: menu.c, dir } : null); setMenu(null); }}
          filtrar={(sel) => {
            const m = new Map(filtros);
            if (sel) m.set(menu.c, sel);
            else m.delete(menu.c);
            setFiltros(m);
            setMenu(null);
          }}
        />
      )}
    </div>
  );
}
