// Cambiar después de creada (decisión del 25/10/2026): el plan de una campaña (nombre, fechas, qué se hace cada día y
// sus trabajos, tropas de destino y lo que se ve en la manga) y los trabajos de una jornada abierta. Un día que ya tiene
// su jornada la conserva: si la jornada sigue abierta toma los trabajos nuevos (con confirmación); un día con animales
// pasados no se puede quitar ni mover (lo trabajado es de esa fecha). Las reglas están en cambiosDelPlan (tipoTrabajo.ts).
import { useMemo, useState } from 'react';
import type { Campana } from '../../../packages/reglas/src/campanas.ts';
import type { Jornada } from '../../../packages/reglas/src/jornada.ts';
import type { DiaEditado, TrabajoJornada, VerManga } from '../../../packages/reglas/src/tipoTrabajo.ts';
import { actividadesDeTrabajos, cambiosDelPlan, nombreTrabajo, revisarTrabajos, tipoDeTrabajos, trabajosDe } from '../../../packages/reglas/src/tipoTrabajo.ts';
import { fmt, toDate } from '../../../packages/reglas/src/texto.ts';
import type { Datos } from '../../App.tsx';
import * as api from '../../datos/api.ts';
import { datosCampanaCambio, datosJornadaCambio } from '../../datos/convertir.ts';
import { num } from '../../util.ts';
import { textoEtapa } from '../../../packages/reglas/src/protocolo.ts';
import { EditorPlan, EditorTrabajos, VerEnManga } from './TipoTrabajo.tsx';

const pasadasPorJornada = (datos: Datos) => {
  const m = new Map<string, Set<string>>();
  for (const p of datos.pasadas) m.set(p.jornadaId, (m.get(p.jornadaId) ?? new Set()).add(p.animalId));
  return new Map([...m].map(([k, v]) => [k, v.size]));
};

