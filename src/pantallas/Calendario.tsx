// CALENDARIO DE TRABAJO (como el lienzo aprobado): vistas Mes, Semana y Lista; capas que se prenden y apagan
// (campañas y jornadas, días de protocolo, partos probables, diagnósticos sugeridos, refuerzos y retiros, destetes y
// controles lecheros, plazos de ASOCEBÚ, recordatorios); «Avisar con N días»; a la derecha «Atención» (lo atrasado y lo
// que viene) y el detalle del día o del trabajo elegido, con el botón para abrirlo en su módulo y los recordatorios.
// Desde la 0.9 cada día muestra también lo que YA SE HIZO (jornadas, aplicaciones sanitarias, pesajes, trabajos
// reproductivos, partos registrados, controles lecheros y comunicaciones de ASOCEBÚ), con ✓ y otro aspecto, y los
// planes de pesaje (las sesiones hechas y las próximas fechas).
import { useCallback, useEffect, useMemo, useState } from 'react';
import { clavesHechas } from '../datos/asocebuQuitados.ts';
import type { CSSProperties } from 'react';
import type { CapaCal, ItemCal } from '../../packages/reglas/src/calendario.ts';
import {
  CAPAS_CAL, DIAS_SEMANA, atencion, fechaLargaCal, itemControlLechero, itemsCampanas, itemsDestetes, itemsDiagnosticos, itemsPartos, itemsPorDia,
  itemsProtocolos, itemsRecordatorios, itemsSanidad, itemsTramites, lunesDe, rejillaMes, tituloMes, tituloSemana,
  itemsAsocebuHechos, itemsControlesHechos, itemsPartosRegistrados, itemsPesajesHechos, itemsPlanes, itemsReproHecha, itemsSanidadHecha,
} from '../../packages/reglas/src/calendario.ts';
import { fechasQueVienen } from '../../packages/reglas/src/planes.ts';
import { agruparNacimientos, agruparServicios, nacimientosParaCdn, NOMBRE_METODO, serviciosParaCds } from '../../packages/reglas/src/asocebu.ts';
import { indiceFamilia } from '../../packages/reglas/src/familia.ts';
import { esServicio, etiquetaDia } from '../../packages/reglas/src/historial.ts';
import { esDia8 } from '../../packages/reglas/src/protocolo.ts';
import { refuerzos } from '../../packages/reglas/src/sanidad.ts';
import { diasEntre, fmt, sumarDias, toDate } from '../../packages/reglas/src/texto.ts';
import type { Datos, Pantalla } from '../App.tsx';
import { TITULOS } from '../App.tsx';
import * as api from '../datos/api.ts';
import type { Recordatorio } from '../datos/api.ts';
import { leerAsocebu } from '../datos/asocebu.ts';
import type { DatosAsocebu } from '../datos/asocebu.ts';
import { nuevoId } from '../datos/convertir.ts';
import { conBaja } from '../datos/identidad.ts';
import { indiceToros } from '../datos/toros.ts';
import { num } from '../util.ts';
import { Dibujo } from '../componentes/Dibujos.tsx';
import { indiceSanidad, retirosHoy } from './sanidad/comun.tsx';
import { estadosPlanes, pedirAbrirPlan } from './pesajes/planesComun.ts';

interface Props {
  datos: Datos;
  ir: (p: Pantalla, alerta?: string) => void;
}

type Vista = 'mes' | 'semana' | 'lista';
type Sel = { tipo: 'dia'; fecha: string } | { tipo: 'item'; id: string } | null;

const COLOR = new Map(CAPAS_CAL.map((c) => [c.k, c.color]));
const nombreModulo = (k: string): string => (TITULOS as Record<string, string>)[k] ?? (k === 'nacimientos' ? 'Nacimientos' : 'su módulo');

const guardarPref = (k: string, v: unknown) => { try { localStorage.setItem('cal.' + k, JSON.stringify(v)); } catch { /* sin almacenamiento */ } };
const leerPref = <T,>(k: string, def: T): T => { try { const x = localStorage.getItem('cal.' + k); return x ? (JSON.parse(x) as T) : def; } catch { return def; } };

