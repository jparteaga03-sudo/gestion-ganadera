// TRABAJOS DE PESAJE (01/12/2026): el centro del módulo. Cada trabajo es una jornada (se pesa en la manga con el bastón o
// en la tabla de esta pantalla) o un pesaje que vino de tu Excel. Lista con su estado, «+ Nuevo trabajo de pesaje», el
// detalle con la comparación automática de cada animal, y los planes de pesaje.
import { useMemo, useState } from 'react';
import { TIPOS_PESAJE, compararTrabajo } from '../../../packages/reglas/src/analisisPesos.ts';
import type { Jornada } from '../../../packages/reglas/src/jornada.ts';
import { actividadesDeTrabajos, nuevoTrabajo } from '../../../packages/reglas/src/tipoTrabajo.ts';
import { fmt, toDate } from '../../../packages/reglas/src/texto.ts';
import type { Datos, Pantalla } from '../../App.tsx';
import TablaDatos from '../../componentes/TablaDatos.tsx';
import * as api from '../../datos/api.ts';
import { datosJornadaNueva, nuevoId } from '../../datos/convertir.ts';
import { conBaja } from '../../datos/identidad.ts';
import { num } from '../../util.ts';
import type { BasePesos, MetaTrabajo } from './base.ts';
import { kg } from './base.ts';
import { CargarPesos } from './CargarPesos.tsx';
import { ImportarPesos } from './ImportarPesos.tsx';
import { PestanaPlanes } from './Planes.tsx';
import { BotonExcelGrupo, CuadrosGrupo, Rankings, TablaComparacion } from './ResultadoGrupo.tsx';

const equipoDe = (d: Datos) => ({ cabanaId: d.info?.cabanaId ?? 'el-reino', dispositivoId: d.info?.dispositivoId ?? '' });

type Vista = { v: 'lista' } | { v: 'nuevo' } | { v: 'detalle'; nombre: string } | { v: 'cargar'; jornadaId: string } | { v: 'importar' };