/** Editar el plan de una campaña ya creada. */
export function EditarPlanCampana({ datos, campana: c, listo, cancelar }: { datos: Datos; campana: Campana; listo: (t: string) => Promise<void>; cancelar: () => void }) {
  const [nombre, setNombre] = useState(c.nombre);
  const [nota, setNota] = useState(c.nota);
  const [dias, setDias] = useState<DiaEditado[]>(() => (c.plan?.dias ?? []).map((d) => ({ ...d, orig: d.fecha })));
  const [ver, setVer] = useState<VerManga>(c.plan?.ver ?? { campos: [], trabajos: [] });
  const [tropas, setTropas] = useState<string[]>(c.tropas);
  const [tropaNueva, setTropaNueva] = useState('');
  const [desdeTxt, setDesdeTxt] = useState(fmt(c.desde));
  const [hastaTxt, setHastaTxt] = useState(fmt(c.hasta));
  const [error, setError] = useState('');
  const [guardando, setGuardando] = useState(false);
  const jornadas = useMemo(() => datos.jornadas.filter((j) => j.campanaId === c.id), [datos.jornadas, c.id]);
  const pasadas = useMemo(() => pasadasPorJornada(datos), [datos.pasadas]);
  const asignadas = useMemo(() => new Set(datos.miembros.filter((m) => m.campanaId === c.id && m.tropaDestino).map((m) => m.tropaDestino)), [datos.miembros, c.id]);
  const bloqueo = (d: DiaEditado) => {
    const j = d.orig ? jornadas.find((x) => x.fecha === d.orig) : undefined;
    const n = j ? pasadas.get(j.id) ?? 0 : 0;
    return n ? `Su jornada ya tiene ${num(n)} ${n === 1 ? 'animal pasado' : 'animales pasados'}: lo trabajado ese día queda con esa fecha.` : null;
  };

  const guardar = async () => {
    setError('');
    const r = cambiosDelPlan(c.plan?.dias ?? [], dias, jornadas.map((j) => ({ id: j.id, fecha: j.fecha, estado: j.estado, nombre: j.nombre })), pasadas);
    if (!nombre.trim()) r.errores.unshift('Escribe el nombre de la campaña.');
    const desde = r.dias.length ? r.dias[0].fecha : toDate(desdeTxt.trim());
    const hasta = r.dias.length > 1 ? r.dias[r.dias.length - 1].fecha : hastaTxt.trim() ? toDate(hastaTxt.trim()) : null;
    if (!r.dias.length && !desde) r.errores.push('Escribe la fecha de inicio como dd/mm/aaaa.');
    if (!r.dias.length && hastaTxt.trim() && !hasta) r.errores.push('Escribe la fecha de fin como dd/mm/aaaa (o déjala vacía).');
    if (r.errores.length) { setError(r.errores.join(' ')); return; }
    const avisos = [...r.confirmar, ...r.avisos];
    if (avisos.length && !window.confirm(`Al guardar el plan:\n\n• ${avisos.join('\n• ')}\n\n¿Guardas los cambios?`)) return;
    setGuardando(true);
    try {
      await api.guardarCampana(datosCampanaCambio(c.id, {
        nombre: nombre.trim(), nota: nota.trim(), tropas, desde, hasta: c.estado === 'cerrada' ? c.hasta ?? hasta : hasta,
        plan: r.dias.length || ver.campos.length || ver.trabajos.length || c.plan?.protocolo ? { ...(c.plan ?? {}), dias: r.dias, ver } : null,
      }));
      // en un protocolo cada jornada es de un día del protocolo (no de una fecha): no se mueven aquí
      for (const j of c.plan?.protocolo ? [] : r.jornadas) {
        const vieja = jornadas.find((x) => x.id === j.id)!;
        await api.guardarJornada(datosJornadaCambio(j.id, {
          fecha: j.fecha, tipo: tipoDeTrabajos(j.trabajos), actividades: { ...actividadesDeTrabajos(j.trabajos), ver: vieja.actividades.ver ?? ver }, nota: j.detalle || vieja.nota,
        }));
      }
      await listo(`Plan guardado.${r.jornadas.length ? ` ${num(r.jornadas.length)} ${r.jornadas.length === 1 ? 'jornada abierta tomó' : 'jornadas abiertas tomaron'} los cambios.` : ''}`);
    } catch (err) {
      setError('No se guardó: ' + api.textoError(err));
    } finally {
      setGuardando(false);
    }
  };

  return (
    <div className="panel form-jornada tipo-trabajo editar-plan" style={{ padding: 18, gap: 14 }}>
      <h2 className="banda-tipo">EDITAR EL PLAN</h2>
      <span className="muted" style={{ fontSize: 14 }}>
        Cambia el nombre, las fechas, lo que se hace cada día y sus trabajos, las tropas de destino y lo que se ve en la manga. Un día que ya tiene su
        jornada la conserva: si está abierta toma los cambios; si ya tiene animales pasados no se puede quitar ni cambiar de fecha.
      </span>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))', gap: 12 }}>
        <label className="campo" style={{ gridColumn: 'span 2' }}>Nombre
          <input type="text" value={nombre} onChange={(e) => setNombre(e.currentTarget.value)} aria-label="Nombre de la campaña" style={{ maxWidth: 'none' }} />
        </label>
        {!dias.length && <label className="campo">Desde
          <input type="text" value={desdeTxt} onChange={(e) => setDesdeTxt(e.currentTarget.value)} placeholder="dd/mm/aaaa" aria-label="Desde" style={{ fontFamily: 'var(--mono)' }} />
        </label>}
        {!dias.length && <label className="campo">Hasta (opcional)
          <input type="text" value={hastaTxt} onChange={(e) => setHastaTxt(e.currentTarget.value)} placeholder="dd/mm/aaaa" aria-label="Hasta" style={{ fontFamily: 'var(--mono)' }} />
        </label>}
        <label className="campo" style={{ gridColumn: '1 / -1' }}>Nota
          <input type="text" value={nota} onChange={(e) => setNota(e.currentTarget.value)} placeholder="opcional" aria-label="Nota de la campaña" style={{ maxWidth: 'none' }} />
        </label>
      </div>

      <h2 className="paso">Fechas y qué se hace cada día</h2>
      <EditorPlan datos={datos} dias={dias} setDias={setDias} tropas={tropas} bloqueo={bloqueo} />

      <h2 className="paso">Tropas de destino</h2>
      <div className="lotes-elegir">
        {tropas.map((t) => (
          <button key={t} type="button" className="on" disabled={asignadas.has(t)} title={asignadas.has(t) ? 'Hay animales con esta tropa de destino: quítasela primero' : 'Quitar'} onClick={() => setTropas(tropas.filter((x) => x !== t))}>{t}{asignadas.has(t) ? '' : ' ×'}</button>
        ))}
        {!tropas.length && <span className="suave">Sin tropas de destino.</span>}
      </div>
      <div className="fila" style={{ gap: 8 }}>
        <input type="text" value={tropaNueva} onChange={(e) => setTropaNueva(e.currentTarget.value.toUpperCase())} placeholder="Tropa nueva o existente" aria-label="Agregar tropa" style={{ maxWidth: 320 }}
          onKeyDown={(e) => { if (e.key === 'Enter' && tropaNueva.trim()) { setTropas([...new Set([...tropas, tropaNueva.trim()])]); setTropaNueva(''); } }} />
        <button className="boton chico" disabled={!tropaNueva.trim()} onClick={() => { setTropas([...new Set([...tropas, tropaNueva.trim()])]); setTropaNueva(''); }}>Agregar tropa</button>
      </div>

      <h2 className="paso">Qué más se ve en la manga</h2>
      <VerEnManga datos={datos} ver={ver} setVer={setVer} />

      {error && <div className="aviso error" onClick={() => setError('')}><span>{error}</span></div>}
      <div className="fila" style={{ gap: 8, alignItems: 'center' }}>
        <button className="boton oscuro" style={{ height: 46, fontSize: 16 }} disabled={guardando} onClick={() => void guardar()}>{guardando ? 'Guardando…' : 'Guardar el plan'}</button>
        <button className="boton" onClick={cancelar} disabled={guardando}>Cancelar</button>
      </div>
    </div>
  );
}

