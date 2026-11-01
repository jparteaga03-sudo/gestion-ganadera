// Lista desplegable de selección múltiple (v0.9.22): un botón con el título y cuántos hay elegidos; al tocarlo se abre
// una lista con buscador y casillas («Todos», «Ninguno»). Se usa en el formulario de la jornada o campaña para «Qué más
// se ve en la manga» (datos del animal y participación en trabajos, una lista por tipo de trabajo).
import { useEffect, useRef, useState } from 'react';
import { num } from '../util.ts';

export interface OpcionLista {
  valor: string;
  texto: string;
  /** Debajo del texto, más chico (fecha, cuántos trabajados…). */
  detalle?: string;
}

interface Props {
  titulo: string;
  opciones: OpcionLista[];
  sel: string[];
  setSel: (s: string[]) => void;
  /** Texto cuando no hay opciones. */
  vacio?: string;
}

const norm = (x: string) => x.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();

export default function ListaMultiple({ titulo, opciones, sel, setSel, vacio = 'Nada para elegir.' }: Props) {
  const [abierto, setAbierto] = useState(false);
  const [q, setQ] = useState('');
  const [arriba, setArriba] = useState(false);
  const caja = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!abierto) return;
    const fuera = (e: MouseEvent) => { if (caja.current && !caja.current.contains(e.target as Node)) setAbierto(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setAbierto(false); };
    document.addEventListener('mousedown', fuera);
    document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('mousedown', fuera); document.removeEventListener('keydown', esc); };
  }, [abierto]);
  const elegidos = opciones.filter((o) => sel.includes(o.valor)).length;
  const vis = q.trim() ? opciones.filter((o) => norm(o.texto + ' ' + (o.detalle ?? '')).includes(norm(q.trim()))) : opciones;
  const tog = (v: string) => setSel(sel.includes(v) ? sel.filter((x) => x !== v) : [...sel, v]);
  return (
    <div className="lm" ref={caja}>
      <button type="button" className={'fd-boton lm-boton' + (elegidos ? ' on' : '') + (abierto ? ' abierto' : '')} aria-expanded={abierto} onClick={(e) => { const r = e.currentTarget.getBoundingClientRect(); setArriba(window.innerHeight - r.bottom < 440 && r.top > 440); setAbierto(!abierto); }} disabled={!opciones.length} title={opciones.length ? undefined : vacio}>
        <span>{titulo}</span>
        <span className="lm-n">{elegidos ? num(elegidos) : num(opciones.length)}</span>
        <span className="v">▾</span>
      </button>
      {abierto && (
        <div className={'fd-menu lm-menu' + (arriba ? ' arriba' : '')} role="dialog" aria-label={titulo}>
          {opciones.length > 6 && (
            <input type="search" autoFocus value={q} placeholder="Buscar…" aria-label={`Buscar en ${titulo}`} onChange={(e) => setQ(e.currentTarget.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); if (vis.length === 1) tog(vis[0].valor); } }} />
          )}
          <div className="fd-acciones">
            <button type="button" onClick={() => setSel([...new Set([...sel, ...vis.map((o) => o.valor)])])}>{q.trim() ? `Marcar lo buscado (${num(vis.length)})` : 'Todos'}</button>
            <button type="button" onClick={() => setSel(sel.filter((v) => !vis.some((o) => o.valor === v)))}>Ninguno</button>
          </div>
          <div className="fd-lista">
            {vis.map((o) => (
              <label key={o.valor}>
                <input type="checkbox" checked={sel.includes(o.valor)} onChange={() => tog(o.valor)} />
                <span className="t">{o.texto}{o.detalle && <span className="lm-detalle">{o.detalle}</span>}</span>
              </label>
            ))}
            {!vis.length && <span className="suave" style={{ padding: 6 }}>{q.trim() ? `Nada con «${q}».` : vacio}</span>}
          </div>
          <div className="fd-pie">
            <button type="button" className="boton chico primario" onClick={() => setAbierto(false)}>Listo</button>
          </div>
        </div>
      )}
    </div>
  );
}
