// PROTOCOLOS en la manga (v0.9.13): el día del protocolo que está activo en la manga (y cambiarlo), seguir en la app
// un protocolo que empezó en el Excel (la IATF N.º 8 con sus grupos), la línea de tiempo con los días (y agregar
// pre-servicios), y los números de cada día lado a lado. Las reglas están en packages/reglas/src/protocolo.ts.
import { createContext, useContext, useMemo, useState } from 'react';
import type { CSSProperties, ReactNode } from 'react';
import type { Campana } from '../../../packages/reglas/src/campanas.ts';
import type { EvProt, GrupoProtocolo, PasoPlantilla, ProtocoloCampana } from '../../../packages/reglas/src/protocolo.ts';
import {
  PLANTILLAS, RETIRO_IMPLANTES, claveEtapa, compararDias, deEtapa, diaDeEtapa, diaParaHoy, diasDePlantilla, embudoGrupos, listaDelDia, ordenarDias,
  fueraDelProtocolo, protocoloDesdeExcel, situacionesDia0, textoEtapa,
} from '../../../packages/reglas/src/protocolo.ts';
import { refugoDia0, resumirProgramas } from '../../../packages/reglas/src/historial.ts';
import type { DiaPlan } from '../../../packages/reglas/src/tipoTrabajo.ts';
import type { TrabajoJornada } from '../../../packages/reglas/src/tipoTrabajo.ts';
import { actividadesDeTrabajos, nombreTrabajo, tipoDeTrabajos, trabajosDe } from '../../../packages/reglas/src/tipoTrabajo.ts';
import { AgregarAislado } from './MangaTrabajos.tsx';
import { fmt, sumarDias, toDate } from '../../../packages/reglas/src/texto.ts';
import type { Datos } from '../../App.tsx';
import * as api from '../../datos/api.ts';
import { datosCampanaCambio, datosCampanaNueva, datosJornadaCambio, datosJornadaNueva, nuevoId } from '../../datos/convertir.ts';
import { conBaja } from '../../datos/identidad.ts';
import type { Animal, EventoRepro, Jornada } from '../../datos/tipos.ts';
import { num } from '../../util.ts';
import { ChipAnimal } from '../Identidad.tsx';

const equipoDe = (datos: Datos) => ({ cabanaId: datos.info?.cabanaId ?? 'el-reino', dispositivoId: datos.info?.dispositivoId ?? '' });

export const aProt = (e: EventoRepro): EvProt => ({
  id: e.id, animal: e.animalId, programa: e.programa, tipo: e.tipo, titulo: e.titulo, resultado: e.resultado, detalle: e.detalle, fecha: e.fecha, toro: e.toro, vieneDe: e.vieneDe, ...(e.donante ? { donante: e.donante } : {}),
});

/** Las campañas (para que REPRODUCCIÓN sepa el plan de un protocolo que se sigue en la app). */
export const CampanasProtocolo = createContext<Campana[]>([]);

/** Campaña que es (o sigue) este protocolo. */
export const campanaDelPrograma = (campanas: Campana[], programa: string) =>
  campanas.find((c) => c.plan?.protocolo?.programa === programa) ?? null;

/** Las etapas que ya tienen algo (eventos o una jornada), para elegir el día de hoy. */
function etapasHechas(datos: Datos, c: Campana, conJornadas = true): Set<string> {
  const prog = c.plan?.protocolo?.programa ?? '';
  const evs = datos.eventos.filter((e) => e.programa === prog).map(aProt);
  const s = new Set<string>();
  for (const d of c.plan?.dias ?? []) if (d.prot && evs.some((e) => deEtapa(e, d.prot!))) s.add(claveEtapa(d.prot));
  if (conJornadas) for (const j of datos.jornadas) if (j.campanaId === c.id && j.actividades.protocolo) s.add(claveEtapa(j.actividades.protocolo));
  return s;
}

/** Protocolos IATF o FIV del Excel que siguen en curso y todavía no se siguen en la app. */
export function protocolosDelExcel(datos: Datos) {
  return resumirProgramas(datos.eventos.map((e) => ({ ...e, animal: e.animalId })), undefined, datos.hoy)
    .filter((p) => (p.tipo === 'IATF' || p.tipo === 'FIV') && !!p.enCurso && !p.enCurso.startsWith('Esperando'))
    .filter((p) => !campanaDelPrograma(datos.campanas, p.nombre) && !datos.campanas.some((c) => c.nombre === p.nombre))
    .filter((p) => datos.eventos.some((e) => e.programa === p.nombre && !e.id.startsWith('manga-') && !e.id.startsWith('prot')));
}

/** Crea la campaña que sigue en la app un protocolo del Excel (sus días, grupos y animales). */
export async function seguirDelExcel(datos: Datos, programa: string, tipo: 'IATF' | 'FIV'): Promise<Campana> {
  // nunca dos campañas para el mismo protocolo (un doble toque, o el selector y la lista al mismo tiempo)
  const ya = campanaDelPrograma(datos.campanas, programa);
  if (ya) return ya;
  const r = protocoloDesdeExcel(programa, tipo, datos.eventos.map(aProt));
  const ids = new Set(datos.animales.map((a) => a.id));
  const animales = r.animales.filter((a) => ids.has(a));
  const c: Campana = {
    id: nuevoId(), nombre: programa, tipo: tipo === 'IATF' ? 'Protocolo IATF' : 'Protocolo FIV',
    desde: r.dias[0]?.fecha ?? datos.hoy, hasta: r.dias[r.dias.length - 1]?.fecha ?? null, nota: 'Sigue en la manga el protocolo del Excel',
    seleccion: `Los ${num(animales.length)} animales del ${programa} en el Excel`, tropas: [], estado: 'abierta', cerradaEn: null,
    plan: { dias: r.dias, ver: { campos: [], trabajos: [] }, protocolo: r.protocolo },
  };
  await api.guardarCampana(datosCampanaNueva(c, animales.map((a) => ({ animalId: a, tropaDestino: '', toro: '' })), equipoDe(datos)));
  return c;
}

