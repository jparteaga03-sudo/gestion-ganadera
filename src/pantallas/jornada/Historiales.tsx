// La ficha corta de la manga: los cuatro botones (reproducción, sanidad, pesos, leche) abren su historial encima de la
// manga, sin perder la pasada; la línea de asistencias al último protocolo; la familia (ternero al pie, madre, padre,
// donante y receptora, hijos) y el estado de registro en ASOCEBÚ.
import { torosAlCatalogo } from '../../datos/torosCatalogo.ts';
import { nombreToroLimpio, pareceChip } from '../../datos/toros.ts';
import { TIPOS_SEMEN, semenDelServicio } from '../../../packages/reglas/src/toroAsignado.ts';
import { useState } from 'react';
import type { Familia } from '../../../packages/reglas/src/familia.ts';
import type { ClaseTrabajo, DiaPlan } from '../../../packages/reglas/src/tipoTrabajo.ts';
import { deEtapa, esDia8, grupoDeDetalle, ordenarDias } from '../../../packages/reglas/src/protocolo.ts';
import { DIAS_GESTACION, leerGestacion, servicioEstimado } from '../../../packages/reglas/src/gestacion.ts';
import { ESTADOS_REPRO, aplicaRepro, leerFecha } from '../../../packages/reglas/src/campos.ts';
import * as api from '../../datos/api.ts';
import { cambiosParaGuardar, datosGestacionEstimada, datosQuitarTrabajos, datosToroAsignado } from '../../datos/convertir.ts';
import type { AsignacionToro } from '../../../packages/reglas/src/toroAsignado.ts';
import { contarHijos, metodoConcepcion, terneroAlPie, terneroSeparadoDe, ultimoParto } from '../../../packages/reglas/src/familia.ts';
import { partosDeVaca } from '../../../packages/reglas/src/nacimientos.ts';
import { SE_PASO, SIN_APLICAR, REFUGADA, etiquetaDia, esServicio, noAsistio, ordenarEventos, textoResultado } from '../../../packages/reglas/src/historial.ts';
import { diasEntre, fmt, frases, hoyLocal, sumarDias } from '../../../packages/reglas/src/texto.ts';
import { textoServicio } from '../../../packages/reglas/src/gestacion.ts';
import { textoServicioDelParto } from '../../../packages/reglas/src/revisionRepro.ts';
import { prenezDe } from '../../datos/gestacionAnimal.ts';
import type { Datos } from '../../App.tsx';
import { partesChip, registroDe } from '../../datos/identidad.ts';
import type { IndiceToros } from '../../datos/toros.ts';
import type { Animal, EventoRepro, EventoTrabajo, RegistroAsocebuBD } from '../../datos/tipos.ts';
import { num } from '../../util.ts';
import { HojaDeVida } from '../Ficha.tsx';
import { BotonAnularRegistro } from '../repro/Revision.tsx';
import { LecheDeVaca } from '../leche/comun.tsx';
import { HojaPesos, PesosDeAnimal } from '../pesajes/comun.tsx';
import { HojaSanitaria } from '../sanidad/comun.tsx';

export type TabHistorial = 'repro' | 'sanidad' | 'pesos' | 'leche';
export const TABS_HISTORIAL: { k: TabHistorial; t: string }[] = [
  { k: 'repro', t: 'Reproducción' }, { k: 'sanidad', t: 'Sanidad' }, { k: 'pesos', t: 'Pesos' }, { k: 'leche', t: 'Leche' },
];

/** Lo que se puede anotar en la pasada de hoy desde cada historial (queda como trabajo aislado de esa pasada). */
const ANOTAR: Record<TabHistorial, { clase: ClaseTrabajo; sub?: string; t: string }[]> = {
  repro: [
    { clase: 'reproductivo', sub: 'diagnostico', t: 'Diagnóstico de preñez' }, { clase: 'reproductivo', sub: 'inseminacion', t: 'Inseminación' },
    { clase: 'reproductivo', sub: 'transferencia', t: 'Transferencia' }, { clase: 'reproductivo', sub: 'dia0', t: 'Día 0 (calificación)' },
    { clase: 'reproductivo', sub: 'preservicio', t: 'Día del protocolo' }, { clase: 'reproductivo', sub: 'aspiracion', t: 'Aspiración' },
  ],
  sanidad: ['Vacuna', 'Desparasitación', 'Vitamina o mineral', 'Tratamiento', 'Prueba'].map((s) => ({ clase: 'sanitario' as ClaseTrabajo, sub: s, t: s })),
  pesos: [{ clase: 'pesaje', sub: 'pesaje', t: 'Peso y condición corporal' }],
  leche: [{ clase: 'leche', sub: 'control', t: 'Control lechero (mañana y tarde)' }],
};

/**
 * El historial elegido, encima de la manga (v0.9.8: también se edita desde aquí). Cada pestaña permite anotar algo en
 * la pasada de hoy (queda como trabajo aislado y se completa en «Trabajo de hoy»), corregir los datos reproductivos de
 * la ficha (estado, servicio, parto, gestación estimada) y quitar datos cargados en la app de otros días.
 */
