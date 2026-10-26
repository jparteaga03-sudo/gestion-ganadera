// BAJAS por submódulos (v0.9): al entrar se ven las tarjetas con dibujo — Muertes (la principal), Descartes, Ventas,
// Índice de mortalidad (por categoría y por tropa, con período y gráfico) y el Excel de bajas. Cada tipo tiene sus
// filtros de fecha y sus tablas (causa, destino, comprador, peso y precio). Las bajas salen de la hoja MUERTES-VENTAS al
// importar y de las que das de baja con el lápiz ✎.
import { useMemo, useState } from 'react';
import type { CSSProperties } from 'react';
import { bajasEnRango, causaCorta, indiceMortalidad, muertesPorMes, murioEnPeriodo } from '../../packages/reglas/src/bajas.ts';
import { fmt, frases, toDate } from '../../packages/reglas/src/texto.ts';
import type { Datos, Pantalla } from '../App.tsx';
import { excelLista, nombreArchivo } from '../datos/exportarSanidad.ts';
import type { Animal } from '../datos/tipos.ts';
import { num, ordenarConteo } from '../util.ts';
import type { NombreDibujo, Tarjeta } from '../componentes/Dibujos.tsx';
import { CabeceraSub, Submodulos } from '../componentes/Dibujos.tsx';
import { GraficoBarras } from '../componentes/Graficos.tsx';
import type { ColumnaTabla } from '../componentes/TablaDatos.tsx';
import TablaDatos from '../componentes/TablaDatos.tsx';
import { ChipAnimal, coincideAnimal, textoAnimal } from './Identidad.tsx';
import { Buscador, pct } from './repro/comun.tsx';
import { BotonExcel } from './sanidad/comun.tsx';

interface Props {
  datos: Datos;
  ir: (p: Pantalla, alerta?: string) => void;
}

const MES = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
const MES_CORTO = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
const TIPO_TXT: Record<string, string> = { Muerto: 'Muerte', Vendido: 'Venta', Descarte: 'Descarte' };

type Vista = 'hub' | 'muertes' | 'descartes' | 'ventas' | 'mortalidad' | 'excel';

const SUBS: { k: Exclude<Vista, 'hub'>; t: string; dibujo: NombreDibujo; color: string; estado?: string }[] = [
  { k: 'muertes', t: 'Muertes', dibujo: 'baja', color: '#B42318', estado: 'Muerto' },
  { k: 'descartes', t: 'Descartes', dibujo: 'descarte', color: '#8A5A2B', estado: 'Descarte' },
  { k: 'ventas', t: 'Ventas', dibujo: 'balanza', color: '#1E7A4C', estado: 'Vendido' },
  { k: 'mortalidad', t: 'Índice de mortalidad', dibujo: 'alerta', color: '#6B4FBB' },
  { k: 'excel', t: 'Excel de bajas', dibujo: 'excel', color: '#4a5868' },
];

const mesTxt = (k: string) => (k === 'sin fecha' ? 'Sin fecha' : `${MES[Number(k.slice(5, 7)) - 1]} ${k.slice(0, 4)}`);
const fechaBaja = (a: Animal) => (a.bajaFecha ? fmt(a.bajaFecha) + (a.bajaFechaAprox ? ' aprox.' : '') : <span className="suave">Sin fecha</span>);
const destinoTxt = (a: Animal) => (a.estado === 'Muerto' ? '' : a.bajaDestino || 'Sin especificar');
const contar = (l: Animal[], k: (a: Animal) => string) => ordenarConteo(l.reduce((m, a) => { const x = k(a); m[x] = (m[x] ?? 0) + 1; return m; }, {} as Record<string, number>));

