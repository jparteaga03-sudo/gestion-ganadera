// NACIMIENTOS › Partos pendientes (v0.9): todas las preñadas de entrada, con listas desplegables que se combinan
// (plazo de 15 a 120 días o rango de fechas, trabajo reproductivo, método, raza esperada, toro y tipo de registro de la
// madre), orden por chip (EID) de menor a mayor y la «Planilla para el potrero»: solo las que quedaron, en el orden de
// la pantalla, con las casillas vacías para llenar a mano al nacer (para imprimir o guardar como PDF, y en Excel).
import { imprimirHtml } from '../../datos/imprimir.ts';
import { donanteDe, proporcionDeCria, razasPorToro } from '../../datos/proporcionCria.ts';
import { useMemo, useState } from 'react';
import { leerFecha } from '../../../packages/reglas/src/campos.ts';
import type { FiltroPendientes, ServicioPendiente } from '../../../packages/reglas/src/nacimientos.ts';
import { FILTRO_PENDIENTES_VACIO, filtrarPendientes, opcionesDe, partosPendientes, tipoCria } from '../../../packages/reglas/src/nacimientos.ts';
import { fmt } from '../../../packages/reglas/src/texto.ts';
import type { Datos } from '../../App.tsx';
import { nombreArchivo } from '../../datos/exportarSanidad.ts';
import type { FilaPlanilla } from '../../datos/planillaPartos.ts';
import { excelPlanillaPartos, htmlPlanillaPartos } from '../../datos/planillaPartos.ts';
import type { Animal } from '../../datos/tipos.ts';
import { indiceToros } from '../../datos/toros.ts';
import { num } from '../../util.ts';
import TablaDatos from '../../componentes/TablaDatos.tsx';
import { ChipAnimal, registroDe, textoAnimal } from '../Identidad.tsx';
import { BotonExcel } from '../sanidad/comun.tsx';

type Lista = 'trabajos' | 'metodos' | 'razas' | 'toros' | 'registros';
type Orden = 'fecha' | 'eid' | 'eid4';
export const PLAZOS = [15, 30, 60, 90, 120];

const LISTAS: { k: Lista; t: string; campo: (x: FilaPlanilla) => string }[] = [
  { k: 'trabajos', t: 'Trabajo reproductivo', campo: (x) => x.trabajo },
  { k: 'metodos', t: 'Método', campo: (x) => x.metodo },
  { k: 'razas', t: 'Raza esperada', campo: (x) => x.razaEsperada },
  { k: 'toros', t: 'Toro', campo: (x) => x.toro },
  { k: 'registros', t: 'Registro de la madre', campo: (x) => x.registroMadre },
];
const NOMBRE_METODO: Record<string, string> = { FIV: 'FIV', IATF: 'IATF', IA: 'IA (sin protocolo IATF)', TE: 'TE (transferencia sin donante)', MN: 'Monta natural' };

const soloDigitos = (s: string) => s.replace(/\D/g, '');
const cmpEid = (x: Animal, y: Animal) => {
  const a = soloDigitos(x.eid), b = soloDigitos(y.eid);
  if (!a || !b) return a === b ? 0 : a ? -1 : 1; // sin chip al final
  return a.length - b.length || a.localeCompare(b);
};
const cmp4 = (x: Animal, y: Animal) => {
  const a = x.eid ? x.eid.slice(-4) : x.eid4, b = y.eid ? y.eid.slice(-4) : y.eid4;
  if (!a || !b) return a === b ? 0 : a ? -1 : 1;
  return a.localeCompare(b, 'es', { numeric: true });
};

export function MarcaMetodo({ m }: { m: string }) {
  if (!m) return <span className="suave">—</span>;
  return <span className={'marca-metodo ' + m.toLowerCase()} title={tipoCria(m)}>{m === 'MN' ? 'Monta' : m}</span>;
}