export function PanelHistorial({ animal, tab, setTab, cerrar, datos, eventos, trabajos, familia, porId, toros, anotar, recargar, pasadaId }: {
  animal: Animal; tab: TabHistorial; setTab: (t: TabHistorial) => void; cerrar: () => void; datos: Datos;
  eventos: EventoRepro[]; trabajos: EventoTrabajo[]; familia: Familia; porId: Map<string, Animal>; toros: IndiceToros;
  /** Agrega un trabajo aislado a la pasada de hoy (si hay una). */
  anotar?: (clase: ClaseTrabajo, sub?: string) => void;
  recargar?: () => Promise<void>;
  /** La pasada de hoy: lo suyo se corrige en «Trabajo de hoy», no se quita desde aquí. */
  pasadaId?: string;
}) {
  const [aviso, setAviso] = useState<{ ok: boolean; t: string } | null>(null);
  const quitar = async (e: EventoTrabajo) => {
    const m = window.prompt(`¿Por qué quitas «${e.trabajo}» del ${fmt(e.fecha)}? (queda anulado y registrado, no se borra)`);
    if (m === null) return;
    try {
      await api.guardarTrabajos(datosQuitarTrabajos([e.id], `Quitado desde la manga: ${m.trim() || 'sin motivo'}`));
      await recargar?.();
      setAviso({ ok: true, t: 'Quitado. Queda registrado en la auditoría.' });
    } catch (err) {
      setAviso({ ok: false, t: 'No se pudo quitar: ' + api.textoError(err) });
    }
  };
  const deApp = (e: EventoTrabajo) => e.origen.startsWith('Manga') && e.pasadaId !== pasadaId;
  const ListaQuitar = ({ tipos }: { tipos: string[] }) => {
    const l = trabajos.filter((e) => tipos.includes(e.tipo) && deApp(e)).sort((x, y) => (y.fecha ?? '').localeCompare(x.fecha ?? ''));
    if (!l.length) return null;
    return (
      <div className="quitar-datos">
        <span className="etiqueta-seccion">Cargado en la app (se puede quitar si fue un error)</span>
        {l.slice(0, 30).map((e) => (
          <div key={e.id} className="fila-quitar">
            <span><b>{fmt(e.fecha)}</b> · {e.tipo === 'peso' ? `${num(e.valor ?? 0, 1)} kg` : e.tipo === 'cc' ? `CC ${num(e.valor ?? 0, 1)}` : e.tipo === 'leche' ? `${num(e.valor ?? 0, 1)} L` : e.texto || e.resultado} · <span className="suave">{e.trabajo}</span></span>
            <button type="button" className="boton chico" onClick={() => void quitar(e)}>Quitar</button>
          </div>
        ))}
      </div>
    );
  };
  const BarraAnotar = () => (anotar ? (
    <div className="anotar-pasada">
      <span className="k">Anotar en la pasada de hoy:</span>
      {ANOTAR[tab].map((x) => <button key={x.t} type="button" className="boton chico" onClick={() => { anotar(x.clase, x.sub); cerrar(); }}>+ {x.t}</button>)}
    </div>
  ) : <span className="suave">Lee el animal en la manga para anotar algo en su pasada de hoy.</span>);
  const partos = (familia.hijosParidos.get(animal.id) ?? []).map((id) => porId.get(id)).filter((h): h is Animal => !!h && !!h.nacimiento)
    .sort((x, y) => (y.nacimiento ?? '').localeCompare(x.nacimiento ?? ''));
  const califs = trabajos.filter((e) => e.tipo === 'calificacion' || e.tipo === 'toro').sort((x, y) => (y.fecha ?? '').localeCompare(x.fecha ?? ''));
  return (
    <div className="cajon-fondo" onClick={cerrar}>
      <div className="cajon historial" onClick={(e) => e.stopPropagation()}>
        <div className="tabs">
          {TABS_HISTORIAL.map((t) => <button key={t.k} className={tab === t.k ? 'on' : ''} onClick={() => setTab(t.k)}>{t.t}</button>)}
          <button className="cerrar" onClick={cerrar} aria-label="Cerrar">×</button>
        </div>
        <div className="suave" style={{ padding: '0 2px' }}>{partesChip(animal).join('')}{registroDe(animal) ? ' · ' + registroDe(animal) : ''} · {animal.raza} · {animal.categoria}</div>
        {aviso && <div className={'aviso ' + (aviso.ok ? 'ok' : 'error')} onClick={() => setAviso(null)}><span>{aviso.t}</span></div>}
        <BarraAnotar />
        <div className="lista" style={{ padding: 2 }}>
          {tab === 'repro' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <CorregirRepro animal={animal} datos={datos} recargar={recargar} avisar={setAviso} />
              {partos.length > 0 && (
                <div>
                  <span className="etiqueta-seccion">Partos ({num(partos.length)})</span>
                  <ul className="lista-simple">
                    {partos.map((h) => <li key={h.id}><b>{fmt(h.nacimiento)}</b> · {h.sexo === 'Macho' ? 'Macho' : h.sexo === 'Hembra' ? 'Hembra' : 'Cría'} {partesChip(h).join('')} · {h.estado === 'Activo' ? h.categoria : h.estado} · <span className="suave">{textoServicioDelParto(eventos, h.nacimiento!)}</span></li>)}
                  </ul>
                </div>
              )}
              {califs.length > 0 && (
                <div>
                  <span className="etiqueta-seccion">Calificaciones y toros asignados en la manga</span>
                  <ul className="lista-simple">
                    {califs.map((e) => <li key={e.id}><b>{fmt(e.fecha)}</b> · {e.tipo === 'toro' ? `toro asignado: ${e.texto}` : `${e.texto}${e.nota ? ` (${e.nota})` : ''}`} · <span className="suave">{e.trabajo}</span></li>)}
                  </ul>
                </div>
              )}
              <div><span className="etiqueta-seccion">Hoja de vida reproductiva</span><HojaDeVida eventos={eventos} animalId={animal.id} toros={toros} accion={(e) => (e.datos?.imposible && recargar ? <BotonAnularRegistro e={e} datos={datos} recargar={recargar} alListo={(t) => setAviso({ ok: true, t })} /> : null)} /></div>
              <ListaQuitar tipos={['diagnostico', 'servicio', 'calificacion', 'toro']} />
            </div>
          )}
          {tab === 'sanidad' && <HojaSanitaria eventos={datos.sanidad.filter((e) => e.animalId === animal.id)} nombre={(id, r = '') => datos.productos.find((p) => p.id === id)?.nombre ?? (r || id)} />}
          {tab === 'pesos' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <PesosDeAnimal eventos={trabajos} alto={130} />
              <HojaPesos eventos={trabajos.filter((e) => e.tipo === 'peso' || e.tipo === 'cc')} />
              <ListaQuitar tipos={['peso', 'cc']} />
            </div>
          )}
          {tab === 'leche' && <><LecheDeVaca eventos={trabajos} /><ListaQuitar tipos={['leche']} /></>}
        </div>
      </div>
    </div>
  );
}