/** La jornada de un día del protocolo (la fecha es la de hoy: el día en que se trabaja). */
export function jornadaDelDia(datos: Datos, c: Campana, d: DiaPlan): Jornada {
  const x = d.prot!;
  return {
    id: nuevoId(), nombre: `${c.nombre} · ${textoEtapa(x)} · ${fmt(datos.hoy)}`, tipo: tipoDeTrabajos(d.trabajos), fecha: datos.hoy,
    actividades: { ...actividadesDeTrabajos(d.trabajos), ver: c.plan?.ver, protocolo: { campanaId: c.id, ...x } },
    alcance: { lotes: [], animales: [] }, nota: d.fecha !== datos.hoy ? `${textoEtapa(x)} programado el ${fmt(d.fecha)}` : '', estado: 'abierta', cerradaEn: null, campanaId: c.id,
  };
}

/**
 * Abrir en la manga un día del protocolo. Si ya hay una jornada abierta de ese día, es esa. Si la jornada que está en la
 * manga todavía no tiene pasadas (o no es de ningún día del protocolo), pasa a ser la de ese día; si no, se crea otra.
 */
export async function abrirDia(datos: Datos, c: Campana, d: DiaPlan, actual: Jornada | null): Promise<{ id: string; t: string } | null> {
  const k = claveEtapa(d.prot!);
  // la jornada abierta de ese día, si es de hoy (una de otra fecha no se reusa: las pasadas quedarían con otra fecha)
  const ya = datos.jornadas.find((j) => j.campanaId === c.id && j.estado === 'abierta' && j.fecha === datos.hoy && j.actividades.protocolo && claveEtapa(j.actividades.protocolo) === k);
  if (ya) return { id: ya.id, t: `Manga en ${textoEtapa(d.prot!)}.` };
  const n = actual ? datos.pasadas.filter((p) => p.jornadaId === actual.id).length : 0;
  // la jornada que está en la manga pasa a ser la de ese día solo si es de hoy y no tiene pasadas de otro día del
  // protocolo (v0.9.15: antes conservaba su fecha vieja y lo de hoy quedaba con la fecha de otro día)
  if (actual && actual.estado === 'abierta' && (n === 0 || (!actual.actividades.protocolo && actual.fecha === datos.hoy))) {
    if (n && !window.confirm(`Las ${num(n)} pasadas de «${actual.nombre}» quedan como ${textoEtapa(d.prot!)} de «${c.nombre}». ¿Confirmas?`)) return null;
    const nueva = jornadaDelDia(datos, c, d);
    // los trabajos que no son del protocolo (vacuna, pesaje…) se conservan
    const otros = (actual.actividades.trabajos ?? []).filter((t) => t.clase !== 'reproductivo');
    const ts = [...d.trabajos, ...otros];
    await api.guardarJornada(datosJornadaCambio(actual.id, {
      nombre: nueva.nombre, tipo: tipoDeTrabajos(ts), campanaId: c.id, nota: actual.nota || nueva.nota, fecha: datos.hoy,
      actividades: { ...actual.actividades, ...actividadesDeTrabajos(ts), ver: actual.actividades.ver ?? c.plan?.ver, protocolo: nueva.actividades.protocolo },
    }));
    return { id: actual.id, t: `Esta jornada es ahora ${textoEtapa(d.prot!)} de «${c.nombre}».` };
  }
  const nueva = jornadaDelDia(datos, c, d);
  await api.guardarJornada(datosJornadaNueva(nueva, equipoDe(datos)));
  return { id: nueva.id, t: `Manga en ${textoEtapa(d.prot!)}.` };
}

/**
 * Un trabajo extra para todo un día del protocolo (desparasitar en el Día 8, pesar…): queda en el plan de ese día y en
 * las jornadas abiertas de ese día (lo nuevo se marca en las que pasen desde ahora). v0.9.15.
 */
export async function agregarTrabajoAlDia(datos: Datos, c: Campana, clave: string, t: TrabajoJornada): Promise<void> {
  const dias = c.plan!.dias.map((d) => (d.prot && claveEtapa(d.prot) === clave ? { ...d, trabajos: [...d.trabajos, t] } : d));
  await api.guardarCampana(datosCampanaCambio(c.id, { plan: { ...c.plan!, dias } }));
  for (const j of datos.jornadas.filter((y) => y.campanaId === c.id && y.estado === 'abierta' && y.actividades.protocolo && claveEtapa(y.actividades.protocolo) === clave)) {
    const ts = [...trabajosDe(j), t];
    await api.guardarJornada(datosJornadaCambio(j.id, { tipo: tipoDeTrabajos(ts), actividades: { ...j.actividades, ...actividadesDeTrabajos(ts) } }));
  }
}

/** Quitar un trabajo extra de un día (del plan y de sus jornadas abiertas; lo ya registrado se conserva). */
export async function quitarTrabajoDelDia(datos: Datos, c: Campana, clave: string, id: string): Promise<void> {
  const dias = c.plan!.dias.map((d) => (d.prot && claveEtapa(d.prot) === clave ? { ...d, trabajos: d.trabajos.filter((t) => t.id !== id) } : d));
  await api.guardarCampana(datosCampanaCambio(c.id, { plan: { ...c.plan!, dias } }));
  for (const j of datos.jornadas.filter((y) => y.campanaId === c.id && y.estado === 'abierta' && y.actividades.protocolo && claveEtapa(y.actividades.protocolo) === clave)) {
    const ts = trabajosDe(j).filter((t) => t.id !== id);
    await api.guardarJornada(datosJornadaCambio(j.id, { tipo: tipoDeTrabajos(ts), actividades: { ...j.actividades, ...actividadesDeTrabajos(ts) } }));
  }
}