/** Editar los trabajos (y nombre, nota, fecha y lo que se ve en la manga) de una jornada abierta. */
export function EditarTrabajosJornada({ datos, jornada: j, listo, cancelar }: { datos: Datos; jornada: Jornada; listo: (t: string) => Promise<void>; cancelar: () => void }) {
  // v0.9.15: en un día de protocolo, su trabajo reproductivo es la estructura del día y no se cambia aquí; se agregan o
  // quitan los trabajos extra (vacuna, desparasitación, pesaje…)
  const prot = j.actividades.protocolo ?? null;
  const fijos = useMemo(() => (prot ? trabajosDe(j).filter((t) => t.clase === 'reproductivo') : []), [j, prot]);
  const [trabajosE, setTrabajos] = useState<TrabajoJornada[]>(() => trabajosDe(j).filter((t) => !fijos.some((f) => f.id === t.id)));
  const trabajos = useMemo(() => [...fijos, ...trabajosE], [fijos, trabajosE]);
  const [ver, setVer] = useState<VerManga>(j.actividades.ver ?? { campos: [], trabajos: [] });
  const [nombre, setNombre] = useState(j.nombre);
  const [nota, setNota] = useState(j.nota);
  const [fechaTxt, setFechaTxt] = useState(fmt(j.fecha));
  const [error, setError] = useState('');
  const [guardando, setGuardando] = useState(false);
  const pasaron = useMemo(() => new Set(datos.pasadas.filter((p) => p.jornadaId === j.id).map((p) => p.animalId)).size, [datos.pasadas, j.id]);
  const campana = j.campanaId ? datos.campanas.find((c) => c.id === j.campanaId) : undefined;

  const guardar = async () => {
    const errs = revisarTrabajos(trabajos);
    const fecha = toDate(fechaTxt.trim());
    if (!fecha) errs.unshift('Escribe la fecha como dd/mm/aaaa.');
    else if (fecha !== j.fecha && pasaron) errs.unshift(`No se puede cambiar la fecha: ya pasaron ${num(pasaron)} animales (lo trabajado es del ${fmt(j.fecha)}).`);
    if (!nombre.trim()) errs.unshift('Escribe el nombre de la jornada.');
    if (errs.length || !fecha) { setError(errs.join(' ')); return; }
    const quitados = trabajosDe(j).filter((t) => !trabajos.some((x) => x.id === t.id));
    if (pasaron && quitados.length && !window.confirm(`Quitas ${quitados.map(nombreTrabajo).join(', ')}. Lo ya registrado de los ${num(pasaron)} animales que pasaron se conserva. ¿Guardas?`)) return;
    setGuardando(true);
    try {
      await api.guardarJornada(datosJornadaCambio(j.id, { nombre: nombre.trim(), nota: nota.trim(), fecha, tipo: tipoDeTrabajos(trabajos), actividades: { ...actividadesDeTrabajos(trabajos), ver, ...(prot ? { protocolo: prot } : {}) } }));
      await listo(`Trabajos de «${nombre.trim()}» guardados.`);
    } catch (err) {
      setError('No se guardó: ' + api.textoError(err));
    } finally {
      setGuardando(false);
    }
  };

  return (
    <div className="pagina">
      <div className="panel form-jornada tipo-trabajo" style={{ padding: 18, gap: 14 }}>
        <h2 className="banda-tipo">EDITAR LOS TRABAJOS DE LA JORNADA</h2>
        <span className="muted" style={{ fontSize: 14 }}>
          {pasaron ? `Ya pasaron ${num(pasaron)} animales: lo que se les registró se conserva aunque cambies los trabajos.` : 'Todavía no pasó ningún animal.'}
          {campana ? ` Es una jornada de la campaña «${campana.nombre}» (el plan de la campaña no cambia; para eso, «Editar el plan»).` : ''}
        </span>
        <h2 className="paso">{prot ? 'Trabajos extra de este día del protocolo' : 'Trabajos de esta jornada'}</h2>
        {prot && <span className="aviso info"><span>{textoEtapa(prot)} del protocolo: <strong>{fijos.map(nombreTrabajo).join(', ')}</strong> no se cambia aquí (es lo que se hace ese día). Abajo agregas o quitas trabajos extra para todas las de la lista.</span></span>}
        <EditorTrabajos datos={datos} trabajos={trabajosE} setTrabajos={setTrabajos} tropasCampana={campana?.tropas} />
        <h2 className="paso">Fecha y nombre</h2>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: 12 }}>
          <label className="campo" style={{ gridColumn: '1 / -1' }}>Nombre
            <input type="text" value={nombre} onChange={(e) => setNombre(e.currentTarget.value)} aria-label="Nombre" style={{ maxWidth: 'none' }} />
          </label>
          <label className="campo">Fecha
            <input type="text" value={fechaTxt} onChange={(e) => setFechaTxt(e.currentTarget.value)} placeholder="dd/mm/aaaa" aria-label="Fecha" disabled={pasaron > 0} style={{ fontFamily: 'var(--mono)' }} />
          </label>
          <label className="campo" style={{ gridColumn: 'span 2' }}>Nota
            <input type="text" value={nota} onChange={(e) => setNota(e.currentTarget.value)} placeholder="opcional" aria-label="Nota" style={{ maxWidth: 'none' }} />
          </label>
        </div>
        <h2 className="paso">Qué más se ve en la manga</h2>
        <VerEnManga datos={datos} ver={ver} setVer={setVer} />
        {error && <div className="aviso error" onClick={() => setError('')}><span>{error}</span></div>}
        <div className="fila" style={{ gap: 8, alignItems: 'center' }}>
          <button className="boton oscuro" style={{ height: 46, fontSize: 16 }} disabled={guardando || !trabajos.length} onClick={() => void guardar()}>{guardando ? 'Guardando…' : 'Guardar los trabajos'}</button>
          <button className="boton" onClick={cancelar} disabled={guardando}>Cancelar</button>
        </div>
      </div>
    </div>
  );
}