/** Corregir los datos reproductivos de la ficha desde la manga: estado, fecha de servicio, parto probable y la
 *  gestación estimada al palpar (que calcula el servicio y el parto). Queda en la auditoría con lo anterior. */
function CorregirRepro({ animal: a, datos, recargar, avisar }: { animal: Animal; datos: Datos; recargar?: () => Promise<void>; avisar: (x: { ok: boolean; t: string }) => void }) {
  const [abierto, setAbierto] = useState(false);
  const [estado, setEstado] = useState(a.estadoRepro);
  const [serv, setServ] = useState(fmt(a.fechaServicio));
  const [parto, setParto] = useState(fmt(a.partoProbable));
  const [gest, setGest] = useState('');
  const [est, setEst] = useState<{ dias: number; servicio: string } | null>(null);
  const [guardando, setGuardando] = useState(false);
  const equipo = { cabanaId: datos.info?.cabanaId ?? 'el-reino', dispositivoId: datos.info?.dispositivoId ?? '' };
  if (!aplicaRepro(a)) return null;
  const calcular = () => {
    const g = leerGestacion(gest);
    if (!g.ok) { avisar({ ok: false, t: g.error }); return; }
    const s = servicioEstimado(datos.hoy, g.dias);
    setEst({ dias: g.dias, servicio: s });
    setServ(fmt(s));
    setParto(fmt(sumarDias(s, DIAS_GESTACION)));
    if (!/preñ/i.test(estado)) setEstado('Preñada');
  };
  const guardar = async () => {
    const fs = leerFecha(serv), fp = leerFecha(parto);
    if (fs === 'error' || fp === 'error') { avisar({ ok: false, t: 'Escribe las fechas como dd/mm/aaaa (o déjalas vacías).' }); return; }
    const cambio: Partial<Animal> = {};
    if (estado !== a.estadoRepro) cambio.estadoRepro = estado;
    if (fs !== a.fechaServicio) cambio.fechaServicio = fs;
    if (fp !== a.partoProbable) cambio.partoProbable = fp;
    if (!Object.keys(cambio).length) { avisar({ ok: true, t: 'No hay cambios.' }); return; }
    setGuardando(true);
    try {
      await api.guardarCambios(cambiosParaGuardar(new Map([[a.id, a]]), new Map([[a.id, cambio]]), [], new Set(), datos.hoy, equipo));
      if (est && fs === est.servicio) await api.guardarTrabajos(datosGestacionEstimada(a.id, datos.hoy, est.dias, est.servicio, datos.info?.ultimaImportacion?.id ?? datos.importaciones[0]?.id ?? null, equipo));
      await recargar?.();
      avisar({ ok: true, t: 'Datos reproductivos guardados (quedan en la auditoría con lo anterior).' });
      setAbierto(false);
    } catch (err) {
      avisar({ ok: false, t: 'No se guardó: ' + api.textoError(err) });
    } finally {
      setGuardando(false);
    }
  };
  // Al abrir se toman los datos de ahora (antes quedaban los del momento en que se armó el panel y «Guardar» podía volver
  // a escribir un estado viejo encima de uno nuevo, p. ej. el que dejó una jornada recién terminada; v0.9.22).
  const abrir = () => { setEstado(a.estadoRepro); setServ(fmt(a.fechaServicio)); setParto(fmt(a.partoProbable)); setGest(''); setEst(null); setAbierto(true); };
  if (!abierto) return <div><button type="button" className="boton chico" onClick={abrir}>✎ Corregir estado, servicio, parto o gestación</button></div>;
  return (
    <div className="corregir-repro">
      <span className="etiqueta-seccion">Corregir los datos reproductivos</span>
      <div className="rejilla-editar">
        <label className="campo-editar"><span className="k">Estado reproductivo</span>
          <select value={estado} onChange={(e) => setEstado(e.currentTarget.value)}>
            {!ESTADOS_REPRO.includes(estado) && <option value={estado}>{estado || '—'}</option>}
            {ESTADOS_REPRO.map((x) => <option key={x} value={x}>{x}</option>)}
          </select>
        </label>
        <label className="campo-editar"><span className="k">Fecha de servicio</span><input value={serv} placeholder="dd/mm/aaaa" onChange={(e) => setServ(e.currentTarget.value)} /></label>
        <label className="campo-editar"><span className="k">Parto probable</span><input value={parto} placeholder="dd/mm/aaaa" onChange={(e) => setParto(e.currentTarget.value)} /></label>
        <label className="campo-editar"><span className="k">Gestación estimada hoy</span>
          <span className="fila" style={{ gap: 6 }}>
            <input value={gest} placeholder="meses (5,5) o días (150 d)" onChange={(e) => setGest(e.currentTarget.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); calcular(); } }} />
            <button type="button" className="boton chico" onClick={calcular}>Calcular</button>
          </span>
        </label>
      </div>
      <div className="fila" style={{ gap: 8 }}>
        <button type="button" className="boton chico primario" disabled={guardando} onClick={() => void guardar()}>{guardando ? 'Guardando…' : 'Guardar'}</button>
        <button type="button" className="boton chico" onClick={() => setAbierto(false)}>Cancelar</button>
      </div>
    </div>
  );
}

/** Estado en ASOCEBÚ por etapa (RGN, RGD y L.A. son etapas distintas): lo revisado en el módulo ASOCEBÚ manda; si
 *  todavía no hay revisión, lo que dice el registro de terneros o la planilla. */