/** Lo que se hace en cada etapa del protocolo, en palabras (la estructura fija del día en la manga). */
export const QUE_SE_HACE: Record<string, string> = {
  preservicio: 'Check de trabajada y observaciones',
  dia0: 'Calificación (Buena, Regular, Refugo o Descarte), toro asignado, peso, condición corporal y observaciones',
  dia: 'Check de trabajada y observaciones',
  inseminacion: 'Inseminar con el toro asignado (o NO INSEMINADA con el motivo) y observaciones',
  transferencia: 'El embrión transferido (o NO TRANSFERIDA con el motivo) y observaciones',
};

/**
 * En «Trabajo de hoy» de un día del protocolo: qué día es, lo que se hace (fijo, según la etapa) y los trabajos extra
 * de ese día, con «+ Trabajo extra» para todas las de la lista. v0.9.15.
 */
export function PasoProtocolo({ datos, jornada: j, recargar }: { datos: Datos; jornada: Jornada; recargar: () => Promise<void> }) {
  const [agregando, setAgregando] = useState(false);
  const [error, setError] = useState('');
  const x = j.actividades.protocolo;
  const c = j.campanaId ? datos.campanas.find((k) => k.id === j.campanaId) : undefined;
  if (!x || !c?.plan?.protocolo) return null;
  const dia = c.plan.dias.find((d) => d.prot && claveEtapa(d.prot) === claveEtapa(x));
  const extras = trabajosDe(j).filter((t) => t.clase !== 'reproductivo');
  return (
    <div className="paso-protocolo">
      <div className="pp-cab">
        <span className="pp-e">{textoEtapa(x)}</span>
        <span className="pp-f">{dia && dia.fecha !== j.fecha ? `Programado el ${fmt(dia.fecha)} · ` : ''}{c.plan.protocolo.programa}</span>
        {j.estado === 'abierta' && <button type="button" className="boton mini" onClick={() => setAgregando(!agregando)}>+ Trabajo extra</button>}
      </div>
      <span className="pp-q">Hoy se registra: {QUE_SE_HACE[x.tipo]}{extras.length ? <> · <strong>Extra:</strong> {extras.map(nombreTrabajo).join(', ')}</> : ''}.</span>
      {agregando && (
        <AgregarAislado productos={datos.productos} titulo={`Trabajo extra para todas las de ${textoEtapa(x)}`} boton="Agregar a todo el día" cerrar={() => setAgregando(false)} agregar={async (t) => {
          try {
            await agregarTrabajoAlDia(datos, c, claveEtapa(x), t);
            await recargar();
            setAgregando(false);
            setError('');
          } catch (err) {
            setError('No se agregó: ' + api.textoError(err));
          }
        }} />
      )}
      {error && <span className="rojo-txt">{error}</span>}
    </div>
  );
}

const estadoTxt = (s: string) => (s === 'hecho' ? 'Hecho' : s === 'hoy' ? 'Hoy' : s === 'atrasado' ? 'Sin datos' : 'Por venir');

/**
 * En la barra de la manga: qué día del protocolo está activo (lo que se registre va a ese día) y cambiarlo. En una jornada
 * reproductiva que todavía no es de ningún protocolo, elegir de cuál es (también los del Excel en curso).
 */
export function SelectorDiaManga({ datos, jornada, irA, recargar }: { datos: Datos; jornada: Jornada; irA: (id: string, aviso: string) => void; recargar: () => Promise<void> }) {
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState('');
  const prots = datos.campanas.filter((c) => c.estado === 'abierta' && c.plan?.protocolo && c.plan.dias.some((d) => d.prot));
  const excel = useMemo(() => protocolosDelExcel(datos), [datos.eventos, datos.campanas, datos.hoy]);
  const x = jornada.actividades.protocolo;
  const actualK = x ? `${x.campanaId}|${claveEtapa(x)}` : '';
  const elegir = async (v: string) => {
    if (!v || v === actualK) return;
    setOcupado(true);
    setError('');
    try {
      let c: Campana | undefined;
      let d: DiaPlan | null = null;
      if (v.startsWith('x|')) {
        const p = excel.find((e) => e.nombre === v.slice(2))!;
        if (!window.confirm(`Se va a seguir en la manga «${p.nombre}» (${p.tipo}) con sus días y grupos del Excel. ¿Confirmas?`)) return;
        c = await seguirDelExcel(datos, p.nombre, p.tipo as 'IATF' | 'FIV');
        const hechos = new Set<string>();
        for (const dd of c.plan!.dias) if (dd.prot && datos.eventos.some((e) => e.programa === p.nombre && deEtapa(aProt(e), dd.prot!))) hechos.add(claveEtapa(dd.prot));
        d = diaParaHoy(c.plan!.dias, datos.hoy, hechos);
      } else {
        const [cid, ...resto] = v.split('|');
        c = datos.campanas.find((k) => k.id === cid);
        d = c?.plan?.dias.find((dd) => dd.prot && claveEtapa(dd.prot) === resto.join('|')) ?? null;
      }
      if (!c || !d) return;
      const r = await abrirDia({ ...datos, campanas: c && !datos.campanas.includes(c) ? [...datos.campanas, c] : datos.campanas }, c, d, jornada);
      await recargar();
      if (r) irA(r.id, r.t);
    } catch (err) {
      setError('No se pudo cambiar el día: ' + api.textoError(err));
    } finally {
      setOcupado(false);
    }
  };
  if (!x && !prots.length && !excel.length) return null;
  return (
    <span className={'selector-dia' + (x ? ' on' : ' falta')} title={error || undefined}>
      <span className="k">{x ? 'Día del protocolo' : '¿De qué protocolo?'}</span>
      <select value={actualK} disabled={ocupado} aria-label="Día del protocolo" onChange={(e) => void elegir(e.currentTarget.value)}>
        {!x && <option value="">Elegir el día del protocolo…</option>}
        {prots.map((c) => {
          const hechos = etapasHechas(datos, c, false);
          const abiertas = new Set(datos.jornadas.filter((y) => y.campanaId === c.id && y.estado === 'abierta' && y.actividades.protocolo).map((y) => claveEtapa(y.actividades.protocolo!)));
          return (
            <optgroup key={c.id} label={c.nombre}>
              {ordenarDias(c.plan!.dias.filter((d) => d.prot)).map((d) => {
                const k = claveEtapa(d.prot!);
                return <option key={k} value={`${c.id}|${k}`}>{textoEtapa(d.prot!)} · {fmt(d.fecha)}{d.fecha === datos.hoy ? ' (hoy)' : ''}{abiertas.has(k) && `${c.id}|${k}` !== actualK ? ' · en la manga' : hechos.has(k) ? ' ✓' : ''}</option>;
              })}
            </optgroup>
          );
        })}
        {excel.length > 0 && (
          <optgroup label="Seguir un protocolo del Excel">
            {excel.map((p) => <option key={p.nombre} value={`x|${p.nombre}`}>{p.nombre} ({p.enCurso.toLowerCase()})</option>)}
          </optgroup>
        )}
      </select>
      {error && <span className="rojo-txt" style={{ fontSize: 12 }}>{error}</span>}
    </span>
  );
}

