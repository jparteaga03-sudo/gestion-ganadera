// CAMPAÑAS: trabajos de varios días (protocolos, vacunaciones, destete, apartes…). La campaña nueva elige sus animales
// con dos bloques que se combinan: por trabajos («solo los trabajados» o «solo los NO trabajados» en los trabajos que
// elijas; la sola asistencia no cuenta) y por datos del animal (cada columna con su lista de casillas, como en Excel,
// también «(En blanco)»). En la campaña: tropas de destino (existentes o nuevas), toro asignado antes de empezar, sus
// jornadas de manga y la asistencia de cada animal a cada jornada. Al terminarla, se confirman los cambios de tropa.
import { useEffect, useMemo, useState } from 'react';
import { nombreToroLimpio, pareceChip } from '../../datos/toros.ts';
import { TIPOS_SEMEN, conSemen, semenDe } from '../../../packages/reglas/src/toroAsignado.ts';
import type { ReactNode } from 'react';
import type { Campana, MiembroCampana, TrabajoElegible } from '../../../packages/reglas/src/campanas.ts';
import { TIPOS_CAMPANA, TIPOS_DE_TRABAJO, pasadaTrabajada, seleccionarPorTrabajos, tipoDeTrabajo, trabajosElegibles } from '../../../packages/reglas/src/campanas.ts';
import ListaMultiple from '../../componentes/ListaMultiple.tsx';
import type { AnimalCampos } from '../../../packages/reglas/src/campos.ts';
import { CAMPOS_ANIMAL } from '../../../packages/reglas/src/campos.ts';
import { fmt, toDate } from '../../../packages/reglas/src/texto.ts';
import type { Datos } from '../../App.tsx';
import * as api from '../../datos/api.ts';
import { cambiosParaGuardar, datosCampanaCambio, datosCampanaNueva, nuevoId } from '../../datos/convertir.ts';
import { excelLista, nombreArchivo } from '../../datos/exportarSanidad.ts';
import { conBaja } from '../../datos/identidad.ts';
import type { Animal } from '../../datos/tipos.ts';
import { num, ordenarConteo } from '../../util.ts';
import TablaDatos from '../../componentes/TablaDatos.tsx';
import type { ColumnaTabla } from '../../componentes/TablaDatos.tsx';
import { ChipAnimal, textoAnimal } from '../Identidad.tsx';
import { BotonExcel } from '../sanidad/comun.tsx';
import type { DiaPlan, VerManga } from '../../../packages/reglas/src/tipoTrabajo.ts';
import { nombreTrabajo, revisarTrabajos } from '../../../packages/reglas/src/tipoTrabajo.ts';
import { textoEtapa } from '../../../packages/reglas/src/protocolo.ts';
import { EditorPlan, VerEnManga } from './TipoTrabajo.tsx';
import { EditarPlanCampana } from './EditarPlan.tsx';
import { PanelProtocolo, ProtocolosDelExcel } from './Protocolo.tsx';
import { DialogoEliminar } from './Eliminar.tsx';

const equipoDe = (datos: Datos) => ({ cabanaId: datos.info?.cabanaId ?? 'el-reino', dispositivoId: datos.info?.dispositivoId ?? '' });

/** Columnas de datos del animal (todas las de la planilla), cada una con su filtro tipo Excel. */
export const columnasDatos = (): ColumnaTabla<Animal>[] => [
  { titulo: 'Animal', valor: (a) => textoAnimal(a), celda: (a) => <ChipAnimal a={a} /> },
  ...CAMPOS_ANIMAL.filter((d) => d.clave !== 'eid').map((d) => ({ titulo: d.titulo, valor: (a: Animal) => d.texto(a as unknown as AnimalCampos) })),
];

export function useTrabajos(datos: Datos): TrabajoElegible[] {
  return useMemo(() => trabajosElegibles({
    jornadas: datos.jornadas, pasadas: datos.pasadas, campanas: datos.campanas,
    repro: datos.eventos.map((e) => ({ animalId: e.animalId, programa: e.programa, tipo: e.tipo, resultado: e.resultado, fecha: e.fecha })),
    sanidad: datos.sanidad.map((e) => ({ animalId: e.animalId, trabajo: e.trabajo, fecha: e.fecha })),
    trabajos: datos.trabajos.map((e) => ({ animalId: e.animalId, trabajo: e.trabajo, tipo: e.tipo, valor: e.valor, texto: e.texto, fecha: e.fecha, pasadaId: e.pasadaId })),
  }), [datos.jornadas, datos.pasadas, datos.campanas, datos.eventos, datos.sanidad, datos.trabajos]);
}

/**
 * Los trabajos en listas desplegables, una por tipo (IATF, FIV, pesajes, sanitarios…; v0.9.22), y debajo los elegidos
 * (se quitan con ×). Se usa para elegir animales por participación y para lo que se ve en la manga.
 */
