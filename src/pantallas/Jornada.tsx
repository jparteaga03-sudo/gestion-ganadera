// JORNADA DE TRABAJO: la subnavegación del lienzo (Manga · + Nueva jornada · Avance · Jornadas · Campañas), la lista de
// jornadas, el TIPO DE TRABAJO (jornada, campaña o trabajo ya programado, con uno o más trabajos del catálogo: ver
// jornada/TipoTrabajo.tsx) y la manga. Al terminar una jornada que divide tropas, se confirman los cambios de tropa.
import { useEffect, useMemo, useRef, useState } from 'react';
import type { Jornada } from '../../packages/reglas/src/jornada.ts';
import { cambiosReproDeJornada, pasadasQueSonDelDia, resumirJornada } from '../../packages/reglas/src/jornada.ts';
import { nombreTrabajo, trabajosDe } from '../../packages/reglas/src/tipoTrabajo.ts';
import { diasEntre, fmt, sumarDias, toDate } from '../../packages/reglas/src/texto.ts';
import type { Datos, Pantalla } from '../App.tsx';
import * as api from '../datos/api.ts';
import { cambiosParaGuardar, datosCampanaAnimales, datosJornadaCambio, datosJornadaNueva, datosPasada, nuevoId } from '../datos/convertir.ts';
import { ajenasDelProtocolo } from '../../packages/reglas/src/protocolo.ts';
import { conBaja } from '../datos/identidad.ts';
import { num, ordenarConteo } from '../util.ts';
import TablaDatos from '../componentes/TablaDatos.tsx';
import Avance from './jornada/Avance.tsx';
import Manga from './jornada/Manga.tsx';
import { DetalleCampana, ListaCampanas } from './jornada/Campanas.tsx';
import type { InicialJornada } from './jornada/TipoTrabajo.tsx';
import { NuevoTrabajo } from './jornada/TipoTrabajo.tsx';
import { EditarTrabajosJornada } from './jornada/EditarPlan.tsx';
import { abrirDia, fueraDelPrograma, situacionDelPrograma } from './jornada/Protocolo.tsx';
import { alertasMangaLeidas, recargarAlertasManga, useAlertasManga } from './jornada/AlertasManga.tsx';
import { AVISO_IMPLANTE } from '../../packages/reglas/src/protocolo.ts';
import type { QueEliminar } from './jornada/Eliminar.tsx';
import { DialogoEliminar } from './jornada/Eliminar.tsx';

interface Props {
  datos: Datos;
  ir: (p: Pantalla, alerta?: string) => void;
  recargar: () => Promise<void>;
  /** Lectura liviana después de cada pasada (solo pasadas y lo que dejan). */
  recargarManga?: (op?: { sanidad?: boolean }) => Promise<void>;
}

type Vista = 'lista' | 'nueva' | 'manga' | 'avance' | 'campanas' | 'campana' | 'nuevaCampana' | 'editar';