export function estadoAsocebu(a: Animal, registros: RegistroAsocebuBD[], revisado?: Partial<Record<string, { estado: string }>>): { rgn: string; rgd: string; la?: string } {
  if (revisado && (revisado.RGN || revisado.RGD || revisado.LA)) {
    return { rgn: revisado.RGN?.estado ?? '', rgd: revisado.RGD?.estado ?? '', la: revisado.LA?.estado ?? '' };
  }
  const r = registros.find((x) => x.animalId === a.id);
  const e = r?.estadoRegistro ?? '';
  const rgn = e === 'Aprobado' || e === 'Aceptado' ? 'Registrado' : e === 'Descarte' || e === 'Rechazado' ? 'Descartado' : e ? 'Pendiente' : a.rgn ? 'Registrado' : '';
  const rgd = a.rgd ? 'Registrado' : a.la ? 'Libro abierto' : rgn === 'Registrado' ? 'Pendiente' : '';
  return { rgn, rgd };
}

/**
 * Asistencia al protocolo, en grande (v0.9.8): un punto por cada día del último protocolo (pre-servicios, Día 0, Día 8,
 * inseminación o transferencia, diagnóstico), con la etapa y la fecha debajo, y los días que faltan (proyectados desde
 * su Día 0) en gris punteado. Al pasar el mouse por un punto se ve lo que pasó ese día. Verde trabajada, gris vino sin
 * aplicar, rojo refugo o vacía, ámbar se pasó, hueco no asistió, azul preñada.
 */
export function LineaProtocolo({ eventos, hoy, plan, prefiere }: { eventos: EventoRepro[]; hoy?: string; /** El plan del protocolo que se sigue en la manga (sus días y pre-servicios). */ plan?: { programa: string; dias: DiaPlan[] } | null; /** 25/11/2026: el protocolo activo de la vaca (si no es el de la jornada), se muestra ese. */ prefiere?: string }) {
  // lo de la manga de hoy (la inseminación de esta jornada) se suma al protocolo en que está la vaca, no lo reemplaza
  const deHoy = eventos.filter((e) => e.id.startsWith('manga-') && !!hoy && e.fecha === hoy);
  const porPrograma = new Map<string, EventoRepro[]>();
  for (const e of eventos) if (e.programa && e.fecha && e.tipo !== 'recomendacion' && e.tipo !== 'punto_partida' && !deHoy.includes(e)) porPrograma.set(e.programa, [...(porPrograma.get(e.programa) ?? []), e]);
  // el protocolo más reciente (con días de protocolo o un servicio); un control o un diagnóstico suelto no es protocolo
  const esProt = (l: EventoRepro[]) => l.some((e) => ['preservicio', 'protocolo', 'inseminacion', 'transferencia'].includes(e.tipo));
  const progs = [...porPrograma.entries()].filter(([, l]) => esProt(l))
    .sort((x, y) => (Math.max(...y[1].map((e) => Date.parse(e.fecha!))) - Math.max(...x[1].map((e) => Date.parse(e.fecha!)))));
  if (!progs.length) return null;
  const [nombre, evs0] = progs.find(([n]) => n === prefiere) ?? progs[0];
  const evs1 = [...evs0, ...deHoy];
  // v0.9.15: solo lo del grupo de la vaca (el Día 0 donde entró o se refugó): el «vino sin aplicar» en el Día 0 de otro
  // grupo y los días de otros grupos no se mezclan con los suyos; y un solo punto por etapa (el último)
  const d0s = ordenarEventos(evs1.filter((e) => etiquetaDia(e) === 'Día 0' && (e.resultado === 'Trabajada' || e.resultado === REFUGADA)));
  const suyo = [...d0s].reverse().find((e) => e.resultado === 'Trabajada') ?? d0s[d0s.length - 1];
  const grupoV = suyo ? grupoDeDetalle(suyo.detalle) : '';
  const porEtapa = new Map<string, EventoRepro>();
  for (const e of ordenarEventos(evs1)) {
    const g = grupoDeDetalle(e.detalle);
    if (grupoV && g && g !== grupoV) continue;
    const k = etiquetaDia(e);
    const ya = porEtapa.get(k);
    if (ya && esServicio(ya) && !esServicio(e)) continue; // la inseminación manda sobre un «no inseminada» anterior
    porEtapa.set(k, e);
  }
  const evs = [...porEtapa.values()];
  const dias = ordenarEventos(evs);
  const ultimo = dias[dias.length - 1]?.fecha ?? null;
  const conDiag = dias.some((e) => e.tipo === 'diagnostico' || e.tipo === 'control');
  const enCurso = !conDiag && !!ultimo && (!hoy || diasEntre(ultimo, hoy) <= 60);
  const clase = (e: EventoRepro) => {
    if (e.tipo === 'diagnostico' || e.tipo === 'control') return e.resultado.startsWith('Preñada') ? 'p-prenada' : e.resultado === 'Vacía' ? 'p-vacia' : 'p-gris';
    if (esServicio(e)) return 'p-ok';
    if (noAsistio(e.resultado)) return 'p-falto';
    if (e.resultado === SE_PASO) return 'p-paso';
    if (e.resultado === REFUGADA || e.resultado === 'Descarte') return 'p-refugo';
    if (e.resultado === SIN_APLICAR) return 'p-gris';
    return 'p-ok';
  };
  const icono = (c: string) => (c === 'p-ok' ? '✓' : c === 'p-prenada' ? 'P' : c === 'p-vacia' ? 'V' : c === 'p-refugo' ? '✕' : c === 'p-paso' ? '↷' : c === 'p-falto' ? '' : '·');
  const etapa = (e: EventoRepro) => (e.tipo === 'diagnostico' || e.tipo === 'control' ? 'Diagnóstico' : etiquetaDia(e).replace(/^Pre-servicio día /, 'Pre-serv. '));
  // días que faltan del protocolo IATF: desde el Día 0 en que se trabajó (no si la refugaron)
  const proyectados: { etapa: string; fecha: string }[] = [];
  const d0 = [...dias].reverse().find((e) => etiquetaDia(e) === 'Día 0' && e.resultado === 'Trabajada');
  const refugada = dias.some((e) => etiquetaDia(e) === 'Día 0' && e.resultado === REFUGADA) && !d0;
  const grupo = d0 ? grupoDeDetalle(d0.detalle) : '';
  const conPlan = !!plan && plan.programa === nombre;
  if (conPlan && enCurso && !refugada) {
    // los días que faltan según el plan del protocolo (su grupo y los pre-servicios agregados)
    for (const d of ordenarDias(plan!.dias.filter((x) => x.prot && (x.prot.tipo === 'preservicio' || !d0 || x.prot.grupo === grupo)))) {
      if (evs.some((e) => deEtapa({ ...e, animal: e.animalId }, d.prot!))) continue;
      if (d.prot!.tipo === 'dia0' && d0) continue;
      if (d.fecha < (hoy ?? '') && d.prot!.tipo !== 'dia0') continue;
      proyectados.push({ etapa: d.prot!.etapa, fecha: d.fecha });
    }
    if (d0?.fecha && plan!.dias.some((x) => x.prot?.tipo === 'inseminacion')) proyectados.push({ etapa: 'Diagnóstico', fecha: sumarDias(d0.fecha, 45) });
  } else if (enCurso && d0?.fecha && !refugada && !dias.some((e) => e.tipo === 'transferencia')) {
    if (!dias.some((e) => (esDia8(etiquetaDia(e)) || e.tipo === 'inseminacion') && e.fecha! >= d0.fecha!)) proyectados.push({ etapa: 'Día 8', fecha: sumarDias(d0.fecha, 8) });
    if (!dias.some((e) => e.tipo === 'inseminacion')) proyectados.push({ etapa: 'IATF (Día 10)', fecha: sumarDias(d0.fecha, 10) });
    proyectados.push({ etapa: 'Diagnóstico', fecha: sumarDias(d0.fecha, 45) });
  }
  const resultado = (e: EventoRepro) => (e.tipo === 'diagnostico' || esServicio(e) ? e.resultado || 'Hecho' : textoResultado(e.resultado) || 'Trabajada');
  return (
    <div className="grafico-protocolo" aria-label={`Asistencias a ${nombre}`}>
      <div className="gp-cabeza">
        <span className="gp-nombre" title={nombre}>{nombre}{grupo ? ` · ${grupo}` : ''}</span>
        <span className={'gp-estado' + (enCurso ? ' curso' : '')}>{enCurso ? 'En curso' : conDiag ? 'Terminado' : 'Sin terminar'}</span>
        <span className="gp-leyenda"><i className="p-ok" />Trabajada <i className="p-gris" />Vino sin aplicar <i className="p-refugo" />Refugo <i className="p-paso" />Se pasó <i className="p-falto" />No asistió</span>
      </div>
      <div className="gp-pista">
        {dias.map((e) => {
          const c = clase(e);
          const nota = [e.detalle, e.toro && !e.detalle.includes(e.toro) ? `Toro ${e.toro}` : ''].filter(Boolean).join(' · ');
          return (
            <div key={e.id} className={'gp-dia' + (e.fecha === hoy ? ' hoy' : '')} tabIndex={0}>
              <span className={'gp-punto ' + c}>{icono(c)}</span>
              <span className="gp-et">{etapa(e)}</span>
              <span className="gp-f">{fmt(e.fecha).slice(0, 5)}</span>
              <span className="gp-tip" role="tooltip">
                <b>{fmt(e.fecha)}{e.fechaAprox ? ' (aprox.)' : ''} · {etapa(e)}</b>
                <span>{resultado(e)}</span>
                {nota && <span>{nota}</span>}
              </span>
            </div>
          );
        })}
        {proyectados.map((x, i) => (
          <div key={`${x.etapa}|${i}`} className="gp-dia futuro" tabIndex={0}>
            <span className="gp-punto p-futuro" />
            <span className="gp-et">{x.etapa}</span>
            <span className="gp-f">{fmt(x.fecha).slice(0, 5)}</span>
            <span className="gp-tip" role="tooltip"><b>{fmt(x.fecha)} · {x.etapa}</b><span>Por venir (calculado desde su Día 0)</span></span>
          </div>
        ))}
      </div>
    </div>
  );
}