export function TrabajosPorTipo({ trabajos, elegidos, setElegidos }: { trabajos: TrabajoElegible[]; elegidos: string[]; setElegidos: (s: string[]) => void }) {
  const porTipo = useMemo(() => {
    const m = new Map<string, TrabajoElegible[]>();
    for (const t of trabajos) { const k = tipoDeTrabajo(t); m.set(k, [...(m.get(k) ?? []), t]); }
    return TIPOS_DE_TRABAJO.filter((k) => m.has(k)).map((k) => [k, m.get(k)!] as const);
  }, [trabajos]);
  const porClave = useMemo(() => new Map(trabajos.map((t) => [t.clave, t])), [trabajos]);
  return (
    <div className="trabajos-por-tipo">
      <div className="fd-botones">
        {porTipo.map(([k, ts]) => (
          <ListaMultiple key={k} titulo={k} sel={elegidos.filter((c) => ts.some((t) => t.clave === c))}
            setSel={(s) => setElegidos([...elegidos.filter((c) => !ts.some((t) => t.clave === c)), ...s])}
            opciones={ts.map((t) => ({ valor: t.clave, texto: t.nombre, detalle: `${t.modulo}${t.fecha ? ` · ${fmt(t.fecha)}` : ''} · ${num(t.trabajados.size)} trabajados` }))} />
        ))}
        {!porTipo.length && <span className="suave">Todavía no hay trabajos.</span>}
      </div>
      {elegidos.length > 0 && (
        <div className="lotes-elegir">
          {elegidos.map((c) => <button key={c} type="button" className="on" onClick={() => setElegidos(elegidos.filter((x) => x !== c))} title="Quitar">{porClave.get(c)?.nombre ?? c} ×</button>)}
        </div>
      )}
    </div>
  );
}

/** Elegir trabajos (en listas por tipo) y si se quieren los trabajados o los no trabajados. */
export function ElegirTrabajos({ trabajos, elegidos, setElegidos, modo, setModo }: {
  trabajos: TrabajoElegible[]; elegidos: Set<string>; setElegidos: (s: Set<string>) => void; modo: 'trabajados' | 'no'; setModo: (m: 'trabajados' | 'no') => void;
}) {
  return (
    <div className="elegir-trabajos">
      <div className="fila" style={{ gap: 8, alignItems: 'center' }}>
        <div className="lotes-elegir">
          <button type="button" className={modo === 'trabajados' ? 'on' : ''} onClick={() => setModo('trabajados')}>Solo los TRABAJADOS en lo elegido</button>
          <button type="button" className={modo === 'no' ? 'on' : ''} onClick={() => setModo('no')}>Solo los NO trabajados en lo elegido</button>
        </div>
        {elegidos.size > 0 && <button className="boton chico" onClick={() => setElegidos(new Set())}>Quitar los {num(elegidos.size)} elegidos</button>}
      </div>
      <TrabajosPorTipo trabajos={trabajos} elegidos={[...elegidos]} setElegidos={(l) => setElegidos(new Set(l))} />
      <span className="suave">«Trabajado» = se le aplicó algo ese día (vacuna, peso, servicio, calificación…). Si solo vino y no se trabajó, cuenta como NO trabajado.</span>
    </div>
  );
}