/** Protocolos del Excel en curso que se pueden seguir en la manga (en la lista de campañas). */
export function ProtocolosDelExcel({ datos, creada }: { datos: Datos; creada: (id: string) => Promise<void> }) {
  const lista = useMemo(() => protocolosDelExcel(datos), [datos.eventos, datos.campanas, datos.hoy]);
  const [error, setError] = useState('');
  const [ocupado, setOcupado] = useState('');
  if (!lista.length) return null;
  return (
    <div className="panel raya protocolos-excel" style={{ '--c': 'var(--acento)' } as CSSProperties}>
      <span className="etiqueta-seccion">Protocolos del Excel en curso</span>
      <span className="muted" style={{ fontSize: 14 }}>Para seguirlos en la manga: sus días (Día 8, IATF…) por grupo, y lo que se registre va al mismo trabajo de REPRODUCCIÓN.</span>
      {lista.map((p) => (
        <div key={p.nombre} className="linea" style={{ alignItems: 'center', padding: '6px 0' }}>
          <span style={{ display: 'flex', flexDirection: 'column' }}>
            <strong>{p.nombre}</strong>
            <span className="muted" style={{ fontSize: 13 }}>{p.tipo} · Desde el {fmt(p.desde)} · {num(p.animales + p.sinAplicar)} animales · {p.enCurso}</span>
          </span>
          <button className="boton chico primario" disabled={!!ocupado} onClick={async () => {
            setOcupado(p.nombre);
            setError('');
            try {
              const c = await seguirDelExcel(datos, p.nombre, p.tipo as 'IATF' | 'FIV');
              await creada(c.id);
            } catch (err) {
              setError('No se pudo: ' + api.textoError(err));
            } finally {
              setOcupado('');
            }
          }}>{ocupado === p.nombre ? 'Armando…' : 'Seguir en la manga'}</button>
        </div>
      ))}
      {error && <div className="aviso error"><span>{error}</span></div>}
    </div>
  );
}

/**
 * Un protocolo en su campaña: la línea de tiempo con cada día (etapa, grupo, fecha, si ya se hizo) y «Abrir en la
 * manga»; agregar un día de pre-servicio; y los números de cada día lado a lado.
 */