/**
 * Gestación (v0.9.8): para una preñada, el servicio que la preñó, la fecha esperada de parto y el tiempo de gestación a
 * hoy, en grande; si no hay fecha de servicio, lo dice (se anota la gestación estimada en «Trabajo de hoy»). Para las
 * demás hembras, el último servicio con su resultado.
 */
export function BloqueGestacion({ a, eventos, trabajos, hoy, diagHoy }: {
  a: Animal; eventos: EventoRepro[]; trabajos: EventoTrabajo[]; hoy: string;
  /** Lo que se diagnosticó en la pasada de hoy (con la gestación estimada, si se anotó). */
  diagHoy?: { resultado: string; dias?: number | null } | null;
}) {
  if (a.sexo !== 'Hembra' || a.categoria === 'Lactante' || a.categoria === 'Destete') return null;
  const prenada = diagHoy ? diagHoy.resultado === 'Preñada' : /preñ/i.test(a.estadoRepro);
  if (prenada) {
    const p = prenezDe(a, eventos, trabajos, hoy, diagHoy?.dias ? { palpacion: hoy, dias: diagHoy.dias } : null);
    if (!p) {
      return (
        <div className="gestacion-manga sin">
          <span className="k">Preñada · sin fecha de servicio</span>
          <span className="v">Anota la gestación estimada al palpar (en «Trabajo de hoy», junto a PREÑADA) y se calculan el servicio y el parto.</span>
        </div>
      );
    }
    return (
      <div className={'gestacion-manga' + (p.faltan < 0 ? ' atrasada' : p.faltan <= 30 ? ' cerca' : '')}>
        <div className="g-celda"><span className="k">Servicio que la preñó</span><span className="v">{textoServicio(p)}</span>{p.programa && <span className="d">{p.programa}</span>}</div>
        <div className="g-celda"><span className="k">Parto esperado</span><span className="v grande">{fmt(p.parto)}</span><span className="d">{p.faltan >= 0 ? `Faltan ${num(p.faltan)} ${p.faltan === 1 ? 'día' : 'días'}` : `Atrasado ${num(-p.faltan)} ${p.faltan === -1 ? 'día' : 'días'}`}</span></div>
        <div className="g-celda"><span className="k">Gestación hoy</span><span className="v grande">{p.texto}</span><span className="d">{num(p.dias)} días{p.fuente === 'estimada' ? ' · Estimada al palpar' : ''}</span></div>
      </div>
    );
  }
  const serv = ordenarEventos(eventos.filter((e) => esServicio(e) && e.tipo !== 'aspiracion' && e.fecha)).pop();
  if (!serv) return <div className="gestacion-manga sin"><span className="k">Último servicio</span><span className="v">Sin servicios en la hoja de vida.</span></div>;
  const diag = eventos.find((e) => e.vieneDe === serv.id && (e.tipo === 'diagnostico' || e.tipo === 'control'));
  const met = serv.tipo === 'transferencia' ? (serv.donante ? 'FIV' : 'TE') : /IATF/i.test(serv.programa) ? 'IATF' : 'IA';
  return (
    <div className="gestacion-manga vacia">
      <div className="g-celda"><span className="k">Último servicio</span><span className="v">{met} el {fmt(serv.fecha)}{serv.toro ? ` con ${serv.toro}` : ''}{semenDelServicio(serv) ? <span className={'semen-tag ' + semenDelServicio(serv).toLowerCase()}>{semenDelServicio(serv)}</span> : null}</span><span className="d">{serv.programa}{serv.fecha ? ` · Hace ${num(diasEntre(serv.fecha, hoy))} días` : ''}</span></div>
      <div className="g-celda"><span className="k">Resultado</span><span className={'v ' + (diag?.resultado.startsWith('Preñada') ? 'ok' : diag?.resultado === 'Vacía' ? 'rojo' : '')}>{diag ? diag.resultado : 'Sin diagnóstico'}</span>{diag?.fecha && <span className="d">{fmt(diag.fecha)}</span>}</div>
    </div>
  );
}