/** Lista desplegable con casillas (varias a la vez) y cuántas hay de cada una. */
export function Desplegable({ titulo, opciones, sel, cambiar, nombre = (v) => v }: { titulo: string; opciones: [string, number][]; sel: string[]; cambiar: (v: string[]) => void; nombre?: (v: string) => string }) {
  const [menu, setMenu] = useState<{ x: number; top?: number; bottom?: number; alto: number } | null>(null);
  const [q, setQ] = useState('');
  const vis = opciones.filter(([v]) => !q.trim() || nombre(v).toLowerCase().includes(q.trim().toLowerCase()));
  const resumen = !sel.length ? 'Todos' : sel.length === 1 ? nombre(sel[0]) : `${sel.length} elegidos`;
  const alternar = (v: string) => cambiar(sel.includes(v) ? sel.filter((x) => x !== v) : [...sel, v]);
  return (
    <div className="desplegable">
      <span className="etiqueta-seccion">{titulo}</span>
      <button className={'boton chico desplegable-boton' + (sel.length ? ' activo' : '')} aria-label={titulo} onClick={(e) => {
        const r = e.currentTarget.getBoundingClientRect();
        const abajo = window.innerHeight - r.bottom - 12;
        const x = Math.max(8, Math.min(r.left, window.innerWidth - 300));
        setMenu(abajo >= 280 || abajo >= r.top - 12 ? { x, top: r.bottom + 4, alto: abajo } : { x, bottom: window.innerHeight - r.top + 4, alto: r.top - 12 });
        setQ('');
      }}>
        <span>{resumen}</span><span aria-hidden="true">▾</span>
      </button>
      {menu && (
        <>
          <div className="velo" onClick={() => setMenu(null)} />
          <div className="menu-filtro" style={{ left: menu.x, top: menu.top, bottom: menu.bottom, maxHeight: menu.alto }} role="dialog" aria-label={titulo} onKeyDown={(e) => { if (e.key === 'Escape') setMenu(null); }}>
            <strong>{titulo}</strong>
            {opciones.length > 8 && <input value={q} onChange={(e) => setQ(e.currentTarget.value)} placeholder="Buscar… (Enter elige lo que coincide)" autoFocus aria-label={'Buscar en ' + titulo} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); if (q.trim() && vis.length) cambiar(vis.map(([v]) => v)); setMenu(null); } }} />}
            <div className="lista-filtro" style={{ flex: '1 1 auto', minHeight: 60 }}>
              {vis.map(([v, n]) => (
                <label key={v} className="opcion-filtro">
                  <input type="checkbox" checked={sel.includes(v)} onChange={() => alternar(v)} />
                  <span>{nombre(v)}</span>
                  <span className="suave">{num(n)}</span>
                </label>
              ))}
              {!vis.length && <span className="suave" style={{ padding: 4 }}>Nada coincide.</span>}
            </div>
            <div className="fila" style={{ gap: 6, justifyContent: 'space-between' }}>
              <button className="boton chico" onClick={() => cambiar([])}>Todos</button>
              <button className="boton chico primario" onClick={() => setMenu(null)}>Listo</button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

const imprimir = imprimirHtml;

/** Las preñadas que esperan parto (una sola fuente para la pestaña y los números de arriba de NACIMIENTOS). */
export function pendientesDe(datos: Datos): FilaPlanilla[] {
  const hoy = datos.hoy;
  const porId = new Map(datos.animales.map((a) => [a.id, a]));
  const servicios = new Map<string, ServicioPendiente[]>();
  for (const e of datos.eventos) {
    if (e.tipo !== 'inseminacion' && e.tipo !== 'transferencia' && e.tipo !== 'monta') continue;
    const don = e.donanteId ? porId.get(e.donanteId) : undefined;
    const l = servicios.get(e.animalId) ?? [];
    l.push({ tipo: e.tipo, fecha: e.fecha, toro: e.toro.trim(), donante: e.donante, programa: e.programa.trim(), titulo: e.titulo, razaEsperada: e.razaEsperada || (e.tipo === 'transferencia' ? don?.raza ?? '' : '') });
    servicios.set(e.animalId, l);
  }
  const ultimo = new Map<string, string>();
  const anotar = (id: string, fe: string | null | undefined) => { if (fe && (!ultimo.has(id) || fe > ultimo.get(id)!)) ultimo.set(id, fe); };
  for (const p of datos.partos) anotar(p.madreId, p.fecha);
  const toros = indiceToros(datos.toros);
  const razaHijos = razasPorToro(datos.animales);
  return partosPendientes(datos.animales, servicios, hoy, ultimo).map((x) => {
    // v0.9.28: proporción racial esperada de la cría (Girolando): toro del catálogo + madre genética (en FIV, la donante)
    const genetica = x.servicio?.donante ? donanteDe(x.servicio.donante, datos.animales) : x.a;
    const p = proporcionDeCria(genetica, x.toro, datos.toros, razaHijos);
    return { ...x, toroTexto: toros.texto(x.toro), proporcion: p.aplica ? p.texto : '' };
  });
}