export function TrabajosPesaje({ datos, base, recargar, ir, planInicial, trabajoInicial }: { datos: Datos; base: BasePesos; recargar: () => Promise<void>; ir: (p: Pantalla, x?: string) => void; planInicial: string | null; trabajoInicial?: string | null }) {
  const [seccion, setSeccion] = useState<'trabajos' | 'planes'>(planInicial ? 'planes' : 'trabajos');
  const [vista, setVista] = useState<Vista>(trabajoInicial ? { v: 'detalle', nombre: trabajoInicial } : { v: 'lista' });
  const irManga = (j: Jornada) => ir('jornada', 'manga:' + j.id);
  const jornada = (id: string) => [...datos.jornadas, ...datos.aisladas.jornadas].find((j) => j.id === id) ?? null;

  if (vista.v === 'nuevo') return <NuevoTrabajo datos={datos} recargar={recargar} cancelar={() => setVista({ v: 'lista' })} creado={(j, como) => (como === 'manga' ? irManga(j) : setVista({ v: 'cargar', jornadaId: j.id }))} />;
  if (vista.v === 'cargar') {
    const j = jornada(vista.jornadaId);
    if (j) return <CargarPesos datos={datos} base={base} jornada={j} recargar={recargar} volver={() => setVista({ v: 'detalle', nombre: j.nombre })} irManga={() => irManga(j)} />;
  }
  if (vista.v === 'importar') return <ImportarPesos datos={datos} base={base} recargar={recargar} volver={() => setVista({ v: 'lista' })} listo={(n) => setVista({ v: 'detalle', nombre: n })} />;
  if (vista.v === 'detalle') {
    const t = base.trabajos.find((x) => x.nombre === vista.nombre);
    if (t) return <DetalleTrabajo datos={datos} base={base} t={t} volver={() => setVista({ v: 'lista' })} cargar={(j) => setVista({ v: 'cargar', jornadaId: j.id })} irManga={irManga} />;
  }
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div className="fila" style={{ gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
        <span className="lotes-elegir">
          <button type="button" className={seccion === 'trabajos' ? 'on' : ''} onClick={() => setSeccion('trabajos')}>Trabajos de pesaje</button>
          <button type="button" className={seccion === 'planes' ? 'on' : ''} onClick={() => setSeccion('planes')}>Planes de pesaje</button>
        </span>
        <span style={{ flex: 1 }} />
        {seccion === 'trabajos' && <button className="boton chico" onClick={() => setVista({ v: 'importar' })}>Importar pesos de Excel…</button>}
        {seccion === 'trabajos' && <button className="boton primario" onClick={() => setVista({ v: 'nuevo' })}>+ NUEVO TRABAJO DE PESAJE</button>}
      </div>
      {seccion === 'planes' ? <PestanaPlanes datos={datos} recargar={recargar} abrirInicial={planInicial} /> : <ListaTrabajos base={base} abrir={(n) => setVista({ v: 'detalle', nombre: n })} cargar={(j) => setVista({ v: 'cargar', jornadaId: j.id })} />}
    </div>
  );
}

function ListaTrabajos({ base, abrir, cargar }: { base: BasePesos; abrir: (nombre: string) => void; cargar: (j: Jornada) => void }) {
  const prep = base.trabajos.filter((t) => t.estado === 'En preparación');
  return (
    <>
      {prep.length > 0 && (
        <div className="tarjeta raya" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <h3 style={{ margin: 0 }}>En preparación ({num(prep.length)})</h3>
          {prep.map((t) => (
            <div key={t.nombre} className="fila" style={{ gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
              <strong>{t.nombre}</strong><span className="muted">{fmt(t.fecha)} · {t.tipo} · {num(t.pesados)} pesados</span>
              <span style={{ flex: 1 }} />
              <button className="boton chico" onClick={() => abrir(t.nombre)}>Ver</button>
              {t.jornada && <button className="boton chico primario" onClick={() => cargar(t.jornada!)}>Continuar cargando pesos</button>}
            </div>
          ))}
        </div>
      )}
      <div className="tarjeta" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <h3 style={{ margin: 0 }}>Todos los trabajos con pesos</h3>
        <TablaDatos filas={base.trabajos} clave={(t) => t.nombre} alFila={(t) => abrir(t.nombre)} vacio="Todavía no hay trabajos de pesaje." columnas={[
          { titulo: 'Nombre', valor: (t) => t.nombre, celda: (t) => <strong>{t.nombre}</strong> },
          { titulo: 'Fecha', valor: (t) => t.fecha ?? '', celda: (t) => (t.desde && t.hasta && t.desde !== t.hasta ? `${fmt(t.desde)} al ${fmt(t.hasta)}` : fmt(t.fecha)) },
          { titulo: 'Tipo', valor: (t) => t.tipo },
          { titulo: 'Animales pesados', num: true, valor: (t) => t.pesados },
          { titulo: 'Peso promedio', num: true, valor: (t) => t.promedio, celda: (t) => kg(t.promedio) },
          { titulo: 'Estado', valor: (t) => t.estado, celda: (t) => <span className={'pill ' + (t.estado === 'En preparación' ? 'ambar' : 'verde')}>{t.estado}</span> },
          { titulo: 'De dónde', valor: (t) => t.origen },
          { titulo: '', sinFiltro: true, valor: () => '', celda: (t) => (
            <span className="fila" style={{ gap: 4, flexWrap: 'nowrap' }} onClick={(e) => e.stopPropagation()}>
              <button className="boton chico" onClick={() => abrir(t.nombre)}>Ver</button>
              {t.jornada && !t.jornada.actividades.fueraDeManga && <button className="boton chico" onClick={() => cargar(t.jornada!)}>{t.estado === 'Finalizado' ? 'Corregir' : 'Cargar'}</button>}
            </span>
          ) },
        ]} />
        <span className="suave">Toca un trabajo para ver sus resultados. El peso promedio no cuenta a los animales con baja. Un pesaje tomado en un trabajo reproductivo (Día 0) también es un trabajo de pesaje: el peso queda aquí y la calificación en REPRODUCCIÓN.</span>
      </div>
    </>
  );
}

function DetalleTrabajo({ datos, base, t, volver, cargar, irManga }: { datos: Datos; base: BasePesos; t: MetaTrabajo; volver: () => void; cargar: (j: Jornada) => void; irManga: (j: Jornada) => void }) {
  const comps = useMemo(() => compararTrabajo(base.validos, base.hist, t.nombre).sort((a, b) => (b.gdp ?? -1e9) - (a.gdp ?? -1e9)), [base, t.nombre]);
  const j = t.jornada;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div className="tarjeta" style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        <div className="fila" style={{ justifyContent: 'space-between', gap: 10, flexWrap: 'wrap', alignItems: 'flex-start' }}>
          <div>
            <h2 style={{ margin: 0 }}>{t.nombre}</h2>
            <span className="muted">{t.desde && t.hasta && t.desde !== t.hasta ? `${fmt(t.desde)} al ${fmt(t.hasta)}` : fmt(t.fecha)} · {t.tipo} · <span className={'pill ' + (t.estado === 'En preparación' ? 'ambar' : 'verde')}>{t.estado}</span> · {t.origen}</span>
            {t.observaciones && <div className="suave">Observaciones: {t.observaciones}</div>}
          </div>
          <div className="fila" style={{ gap: 6 }}>
            <button className="boton chico" onClick={volver}>‹ Todos los trabajos</button>
            {j && !j.actividades.fueraDeManga && <button className="boton chico" onClick={() => cargar(j)}>{t.estado === 'Finalizado' ? 'Corregir pesos' : 'Cargar pesos en tabla'}</button>}
            {j && t.estado === 'En preparación' && <button className="boton chico" onClick={() => irManga(j)}>Pesar en la manga</button>}
            <BotonExcelGrupo titulo={`${t.nombre} · ${fmt(t.fecha)}`} comps={comps} base={base} archivo={`Pesaje - ${t.nombre}`} hoy={datos.hoy} />
          </div>
        </div>
      </div>
      {comps.length ? (
        <>
          <CuadrosGrupo comps={comps} base={base} />
          <Rankings comps={comps} base={base} />
          <div className="tarjeta" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <h3 style={{ margin: 0 }}>Cada animal, comparado con su propio peso anterior</h3>
            <TablaComparacion comps={comps} base={base} />
          </div>
        </>
      ) : <div className="tarjeta"><p className="muted" style={{ margin: 0 }}>Todavía no hay pesos en este trabajo.</p></div>}
    </div>
  );
}

function NuevoTrabajo({ datos, recargar, cancelar, creado }: { datos: Datos; recargar: () => Promise<void>; cancelar: () => void; creado: (j: Jornada, como: 'tabla' | 'manga') => void }) {
  const [fechaTxt, setFechaTxt] = useState(fmt(datos.hoy));
  const [tipo, setTipo] = useState<string>(TIPOS_PESAJE[0]);
  const [nombre, setNombre] = useState('');
  const [tropas, setTropas] = useState<string[]>([]);
  const [obs, setObs] = useState('');
  const [msg, setMsg] = useState('');
  const fecha = toDate(fechaTxt.trim());
  const sugerido = `${tipo === 'Pesaje rutinario' ? 'Pesaje' : tipo}${tropas.length === 1 ? ` · ${tropas[0]}` : ''} · ${fecha ? fmt(fecha) : ''}`;
  const lotes = useMemo(() => {
    const m = new Map<string, number>();
    for (const a of datos.animales) if (!conBaja(a) && a.lote) m.set(a.lote, (m.get(a.lote) ?? 0) + 1);
    return [...m.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  }, [datos.animales]);
  const enTropas = lotes.filter(([l]) => tropas.includes(l)).reduce((a, [, n]) => a + n, 0);
  async function crear(como: 'tabla' | 'manga') {
    if (!fecha) { setMsg('Escribe la fecha como dd/mm/aaaa.'); return; }
    const nom = nombre.trim() || sugerido;
    if ([...datos.jornadas, ...datos.aisladas.jornadas].some((j) => j.nombre === nom) || datos.trabajos.some((e) => e.trabajo === nom)) { setMsg('Ya hay un trabajo con ese nombre: cámbialo.'); return; }
    const ts = [{ ...nuevoTrabajo('pesaje', 'pesaje'), datos: ['peso' as const] }];
    const j: Jornada = {
      id: nuevoId(), nombre: nom, tipo: 'Pesaje', fecha, actividades: { ...actividadesDeTrabajos(ts), tipoPesaje: tipo },
      alcance: { lotes: tropas, animales: [] }, nota: obs.trim(), estado: 'abierta', cerradaEn: null, campanaId: null,
    };
    try {
      await api.guardarJornada(datosJornadaNueva(j, equipoDe(datos)));
      await recargar();
      creado(j, como);
    } catch (err) { setMsg('No se guardó: ' + api.textoError(err)); }
  }
  return (
    <div className="tarjeta nuevo-pesaje" style={{ display: 'flex', flexDirection: 'column', gap: 12, maxWidth: 900 }}>
      <h2 style={{ margin: 0 }}>Nuevo trabajo de pesaje</h2>
      <div className="fila" style={{ gap: 12, flexWrap: 'wrap' }}>
        <label className="campo-selector"><span>Fecha</span><input type="text" value={fechaTxt} onChange={(e) => setFechaTxt(e.currentTarget.value)} placeholder="dd/mm/aaaa" style={{ width: 140, fontFamily: 'var(--mono)' }} /></label>
        <label className="campo-selector"><span>Tipo de trabajo</span>
          <select value={tipo} onChange={(e) => setTipo(e.currentTarget.value)}>{TIPOS_PESAJE.map((x) => <option key={x}>{x}</option>)}</select>
        </label>
        <label className="campo-selector" style={{ flex: '1 1 300px' }}><span>Nombre (puedes cambiarlo)</span><input type="text" value={nombre} placeholder={sugerido} onChange={(e) => setNombre(e.currentTarget.value)} /></label>
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        <span className="etiqueta-seccion">Tropas que se pesan ({tropas.length ? `${num(enTropas)} animales activos` : 'ninguna elegida: agregas animal por animal'})</span>
        <div className="lotes-elegir" style={{ flexWrap: 'wrap' }}>
          {lotes.map(([l, n]) => <button key={l} type="button" className={tropas.includes(l) ? 'on' : ''} onClick={() => setTropas((t) => (t.includes(l) ? t.filter((x) => x !== l) : [...t, l]))}>{l} ({num(n)})</button>)}
        </div>
        <span className="suave">También se pueden pesar animales de otras tropas: se agregan en la tabla o se leen en la manga.</span>
      </div>
      <label className="campo-selector"><span>Observaciones (opcional)</span><input type="text" value={obs} onChange={(e) => setObs(e.currentTarget.value)} /></label>
      {msg && <div className="aviso error"><span>{msg}</span></div>}
      <div className="fila" style={{ gap: 8, flexWrap: 'wrap' }}>
        <button className="boton primario" onClick={() => void crear('tabla')}>Crear y cargar los pesos en una tabla</button>
        <button className="boton" onClick={() => void crear('manga')}>Crear y pesar en la manga (bastón)</button>
        <button className="boton" onClick={cancelar}>Cancelar</button>
      </div>
      <span className="suave">Es el mismo trabajo en los dos casos: puedes empezar en la manga y terminar en la tabla, o al revés. Para pesar un solo animal usa «+ Trabajo aislado» (arriba).</span>
    </div>
  );
}