/** Ternero al pie, último parto y último servicio (vaca), o la madre (ternero lactante). */
export function BloqueCria({ a, familia, porId, pasaronHoy, lotesDestino, partos = [], infertil = null }: {
  a: Animal; familia: Familia; porId: Map<string, Animal>;
  /** Partos registrados en NACIMIENTOS (para contar los partos de la vaca). */
  partos?: { madreId: string; fecha: string; tipo: string }[];
  /** Hora de la pasada de hoy de cada animal de esta jornada. */
  pasaronHoy: Map<string, string>;
  /** Campaña: tropa de destino de cada animal (para no separar a la madre de su ternero). */
  lotesDestino?: Map<string, string>;
  /** v0.9.16: abortos y servicios seguidos sin ternero. */
  infertil?: { abortos: string[]; racha: string[] } | null;
}) {
  const L: { k: string; v: string; n?: 'ok' | 'ambar' | 'rojo' }[] = [];
  const destinoPropio = lotesDestino?.get(a.id) ?? '';
  const madreId = familia.madreId.get(a.id);
  if (a.categoria === 'Lactante' && madreId) {
    const m = porId.get(madreId);
    if (m) {
      const h = pasaronHoy.get(m.id);
      const dm = lotesDestino?.get(m.id) ?? '';
      L.push({ k: 'Su madre', v: `…${partesChip(m)[1]}${registroDe(m) ? ' · ' + registroDe(m) : ''} · ${dm ? `va a ${dm}` : `tropa ${m.lote}`}${h ? ` · Pasó hoy ${h}` : ' · Todavía no pasó hoy'}`, n: h ? 'ok' : 'ambar' });
      const mc = familia.madreCorregida.get(a.id);
      if (mc) L.push({ k: 'Madre mal escrita', v: `Su madre está escrita ${mc.escrito}; se enlazó con ${m.eid || registroDe(m)} (${mc.como}). Corrígelo con el lápiz ✎ (Madre)`, n: 'ambar' });
      if (dm && destinoPropio && dm !== destinoPropio) L.push({ k: '¡Cuidado!', v: `Su madre va a ${dm} y este ternero a ${destinoPropio}: quedarían separados`, n: 'rojo' });
    }
  }
  if (a.sexo === 'Hembra' && a.categoria !== 'Lactante' && a.categoria !== 'Destete') {
    const t = terneroAlPie(a, familia, porId);
    const up = ultimoParto(a, familia, porId);
    const np = partosDeVaca(a, familia, porId, partos);
    L.push({ k: 'Partos', v: np ? `${num(np)} ${np === 1 ? 'parto' : 'partos'}${up ? ` · Último el ${fmt(up)}` : ''}` : (a.categoria === 'Primípara' || a.categoria === 'Multípara' ? `${a.categoria.toLowerCase()} · Sin partos registrados en la app` : 'nunca parió') });
    if (infertil?.abortos.length) L.push({ k: 'Abortos', v: `${num(infertil.abortos.length)} (${infertil.abortos.map(fmt).join(', ')})`, n: infertil.abortos.length >= 2 ? 'rojo' : 'ambar' });
    if ((infertil?.racha.length ?? 0) >= 2) L.push({ k: 'Sin ternero', v: `${num(infertil!.racha.length)} servicios seguidos sin ternero`, n: infertil!.racha.length >= 3 ? 'rojo' : 'ambar' });
    if (t) {
      // el ternero al pie va en un aviso grande aparte (AvisoTerneroAlPie); aquí solo el cuidado de no separarlos
      const dt = lotesDestino?.get(t.id) ?? '';
      if (dt && destinoPropio && dt !== destinoPropio) L.push({ k: '¡Cuidado!', v: `Su ternero va a ${dt} y ella a ${destinoPropio}: quedarían separados`, n: 'rojo' });
    } else {
      // v0.9.22: el ternero separado de la madre (LACTANTES LECHERIA o marcado) no es ternero al pie
      const sep = terneroSeparadoDe(a, familia, porId);
      L.push({ k: 'Ternero al pie', v: sep ? `No tiene: su ternero …${partesChip(sep)[1]} se separó de ella${sep.separadoMadre ? '' : ` (está en ${sep.lote})`}` : 'No tiene' });
    }
    const malEscrito = (familia.hijosParidos.get(a.id) ?? []).map((id) => ({ id, c: familia.madreCorregida.get(id) })).filter((x) => x.c);
    for (const x of malEscrito) {
      const h = porId.get(x.id);
      if (h) L.push({ k: 'Madre mal escrita', v: `Su ternero …${partesChip(h)[1]}${h.nacimiento ? ` (nació el ${fmt(h.nacimiento)})` : ''} tiene la madre escrita ${x.c!.escrito}: se enlazó con ella`, n: 'ambar' });
    }
  }
  if (!L.length) return null;
  return <div className="bloque-cria">{L.map((x, i) => <div key={x.k + i} className="linea"><span className="k">{x.k}</span><span className={'v ' + (x.n ?? '')}>{frases(x.v)}</span></div>)}</div>;
}