export default function PartosPendientes({ datos, dias, setDias, registrar }: { datos: Datos; dias: number | null; setDias: (d: number | null) => void; registrar: (id: string) => void }) {
  const hoy = datos.hoy;
  const [f, setF] = useState<FiltroPendientes>(FILTRO_PENDIENTES_VACIO);
  const [rango, setRango] = useState(false);
  const [desdeTxt, setDesdeTxt] = useState('');
  const [hastaTxt, setHastaTxt] = useState('');
  const [orden, setOrden] = useState<Orden>('fecha');
  const [visibles, setVisibles] = useState<FilaPlanilla[]>([]);

  const todos = useMemo(() => pendientesDe(datos), [datos.animales, datos.eventos, datos.partos, datos.toros, hoy]);

  const filtro: FiltroPendientes = useMemo(() => {
    const d = leerFecha(desdeTxt), h = leerFecha(hastaTxt);
    return rango ? { ...f, dias: null, desde: d && d !== 'error' ? d : null, hasta: h && h !== 'error' ? h : null } : { ...f, dias, desde: null, hasta: null };
  }, [f, dias, rango, desdeTxt, hastaTxt]);

  const filas = useMemo(() => {
    const l = filtrarPendientes(todos, filtro, hoy);
    if (orden === 'eid') return [...l].sort((x, y) => cmpEid(x.a, y.a));
    if (orden === 'eid4') return [...l].sort((x, y) => cmp4(x.a, y.a));
    return l;
  }, [todos, filtro, hoy, orden]);

  // cada lista cuenta con los demás filtros puestos (para que nunca ofrezca algo que deja la lista vacía)
  const opciones = useMemo(() => Object.fromEntries(LISTAS.map((L) => [L.k, opcionesDe(filtrarPendientes(todos, { ...filtro, [L.k]: [] }, hoy), L.campo)])) as Record<Lista, [string, number][]>, [todos, filtro, hoy]);

  const plazoValor = rango ? 'rango' : dias === null ? 'todas' : String(dias);
  const errorFecha = rango && (leerFecha(desdeTxt) === 'error' || leerFecha(hastaTxt) === 'error');
  const hayFiltros = rango || dias !== null || LISTAS.some((L) => f[L.k].length) || !f.atrasadas || !f.sinFecha;
  const limpiar = () => { setF(FILTRO_PENDIENTES_VACIO); setRango(false); setDesdeTxt(''); setHastaTxt(''); setDias(null); };

  const textoFiltros = () => {
    const p: string[] = [];
    if (rango) p.push(`parto entre ${filtro.desde ? fmt(filtro.desde) : '…'} y ${filtro.hasta ? fmt(filtro.hasta) : '…'}`);
    else if (dias !== null) p.push(`parto en los próximos ${dias} días`);
    else p.push('todas las preñadas');
    for (const L of LISTAS) if (f[L.k].length) p.push(`${L.t.toLowerCase()}: ${f[L.k].map((v) => (L.k === 'metodos' ? NOMBRE_METODO[v] ?? v : v)).join(', ')}`);
    if (!f.atrasadas) p.push('sin las de fecha ya pasada');
    if (!f.sinFecha) p.push('sin las preñadas sin fecha');
    p.push(orden === 'eid' ? 'ordenadas por chip (EID) de menor a mayor' : orden === 'eid4' ? 'ordenadas por los últimos 4 del chip' : 'ordenadas por parto probable');
    return p.join(' · ');
  };

  const cuenta = (m: string) => visibles.filter((x) => x.metodo === m).length;
  const sinFecha = visibles.filter((x) => !x.fecha).length;
  const atrasadas = visibles.filter((x) => x.fecha && x.fecha < hoy).length;

  return (
    <div className="tarjeta" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div className="filtros-partos">
        <div className="desplegable">
          <span className="etiqueta-seccion">Parto probable</span>
          <select value={plazoValor} aria-label="Parto probable" onChange={(e) => {
            const v = e.currentTarget.value;
            if (v === 'rango') { setRango(true); return; }
            setRango(false); setDias(v === 'todas' ? null : Number(v));
          }}>
            <option value="todas">Todas las preñadas</option>
            {PLAZOS.map((d) => <option key={d} value={d}>En los próximos {d} días</option>)}
            <option value="rango">Entre dos fechas…</option>
          </select>
        </div>
        {rango && (
          <div className="desplegable">
            <span className="etiqueta-seccion">Desde · Hasta</span>
            <span className="fila" style={{ gap: 6 }}>
              <input type="text" value={desdeTxt} onChange={(e) => setDesdeTxt(e.currentTarget.value)} placeholder="dd/mm/aaaa" aria-label="Desde" style={{ width: 110 }} />
              <input type="text" value={hastaTxt} onChange={(e) => setHastaTxt(e.currentTarget.value)} placeholder="dd/mm/aaaa" aria-label="Hasta" style={{ width: 110 }} />
            </span>
          </div>
        )}
        {LISTAS.map((L) => (
          <Desplegable key={L.k} titulo={L.t} opciones={opciones[L.k]} sel={f[L.k]} cambiar={(v) => setF({ ...f, [L.k]: v })} nombre={L.k === 'metodos' ? (v) => NOMBRE_METODO[v] ?? v : undefined} />
        ))}
        <div className="desplegable">
          <span className="etiqueta-seccion">Ordenar</span>
          <select value={orden} onChange={(e) => setOrden(e.currentTarget.value as Orden)} aria-label="Ordenar">
            <option value="fecha">Por parto probable</option>
            <option value="eid">Por chip (EID), de menor a mayor</option>
            <option value="eid4">Por los últimos 4 del chip</option>
          </select>
        </div>
      </div>
      <div className="fila" style={{ gap: 14, flexWrap: 'wrap', alignItems: 'center' }}>
        <label className="fila" style={{ gap: 6 }}><input type="checkbox" checked={f.atrasadas} onChange={(e) => setF({ ...f, atrasadas: e.currentTarget.checked })} /> Incluir las de fecha ya pasada (sin parto registrado)</label>
        <label className="fila" style={{ gap: 6 }}><input type="checkbox" checked={f.sinFecha} onChange={(e) => setF({ ...f, sinFecha: e.currentTarget.checked })} /> Incluir las preñadas sin fecha</label>
        {hayFiltros && <button className="boton chico" onClick={limpiar}>Quitar todos los filtros</button>}
        {errorFecha && <span className="error-txt">Escribe las fechas como dd/mm/aaaa.</span>}
      </div>
      <div className="fila resumen-pend" style={{ gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
        <span><strong>{num(visibles.length)}</strong> {visibles.length === 1 ? 'madre' : 'madres'} de {num(todos.length)} pendientes</span>
        <span>· <MarcaMetodo m="FIV" /> {num(cuenta('FIV'))}</span>
        <span>· <MarcaMetodo m="IATF" /> {num(cuenta('IATF'))}</span>
        {atrasadas > 0 && <span>· <span className="resultado mal">{num(atrasadas)} con la fecha ya pasada</span></span>}
        {sinFecha > 0 && <span>· <span className="resultado falta">{num(sinFecha)} preñadas sin fecha (revísalas)</span></span>}
        <span style={{ flex: 1 }} />
        <button className="boton chico primario" disabled={!visibles.length} onClick={() => imprimir(htmlPlanillaPartos(visibles, textoFiltros(), hoy))}>Planilla para el potrero (imprimir o PDF)</button>
        <BotonExcel texto="Planilla en Excel" armar={() => ({ nombre: nombreArchivo('Planilla de partos', hoy), datos: excelPlanillaPartos(visibles, textoFiltros(), hoy) })} />
      </div>
      <TablaDatos filas={filas} clave={(x) => x.a.id} alFiltrar={setVisibles} vacio="Ninguna preñada con estos filtros." filaClase={(x) => (x.metodo === 'FIV' ? 'fila-fiv' : '')} columnas={[
        { titulo: 'Parto probable', valor: (x) => x.fecha ?? '', celda: (x) => (x.fecha ? <strong>{fmt(x.fecha)}</strong> : <span className="resultado falta">Sin fecha</span>) },
        { titulo: 'Faltan', num: true, valor: (x) => x.faltan, celda: (x) => (x.faltan === null ? '' : x.faltan < 0 ? `Pasó hace ${num(-x.faltan)} días` : x.faltan === 0 ? 'Hoy' : `${num(x.faltan)} días`), clase: (x) => (x.faltan === null ? '' : x.faltan < 0 ? 'resultado mal' : x.faltan <= 7 ? 'resultado falta' : '') },
        { titulo: 'Madre (chip)', valor: (x) => x.a.eid || textoAnimal(x.a), celda: (x) => <ChipAnimal a={x.a} /> },
        { titulo: 'Registro', valor: (x) => registroDe(x.a) || x.registroMadre },
        { titulo: 'Tropa', valor: (x) => x.a.lote },
        { titulo: 'Método', valor: (x) => x.metodo, celda: (x) => <MarcaMetodo m={x.metodo} /> },
        { titulo: 'Trabajo reproductivo', valor: (x) => x.trabajo },
        { titulo: 'Toro', valor: (x) => x.toroTexto },
        { titulo: 'Raza esperada', valor: (x) => x.razaEsperada },
        { titulo: 'Proporción esperada', valor: (x) => x.proporcion ?? '', celda: (x) => (x.proporcion && /^(Falta|«)/.test(x.proporcion) ? <span className="suave">{x.proporcion}</span> : x.proporcion ?? '') },
        { titulo: 'Estado reproductivo', valor: (x) => x.a.estadoRepro },
        { titulo: '', sinFiltro: true, valor: () => '', celda: (x) => <button className="boton chico primario" style={{ whiteSpace: 'nowrap' }} onClick={() => registrar(x.a.id)}>Registrar parto</button> },
      ]} />
    </div>
  );
}