function excelBajas(nombre: string, l: Animal[], hoy: string) {
  return {
    nombre: nombreArchivo(nombre, hoy),
    datos: excelLista([{
      nombre,
      titulos: ['Tipo', 'Fecha', 'Causa', 'Causa resumida', 'Destino', 'Comprador', 'Peso (kg)', 'Precio (Bs)', 'Texto original'],
      filas: l.map((a) => ({ a, resto: [TIPO_TXT[a.estado] ?? a.estado, { fecha: a.bajaFecha }, a.bajaCausa, causaCorta(a.bajaCausa), destinoTxt(a), a.bajaComprador, a.bajaPeso ?? '', a.bajaPrecio ?? '', a.baja] })),
    }]),
  };
}

export default function Bajas({ datos, ir }: Props) {
  const hoy = datos.hoy;
  const [vista, setVista] = useState<Vista>('hub');
  const bajas = useMemo(() => datos.animales.filter((a) => a.estado !== 'Activo').sort((x, y) => (y.bajaFecha ?? '').localeCompare(x.bajaFecha ?? '')), [datos.animales]);
  const anio = hoy.slice(0, 4);
  const linea = useMemo(() => {
    const de = (e: string) => bajas.filter((a) => a.estado === e);
    const enAnio = (l: Animal[]) => l.filter((a) => a.bajaFecha?.startsWith(anio)).length;
    const m = de('Muerto'), d = de('Descarte'), v = de('Vendido');
    const ind = indiceMortalidad(datos.animales, 'categoria', `${anio}-01-01`, hoy).total;
    const causa = contar(m, (a) => causaCorta(a.bajaCausa)).find(([k]) => k !== 'Desconocida');
    return {
      muertes: `${num(m.length)} muertes · ${num(enAnio(m))} en ${anio}${causa ? ` · Causa principal: ${causa[0].toLowerCase()}` : ''}`,
      descartes: frases(`${num(d.length)} descartes · ${num(enAnio(d))} en ${anio} · ${contar(d, destinoTxt).map(([k, n]) => `${k.toLowerCase()} ${num(n)}`).join(', ') || 'ninguno'}`),
      ventas: `${num(v.length)} ventas · ${num(enAnio(v))} en ${anio}${v.some((a) => a.bajaPrecio !== null) ? ` · ${num(v.reduce((s, a) => s + (a.bajaPrecio ?? 0), 0))} Bs` : ''}`,
      mortalidad: ind.indice === null ? 'por categoría y por tropa' : `${num(ind.indice, 1)} % en ${anio} (${num(ind.muertos)} de ${num(ind.expuestos)}) · Por categoría y por tropa`,
      excel: `${num(bajas.length)} bajas con su causa, destino, comprador, peso y precio`,
      alertaMuertes: enAnio(m) > 0,
      nMuertesAnio: enAnio(m),
    };
  }, [bajas, datos.animales, anio, hoy]);

  if (!datos.animales.length) {
    return (
      <div className="pagina">
        <div className="tarjeta vacio">
          <h2>Todavía no hay animales</h2>
          <p className="muted" style={{ maxWidth: 560, margin: 0 }}>Importa tu Excel: la hoja MUERTES-VENTAS entra con él.</p>
          <button className="boton primario" onClick={() => ir('importar')}>Importar mi base de Excel</button>
        </div>
      </div>
    );
  }

  const sub = SUBS.find((x) => x.k === vista);
  if (sub) {
    return (
      <div className="pagina">
        <CabeceraSub modulo="Bajas" titulo={sub.t} dibujo={sub.dibujo} color={sub.color} volver={() => setVista('hub')} />
        {sub.estado && <SubTipo key={sub.k} datos={datos} bajas={bajas} estado={sub.estado} nombre={sub.t} />}
        {vista === 'mortalidad' && <Mortalidad datos={datos} />}
        {vista === 'excel' && (
          <div className="tarjeta" style={{ display: 'flex', flexDirection: 'column', gap: 10, maxWidth: 760 }}>
            <h2>Excel de todas las bajas</h2>
            <span className="muted">
              {num(bajas.length)} animales con baja. Salen de la hoja MUERTES-VENTAS de tu Excel (entra al importar; los animales que solo están
              ahí entran con su baja) y de las que das de baja con el lápiz ✎ (muerte, venta o descarte con su destino).
            </span>
            <div className="fila" style={{ gap: 10 }}>
              <BotonExcel texto="Descargar Excel de bajas" armar={() => excelBajas('Bajas', bajas, hoy)} />
              <button className="boton" onClick={() => ir('importar')}>Volver a importar mi Excel</button>
            </div>
          </div>
        )}
      </div>
    );
  }

  const porTipo = contar(bajas, (a) => a.estado);
  const tarjetas: Tarjeta[] = SUBS.map((x) => ({
    t: x.t, dibujo: x.dibujo, color: x.color, n: linea[x.k], ir: () => setVista(x.k),
    ...(x.k === 'muertes' && linea.alertaMuertes ? { insignia: `${num(linea.nMuertesAnio)} en ${anio}`, alerta: true } : {}),
  }));
  return (
    <div className="pagina">
      <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
        <h1>BAJAS</h1>
        <span className="muted">
          {num(bajas.length)} animales con baja: {porTipo.map(([k, n]) => `${num(n)} ${TIPO_TXT[k]?.toLowerCase() ?? k.toLowerCase()}${n === 1 ? '' : 's'}`).join(', ') || 'ninguna'}.
          Los animales con baja no cuentan en el hato ni en las alertas; en las listas de los trabajos en que participaron salen en rojo.
        </span>
      </div>
      <Submodulos tarjetas={tarjetas} />
    </div>
  );
}