export default function JornadaPantalla({ datos, ir, recargar, recargarManga, vistaInicial = '' }: Props & { /** Desde INICIO: «manga», «nueva» o «lista» (jornadas y campañas). */ vistaInicial?: string }) {
  const hoy = datos.hoy;
  const jornadas = datos.jornadas;
  const abiertas = useMemo(() => jornadas.filter((x) => x.estado === 'abierta').sort((x, y) => y.fecha.localeCompare(x.fecha) || x.nombre.localeCompare(y.nombre)), [jornadas]);
  const cerradas = useMemo(() => jornadas.filter((x) => x.estado === 'cerrada').sort((x, y) => y.fecha.localeCompare(x.fecha)), [jornadas]);
  const [vista, setVista] = useState<Vista>(vistaInicial === 'lista' || vistaInicial === 'campanas' || vistaInicial === 'nueva' ? vistaInicial : abiertas.length ? 'manga' : 'lista');
  const [activaId, setActivaId] = useState<string | null>(abiertas[0]?.id ?? null);
  const [aviso, setAviso] = useState<{ ok: boolean; t: string } | null>(null);
  const [campanaId, setCampanaId] = useState<string | null>(null);
  const [inicial, setInicial] = useState<InicialJornada | null>(null);
  const [eliminar, setEliminar] = useState<QueEliminar | null>(null);
  const equipo = { cabanaId: datos.info?.cabanaId ?? 'el-reino', dispositivoId: datos.info?.dispositivoId ?? '' };
  const resumenDe = useMemo(() => new Map(jornadas.map((j) => [j.id, resumirJornada(j, datos.pasadas, datos.animales)])), [jornadas, datos.pasadas, datos.animales]);
  const activa = jornadas.find((x) => x.id === activaId) ?? abiertas[0] ?? null;
  // v0.9.15: arreglo de una sola vez. En la 0.9.13/14 una jornada que pasaba a ser un día del protocolo conservaba su
  // fecha vieja (ej. 20/10) aunque su nombre dijera la de hoy (27/10): lo de hoy quedaba con otra fecha. Se pone la
  // fecha del nombre (queda en la auditoría).
  const reparadas = useRef(false);
  useEffect(() => {
    if (reparadas.current) return;
    reparadas.current = true;
    const mal = jornadas.filter((x) => {
      if (!x.actividades.protocolo) return false;
      const m = / · (\d{2}\/\d{2}\/\d{4})$/.exec(x.nombre);
      const f = m ? toDate(m[1]) : null;
      return !!f && f !== x.fecha && f <= hoy;
    });
    if (!mal.length) return;
    void (async () => {
      try {
        for (const x of mal) await api.guardarJornada(datosJornadaCambio(x.id, { fecha: toDate(/ · (\d{2}\/\d{2}\/\d{4})$/.exec(x.nombre)![1])! }));
        await recargar();
        setAviso({ ok: true, t: `Se corrigió la fecha de ${num(mal.length)} ${mal.length === 1 ? 'jornada' : 'jornadas'} del protocolo (${mal.map((x) => x.nombre).join('; ')}): tenían la fecha de otro día.` });
      } catch (err) {
        setAviso({ ok: false, t: 'No se pudo corregir la fecha de una jornada: ' + api.textoError(err) });
      }
    })();
  }, [jornadas]);

  // v0.9.24: las pasadas que quedaron «No es de este día» por error (vacas que entraron al protocolo fuera de la lista en
  // su Día 0) se corrigen solas en todas las jornadas, no solo al volver a leer cada vaca.
  const pasadasReparadas = useRef(false);
  useEffect(() => {
    if (pasadasReparadas.current || !datos.pasadas.length) return;
    const malas = pasadasQueSonDelDia(jornadas, datos.pasadas, datos.animales);
    pasadasReparadas.current = true;
    if (!malas.length) return;
    void (async () => {
      try {
        const porJ = new Map(jornadas.map((x) => [x.id, x]));
        for (const p of malas) await api.guardarPasada(datosPasada(porJ.get(p.jornadaId)!, p, equipo));
        await recargar();
        const enJ = [...new Set(malas.map((p) => porJ.get(p.jornadaId)!.nombre))];
        setAviso({ ok: true, t: `Se corrigieron ${num(malas.length)} ${malas.length === 1 ? 'pasada que había quedado' : 'pasadas que habían quedado'} «No es de este día» y sí eran de la lista (${enJ.join('; ')}): ahora cuentan como trabajadas.` });
      } catch (err) {
        setAviso({ ok: false, t: 'No se pudieron corregir las pasadas «No es de este día»: ' + api.textoError(err) });
      }
    })();
  }, [jornadas, datos.pasadas, datos.animales]);

  // v0.9.24: una vaca que entró a un protocolo en su Día 0 viniendo de otra tropa («fuera de la lista del día») pasa a ser
  // de la campaña de verdad (con todo lo de las demás: asignar toro o tropa, listas, Avance). Corre siempre que aparezca
  // una nueva; si falla, no se reintenta en esta sesión.
  const sumando = useRef(false);
  const fallidas = useRef(new Set<string>());
  useEffect(() => {
    if (sumando.current) return;
    const tareas: { c: (typeof datos.campanas)[number]; nuevas: string[] }[] = [];
    for (const c of datos.campanas) {
      if (c.estado !== 'abierta' || !c.plan?.protocolo || fallidas.current.has(c.id)) continue;
      const suyos = datos.miembros.filter((m) => m.campanaId === c.id);
      const nuevas = ajenasDelProtocolo(c, suyos.map((m) => m.animalId), situacionDelPrograma(datos, c.plan.protocolo.programa));
      if (nuevas.length) tareas.push({ c, nuevas });
    }
    if (!tareas.length) return;
    sumando.current = true;
    void (async () => {
      const textos: string[] = [];
      try {
        for (const { c, nuevas } of tareas) {
          const suyos = datos.miembros.filter((m) => m.campanaId === c.id).map((m) => ({ animalId: m.animalId, tropaDestino: m.tropaDestino, toro: m.toro, semen: m.semen ?? '' }));
          try {
            await api.guardarCampana(datosCampanaAnimales(c.id, {}, [...suyos, ...nuevas.map((a) => ({ animalId: a, tropaDestino: '', toro: '' }))], equipo));
            textos.push(`${num(nuevas.length)} en «${c.nombre}»`);
          } catch (err) {
            fallidas.current.add(c.id);
            setAviso({ ok: false, t: `No se pudieron sumar a «${c.nombre}» las vacas que entraron en su Día 0 desde otra tropa: ${api.textoError(err)}` });
          }
        }
        if (textos.length) {
          await recargar();
          setAviso({ ok: true, t: `Se sumaron a la campaña las vacas que entraron a su protocolo desde otra tropa (en el Día 0) o desde otro protocolo («Trabajar de todos modos»): ${textos.join('; ')}.` });
        }
      } finally {
        sumando.current = false;
      }
    })();
  }, [datos.campanas, datos.miembros, datos.eventos]);

  // 17/11/2026: la vaca que faltó a un día del protocolo (no el del servicio) salió de él con el implante de progesterona
  // puesto: le queda un aviso para la próxima vez que pase por la manga, hasta «Visto». Si después volvió al protocolo o se
  // pasó a otro (que se lo retira), el aviso que todavía no se vio se quita solo.
  const alertasM = useAlertasManga();
  const implantes = useRef(false);
  const implantesFallo = useRef(false);
  useEffect(() => {
    if (implantes.current || implantesFallo.current || !alertasMangaLeidas() || !datos.eventos.length) return;
    const porId = new Map(datos.animales.map((a) => [a.id, a]));
    const limite = sumarDias(datos.hoy, -45);
    const nuevas: { animal: string; texto: string; jornada: string }[] = [];
    const vigentes = new Set<string>();
    const revisados = new Set<string>();
    for (const c of datos.campanas) {
      const prot = c.plan?.protocolo;
      if (!prot || revisados.has(prot.programa) || !datos.eventos.some((e) => e.programa === prot.programa)) continue;
      revisados.add(prot.programa);
      const sit = situacionDelPrograma(datos, prot.programa);
      for (const f of fueraDelPrograma(datos, prot.programa, sit).values()) {
        if (f.motivo !== 'noAsistio' || f.servicio) continue;
        vigentes.add(`${f.animal}|${prot.programa}`);
        if (c.estado !== 'abierta' || f.fecha < limite) continue;
        const a = porId.get(f.animal);
        if (!a || conBaja(a)) continue;
        const pref = `${AVISO_IMPLANTE} · ${prot.programa}:`;
        if (alertasM.some((x) => x.animalId === f.animal && x.texto.startsWith(pref))) continue;
        const d0 = sit.get(f.animal)?.fecha;
        nuevas.push({ animal: f.animal, jornada: c.nombre, texto: `${pref} tiene el implante de progesterona del Día 0${d0 ? ` (${fmt(d0)})` : ''} y no vino al ${f.etapa} (${fmt(f.fecha)}). Salió del protocolo: hay que retirarle el implante.` });
      }
    }
    const quitar = alertasM.filter((x) => {
      if (x.vista || !x.texto.startsWith(AVISO_IMPLANTE + ' · ')) return false;
      const resto = x.texto.slice(AVISO_IMPLANTE.length + 3);
      const prog = resto.slice(0, resto.indexOf(': '));
      return revisados.has(prog) && !vigentes.has(`${x.animalId}|${prog}`);
    });
    if (!nuevas.length && !quitar.length) return;
    implantes.current = true;
    void (async () => {
      try {
        for (const n of nuevas) await api.guardarAlertaManga({ nueva: { id: nuevoId(), animalId: n.animal, texto: n.texto, fecha: datos.hoy, jornada: n.jornada, pasadaId: '', ...equipo } });
        for (const x of quitar) await api.guardarAlertaManga({ quitar: x.id });
        await recargarAlertasManga();
        if (nuevas.length) setAviso({ ok: true, t: `${num(nuevas.length)} ${nuevas.length === 1 ? 'vaca salió' : 'vacas salieron'} de su protocolo por no venir a un día después del Día 0: ${nuevas.length === 1 ? 'le queda' : 'les queda'} el aviso «${AVISO_IMPLANTE}» para la próxima vez que pasen por la manga.` });
      } catch (err) {
        implantesFallo.current = true;
        setAviso({ ok: false, t: 'No se pudieron dejar los avisos de retirar el implante: ' + api.textoError(err) });
      } finally {
        implantes.current = false;
      }
    })();
  }, [datos.campanas, datos.eventos, datos.animales, alertasM]);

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

  const cerrar = async (x: Jornada): Promise<boolean> => {
    // DIVIDIR TROPAS (jornada suelta; en una campaña se confirma al terminar la campaña): los que pasaron cambian de tropa
    const porId = new Map(datos.animales.map((a) => [a.id, a]));
    const ultima = new Map<string, string>();
    for (const p of [...datos.pasadas].filter((p) => p.jornadaId === x.id).sort((a, b) => a.orden - b.orden)) {
      if (p.datos.tropa && (!p.datos.noTrab || p.datos.noTrab.refugo)) ultima.set(p.animalId, p.datos.tropa); else ultima.delete(p.animalId);
    }
    const mover = !x.campanaId && trabajosDe(x).some((t) => t.clase === 'dividir')
      ? [...ultima.entries()].map(([id, tropa]) => ({ a: porId.get(id)!, tropa })).filter((m) => m.a && !conBaja(m.a) && m.a.lote !== m.tropa) : [];
    // Servicios y diagnósticos hechos en la manga: el estado reproductivo de cada animal se actualiza al terminar
    const ultimoServicio = (id: string) => {
      const l = [
        ...datos.trabajos.filter((e) => e.animalId === id && e.tipo === 'servicio' && e.fecha && e.fecha < x.fecha).map((e) => ({ tipo: ((e.datos as { tipo?: string } | undefined)?.tipo === 'transferencia' ? 'transferencia' : 'inseminacion') as 'inseminacion' | 'transferencia', fecha: e.fecha! })),
        ...datos.eventos.filter((e) => e.animalId === id && (e.tipo === 'inseminacion' || e.tipo === 'transferencia') && e.fecha && e.fecha <= x.fecha).map((e) => ({ tipo: e.tipo as 'inseminacion' | 'transferencia', fecha: e.fecha! })),
      ].sort((p, q) => p.fecha.localeCompare(q.fecha));
      return l.pop() ?? null;
    };
    const repro = cambiosReproDeJornada(x.fecha, datos.pasadas.filter((p) => p.jornadaId === x.id), (id) => { const a = porId.get(id); return a && !conBaja(a) ? a : undefined; }, ultimoServicio);
    if (mover.length || repro.length) {
      const resumen = ordenarConteo(mover.reduce((m, x) => { m[x.tropa] = (m[x.tropa] ?? 0) + 1; return m; }, {} as Record<string, number>)).map(([k, n]) => `${k}: ${num(n)}`).join(', ');
      const resumenR = ordenarConteo(repro.reduce((m, c) => { m[c.que] = (m[c.que] ?? 0) + 1; return m; }, {} as Record<string, number>)).map(([k, n]) => `${num(n)} ${k}${n === 1 ? '' : 's'}`).join(', ');
      const partes = [mover.length ? `${num(mover.length)} animales cambian de tropa (${resumen})` : '', repro.length ? `se actualiza el estado reproductivo de ${num(repro.length)} (${resumenR})` : ''].filter(Boolean).join(' y ');
      if (!window.confirm(`Al terminar «${x.nombre}», ${partes}. ¿Confirmas?`)) return false;
      const cambios = new Map<string, Record<string, unknown>>();
      for (const m of mover) cambios.set(m.a.id, { lote: m.tropa });
      for (const c of repro) {
        const { animalId, que: _que, ...resto } = c;
        cambios.set(animalId, { ...(cambios.get(animalId) ?? {}), ...resto });
      }
      try {
        await api.guardarCambios(cambiosParaGuardar(new Map([...cambios.keys()].map((id) => [id, porId.get(id)!])), cambios as never, [], new Set(), datos.hoy, equipo));
      } catch (err) {
        setAviso({ ok: false, t: 'No se guardaron los cambios de los animales: ' + api.textoError(err) });
        return false;
      }
    } else if (!window.confirm(`¿Terminar «${x.nombre}»? Se puede volver a abrir.`)) return false;
    try {
      await api.guardarJornada(datosJornadaCambio(x.id, { estado: 'cerrada', cerradaEn: new Date().toISOString().slice(0, 19) }));
      await recargar();
      setActivaId(x.id);
      setAviso({ ok: true, t: `«${x.nombre}» terminada.${mover.length ? ` ${num(mover.length)} animales cambiaron de tropa.` : ''}${repro.length ? ` ${num(repro.length)} con su estado reproductivo al día.` : ''}` });
      return true;
    } catch (err) {
      setAviso({ ok: false, t: 'No se pudo terminar: ' + api.textoError(err) });
      return false;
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
      <button className={vista === 'nueva' ? 'activo' : ''} onClick={() => { setInicial(null); setVista('nueva'); }}>+ Nueva jornada o campaña</button>
      <button className={vista === 'avance' ? 'activo' : ''} onClick={() => setVista(activa ? 'avance' : 'lista')}>Avance</button>
      <button className={vista === 'lista' ? 'activo' : ''} onClick={() => setVista('lista')}>Jornadas</button>
      <button className={vista === 'campanas' || vista === 'campana' || vista === 'nuevaCampana' ? 'activo' : ''} onClick={() => setVista('campanas')}>Campañas</button>
      <span className="derecha">{activa ? `Jornada activa: ${activa.nombre} · ${activa.estado === 'abierta' ? 'En curso' : 'Cerrada'}` : 'Sin jornada activa'}</span>
    </div>
  );

  if (vista === 'manga' && activa) {
    return (
      <>
        {subnav}
        <Manga
          datos={datos} jornada={activa} recargar={recargar} irAvance={() => setVista('avance')}
          cerrarJornada={async () => { if (await cerrar(activa)) setVista('avance'); }} reabrirJornada={() => reabrir(activa)}
          recargarRapido={recargarManga}
          irAJornada={(id) => { setActivaId(id); setVista('manga'); }}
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
  if (vista === 'editar' && activa) {
    return (
      <>
        {subnav}
        <EditarTrabajosJornada key={activa.id} datos={datos} jornada={activa} cancelar={() => setVista('lista')} listo={async (t) => { await recargar(); setAviso({ ok: true, t }); setVista('lista'); }} />
      </>
    );
  }
  const campanaCreada = async (id: string) => { await recargar(); setCampanaId(id); setVista('campana'); };
  if (vista === 'campanas') return <>{subnav}<ListaCampanas datos={datos} nueva={() => setVista('nuevaCampana')} abrir={(id) => { setCampanaId(id); setVista('campana'); }} creada={campanaCreada} recargar={recargar} /></>;
  if (vista === 'campana' && campana) {
    return (
      <>
        {subnav}
        <DetalleCampana
          datos={datos} campana={campana} recargar={recargar} volver={() => setVista('campanas')}
          nuevaJornada={(dia) => { setInicial({ campana, dia: dia ?? null }); setVista('nueva'); }}
          abrirJornada={(id) => { setActivaId(id); setVista('manga'); }}
          abrirDia={async (d) => {
            try {
              const r = await abrirDia(datos, campana, d, null);
              if (!r) return;
              await recargar();
              setActivaId(r.id);
              setVista('manga');
            } catch (err) {
              setAviso({ ok: false, t: 'No se abrió la manga: ' + api.textoError(err) });
            }
          }}
        />
      </>
    );
  }
  if (vista === 'nueva' || vista === 'nuevaCampana') {
    return (
      <>
        {subnav}
        <NuevoTrabajo
          key={vista + (inicial?.campana?.id ?? '') + (inicial?.dia?.fecha ?? '')}
          datos={datos} inicial={inicial} modoInicial={vista === 'nuevaCampana' ? 'campana' : 'jornada'} campanaCreada={campanaCreada}
          cancelar={() => { setInicial(null); setVista(vista === 'nuevaCampana' ? 'campanas' : activa ? 'manga' : 'lista'); }}
          crear={async (nueva) => {
            try {
              await api.guardarJornada(datosJornadaNueva(nueva, equipo));
              await recargar();
              setAviso(null);
              setInicial(null);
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
          <button className="boton primario" onClick={() => setVista('nueva')}>+ Nueva jornada o campaña</button>
        </div>
        {aviso && <div className={'aviso ' + (aviso.ok ? 'ok' : 'error')} onClick={() => setAviso(null)}><span>{aviso.t}</span></div>}
        <FechasDesfasadas datos={datos} equipo={equipo} recargar={recargar} avisar={setAviso} />
        {eliminar && (
          <DialogoEliminar datos={datos} que={eliminar} cerrar={() => setEliminar(null)} listo={async (t) => {
            if (activaId && eliminar.jornadas.includes(activaId)) setActivaId(null);
            setEliminar(null);
            await recargar();
            setAviso({ ok: true, t });
          }} />
        )}

        <section className="panel">
          <span className="etiqueta-seccion">En curso</span>
          {!abiertas.length && <p className="muted" style={{ margin: 0 }}>Ninguna. Crea una jornada para abrir la manga.</p>}
          <div className="lista-lineas">
            {abiertas.map((x) => {
              const r = resumenDe.get(x.id)!;
              return (
                <div key={x.id} className="linea" style={{ alignItems: 'center', padding: '8px 0' }}>
                  <span style={{ display: 'flex', flexDirection: 'column', gap: 2, minWidth: 0 }}>
                    <strong style={{ fontSize: 16 }}>{x.nombre}{x.fecha === hoy ? <span className="pill en-curso">Hoy</span> : null}{x.id === activa?.id ? <span className="pill por" style={{ marginLeft: 6 }}>Activa</span> : null}</strong>
                    <span className="muted" style={{ fontSize: 13 }}>
                      {fmt(x.fecha)} · En lista {num(r.enLista)} · Vinieron {num(r.vinieron)}{r.conBaja.length ? ` (sin contar ${num(r.conBaja.length)} con baja)` : ''} · Faltan {num(r.faltan.length)}
                      {x.actividades.calif ? ` · Entran ${num((r.porCalif.Buena ?? 0) + (r.porCalif.Regular ?? 0))} · Refugadas ${num(r.refugadas)}${r.descartes ? ` · Descarte ${num(r.descartes)}` : ''}` : ''}
                      {x.actividades.peso && r.promedio !== null ? ` · Peso promedio ${num(r.promedio, 1)} kg` : ''}
                      {x.actividades.leche ? ` · ${num(r.leche.litros, 1)} litros de ${num(r.leche.enProduccion)} vacas (${num(r.leche.secas)} secas)` : ''}
                      {x.actividades.trabajos?.length ? ` · ${trabajosDe(x).map((t) => `${nombreTrabajo(t)} ${num(r.porTrabajo[t.id] ?? 0)}`).join(' · ')}` : ''}
                    </span>
                  </span>
                  <span style={{ display: 'flex', gap: 6, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                    <button className="boton chico primario" onClick={() => { setActivaId(x.id); setVista('manga'); }}>Abrir la manga</button>
                    <button className="boton chico" onClick={() => { setActivaId(x.id); setVista('avance'); }}>Avance</button>
                    <button className="boton chico" onClick={() => { setActivaId(x.id); setVista('editar'); }}>Editar</button>
                    <button className="boton chico" onClick={() => cerrar(x)}>Terminar</button>
                    <button className="boton chico eliminar" onClick={() => setEliminar({ jornadas: [x.id] })} title="Eliminar esta jornada (por ejemplo, una de prueba)">Eliminar</button>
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
              { titulo: 'Vinieron', num: true, valor: (x) => resumenDe.get(x.id)!.vinieron, celda: (x) => { const r = resumenDe.get(x.id)!; return <>{num(r.vinieron)}{r.conBaja.length ? <div className="suave" style={{ color: 'var(--rojo-texto)' }}>Sin contar {num(r.conBaja.length)} con baja</div> : null}</>; } },
              { titulo: 'Qué se cargó', valor: (x) => { const r = resumenDe.get(x.id)!; return [Object.entries(r.porCalif).map(([k, n]) => `${k} ${num(n)}`).join(' · '), r.pesados ? `${num(r.pesados)} pesos (promedio ${num(r.promedio ?? 0, 1)} kg)` : ''].filter(Boolean).join(' · '); } },
              { titulo: '', sinFiltro: true, valor: () => '', celda: (x) => <>
                <button className="boton chico" onClick={() => { setActivaId(x.id); setVista('avance'); }}>Avance</button>{' '}
                <button className="boton chico" onClick={() => reabrir(x)}>Volver a abrir</button>{' '}
                <button className="boton chico eliminar" onClick={() => setEliminar({ jornadas: [x.id] })} title="Eliminar esta jornada">Eliminar</button>
              </> },
            ]} />
          )}
        </section>
        <span className="suave">
          Lo que se carga en la manga queda en la hoja de vida de cada animal (PESAJES y la ficha) y sobrevive a una importación nueva del Excel.
          Una jornada puede llevar varios trabajos a la vez (reproductivo, sanitario, pesaje, control lechero, ASOCEBÚ, bajas, altas, dividir tropas); las campañas, varias fechas con lo que se hace cada día.
        </span>
      </div>
    </>
  );
}

/**
 * 23/11/2026 (pedido del dueño, punto 6): una jornada abierta un día y trabajada otro (la transferencia de la FIV N°9 se
 * abrió el 20/11 y se hizo el 21/11) quedó con la fecha equivocada, y con ella la fecha de servicio. Si todos sus animales
 * pasaron otro mismo día, se ofrece pasarla a ese día: la fecha y el nombre de la jornada, lo que dejó cada pasada en la hoja
 * de vida y la fecha de servicio que se guardó en la ficha al terminarla.
 */
function FechasDesfasadas({ datos, equipo, recargar, avisar }: { datos: Datos; equipo: { cabanaId: string; dispositivoId: string }; recargar: () => Promise<void>; avisar: (a: { ok: boolean; t: string }) => void }) {
  const [trabajando, setTrabajando] = useState(false);
  const l = useMemo(() => datos.jornadas.map((j) => {
    const ps = datos.pasadas.filter((p) => p.jornadaId === j.id && p.creadoEn);
    const dias = [...new Set(ps.map((p) => p.creadoEn!.slice(0, 10)))];
    return dias.length === 1 && dias[0] !== j.fecha ? { j, dia: dias[0], ps } : null;
  }).filter((x): x is NonNullable<typeof x> => !!x), [datos.jornadas, datos.pasadas]);
  if (!l.length) return null;
  const corregir = async () => {
    setTrabajando(true);
    try {
      const porId = new Map(datos.animales.map((a) => [a.id, a]));
      const cambios = new Map<string, Record<string, unknown>>();
      for (const { j, dia, ps } of l) {
        const nombre = /\d{2}\/\d{2}\/\d{4}$/.test(j.nombre) ? j.nombre.replace(/\d{2}\/\d{2}\/\d{4}$/, fmt(dia)) : j.nombre;
        await api.guardarJornada(datosJornadaCambio(j.id, { fecha: dia, nombre }));
        const j2 = { ...j, fecha: dia, nombre };
        for (const p of ps) {
          await api.guardarPasada(datosPasada(j2, p, equipo));
          // la fecha de servicio que se guardó en la ficha al terminar la jornada
          const a = porId.get(p.animalId);
          if (a && a.fechaServicio === j.fecha && (p.datos.servicio?.toro.trim() || p.datos.transferencia?.embrion.trim())) {
            cambios.set(a.id, { fechaServicio: dia, ...(a.partoProbable ? { partoProbable: sumarDias(a.partoProbable, diasEntre(j.fecha, dia)) } : {}) });
          }
        }
      }
      if (cambios.size) await api.guardarCambios(cambiosParaGuardar(new Map([...cambios.keys()].map((id) => [id, porId.get(id)!])), cambios as never, [], new Set(), datos.hoy, equipo));
      await recargar();
      avisar({ ok: true, t: `Listo: ${l.map((x) => `«${x.j.nombre}» pasó al ${fmt(x.dia)}`).join('; ')}${cambios.size ? `. Se corrigió la fecha de servicio de ${num(cambios.size)} animales` : ''}.` });
    } catch (err) {
      avisar({ ok: false, t: 'No se pudo corregir la fecha: ' + api.textoError(err) });
    } finally {
      setTrabajando(false);
    }
  };
  return (
    <div className="aviso-atrasadas" style={{ marginBottom: 10 }}>
      <span>
        <strong>{l.length === 1 ? 'Una jornada tiene' : `${num(l.length)} jornadas tienen`} una fecha distinta del día en que pasaron sus animales</strong>
        {' '}(se abrieron un día y se trabajaron otro): {l.map((x) => `«${x.j.nombre}»: ${fmt(x.j.fecha)} → ${fmt(x.dia)} (${num(x.ps.length)} animales)`).join(' · ')}.
        {' '}Al corregirla, la fecha de servicio de cada vaca pasa al día real.
      </span>
      <span><button className="boton chico primario" disabled={trabajando} onClick={() => void corregir()}>{trabajando ? 'Corrigiendo…' : 'Corregir las fechas'}</button></span>
    </div>
  );
}

