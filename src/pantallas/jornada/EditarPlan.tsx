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
import { datosCampanaAnimales, datosCampanaCambio, datosJornadaCambio } from '../../datos/convertir.ts';
import { enLista } from '../../../packages/reglas/src/jornada.ts';
import { conBaja } from '../../datos/identidad.ts';
import { PanelSeleccion, useSeleccion } from './ElegirAnimales.tsx';
import type { Seleccion } from './ElegirAnimales.tsx';
import { num } from '../../util.ts';
import { claveEtapa, ordenarDias, protocoloDelPlan, textoEtapa } from '../../../packages/reglas/src/protocolo.ts';
import { EditorPlan, EditorTrabajos, VerEnManga } from './TipoTrabajo.tsx';

const equipoDe = (datos: Datos) => ({ cabanaId: datos.info?.cabanaId ?? 'el-reino', dispositivoId: datos.info?.dispositivoId ?? '' });

/**
 * La lista nueva de animales al editar (v0.9.22): los que quedaron en la selección y, siempre, los que ya pasaron por la
 * manga estando en la lista (lo trabajado no se pierde). Devuelve también cuántos entran y salen.
 */
function listaNueva(s: Seleccion, antes: Set<string>, pasaron: Set<string>) {
  const nueva = new Set(s.visibles.map((a) => a.id));
  for (const id of pasaron) if (antes.has(id)) nueva.add(id);
  const entran = [...nueva].filter((id) => !antes.has(id)).length;
  const salen = [...antes].filter((id) => !nueva.has(id)).length;
  return { nueva, entran, salen };
}