export function PanelProtocolo({ datos, campana: c, abrir, recargar }: { datos: Datos; campana: Campana; abrir: (d: DiaPlan) => void; recargar: () => Promise<void> }) {
  const prot = c.plan!.protocolo!;
  const dias = ordenarDias(c.plan!.dias.filter((d) => d.prot));
  const [nuevo, setNuevo] = useState<{ fecha: string; etapa: string } | null>(null);
  const [extra, setExtra] = useState<string | null>(null);
  const [error, setError] = useState('');
  const hechos = etapasHechas(datos, c);
  const hoyD = diaParaHoy(dias, datos.hoy, hechos);
  const jornadaDe = (d: DiaPlan) => datos.jornadas.filter((j) => j.campanaId === c.id && j.actividades.protocolo && claveEtapa(j.actividades.protocolo) === claveEtapa(d.prot!));
  const nPre = dias.filter((d) => d.prot!.tipo === 'preservicio').length;
  const guardarPlan = async (nd: DiaPlan[]) => {
    const o = ordenarDias(nd);
    await api.guardarCampana(datosCampanaCambio(c.id, { plan: { ...c.plan!, dias: o }, desde: o[0]?.fecha ?? c.desde, hasta: o[o.length - 1]?.fecha ?? c.hasta }));
    await recargar();
  };
  const agregar = async () => {
    if (!nuevo) return;
    const f = toDate(nuevo.fecha.trim());
    if (!f) { setError('Escribe la fecha como dd/mm/aaaa.'); return; }
    const etapa = nuevo.etapa.trim() || `Pre-servicio ${nPre + 1}`;
    if (dias.some((d) => d.prot!.tipo === 'preservicio' && d.prot!.etapa.toLowerCase() === etapa.toLowerCase())) { setError(`Ya hay un día «${etapa}».`); return; }
    try {
      await guardarPlan([...c.plan!.dias, diaDeEtapa({ etapa, grupo: '', tipo: 'preservicio' }, f)]);
      setNuevo(null);
      setError('');
    } catch (err) {
      setError('No se agregó: ' + api.textoError(err));
    }
  };
  return (
    <div className="panel protocolo-panel">
      <div className="fila" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
        <span className="etiqueta-seccion">Línea de tiempo del protocolo {prot.tipo}{prot.deExcel ? ' (empezó en el Excel)' : ''}</span>
        {c.estado === 'abierta' && hoyD && <button className="boton primario" onClick={() => abrir(hoyD)}>Abrir la manga: {textoEtapa(hoyD.prot!)}</button>}
      </div>
      <div className="linea-protocolo">
        {dias.map((d) => {
          const k = claveEtapa(d.prot!);
          const js = jornadaDe(d);
          const hecho = hechos.has(k);
          const est = d.fecha === datos.hoy ? 'hoy' : hecho ? 'hecho' : d.fecha < datos.hoy ? 'atrasado' : 'pendiente';
          return (
            <div key={k} className={'lp-dia ' + est + (hoyD && claveEtapa(hoyD.prot!) === k ? ' sugerido' : '')}>
              <span className="lp-f">{fmt(d.fecha)}</span>
              <strong className="lp-e">{d.prot!.etapa}</strong>
              {d.prot!.grupo && <span className="lp-g">{d.prot!.grupo}</span>}
              <span className="lp-s">{js.some((j) => j.estado === 'abierta') ? 'En la manga' : hecho ? 'Hecho' : est === 'hoy' ? 'Hoy' : est === 'atrasado' ? 'Sin datos' : 'Por venir'}</span>
              {d.trabajos.filter((t) => t.clase !== 'reproductivo').map((t) => (
                <span key={t.id} className="lp-x" title="Trabajo extra de este día">+ {nombreTrabajo(t)}
                  {c.estado === 'abierta' && <button type="button" aria-label={`Quitar ${nombreTrabajo(t)}`} onClick={async () => { if (window.confirm(`¿Quitar «${nombreTrabajo(t)}» de ${textoEtapa(d.prot!)}? Lo ya registrado se conserva.`)) { await quitarTrabajoDelDia(datos, c, k, t.id); await recargar(); } }}>×</button>}
                </span>
              ))}
              {c.estado === 'abierta' && <button className="boton mini" onClick={() => setExtra(extra === k ? null : k)}>+ Trabajo extra</button>}
              {c.estado === 'abierta' && <button className="boton mini" onClick={() => abrir(d)}>{js.some((j) => j.estado === 'abierta') ? 'Ir a la manga' : 'Abrir en la manga'}</button>}
              {d.prot!.tipo === 'preservicio' && !js.length && c.estado === 'abierta' && (
                <button className="boton mini" title="Dejar este día fuera del protocolo" onClick={async () => { if (window.confirm(`¿Dejar «${d.prot!.etapa}» del ${fmt(d.fecha)} fuera del protocolo?${hecho ? ' Lo que dice el Excel de ese día queda en la hoja de vida, pero no se compara.' : ''}`)) await guardarPlan(c.plan!.dias.filter((y) => y !== d)); }}>Quitar</button>
              )}
            </div>
          );
        })}
      </div>
      {extra && (() => {
        const d = dias.find((y) => claveEtapa(y.prot!) === extra);
        return d ? (
          <div className="extra-dia">
            <span className="etiqueta-seccion">Trabajo extra para {textoEtapa(d.prot!)} ({fmt(d.fecha)}): para todas las de ese día</span>
            <AgregarAislado productos={datos.productos} titulo="Qué trabajo extra" boton="Agregar a todo el día" cerrar={() => setExtra(null)} agregar={async (t) => {
              try { await agregarTrabajoAlDia(datos, c, extra, t); await recargar(); setExtra(null); } catch (err) { setError('No se agregó: ' + api.textoError(err)); }
            }} />
          </div>
        ) : null;
      })()}
      {c.estado === 'abierta' && (nuevo ? (
        <div className="fila" style={{ gap: 8, alignItems: 'flex-end' }}>
          <label className="campo">Nombre del día<input value={nuevo.etapa} placeholder={`Pre-servicio ${nPre + 1}`} onChange={(e) => setNuevo({ ...nuevo, etapa: e.currentTarget.value })} aria-label="Nombre del día" /></label>
          <label className="campo">Fecha<input value={nuevo.fecha} placeholder="dd/mm/aaaa" style={{ fontFamily: 'var(--mono)', maxWidth: 150 }} onChange={(e) => setNuevo({ ...nuevo, fecha: e.currentTarget.value })} onKeyDown={(e) => { if (e.key === 'Enter') void agregar(); }} aria-label="Fecha del día" /></label>
          <button className="boton chico primario" onClick={() => void agregar()}>Agregar</button>
          <button className="boton chico" onClick={() => { setNuevo(null); setError(''); }}>Cancelar</button>
        </div>
      ) : (
        <div className="fila" style={{ gap: 8 }}>
          <button className="boton chico" onClick={() => setNuevo({ fecha: fmt(sumarDias(dias.find((d) => d.prot!.tipo === 'dia0')?.fecha ?? datos.hoy, -7)), etapa: '' })}>+ Agregar un día de pre-servicio</button>
          <span className="suave">Solo si este protocolo lleva pre-servicios. Cada día se trabaja con un solo grupo; la manga reconoce el grupo de cada vaca.</span>
        </div>
      ))}
      {error && <div className="aviso error" onClick={() => setError('')}><span>{error}</span></div>}
      <ComparacionProtocolo datos={datos} programa={prot.programa} dias={c.plan!.dias} />
    </div>
  );
}