/** Campaña nueva: qué es, sus animales (por trabajos y por datos) y sus tropas de destino. */
export function NuevaCampana({ datos, creada, cancelar, cabecera }: { datos: Datos; creada: (id: string) => Promise<void>; cancelar: () => void; cabecera?: ReactNode }) {
  const [nombre, setNombre] = useState('');
  const [tipo, setTipo] = useState(TIPOS_CAMPANA[0]);
  const [desdeTxt, setDesdeTxt] = useState(fmt(datos.hoy));
  const [hastaTxt, setHastaTxt] = useState('');
  const [nota, setNota] = useState('');
  const [elegidos, setElegidos] = useState<Set<string>>(new Set());
  const [modo, setModo] = useState<'trabajados' | 'no'>('no');
  const [visibles, setVisibles] = useState<Animal[]>([]);
  const [tropas, setTropas] = useState<string[]>([]);
  const [tropaNueva, setTropaNueva] = useState('');
  const [error, setError] = useState('');
  const [guardando, setGuardando] = useState(false);
  const [dias, setDias] = useState<DiaPlan[]>([]);
  const [ver, setVer] = useState<VerManga>({ campos: [], trabajos: [] });
  const trabajos = useTrabajos(datos);
  const activos = useMemo(() => datos.animales.filter((a) => !conBaja(a)), [datos.animales]);
  const elegidosT = trabajos.filter((t) => elegidos.has(t.clave));
  const candidatos = useMemo(() => {
    const ids = new Set(seleccionarPorTrabajos(activos.map((a) => a.id), elegidosT, modo));
    return activos.filter((a) => ids.has(a.id));
  }, [activos, elegidosT.map((t) => t.clave).join('|'), modo]);
  const columnas = useMemo(columnasDatos, []);
  const lotes = useMemo(() => ordenarConteo(activos.reduce((m, a) => { const k = a.lote || 'Sin tropa'; m[k] = (m[k] ?? 0) + 1; return m; }, {} as Record<string, number>)), [activos]);
  const diasOrden = [...dias].sort((a, b) => a.fecha.localeCompare(b.fecha));
  const desde = diasOrden.length ? diasOrden[0].fecha : toDate(desdeTxt.trim());
  const hasta = diasOrden.length > 1 ? diasOrden[diasOrden.length - 1].fecha : hastaTxt.trim() ? toDate(hastaTxt.trim()) : null;
  const sugerido = `${tipo}${desde ? ' · ' + fmt(desde) : ''}`;

  const crear = async () => {
    if (!desde) { setError('Escribe la fecha de inicio como dd/mm/aaaa.'); return; }
    if (hastaTxt.trim() && !hasta) { setError('Escribe la fecha de fin como dd/mm/aaaa (o déjala vacía).'); return; }
    if (!visibles.length) { setError('La campaña no tiene animales: revisa los filtros.'); return; }
    const errDias = dias.flatMap((d) => revisarTrabajos(d.trabajos).filter((e) => e !== 'Elige al menos un trabajo.').map((e) => `${fmt(d.fecha)}: ${e}`));
    if (errDias.length) { setError(errDias.join(' ')); return; }
    const sel = [
      elegidosT.length ? `${modo === 'trabajados' ? 'Trabajados' : 'NO trabajados'} en: ${elegidosT.map((t) => t.nombre).join('; ')}` : 'Todos los activos',
      visibles.length < candidatos.length ? `filtrados por datos: ${num(visibles.length)} de ${num(candidatos.length)}` : '',
    ].filter(Boolean).join(' · ');
    const c: Campana = {
      id: nuevoId(), nombre: nombre.trim() || sugerido, tipo, desde, hasta, nota: nota.trim(), seleccion: sel, tropas, estado: 'abierta', cerradaEn: null,
      plan: diasOrden.length || ver.campos.length || ver.trabajos.length ? { dias: diasOrden, ver } : null,
    };
    setGuardando(true);
    try {
      await api.guardarCampana(datosCampanaNueva(c, visibles.map((a) => ({ animalId: a.id, tropaDestino: '', toro: '' })), equipoDe(datos)));
      await creada(c.id);
    } catch (err) {
      setError('No se creó la campaña: ' + api.textoError(err));
    } finally {
      setGuardando(false);
    }
  };

  return (
    <div className="pagina">
      <div className={'panel form-jornada' + (cabecera ? ' tipo-trabajo' : '')} style={{ padding: 18, gap: 14 }}>
        {cabecera}
        <h2 style={{ fontSize: 22 }}>1. Qué campaña es</h2>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))', gap: 12 }}>
          <label className="campo">Tipo
            <select value={tipo} onChange={(e) => setTipo(e.currentTarget.value)} aria-label="Tipo de campaña">{TIPOS_CAMPANA.map((t) => <option key={t} value={t}>{t}</option>)}</select>
          </label>
          <label className="campo" style={{ gridColumn: 'span 2' }}>Nombre
            <input type="text" value={nombre} onChange={(e) => setNombre(e.currentTarget.value)} placeholder={sugerido} aria-label="Nombre de la campaña" style={{ maxWidth: 'none' }} />
          </label>
          {!dias.length && <label className="campo">Desde
            <input type="text" value={desdeTxt} onChange={(e) => setDesdeTxt(e.currentTarget.value)} placeholder="dd/mm/aaaa" aria-label="Desde" style={{ fontFamily: 'var(--mono)' }} />
          </label>}
          {!dias.length && <label className="campo">Hasta (opcional)
            <input type="text" value={hastaTxt} onChange={(e) => setHastaTxt(e.currentTarget.value)} placeholder="dd/mm/aaaa" aria-label="Hasta" style={{ fontFamily: 'var(--mono)' }} />
          </label>}
          {dias.length > 0 && <span className="muted" style={{ alignSelf: 'end', fontSize: 14 }}>Del {fmt(desde)}{hasta ? ` al ${fmt(hasta)}` : ''} ({num(dias.length)} {dias.length === 1 ? 'fecha' : 'fechas'}).</span>}
          <label className="campo" style={{ gridColumn: '1 / -1' }}>Nota
            <input type="text" value={nota} onChange={(e) => setNota(e.currentTarget.value)} placeholder="Opcional" aria-label="Nota de la campaña" style={{ maxWidth: 'none' }} />
          </label>
        </div>

        <h2 style={{ fontSize: 22 }}>Fechas y qué se hace cada día</h2>
        <span className="muted" style={{ fontSize: 14 }}>Cada fecha con su detalle y sus trabajos (los mismos del catálogo, con lo que se registra o solo el check). En el calendario quedan como trabajos programados; la jornada de cada día se crea con un toque.</span>
        <EditorPlan datos={datos} dias={dias} setDias={setDias} tropas={tropas} />

        <h2 style={{ fontSize: 22 }}>2. Qué animales: por trabajos</h2>
        <ElegirTrabajos trabajos={trabajos} elegidos={elegidos} setElegidos={setElegidos} modo={modo} setModo={setModo} />

        <h2 style={{ fontSize: 22 }}>3. Qué animales: por datos</h2>
        <span className="muted" style={{ fontSize: 14 }}>
          {elegidosT.length ? `${num(candidatos.length)} activos ${modo === 'trabajados' ? 'trabajados' : 'NO trabajados'} en lo elegido.` : `${num(candidatos.length)} animales activos.`}
          {' '}Usa ▾ en cada columna para dejar solo los que quieras (como en Excel, también «(En blanco)»). La campaña se crea con los que quedan en la lista.
        </span>
        <TablaDatos filas={candidatos} clave={(a) => a.id} columnas={columnas} alto="420px" alFiltrar={setVisibles} />

        <h2 style={{ fontSize: 22 }}>4. Tropas de destino (opcional)</h2>
        <span className="muted" style={{ fontSize: 14 }}>Si en esta campaña se van a separar, elige las tropas que ya existen o crea nuevas. A cada animal se le asigna su tropa en la campaña o en la manga.</span>
        <div className="lotes-elegir">
          {lotes.map(([l]) => <button key={l} type="button" className={tropas.includes(l) ? 'on' : ''} onClick={() => setTropas((x) => (x.includes(l) ? x.filter((y) => y !== l) : [...x, l]))}>{l}</button>)}
          {tropas.filter((t) => !lotes.some(([l]) => l === t)).map((t) => <button key={t} type="button" className="on nueva" onClick={() => setTropas((x) => x.filter((y) => y !== t))}>{t} (nueva) ×</button>)}
        </div>
        <div className="fila" style={{ gap: 8 }}>
          <input type="text" value={tropaNueva} onChange={(e) => setTropaNueva(e.currentTarget.value.toUpperCase())} placeholder="Nombre de una tropa nueva" aria-label="Tropa nueva" style={{ maxWidth: 320 }}
            onKeyDown={(e) => { if (e.key === 'Enter' && tropaNueva.trim()) { setTropas((x) => [...new Set([...x, tropaNueva.trim()])]); setTropaNueva(''); } }} />
          <button className="boton chico" disabled={!tropaNueva.trim()} onClick={() => { setTropas((x) => [...new Set([...x, tropaNueva.trim()])]); setTropaNueva(''); }}>Agregar tropa</button>
        </div>

        <h2 style={{ fontSize: 22 }}>5. Qué más se ve en la manga</h2>
        <VerEnManga datos={datos} ver={ver} setVer={setVer} />

        {error && <div className="aviso error" onClick={() => setError('')}><span>{error}</span></div>}
        <div className="fila" style={{ gap: 8, alignItems: 'center' }}>
          <button className="boton oscuro" style={{ height: 46, fontSize: 16 }} disabled={guardando || !visibles.length} onClick={() => void crear()}>
            {guardando ? 'Creando…' : `Crear la campaña con ${num(visibles.length)} animales`}
          </button>
          <button className="boton" onClick={cancelar} disabled={guardando}>Cancelar</button>
        </div>
      </div>
    </div>
  );
}

