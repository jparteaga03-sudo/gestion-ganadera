// Planilla tipo Excel: seleccionar con el mouse o el teclado, copiar (Ctrl+C), pegar (Ctrl+V) bloques
// copiados de Excel, escribir, borrar, filtrar y ordenar por columna. No guarda nada por sí misma:
// entrega los textos al dueño de la pantalla, que los interpreta y los deja pendientes hasta «Guardar».
import type { CSSProperties } from 'react';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { ClipboardEvent as EventoPortapapeles, KeyboardEvent as EventoTecla, ReactNode } from 'react';
import { escribirTSV, leerTSV } from '../../packages/reglas/src/tsv.ts';
import { frases } from '../../packages/reglas/src/texto.ts';
import type { ColumnaPlanilla, Operacion, ResumenEscritura, Revision } from './edicion.ts';
import { num } from '../util.ts';
import { celdaDato, claseDeTitulo } from '../componentes/Etiqueta.tsx';

const ALTO = 28;
const ALTO_CAB = 34;
const ANCHO_NUM = 74;
// celdas sin dato en el filtro de una columna: se pueden desmarcar como en Excel
// («(En blanco)» y no «(vacías)», que en el hato se confunde con las vacas vacías)
export const VACIAS = '(Vacías)';

export interface MarcaFila {
  nuevo: boolean;
  anulado: boolean;
  pendientes?: Set<string>;
  invalidos?: Map<string, string>;
}

export interface PropsPlanilla<F extends { id: string }> {
  filas: F[];
  columnas: ColumnaPlanilla<F>[];
  marca: (f: F) => MarcaFila;
  /** Filtro de afuera (búsqueda, solo con error…) y una clave que cambia cuando cambia ese filtro. */
  filtroExterno: (f: F) => boolean;
  claveFiltroExterno: string;
  /** Sube cuando se recargan los datos desde la base (se recalcula qué filas se ven). */
  version: number;
  crearFila: () => F;
  escribir: (ops: Operacion[], nuevas: F[]) => ResumenEscritura;
  deshacer: () => void;
  rehacer: () => void;
  alCambiarFilaActiva?: (f: F | null) => void;
  alAbrirFicha?: (f: F) => void;
  /** El lápiz de la fila: editar el animal o desactivar una alerta. */
  alEditar?: (f: F) => void;
  /** Filas seleccionadas (para anular desde afuera). */
  alCambiarSeleccion?: (ids: string[]) => void;
  /** ¿Es el título de alguna columna? Si lo pegado empieza con títulos, deben coincidir con las columnas de destino. */
  esTituloConocido?: (texto: string) => boolean;
  barra?: ReactNode;
}

interface Pos { r: number; c: number }
interface Mensaje { texto: string; tipo: 'ok' | 'error' | 'info' }