/** Filtro de período: año rápido o desde/hasta (dd/mm/aaaa). */
function usePeriodo(hoy: string, inicial: 'anio' | 'todo') {
  const [anio, setAnio] = useState(inicial === 'anio' ? hoy.slice(0, 4) : '');
  const [desdeTxt, setDesdeTxt] = useState('');
  const [hastaTxt, setHastaTxt] = useState('');
  const dT = desdeTxt.trim() ? toDate(desdeTxt.trim()) : null;
  const hT = hastaTxt.trim() ? toDate(hastaTxt.trim()) : null;
  const libre = !!(desdeTxt.trim() || hastaTxt.trim());
  const desde = libre ? dT : anio ? `${anio}-01-01` : null;
  const hasta = libre ? hT : anio ? (anio === hoy.slice(0, 4) ? hoy : `${anio}-12-31`) : null;
  const error = (desdeTxt.trim() && !dT) || (hastaTxt.trim() && !hT);
  const texto = desde || hasta ? (desde && hasta ? `Del ${fmt(desde)} al ${fmt(hasta)}` : desde ? `Desde el ${fmt(desde)}` : `Hasta el ${fmt(hasta)}`) : 'Todas las fechas';
  return { anio, setAnio, desdeTxt, setDesdeTxt, hastaTxt, setHastaTxt, desde, hasta, error, texto, libre };
}

function FiltroPeriodo({ p, anios, extra }: { p: ReturnType<typeof usePeriodo>; anios: string[]; extra?: string }) {
  return (
    <div className="tarjeta filtros-sub">
      <div className="fila" style={{ gap: 12, alignItems: 'flex-end' }}>
        <label className="campo-selector"><span>Año</span>
          <select value={p.libre ? '' : p.anio} onChange={(e) => { p.setAnio(e.currentTarget.value); p.setDesdeTxt(''); p.setHastaTxt(''); }} aria-label="Año">
            <option value="">Todos los años</option>
            {anios.map((y) => <option key={y} value={y}>{y}</option>)}
          </select>
        </label>
        <label className="campo-selector"><span>Desde</span><input type="text" value={p.desdeTxt} onChange={(e) => p.setDesdeTxt(e.currentTarget.value)} placeholder="dd/mm/aaaa" aria-label="Desde" /></label>
        <label className="campo-selector"><span>Hasta</span><input type="text" value={p.hastaTxt} onChange={(e) => p.setHastaTxt(e.currentTarget.value)} placeholder="dd/mm/aaaa" aria-label="Hasta" /></label>
        {(p.desdeTxt || p.hastaTxt || p.anio) && <button className="boton chico" onClick={() => { p.setDesdeTxt(''); p.setHastaTxt(''); p.setAnio(''); }}>Quitar filtros</button>}
        <span className="suave" style={{ marginLeft: 'auto' }}>Período: {p.texto}{extra ? ` · ${extra}` : ''}</span>
      </div>
      {p.error && <span className="suave" style={{ color: 'var(--rojo)' }}>Escribe las fechas como dd/mm/aaaa.</span>}
    </div>
  );
}