/** Lista de campañas. */
export function ListaCampanas({ datos, abrir, nueva, creada, recargar }: { datos: Datos; abrir: (id: string) => void; nueva: () => void; creada: (id: string) => Promise<void>; recargar?: () => Promise<void> }) {
  const [eliminar, setEliminar] = useState<string | null>(null);
  const [aviso, setAviso] = useState('');
  const porIdA = useMemo(() => new Map(datos.animales.map((a) => [a.id, a])), [datos.animales]);
  // los que tienen baja no cuentan
  const n = (id: string) => datos.miembros.filter((m) => m.campanaId === id && !conBaja(porIdA.get(m.animalId))).length;
  const js = (id: string) => datos.jornadas.filter((j) => j.campanaId === id).length;
  return (
    <div className="pagina">
      <div className="fila" style={{ justifyContent: 'space-between', alignItems: 'baseline' }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          <h1>Campañas</h1>
          <span className="muted">Trabajos de varios días: protocolos, vacunaciones, destete, apartes… Cada una con sus animales y sus jornadas de manga.</span>
        </div>
        <button className="boton primario" onClick={nueva}>+ Nueva campaña o protocolo</button>
      </div>
      <ProtocolosDelExcel datos={datos} creada={creada} />
      {aviso && <div className="aviso ok" onClick={() => setAviso('')}><span>{aviso}</span></div>}
      {eliminar && <DialogoEliminar datos={datos} que={{ jornadas: [], campana: eliminar }} cerrar={() => setEliminar(null)} listo={async (t) => { setEliminar(null); await recargar?.(); setAviso(t); }} />}
      <div className="panel">
        <TablaDatos filas={datos.campanas} clave={(c) => c.id} vacio="Todavía no hay campañas." alFila={(c) => abrir(c.id)} columnas={[
          { titulo: 'Campaña', valor: (c) => c.nombre, celda: (c) => <strong>{c.nombre}</strong> },
          { titulo: 'Tipo', valor: (c) => c.tipo + (c.plan?.protocolo ? (c.plan.protocolo.deExcel ? ' (del Excel)' : '') : '') },
          { titulo: 'Desde', valor: (c) => c.desde ?? '', celda: (c) => fmt(c.desde) },
          { titulo: 'Hasta', valor: (c) => c.hasta ?? '', celda: (c) => fmt(c.hasta) },
          { titulo: 'Animales', num: true, valor: (c) => n(c.id) },
          { titulo: 'Jornadas', num: true, valor: (c) => js(c.id) },
          { titulo: 'Estado', valor: (c) => (c.estado === 'abierta' ? 'En curso' : 'Terminada') },
          ...(recargar ? [{ titulo: '', sinFiltro: true, valor: () => '', celda: (c: Campana) => <button className="boton chico eliminar" onClick={(e) => { e.stopPropagation(); setEliminar(c.id); }} title="Eliminar esta campaña y sus jornadas">Eliminar</button> }] : []),
        ]} />
        <span className="suave">Toca una campaña para ver sus animales, asignar tropas y toros, y crear sus jornadas.</span>
      </div>
    </div>
  );
}

/** Una campaña: sus animales con tropa de destino y toro, sus jornadas y la asistencia de cada animal. */
export function DetalleCampana({ datos, campana: c, recargar, nuevaJornada, abrirJornada, abrirDia, volver }: {
  datos: Datos; campana: Campana; recargar: () => Promise<void>; nuevaJornada: (dia?: DiaPlan) => void; abrirJornada: (id: string) => void; abrirDia: (d: DiaPlan) => void; volver: () => void;
}) {
  const [visibles, setVisibles] = useState<(MiembroCampana & { a: Animal })[]>([]);
  const [tropa, setTropa] = useState('');
  const [toro, setToro] = useState('');
  const [semen, setSemen] = useState<'' | 'Convencional' | 'Sexado'>('');
  const [tropaNueva, setTropaNueva] = useState('');
  const [aviso, setAviso] = useState<{ ok: boolean; t: string } | null>(null);
  const [editando, setEditando] = useState(false);
  const [eliminando, setEliminando] = useState(false);
  const porId = useMemo(() => new Map(datos.animales.map((a) => [a.id, a])), [datos.animales]);
  const miembros = useMemo(() => datos.miembros.filter((m) => m.campanaId === c.id).map((m) => ({ ...m, a: porId.get(m.animalId)! })).filter((m) => m.a), [datos.miembros, c.id, porId]);
  const jornadas = useMemo(() => datos.jornadas.filter((j) => j.campanaId === c.id).sort((x, y) => x.fecha.localeCompare(y.fecha)), [datos.jornadas, c.id]);
  const pasadasDe = useMemo(() => {
    const m = new Map<string, Map<string, boolean>>();
    for (const j of jornadas) {
      const x = new Map<string, boolean>();
      for (const p of datos.pasadas.filter((p) => p.jornadaId === j.id)) x.set(p.animalId, pasadaTrabajada(p, j));
      m.set(j.id, x);
    }
    return m;
  }, [jornadas, datos.pasadas]);
  const opcionesToro = useMemo(() => datos.toros.filter((t) => !t.quitado && !pareceChip(t.nombre)).map((t) => `${t.nombre} (${t.rgd ? 'RGD ' + t.rgd : 'sin RGD'})`).sort(), [datos.toros]);
  const porTropa = ordenarConteo(miembros.filter((x) => !conBaja(x.a)).reduce((m, x) => { const k = x.tropaDestino || 'Sin asignar'; m[k] = (m[k] ?? 0) + 1; return m; }, {} as Record<string, number>));
  const porToro = ordenarConteo(miembros.filter((x) => !conBaja(x.a)).reduce((m, x) => { const k = x.toro ? conSemen(x.toro, semenDe(x.semen, x.toro)) : 'Sin asignar'; m[k] = (m[k] ?? 0) + 1; return m; }, {} as Record<string, number>));

  const guardar = async (cambios: Parameters<typeof datosCampanaCambio>[1], asign: { id: string; tropaDestino?: string; toro?: string; semen?: string }[] = [], ok = 'Guardado.') => {
    try {
      await api.guardarCampana(datosCampanaCambio(c.id, cambios, asign));
      await recargar();
      setAviso({ ok: true, t: ok });
    } catch (err) {
      setAviso({ ok: false, t: 'No se guardó: ' + api.textoError(err) });
    }
  };
  const terminar = async () => {
    const mover = miembros.filter((m) => m.tropaDestino && m.tropaDestino !== m.a.lote && !conBaja(m.a));
    if (mover.length) {
      if (!window.confirm(`Al terminar, ${num(mover.length)} animales cambian de tropa según lo asignado (${ordenarConteo(mover.reduce((m, x) => { m[x.tropaDestino] = (m[x.tropaDestino] ?? 0) + 1; return m; }, {} as Record<string, number>)).map(([k, n]) => `${k}: ${num(n)}`).join(', ')}). ¿Confirmas los cambios de tropa?`)) return;
      try {
        await api.guardarCambios(cambiosParaGuardar(new Map(mover.map((m) => [m.a.id, m.a])), new Map(mover.map((m) => [m.a.id, { lote: m.tropaDestino }])), [], new Set(), datos.hoy, equipoDe(datos)));
      } catch (err) {
        setAviso({ ok: false, t: 'No se cambiaron las tropas: ' + api.textoError(err) });
        return;
      }
    } else if (!window.confirm(`¿Terminar «${c.nombre}»? Se puede volver a abrir.`)) return;
    await guardar({ estado: 'cerrada', cerradaEn: new Date().toISOString().slice(0, 19), hasta: c.hasta ?? datos.hoy }, [], mover.length ? `Campaña terminada: ${num(mover.length)} animales cambiaron de tropa.` : 'Campaña terminada.');
  };

  const marca = (jid: string, aid: string) => { const x = pasadasDe.get(jid)?.get(aid); return x === undefined ? '' : x ? '✓' : '·'; };
  const columnas: ColumnaTabla<MiembroCampana & { a: Animal }>[] = [
    { titulo: 'Animal', valor: (m) => textoAnimal(m.a), celda: (m) => <ChipAnimal a={m.a} /> },
    { titulo: 'Tropa actual', valor: (m) => m.a.lote },
    { titulo: 'Categoría', valor: (m) => m.a.categoria },
    { titulo: 'Raza', valor: (m) => m.a.raza },
    { titulo: 'Estado reproductivo', valor: (m) => m.a.estadoRepro },
    { titulo: 'Tropa de destino', valor: (m) => m.tropaDestino, clase: (m) => (m.tropaDestino && m.tropaDestino !== m.a.lote ? 'resultado ok' : '') },
    { titulo: 'Toro asignado', valor: (m) => m.toro },
    { titulo: 'Tipo de semen', valor: (m) => (m.toro ? semenDe(m.semen, m.toro) : '') },
    ...jornadas.map((j) => ({ titulo: fmt(j.fecha) + ' · ' + (j.actividades.protocolo ? textoEtapa(j.actividades.protocolo) : j.tipo), valor: (m: MiembroCampana & { a: Animal }) => marca(j.id, m.animalId), clase: (m: MiembroCampana & { a: Animal }) => (marca(j.id, m.animalId) === '✓' ? 'resultado ok' : marca(j.id, m.animalId) === '·' ? 'resultado falta' : '') })),
  ];
  if (editando) {
    return (
      <div className="pagina" style={{ gap: 12 }}>
        <EditarPlanCampana datos={datos} campana={c} cancelar={() => setEditando(false)} listo={async (t) => { await recargar(); setEditando(false); setAviso({ ok: true, t }); }} />
      </div>
    );
  }
  return (
    <div className="pagina" style={{ gap: 12 }}>
      <div className="fila" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
          <h1 style={{ margin: 0 }}>{c.nombre}</h1>
          <span className="muted">{c.tipo} · {fmt(c.desde)}{c.hasta ? ` al ${fmt(c.hasta)}` : ''} · {c.estado === 'abierta' ? 'En curso' : 'Terminada'}{c.seleccion ? ` · ${c.seleccion}` : ''}</span>
        </div>
        <div className="fila" style={{ gap: 8 }}>
          <BotonExcel texto="Descargar Excel" armar={() => ({
            nombre: nombreArchivo(c.nombre, datos.hoy),
            datos: excelLista([{ nombre: 'Animales', titulos: ['Tropa de destino', 'Toro asignado', 'Tipo de semen', ...jornadas.map((j) => `${fmt(j.fecha)} ${j.tipo}`)], filas: miembros.map((m) => ({ a: m.a, resto: [m.tropaDestino, m.toro, m.toro ? semenDe(m.semen, m.toro) : '', ...jornadas.map((j) => marca(j.id, m.animalId) === '✓' ? 'Trabajado' : marca(j.id, m.animalId) === '·' ? 'Vino sin trabajarse' : 'No vino')] })) }]),
          })} />
          {c.estado === 'abierta' && <button className="boton chico primario" onClick={() => nuevaJornada()}>+ Jornada de esta campaña</button>}
          <button className="boton chico" onClick={() => { setAviso(null); setEditando(true); }}>Editar el plan</button>
          {c.estado === 'abierta'
            ? <button className="boton chico" onClick={() => void terminar()}>Terminar la campaña</button>
            : <button className="boton chico" onClick={() => void guardar({ estado: 'abierta', cerradaEn: null }, [], 'Campaña abierta otra vez.')}>Volver a abrir</button>}
          <button className="boton chico eliminar" onClick={() => setEliminando(true)}>Eliminar la campaña</button>
          <button className="boton chico" onClick={volver}>Volver</button>
        </div>
      </div>
      {aviso && <div className={'aviso ' + (aviso.ok ? 'ok' : 'error')} onClick={() => setAviso(null)}><span>{aviso.t}</span></div>}
      {eliminando && <DialogoEliminar datos={datos} que={{ jornadas: [], campana: c.id }} cerrar={() => setEliminando(false)} listo={async () => { setEliminando(false); volver(); await recargar(); }} />}

      <div className="rejilla">
        <div className="tarjeta dato"><span className="etiqueta">Animales</span><span className="valor">{num(miembros.filter((m) => !conBaja(m.a)).length)}</span><span className="detalle">{miembros.some((m) => conBaja(m.a)) ? `sin contar ${num(miembros.filter((m) => conBaja(m.a)).length)} con baja (en rojo)` : 'ninguno con baja'}</span></div>
        <div className="tarjeta dato"><span className="etiqueta">Jornadas</span><span className="valor">{num(jornadas.length)}</span><span className="detalle">{jornadas.map((j) => `${fmt(j.fecha)} ${j.tipo}`).join(' · ') || 'todavía ninguna'}</span></div>
        <div className="tarjeta dato"><span className="etiqueta">Por tropa de destino</span><span className="detalle" style={{ fontSize: 14 }}>{porTropa.map(([k, n]) => `${k}: ${num(n)}`).join(' · ')}</span></div>
        <div className="tarjeta dato"><span className="etiqueta">Por toro asignado</span><span className="detalle" style={{ fontSize: 14 }}>{porToro.map(([k, n]) => `${k}: ${num(n)}`).join(' · ')}</span></div>
      </div>

      {c.plan?.protocolo && <TipoDelProtocolo campana={c} guardar={guardar} />}
      {c.plan?.protocolo && <PanelProtocolo datos={datos} campana={c} abrir={abrirDia} recargar={recargar} />}

      {(c.plan?.dias.length ?? 0) > 0 && !c.plan?.protocolo && (
        <div className="panel plan-campana">
          <span className="etiqueta-seccion">Plan: qué se hace cada fecha</span>
          {c.plan!.dias.map((d) => {
            const hecha = jornadas.find((j) => j.fecha === d.fecha);
            return (
              <div key={d.fecha} className={'dia' + (hecha ? ' hecha' : d.fecha < datos.hoy ? ' atrasada' : '')}>
                <span className="f">{fmt(d.fecha)}</span>
                <span className="t"><strong>{d.detalle || 'Sin detalle'}</strong><span className="muted">{d.trabajos.map(nombreTrabajo).join(' · ') || 'solo asistencia'}</span></span>
                {hecha
                  ? <button className="boton chico" onClick={() => abrirJornada(hecha.id)}>Abrir la jornada{hecha.estado === 'abierta' ? ' (en curso)' : ''}</button>
                  : c.estado === 'abierta' && <button className="boton chico primario" onClick={() => nuevaJornada(d)}>Crear la jornada de este día</button>}
              </div>
            );
          })}
        </div>
      )}

      {jornadas.length > 0 && (
        <div className="panel">
          <span className="etiqueta-seccion">Jornadas de la campaña</span>
          <div className="lotes-elegir">{jornadas.map((j) => <button key={j.id} onClick={() => abrirJornada(j.id)}>{fmt(j.fecha)} · {j.nombre} {j.estado === 'abierta' ? '(en curso)' : ''}</button>)}</div>
        </div>
      )}

      <div className="panel" style={{ gap: 10 }}>
        <span className="etiqueta-seccion">Asignar a los {num(visibles.length)} animales que se ven en la lista (filtra con ▾)</span>
        <div className="fila" style={{ gap: 8, alignItems: 'center' }}>
          <select value={tropa} onChange={(e) => setTropa(e.currentTarget.value)} aria-label="Tropa de destino">
            <option value="">Tropa de destino…</option>
            {c.tropas.map((t) => <option key={t} value={t}>{t}</option>)}
          </select>
          <button className="boton chico" disabled={!tropa || !visibles.length} onClick={() => void guardar({}, visibles.map((m) => ({ id: m.id, tropaDestino: tropa })), `Tropa «${tropa}» asignada a ${num(visibles.length)} animales.`)}>Asignar tropa</button>
          <input type="text" value={tropaNueva} onChange={(e) => setTropaNueva(e.currentTarget.value.toUpperCase())} placeholder="o crea una tropa nueva" aria-label="Tropa nueva" style={{ maxWidth: 220 }} />
          <button className="boton chico" disabled={!tropaNueva.trim()} onClick={() => { const t = tropaNueva.trim(); setTropaNueva(''); setTropa(t); void guardar({ tropas: [...new Set([...c.tropas, t])] }, [], `Tropa «${t}» creada para esta campaña.`); }}>Crear tropa</button>
        </div>
        <div className="fila" style={{ gap: 8, alignItems: 'center' }}>
          <input list="toros-campana" value={toro} onChange={(e) => setToro(e.currentTarget.value)} placeholder="Toro o semen (del catálogo o escrito)" aria-label="Toro a asignar" style={{ maxWidth: 360 }} />
          <datalist id="toros-campana">{opcionesToro.map((t) => <option key={t} value={nombreToroLimpio(t)} label={t} />)}</datalist>
          <select value={semen} onChange={(e) => setSemen(e.currentTarget.value as typeof semen)} aria-label="Tipo de semen" title="Tipo de semen">
            <option value="">Tipo de semen…</option>
            {TIPOS_SEMEN.map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
          <button className="boton chico" disabled={!toro.trim() || pareceChip(toro) || !visibles.length} title={pareceChip(toro) ? 'Eso parece un chip, no un toro' : undefined} onClick={() => void guardar({}, visibles.map((m) => ({ id: m.id, toro: toro.trim(), semen })), `Toro asignado a ${num(visibles.length)} animales${semen ? ` (semen ${semen.toLowerCase()})` : ''}.`)}>Asignar toro</button>
          <button className="boton chico" disabled={!visibles.length} onClick={() => void guardar({}, visibles.map((m) => ({ id: m.id, toro: '', semen: '' })), 'Toro quitado.')}>Quitar toro</button>
        </div>
        <span className="suave">Para separar por toro antes de empezar: filtra por «Toro asignado» (▾) y baja el Excel de ese grupo; en la manga, el toro de cada vaca ya aparece escrito.</span>
        <TablaDatos filas={miembros} clave={(m) => m.id} columnas={columnas} alFiltrar={setVisibles} alto="520px" animal={(m) => m.a} />
        <span className="suave">✓ = trabajado ese día · «·» = vino sin trabajarse · Vacío = no vino.</span>
      </div>
    </div>
  );
}

/**
 * 23/11/2026 (punto 8): cómo aparece el protocolo en REPRODUCCIÓN (IATF o FIV, y con qué nombre). Sirve para corregir un
 * protocolo que se guardó con otro tipo o con el nombre mal escrito («FIN N°11»). El nombre de un protocolo del Excel no
 * se cambia (sus datos del Excel tienen ese nombre).
 */
function TipoDelProtocolo({ campana: c, guardar }: { campana: Campana; guardar: (cambios: Parameters<typeof datosCampanaCambio>[1], asign?: [], ok?: string) => Promise<void> }) {
  const pr = c.plan!.protocolo!;
  const [abierto, setAbierto] = useState(false);
  const [tipo, setTipo] = useState<'IATF' | 'FIV'>(pr.tipo);
  const [nombre, setNombre] = useState(pr.programa);
  useEffect(() => { setTipo(pr.tipo); setNombre(pr.programa); }, [pr.tipo, pr.programa]);
  const distinto = !pr.deExcel && pr.programa.trim() !== c.nombre.trim();
  const sirve = c.plan!.dias.some((d) => d.prot?.tipo === (tipo === 'FIV' ? 'transferencia' : 'inseminacion'));
  const otroServicio = c.plan!.dias.some((d) => d.prot?.tipo === (tipo === 'FIV' ? 'inseminacion' : 'transferencia'));
  const ok = async () => {
    const n = nombre.trim();
    if (!n) return;
    const cambiaNombre = n !== pr.programa;
    if (cambiaNombre && !window.confirm(`El trabajo pasa a llamarse «${n}» en REPRODUCCIÓN (lo trabajado en la manga lo sigue). ¿Confirmas?`)) return;
    await guardar({ plan: { ...c.plan!, protocolo: { ...pr, tipo, programa: n } }, ...(c.tipo.startsWith('Protocolo') ? { tipo: `Protocolo ${tipo}` } : {}) }, [],
      `Listo: en REPRODUCCIÓN aparece como ${tipo} «${n}».`);
    setAbierto(false);
  };
  return (
    <div className="tarjeta" style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
      <div className="fila" style={{ gap: 10, alignItems: 'center', justifyContent: 'space-between' }}>
        <span>En REPRODUCCIÓN aparece en <strong>{pr.tipo}</strong> como <strong>«{pr.programa}»</strong>
          {distinto && <span className="resultado falta"> (distinto del nombre de la campaña)</span>}</span>
        {!abierto && <button className="boton chico" onClick={() => setAbierto(true)}>Cambiar el tipo o el nombre</button>}
      </div>
      {abierto && (
        <div className="fila" style={{ gap: 10, alignItems: 'flex-end', flexWrap: 'wrap' }}>
          <label className="campo">Tipo de protocolo
            <select value={tipo} onChange={(e) => setTipo(e.currentTarget.value as 'IATF' | 'FIV')} aria-label="Tipo de protocolo">
              <option value="IATF">IATF (inseminación)</option>
              <option value="FIV">FIV (transferencia de embriones)</option>
            </select>
          </label>
          <label className="campo" style={{ flex: 1, minWidth: 260 }}>Nombre del trabajo en REPRODUCCIÓN
            <input value={nombre} disabled={pr.deExcel} onChange={(e) => setNombre(e.currentTarget.value)} aria-label="Nombre del trabajo" />
          </label>
          {distinto && <button className="boton chico" onClick={() => setNombre(c.nombre)}>Usar el nombre de la campaña</button>}
          <button className="boton chico primario" disabled={!nombre.trim() || (tipo === pr.tipo && nombre.trim() === pr.programa)} onClick={() => void ok()}>Guardar</button>
          <button className="boton chico" onClick={() => { setAbierto(false); setTipo(pr.tipo); setNombre(pr.programa); }}>Cancelar</button>
          {pr.deExcel && <span className="suave">Sigue un protocolo del Excel: el nombre queda como en el Excel.</span>}
          {otroServicio && !sirve && <span className="resultado falta">El día del servicio del plan es {tipo === 'FIV' ? 'una inseminación' : 'una transferencia'}: cámbialo con «Editar el plan».</span>}
        </div>
      )}
    </div>
  );
}
