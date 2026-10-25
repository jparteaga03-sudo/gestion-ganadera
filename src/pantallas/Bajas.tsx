// BAJAS: muertes, descartes y ventas con su fecha y su causa. En la 0.4.2 salen de la hoja MUERTES-VENTAS al importar
// (los animales que solo están ahí entran a la app con su baja); dar de baja desde la app llega con la 0.5.
import { useMemo, useState } from 'react';
import { causaCorta } from '../../packages/reglas/src/bajas.ts';
import { fmt } from '../../packages/reglas/src/texto.ts';
import type { Datos, Pantalla } from '../App.tsx';
import { excelLista, nombreArchivo } from '../datos/exportarSanidad.ts';
import type { Animal } from '../datos/tipos.ts';
import { num, ordenarConteo } from '../util.ts';
import TablaDatos from '../componentes/TablaDatos.tsx';
import { ChipAnimal, coincideAnimal, textoAnimal } from './Identidad.tsx';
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
      salidas: bajas.filter((a) => a.estado !== 'Muerto').length,
      porDestino: ordenarConteo(bajas.filter((a) => a.estado !== 'Muerto').reduce((m, a) => { const k = a.bajaDestino || 'Sin especificar'; m[k] = (m[k] ?? 0) + 1; return m; }, {} as Record<string, number>)),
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
  return (
    <div className="pagina">
      <div className="fila" style={{ justifyContent: 'space-between', alignItems: 'baseline' }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          <h1>BAJAS</h1>
          <span className="muted">
            {num(bajas.length)} animales con baja: {c.porTipo.map(([k, n]) => `${num(n)} ${TIPO_TXT[k]?.toLowerCase() ?? k.toLowerCase()}${n === 1 ? '' : 's'}`).join(', ') || 'ninguna'}.
            De la hoja MUERTES-VENTAS de tu Excel y de las que das de baja con el lápiz ✎ (muerte, venta o descarte con su destino).
          </span>
        </div>
        <BotonExcel texto="Descargar Excel de bajas" armar={() => ({
          nombre: nombreArchivo('Bajas', hoy),
          datos: excelLista([{
            nombre: 'Bajas',
            titulos: ['Tipo', 'Fecha', 'Causa', 'Causa resumida', 'Destino', 'Comprador', 'Peso (kg)', 'Precio (Bs)', 'Texto original'],
            filas: bajas.map((a) => ({ a, resto: [TIPO_TXT[a.estado] ?? a.estado, { fecha: a.bajaFecha }, a.bajaCausa, causaCorta(a.bajaCausa), a.estado === 'Muerto' ? '' : a.bajaDestino || 'Sin especificar', a.bajaComprador, a.bajaPeso ?? '', a.bajaPrecio ?? '', a.baja] })),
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
        <div className="tarjeta dato"><span className="etiqueta">Descartes y ventas por destino</span><span className="valor" style={{ fontSize: 20 }}>{num(c.salidas)}</span>
          <span className="detalle">{c.porDestino.map(([k, n]) => `${k}: ${num(n)}`).join(' · ') || 'ninguno'}</span></div>
        <div className="tarjeta dato"><span className="etiqueta">Sin fecha o sin causa</span><span className="valor">{num(c.sinFecha)} · {num(c.sinCausa)}</span>
          <span className="detalle">complétalos en tu Excel y vuelve a importar</span></div>
      </div>

      <div className="fila" style={{ alignItems: 'stretch' }}>
        <div className="tarjeta" style={{ flex: '1 1 320px', display: 'flex', flexDirection: 'column', gap: 8 }}>
          <h2>Por causa</h2>
          <TablaDatos sinCuenta alto="420px" filas={c.porCausa} clave={(x) => x[0]} columnas={[
            { titulo: 'Causa', valor: (x) => x[0] },
            { titulo: 'Animales', num: true, valor: (x) => x[1], celda: (x) => num(x[1]) },
            { titulo: '%', num: true, valor: (x) => x[1], celda: (x) => <span style={{ whiteSpace: 'nowrap' }}>{pct(x[1], bajas.length)}</span> },
          ]} />
        </div>
        <div className="tarjeta" style={{ flex: '1 1 320px', display: 'flex', flexDirection: 'column', gap: 8 }}>
          <h2>Por mes</h2>
          <TablaDatos sinCuenta alto="420px" filas={c.meses} clave={(x) => x[0]} columnas={[
            { titulo: 'Mes', valor: (x) => (x[0] === 'sin fecha' ? '' : x[0]), celda: (x) => mesTxt(x[0]) },
            { titulo: 'Muertes', num: true, valor: (x) => x[1].Muerto ?? 0, celda: (x) => num(x[1].Muerto ?? 0) },
            { titulo: 'Descartes', num: true, valor: (x) => x[1].Descarte ?? 0, celda: (x) => num(x[1].Descarte ?? 0) },
            { titulo: 'Ventas', num: true, valor: (x) => x[1].Vendido ?? 0, celda: (x) => num(x[1].Vendido ?? 0) },
          ]} />
        </div>
        <div className="tarjeta" style={{ flex: '1 1 260px', display: 'flex', flexDirection: 'column', gap: 8 }}>
          <h2>Por categoría</h2>
          <TablaDatos sinCuenta alto="420px" filas={c.porCategoria} clave={(x) => x[0]} columnas={[
            { titulo: 'Categoría', valor: (x) => x[0] },
            { titulo: 'Animales', num: true, valor: (x) => x[1], celda: (x) => num(x[1]) },
          ]} />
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
        <TablaDatos filas={vis} clave={(a: Animal) => a.id} vacio="Ningún animal coincide." columnas={[
          { titulo: 'Animal', valor: (a: Animal) => textoAnimal(a), celda: (a: Animal) => <ChipAnimal a={a} /> },
          { titulo: 'Raza', valor: (a: Animal) => a.raza },
          { titulo: 'Categoría', valor: (a: Animal) => a.categoria },
          { titulo: 'Lote', valor: (a: Animal) => a.lote },
          { titulo: 'Tipo', valor: (a: Animal) => TIPO_TXT[a.estado] ?? a.estado, clase: (a: Animal) => 'resultado ' + (a.estado === 'Muerto' ? 'mal' : '') },
          { titulo: 'Fecha', valor: (a: Animal) => a.bajaFecha, celda: (a: Animal) => (a.bajaFecha ? fmt(a.bajaFecha) + (a.bajaFechaAprox ? ' aprox.' : '') : <span className="suave">sin fecha</span>) },
          { titulo: 'Causa', valor: (a: Animal) => a.bajaCausa, celda: (a: Animal) => a.bajaCausa || <span className="suave">sin dato</span> },
          { titulo: 'Causa resumida', valor: (a: Animal) => causaCorta(a.bajaCausa) },
          { titulo: 'Destino', valor: (a: Animal) => (a.estado === 'Muerto' ? '' : a.bajaDestino || 'Sin especificar'), clase: (a: Animal) => (a.estado !== 'Muerto' && !a.bajaDestino ? 'resultado falta' : '') },
          { titulo: 'Comprador', valor: (a: Animal) => a.bajaComprador },
          { titulo: 'Peso (kg)', num: true, valor: (a: Animal) => a.bajaPeso, celda: (a: Animal) => (a.bajaPeso === null ? '' : num(a.bajaPeso)) },
          { titulo: 'Precio (Bs)', num: true, valor: (a: Animal) => a.bajaPrecio, celda: (a: Animal) => (a.bajaPrecio === null ? '' : num(a.bajaPrecio)) },
        ]} />
        <span className="suave">Los animales con baja no cuentan en el hato ni en las alertas; conservan su ficha y su hoja de vida en ANIMALES.</span>
      </div>
    </div>
  );
}
