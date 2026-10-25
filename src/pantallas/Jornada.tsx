// JORNADA DE TRABAJO: la subnavegación del lienzo (Manga · + Nueva jornada · Avance · Jornadas), la lista de jornadas,
// la jornada nueva (qué se hace, fecha, lotes) y la manga. En la 0.5: Día 0 (calificación, peso y condición corporal),
// pesaje y asistencia. Los protocolos con varios días, los grupos por potrero y lo sanitario en la manga vienen después.
import { useMemo, useState } from 'react';
import type { Jornada } from '../../packages/reglas/src/jornada.ts';
import { TIPOS_JORNADA, actividadesDe, nombreJornada, resumirJornada } from '../../packages/reglas/src/jornada.ts';
import { fmt, toDate } from '../../packages/reglas/src/texto.ts';
import type { Datos, Pantalla } from '../App.tsx';
import * as api from '../datos/api.ts';
import { datosJornadaCambio, datosJornadaNueva, nuevoId } from '../datos/convertir.ts';
import { num, ordenarConteo } from '../util.ts';
import TablaDatos from '../componentes/TablaDatos.tsx';
import Avance from './jornada/Avance.tsx';
import Manga from './jornada/Manga.tsx';
import { DetalleCampana, ListaCampanas, NuevaCampana } from './jornada/Campanas.tsx';
import type { Campana } from '../../packages/reglas/src/campanas.ts';

interface Props {
  datos: Datos;
  ir: (p: Pantalla, alerta?: string) => void;
  recargar: () => Promise<void>;
}

type Vista = 'lista' | 'nueva' | 'manga' | 'avance' | 'campanas' | 'campana' | 'nuevaCampana';