/** «Qué animales» al editar: lo de hoy y, al tocar «Cambiar los animales», el panel con «En la lista actual». */
function CambiarAnimales({ s, hoy, abierto, abrir, cambio, nota, conLista = true, fija = false }: { s: Seleccion; hoy: number; abierto: boolean; abrir: (x: boolean) => void; cambio: { entran: number; salen: number } | null; nota: string; conLista?: boolean; fija?: boolean }) {
  return (
    <>
      <h2 className="paso">Qué animales</h2>
      <div className="fila" style={{ gap: 10, alignItems: 'center' }}>
        <span className="muted" style={{ fontSize: 14 }}>Hoy hay <strong>{num(hoy)}</strong> en la lista. {nota}</span>
        <button type="button" className="boton chico" onClick={() => abrir(!abierto)}>{abierto ? 'Dejar la lista como está' : 'Cambiar los animales'}</button>
      </div>
      {abierto && (
        <>
          <span className="aviso info"><span>{conLista ? '«En la lista actual» empieza en «Sí»: quítalo (×) para sumar animales, o agrega filtros para dejar menos.' : 'Cambia las tropas o agrega filtros.'} Los que ya pasaron por la manga se quedan en la lista.</span></span>
          <PanelSeleccion s={s} fija={fija} />
          {cambio && <span className="ok-txt">Al guardar: {cambio.entran || cambio.salen ? `entran ${num(cambio.entran)} y salen ${num(cambio.salen)}.` : 'la lista queda igual.'}</span>}
        </>
      )}
    </>
  );
}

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
  const [desdeTxt, setDesdeTxt] = useState(fmt(c.desde));
  const [hastaTxt, setHastaTxt] = useState(fmt(c.hasta));
  const [error, setError] = useState('');
  const [guardando, setGuardando] = useState(false);
  const jornadas = useMemo(() => datos.jornadas.filter((j) => j.campanaId === c.id), [datos.jornadas, c.id]);
  const pasadas = useMemo(() => pasadasPorJornada(datos), [datos.pasadas]);
  // las tropas de destino: las de la campaña y las de los DIVIDIR TROPAS del plan (v0.9.22: sin sección aparte)
  const tropas = useMemo(() => [...new Set([...c.tropas, ...dias.flatMap((d) => d.trabajos.filter((t) => t.clase === 'dividir').flatMap((t) => t.tropas ?? []))])], [c.tropas, dias]);
  // v0.9.22: cambiar los animales de la campaña
  const miembros = useMemo(() => datos.miembros.filter((m) => m.campanaId === c.id), [datos.miembros, c.id]);
  const antes = useMemo(() => new Set(miembros.map((m) => m.animalId)), [miembros]);
  const pasaron = useMemo(() => { const js = new Set(jornadas.map((j) => j.id)); return new Set(datos.pasadas.filter((p) => js.has(p.jornadaId)).map((p) => p.animalId)); }, [datos.pasadas, jornadas]);
  const sel = useSeleccion(datos, { enLista: antes });
  const [cambiarA, setCambiarA] = useState(false);
  const cambioA = cambiarA ? listaNueva(sel, antes, pasaron) : null;
  const bloqueo = (d: DiaEditado) => {
    const j = d.orig ? jornadas.find((x) => x.fecha === d.orig) : undefined;
    const n = j ? pasadas.get(j.id) ?? 0 : 0;
    return n ? `Su jornada ya tiene ${num(n)} ${n === 1 ? 'animal pasado' : 'animales pasados'}: lo trabajado ese día queda con esa fecha.` : null;
  };

  // vista previa de la línea de tiempo del protocolo con el plan como está escrito ahora
  const conJornada = useMemo(() => new Set(jornadas.filter((j) => j.actividades.protocolo).map((j) => claveEtapa(j.actividades.protocolo!))), [jornadas]);
  const previa = useMemo(() => (c.plan?.protocolo ? protocoloDelPlan(c.plan.protocolo, c.plan.dias, dias, conJornada) : null), [c.plan, dias, conJornada]);

  const guardar = async () => {
    setError('');
    // 10/11/2026: en un protocolo, la etapa de cada día (línea de tiempo, manga) sigue a lo que se hace ese día
    const pp = previa;
    const r = cambiosDelPlan(c.plan?.dias ?? [], pp ? pp.dias : dias, jornadas.map((j) => ({ id: j.id, fecha: j.fecha, estado: j.estado, nombre: j.nombre })), pasadas);
    if (pp) r.errores.push(...pp.errores);
    if (!nombre.trim()) r.errores.unshift('Escribe el nombre de la campaña.');
    const desde = r.dias.length ? r.dias[0].fecha : toDate(desdeTxt.trim());
    const hasta = r.dias.length > 1 ? r.dias[r.dias.length - 1].fecha : hastaTxt.trim() ? toDate(hastaTxt.trim()) : null;
    if (!r.dias.length && !desde) r.errores.push('Escribe la fecha de inicio como dd/mm/aaaa.');
    if (!r.dias.length && hastaTxt.trim() && !hasta) r.errores.push('Escribe la fecha de fin como dd/mm/aaaa (o déjala vacía).');
    if (r.errores.length) { setError(r.errores.join(' ')); return; }
    if (cambioA && !cambioA.nueva.size) r.errores.push('La campaña quedaría sin animales: revisa los filtros.');
    if (r.errores.length) { setError(r.errores.join(' ')); return; }
    const avisos = [...(pp?.cambios.length ? [`Días del protocolo: ${pp.cambios.join(' ')}`] : []), ...r.confirmar, ...r.avisos, ...(cambioA && (cambioA.entran || cambioA.salen) ? [`Animales de la campaña: entran ${num(cambioA.entran)} y salen ${num(cambioA.salen)} (los que ya pasaron por la manga se quedan).`] : [])];
    if (avisos.length && !window.confirm(`Al guardar el plan:\n\n• ${avisos.join('\n• ')}\n\n¿Guardas los cambios?`)) return;
    setGuardando(true);
    try {
      const cambios = {
        nombre: nombre.trim(), nota: nota.trim(), tropas, desde, hasta: c.estado === 'cerrada' ? c.hasta ?? hasta : hasta,
        plan: r.dias.length || ver.campos.length || ver.trabajos.length || c.plan?.protocolo ? { ...(c.plan ?? {}), dias: r.dias, ver, ...(pp ? { protocolo: pp.protocolo } : {}) } : null,
      };
      if (cambioA && (cambioA.entran || cambioA.salen)) {
        const porAnimal = new Map(miembros.map((m) => [m.animalId, m]));
        await api.guardarCampana(datosCampanaAnimales(c.id, { ...cambios, seleccion: sel.texto() }, [...cambioA.nueva].map((id) => ({ animalId: id, tropaDestino: porAnimal.get(id)?.tropaDestino ?? '', toro: porAnimal.get(id)?.toro ?? '', semen: porAnimal.get(id)?.semen ?? '' })), equipoDe(datos)));
      } else {
        await api.guardarCampana(datosCampanaCambio(c.id, cambios));
      }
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
        Cambia el nombre, las fechas, lo que se hace cada día y sus trabajos, los animales que entran y lo que se ve en la manga. Un día que ya tiene su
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
      {previa && (
        <div className="panel" style={{ padding: 12, gap: 6, display: 'flex', flexDirection: 'column' }}>
          <span className="etiqueta-seccion">Así queda la línea de tiempo del protocolo</span>
          <div className="fila" style={{ gap: 8, flexWrap: 'wrap' }}>
            {ordenarDias(previa.dias.filter((d) => d.prot)).map((d) => (
              <span key={`${d.fecha}|${claveEtapa(d.prot!)}`} className="pill por" style={{ fontSize: 14, padding: '4px 10px' }}>
                <span style={{ fontFamily: 'var(--mono)' }}>{fmt(d.fecha)}</span> · <strong>{textoEtapa(d.prot!)}</strong>
              </span>
            ))}
          </div>
          {previa.dias.some((d) => !d.prot) && <span className="muted" style={{ fontSize: 13 }}>Los días sin Día 0, pre-servicio o día del protocolo, inseminación o transferencia no son días del protocolo: {previa.dias.filter((d) => !d.prot).map((d) => fmt(d.fecha)).join(', ')}.</span>}
          {previa.errores.length > 0 && <span className="aviso error"><span>{previa.errores.join(' ')}</span></span>}
        </div>
      )}

      <CambiarAnimales s={sel} hoy={antes.size} abierto={cambiarA} abrir={setCambiarA} cambio={cambioA} fija nota={c.seleccion ? `Se eligieron así: ${c.seleccion}.` : ''} />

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
  // v0.9.22: cambiar los animales de una jornada suelta (la de una campaña sigue a la campaña)
  const activos = useMemo(() => datos.animales.filter((a) => !conBaja(a)), [datos.animales]);
  const antes = useMemo(() => new Set(activos.filter((a) => enLista(j, a)).map((a) => a.id)), [activos, j]);
  const porTropas = j.alcance.lotes.length > 0 && !j.alcance.animales.length;
  const todosActivos = !j.alcance.lotes.length && !j.alcance.animales.length;
  const pasaronIds = useMemo(() => new Set(datos.pasadas.filter((p) => p.jornadaId === j.id).map((p) => p.animalId)), [datos.pasadas, j.id]);
  const sel = useSeleccion(datos, porTropas ? { lotes: j.alcance.lotes } : todosActivos ? {} : { enLista: antes });
  const [cambiarA, setCambiarA] = useState(false);
  const cambioA = cambiarA ? (sel.lotes.length ? (() => { const nueva = new Set(activos.filter((a) => sel.lotes.includes(a.lote) || (pasaronIds.has(a.id) && antes.has(a.id))).map((a) => a.id)); return { nueva, entran: [...nueva].filter((x) => !antes.has(x)).length, salen: [...antes].filter((x) => !nueva.has(x)).length }; })() : listaNueva(sel, antes, pasaronIds)) : null;

  const guardar = async () => {
    const errs = revisarTrabajos(trabajos);
    const fecha = toDate(fechaTxt.trim());
    if (!fecha) errs.unshift('Escribe la fecha como dd/mm/aaaa.');
    else if (fecha !== j.fecha && pasaron) errs.unshift(`No se puede cambiar la fecha: ya pasaron ${num(pasaron)} animales (lo trabajado es del ${fmt(j.fecha)}).`);
    if (!nombre.trim()) errs.unshift('Escribe el nombre de la jornada.');
    if (cambioA && sel.filtrado && !cambioA.nueva.size) errs.push('La jornada quedaría sin animales: revisa los filtros.');
    if (errs.length || !fecha) { setError(errs.join(' ')); return; }
    if (cambioA && (cambioA.entran || cambioA.salen) && !window.confirm(`Animales de la jornada: entran ${num(cambioA.entran)} y salen ${num(cambioA.salen)} (los que ya pasaron se quedan). ¿Guardas?`)) return;
    const quitados = trabajosDe(j).filter((t) => !trabajos.some((x) => x.id === t.id));
    if (pasaron && quitados.length && !window.confirm(`Quitas ${quitados.map(nombreTrabajo).join(', ')}. Lo ya registrado de los ${num(pasaron)} animales que pasaron se conserva. ¿Guardas?`)) return;
    setGuardando(true);
    try {
      const alcance = !cambioA ? undefined
        : sel.lotes.length ? { lotes: sel.lotes, animales: [...pasaronIds].filter((id) => antes.has(id) && !sel.lotes.includes(activos.find((a) => a.id === id)?.lote ?? '')) }
          : sel.filtrado ? { lotes: [], animales: [...cambioA.nueva] } : { lotes: [], animales: [] };
      const notaN = cambioA ? [nota.trim().replace(/(^| · )Animales: .*$/, ''), sel.filtrado ? `Animales: ${sel.texto()}` : ''].filter(Boolean).join(' · ') : nota.trim();
      await api.guardarJornada(datosJornadaCambio(j.id, { nombre: nombre.trim(), nota: notaN, fecha, tipo: tipoDeTrabajos(trabajos), actividades: { ...actividadesDeTrabajos(trabajos), ver, ...(prot ? { protocolo: prot } : {}) }, ...(alcance ? { alcance } : {}) }));
      await listo(`Cambios de «${nombre.trim()}» guardados.`);
    } catch (err) {
      setError('No se guardó: ' + api.textoError(err));
    } finally {
      setGuardando(false);
    }
  };

  return (
    <div className="pagina">
      <div className="panel form-jornada tipo-trabajo" style={{ padding: 18, gap: 14 }}>
        <h2 className="banda-tipo">EDITAR LA JORNADA</h2>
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
        {campana
          ? <><h2 className="paso">Qué animales</h2><span className="muted" style={{ fontSize: 14 }}>La lista es la de la campaña «{campana.nombre}»: se cambia en «Editar el plan» de la campaña.</span></>
          : <CambiarAnimales s={sel} hoy={antes.size} abierto={cambiarA} abrir={setCambiarA} cambio={cambioA} conLista={!porTropas && !todosActivos} nota={porTropas ? `Por tropa: ${j.alcance.lotes.join(', ')}.` : todosActivos ? 'Todos los activos.' : ''} />}
        <h2 className="paso">Qué más se ve en la manga</h2>
        <VerEnManga datos={datos} ver={ver} setVer={setVer} />
        {error && <div className="aviso error" onClick={() => setError('')}><span>{error}</span></div>}
        <div className="fila" style={{ gap: 8, alignItems: 'center' }}>
          <button className="boton oscuro" style={{ height: 46, fontSize: 16 }} disabled={guardando || !trabajos.length} onClick={() => void guardar()}>{guardando ? 'Guardando…' : 'Guardar los cambios'}</button>
          <button className="boton" onClick={cancelar} disabled={guardando}>Cancelar</button>
        </div>
      </div>
    </div>
  );
}