/** Ternero al pie: un aviso grande y de color, para no separarla de su cría. */
export function AvisoTerneroAlPie({ t, pasoHoy, destino }: { t: Animal; pasoHoy?: string; destino?: string }) {
  const meses = t.nacimiento ? Math.floor(diasEntre(t.nacimiento, hoyLocal()) / 30.4) : null;
  return (
    <div className="aviso-ternero" role="status">
      <svg width="34" height="34" viewBox="0 0 34 34" fill="none" stroke="currentColor" strokeWidth="2.4" aria-hidden="true">
        <path d="M6 15c0-4 3-6 6-6h9c4 0 7 3 7 7v3h-4v6h-3v-5h-8v5H10v-6H7z" /><path d="M6 15l-3-4M12 9l-1-4" /><circle cx="24" cy="14" r="1" fill="currentColor" />
      </svg>
      <div className="txt">
        <strong>TIENE TERNERO AL PIE</strong>
        <span>…{partesChip(t)[1]} · {t.sexo === 'Macho' ? 'Macho' : 'Hembra'}{t.nacimiento ? ` · Nació el ${fmt(t.nacimiento)}${meses !== null ? ` (${meses} ${meses === 1 ? 'mes' : 'meses'})` : ''}` : ''}{destino ? ` · Va a ${destino}` : ''}</span>
      </div>
      <span className={'paso ' + (pasoHoy ? 'si' : 'no')}>{pasoHoy ? `Su ternero pasó hoy ${pasoHoy}` : 'Su ternero todavía no pasó hoy'}</span>
    </div>
  );
}

/**
 * 01/12/2026: al leer un ternero al pie, dónde está su madre hoy: ya pasó y a qué tropa va (el ternero va con ella), o
 * todavía no pasó (que el ternero dé la vuelta hasta que pase su madre).
 */
export function AvisoMadreDelTernero({ madre, hora, destino, divide }: { madre: Animal; hora: string; destino: string; divide: boolean }) {
  const paso = !!hora;
  return (
    <div className={'aviso-madre ' + (paso ? 'paso' : 'falta')} role="status">
      <div className="txt">
        <strong>{paso ? (destino ? `VA CON SU MADRE A ${destino}` : 'SU MADRE YA PASÓ HOY') : 'SU MADRE TODAVÍA NO PASÓ'}</strong>
        <span>Madre …{partesChip(madre)[1]}{madre.lote ? ` · tropa ${madre.lote}` : ''}{paso ? ` · pasó a las ${hora}` : divide ? ' · que el ternero dé la vuelta hasta que pase su madre' : ''}</span>
      </div>
    </div>
  );
}

/**
 * Toro asignado para la inseminación (v0.9.9): lo que se asignó antes (campaña, Día 0, Excel o REPRODUCCIÓN) con un
 * botón para cambiarlo; queda como una asignación nueva (origen «Manga · Toro asignado»).
 */