export default function Calendario({ datos, ir }: Props) {
  const hoy = datos.hoy;
  const [vista, setVista] = useState<Vista>(() => leerPref<Vista>('vista', 'mes'));
  const [anio, setAnio] = useState(Number(hoy.slice(0, 4)));
  const [mes, setMes] = useState(Number(hoy.slice(5, 7)) - 1);
  const [lunes, setLunes] = useState(lunesDe(hoy));
  // las capas nuevas (de una versión nueva) salen prendidas aunque el dueño ya haya guardado su elección
  const [capasOn, setCapasOn] = useState<CapaCal[]>(() => {
    const todas = CAPAS_CAL.map((c) => c.k);
    const on = leerPref<CapaCal[]>('capas', todas);
    const conocidas = leerPref<CapaCal[]>('capasConocidas', ['campanas', 'protocolos', 'partos', 'diagnosticos', 'sanidad', 'manejo', 'tramites', 'record']);
    return [...new Set([...on.filter((k) => todas.includes(k)), ...todas.filter((k) => !conocidas.includes(k))])];
  });
  const [aviso, setAviso] = useState<number>(() => leerPref('aviso', 3));
  const [sel, setSel] = useState<Sel>(null);
  const [recs, setRecs] = useState<Recordatorio[]>([]);
  const [aso, setAso] = useState<DatosAsocebu | null>(null);
  const [recForm, setRecForm] = useState<{ fecha: string; texto: string; err: string } | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null);
  const capas = useMemo(() => new Set(capasOn), [capasOn]);
  useEffect(() => guardarPref('vista', vista), [vista]);
  useEffect(() => { guardarPref('capas', capasOn); guardarPref('capasConocidas', CAPAS_CAL.map((c) => c.k)); }, [capasOn]);
  useEffect(() => guardarPref('aviso', aviso), [aviso]);

  const cargarRecs = useCallback(async () => { try { setRecs(await api.recordatorios()); } catch { setRecs([]); } }, []);
  useEffect(() => { void cargarRecs(); leerAsocebu().then(setAso).catch(() => setAso(null)); }, [cargarRecs]);

  const items: ItemCal[] = useMemo(() => {
    const porId = new Map(datos.animales.map((a) => [a.id, a]));
    const activos = datos.animales.filter((a) => !conBaja(a));
    const L: ItemCal[] = [];
    // campañas y jornadas
    const nMiembros = new Map<string, number>();
    for (const m of datos.miembros) nMiembros.set(m.campanaId, (nMiembros.get(m.campanaId) ?? 0) + 1);
    const vinieron = new Map<string, Set<string>>();
    for (const p of datos.pasadas) vinieron.set(p.jornadaId, (vinieron.get(p.jornadaId) ?? new Set()).add(p.animalId));
    L.push(...itemsCampanas(
      datos.campanas.map((c) => ({ id: c.id, nombre: c.nombre, tipo: c.tipo, desde: c.desde, hasta: c.hasta, estado: c.estado, animales: nMiembros.get(c.id) ?? 0 })),
      datos.jornadas.map((j) => ({ id: j.id, nombre: j.nombre, tipo: j.tipo, fecha: j.fecha, estado: j.estado, campanaId: j.campanaId, vinieron: vinieron.get(j.id)?.size ?? 0 })),
    ));
    // protocolos IATF del Excel todavía en curso (Día 0 en los últimos 15 días y sin inseminación)
    const progs = new Map<string, typeof datos.eventos>();
    for (const e of datos.eventos) if (e.programa && e.fecha) progs.set(e.programa, [...(progs.get(e.programa) ?? []), e]);
    const enCurso: { nombre: string; dia0: string | null; hechos: string[]; animales: number }[] = [];
    for (const [nombre, evs] of progs) {
      const servido = evs.some((e) => e.tipo === 'inseminacion' || e.tipo === 'transferencia' || e.tipo === 'aspiracion');
      // un protocolo con grupos en distintas fechas tiene un Día 0 por grupo: cada uno proyecta su Día 8 y su IATF
      const dias0 = [...new Set(evs.filter((e) => etiquetaDia(e) === 'Día 0' && e.resultado === 'Trabajada').map((e) => e.fecha!))].sort();
      const varios = dias0.length > 1;
      if (servido && !varios) continue;
      for (const d0 of dias0) {
        if (d0 < sumarDias(hoy, -15)) continue;
        const cerca = (e: (typeof evs)[number], n: number) => !!e.fecha && Math.abs(diasEntre(sumarDias(d0, n), e.fecha)) <= 1;
        const hechos = varios
          ? [...new Set(evs.filter((e) => (esDia8(etiquetaDia(e)) && cerca(e, 8)) || (etiquetaDia(e) === 'Inseminación' && cerca(e, 10))).map((e) => etiquetaDia(e)))]
          : [...new Set(evs.map((e) => etiquetaDia(e)))];
        enCurso.push({
          nombre: varios ? `${nombre} · Día 0 del ${fmt(d0)}` : nombre, dia0: d0, hechos,
          animales: new Set(evs.filter((e) => e.fecha === d0 && e.resultado === 'Trabajada').map((e) => e.animalId)).size,
        });
      }
    }
    L.push(...itemsProtocolos(enCurso));
    // partos probables
    L.push(...itemsPartos(activos.filter((a) => /preñ/i.test(a.estadoRepro) && a.partoProbable)));
    // diagnósticos sugeridos: servicios de los últimos 120 días sin diagnóstico
    const conDiag = new Set(datos.eventos.filter((e) => e.vieneDe && (e.tipo === 'diagnostico' || e.tipo === 'control')).map((e) => e.vieneDe!));
    L.push(...itemsDiagnosticos(datos.eventos.filter((e) => esServicio(e) && e.tipo !== 'aspiracion' && e.fecha && e.fecha >= sumarDias(hoy, -120) && !conDiag.has(e.id) && porId.has(e.animalId) && !conBaja(porId.get(e.animalId)!))
      .map((e) => ({ fecha: e.fecha!, programa: e.programa }))));
    // refuerzos y retiros
    const ix = indiceSanidad(datos);
    L.push(...itemsSanidad(
      refuerzos(ix.resumen, ix.esActual).map((g) => ({ trabajo: g.trabajo, producto: ix.nombre(g.producto), toca: g.toca, pendientes: g.pendientes.length })),
      retirosHoy(ix, hoy).map((r) => ({ producto: ix.nombre(r.producto), leche: r.leche, carne: r.carne })),
    ));
    // destetes y control lechero
    L.push(...itemsDestetes(activos.filter((a) => a.categoria === 'Lactante')));
    const cl = itemControlLechero(datos.trabajos.filter((e) => e.tipo === 'leche' && e.fecha).map((e) => e.fecha!), hoy);
    if (cl) L.push(cl);
    // plazos de ASOCEBÚ (lo que ya se comunicó no aparece)
    if (aso) {
      const hechas = clavesHechas(new Set(aso.documentos.flatMap((d) => d.claves)), datos.trabajos);
      const ya = new Set(datos.asocebu.map((r) => r.animalId).filter((x): x is string => !!x));
      const toros = indiceToros(datos.toros);
      const familia = indiceFamilia(datos.animales);
      L.push(...itemsTramites([
        ...agruparServicios(serviciosParaCds(datos.animales, datos.eventos, toros.rgd, hechas, {}, toros.nombre), hoy).map((g) => ({ clave: g.clave, tipo: 'CDS' as const, titulo: `${g.metodo} ${g.raza} · ${g.toro}`, vence: g.plazo.vence, n: g.filas.length })),
        ...agruparNacimientos(nacimientosParaCdn(datos.animales, datos.eventos, familia, toros.rgd, hechas, ya, hoy), hoy).map((g) => ({ clave: g.clave, tipo: 'CDN' as const, titulo: `${NOMBRE_METODO[g.metodo] || g.metodo || 'Método por definir'} · ${g.raza}`, vence: g.plazo.vence, n: g.filas.length })),
      ]));
    }
    L.push(...itemsRecordatorios(recs));
    // lo que ya se hizo: sanidad (Excel y manga), pesajes, reproducción, partos registrados, controles lecheros, ASOCEBÚ
    L.push(...itemsSanidadHecha(datos.sanidad.filter((e) => e.fecha && e.fecha <= hoy)));
    // (lo anotado desde un plan de pesaje sale como «Plan · …», no dos veces)
    const dePlan = (t: string) => datos.planes.some((p) => t.startsWith(p.nombre + ' · '));
    L.push(...itemsPesajesHechos(datos.trabajos.filter((e) => e.fecha && e.fecha <= hoy && !dePlan(e.trabajo))));
    L.push(...itemsReproHecha(datos.eventos.filter((e) => e.fecha && e.fecha <= hoy).map((e) => ({ animalId: e.animalId, fecha: e.fecha, programa: e.programa, etapa: e.tipo === 'diagnostico' || e.tipo === 'control' ? 'Diagnóstico' : etiquetaDia(e) }))));
    L.push(...itemsPartosRegistrados(datos.partos.map((p) => ({ fecha: p.fecha, crias: p.crias.length }))));
    L.push(...itemsControlesHechos(datos.trabajos.filter((e) => e.tipo === 'leche' && e.fecha && e.fecha <= hoy)));
    if (aso) L.push(...itemsAsocebuHechos(aso.documentos.map((d) => ({ id: d.id, tipo: d.tipo, numero: d.numero, titulo: d.titulo, fecha: d.fecha, creadoEn: d.creadoEn, filas: d.claves.length }))));
    // planes de pesaje: las sesiones hechas y las fechas que tocan (hasta un año)
    L.push(...itemsPlanes(estadosPlanes(datos).map((x) => ({
      id: x.plan.id, nombre: x.plan.nombre, frecuencia: x.plan.frecuencia, animales: x.plan.animales.length,
      hechas: x.sesiones.map((s) => ({ fecha: s.fecha, pesados: s.pesos.size, conCc: s.cc.size })),
      tocan: fechasQueVienen(x.plan, x.estado, sumarDias(hoy, 365), hoy),
    }))));
    return L;
  }, [datos, hoy, aso, recs]);
  const porIdItem = useMemo(() => new Map(items.map((i) => [i.id, i])), [items]);

  // rango visible
  const semanas = vista === 'mes' ? rejillaMes(anio, mes) : vista === 'semana' ? [Array.from({ length: 7 }, (_, i) => sumarDias(lunes, i))] : [];
  const desde = vista === 'lista' ? sumarDias(hoy, -1) : semanas[0][0];
  const hasta = vista === 'lista' ? sumarDias(hoy, 60) : semanas[semanas.length - 1][6];
  const porDia = useMemo(() => itemsPorDia(items, desde, hasta, capas), [items, desde, hasta, capas]);
  const at = useMemo(() => atencion(items, hoy, aviso, capas), [items, hoy, aviso, capas]);
  const titulo = vista === 'mes' ? tituloMes(anio, mes) : vista === 'semana' ? tituloSemana(lunes) : 'Próximos 60 días';
  const mover = (d: number) => {
    if (vista === 'semana') { setLunes(sumarDias(lunes, 7 * d)); return; }
    let m = mes + d, y = anio;
    if (m < 0) { m = 11; y--; }
    if (m > 11) { m = 0; y++; }
    setMes(m); setAnio(y);
  };
  const irHoy = () => { setAnio(Number(hoy.slice(0, 4))); setMes(Number(hoy.slice(5, 7)) - 1); setLunes(lunesDe(hoy)); };
  const abrirModulo = (it: ItemCal) => {
    if (it.ir === 'calendario') return;
    if (it.capa === 'pesajes' && it.ref) pedirAbrirPlan(it.ref);
    const p = (it.ir in TITULOS ? it.ir : it.ir === 'nacimientos' ? 'reproduccion' : 'inicio') as Pantalla;
    ir(p);
  };
  const tog = (k: CapaCal) => setCapasOn((x) => (x.includes(k) ? x.filter((y) => y !== k) : [...x, k]));

  const guardarRec = async () => {
    if (!recForm) return;
    const f = toDate(recForm.fecha.trim());
    if (!f) { setRecForm({ ...recForm, err: 'La fecha debe tener el formato dd/mm/aaaa.' }); return; }
    if (!recForm.texto.trim()) { setRecForm({ ...recForm, err: 'Escribe qué hay que recordar.' }); return; }
    const id = nuevoId();
    try {
      await api.guardarRecordatorio({ nuevo: { id, fecha: f, texto: recForm.texto.trim(), cabanaId: datos.info?.cabanaId ?? 'el-reino', dispositivoId: datos.info?.dispositivoId ?? '' } });
      await cargarRecs();
      setRecForm(null);
      setSel({ tipo: 'item', id: 'rec:' + id });
      setMsg({ ok: true, t: `Recordatorio guardado para el ${fmt(f)}.` });
    } catch (err) {
      setRecForm({ ...recForm, err: 'No se guardó: ' + api.textoError(err) });
    }
  };
  const recAccion = async (op: Parameters<typeof api.guardarRecordatorio>[0], ok: string) => {
    try { await api.guardarRecordatorio(op); await cargarRecs(); setMsg({ ok: true, t: ok }); } catch (err) { setMsg({ ok: false, t: 'No se guardó: ' + api.textoError(err) }); }
  };

  const chip = (it: ItemCal, corto = true) => (
    <button key={it.id} type="button" className={'cal-item' + (it.hecho ? ' hecho' : '') + (sel?.tipo === 'item' && sel.id === it.id ? ' sel' : '')}
      style={{ '--c': COLOR.get(it.capa) } as CSSProperties} title={`${it.titulo}\n${it.detalle}`}
      onClick={(e) => { e.stopPropagation(); setSel({ tipo: 'item', id: it.id }); setRecForm(null); }}>
      {corto ? <>{it.hecho && <span className="ok" aria-label="hecho">✓ </span>}{it.titulo}</> : <><span className="t">{it.hecho && <span className="ok" aria-label="hecho">✓ </span>}{it.titulo}</span><span className="d">{it.hecho ? 'Hecho · ' : ''}{it.detalle}</span></>}
    </button>
  );
  const cap = vista === 'mes' ? 3 : 99;
  const selItem = sel?.tipo === 'item' ? porIdItem.get(sel.id) ?? null : null;
  const selDia = sel?.tipo === 'dia' ? sel.fecha : null;

  return (
    <div className="pagina ancha calendario">
      <section className="cal-cabecera">
        <span className="portada"><Dibujo nombre="calendario" tam={36} /></span>
        <h1>CALENDARIO DE TRABAJO</h1>
        <div className="cal-vistas" role="tablist">
          {([['mes', 'Mes'], ['semana', 'Semana'], ['lista', 'Lista']] as [Vista, string][]).map(([k, t]) => <button key={k} role="tab" aria-selected={vista === k} className={vista === k ? 'on' : ''} onClick={() => setVista(k)}>{t}</button>)}
        </div>
        <div className="cal-nav">
          {vista !== 'lista' && <button onClick={() => mover(-1)} aria-label="Anterior">‹</button>}
          <span className="titulo">{titulo}</span>
          {vista !== 'lista' && <><button onClick={() => mover(1)} aria-label="Siguiente">›</button><button className="hoy" onClick={irHoy}>Hoy</button></>}
        </div>
        <span className="cal-acciones">
          <button className="boton chico" onClick={() => ir('jornada')}>+ Programar campaña</button>
          <button className="boton chico primario" onClick={() => { setRecForm({ fecha: fmt(selDia ?? hoy), texto: '', err: '' }); if (!selDia) setSel({ tipo: 'dia', fecha: hoy }); }}>+ Recordatorio</button>
        </span>
      </section>
      <section className="cal-capas">
        <span className="k">Mostrar</span>
        {CAPAS_CAL.map((c) => (
          <button key={c.k} className={'capa' + (capas.has(c.k) ? ' on' : '')} style={{ '--c': c.color } as CSSProperties} onClick={() => tog(c.k)} aria-pressed={capas.has(c.k)}>
            <span className="sw" />{c.t}
          </button>
        ))}
        <span className="cal-aviso">
          <span>Avisar con</span>
          {[1, 2, 3, 5, 7].map((n) => <button key={n} className={aviso === n ? 'on' : ''} onClick={() => setAviso(n)}>{n}</button>)}
          <span>Días de anticipación</span>
        </span>
      </section>
      {msg && <div className={'aviso ' + (msg.ok ? 'ok' : 'error')} onClick={() => setMsg(null)}><span>{msg.t}</span></div>}

      <div className="cal-cuerpo">
        <section className="cal-principal">
          {vista !== 'lista' && (
            <div className={'cal-grilla ' + vista}>
              {DIAS_SEMANA.map((d, i) => <div key={d} className={'cal-dia-cab' + (i >= 5 ? ' finde' : '')}>{d}</div>)}
              {semanas.flat().map((f, i) => {
                const its = porDia.get(f) ?? [];
                const fuera = vista === 'mes' && Number(f.slice(5, 7)) - 1 !== mes;
                return (
                  <div key={f} className={'cal-dia' + (f === hoy ? ' hoy' : '') + (selDia === f ? ' sel' : '') + (fuera ? ' fuera' : '')} onClick={() => { setSel({ tipo: 'dia', fecha: f }); setRecForm(null); }} role="button" aria-label={fechaLargaCal(f)}>
                    <span className={'n' + (i % 7 >= 5 ? ' finde' : '')}>{Number(f.slice(8, 10))}{vista === 'semana' ? ` ${DIAS_SEMANA[i % 7]}` : ''}</span>
                    {its.slice(0, cap).map((it) => chip(it, vista === 'mes'))}
                    {its.length > cap && <button type="button" className="cal-mas" onClick={(e) => { e.stopPropagation(); setSel({ tipo: 'dia', fecha: f }); }}>+ {its.length - cap} más</button>}
                  </div>
                );
              })}
            </div>
          )}
          {vista === 'lista' && (
            <div className="cal-lista">
              {at.filter((a) => a.nivel === 'rojo').length > 0 && (
                <div className="grupo atrasado">
                  <span className="dia">Atrasado</span>
                  {at.filter((a) => a.nivel === 'rojo').map((a) => chip(a.item, false))}
                </div>
              )}
              {[...porDia.entries()].filter(([f]) => f >= hoy).sort((a, b) => a[0].localeCompare(b[0])).map(([f, its]) => (
                <div key={f} className="grupo">
                  <span className="dia">{fechaLargaCal(f)}{f === hoy ? ' · Hoy' : ''}</span>
                  {its.map((it) => chip(it, false))}
                </div>
              ))}
              {![...porDia.keys()].some((f) => f >= hoy) && <div className="suave">No hay nada programado en los próximos 60 días.</div>}
            </div>
          )}
        </section>

        <aside className="cal-lado">
          <section className="panel">
            <h3>Atención</h3>
            {!at.length && <span className="suave">Nada atrasado ni próximo dentro de los días de aviso.</span>}
            <div className="cal-atencion">
              {at.slice(0, 40).map((a) => (
                <button key={a.item.id} className={'at ' + a.nivel} onClick={() => setSel({ tipo: 'item', id: a.item.id })}>
                  <span className="ico" aria-hidden="true">{a.nivel === 'rojo' ? '!' : a.nivel === 'ambar' ? '⚠' : 'i'}</span>
                  <span className="txt"><span className="t">{a.item.titulo}</span><span className="d">{a.texto} · {a.item.detalle}</span></span>
                </button>
              ))}
              {at.length > 40 && <span className="suave">… y {num(at.length - 40)} más (ver en la vista Lista).</span>}
            </div>
          </section>
          <section className="panel cal-detalle">
            {!sel && <><h3>Detalle</h3><span className="suave">Toca un día o un trabajo del calendario para ver el detalle, abrirlo en su módulo o anotar un recordatorio ese día.</span></>}
            {selDia && (
              <>
                <div className="cal-det-cab">
                  <div><h3 style={{ margin: 0 }}>{fechaLargaCal(selDia)}</h3><span className="suave">{(porDia.get(selDia) ?? []).length ? `${num((porDia.get(selDia) ?? []).length)} cosas ese día` : 'Nada programado'}</span></div>
                  <button className="boton chico" onClick={() => { setSel(null); setRecForm(null); }} aria-label="Cerrar detalle">✕</button>
                </div>
                <div className="cal-lineas">{(porDia.get(selDia) ?? []).map((it) => chip(it, false))}</div>
                {!recForm && <button className="boton chico" onClick={() => setRecForm({ fecha: fmt(selDia), texto: '', err: '' })}>+ Recordatorio este día</button>}
              </>
            )}
            {selItem && (
              <>
                <div className="cal-det-cab">
                  <div>
                    <span className="etiqueta-seccion" style={{ color: COLOR.get(selItem.capa) }}>{CAPAS_CAL.find((c) => c.k === selItem.capa)?.t}</span>
                    <h3 style={{ margin: 0 }}>{selItem.titulo}</h3>
                    <span className="suave">{fmt(selItem.fecha)}{selItem.hasta && selItem.hasta !== selItem.fecha ? ` al ${fmt(selItem.hasta)}` : ''}{selItem.hecho ? ' · ✓ hecho' : selItem.fecha < hoy ? ' · Pendiente' : ''}</span>
                  </div>
                  <button className="boton chico" onClick={() => setSel(null)} aria-label="Cerrar detalle">✕</button>
                </div>
                <p style={{ margin: 0 }}>{selItem.detalle}</p>
                <div className="fila" style={{ gap: 8 }}>
                  {selItem.ir !== 'calendario' && <button className="boton chico primario" onClick={() => abrirModulo(selItem)}>Abrir en {nombreModulo(selItem.ir)}</button>}
                  {selItem.capa === 'record' && selItem.ref && (
                    <>
                      <button className="boton chico" onClick={() => void recAccion({ hecho: { id: selItem.ref!, hecho: !selItem.hecho } }, selItem.hecho ? 'Recordatorio pendiente otra vez.' : 'Recordatorio marcado como hecho.')}>{selItem.hecho ? 'Marcar como pendiente' : 'Marcar como hecho'}</button>
                      <button className="boton chico rojo" onClick={() => { void recAccion({ quitar: selItem.ref! }, 'Recordatorio quitado.'); setSel(null); }}>Quitar</button>
                    </>
                  )}
                  <button className="boton chico" onClick={() => setSel({ tipo: 'dia', fecha: selItem.fecha })}>Ver el día</button>
                </div>
              </>
            )}
            {recForm && (
              <div className="cal-rec">
                <label htmlFor="cal-rec-f">Fecha del recordatorio</label>
                <input id="cal-rec-f" type="text" value={recForm.fecha} onChange={(e) => setRecForm({ ...recForm, fecha: e.currentTarget.value, err: '' })} placeholder="dd/mm/aaaa" />
                <label htmlFor="cal-rec-t">Qué recordar</label>
                <input id="cal-rec-t" type="text" value={recForm.texto} autoFocus onChange={(e) => setRecForm({ ...recForm, texto: e.currentTarget.value, err: '' })} placeholder="Ej.: llega el semen; visita del técnico"
                  onKeyDown={(e) => { if (e.key === 'Enter') void guardarRec(); }} />
                {recForm.err && <div className="aviso error" role="alert"><span>{recForm.err}</span></div>}
                <div className="fila" style={{ gap: 8 }}>
                  <button className="boton chico primario" onClick={() => void guardarRec()}>Guardar recordatorio</button>
                  <button className="boton chico" onClick={() => setRecForm(null)}>Cancelar</button>
                </div>
              </div>
            )}
          </section>
        </aside>
      </div>
    </div>
  );
}