/** Submódulo de un tipo de baja (muertes, descartes o ventas) con su período y sus tablas. */
function SubTipo({ datos, bajas, estado, nombre }: { datos: Datos; bajas: Animal[]; estado: string; nombre: string }) {
  const hoy = datos.hoy;
  const p = usePeriodo(hoy, 'todo');
  const [q, setQ] = useState('');
  const delTipo = useMemo(() => bajas.filter((a) => a.estado === estado), [bajas, estado]);
  const anios = useMemo(() => [...new Set(delTipo.map((a) => a.bajaFecha?.slice(0, 4)).filter((x): x is string => !!x))].sort().reverse(), [delTipo]);
  const l = useMemo(() => bajasEnRango(delTipo, estado, p.desde, p.hasta), [delTipo, estado, p.desde, p.hasta]);
  const esMuerte = estado === 'Muerto';
  const esVenta = estado === 'Vendido';
  const c = useMemo(() => {
    const porMes = new Map<string, number>();
    for (const a of l) { const k = a.bajaFecha ? a.bajaFecha.slice(0, 7) : 'sin fecha'; porMes.set(k, (porMes.get(k) ?? 0) + 1); }
    const conPeso = l.filter((a) => a.bajaPeso !== null);
    const conPrecio = l.filter((a) => a.bajaPrecio !== null);
    const kg = conPeso.reduce((s, a) => s + (a.bajaPeso ?? 0), 0);
    const bs = conPrecio.reduce((s, a) => s + (a.bajaPrecio ?? 0), 0);
    const compradores = new Map<string, { n: number; kg: number; bs: number }>();
    for (const a of l) {
      const k = a.bajaComprador.trim() || 'Sin comprador';
      const x = compradores.get(k) ?? { n: 0, kg: 0, bs: 0 };
      x.n++; x.kg += a.bajaPeso ?? 0; x.bs += a.bajaPrecio ?? 0;
      compradores.set(k, x);
    }
    return {
      porCausa: contar(l, (a) => causaCorta(a.bajaCausa)),
      porCategoria: contar(l, (a) => a.categoria || 'Sin categoría'),
      porLote: contar(l, (a) => a.lote || 'Sin tropa'),
      porDestino: contar(l, destinoTxt),
      meses: [...porMes.entries()].sort((x, y) => (x[0] === 'sin fecha' ? 1 : y[0] === 'sin fecha' ? -1 : y[0].localeCompare(x[0]))),
      compradores: [...compradores.entries()].sort((x, y) => y[1].n - x[1].n),
      conPeso: conPeso.length, conPrecio: conPrecio.length, kg, bs,
      sinFecha: delTipo.filter((a) => !a.bajaFecha).length,
      terneros: l.filter((a) => a.categoria === 'Lactante' || a.categoria === 'Destete').length,
    };
  }, [l, delTipo]);
  const vis = l.filter((a) => !q.trim() || coincideAnimal(a, q));
  const unidad = esMuerte ? 'muertes' : esVenta ? 'ventas' : 'descartes';
  const tabla = (titulo: string, filas: [string, number][], col: string) => (
    <div className="tarjeta" style={{ flex: '1 1 260px', display: 'flex', flexDirection: 'column', gap: 8 }}>
      <h2>{titulo}</h2>
      <TablaDatos sinCuenta alto="340px" filas={filas} clave={(x) => x[0]} vacio="Nada en este período." columnas={[
        { titulo: col, valor: (x) => x[0] },
        { titulo: 'Animales', num: true, valor: (x) => x[1], celda: (x) => num(x[1]) },
        { titulo: '%', num: true, valor: (x) => x[1], celda: (x) => <span style={{ whiteSpace: 'nowrap' }}>{pct(x[1], l.length)}</span> },
      ]} />
    </div>
  );
  const columnas: ColumnaTabla<Animal>[] = [
    { titulo: 'Animal', valor: (a) => textoAnimal(a), celda: (a) => <ChipAnimal a={a} /> },
    { titulo: 'Raza', valor: (a) => a.raza },
    { titulo: 'Sexo', valor: (a) => a.sexo },
    { titulo: 'Categoría', valor: (a) => a.categoria },
    { titulo: 'Tropa', valor: (a) => a.lote },
    { titulo: 'Fecha', valor: (a) => a.bajaFecha, celda: fechaBaja },
    { titulo: 'Causa', valor: (a) => a.bajaCausa, celda: (a) => a.bajaCausa || <span className="suave">Sin dato</span> },
    { titulo: 'Causa resumida', valor: (a) => causaCorta(a.bajaCausa) },
    ...(esMuerte ? [] : [
      { titulo: 'Destino', valor: destinoTxt, clase: (a: Animal) => (!a.bajaDestino ? 'resultado falta' : '') },
      { titulo: 'Comprador', valor: (a: Animal) => a.bajaComprador },
      { titulo: 'Peso (kg)', num: true, valor: (a: Animal) => a.bajaPeso, celda: (a: Animal) => (a.bajaPeso === null ? '' : num(a.bajaPeso)) },
      { titulo: 'Precio (Bs)', num: true, valor: (a: Animal) => a.bajaPrecio, celda: (a: Animal) => (a.bajaPrecio === null ? '' : num(a.bajaPrecio)) },
    ] as ColumnaTabla<Animal>[]),
  ];
  return (
    <>
      <FiltroPeriodo p={p} anios={anios} extra={`${num(l.length)} ${unidad}`} />
      <div className="rejilla">
        <div className="tarjeta dato"><span className="etiqueta">{nombre} en el período</span><span className="valor" style={{ color: esMuerte && l.length ? 'var(--rojo)' : undefined }}>{num(l.length)}</span>
          <span className="detalle">{p.texto}</span></div>
        {esMuerte && <div className="tarjeta dato"><span className="etiqueta">Terneros</span><span className="valor">{num(c.terneros)}</span><span className="detalle">Lactantes y destetes ({pct(c.terneros, l.length)})</span></div>}
        <div className="tarjeta dato"><span className="etiqueta">Causa principal</span><span className="valor" style={{ fontSize: 20 }}>{c.porCausa.find(([k]) => k !== 'Desconocida')?.[0] ?? '—'}</span>
          <span className="detalle">{(() => { const x = c.porCausa.find(([k]) => k !== 'Desconocida'); return x ? `${num(x[1])} (${pct(x[1], l.length)})` : ''; })()}</span></div>
        {!esMuerte && <div className="tarjeta dato"><span className="etiqueta">Por destino</span><span className="valor" style={{ fontSize: 20 }}>{c.porDestino[0]?.[0] ?? '—'}</span>
          <span className="detalle">{c.porDestino.map(([k, n]) => `${k}: ${num(n)}`).join(' · ') || 'Ninguno'}</span></div>}
        {!esMuerte && <div className="tarjeta dato"><span className="etiqueta">Peso y precio</span><span className="valor" style={{ fontSize: 20 }}>{num(c.kg)} kg · {num(c.bs)} Bs</span>
          <span className="detalle">{num(c.conPeso)} con peso · {num(c.conPrecio)} con precio{c.conPeso ? ` · Promedio ${num(c.kg / c.conPeso, 1)} kg` : ''}</span></div>}
        <div className="tarjeta dato"><span className="etiqueta">Sin fecha</span><span className="valor">{num(c.sinFecha)}</span>
          <span className="detalle">{p.desde || p.hasta ? 'No entran en un período: complétalas con el lápiz ✎' : 'Complétalas con el lápiz ✎'}</span></div>
      </div>
      <div className="fila" style={{ alignItems: 'stretch' }}>
        {tabla('Por causa', c.porCausa, 'Causa')}
        {!esMuerte && tabla('Por destino', c.porDestino, 'Destino')}
        <div className="tarjeta" style={{ flex: '1 1 260px', display: 'flex', flexDirection: 'column', gap: 8 }}>
          <h2>Por mes</h2>
          <TablaDatos sinCuenta alto="340px" filas={c.meses} clave={(x) => x[0]} vacio="Nada en este período." columnas={[
            { titulo: 'Mes', valor: (x) => (x[0] === 'sin fecha' ? '' : x[0]), celda: (x) => mesTxt(x[0]) },
            { titulo: nombre, num: true, valor: (x) => x[1], celda: (x) => num(x[1]) },
          ]} />
        </div>
        {tabla('Por categoría', c.porCategoria, 'Categoría')}
        {esMuerte && tabla('Por tropa', c.porLote, 'Tropa')}
      </div>
      {!esMuerte && (
        <div className="tarjeta" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <h2>Por comprador</h2>
          <TablaDatos sinCuenta alto="300px" filas={c.compradores} clave={(x) => x[0]} vacio="Nada en este período." columnas={[
            { titulo: 'Comprador', valor: (x) => x[0] },
            { titulo: 'Animales', num: true, valor: (x) => x[1].n, celda: (x) => num(x[1].n) },
            { titulo: 'Peso total (kg)', num: true, valor: (x) => x[1].kg, celda: (x) => (x[1].kg ? num(x[1].kg) : '') },
            { titulo: 'Precio total (Bs)', num: true, valor: (x) => x[1].bs, celda: (x) => (x[1].bs ? num(x[1].bs) : '') },
          ]} />
        </div>
      )}
      <div className="tarjeta" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div className="fila" style={{ alignItems: 'center', gap: 10, justifyContent: 'space-between' }}>
          <h2 style={{ margin: 0 }}>Animales ({num(vis.length)})</h2>
          <div style={{ flex: '1 1 260px', maxWidth: 420 }}><Buscador q={q} setQ={setQ} /></div>
          <BotonExcel texto={`Descargar Excel de ${nombre.toLowerCase()}`} armar={() => excelBajas(nombre, vis, hoy)} />
        </div>
        <TablaDatos filas={vis} clave={(a: Animal) => a.id} vacio="Ningún animal en este período." columnas={columnas} />
        <span className="suave">Conservan su ficha y su hoja de vida en ANIMALES (con «Ver también los dados de baja»). Corrige la fecha o la causa con el lápiz ✎.</span>
      </div>
    </>
  );
}