/** Los números de cada día del protocolo, lado a lado, y del Día 0 a la preñez por grupo. */
export function ComparacionProtocolo({ datos, programa, dias, eventos, porId: porIdP, hoy: hoyP, titulo = true, soloTrabajadas = false }: {
  datos?: Datos; programa: string; dias: DiaPlan[]; eventos?: EventoRepro[]; porId?: Map<string, Animal>; hoy?: string; titulo?: boolean;
  /** REPRODUCCIÓN: solo las trabajadas de cada día (sin asistencias, refugo ni descartes). */
  soloTrabajadas?: boolean;
}) {
  const hoy = hoyP ?? datos?.hoy ?? '';
  const evs = useMemo(() => (eventos ?? datos?.eventos ?? []).filter((e) => e.programa === programa).map(aProt), [eventos, datos?.eventos, programa]);
  const porId = useMemo(() => porIdP ?? new Map((datos?.animales ?? []).map((a) => [a.id, a])), [porIdP, datos?.animales]);
  const cuenta = (id: string) => !conBaja(porId.get(id));
  // las listas de los días que están abiertos en la manga (todavía sin «No asistió»)
  const listas = useMemo(() => {
    const m = new Map<string, number>();
    if (!datos) return m;
    const c = campanaDelPrograma(datos.campanas, programa);
    if (!c) return m;
    for (const j of datos.jornadas) {
      if (j.campanaId !== c.id || !j.actividades.protocolo || j.estado !== 'abierta') continue;
      const k = claveEtapa(j.actividades.protocolo);
      m.set(k, Math.max(m.get(k) ?? 0, j.alcance.animales.filter(cuenta).length));
    }
    return m;
  }, [datos?.jornadas, datos?.campanas, programa, porId]);
  const cols = useMemo(() => compararDias(dias, evs, hoy, cuenta, listas), [dias, evs, hoy, listas, porId]);
  const embudo = useMemo(() => embudoGrupos(dias, evs, programa, cuenta), [dias, evs, programa, porId]);
  const nBaja = useMemo(() => new Set(evs.map((e) => e.animal).filter((a) => !cuenta(a))).size, [evs, porId]);
  const r0 = useMemo(() => (cols.filter((c) => c.etapa.tipo === 'dia0').length > 1 ? refugoDia0(evs.filter((e) => cuenta(e.animal)).map((e) => ({ ...e, donante: '', sexoFeto: '' }))) : null), [cols, evs]);
  if (!cols.length) return null;
  const hayD0 = cols.some((c) => c.calif);
  const califs = ['Buena', 'Regular', 'Refugo', 'Descarte'].filter((k) => cols.some((c) => (c.calif?.[k] ?? 0) > 0));
  const toros = [...new Set(cols.flatMap((c) => c.servicios?.porToro.map(([t]) => t) ?? []))];
  const hayServ = cols.some((c) => c.servicios);
  const n = (v: number | null | undefined, c: { estado: string }) => (c.estado === 'pendiente' && !v ? '' : v ? num(v) : '—');
  const fila = (t: string, f: (c: (typeof cols)[number]) => ReactNode, cls = '') => (
    <tr key={t} className={cls}><th scope="row">{t}</th>{cols.map((c) => <td key={c.clave} className={'num ' + c.estado}>{f(c)}</td>)}</tr>
  );
  return (
    <div className="comparar-protocolo">
      {titulo && <span className="etiqueta-seccion">Cada día del protocolo, lado a lado</span>}
      {nBaja > 0 && <span className="suave" style={{ color: 'var(--rojo-texto)' }}>Sin contar {num(nBaja)} con baja (siguen en la historia, no cuentan).</span>}
      <div className="tabla-scroll">
        <table className="tabla comparar">
          <thead>
            <tr><th />{cols.map((c) => <th key={c.clave} className={c.estado}><span className="e">{c.etapa.etapa}</span>{c.etapa.grupo && <span className="g">{c.etapa.grupo}</span>}<span className="f">{fmt(c.fecha)}</span><span className={'s ' + c.estado}>{estadoTxt(c.estado)}</span></th>)}</tr>
          </thead>
          <tbody>
            {!soloTrabajadas && fila('En lista', (c) => n(c.enLista, c), 'fuerte')}
            {!soloTrabajadas && fila('Vinieron', (c) => n(c.vinieron, c), 'fuerte')}
            {fila('Trabajadas', (c) => n(c.trabajadas, c), soloTrabajadas ? 'ok fuerte' : 'ok')}
            {!soloTrabajadas && fila('Vino sin aplicar', (c) => n(c.sinAplicar, c))}
            {!soloTrabajadas && cols.some((c) => c.otroGrupo) && fila('Vinieron sin ser de este día', (c) => n(c.otroGrupo, c), 'sub')}
            {!soloTrabajadas && fila('Refugadas', (c) => n(c.refugadas, c))}
            {!soloTrabajadas && fila('Se pasó', (c) => n(c.sePaso, c))}
            {!soloTrabajadas && fila('No asistió', (c) => n(c.noAsistieron, c), 'falta')}
            {!soloTrabajadas && cols.some((c) => c.pasaron) && fila('Pasaron a otro protocolo', (c) => n(c.pasaron, c), 'sub')}
            {!soloTrabajadas && fila('Refugo', (c) => (c.refugo ? `${num(c.refugo.n)} · ${num(c.refugo.pct, 1)} %` : ''), 'fuerte')}
            {hayD0 && califs.filter((k) => !soloTrabajadas || k === 'Buena' || k === 'Regular').map((k) => fila(`Calificación: ${k}`, (c) => (c.calif ? n(c.calif[k] ?? 0, c) : ''), 'sub'))}
            {hayServ && fila(dias.some((d) => d.prot?.tipo === 'transferencia') ? 'Servidas (inseminadas o transferidas)' : 'Inseminadas', (c) => (c.servicios ? n(c.servicios.total, c) : ''), 'ok fuerte')}
            {hayServ && toros.map((t) => fila(`Toro ${t}`, (c) => { const x = c.servicios?.porToro.find(([y]) => y === t); return c.servicios ? (x ? num(x[1]) : '—') : ''; }, 'sub'))}
          </tbody>
        </table>
      </div>
      {(() => {
        // v0.9.14: las observaciones de cada día (texto libre anotado en la manga: «Perdió implante»…)
        const porDia = cols.map((c) => ({
          c, l: evs.filter((e) => deEtapa(e, c.etapa) && /Observación: /.test(e.detalle)).map((e) => ({ e, a: porId.get(e.animal), t: /Observación: ([^·]+)/.exec(e.detalle)![1].trim() })),
        })).filter((x) => x.l.length);
        if (!porDia.length) return null;
        return (
          <div className="obs-dias">
            <span className="etiqueta-seccion">Observaciones de cada día</span>
            {porDia.map(({ c, l }) => (
              <div key={c.clave} className="obs-dia">
                <strong>{textoEtapa(c.etapa)} · {fmt(c.fecha)} ({num(l.length)})</strong>
                <ul>{l.map(({ e, a, t }) => <li key={e.id}>{a ? <ChipAnimal a={a} /> : e.animal}<span className="t">{t}</span></li>)}</ul>
              </div>
            ))}
          </div>
        );
      })()}
      {!soloTrabajadas && r0 && r0.vinieron > 0 && <span className="refugo-total">Refugo del Día 0 de todo el protocolo (cada vaca una vez): <strong>{num(r0.refugadas)} de {num(r0.vinieron)} ({num((r0.refugadas * 100) / r0.vinieron, 1)} %)</strong></span>}
      {!soloTrabajadas && <span className="suave">Refugo = las que vinieron y no entraron (vino sin aplicar o refugada) sobre las que vinieron; no cuentan las que vinieron sin ser de ese día (en el Día 0, las que entraron en otro grupo; después, las de otro grupo, refugadas o que ya salieron del protocolo). «No asistió» se cuenta cuando la jornada de ese día termina: la que falta a un día después del Día 0 sale del protocolo y ya no está en la lista de los días que siguen (si no era el día del servicio, la manga avisa que hay que retirarle el implante). La que se trabajó en el día de otro protocolo pasa a ese.</span>}
      {embudo.length > 0 && embudo.some((g) => g.entraron) && (
        <>
          <span className="etiqueta-seccion" style={{ marginTop: 8 }}>Del Día 0 a la preñez{embudo.length > 1 ? ', por grupo' : ''}</span>
          <div className="tabla-scroll">
            <table className="tabla comparar embudo">
              <thead>
                <tr>
                  <th>Grupo</th><th>Día 0</th><th className="num">Entraron</th>
                  {[...new Set(embudo.flatMap((g) => g.dias.map((d) => d.etapa)))].map((e) => <th key={e} className="num">{e}</th>)}
                  <th className="num">Servidas</th><th className="num">Preñadas</th><th className="num">Vacías</th><th className="num">Sin diagnóstico</th><th className="num">% preñez</th>
                </tr>
              </thead>
              <tbody>
                {embudo.map((g) => (
                  <tr key={g.grupo || 'unico'}>
                    <td>{g.grupo || 'Todas'}</td><td>{fmt(g.dia0)}</td><td className="num"><strong>{num(g.entraron)}</strong></td>
                    {[...new Set(embudo.flatMap((x) => x.dias.map((d) => d.etapa)))].map((e) => { const d = g.dias.find((x) => x.etapa === e); return <td key={e} className="num">{d && d.fecha > hoy && !d.trabajadas ? <span className="suave">{fmt(d.fecha).slice(0, 5)}</span> : d ? <>{num(d.trabajadas)}{d.perdidas > 0 && d.trabajadas > 0 ? <span className="suave"> (−{num(d.perdidas)})</span> : null}</> : '—'}</td>; })}
                    <td className="num">{num(g.servidas)}</td><td className="num">{num(g.prenadas)}</td><td className="num">{num(g.vacias)}</td><td className="num">{num(g.sinDiagnostico)}</td>
                    <td className="num"><strong>{g.servidas && g.prenadas + g.vacias ? `${num((g.prenadas * 100) / (g.prenadas + g.vacias), 1)} %` : '—'}</strong></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <span className="suave">Entre paréntesis, las que entraron en el Día 0 y no se trabajaron ese día. % preñez = preñadas sobre las diagnosticadas.</span>
        </>
      )}
    </div>
  );
}

/** Los días de un protocolo: el plan de su campaña si se sigue en la app; si no, armados con lo que dice el Excel. */
export function useDiasProtocolo(programa: string, tipo: 'IATF' | 'FIV', eventos: EventoRepro[]): DiaPlan[] {
  const campanas = useContext(CampanasProtocolo);
  const c = campanaDelPrograma(campanas, programa);
  return useMemo(() => c?.plan?.dias ?? protocoloDesdeExcel(programa, tipo, eventos.map(aProt)).dias, [c, programa, tipo, eventos]);
}

/** En REPRODUCCIÓN: la comparación de un trabajo IATF o FIV, solo con lo trabajado (pedido del 27/10/2026). */
export function ComparacionTrabajo({ programa, tipo, eventos, porId, hoy }: { programa: string; tipo: 'IATF' | 'FIV'; eventos: EventoRepro[]; porId: Map<string, Animal>; hoy: string }) {
  const dias = useDiasProtocolo(programa, tipo, eventos);
  return <ComparacionProtocolo programa={programa} dias={dias} eventos={eventos} porId={porId} hoy={hoy} soloTrabajadas />;
}

/**
 * Armar las fechas de un protocolo nuevo (en el formulario de la campaña): el Día 0 de cada grupo, los días de la
 * plantilla (se pueden cambiar) y los pre-servicios que se quieran agregar.
 */
export function ArmarProtocolo({ tipo, hoy, armar }: { tipo: 'IATF' | 'FIV'; hoy: string; armar: (dias: DiaPlan[], p: Omit<ProtocoloCampana, 'programa'>) => void }) {
  const [grupos, setGrupos] = useState<{ nombre: string; f: string }[]>([{ nombre: 'Grupo 1', f: fmt(hoy) }]);
  const [pasos, setPasos] = useState<PasoPlantilla[]>(() => PLANTILLAS[tipo].map((p) => ({ ...p, etapa: p.tipo === 'dia' && p.dias === 8 ? RETIRO_IMPLANTES : p.etapa })));
  const [pre, setPre] = useState<{ etapa: string; dias: string }[]>([]);
  const [error, setError] = useState('');
  const [listo, setListo] = useState('');
  const hacer = () => {
    const gs: GrupoProtocolo[] = [];
    for (const g of grupos) {
      const f = toDate(g.f.trim());
      if (!f) { setError(`${g.nombre || 'Grupo'}: escribe la fecha del Día 0 como dd/mm/aaaa.`); return; }
      gs.push({ nombre: g.nombre.trim() || `Grupo ${gs.length + 1}`, dia0: f });
    }
    const ps = pre.map((p, i) => ({ etapa: p.etapa.trim() || `Pre-servicio ${i + 1}`, dias: Number(p.dias) }));
    if (ps.some((p) => !Number.isFinite(p.dias) || p.dias <= 0)) { setError('Pre-servicio: escribe cuántos días antes del Día 0 (un número).'); return; }
    setError('');
    const dias = diasDePlantilla(pasos, gs, ps);
    armar(dias, { tipo, deExcel: false, grupos: gs.length > 1 ? gs : gs.map((g) => ({ ...g, nombre: '' })) });
    setListo(`Listo: ${num(dias.length)} fechas. Puedes cambiarlas abajo.`);
  };
  return (
    <div className="armar-protocolo panel raya">
      <span className="etiqueta-seccion">Armar las fechas del protocolo {tipo}</span>
      <div className="ap-fila">
        <span className="k">Fecha del Día 0</span>
        {grupos.map((g, i) => (
          <span key={i} className="ap-grupo">
            <input value={g.nombre} aria-label={`Nombre del grupo ${i + 1}`} onChange={(e) => setGrupos(grupos.map((x, k) => (k === i ? { ...x, nombre: e.currentTarget.value } : x)))} style={{ maxWidth: 150 }} />
            <input value={g.f} placeholder="dd/mm/aaaa" aria-label={`Día 0 del grupo ${i + 1}`} style={{ fontFamily: 'var(--mono)', maxWidth: 130 }} onChange={(e) => setGrupos(grupos.map((x, k) => (k === i ? { ...x, f: e.currentTarget.value } : x)))} />
            {grupos.length > 1 && <button type="button" className="boton mini" onClick={() => setGrupos(grupos.filter((_, k) => k !== i))}>×</button>}
          </span>
        ))}
        <button type="button" className="boton chico" onClick={() => { const u = toDate(grupos[grupos.length - 1]?.f.trim() ?? ''); setGrupos([...grupos, { nombre: `Grupo ${grupos.length + 1}`, f: fmt(u ? sumarDias(u, 1) : hoy) }]); }}>+ Otro grupo</button>
      </div>
      <div className="ap-fila">
        <span className="k">Días desde el Día 0</span>
        {pasos.filter((p) => p.tipo !== 'dia0').map((p) => (
          <label key={p.tipo + p.dias} className="ap-paso">{p.etapa.replace(/\s*\(Día \d+\)$/, '')}
            <input type="number" min={1} value={p.dias} aria-label={`Días de ${p.etapa}`} style={{ maxWidth: 70 }}
              onChange={(e) => { const v = Number(e.currentTarget.value); setPasos(pasos.map((x) => (x === p ? { ...x, dias: v, etapa: x.tipo === 'dia' && !/\(Día \d+\)/.test(x.etapa) ? `Día ${v}` : x.etapa.replace(/\(Día \d+\)/, `(Día ${v})`) } : x))); }} />
          </label>
        ))}
      </div>
      <div className="ap-fila">
        <span className="k">Pre-servicios (opcional)</span>
        {pre.map((p, i) => (
          <span key={i} className="ap-grupo">
            <input value={p.etapa} placeholder={`Pre-servicio ${i + 1}`} aria-label={`Nombre del pre-servicio ${i + 1}`} style={{ maxWidth: 150 }} onChange={(e) => setPre(pre.map((x, k) => (k === i ? { ...x, etapa: e.currentTarget.value } : x)))} />
            <input value={p.dias} aria-label={`Días antes del Día 0 del pre-servicio ${i + 1}`} style={{ maxWidth: 60 }} onChange={(e) => setPre(pre.map((x, k) => (k === i ? { ...x, dias: e.currentTarget.value } : x)))} />
            <span className="suave">días antes</span>
            <button type="button" className="boton mini" onClick={() => setPre(pre.filter((_, k) => k !== i))}>×</button>
          </span>
        ))}
        <button type="button" className="boton chico" onClick={() => setPre([...pre, { etapa: '', dias: '7' }])}>+ Pre-servicio</button>
      </div>
      <div className="fila" style={{ gap: 8, alignItems: 'center' }}>
        <button type="button" className="boton primario chico" onClick={hacer}>Armar las fechas</button>
        {listo && <span className="ok-txt">{listo}</span>}
        {error && <span className="rojo-txt">{error}</span>}
      </div>
    </div>
  );
}

/** La lista del día de un protocolo (para la banda de la manga y el Avance). */
export function situacionDelPrograma(datos: Datos, programa: string) {
  return situacionesDia0(datos.eventos.filter((e) => e.programa === programa).map(aProt), programa);
}

/** Las que salieron del protocolo: no vinieron a un día (después del Día 0) o se pasaron a otro protocolo (17/11/2026). */
export function fueraDelPrograma(datos: Pick<Datos, 'eventos'>, programa: string, sit?: ReturnType<typeof situacionesDia0>) {
  const evs = datos.eventos.filter((e) => e.programa === programa).map(aProt);
  return fueraDelProtocolo(evs, sit ?? situacionesDia0(evs, programa));
}
export { listaDelDia };
