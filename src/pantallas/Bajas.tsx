// BAJAS: muertes, descartes y ventas con su fecha y su causa. En la 0.4.2 salen de la hoja MUERTES-VENTAS al importar
// (los animales que solo están ahí entran a la app con su baja); dar de baja desde la app llega con la 0.5.
import { useMemo, useState } from 'react';
import { causaCorta } from '../../packages/reglas/src/bajas.ts';
import { fmt } from '../../packages/reglas/src/texto.ts';
import type { Datos, Pantalla } from '../App.tsx';
import { excelLista, nombreArchivo } from '../datos/exportarSanidad.ts';
import type { Animal } from '../datos/tipos.ts';
import { num, ordenarConteo } from '../util.ts';
import { ChipAnimal, coincideAnimal } from './Identidad.tsx';
import { Buscador, pct } from './repro/comun.tsx';
import { BotonExcel } from './sanidad/comun.tsx';

interface Props {
  datos: Datos;
  ir: (p: Pantalla, alerta?: string) => void;
}

const MES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

const TIPO_TXT: Record<string, string> = { Muerto: 'Muerte', Vendido: 'Venta', Descarte: 'Descarte' };

export default function Bajas({ datos, ir }: Props) {
  const hoy = datos.hoy;
  const [q, setQ] = useState('');
  const [filtro, setFiltro] = useState('');
  const bajas = useMemo(() => datos.animales.filter((a) => a.estado !== 'Activo').sort((x, y) => (y.bajaFecha ?? '').localeCompare(x.bajaFecha ?? '')), [datos.animales]);
  const c = useMemo(() => {
    const anio = hoy.slice(0, 4);
    const deAnio = bajas.filter((a) => a.bajaFecha?.startsWith(anio));
    const porTipo = ordenarConteo(bajas.reduce((m, a) => { m[a.estado] = (m[a.estado] ?? 0) + 1; return m; }, {} as Record<string, number>));
    const porCausa = ordenarConteo(bajas.reduce((m, a) => { const k = causaCorta(a.bajaCausa); m[k] = (m[k] ?? 0) + 1; return m; }, {} as Record<string, number>));
    const porCategoria = ordenarConteo(bajas.reduce((m, a) => { const k = a.categoria || 'Sin categoría'; m[k] = (m[k] ?? 0) + 1; return m; }, {} as Record<string, number>));
    const porMes = new Map<string, Record<string, number>>();
    for (const a of bajas) {
      const k = a.bajaFecha ? a.bajaFecha.slice(0, 7) : 'sin fecha';
      const r = porMes.get(k) ?? {};
      r[a.estado] = (r[a.estado] ?? 0) + 1;
      porMes.set(k, r);
    }
    const meses = [...porMes.entries()].sort((x, y) => (x[0] === 'sin fecha' ? 1 : y[0] === 'sin fecha' ? -1 : y[0].localeCompare(x[0])));
    return {
      deAnio, porTipo, porCausa, porCategoria, meses,
      sinFecha: bajas.filter((a) => !a.bajaFecha).length, sinCausa: bajas.filter((a) => causaCorta(a.bajaCausa) === 'Desconocida').length,
      muertesAnio: deAnio.filter((a) => a.estado === 'Muerto').length, terneros: deAnio.filter((a) => a.estado === 'Muerto' && (a.categoria === 'Lactante' || a.categoria === 'Destete')).length,
    };
  }, [bajas, hoy]);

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

  const vis = bajas.filter((a) => (!filtro || a.estado === filtro) && (!q.trim() || coincideAnimal(a, q)));
  const mesTxt = (k: string) => (k === 'sin fecha' ? 'Sin fecha' : `${MES[Number(k.slice(5, 7)) - 1]} ${k.slice(0, 4)}`);
  const MAX = 400;
  return (
    <div className="pagina">
      <div className="fila" style={{ justifyContent: 'space-between', alignItems: 'baseline' }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          <h1>BAJAS</h1>
          <span className="muted">
            {num(bajas.length)} animales con baja: {c.porTipo.map(([k, n]) => `${num(n)} ${TIPO_TXT[k]?.toLowerCase() ?? k.toLowerCase()}${n === 1 ? '' : 's'}`).join(', ') || 'ninguna'}.
            De la hoja MUERTES-VENTAS de tu Excel; dar de baja desde la app llega con la jornada de trabajo.
          </span>
        </div>
        <BotonExcel texto="Descargar Excel de bajas" armar={() => ({
          nombre: nombreArchivo('Bajas', hoy),
          datos: excelLista([{
            nombre: 'Bajas',
            titulos: ['Tipo', 'Fecha', 'Causa', 'Causa resumida', 'Texto original'],
            filas: bajas.map((a) => ({ a, resto: [TIPO_TXT[a.estado] ?? a.estado, { fecha: a.bajaFecha }, a.bajaCausa, causaCorta(a.bajaCausa), a.baja] })),
          }]),
        })} />
      </div>

      <div className="rejilla">
        <div className="tarjeta dato"><span className="etiqueta">Muertes en {hoy.slice(0, 4)}</span><span className="valor" style={{ color: c.muertesAnio ? 'var(--rojo)' : undefined }}>{num(c.muertesAnio)}</span>
          <span className="detalle">{num(c.terneros)} terneros (lactantes y destetes)</span></div>
        <div className="tarjeta dato"><span className="etiqueta">Bajas en {hoy.slice(0, 4)}</span><span className="valor">{num(c.deAnio.length)}</span>
          <span className="detalle">con fecha de este año</span></div>
        <div className="tarjeta dato"><span className="etiqueta">Causa principal</span><span className="valor" style={{ fontSize: 20 }}>{c.porCausa.find(([k]) => k !== 'Desconocida')?.[0] ?? '—'}</span>
          <span className="detalle">{(() => { const x = c.porCausa.find(([k]) => k !== 'Desconocida'); return x ? `${num(x[1])} (${pct(x[1], bajas.length)})` : ''; })()}</span></div>
        <div className="tarjeta dato"><span className="etiqueta">Sin fecha o sin causa</span><span className="valor">{num(c.sinFecha)} · {num(c.sinCausa)}</span>
          <span className="detalle">complétalos en tu Excel y vuelve a importar</span></div>
      </div>

      <div className="fila" style={{ alignItems: 'stretch' }}>
        <div className="tarjeta" style={{ flex: '1 1 320px', display: 'flex', flexDirection: 'column', gap: 8 }}>
          <h2>Por causa</h2>
          <table className="tabla compacta">
            <thead><tr><th>Causa</th><th className="num">Animales</th><th className="num">%</th></tr></thead>
            <tbody>{c.porCausa.map(([k, n]) => <tr key={k}><td>{k}</td><td className="num">{num(n)}</td><td className="num" style={{ whiteSpace: 'nowrap' }}>{pct(n, bajas.length)}</td></tr>)}</tbody>
          </table>
        </div>
        <div className="tarjeta" style={{ flex: '1 1 320px', display: 'flex', flexDirection: 'column', gap: 8 }}>
          <h2>Por mes</h2>
          <table className="tabla compacta">
            <thead><tr><th>Mes</th><th className="num">Muertes</th><th className="num">Descartes</th><th className="num">Ventas</th></tr></thead>
            <tbody>{c.meses.map(([k, r]) => <tr key={k}><td>{mesTxt(k)}</td><td className="num">{num(r.Muerto ?? 0)}</td><td className="num">{num(r.Descarte ?? 0)}</td><td className="num">{num(r.Vendido ?? 0)}</td></tr>)}</tbody>
          </table>
        </div>
        <div className="tarjeta" style={{ flex: '1 1 260px', display: 'flex', flexDirection: 'column', gap: 8 }}>
          <h2>Por categoría</h2>
          <table className="tabla compacta">
            <thead><tr><th>Categoría</th><th className="num">Animales</th></tr></thead>
            <tbody>{c.porCategoria.map(([k, n]) => <tr key={k}><td>{k}</td><td className="num">{num(n)}</td></tr>)}</tbody>
          </table>
        </div>
      </div>

      <div className="tarjeta" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div className="fila" style={{ alignItems: 'center', gap: 10 }}>
          <h2 style={{ margin: 0 }}>Animales ({num(vis.length)})</h2>
          <div className="pestanas chicas" role="tablist">
            {['', ...c.porTipo.map(([k]) => k)].map((k) => (
              <button key={k} role="tab" aria-selected={filtro === k} className={filtro === k ? 'activa' : ''} onClick={() => setFiltro(k)}>
                {k ? `${TIPO_TXT[k] ?? k} (${num(c.porTipo.find(([x]) => x === k)?.[1] ?? 0)})` : 'Todas'}
              </button>
            ))}
          </div>
          <div style={{ flex: '1 1 260px', maxWidth: 420 }}><Buscador q={q} setQ={setQ} /></div>
        </div>
        <div className="tabla-caja" style={{ flex: 'none', maxHeight: '70vh' }}>
          <table className="tabla compacta">
            <thead><tr><th>Animal</th><th>Raza · categoría</th><th>Lote</th><th>Tipo</th><th>Fecha</th><th>Causa</th></tr></thead>
            <tbody>
              {vis.slice(0, MAX).map((a: Animal) => (
                <tr key={a.id}>
                  <td><ChipAnimal a={a} /></td>
                  <td>{[a.raza, a.categoria].filter(Boolean).join(' · ')}</td>
                  <td>{a.lote}</td>
                  <td className={'resultado ' + (a.estado === 'Muerto' ? 'mal' : '')}>{TIPO_TXT[a.estado] ?? a.estado}</td>
                  <td>{a.bajaFecha ? fmt(a.bajaFecha) + (a.bajaFechaAprox ? ' aprox.' : '') : <span className="suave">sin fecha</span>}</td>
                  <td>{a.bajaCausa || <span className="suave">sin dato</span>}</td>
                </tr>
              ))}
              {!vis.length && <tr><td colSpan={6} className="muted">Ningún animal coincide.</td></tr>}
            </tbody>
          </table>
        </div>
        {vis.length > MAX && <span className="suave">Se muestran los primeros {num(MAX)} de {num(vis.length)}.</span>}
        <span className="suave">Los animales con baja no cuentan en el hato ni en las alertas; conservan su ficha y su hoja de vida en ANIMALES.</span>
      </div>
    </div>
  );
}