/** Índice de mortalidad por categoría o por tropa, con período y gráfico. */
function Mortalidad({ datos }: { datos: Datos }) {
  const hoy = datos.hoy;
  const p = usePeriodo(hoy, 'anio');
  const [por, setPor] = useState<'categoria' | 'lote'>('categoria');
  const [sel, setSel] = useState<string | null>(null);
  const anios = useMemo(() => {
    const s = new Set(datos.animales.filter((a) => a.estado === 'Muerto' && a.bajaFecha).map((a) => a.bajaFecha!.slice(0, 4)));
    s.add(hoy.slice(0, 4));
    return [...s].sort().reverse();
  }, [datos.animales, hoy]);
  const r = useMemo(() => indiceMortalidad(datos.animales, por, p.desde, p.hasta), [datos.animales, por, p.desde, p.hasta]);
  const meses = useMemo(() => muertesPorMes(datos.animales, p.desde, p.hasta), [datos.animales, p.desde, p.hasta]);
  const grupoTxt = por === 'categoria' ? 'Categoría' : 'Tropa';
  const muertosSel = useMemo(() => datos.animales.filter((a) => murioEnPeriodo(a, p.desde, p.hasta) && (!sel || ((por === 'categoria' ? a.categoria : a.lote) || (por === 'categoria' ? 'Sin categoría' : 'Sin tropa')) === sel))
    .sort((x, y) => (y.bajaFecha ?? '').localeCompare(x.bajaFecha ?? '')), [datos.animales, p.desde, p.hasta, sel, por]);
  const barras = r.filas.filter((f) => f.indice !== null && f.expuestos > 0).slice(0, 14).map((f) => ({
    etiqueta: f.grupo.length > 11 ? f.grupo.slice(0, 10) + '…' : f.grupo, valor: Math.round((f.indice ?? 0) * 10) / 10,
    detalle: `${f.grupo}: ${num(f.indice ?? 0, 1)} % (${num(f.muertos)} de ${num(f.expuestos)})`,
  }));
  const barrasMes = meses.map((m) => ({ etiqueta: `${MES_CORTO[Number(m.mes.slice(5, 7)) - 1]} ${m.mes.slice(2, 4)}`, valor: m.muertos, detalle: `${mesTxt(m.mes)}: ${num(m.muertos)} muertes` }));
  return (
    <>
      <FiltroPeriodo p={p} anios={anios} />
      <div className="fila" style={{ alignItems: 'center', gap: 10 }}>
        <div className="pestanas chicas" role="tablist">
          {(['categoria', 'lote'] as const).map((k) => (
            <button key={k} role="tab" aria-selected={por === k} className={por === k ? 'activa' : ''} onClick={() => { setPor(k); setSel(null); }}>{k === 'categoria' ? 'Por categoría' : 'Por tropa'}</button>
          ))}
        </div>
        <span className="suave">Índice = muertes del período ÷ animales expuestos (los activos de hoy y los que murieron, se vendieron o se descartaron en el período o después) × 100.</span>
      </div>
      <div className="rejilla">
        <div className="tarjeta dato" style={{ '--color': '#6B4FBB' } as CSSProperties}><span className="etiqueta">Mortalidad del hato</span>
          <span className="valor" style={{ color: r.total.muertos ? 'var(--rojo)' : undefined }}>{r.total.indice === null ? '—' : `${num(r.total.indice, 1)} %`}</span>
          <span className="detalle">{num(r.total.muertos)} muertes de {num(r.total.expuestos)} expuestos · {p.texto}</span></div>
        <div className="tarjeta dato"><span className="etiqueta">{grupoTxt} con más mortalidad</span>
          {(() => { const x = [...r.filas].filter((f) => f.muertos > 0).sort((a, b) => (b.indice ?? 0) - (a.indice ?? 0))[0]; return x
            ? <><span className="valor" style={{ fontSize: 20 }}>{x.grupo}</span><span className="detalle">{num(x.indice ?? 0, 1)} % ({num(x.muertos)} de {num(x.expuestos)})</span></>
            : <><span className="valor">—</span><span className="detalle">Sin muertes en el período</span></>; })()}</div>
        <div className="tarjeta dato"><span className="etiqueta">Muertes sin fecha</span><span className="valor">{num(r.muertesSinFecha)}</span>
          <span className="detalle">{r.muertesSinFecha ? 'No entran en un período: completa la fecha con el lápiz ✎' : 'Todas tienen fecha'}</span></div>
      </div>
      <div className="fila" style={{ alignItems: 'stretch' }}>
        <div className="tarjeta" style={{ flex: '1 1 460px', display: 'flex', flexDirection: 'column', gap: 8 }}>
          <h2>Índice de mortalidad {por === 'categoria' ? 'por categoría' : 'por tropa'} (%)</h2>
          <GraficoBarras titulo={`Mortalidad ${p.texto}`} unidad="%" barras={barras} color="#B42318" />
          {r.filas.length > barras.length && <span className="suave">El gráfico muestra {num(barras.length)} de {num(r.filas.length)} {por === 'categoria' ? 'categorías' : 'tropas'} (las de más animales); todas están en la tabla.</span>}
        </div>
        <div className="tarjeta" style={{ flex: '1 1 460px', display: 'flex', flexDirection: 'column', gap: 8 }}>
          <h2>Muertes por mes</h2>
          <GraficoBarras titulo={`Muertes ${p.texto}`} unidad="muertes" barras={barrasMes.slice(-24)} color="#6B4FBB" />
        </div>
      </div>
      <div className="tarjeta" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <div className="fila" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
          <h2>{por === 'categoria' ? 'Por categoría' : 'Por tropa'}</h2>
          <BotonExcel texto="Descargar Excel del índice" armar={() => ({
            nombre: nombreArchivo(`Mortalidad ${por === 'categoria' ? 'por categoria' : 'por tropa'}`, hoy),
            datos: excelLista([
              { nombre: 'Índice', titulos: [grupoTxt, 'Expuestos', 'Muertes', 'Índice (%)'], filas: [...r.filas, r.total].map((f) => ({ a: undefined, resto: [f.grupo, f.expuestos, f.muertos, f.indice === null ? '' : Math.round(f.indice * 10) / 10] })) },
              { nombre: 'Muertes', titulos: ['Fecha', 'Causa', 'Categoría', 'Tropa'], filas: muertosSel.map((a) => ({ a, resto: [{ fecha: a.bajaFecha }, a.bajaCausa, a.categoria, a.lote] })) },
            ]),
          })} />
        </div>
        <TablaDatos sinCuenta alto="380px" filas={[...r.filas, r.total]} clave={(f) => f.grupo} alFila={(f) => setSel(f.grupo === r.total.grupo || sel === f.grupo ? null : f.grupo)}
          filaClase={(f) => (f.grupo === r.total.grupo ? 'sel' : sel === f.grupo ? 'sel' : '')} columnas={[
            { titulo: grupoTxt, valor: (f) => f.grupo, celda: (f) => (f.grupo === r.total.grupo ? <strong>{f.grupo}</strong> : f.grupo) },
            { titulo: 'Expuestos', num: true, valor: (f) => f.expuestos, celda: (f) => num(f.expuestos) },
            { titulo: 'Muertes', num: true, valor: (f) => f.muertos, celda: (f) => num(f.muertos) },
            { titulo: 'Índice (%)', num: true, valor: (f) => f.indice, celda: (f) => (f.indice === null ? '—' : `${num(f.indice, 1)} %`), clase: (f) => (f.muertos ? 'resultado mal' : '') },
          ]} />
        <span className="suave">La categoría y la tropa son las de hoy (en un animal con baja, las que tenía al darse de baja). Toca una fila para ver sus muertes.</span>
      </div>
      <div className="tarjeta" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <h2>Muertes {sel ? `de ${sel}` : 'del período'} ({num(muertosSel.length)})</h2>
        <TablaDatos filas={muertosSel} clave={(a) => a.id} vacio="Ninguna muerte en este período." columnas={[
          { titulo: 'Animal', valor: (a) => textoAnimal(a), celda: (a) => <ChipAnimal a={a} /> },
          { titulo: 'Categoría', valor: (a) => a.categoria },
          { titulo: 'Tropa', valor: (a) => a.lote },
          { titulo: 'Fecha', valor: (a) => a.bajaFecha, celda: fechaBaja },
          { titulo: 'Causa resumida', valor: (a) => causaCorta(a.bajaCausa) },
          { titulo: 'Causa', valor: (a) => a.bajaCausa },
        ]} />
      </div>
    </>
  );
}
