// JORNADA DE TRABAJO: las jornadas de la manga. Se crea una (qué se hace, qué fecha, qué lotes), se abre la manga para
// leer los animales y cargar lo de cada uno, se mira el avance y se cierra. En la 0.5.0: Día 0 (calificación, peso y
// condición corporal), pesaje y asistencia. Los protocolos con varios días, los grupos por potrero y lo sanitario en la
// manga vienen después.
import { useMemo, useState } from 'react';
import type { Jornada } from '../../packages/reglas/src/jornada.ts';
import { TIPOS_JORNADA, actividadesDe, nombreJornada, resumirJornada } from '../../packages/reglas/src/jornada.ts';
import { fmt, toDate } from '../../packages/reglas/src/texto.ts';
import type { Datos, Pantalla } from '../App.tsx';
import * as api from '../datos/api.ts';
import { datosJornadaCambio, datosJornadaNueva, nuevoId } from '../datos/convertir.ts';
import { num, ordenarConteo } from '../util.ts';
import Avance from './jornada/Avance.tsx';
import Manga from './jornada/Manga.tsx';
import { rango } from './repro/comun.tsx';

interface Props {
  datos: Datos;
  ir: (p: Pantalla, alerta?: string) => void;
  recargar: () => Promise<void>;
}

type Vista = { v: 'lista' } | { v: 'nueva' } | { v: 'manga'; id: string } | { v: 'avance'; id: string };