export default function Planilla<F extends { id: string }>(p: PropsPlanilla<F>) {
  const { columnas } = p;
  const [filtros, setFiltros] = useState<Map<string, Set<string>>>(new Map());
  const [orden, setOrden] = useState<{ clave: string; dir: 1 | -1 } | null>(null);
  const [idsVis, setIdsVis] = useState<string[]>([]);
  const [selA, setSelA] = useState<Pos>({ r: 0, c: 0 });
  const [selB, setSelB] = useState<Pos>({ r: 0, c: 0 });
  const [editando, setEditando] = useState<{ r: number; c: number; texto: string } | null>(null);
  const [menu, setMenu] = useState<{ c: number; x: number; y: number } | null>(null);
  const [vista, setVista] = useState({ top: 0, left: 0, alto: 600, ancho: 1000 });
  const [mensaje, setMensaje] = useState<Mensaje | null>(null);
  const caja = useRef<HTMLDivElement>(null);
  // El foco queda en un cuadro de texto invisible: así Ctrl+C, Ctrl+V y Ctrl+X funcionan siempre.
  const captura = useRef<HTMLTextAreaElement>(null);
  const foco = useCallback(() => captura.current?.focus({ preventScroll: true }), []);
  const edRef = useRef<typeof editando>(null);
  edRef.current = editando;
  const arrastrando = useRef(false);
  const xs = useMemo(() => {
    const r = [0];
    for (const c of columnas) r.push(r[r.length - 1] + c.ancho);
    return r;
  }, [columnas]);
  const anchoTotal = ANCHO_NUM + xs[xs.length - 1];
  // Tropa, Estado, Categoría, Funciones y Estado reproductivo: píldoras de color como en la manga (por el título)
  const conColor = useMemo(() => columnas.map((c) => claseDeTitulo(c.titulo) !== null), [columnas]);

  // ---------------------------------------------------------------- filas visibles
  // Se recalculan solo al cambiar filtros, orden o búsqueda (no al editar): así una fila no
  // desaparece en medio del trabajo porque ya no cumple el filtro.
  const porId = useMemo(() => new Map(p.filas.map((f) => [f.id, f])), [p.filas]);
  const hayFiltros = filtros.size > 0 || orden !== null || p.claveFiltroExterno !== '';
  useEffect(() => {
    let l = p.filas.filter((f) => p.filtroExterno(f));
    for (const [clave, valores] of filtros) {
      const col = columnas.find((c) => c.clave === clave);
      if (col) l = l.filter((f) => valores.has(col.texto(f).trim() || VACIAS));
    }
    if (orden) {
      const col = columnas.find((c) => c.clave === orden.clave);
      if (col) {
        const v = (f: F) => (col.orden ? col.orden(f) : col.texto(f));
        l = l
          .map((f, i) => ({ f, i }))
          .sort((a, b) => {
            const x = v(a.f), y = v(b.f);
            if (!x && y) return 1;
            if (x && !y) return -1;
            return orden.dir * x.localeCompare(y, 'es', { numeric: true, sensitivity: 'base' }) || a.i - b.i;
          })
          .map((x) => x.f);
      }
    }
    setIdsVis(l.map((f) => f.id));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [p.version, filtros, orden, p.claveFiltroExterno]);
  // filas nuevas (pegadas o agregadas) se suman al final aunque haya filtros
  useEffect(() => {
    const ya = new Set(idsVis);
    const extra = p.filas.filter((f) => !ya.has(f.id) && p.marca(f).nuevo).map((f) => f.id);
    if (extra.length) setIdsVis((v) => [...v, ...extra]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [p.filas]);
  const vis = useMemo(() => idsVis.map((id) => porId.get(id)).filter((f): f is F => Boolean(f)), [idsVis, porId]);

  const r1 = Math.min(selA.r, selB.r), r2 = Math.max(selA.r, selB.r);
  const c1 = Math.min(selA.c, selB.c), c2 = Math.max(selA.c, selB.c);
  const filaActiva = vis[selB.r] ?? null;

  useEffect(() => {
    p.alCambiarFilaActiva?.(filaActiva);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filaActiva?.id]);
  useEffect(() => {
    p.alCambiarSeleccion?.(vis.slice(r1, r2 + 1).map((f) => f.id));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [r1, r2, vis]);

  const avisar = useCallback((texto: string, tipo: Mensaje['tipo'] = 'info') => setMensaje({ texto, tipo }), []);
  useEffect(() => {
    if (!mensaje) return;
    const t = setTimeout(() => setMensaje(null), mensaje.tipo === 'error' ? 12000 : 7000);
    return () => clearTimeout(t);
  }, [mensaje]);

  // ---------------------------------------------------------------- vista y desplazamiento
  useLayoutEffect(() => {
    const el = caja.current;
    if (!el) return;
    const medir = () => setVista((v) => ({ ...v, alto: el.clientHeight, ancho: el.clientWidth }));
    medir();
    const ro = new ResizeObserver(medir);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const asegurarVisible = useCallback((pos: Pos) => {
    const el = caja.current;
    if (!el) return;
    const top = pos.r * ALTO;
    if (top < el.scrollTop) el.scrollTop = top;
    else if (top + ALTO > el.scrollTop + el.clientHeight - ALTO_CAB) el.scrollTop = top + ALTO - el.clientHeight + ALTO_CAB;
    const x = xs[pos.c] ?? 0;
    const w = columnas[pos.c]?.ancho ?? 0;
    if (x < el.scrollLeft) el.scrollLeft = x;
    else if (ANCHO_NUM + x + w > el.scrollLeft + el.clientWidth) el.scrollLeft = ANCHO_NUM + x + w - el.clientWidth;
  }, [xs, columnas]);

  const mover = (b: Pos, extender: boolean) => {
    const pos = { r: Math.max(0, Math.min(vis.length - 1, b.r)), c: Math.max(0, Math.min(columnas.length - 1, b.c)) };
    setSelB(pos);
    if (!extender) setSelA(pos);
    asegurarVisible(pos);
  };

  // ---------------------------------------------------------------- textos de celdas
  const textoCelda = (f: F, col: ColumnaPlanilla<F>) => p.marca(f).invalidos?.get(col.clave) ?? col.texto(f);

  // ---------------------------------------------------------------- escribir, pegar, borrar, copiar
  const confirmarEdicion = (moverA?: Pos) => {
    const ed = edRef.current;
    if (!ed) return;
    edRef.current = null;
    const f = vis[ed.r];
    const col = columnas[ed.c];
    setEditando(null);
    if (f && col?.escribir && ed.texto !== textoCelda(f, col)) {
      const r = p.escribir([{ id: f.id, clave: col.clave, texto: ed.texto }], []);
      if (r.errores) avisar('No se entendió lo escrito: la celda queda en rojo hasta corregirla.', 'error');
      else if (r.avisos.size) avisar([...r.avisos.keys()].join(' · '));
    }
    foco();
    if (moverA) mover(moverA, false);
  };

  const empezarEdicion = (pos: Pos, texto?: string) => {
    const f = vis[pos.r];
    const col = columnas[pos.c];
    if (!f || !col) return;
    if (!col.escribir) {
      avisar(`«${col.titulo}» se calcula sola: no se escribe.`);
      return;
    }
    if (p.marca(f).anulado) {
      avisar('Esta fila está marcada para anular.');
      return;
    }
    setEditando({ r: pos.r, c: pos.c, texto: texto ?? textoCelda(f, col) });
  };

  const pegar = (texto: string) => {
    let m = leerTSV(texto);
    if (!m.length) return;
    let omitioTitulos = false;
    const llenas = m[0].filter((t) => t.trim());
    const conocidos = llenas.filter((t) => p.esTituloConocido?.(t) || columnas.some((c) => c.esTitulo?.(t))).length;
    if (m.length > 1 && llenas.length && conocidos >= Math.ceil(llenas.length / 2)) {
      // lo pegado trae la fila de títulos: cada título tiene que caer en su columna
      const mala = m[0].map((t, j) => ({ t: t.trim(), col: columnas[c1 + j] })).find((x) => x.t && !x.col?.esTitulo?.(x.t));
      if (mala) {
        avisar(
          `No pegué nada: la columna «${mala.t.replace(/\s+/g, ' ')}» de tu Excel caería en «${mala.col?.titulo ?? 'fuera de la planilla'}». ` +
          'Revisa en qué celda empiezas a pegar, o usa «Pegar comparando con Excel…», que acomoda cada columna por su título.',
          'error',
        );
        return;
      }
      m = m.slice(1);
      omitioTitulos = true;
    }
    const ops: Operacion[] = [];
    const nuevas: F[] = [];
    let soloLectura = 0;
    let fuera = 0;
    const unaCelda = m.length === 1 && m[0].length === 1;
    if (unaCelda && (r2 > r1 || c2 > c1)) {
      for (let r = r1; r <= r2; r++) {
        for (let c = c1; c <= c2; c++) {
          const col = columnas[c];
          if (!col.escribir) { soloLectura++; continue; }
          if (p.marca(vis[r]).anulado) continue;
          ops.push({ id: vis[r].id, clave: col.clave, texto: m[0][0] });
        }
      }
    } else {
      const faltan = r1 + m.length - vis.length;
      if (faltan > 0 && hayFiltros) {
        avisar(`Lo copiado tiene ${num(m.length)} filas y desde aquí hay solo ${num(vis.length - r1)}. Para agregar filas nuevas al final, primero quita los filtros, el orden y la búsqueda.`, 'error');
        return;
      }
      for (let i = 0; i < Math.max(0, faltan); i++) nuevas.push(p.crearFila());
      for (let i = 0; i < m.length; i++) {
        const f = i + r1 < vis.length ? vis[i + r1] : nuevas[i + r1 - vis.length];
        if (!f || (i + r1 < vis.length && p.marca(f).anulado)) continue;
        for (let j = 0; j < m[i].length; j++) {
          const col = columnas[c1 + j];
          if (!col) { fuera++; continue; }
          if (!col.escribir) { soloLectura++; continue; }
          ops.push({ id: f.id, clave: col.clave, texto: m[i][j] });
        }
      }
    }
    const r = p.escribir(ops, nuevas);
    const filasPegadas = unaCelda ? r2 - r1 + 1 : m.length;
    const partes = [`Pegaste ${num(filasPegadas)} ${filasPegadas === 1 ? 'fila' : 'filas'}: ${num(r.cambiaron)} ${r.cambiaron === 1 ? 'celda cambió' : 'celdas cambiaron'}`];
    if (nuevas.length) partes.push(`${num(nuevas.length)} animales nuevos`);
    if (r.errores) partes.push(`${num(r.errores)} en rojo por revisar`);
    if (omitioTitulos) partes.push('se omitió la fila de títulos');
    if (soloLectura) partes.push(`${num(soloLectura)} celdas de columnas que se calculan solas no se tocaron`);
    if (fuera) partes.push(`${num(fuera)} celdas sobraban a la derecha`);
    for (const [a, n] of r.avisos) partes.push(`${a} (${num(n)})`);
    avisar(partes.join(' · ') + '. Ctrl+Z para deshacer.', r.errores ? 'error' : 'ok');
    if (!unaCelda) {
      setSelA({ r: r1, c: c1 });
      setSelB({ r: r1 + m.length - 1, c: Math.min(columnas.length - 1, c1 + (m[0]?.length ?? 1) - 1) });
    }
  };

  const borrar = () => {
    const ops: Operacion[] = [];
    for (let r = r1; r <= r2; r++) {
      if (!vis[r] || p.marca(vis[r]).anulado) continue;
      for (let c = c1; c <= c2; c++) if (columnas[c].escribir) ops.push({ id: vis[r].id, clave: columnas[c].clave, texto: '' });
    }
    if (!ops.length) return;
    const r = p.escribir(ops, []);
    if (r.errores) avisar('Algunas celdas no pueden quedar vacías (por ejemplo, el estado): quedan en rojo.', 'error');
  };

  const textoSeleccion = () => {
    const t: string[][] = [];
    for (let r = r1; r <= r2; r++) {
      const f = vis[r];
      if (!f) continue;
      const fila: string[] = [];
      for (let c = c1; c <= c2; c++) fila.push(textoCelda(f, columnas[c]));
      t.push(fila);
    }
    return escribirTSV(t);
  };

  // ---------------------------------------------------------------- teclado y portapapeles
  const alTeclear = (e: EventoTecla) => {
    if (editando || menu) return;
    const ctrl = e.ctrlKey || e.metaKey;
    const k = e.key;
    const paso = Math.max(1, Math.floor((vista.alto - ALTO_CAB) / ALTO) - 1);
    if (ctrl && (k === 'z' || k === 'Z') && !e.shiftKey) { e.preventDefault(); p.deshacer(); return; }
    if (ctrl && (k === 'y' || k === 'Y' || ((k === 'z' || k === 'Z') && e.shiftKey))) { e.preventDefault(); p.rehacer(); return; }
    if (ctrl && (k === 'a' || k === 'A')) { e.preventDefault(); setSelA({ r: 0, c: 0 }); setSelB({ r: vis.length - 1, c: columnas.length - 1 }); return; }
    if (ctrl && (k === 'c' || k === 'C' || k === 'v' || k === 'V' || k === 'x' || k === 'X')) return; // eventos copy / paste
    const b = selB;
    const nav: Record<string, Pos> = {
      ArrowUp: { r: ctrl ? 0 : b.r - 1, c: b.c },
      ArrowDown: { r: ctrl ? vis.length - 1 : b.r + 1, c: b.c },
      ArrowLeft: { r: b.r, c: ctrl ? 0 : b.c - 1 },
      ArrowRight: { r: b.r, c: ctrl ? columnas.length - 1 : b.c + 1 },
      PageUp: { r: b.r - paso, c: b.c },
      PageDown: { r: b.r + paso, c: b.c },
      Home: { r: ctrl ? 0 : b.r, c: 0 },
      End: { r: ctrl ? vis.length - 1 : b.r, c: columnas.length - 1 },
    };
    if (nav[k]) { e.preventDefault(); mover(nav[k], e.shiftKey); return; }
    if (k === 'Tab') { e.preventDefault(); mover({ r: b.r, c: b.c + (e.shiftKey ? -1 : 1) }, false); return; }
    if (k === 'Enter' || k === 'F2') { e.preventDefault(); empezarEdicion(b); return; }
    if (k === 'Delete' || k === 'Backspace') { e.preventDefault(); borrar(); return; }
    if (k === 'Escape') { setSelA(b); return; }
    if (k.length === 1 && !ctrl && !e.altKey) { e.preventDefault(); empezarEdicion(b, k); }
  };

  const alCopiar = (e: EventoPortapapeles, cortar = false) => {
    if (editando) return;
    e.preventDefault();
    e.clipboardData.setData('text/plain', textoSeleccion());
    if (cortar) borrar();
    avisar(`${cortar ? 'Cortado' : 'Copiado'}: ${num(r2 - r1 + 1)} ${r2 === r1 ? 'fila' : 'filas'} × ${num(c2 - c1 + 1)} ${c2 === c1 ? 'columna' : 'columnas'}. Ya puedes pegarlo en Excel.`);
  };
  const alPegar = (e: EventoPortapapeles) => {
    if (editando) return;
    e.preventDefault();
    pegar(e.clipboardData.getData('text/plain'));
  };
  useEffect(() => {
    setSelA({ r: 0, c: selB.c });
    setSelB({ r: 0, c: selB.c });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [p.claveFiltroExterno]);
  useEffect(() => { foco(); }, [foco]);

  useEffect(() => {
    const fin = () => { arrastrando.current = false; };
    window.addEventListener('mouseup', fin);
    return () => window.removeEventListener('mouseup', fin);
  }, []);

  // ---------------------------------------------------------------- dibujo
  const desde = Math.max(0, Math.floor(vista.top / ALTO) - 6);
  const hasta = Math.min(vis.length, Math.ceil((vista.top + vista.alto) / ALTO) + 6);
  const filasDibujo: ReactNode[] = [];
  for (let r = desde; r < hasta; r++) {
    const f = vis[r];
    const mk = p.marca(f);
    const celdas: ReactNode[] = [];
    columnas.forEach((col, c) => {
      const inval = mk.invalidos?.get(col.clave);
      const rev: Revision | null = inval !== undefined ? null : col.revisar?.(f) ?? null;
      const t = inval ?? col.texto(f);
      const enSel = r >= r1 && r <= r2 && c >= c1 && c <= c2;
      const clases = ['celda'];
      if (!col.escribir) clases.push('lectura');
      if (mk.pendientes?.has(col.clave) || (mk.nuevo && t)) clases.push('pendiente');
      if (inval !== undefined || rev?.error) clases.push('error');
      else if (rev?.aviso) clases.push('aviso');
      if (enSel) clases.push('sel');
      if (r === selB.r && c === selB.c) clases.push('activa');
      const titulo = inval !== undefined ? `No se entendió «${inval}»: ${col.escribir?.(inval, f).error ?? ''}` : rev?.error ?? rev?.aviso ?? (t.length > 18 ? t : undefined);
      const sug = !t && col.sugerencia ? col.sugerencia(f) : '';
      celdas.push(
        <div
          key={col.clave}
          className={clases.join(' ')}
          style={{ width: col.ancho }}
          title={titulo}
          onMouseDown={(e) => {
            if (e.button !== 0) return;
            e.preventDefault();
            if (editando) confirmarEdicion();
            foco();
            setMenu(null);
            if (e.shiftKey) setSelB({ r, c });
            else { setSelA({ r, c }); setSelB({ r, c }); }
            arrastrando.current = true;
          }}
          onMouseEnter={() => { if (arrastrando.current) setSelB({ r, c }); }}
          onDoubleClick={() => empezarEdicion({ r, c })}
        >
          {t && col.resaltarFinal && inval === undefined && t.length > col.resaltarFinal
            ? <>{t.slice(0, -col.resaltarFinal)}<b>{t.slice(-col.resaltarFinal)}</b></>
            : t && conColor[c] && inval === undefined && !rev?.error ? celdaDato(col.titulo, t) ?? frases(t)
            : t ? (inval === undefined ? frases(t) : t) : (sug ? <span className="sugerencia">{sug}</span> : '')}
        </div>,
      );
    });
    filasDibujo.push(
      <div key={f.id} className={'fila-p' + (mk.anulado ? ' anulada' : '') + (mk.nuevo ? ' nueva' : '')} style={{ top: ALTO_CAB + r * ALTO, width: anchoTotal }}>
        <div
          className={'num-fila' + (r >= r1 && r <= r2 ? ' sel' : '')}
          title={mk.nuevo ? 'Animal nuevo (sin guardar)' : mk.anulado ? 'Se anulará al guardar' : 'Doble clic: ver la ficha'}
          onMouseDown={(e) => {
            e.preventDefault();
            if (editando) confirmarEdicion();
            foco();
            if (e.shiftKey) { setSelB({ r, c: columnas.length - 1 }); }
            else { setSelA({ r, c: 0 }); setSelB({ r, c: columnas.length - 1 }); }
          }}
          onDoubleClick={() => p.alAbrirFicha?.(f)}
        >
          {mk.nuevo ? '+' : r + 1}
          {(mk.pendientes?.size || mk.invalidos?.size) ? <span className="punto" /> : null}
          {p.alEditar && !mk.nuevo && (
            <button
              type="button" className="lapiz-fila" title="Editar este animal o desactivar una alerta" aria-label="Editar animal"
              onMouseDown={(e) => e.stopPropagation()} onDoubleClick={(e) => e.stopPropagation()}
              onClick={(e) => { e.stopPropagation(); p.alEditar!(f); }}
            >
              <svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="M11.5 2.5l2 2L6 12l-3 1 1-3z" /><path d="M10 4l2 2" /></svg>
            </button>
          )}
        </div>
        {celdas}
      </div>,
    );
  }

  const editor = editando && vis[editando.r] && (
    <input
      autoFocus
      className="editor-celda"
      style={{ top: ALTO_CAB + editando.r * ALTO, left: ANCHO_NUM + xs[editando.c], width: Math.max(columnas[editando.c].ancho, 140) }}
      value={editando.texto}
      list={columnas[editando.c].opciones?.length ? 'opciones-' + columnas[editando.c].clave : undefined}
      onChange={(e) => setEditando({ ...editando, texto: e.currentTarget.value })}
      onKeyDown={(e) => {
        if (e.key === 'Enter') { e.preventDefault(); confirmarEdicion({ r: editando.r + 1, c: editando.c }); }
        else if (e.key === 'Tab') { e.preventDefault(); confirmarEdicion({ r: editando.r, c: editando.c + (e.shiftKey ? -1 : 1) }); }
        else if (e.key === 'Escape') { e.preventDefault(); edRef.current = null; setEditando(null); foco(); }
        e.stopPropagation();
      }}
      onFocus={(e) => { const el = e.currentTarget; el.setSelectionRange(el.value.length, el.value.length); }}
      onBlur={() => confirmarEdicion()}
    />
  );

  return (
    <div className="planilla">
      {p.barra}
      {(filtros.size > 0 || orden) && (
        <div className="filtros-activos">
          {orden && <span className="pill por">Orden: {columnas.find((c) => c.clave === orden.clave)?.titulo} {orden.dir === 1 ? 'A→Z' : 'Z→A'}</span>}
          {[...filtros.keys()].map((k) => (
            <span key={k} className="pill por">Filtro: {columnas.find((c) => c.clave === k)?.titulo}</span>
          ))}
          <button className="boton chico" onClick={() => { setFiltros(new Map()); setOrden(null); }}>Quitar filtros y orden</button>
        </div>
      )}
      <textarea
        ref={captura}
        className="captura"
        aria-label="Planilla: usa las flechas para moverte, Ctrl+C para copiar y Ctrl+V para pegar"
        value=""
        onChange={() => undefined}
        onKeyDown={alTeclear}
        onCopy={(e) => alCopiar(e)}
        onCut={(e) => alCopiar(e, true)}
        onPaste={alPegar}
      />
      <div
        ref={caja}
        className="planilla-caja"
        onMouseDown={(e) => { if (!(e.target as HTMLElement).closest('input, button')) setTimeout(foco, 0); }}
        onScroll={(e) => { const el = e.currentTarget; setVista((v) => ({ ...v, top: el.scrollTop, left: el.scrollLeft })); }}
      >
        <div className="planilla-contenido" style={{ height: ALTO_CAB + vis.length * ALTO + 8, width: anchoTotal }}>
          <div className="cab-p" style={{ width: anchoTotal }}>
            <div
              className="num-fila cab"
              title="Seleccionar todo"
              onMouseDown={(e) => { e.preventDefault(); foco(); setSelA({ r: 0, c: 0 }); setSelB({ r: vis.length - 1, c: columnas.length - 1 }); }}
            >
              #
            </div>
            {columnas.map((col, c) => {
              const activo = filtros.has(col.clave) || orden?.clave === col.clave;
              return (
                <div key={col.clave} className={'celda cab' + (c >= c1 && c <= c2 ? ' sel' : '') + (!col.escribir ? ' lectura' : '')} style={{ width: col.ancho }} title={col.ayuda ?? col.titulo}>
                  <span
                    className="titulo-col"
                    onMouseDown={(e) => {
                      e.preventDefault();
                      foco();
                      if (e.shiftKey) setSelB({ r: vis.length - 1, c });
                      else { setSelA({ r: 0, c }); setSelB({ r: vis.length - 1, c }); }
                    }}
                  >
                    {col.titulo}
                  </span>
                  <button
                    className={'filtro-btn' + (activo ? ' activo' : '')}
                    title="Filtrar u ordenar"
                    onMouseDown={(e) => e.stopPropagation()}
                    onClick={(e) => {
                      const rc = (e.currentTarget as HTMLElement).getBoundingClientRect();
                      setMenu(menu?.c === c ? null : { c, x: Math.min(rc.left, window.innerWidth - 300), y: rc.bottom + 4 });
                    }}
                  >
                    ▾
                  </button>
                </div>
              );
            })}
          </div>
          {filasDibujo}
          {editor}
        </div>
        {vis.length === 0 && <div className="vacio" style={{ position: 'absolute', top: 60, left: 0, right: 0 }}>Ninguna fila coincide con los filtros.</div>}
      </div>
      {columnas.filter((c) => c.opciones?.length).map((c) => (
        <datalist key={c.clave} id={'opciones-' + c.clave}>
          {c.opciones!.map((o) => <option key={o} value={o} />)}
        </datalist>
      ))}
      <div className="estado-p">
        <span>{filaActiva ? `Fila ${num(selB.r + 1)} de ${num(vis.length)}` : `${num(vis.length)} filas`}</span>
        {(r2 > r1 || c2 > c1) && <span>Selección: {num(r2 - r1 + 1)} × {num(c2 - c1 + 1)}</span>}
        {hayFiltros && <span className="suave">Con filtros: al pegar, se escribe en las filas que se ven, en este orden.</span>}
        <span className="espacio" />
        <span className="suave">Ctrl+C copiar · Ctrl+V pegar · Supr borrar · Ctrl+Z deshacer · Doble clic en el N.º: ficha</span>
      </div>
      {mensaje && <div className={'toast ' + mensaje.tipo} onClick={() => setMensaje(null)}>{mensaje.texto}</div>}
      {menu && (
        <MenuFiltro
          col={columnas[menu.c]}
          filas={p.filas.filter((f) => p.filtroExterno(f))}
          x={menu.x}
          y={menu.y}
          seleccion={filtros.get(columnas[menu.c].clave)}
          orden={orden?.clave === columnas[menu.c].clave ? orden.dir : 0}
          cerrar={() => { setMenu(null); foco(); }}
          ordenar={(dir) => { setOrden(dir ? { clave: columnas[menu.c].clave, dir } : null); setMenu(null); }}
          filtrar={(s) => {
            const m = new Map(filtros);
            if (s) m.set(columnas[menu.c].clave, s);
            else m.delete(columnas[menu.c].clave);
            setFiltros(m);
            setSelA({ r: 0, c: menu.c });
            setSelB({ r: 0, c: menu.c });
            setMenu(null);
            foco();
          }}
        />
      )}
    </div>
  );
}

/**
 * Menú de filtro de una columna, como en Excel: ordenar, buscar y marcar o desmarcar cada valor (también «(Vacías)»).
 * Al escribir en «Buscar» la lista muestra solo lo que coincide, todo marcado; Enter (o «Aplicar») deja solo esos
 * valores (o los suma a lo ya filtrado si se marca «Agregar a lo ya filtrado»).
 */
export function MenuFiltro<F>({ col, filas, x, y, seleccion, orden, cerrar, ordenar, filtrar }: {
  col: { titulo: string; texto: (f: F) => string }; filas: F[]; x: number; y: number; seleccion?: Set<string>; orden: number;
  cerrar: () => void; ordenar: (dir: 1 | -1 | 0) => void; filtrar: (s: Set<string> | null) => void;
}) {
  const [busca, setBusca] = useState('');
  const conteo = useMemo(() => {
    const m = new Map<string, number>();
    for (const f of filas) {
      const t = col.texto(f).trim() || VACIAS;
      m.set(t, (m.get(t) ?? 0) + 1);
    }
    return [...m.entries()].sort((a, b) => (a[0] === VACIAS ? -1 : b[0] === VACIAS ? 1 : a[0].localeCompare(b[0], 'es', { numeric: true })));
  }, [filas, col]);
  // sin buscar: lo marcado (de entrada, el filtro que ya tiene la columna o todo)
  const [marcados, setMarcados] = useState<Set<string>>(() => new Set(seleccion ?? conteo.map((x) => x[0])));
  const q = normBusca(busca);
  const lista = useMemo(() => (q ? conteo.filter(([v]) => normBusca(v).includes(q)) : conteo), [q, conteo]);
  // buscando: lo que coincide, todo marcado de entrada (como en Excel)
  // (se guarda junto con la búsqueda: al cambiar lo escrito, vuelve a «todo lo que coincide»; sin efectos que se repitan)
  const [selQ, setSelQ] = useState<{ q: string; s: Set<string> } | null>(null);
  const [sumar, setSumar] = useState(false);
  const marcadosQ = selQ && selQ.q === q ? selQ.s : new Set(lista.map(([v]) => v));
  const actuales = q ? marcadosQ : marcados;
  const setActuales = (m: Set<string>) => (q ? setSelQ({ q, s: m }) : setMarcados(m));
  const visibles = lista.slice(0, 800);
  const todos = visibles.length > 0 && visibles.every(([v]) => actuales.has(v));
  const elegidos = (): Set<string> => {
    if (!q) return marcados;
    const l = [...marcadosQ].filter((v) => lista.some(([x]) => x === v));
    return sumar ? new Set([...(seleccion ?? []), ...l]) : new Set(l);
  };
  const aplicar = () => {
    const s = elegidos();
    if (!s.size) return;
    filtrar(s.size === conteo.length && conteo.every(([v]) => s.has(v)) ? null : s);
  };
  useEffect(() => {
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') cerrar(); };
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [cerrar]);
  return (
    <>
      <div className="velo" onMouseDown={cerrar} />
      <div className="menu-filtro" style={posicionMenu(x, y)} role="dialog" aria-label={'Filtro de ' + col.titulo}
        onKeyDown={(e) => { e.stopPropagation(); if (e.key === 'Enter' && !(e.target instanceof HTMLButtonElement)) { e.preventDefault(); aplicar(); } else if (e.key === 'Escape') { e.preventDefault(); cerrar(); } }}>
        <strong>{col.titulo}</strong>
        <div className="fila" style={{ gap: 6 }}>
          <button className={'boton chico' + (orden === 1 ? ' primario' : '')} onClick={() => ordenar(orden === 1 ? 0 : 1)}>Ordenar A→Z</button>
          <button className={'boton chico' + (orden === -1 ? ' primario' : '')} onClick={() => ordenar(orden === -1 ? 0 : -1)}>Z→A</button>
        </div>
        <input autoFocus placeholder="Buscar un valor… (Enter aplica)" aria-label={'Buscar en ' + col.titulo} value={busca} onChange={(e) => setBusca(e.currentTarget.value)} />
        {q && lista.length === 0 && <span className="suave">Ningún valor coincide con «{busca.trim()}».</span>}
        <label className="opcion-filtro">
          <input
            type="checkbox"
            checked={todos}
            onChange={() => {
              const m = new Set(actuales);
              for (const [v] of visibles) { if (todos) m.delete(v); else m.add(v); }
              setActuales(m);
            }}
          />
          <span>{q ? `Todos los que coinciden (${num(lista.length)})` : 'Seleccionar todo'}</span>
        </label>
        {q && seleccion && (
          <label className="opcion-filtro">
            <input type="checkbox" checked={sumar} onChange={() => setSumar(!sumar)} />
            <span>Agregar a lo ya filtrado</span>
          </label>
        )}
        <div className="lista-filtro">
          {visibles.map(([v, n]) => (
            <label key={v} className="opcion-filtro">
              <input
                type="checkbox"
                checked={actuales.has(v)}
                onChange={() => {
                  const m = new Set(actuales);
                  if (m.has(v)) m.delete(v);
                  else m.add(v);
                  setActuales(m);
                }}
              />
              <span className={v === VACIAS ? 'suave' : ''}>{frases(v)}</span>
              <span className="suave">{num(n)}</span>
            </label>
          ))}
          {lista.length > visibles.length && <span className="suave">… y {num(lista.length - visibles.length)} más (usa el buscador)</span>}
        </div>
        <div className="fila" style={{ justifyContent: 'flex-end', gap: 6 }}>
          <button className="boton chico" onClick={() => filtrar(null)}>Quitar filtro</button>
          <button className="boton chico primario" disabled={elegidos().size === 0} onClick={aplicar}>Aplicar</button>
        </div>
      </div>
    </>
  );
}

/**
 * Dónde va el menú de filtro: debajo del título si cabe entero; si no, más arriba, siempre dentro de la ventana (así
 * «Aplicar» y «Quitar filtro» se ven aunque la columna esté abajo o la ventana sea baja).
 */
function posicionMenu(x: number, y: number): CSSProperties {
  const H = window.innerHeight, W = window.innerWidth;
  const left = Math.max(8, Math.min(x, W - 300));
  const debajo = H - y - 10;
  if (debajo >= 380) return { left, top: y, maxHeight: debajo };
  const alto = Math.min(H - 20, 560);
  return { left, top: Math.max(10, H - 10 - alto), maxHeight: alto };
}

/** Para buscar en el filtro: minúsculas y sin tildes («vacía» encuentra «VACIA»). */
const normBusca = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