export default function JornadaPantalla({ datos, ir, recargar }: Props) {
  const hoy = datos.hoy;
  const jornadas = datos.jornadas;
  const abiertas = useMemo(() => jornadas.filter((x) => x.estado === 'abierta').sort((x, y) => y.fecha.localeCompare(x.fecha) || x.nombre.localeCompare(y.nombre)), [jornadas]);
  const cerradas = useMemo(() => jornadas.filter((x) => x.estado === 'cerrada').sort((x, y) => y.fecha.localeCompare(x.fecha)), [jornadas]);
  const [vista, setVista] = useState<Vista>(abiertas.length ? 'manga' : 'lista');
  const [activaId, setActivaId] = useState<string | null>(abiertas[0]?.id ?? null);
  const [aviso, setAviso] = useState<{ ok: boolean; t: string } | null>(null);
  const [campanaId, setCampanaId] = useState<string | null>(null);
  const [jornadaDeCampana, setJornadaDeCampana] = useState<Campana | null>(null);
  const equipo = { cabanaId: datos.info?.cabanaId ?? 'el-reino', dispositivoId: datos.info?.dispositivoId ?? '' };
  const resumenDe = useMemo(() => new Map(jornadas.map((j) => [j.id, resumirJornada(j, datos.pasadas, datos.animales)])), [jornadas, datos.pasadas, datos.animales]);
  const activa = jornadas.find((x) => x.id === activaId) ?? abiertas[0] ?? null;

  if (!datos.animales.length) {
    return (
      <div className="pagina">
        <div className="tarjeta vacio">
          <h2>Todavía no hay animales</h2>
          <p className="muted" style={{ maxWidth: 560, margin: 0 }}>Importa tu Excel: después, en JORNADA DE TRABAJO, se arma la primera jornada y se abre la manga.</p>
          <button className="boton primario" onClick={() => ir('importar')}>Importar mi base de Excel</button>
        </div>
      </div>
    );
  }

  const cerrar = async (x: Jornada) => {
    if (!window.confirm(`¿Terminar «${x.nombre}»? Se puede volver a abrir.`)) return;
    try {
      await api.guardarJornada(datosJornadaCambio(x.id, { estado: 'cerrada', cerradaEn: new Date().toISOString().slice(0, 19) }));
      await recargar();
      setAviso({ ok: true, t: `«${x.nombre}» terminada.` });
    } catch (err) {
      setAviso({ ok: false, t: 'No se pudo terminar: ' + api.textoError(err) });
    }
  };
  const reabrir = async (x: Jornada) => {
    try {
      await api.guardarJornada(datosJornadaCambio(x.id, { estado: 'abierta', cerradaEn: null }));
      await recargar();
      setActivaId(x.id);
    } catch (err) {
      setAviso({ ok: false, t: 'No se pudo abrir: ' + api.textoError(err) });
    }
  };

  const subnav = (
    <div className="subnav">
      <span className="titulo">Jornada de trabajo</span>
      <button className={vista === 'manga' ? 'activo' : ''} onClick={() => setVista(activa ? 'manga' : 'nueva')}>Manga</button>
      <button className={vista === 'nueva' ? 'activo' : ''} onClick={() => setVista('nueva')}>+ Nueva jornada</button>
      <button className={vista === 'avance' ? 'activo' : ''} onClick={() => setVista(activa ? 'avance' : 'lista')}>Avance</button>
      <button className={vista === 'lista' ? 'activo' : ''} onClick={() => setVista('lista')}>Jornadas</button>
      <button className={vista === 'campanas' || vista === 'campana' || vista === 'nuevaCampana' ? 'activo' : ''} onClick={() => setVista('campanas')}>Campañas</button>
      <span className="derecha">{activa ? `Jornada activa: ${activa.nombre} · ${activa.estado === 'abierta' ? 'en curso' : 'cerrada'}` : 'Sin jornada activa'}</span>
    </div>
  );

  if (vista === 'manga' && activa) {
    return (
      <>
        {subnav}
        <Manga
          datos={datos} jornada={activa} recargar={recargar} irAvance={() => setVista('avance')}
          cerrarJornada={() => cerrar(activa)} reabrirJornada={() => reabrir(activa)}
        />
      </>
    );
  }
  if (vista === 'avance' && activa) {
    return (
      <>
        {subnav}
        <Avance datos={datos} jornada={activa} recargar={recargar} irManga={() => setVista('manga')} volver={() => setVista('lista')} />
      </>
    );
  }
  const campana = datos.campanas.find((x) => x.id === campanaId) ?? null;
  if (vista === 'campanas') return <>{subnav}<ListaCampanas datos={datos} nueva={() => setVista('nuevaCampana')} abrir={(id) => { setCampanaId(id); setVista('campana'); }} /></>;
  if (vista === 'nuevaCampana') {
    return <>{subnav}<NuevaCampana datos={datos} cancelar={() => setVista('campanas')} creada={async (id) => { await recargar(); setCampanaId(id); setVista('campana'); }} /></>;
  }
  if (vista === 'campana' && campana) {
    return (
      <>
        {subnav}
        <DetalleCampana
          datos={datos} campana={campana} recargar={recargar} volver={() => setVista('campanas')}
          nuevaJornada={() => { setJornadaDeCampana(campana); setVista('nueva'); }}
          abrirJornada={(id) => { setActivaId(id); setVista('manga'); }}
        />
      </>
    );
  }
  if (vista === 'nueva') {
    return (
      <>
        {subnav}
        <NuevaJornada
          datos={datos} campana={jornadaDeCampana} cancelar={() => { setJornadaDeCampana(null); setVista(activa ? 'manga' : 'lista'); }}
          crear={async (nueva) => {
            try {
              await api.guardarJornada(datosJornadaNueva(nueva, equipo));
              await recargar();
              setAviso(null);
              setJornadaDeCampana(null);
              setActivaId(nueva.id);
              setVista('manga');
            } catch (err) {
              setAviso({ ok: false, t: 'No se creó la jornada: ' + api.textoError(err) });
              setVista('lista');
            }
          }}
        />
      </>
    );
  }

  return (
    <>
      {subnav}
      <div className="pagina">
        <div className="fila" style={{ justifyContent: 'space-between', alignItems: 'baseline' }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            <h1>Jornadas</h1>
            <span className="muted">La manga: se lee cada animal con el bastón y se carga lo de la jornada. Hoy {fmt(hoy)}.</span>
          </div>
          <button className="boton primario" onClick={() => setVista('nueva')}>+ Nueva jornada</button>
        </div>
        {aviso && <div className={'aviso ' + (aviso.ok ? 'ok' : 'error')} onClick={() => setAviso(null)}><span>{aviso.t}</span></div>}

        <section className="panel">
          <span className="etiqueta-seccion">En curso</span>
          {!abiertas.length && <p className="muted" style={{ margin: 0 }}>Ninguna. Crea una jornada para abrir la manga.</p>}
          <div className="lista-lineas">
            {abiertas.map((x) => {
              const r = resumenDe.get(x.id)!;
              return (
                <div key={x.id} className="linea" style={{ alignItems: 'center', padding: '8px 0' }}>
                  <span style={{ display: 'flex', flexDirection: 'column', gap: 2, minWidth: 0 }}>
                    <strong style={{ fontSize: 16 }}>{x.nombre}{x.fecha === hoy ? <span className="pill en-curso">hoy</span> : null}{x.id === activa?.id ? <span className="pill por" style={{ marginLeft: 6 }}>activa</span> : null}</strong>
                    <span className="muted" style={{ fontSize: 13 }}>
                      {fmt(x.fecha)} · en lista {num(r.enLista)} · vinieron {num(r.vinieron)} · faltan {num(r.faltan.length)}
                      {x.actividades.calif ? ` · entran ${num((r.porCalif.Buena ?? 0) + (r.porCalif.Regular ?? 0))} · refugadas ${num(r.refugadas)}${r.descartes ? ` · descarte ${num(r.descartes)}` : ''}` : ''}
                      {x.actividades.peso && r.promedio !== null ? ` · peso promedio ${num(r.promedio, 1)} kg` : ''}
                      {x.actividades.leche ? ` · ${num(r.leche.litros, 1)} litros de ${num(r.leche.enProduccion)} vacas (${num(r.leche.secas)} secas)` : ''}
                    </span>
                  </span>
                  <span style={{ display: 'flex', gap: 6, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                    <button className="boton chico primario" onClick={() => { setActivaId(x.id); setVista('manga'); }}>Abrir la manga</button>
                    <button className="boton chico" onClick={() => { setActivaId(x.id); setVista('avance'); }}>Avance</button>
                    <button className="boton chico" onClick={() => cerrar(x)}>Terminar</button>
                  </span>
                </div>
              );
            })}
          </div>
        </section>

        <section className="panel">
          <span className="etiqueta-seccion">Anteriores</span>
          {!cerradas.length && <p className="muted" style={{ margin: 0 }}>Todavía ninguna terminada.</p>}
          {cerradas.length > 0 && (
            <TablaDatos filas={cerradas} clave={(x) => x.id} columnas={[
              { titulo: 'Jornada', valor: (x) => x.nombre, celda: (x) => <strong>{x.nombre}</strong> },
              { titulo: 'Tipo', valor: (x) => x.tipo },
              { titulo: 'Fecha', valor: (x) => x.fecha, celda: (x) => fmt(x.fecha) },
              { titulo: 'En lista', num: true, valor: (x) => resumenDe.get(x.id)!.enLista, celda: (x) => num(resumenDe.get(x.id)!.enLista) },
              { titulo: 'Vinieron', num: true, valor: (x) => resumenDe.get(x.id)!.vinieron, celda: (x) => num(resumenDe.get(x.id)!.vinieron) },
              { titulo: 'Qué se cargó', valor: (x) => { const r = resumenDe.get(x.id)!; return [Object.entries(r.porCalif).map(([k, n]) => `${k} ${num(n)}`).join(' · '), r.pesados ? `${num(r.pesados)} pesos (promedio ${num(r.promedio ?? 0, 1)} kg)` : ''].filter(Boolean).join(' · '); } },
              { titulo: '', sinFiltro: true, valor: () => '', celda: (x) => <>
                <button className="boton chico" onClick={() => { setActivaId(x.id); setVista('avance'); }}>Avance</button>{' '}
                <button className="boton chico" onClick={() => reabrir(x)}>Volver a abrir</button>
              </> },
            ]} />
          )}
        </section>
        <span className="suave">
          Lo que se carga en la manga queda en la hoja de vida de cada animal (PESAJES y la ficha) y sobrevive a una importación nueva del Excel.
          Las campañas con varios días (pre-servicio, Día 8, Día 10), los grupos por potrero y lo sanitario en la manga vienen en las próximas versiones.
        </span>
      </div>
    </>
  );
}

function NuevaJornada({ datos, crear, cancelar, campana }: { datos: Datos; crear: (j: Jornada) => Promise<void>; cancelar: () => void; campana?: Campana | null }) {
  const [tipo, setTipo] = useState('Día 0');
  const [fechaTxt, setFechaTxt] = useState(fmt(datos.hoy));
  const [lotes, setLotes] = useState<string[]>([]);
  const [nombre, setNombre] = useState('');
  const [nota, setNota] = useState('');
  const [guardando, setGuardando] = useState(false);
  const fecha = toDate(fechaTxt.trim());
  const lotesHato = useMemo(() => ordenarConteo(datos.animales.filter((a) => a.estado === 'Activo').reduce((m, a) => { const k = a.lote || 'Sin lote'; m[k] = (m[k] ?? 0) + 1; return m; }, {} as Record<string, number>)), [datos.animales]);
  const act = actividadesDe(tipo);
  const miembros = campana ? datos.miembros.filter((m) => m.campanaId === campana.id) : [];
  const sugerido = fecha ? (campana ? `${campana.nombre} · ${tipo} · ${fmt(fecha)}` : nombreJornada(tipo, fecha, lotes)) : '';
  const enLista = campana ? miembros.length : datos.animales.filter((a) => a.estado === 'Activo' && (!lotes.length || lotes.includes(a.lote || 'Sin lote'))).length;
  const toggle = (l: string) => setLotes((x) => (x.includes(l) ? x.filter((y) => y !== l) : [...x, l]));
  const puede = !!fecha && (nombre.trim() || sugerido);
  return (
    <div className="pagina">
      <div className="panel form-jornada" style={{ padding: 18, gap: 14 }}>
        <h2 style={{ fontSize: 22 }}>1. Qué se hace</h2>
        <div className="pestanas">
          {TIPOS_JORNADA.map((t) => <button key={t.tipo} className={tipo === t.tipo ? 'activa' : ''} onClick={() => setTipo(t.tipo)} aria-pressed={tipo === t.tipo}>{t.tipo}</button>)}
        </div>
        <span className="muted" style={{ fontSize: 14 }}>{TIPOS_JORNADA.find((t) => t.tipo === tipo)?.ayuda} La asistencia se registra siempre.</span>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: 12 }}>
          <label className="campo" style={{ gridColumn: '1 / -1' }}>Nombre
            <input type="text" value={nombre} onChange={(e) => setNombre(e.currentTarget.value)} placeholder={sugerido || 'Día 0 L.A. VACIAS · 20/10/2026'} aria-label="Nombre" style={{ maxWidth: 'none' }} />
          </label>
          <label className="campo">Fecha
            <input type="text" value={fechaTxt} onChange={(e) => setFechaTxt(e.currentTarget.value)} placeholder="dd/mm/aaaa" aria-label="Fecha" style={{ fontFamily: 'var(--mono)' }} />
            {!fecha && <span className="suave" style={{ textTransform: 'none', letterSpacing: 0, fontWeight: 400, color: 'var(--rojo)' }}>Escribe la fecha como dd/mm/aaaa.</span>}
          </label>
          <label className="campo" style={{ gridColumn: 'span 2' }}>Nota
            <input type="text" value={nota} onChange={(e) => setNota(e.currentTarget.value)} placeholder="opcional" aria-label="Nota" style={{ maxWidth: 'none' }} />
          </label>
        </div>
        <h2 style={{ fontSize: 22 }}>2. Quiénes están en la lista</h2>
        {campana ? (
          <span className="muted" style={{ fontSize: 14 }}>Jornada de la campaña «{campana.nombre}»: la lista son sus {num(enLista)} animales (con su tropa de destino y su toro asignado).</span>
        ) : (
          <>
            <div className="lotes-elegir">
              {lotesHato.map(([l, n]) => <button key={l} className={lotes.includes(l) ? 'on' : ''} onClick={() => toggle(l)}>{l} ({num(n)})</button>)}
            </div>
            <span className="muted" style={{ fontSize: 14 }}>{lotes.length ? `${num(enLista)} animales en lista.` : `Sin elegir lotes, la lista son todos los activos (${num(enLista)}).`} Un animal de otro lote se puede trabajar igual: queda marcado «fuera de lista».</span>
          </>
        )}
        <div className="fila" style={{ gap: 8, alignItems: 'center' }}>
          <button
            className="boton oscuro" style={{ height: 46, fontSize: 16 }} disabled={!puede || guardando}
            onClick={async () => {
              if (!fecha) return;
              setGuardando(true);
              await crear({ id: nuevoId(), nombre: nombre.trim() || sugerido, tipo, fecha, actividades: act, alcance: { lotes: campana ? [] : lotes.filter((l) => l !== 'Sin lote'), animales: [] }, nota: nota.trim(), estado: 'abierta', cerradaEn: null, campanaId: campana?.id ?? null });
              setGuardando(false);
            }}
          >
            {guardando ? 'Creando…' : 'Crear y abrir la manga'}
          </button>
          <button className="boton" onClick={cancelar} disabled={guardando}>Cancelar</button>
          <span className="muted" style={{ fontSize: 14 }}>{sugerido ? `Se llamará «${nombre.trim() || sugerido}»: ` : ''}{act.calif ? 'calificación, ' : ''}{act.leche ? 'leche, ' : ''}{act.peso ? 'peso, ' : ''}{act.cc ? 'condición corporal, ' : ''}asistencia.</span>
        </div>
      </div>
    </div>
  );
}