export default function JornadaPantalla({ datos, ir, recargar }: Props) {
  const [vista, setVista] = useState<Vista>({ v: 'lista' });
  const [aviso, setAviso] = useState<{ ok: boolean; t: string } | null>(null);
  const hoy = datos.hoy;
  const equipo = { cabanaId: datos.info?.cabanaId ?? 'el-reino', dispositivoId: datos.info?.dispositivoId ?? '' };
  const jornadas = datos.jornadas;
  const resumenDe = useMemo(() => new Map(jornadas.map((j) => [j.id, resumirJornada(j, datos.pasadas, datos.animales)])), [jornadas, datos.pasadas, datos.animales]);

  if (!datos.animales.length) {
    return (
      <div className="pagina">
        <div className="tarjeta vacio">
          <h2>Todavía no hay animales</h2>
          <p className="muted" style={{ maxWidth: 560, margin: 0 }}>Importa tu Excel: después, en JORNADA, se arma la primera jornada y se abre la manga.</p>
          <button className="boton primario" onClick={() => ir('importar')}>Importar mi base de Excel</button>
        </div>
      </div>
    );
  }

  const j = vista.v === 'manga' || vista.v === 'avance' ? jornadas.find((x) => x.id === vista.id) ?? null : null;
  if (vista.v === 'manga' && j) return <Manga datos={datos} jornada={j} recargar={recargar} irAvance={() => setVista({ v: 'avance', id: j.id })} volver={() => setVista({ v: 'lista' })} />;
  if (vista.v === 'avance' && j) return <Avance datos={datos} jornada={j} recargar={recargar} irManga={() => setVista({ v: 'manga', id: j.id })} volver={() => setVista({ v: 'lista' })} />;
  if (vista.v === 'nueva') {
    return (
      <NuevaJornada
        datos={datos} cancelar={() => setVista({ v: 'lista' })}
        crear={async (nueva) => {
          try {
            await api.guardarJornada(datosJornadaNueva(nueva, equipo));
            await recargar();
            setAviso(null);
            setVista({ v: 'manga', id: nueva.id });
          } catch (err) {
            setAviso({ ok: false, t: 'No se creó la jornada: ' + api.textoError(err) });
            setVista({ v: 'lista' });
          }
        }}
      />
    );
  }

  const cerrar = async (x: Jornada) => {
    if (!window.confirm(`¿Cerrar «${x.nombre}»? Se puede volver a abrir.`)) return;
    try {
      await api.guardarJornada(datosJornadaCambio(x.id, { estado: 'cerrada', cerradaEn: new Date().toISOString().slice(0, 19) }));
      await recargar();
    } catch (err) {
      setAviso({ ok: false, t: 'No se pudo cerrar: ' + api.textoError(err) });
    }
  };
  const reabrir = async (x: Jornada) => {
    try {
      await api.guardarJornada(datosJornadaCambio(x.id, { estado: 'abierta', cerradaEn: null }));
      await recargar();
    } catch (err) {
      setAviso({ ok: false, t: 'No se pudo abrir: ' + api.textoError(err) });
    }
  };

  const abiertas = jornadas.filter((x) => x.estado === 'abierta').sort((x, y) => y.fecha.localeCompare(x.fecha));
  const cerradas = jornadas.filter((x) => x.estado === 'cerrada').sort((x, y) => y.fecha.localeCompare(x.fecha));
  return (
    <div className="pagina">
      <div className="fila" style={{ justifyContent: 'space-between', alignItems: 'baseline' }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          <h1>JORNADA DE TRABAJO</h1>
          <span className="muted">La manga: se lee cada animal con el bastón y se carga lo de la jornada. Hoy {fmt(hoy)}.</span>
        </div>
        <button className="boton primario" onClick={() => setVista({ v: 'nueva' })}>Nueva jornada</button>
      </div>
      {aviso && <div className={'aviso ' + (aviso.ok ? 'ok' : 'error')} onClick={() => setAviso(null)}><span>{aviso.t}</span></div>}

      <div className="tarjeta" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <h2>Jornadas abiertas</h2>
        {!abiertas.length && <p className="muted" style={{ margin: 0 }}>Ninguna. Crea una jornada para abrir la manga.</p>}
        {abiertas.map((x) => {
          const r = resumenDe.get(x.id)!;
          return (
            <div key={x.id} className="fila" style={{ alignItems: 'center', justifyContent: 'space-between', padding: '8px 0', borderBottom: '1px solid var(--borde)' }}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                <strong>{x.nombre}{x.fecha === hoy ? <span className="pill en-curso">hoy</span> : null}</strong>
                <span className="muted">
                  {fmt(x.fecha)} · en lista {num(r.enLista)} · vinieron {num(r.vinieron)} · faltan {num(r.faltan.length)}
                  {x.actividades.calif ? ` · entran ${num((r.porCalif.Buena ?? 0) + (r.porCalif.Regular ?? 0))} · refugadas ${num(r.refugadas)}` : ''}
                  {x.actividades.peso && r.promedio !== null ? ` · peso promedio ${num(r.promedio, 1)} kg` : ''}
                </span>
              </div>
              <div className="fila" style={{ gap: 8 }}>
                <button className="boton chico primario" onClick={() => setVista({ v: 'manga', id: x.id })}>Abrir la manga</button>
                <button className="boton chico" onClick={() => setVista({ v: 'avance', id: x.id })}>Avance</button>
                <button className="boton chico" onClick={() => cerrar(x)}>Cerrar</button>
              </div>
            </div>
          );
        })}
      </div>

      <div className="tarjeta" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <h2>Jornadas anteriores</h2>
        {!cerradas.length && <p className="muted" style={{ margin: 0 }}>Todavía ninguna cerrada.</p>}
        {cerradas.length > 0 && (
          <table className="tabla compacta">
            <thead><tr><th>Jornada</th><th>Fecha</th><th className="num">En lista</th><th className="num">Vinieron</th><th>Qué se cargó</th><th /></tr></thead>
            <tbody>
              {cerradas.map((x) => {
                const r = resumenDe.get(x.id)!;
                return (
                  <tr key={x.id}>
                    <td><strong>{x.nombre}</strong></td>
                    <td>{fmt(x.fecha)}</td>
                    <td className="num">{num(r.enLista)}</td>
                    <td className="num">{num(r.vinieron)}</td>
                    <td>{[Object.entries(r.porCalif).map(([k, n]) => `${k} ${num(n)}`).join(' · '), r.pesados ? `${num(r.pesados)} pesos (promedio ${num(r.promedio ?? 0, 1)} kg)` : ''].filter(Boolean).join(' · ')}</td>
                    <td>
                      <button className="boton chico" onClick={() => setVista({ v: 'avance', id: x.id })}>Avance</button>{' '}
                      <button className="boton chico" onClick={() => reabrir(x)}>Volver a abrir</button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
      <span className="suave">
        Lo que se carga en la manga queda en la hoja de vida de cada animal (PESAJES y la ficha) y sobrevive a una importación nueva del Excel.
        Los protocolos con varios días (pre-servicio, Día 8, Día 10), los grupos por potrero y lo sanitario en la manga vienen en las próximas versiones.
      </span>
    </div>
  );
}

function NuevaJornada({ datos, crear, cancelar }: { datos: Datos; crear: (j: Jornada) => Promise<void>; cancelar: () => void }) {
  const [tipo, setTipo] = useState('Día 0');
  const [fechaTxt, setFechaTxt] = useState(fmt(datos.hoy));
  const [lotes, setLotes] = useState<string[]>([]);
  const [nombre, setNombre] = useState('');
  const [nota, setNota] = useState('');
  const [guardando, setGuardando] = useState(false);
  const fecha = toDate(fechaTxt.trim());
  const lotesHato = useMemo(() => ordenarConteo(datos.animales.filter((a) => a.estado === 'Activo').reduce((m, a) => { const k = a.lote || 'Sin lote'; m[k] = (m[k] ?? 0) + 1; return m; }, {} as Record<string, number>)), [datos.animales]);
  const act = actividadesDe(tipo);
  const sugerido = fecha ? nombreJornada(tipo, fecha, lotes) : '';
  const enLista = datos.animales.filter((a) => a.estado === 'Activo' && (!lotes.length || lotes.includes(a.lote || 'Sin lote'))).length;
  const toggle = (l: string) => setLotes((x) => (x.includes(l) ? x.filter((y) => y !== l) : [...x, l]));
  const puede = !!fecha && (nombre.trim() || sugerido);
  return (
    <div className="pagina">
      <div className="tarjeta form-jornada">
        <h1>Nueva jornada</h1>
        <label className="campo">Qué se hace
          <select value={tipo} onChange={(e) => setTipo(e.currentTarget.value)} aria-label="Qué se hace">
            {TIPOS_JORNADA.map((t) => <option key={t.tipo} value={t.tipo}>{t.tipo}</option>)}
          </select>
          <span className="suave" style={{ textTransform: 'none', letterSpacing: 0, fontWeight: 400 }}>{TIPOS_JORNADA.find((t) => t.tipo === tipo)?.ayuda} La asistencia se registra siempre.</span>
        </label>
        <label className="campo">Fecha
          <input type="text" value={fechaTxt} onChange={(e) => setFechaTxt(e.currentTarget.value)} placeholder="dd/mm/aaaa" aria-label="Fecha" style={{ width: 140 }} />
          {!fecha && <span className="suave" style={{ textTransform: 'none', letterSpacing: 0, fontWeight: 400, color: 'var(--rojo)' }}>Escribe la fecha como dd/mm/aaaa.</span>}
        </label>
        <div className="campo" style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <span style={{ fontSize: 12, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.04em', color: 'var(--texto-2)' }}>Quiénes están en la lista (lotes)</span>
          <div className="lotes-elegir">
            {lotesHato.map(([l, n]) => <button key={l} className={lotes.includes(l) ? 'on' : ''} onClick={() => toggle(l)}>{l} ({num(n)})</button>)}
          </div>
          <span className="suave">{lotes.length ? `${num(enLista)} animales en lista.` : `Sin elegir lotes, la lista son todos los activos (${num(enLista)}).`} Un animal de otro lote se puede trabajar igual: queda marcado «fuera de lista».</span>
        </div>
        <label className="campo">Nombre
          <input type="text" value={nombre} onChange={(e) => setNombre(e.currentTarget.value)} placeholder={sugerido || 'Día 0 L.A. VACIAS · 20/10/2026'} aria-label="Nombre" />
        </label>
        <label className="campo">Nota
          <input type="text" value={nota} onChange={(e) => setNota(e.currentTarget.value)} placeholder="opcional" aria-label="Nota" />
        </label>
        <div className="fila" style={{ gap: 8 }}>
          <button
            className="boton primario" disabled={!puede || guardando}
            onClick={async () => {
              if (!fecha) return;
              setGuardando(true);
              await crear({ id: nuevoId(), nombre: nombre.trim() || sugerido, tipo, fecha, actividades: act, alcance: { lotes: lotes.filter((l) => l !== 'Sin lote'), animales: [] }, nota: nota.trim(), estado: 'abierta', cerradaEn: null });
              setGuardando(false);
            }}
          >
            {guardando ? 'Creando…' : 'Crear y abrir la manga'}
          </button>
          <button className="boton" onClick={cancelar} disabled={guardando}>Cancelar</button>
        </div>
        <span className="suave">{rango(fecha, fecha)}: {act.calif ? 'calificación 1/2/3, ' : ''}{act.peso ? 'peso, ' : ''}{act.cc ? 'condición corporal, ' : ''}asistencia.</span>
      </div>
    </div>
  );
}