export function LineaToroAsignado({ animal, asignado, opciones, fecha, jornada, datos, recargar, mostrar, enUso }: {
  animal: Animal; asignado: AsignacionToro | null; opciones: string[]; fecha: string; jornada: string; datos: Datos; recargar: () => Promise<void>;
  mostrar: boolean; enUso: string;
}) {
  const [editando, setEditando] = useState(false);
  const [txt, setTxt] = useState('');
  const [sem, setSem] = useState<'' | 'Convencional' | 'Sexado'>('');
  const [error, setError] = useState('');
  if (!mostrar || !aplicaRepro(animal)) return null;
  const guardar = async (toro: string) => {
    if (pareceChip(toro)) { setError('Eso parece un chip, no un toro: elige el toro del catálogo o escribe su nombre.'); return; }
    try {
      await api.guardarTrabajos(datosToroAsignado([{ animalId: animal.id, toro, semen: sem }], fecha, `Manga · ${jornada}`, datos.info?.ultimaImportacion?.id ?? datos.importaciones[0]?.id ?? null, { cabanaId: datos.info?.cabanaId ?? 'el-reino', dispositivoId: datos.info?.dispositivoId ?? '' }));
      if (toro.trim()) await torosAlCatalogo(datos.toros, [toro], { cabanaId: datos.info?.cabanaId ?? 'el-reino', dispositivoId: datos.info?.dispositivoId ?? '' }, `Manga · ${jornada} · ${fmt(fecha)} · toro asignado a …${animal.eid.slice(-4) || animal.id.slice(-4)}`);
      await recargar();
      setEditando(false);
      setError('');
    } catch (err) {
      setError('No se guardó: ' + api.textoError(err));
    }
  };
  return (
    <div className={'toro-asignado-manga' + (asignado ? '' : ' sin')}>
      <span className="k">Toro asignado</span>
      {!editando ? (
        <>
          <span className="v">{asignado ? asignado.toro : 'Ninguno todavía'}{asignado?.semen ? <span className={'semen-tag ' + asignado.semen.toLowerCase()}>{asignado.semen}</span> : null}</span>
          {asignado && <span className="d">{asignado.origen}{asignado.fecha ? ` · ${fmt(asignado.fecha)}` : ''}</span>}
          {enUso && asignado && enUso !== asignado.toro && <span className="d rojo-txt">Hoy se usa otro: {enUso}</span>}
          <button type="button" className="boton chico" onClick={() => { setTxt(asignado?.toro ?? ''); setSem(asignado?.semen ?? ''); setEditando(true); }}>{asignado ? '✎ Cambiar' : '+ Asignar'}</button>
        </>
      ) : (
        <span className="fila" style={{ gap: 6, flex: '1 1 auto' }}>
          <input list="toros-asignar-manga" value={txt} autoFocus placeholder="Elige del catálogo o escribe" aria-label="Toro asignado"
            onChange={(e) => setTxt(e.currentTarget.value)} onKeyDown={(e) => { if (e.key === 'Enter' && txt.trim()) { e.preventDefault(); void guardar(txt.trim()); } }} />
          <datalist id="toros-asignar-manga">{opciones.map((o) => <option key={o} value={nombreToroLimpio(o)} label={o} />)}</datalist>
          <select value={sem} onChange={(e) => setSem(e.currentTarget.value as typeof sem)} aria-label="Tipo de semen">
            <option value="">Tipo de semen…</option>
            {TIPOS_SEMEN.map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
          <button type="button" className="boton chico primario" disabled={!txt.trim()} onClick={() => void guardar(txt.trim())}>Guardar</button>
          {asignado && <button type="button" className="boton chico" onClick={() => void guardar('')}>Quitar</button>}
          <button type="button" className="boton chico" onClick={() => setEditando(false)}>Cancelar</button>
        </span>
      )}
      {error && <span className="rojo-txt">{error}</span>}
    </div>
  );
}

/** Donante: ovocitos totales y viables de su última aspiración (y el promedio de todas). */
export function LineaAspiracion({ eventos, manga = [] }: { eventos: EventoRepro[]; manga?: EventoTrabajo[] }) {
  const asp = [
    // las de la manga ya vienen convertidas en eventos (id «manga-…», v0.9.17): no se repiten
    ...eventos.filter((e) => e.tipo === 'aspiracion' && e.fecha).map((e) => ({ fecha: e.fecha, datos: e.datos as Record<string, unknown> | null, empresa: [e.datos?.tecnico ? String(e.datos.tecnico) : '', e.empresa].filter(Boolean).join(' · ') })),
    ...manga.filter((e) => e.tipo === 'aspiracion' && e.fecha && !eventos.some((x) => x.id === 'manga-' + e.id)).map((e) => ({ fecha: e.fecha, datos: (e.datos ?? null) as Record<string, unknown> | null, empresa: String((e.datos as Record<string, unknown> | null)?.tecnico ?? '') })),
  ].sort((x, y) => y.fecha!.localeCompare(x.fecha!));
  if (!asp.length) return null;
  const u = asp[0];
  const n = (v: unknown) => (typeof v === 'number' ? v : Number(v ?? 0) || 0);
  const tot = asp.reduce((s, e) => s + n(e.datos?.viables), 0);
  return (
    <div className="bloque-cria aspiracion">
      <div className="linea"><span className="k">Última aspiración</span><span className="v ok">{fmt(u.fecha)} · {num(n(u.datos?.aspirados))} ovocitos totales · {num(n(u.datos?.viables))} viables{u.empresa ? ` · Aspiró: ${u.empresa}` : ''}</span></div>
      {asp.length > 1 && <div className="linea"><span className="k">Promedio</span><span className="v">{num(tot / asp.length, 1)} viables por aspiración ({num(asp.length)} aspiraciones)</span></div>}
    </div>
  );
}

/** Padre y madre con raza, método de concepción (FIV: donante y receptora) e hijos vivos y muertos. */
export function LineaGenealogia({ a, familia, porId, eventosMadre }: { a: Animal; familia: Familia; porId: Map<string, Animal>; eventosMadre: EventoRepro[] }) {
  const madre = familia.madreId.get(a.id) ? porId.get(familia.madreId.get(a.id)!) : undefined;
  const don = familia.donanteId.get(a.id) ? porId.get(familia.donanteId.get(a.id)!) : undefined;
  const met = metodoConcepcion(a, familia.donanteId.get(a.id), familia.madreId.get(a.id), eventosMadre.filter((e) => e.tipo === 'inseminacion' || e.tipo === 'transferencia'));
  const ident = (x: Animal) => `${registroDe(x) || '…' + partesChip(x)[1]} (${x.raza})`;
  const partes: string[] = [];
  if (a.padre) partes.push(`Padre ${a.padre}`);
  if (met === 'FIV' || (don && don.id !== madre?.id)) {
    partes.push(`Donante ${don ? ident(don) : a.donante}`);
    if (madre) partes.push(`Receptora ${ident(madre)}`);
  } else if (madre) partes.push(`Madre ${ident(madre)}`);
  else if (a.madre) partes.push(`Madre ${a.madre}`);
  if (met) partes.push(met === 'IA' ? 'por inseminación' : met === 'TE' ? 'por transferencia' : 'por FIV');
  const h = a.sexo === 'Hembra' ? contarHijos(a, familia, porId) : null;
  if (h && (h.vivos || h.muertos)) partes.push(`${num(h.vivos)} ${h.vivos === 1 ? 'hijo vivo' : 'hijos vivos'} · ${num(h.muertos)} ${h.muertos === 1 ? 'muerto' : 'muertos'}`);
  if (!partes.length) return null;
  return <div className="linea-genealogia" title="Genealogía">{partes.join(' · ')}</div>;
}
