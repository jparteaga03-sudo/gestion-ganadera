// Avance de una jornada: cuántos están en lista, cuántos vinieron y quiénes faltan (por lote), lo que se cargó, y cada
// pasada con la opción de anularla. Se baja a Excel.
import { useMemo, useState } from 'react';
import type { Jornada } from '../../../packages/reglas/src/jornada.ts';
import { CALIF_OPCIONES, aisladosDeJornada, califConMotivo, enHorario, enLista, leerHora, resumirJornada } from '../../../packages/reglas/src/jornada.ts';
import type { AisladoJornada } from '../../../packages/reglas/src/jornada.ts';
import type { Pasada } from '../../../packages/reglas/src/jornada.ts';
import { pasadaTrabajada } from '../../../packages/reglas/src/campanas.ts';
import type { Animal } from '../../datos/tipos.ts';
import { fmt } from '../../../packages/reglas/src/texto.ts';
import type { Datos } from '../../App.tsx';
import * as api from '../../datos/api.ts';
import { excelLista, nombreArchivo } from '../../datos/exportarSanidad.ts';
import { num } from '../../util.ts';
import { textoCuenta } from '../../componentes/marcaBaja.ts';
import TablaDatos from '../../componentes/TablaDatos.tsx';
import { ChipAnimal, textoAnimal } from '../Identidad.tsx';
import { pct } from '../repro/comun.tsx';
import { BotonExcel } from '../sanidad/comun.tsx';
import { resumenPasada } from './Manga.tsx';
import { useAlertasManga } from './AlertasManga.tsx';
import { cargasDe, esJornadaDia0, trabajosDe } from '../../../packages/reglas/src/tipoTrabajo.ts';
import { abrirInformeLeche } from '../leche/informe.ts'; // v0.9.4 informe del control lechero
import { turnosControl } from '../../../packages/reglas/src/leche.ts';
import { ComparacionProtocolo } from './Protocolo.tsx';
import { textoEtapa } from '../../../packages/reglas/src/protocolo.ts';
import { animalesEnFecha, faltasDeJornada, textoHace } from '../../../packages/reglas/src/asistencias.ts';
import { useCambiosTropa, usePresencias } from '../../datos/asistencias.ts';
import FaltanJornada from './FaltanJornada.tsx';
import { activosDe, otrosProtocolos, textoPertenece } from '../../datos/protocolosActivos.ts';
import { textoProtocoloActivo } from '../../../packages/reglas/src/protocolo.ts';

interface Props {
  datos: Datos;
  jornada: Jornada;
  recargar: () => Promise<void>;
  irManga: () => void;
  volver: () => void;
}

export default function Avance({ datos, jornada: j, recargar, irManga, volver }: Props) {
  const [aviso, setAviso] = useState('');
  const porId = useMemo(() => new Map(datos.animales.map((a) => [a.id, a])), [datos.animales]);
  const suyas = useMemo(() => datos.pasadas.filter((p) => p.jornadaId === j.id).sort((x, y) => x.orden - y.orden), [datos.pasadas, j.id]);
  // 19/11/2026: los trabajos aislados no suman en «trabajadas»: se detallan aparte (qué se hizo y a quién)
  const aislados = useMemo(() => aisladosDeJornada(j, suyas), [j, suyas]);
  // v0.9.22: cada animal en la tropa que tenía el día de la jornada (al terminarla, los que se dividieron cambiaron de tropa)
  const { cambios } = useCambiosTropa(datos);
  const animalesDia = useMemo(() => animalesEnFecha(datos.animales, j.fecha, cambios), [datos.animales, j.fecha, cambios]);
  const r = useMemo(() => resumirJornada(j, suyas, animalesDia), [j, suyas, animalesDia]);
  const faltasTropa = useMemo(() => faltasDeJornada(j, suyas, animalesDia), [j, suyas, animalesDia]);
  const { ultima } = usePresencias(datos);
  const pct0 = r.enLista ? pct(r.vinieron - r.fueraDeLista, r.enLista) : '—';
  const conLeche = useMemo(() => cargasDe(trabajosDe(j)).leche, [j]);
  // v0.9.5 turnos del control lechero: ¿vinieron las mismas vacas a la mañana y a la tarde?
  const turnos = useMemo(() => (conLeche ? turnosControl(suyas.filter((p) => !p.datos.noTrab || p.datos.noTrab.refugo).map((p) => ({ animalId: p.animalId, am: p.datos.leche?.am ?? null, pm: p.datos.leche?.pm ?? null, seca: !!p.datos.leche?.seca }))) : null), [conLeche, suyas]);
  const litrosTxt = (n: number) => `${num(n, 1).replace(',0', '')} L`;

  const anular = async (id: string) => {
    if (!window.confirm('¿Anular esta pasada? Queda registrada como anulada y se quita de la hoja de vida.')) return;
    try {
      await api.anularPasada(id, 'desde el avance');
      await recargar();
    } catch (err) {
      setAviso('No se pudo anular: ' + api.textoError(err));
    }
  };

  return (
    <div className="pagina" style={{ gap: 12 }}>
      <div className="fila" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
          <h1 style={{ margin: 0 }}>{j.nombre}</h1>
          <span className="muted">Avance · {fmt(j.fecha)}{j.estado === 'cerrada' ? ' · Cerrada' : ''}</span>
        </div>
        <div className="fila" style={{ gap: 8 }}>
          <BotonExcel texto="Descargar Excel de la jornada" armar={() => ({
            nombre: nombreArchivo(j.nombre, datos.hoy),
            datos: excelLista([
              {
                nombre: 'Pasadas',
                titulos: ['Hora', 'Calificación', 'Peso (kg)', 'Condición corporal', 'No se trabajó (motivo)', 'Nota', 'Observación', 'Fuera de lista', 'Leído por', 'Qué se cargó', 'Protocolo activo'],
                filas: suyas.map((p) => ({
                  a: porId.get(p.animalId),
                  resto: [p.hora, p.datos.calif ?? '', p.datos.peso ?? '', p.datos.cc ?? '', p.datos.noTrab && !p.datos.noTrab.refugo ? p.datos.noTrab.motivo : p.datos.noTrab?.refugo ? `${p.datos.calif ?? 'Refugo'}: ${p.datos.noTrab.motivo}` : '', p.datos.nota, p.datos.obs ?? '', p.datos.fueraDeLista ? 'Sí' : '', p.datos.por, cargadoEn(datos, j, p), protocoloActivoTxt(datos, p.animalId)],
                })),
              },
              {
                nombre: 'Dados de baja', titulos: ['Hora', 'Raza', 'Categoría', 'Baja', 'Destino', 'Comprador', 'Peso (kg)'],
                filas: r.bajas.map((b) => { const a = porId.get(b.animalId); return { a, resto: [b.hora, a?.raza ?? '', a?.categoria ?? '', b.tipo, a?.bajaDestino ?? '', a?.bajaComprador ?? '', b.peso ?? ''] }; }),
              },
              {
                nombre: 'Trabajos aislados', titulos: ['Hora', 'Tropa', 'Trabajo aislado', 'Lo que se registró', 'Trabajada en la jornada'],
                filas: aislados.map((x) => ({ a: porId.get(x.animalId), resto: [x.hora, porId.get(x.animalId)?.lote ?? '', x.trabajo, x.detalle, x.soloAislado ? 'No (solo el trabajo aislado)' : 'Sí'] })),
              },
              {
                nombre: 'Faltan', titulos: ['Tropa ese día', 'De la lista', 'Última vez en la manga', 'En qué trabajo', 'Hace'],
                filas: faltasTropa.faltan.map((f) => { const u = ultima.get(f.animalId); return { a: porId.get(f.animalId), resto: [f.tropa, f.deLaLista ? 'Sí' : 'No (otra tropa que vino)', { fecha: u?.fecha ?? null }, u?.trabajo ?? 'Nunca pasó por la manga', textoHace(u?.fecha, datos.hoy)] }; }),
              },
            ]),
          })} />
          {conLeche && r.leche.enProduccion + r.leche.secas > 0 && <button className="boton chico primario" onClick={() => abrirInformeLeche(datos, j.fecha, j.nombre)}>Informe del control lechero (PDF)</button>}
          {j.estado === 'abierta' && <button className="boton chico primario" onClick={irManga}>Ir a la manga</button>}
          <button className="boton chico" onClick={volver}>Volver</button>
        </div>
      </div>
      {aviso && <div className="aviso error" onClick={() => setAviso('')}><span>{aviso}</span></div>}
      <div className="rejilla">
        <div className="tarjeta dato"><span className="etiqueta">En lista</span><span className="valor">{num(r.enLista)}</span><span className="detalle">{j.alcance.lotes.length ? j.alcance.lotes.join(', ') : j.alcance.animales?.length || j.campanaId ? 'animales elegidos' : 'todos los activos'}</span></div>
        <div className="tarjeta dato"><span className="etiqueta">Vinieron</span><span className="valor">{num(r.vinieron)}</span><span className="detalle">{pct0} de la lista{r.fueraDeLista ? ` · ${num(r.fueraDeLista)} fuera de lista` : ''}{r.conBaja.length ? ` · Sin contar ${num(r.conBaja.length)} con baja` : ''}</span></div>
        <div className="tarjeta dato"><span className="etiqueta">{j.actividades.protocolo ? 'Vinieron del protocolo' : 'Vinieron de la lista'}</span><span className="valor">{num(r.vinieronDeLista)}</span><span className="detalle">De las {num(r.enLista)} de la lista, aunque todavía no se les haya cargado nada{r.vinieron > r.vinieronDeLista ? ` · ${num(r.vinieron - r.vinieronDeLista)} vinieron sin ser de la lista` : ''}</span></div>
        <div className="tarjeta dato"><span className="etiqueta">Faltan</span><span className="valor" style={{ color: r.faltan.length ? 'var(--rojo)' : undefined }}>{num(r.faltan.length)}</span><span className="detalle">En lista y todavía no pasaron{faltasTropa.faltan.length > r.faltan.length ? ` · ${num(faltasTropa.faltan.length - r.faltan.length)} más de las otras tropas que vinieron` : ''}</span></div>
        {conLeche && <div className="tarjeta dato"><span className="etiqueta">Leche del día</span><span className="valor">{num(r.leche.litros, 1)} L</span><span className="detalle">{num(r.leche.enProduccion)} en producción · {num(r.leche.secas)} secas{r.leche.promedio !== null ? ` · ${num(r.leche.promedio, 1)} L por vaca` : ''}</span></div>}
        <div className="tarjeta dato"><span className="etiqueta">Trabajadas</span><span className="valor">{num(r.trabajadas)}</span><span className="detalle">{r.dia0 ? 'Calificadas Buena o Regular: entran al protocolo' : [`${num(r.noTrabajadas)} no se trabajaron (con motivo)`, r.soloVinieron ? `${num(r.soloVinieron)} solo vinieron (asistencia, sin hacerles nada)` : '', r.enLista && r.enLista < r.vinieron + r.faltan.length ? `${num(r.vinieronDeLista)} de las ${num(r.enLista)} de la lista vinieron` : '', aislados.length ? `${num(new Set(aislados.map((x) => x.animalId)).size)} con trabajo aislado (no suman, ver abajo)` : ''].filter(Boolean).join(' · ')}</span></div>
        {r.dia0 && <div className="tarjeta dato"><span className="etiqueta">Refugadas</span><span className="valor" style={{ color: r.refugadas ? 'var(--rojo)' : undefined }}>{num(r.refugadas)}</span><span className="detalle">{r.vinieron ? `${pct(r.refugadas, r.trabajadas + r.refugadas)} de las que vinieron a trabajarse` : ''}{r.noTrabajadas ? ` · ${num(r.noTrabajadas)} no se trabajaron` : ''}{r.sinEntrarLista.length ? ` · ${num(r.sinEntrarLista.length)} vinieron sin calificar (no entran al protocolo y no son refugo)` : ''}</span></div>}
        {j.actividades.calif && !r.dia0 && <div className="tarjeta dato"><span className="etiqueta">Calificación</span><span className="valor">{num((r.porCalif.Buena ?? 0) + (r.porCalif.Regular ?? 0))}</span><span className="detalle">Entran a servicio · {num(r.refugadas)} refugo · {num(r.descartes)} descarte</span></div>}
        {r.bajas.length > 0 && <div className="tarjeta dato"><span className="etiqueta">Dados de baja hoy</span><span className="valor" style={{ color: 'var(--rojo)' }}>{num(r.bajas.length)}</span><span className="detalle">{[...r.bajas.reduce((m, b) => m.set(b.tipo, (m.get(b.tipo) ?? 0) + 1), new Map<string, number>())].map(([t, n]) => `${t}: ${num(n)}`).join(' · ')}{r.bajas.some((b) => b.peso !== null) ? ` · ${num(r.bajas.reduce((t, b) => t + (b.peso ?? 0), 0), 1)} kg en total` : ''}</span></div>}
        {j.actividades.peso && <div className="tarjeta dato"><span className="etiqueta">Pesadas</span><span className="valor">{num(r.pesados)}</span><span className="detalle">{r.promedio !== null ? `promedio ${num(r.promedio, 1)} kg` : ''}</span></div>}
      </div>

      {r.dia0 && r.refugadasLista.length > 0 && <ListaRefugadas lista={r.refugadasLista} porId={porId} pasadas={suyas} />}
      <BajasDeLaJornada lista={r.bajas} porId={porId} />
      <AisladosDeLaJornada lista={aislados} porId={porId} />
      <NotasDeLaJornada pasadas={suyas} porId={porId} />

      {(() => {
        // v0.9.13: en un día de protocolo, los números de todos sus días lado a lado
        const c = j.actividades.protocolo ? datos.campanas.find((x) => x.id === j.campanaId) : undefined;
        if (!c?.plan?.protocolo) return null;
        return (
          <div className="panel">
            <span className="etiqueta-seccion">{c.nombre}: hoy es {textoEtapa(j.actividades.protocolo!)}</span>
            <ComparacionProtocolo datos={datos} programa={c.plan.protocolo.programa} dias={c.plan.dias} titulo={false} />
          </div>
        );
      })()}

      {turnos && (
        <div className="panel turnos-leche">
          <span className="etiqueta-seccion">Turnos del control lechero</span>
          <div className="turnos-cifras">
            <div><span className="n">{num(turnos.manana)}</span><span className="t">Vacas en la mañana</span></div>
            <div><span className="n">{num(turnos.tarde)}</span><span className="t">Vacas en la tarde</span></div>
            <div><span className="n">{num(turnos.ambos)}</span><span className="t">En los dos turnos{turnos.secas ? ` (${num(turnos.secas)} secas)` : ''}</span></div>
          </div>
          {turnos.distinto
            ? <div className="aviso atencion"><strong>⚠ No vino la misma cantidad de vacas: {num(turnos.manana)} en la mañana y {num(turnos.tarde)} en la tarde.</strong></div>
            : (turnos.faltoTarde.length || turnos.faltoManana.length)
              ? <div className="aviso atencion"><strong>⚠ La misma cantidad de vacas, pero no son las mismas: revisa las de abajo.</strong></div>
              : turnos.ambos > 0 && <div className="aviso ok"><span>✓ Todas las vacas que vinieron tienen los dos turnos.</span></div>}
          <div className="turnos-listas">
            {([['Faltó en la tarde', turnos.faltoTarde, 'mañana'], ['Faltó en la mañana', turnos.faltoManana, 'tarde']] as const).map(([t, l, turno]) => (
              <div key={t}>
                <span className="etiqueta-seccion">{t}: {num(l.length)}</span>
                {l.length ? (
                  <ul>{l.map((x) => { const a = porId.get(x.animalId); return <li key={x.animalId}>{a ? <ChipAnimal a={a} /> : x.animalId}<span className="suave"> · {a?.lote || 'sin tropa'} · {turno} {litrosTxt(x.litros)}</span></li>; })}</ul>
                ) : <span className="suave">Ninguna.</span>}
              </div>
            ))}
            <div>
              <span className="etiqueta-seccion">No vinieron a ningún turno: {num(r.faltan.length + turnos.sinLitros.length)}</span>
              <span className="suave" style={{ display: 'block' }}>{num(r.faltan.length)} de la lista no pasaron por la manga{turnos.sinLitros.length ? ` · ${num(turnos.sinLitros.length)} pasaron sin litros anotados` : ''}. Están en «Faltan».</span>
              {turnos.sinLitros.length > 0 && <ul>{turnos.sinLitros.map((id) => { const a = porId.get(id); return <li key={id}>{a ? <ChipAnimal a={a} /> : id}<span className="suave"> · Pasó sin litros</span></li>; })}</ul>}
            </div>
          </div>
        </div>
      )}

      {j.actividades.calif && (
        <div className="panel">
          <span className="etiqueta-seccion">Calificaciones ({num(Object.values(r.porCalif).reduce((a, n) => a + n, 0))} calificadas)</span>
          <div className="califs-avance">
            {[...CALIF_OPCIONES, ...(r.porCalif['Preñada'] ? ['Preñada'] : [])].map((c) => {
              const n = r.porCalif[c] ?? 0;
              const mot = Object.entries(r.motivosPorCalif[c] ?? {}).sort((x, y) => y[1] - x[1]);
              const verLista = califConMotivo(c);
              return (
                <div key={c} className={'calif-avance c-' + c.toLowerCase()}>
                  <div className="cab"><span className="nom">{c.toUpperCase()}</span><span className="n">{num(n)}</span></div>
                  <span className="suave">{r.vinieron ? pct(n, r.vinieron - r.noTrabajadas || 1) + ' de las trabajadas' : ''}</span>
                  {verLista && (mot.length
                    ? <ul>{mot.map(([m, k]) => <li key={m}><span>{m}</span><b>{num(k)}</b></li>)}</ul>
                    : <span className="suave">Sin {c === 'Descarte' ? 'descartes' : 'refugos'}.</span>)}
                  {c === 'Descarte' && n > 0 && <span className="suave">Están en «Candidatas a descarte».</span>}
                </div>
              );
            })}
          </div>
        </div>
      )}

      <Asistentes suyas={suyas} porId={porId} j={j} datos={datos} />

      {/* v0.9.22: la lista por tropa sin números negativos y quiénes faltan (de la lista y de las otras tropas que vinieron) */}
      <FaltanJornada datos={datos} j={j} animalesDia={animalesDia} cambios={cambios} />

      <div className="panel">
        <span className="etiqueta-seccion">Pasadas: {textoCuenta(suyas, (p) => porId.get(p.animalId))}</span>
        <TablaDatos filas={[...suyas].reverse()} clave={(p) => p.id} vacio="Todavía no pasó ningún animal." animal={(p) => porId.get(p.animalId)} columnas={[
          { titulo: 'N.º', num: true, valor: (p) => p.orden, celda: (p) => num(p.orden) },
          { titulo: 'Hora', valor: (p) => p.hora.slice(0, 5) },
          { titulo: 'Animal', valor: (p) => { const a = porId.get(p.animalId); return a ? textoAnimal(a) : ''; }, celda: (p) => { const a = porId.get(p.animalId); return a ? <ChipAnimal a={a} /> : '—'; } },
          { titulo: 'Lote', valor: (p) => porId.get(p.animalId)?.lote ?? '' },
          { titulo: 'Fuera de lista', valor: (p) => { const a = porId.get(p.animalId); return a && !enLista(j, a) ? 'Sí' : ''; } },
          { titulo: 'Calificación', valor: (p) => p.datos.calif ?? '', clase: (p) => (p.datos.calif && p.datos.calif !== 'Buena' && p.datos.calif !== 'Regular' ? 'resultado mal' : '') },
          { titulo: 'Motivo', valor: (p) => (p.datos.noTrab?.refugo ? p.datos.noTrab.motivo : '') },
          { titulo: 'Peso', num: true, valor: (p) => p.datos.peso, celda: (p) => (p.datos.peso === null ? '' : num(p.datos.peso, 1).replace(',0', '') + ' kg') },
          { titulo: 'CC', num: true, valor: (p) => p.datos.cc, celda: (p) => (p.datos.cc === null ? '' : num(p.datos.cc, 1).replace(',0', '')) },
          { titulo: 'Qué se cargó', valor: (p) => cargadoEn(datos, j, p) },
          { titulo: 'Protocolo activo', valor: (p) => protocoloActivoTxt(datos, p.animalId) },
          { titulo: 'Nota', valor: (p) => p.datos.nota },
          { titulo: '', sinFiltro: true, valor: () => '', celda: (p) => <button className="boton chico" onClick={() => anular(p.id)}>Anular</button> },
        ]} />
      </div>
    </div>
  );
}

/**
 * Lo que se cargó en una pasada. La que no se trabajó porque no era de la lista (o del día) y sigue en otro protocolo
 * activo dice a cuál pertenece: «No se trabajó: Pertenece al protocolo FIV N°11 (FERTILIZA)» (pedido del 25/11/2026).
 */
export function cargadoEn(datos: Datos, j: Jornada, p: Pasada): string {
  const nt = p.datos.noTrab;
  if (!pasadaTrabajada(p, j) && (!nt || (!nt.escapo && !nt.refugo && /^No (es|aplica)/i.test(nt.motivo)))) {
    const otros = otrosProtocolos(datos, p.animalId, j.campanaId);
    if (otros.length) return 'No se trabajó: ' + textoPertenece(otros, datos.hoy).replace(/^p/, 'P');
  }
  return resumenPasada(p.datos);
}

/** Los protocolos activos del animal, en palabras (columna «Protocolo activo»). */
export function protocoloActivoTxt(datos: Datos, animalId: string): string {
  return (activosDe(datos).get(animalId) ?? []).map((x) => textoProtocoloActivo(x, datos.hoy)).join(' | ');
}

/**
 * Asistentes (v0.9.8): todos los que pasaron, por tropa (su tropa o la tropa a la que van si se dividió), con un horario
 * libre (desde – hasta, escrito a mano) para saber cuántos se trabajaron en la mañana y cuántos en la tarde, y la lista
 * filtrable por tropa, trabajadas o no, y por cada columna (▾).
 */
function Asistentes({ suyas, porId, j, datos }: { suyas: Pasada[]; porId: Map<string, Animal>; j: Jornada; datos: Datos }) {
  const [desdeTxt, setDesdeTxt] = useState('');
  const [hastaTxt, setHastaTxt] = useState('');
  const [agrupar, setAgrupar] = useState<'tropa' | 'destino'>('tropa');
  const [tropas, setTropas] = useState<string[]>([]);
  const [soloT, setSoloT] = useState<'' | 'si' | 'no'>('');
  const desde = leerHora(desdeTxt), hasta = leerHora(hastaTxt);
  const errorHora = desde === null || hasta === null;
  // una fila por animal: su última pasada
  const ultimas = useMemo(() => {
    const m = new Map<string, Pasada>();
    for (const p of suyas) m.set(p.animalId, p);
    return [...m.values()].sort((x, y) => x.hora.localeCompare(y.hora));
  }, [suyas]);
  const hayDestino = ultimas.some((p) => !!p.datos.tropa);
  const grupoDe = (p: Pasada) => (agrupar === 'destino' ? p.datos.tropa || 'Sin tropa asignada' : porId.get(p.animalId)?.lote || 'Sin tropa');
  const enRango = ultimas.filter((p) => errorHora || enHorario(p.hora, desde || '', hasta || ''));
  const trab = (p: Pasada) => pasadaTrabajada(p, j);
  const porGrupo = useMemo(() => {
    const m = new Map<string, { vinieron: number; trabajadas: number; primera: string; ultima: string }>();
    for (const p of enRango) {
      const k = grupoDe(p);
      const x = m.get(k) ?? { vinieron: 0, trabajadas: 0, primera: p.hora, ultima: p.hora };
      x.vinieron++;
      if (trab(p)) x.trabajadas++;
      if (p.hora < x.primera) x.primera = p.hora;
      if (p.hora > x.ultima) x.ultima = p.hora;
      m.set(k, x);
    }
    return [...m.entries()].map(([g, x]) => ({ g, ...x })).sort((a, b) => b.vinieron - a.vinieron);
  }, [enRango, agrupar]);
  const lista = enRango.filter((p) => (!tropas.length || tropas.includes(grupoDe(p))) && (!soloT || (soloT === 'si') === trab(p)));
  const totT = enRango.filter(trab).length;
  const atajo = (d: string, h: string) => { setDesdeTxt(d); setHastaTxt(h); };
  return (
    <div className="panel asistentes">
      <span className="etiqueta-seccion">Asistentes por tropa y por horario</span>
      <div className="fila" style={{ gap: 10, alignItems: 'flex-end', flexWrap: 'wrap' }}>
        <label className="campo hora">Desde (hora)<input value={desdeTxt} placeholder="ej. 07:00" onChange={(e) => setDesdeTxt(e.currentTarget.value)} aria-label="Desde la hora" /></label>
        <label className="campo hora">Hasta (hora)<input value={hastaTxt} placeholder="ej. 12:30" onChange={(e) => setHastaTxt(e.currentTarget.value)} aria-label="Hasta la hora" /></label>
        <div className="lotes-elegir">
          <button type="button" className={!desdeTxt && !hastaTxt ? 'on' : ''} onClick={() => atajo('', '')}>Todo el día</button>
          <button type="button" onClick={() => atajo('', '12:00')}>Hasta las 12:00</button>
          <button type="button" onClick={() => atajo('12:00', '')}>Desde las 12:00</button>
        </div>
        {hayDestino && (
          <div className="lotes-elegir">
            <button type="button" className={agrupar === 'tropa' ? 'on' : ''} onClick={() => { setAgrupar('tropa'); setTropas([]); }}>Por su tropa</button>
            <button type="button" className={agrupar === 'destino' ? 'on' : ''} onClick={() => { setAgrupar('destino'); setTropas([]); }}>Por la tropa a la que va</button>
          </div>
        )}
      </div>
      {errorHora && <span className="rojo-txt">Escribe la hora como 07:00 o 7 (24 horas).</span>}
      <div className="rejilla">
        <div className="tarjeta dato"><span className="etiqueta">Vinieron {desde || hasta ? [desde ? `desde las ${desde}` : '', hasta ? `hasta las ${hasta}` : ''].filter(Boolean).join(' ') : 'en todo el día'}</span><span className="valor">{num(enRango.length)}</span><span className="detalle">de {num(ultimas.length)} que pasaron</span></div>
        <div className="tarjeta dato"><span className="etiqueta">Trabajadas en ese horario</span><span className="valor">{num(totT)}</span><span className="detalle">{num(enRango.length - totT)} {esJornadaDia0(j) ? 'refugadas o sin trabajar' : 'vinieron sin trabajarse'}</span></div>
        <div className="tarjeta dato"><span className="etiqueta">Primera y última</span><span className="valor" style={{ fontSize: 22 }}>{enRango.length ? `${enRango[0].hora.slice(0, 5)} – ${enRango[enRango.length - 1].hora.slice(0, 5)}` : '—'}</span><span className="detalle">hora de la pasada</span></div>
      </div>
      <table className="tabla-mini tabla-tropas">
        <thead><tr><th>{agrupar === 'destino' ? 'Va a' : 'Tropa'}</th><th className="num">Vinieron</th><th className="num">Trabajadas</th><th className="num">{esJornadaDia0(j) ? 'Refugadas o sin trabajar' : 'Sin trabajar'}</th><th>Horario</th><th /></tr></thead>
        <tbody>
          {porGrupo.map((x) => (
            <tr key={x.g} className={tropas.includes(x.g) ? 'sel' : ''}>
              <td><strong>{x.g}</strong></td>
              <td className="num">{num(x.vinieron)}</td>
              <td className="num">{num(x.trabajadas)}</td>
              <td className="num">{num(x.vinieron - x.trabajadas)}</td>
              <td>{x.primera.slice(0, 5)} – {x.ultima.slice(0, 5)}</td>
              <td><button type="button" className="boton chico" onClick={() => setTropas((l) => (l.includes(x.g) ? l.filter((y) => y !== x.g) : [...l, x.g]))}>{tropas.includes(x.g) ? 'Quitar del filtro' : 'Ver solo esta'}</button></td>
            </tr>
          ))}
          {!porGrupo.length && <tr><td colSpan={6} className="suave">Nadie en ese horario.</td></tr>}
        </tbody>
      </table>
      <div className="fila" style={{ gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
        <span className="k">Filtrar la lista:</span>
        <div className="lotes-elegir">
          {porGrupo.map((x) => <button key={x.g} type="button" className={tropas.includes(x.g) ? 'on' : ''} onClick={() => setTropas((l) => (l.includes(x.g) ? l.filter((y) => y !== x.g) : [...l, x.g]))}>{x.g} ({num(x.vinieron)})</button>)}
        </div>
        <div className="lotes-elegir">
          <button type="button" className={soloT === '' ? 'on' : ''} onClick={() => setSoloT('')}>Todas</button>
          <button type="button" className={soloT === 'si' ? 'on' : ''} onClick={() => setSoloT('si')}>Solo trabajadas</button>
          <button type="button" className={soloT === 'no' ? 'on' : ''} onClick={() => setSoloT('no')}>Solo sin trabajar</button>
        </div>
        <BotonExcel texto={`Excel de estos ${num(lista.length)}`} armar={() => ({
          nombre: nombreArchivo(`${j.nombre} asistentes`, j.fecha),
          datos: excelLista([{ nombre: 'Asistentes', titulos: ['Hora', 'Tropa', 'Va a', 'Trabajada', 'Qué se cargó', 'Protocolo activo'], filas: lista.map((p) => ({ a: porId.get(p.animalId), resto: [p.hora.slice(0, 5), porId.get(p.animalId)?.lote ?? '', p.datos.tropa ?? '', trab(p) ? 'Sí' : 'No', cargadoEn(datos, j, p), protocoloActivoTxt(datos, p.animalId)] })) }]),
        })} />
      </div>
      <TablaDatos filas={[...lista].reverse()} clave={(p) => p.id} vacio="Nadie con esos filtros." alto="420px" animal={(p) => porId.get(p.animalId)} columnas={[
        { titulo: 'Hora', valor: (p) => p.hora.slice(0, 5) },
        { titulo: 'Animal', valor: (p) => { const a = porId.get(p.animalId); return a ? textoAnimal(a) : ''; }, celda: (p) => { const a = porId.get(p.animalId); return a ? <ChipAnimal a={a} /> : '—'; } },
        { titulo: 'Tropa', valor: (p) => porId.get(p.animalId)?.lote ?? '' },
        { titulo: 'Va a', valor: (p) => p.datos.tropa ?? '' },
        { titulo: 'Trabajada', valor: (p) => (trab(p) ? 'Sí' : 'No'), clase: (p) => (trab(p) ? 'resultado ok' : 'resultado falta') },
        { titulo: 'Diagnóstico', valor: (p) => p.datos.diag?.resultado ?? '' },
        { titulo: 'Qué se cargó', valor: (p) => cargadoEn(datos, j, p) },
        { titulo: 'Protocolo activo', valor: (p) => protocoloActivoTxt(datos, p.animalId) },
      ]} />
    </div>
  );
}

/** Día 0 (pedido del 28/10/2026): las refugadas aparte de las trabajadas, con su motivo y conteo por motivo. */
function ListaRefugadas({ lista, porId, pasadas }: { lista: { animalId: string; motivo: string }[]; porId: Map<string, Animal>; pasadas: Pasada[] }) {
  const hora = new Map(pasadas.map((p) => [p.animalId, p]));
  const porMotivo = new Map<string, number>();
  for (const x of lista) { const k = x.motivo.replace(/^Descarte: .*/, 'Descarte'); porMotivo.set(k, (porMotivo.get(k) ?? 0) + 1); }
  return (
    <div className="panel refugadas-dia0">
      <span className="etiqueta-seccion">Refugadas en el Día 0: {num(lista.length)} (las que marcaste Refugo, Preñada o Descarte; no cuentan como trabajadas)</span>
      <div className="por-toro">{[...porMotivo.entries()].sort((a, b) => b[1] - a[1]).map(([m, n]) => <span key={m}>{m}: <strong>{num(n)}</strong></span>)}</div>
      <TablaDatos<{ animalId: string; motivo: string }>
        filas={lista} clave={(x) => x.animalId} alto="min(40vh, 380px)" animal={(x) => porId.get(x.animalId)}
        columnas={[
          { titulo: 'Hora', valor: (x) => hora.get(x.animalId)?.hora.slice(0, 5) ?? '' },
          { titulo: 'Animal', valor: (x) => porId.get(x.animalId)?.eid ?? '', celda: (x) => { const a = porId.get(x.animalId); return a ? <ChipAnimal a={a} /> : x.animalId; } },
          { titulo: 'Tropa', valor: (x) => porId.get(x.animalId)?.lote ?? '' },
          { titulo: 'Motivo', valor: (x) => x.motivo, clase: (x) => (x.motivo === 'Sin calificación' ? 'resultado falta' : 'resultado mal') },
          { titulo: 'Qué se cargó', valor: (x) => { const p = hora.get(x.animalId); return p ? resumenPasada(p.datos) : ''; } },
        ]}
      />
    </div>
  );
}

/** 19/11/2026: los animales dados de baja en la jornada (despacho de venta o descarte), con su peso. */
function BajasDeLaJornada({ lista, porId }: { lista: ResumenBajas; porId: Map<string, Animal> }) {
  if (!lista.length) return null;
  const pesados = lista.filter((b) => b.peso !== null);
  const kg = pesados.reduce((t, b) => t + (b.peso ?? 0), 0);
  return (
    <div className="panel">
      <span className="etiqueta-seccion">Dados de baja en esta jornada: {num(lista.length)}{pesados.length ? ` · ${num(kg, 1)} kg (${num(pesados.length)} pesados, promedio ${num(kg / pesados.length, 1)} kg)` : ''}</span>
      <TablaDatos<ResumenBajas[number]>
        filas={lista} clave={(b) => b.animalId} alto="min(40vh, 360px)"
        columnas={[
          { titulo: 'Hora', valor: (b) => b.hora },
          { titulo: 'Animal', valor: (b) => porId.get(b.animalId)?.eid ?? '', celda: (b) => { const a = porId.get(b.animalId); return a ? <ChipAnimal a={a} /> : b.animalId; } },
          { titulo: 'Raza', valor: (b) => porId.get(b.animalId)?.raza ?? '' },
          { titulo: 'Categoría', valor: (b) => porId.get(b.animalId)?.categoria ?? '' },
          { titulo: 'Baja', valor: (b) => b.tipo },
          { titulo: 'Destino', valor: (b) => porId.get(b.animalId)?.bajaDestino ?? '' },
          { titulo: 'Comprador', valor: (b) => porId.get(b.animalId)?.bajaComprador ?? '' },
          { titulo: 'Peso (kg)', num: true, valor: (b) => b.peso, celda: (b) => (b.peso === null ? '' : num(b.peso, 1)) },
        ]}
      />
    </div>
  );
}
type ResumenBajas = ReturnType<typeof resumirJornada>['bajas'];

/** 19/11/2026: los trabajos aislados de la jornada (no suman en «trabajadas»), con lo que se registró. */
function AisladosDeLaJornada({ lista, porId }: { lista: AisladoJornada[]; porId: Map<string, Animal> }) {
  if (!lista.length) return null;
  const animales = new Set(lista.map((x) => x.animalId)).size;
  const porTrabajo = [...lista.reduce((m, x) => m.set(x.trabajo, (m.get(x.trabajo) ?? 0) + 1), new Map<string, number>())].sort((a, b) => b[1] - a[1]);
  const solo = new Set(lista.filter((x) => x.soloAislado).map((x) => x.animalId)).size;
  return (
    <div className="panel">
      <span className="etiqueta-seccion">Trabajos aislados de esta jornada: {num(lista.length)} a {num(animales)} {animales === 1 ? 'animal' : 'animales'}</span>
      <span className="muted" style={{ fontSize: 13 }}>
        No suman en «Trabajadas».{solo ? ` ${num(solo)} ${solo === 1 ? 'animal vino solo para esto' : 'animales vinieron solo para esto'} (no eran de la jornada o no se trabajaron en ella).` : ''}{' '}
        {porTrabajo.map(([t, n]) => `${t}: ${num(n)}`).join(' · ')}
      </span>
      <TablaDatos<AisladoJornada>
        filas={lista} clave={(x) => x.pasadaId + x.trabajo + x.detalle} alto="min(40vh, 360px)" animal={(x) => porId.get(x.animalId)}
        columnas={[
          { titulo: 'Hora', valor: (x) => x.hora },
          { titulo: 'Animal', valor: (x) => porId.get(x.animalId)?.eid ?? '', celda: (x) => { const a = porId.get(x.animalId); return a ? <ChipAnimal a={a} /> : x.animalId; } },
          { titulo: 'Tropa', valor: (x) => porId.get(x.animalId)?.lote ?? '' },
          { titulo: 'Trabajo aislado', valor: (x) => x.trabajo, celda: (x) => <strong>{x.trabajo}</strong> },
          { titulo: 'Lo que se registró', valor: (x) => x.detalle },
          { titulo: 'En la jornada', valor: (x) => (x.soloAislado ? 'Solo el trabajo aislado' : 'También se trabajó'), clase: (x) => 'resultado ' + (x.soloAislado ? 'falta' : 'ok') },
        ]}
      />
    </div>
  );
}

/** v0.9.21: las notas para la próxima pasada que se dejaron en esta jornada (y si ya se vieron). */
function NotasDeLaJornada({ pasadas, porId }: { pasadas: Pasada[]; porId: Map<string, Animal> }) {
  const todas = useAlertasManga();
  const ids = new Set(pasadas.map((p) => p.id));
  const l = todas.filter((n) => ids.has(n.pasadaId)).sort((x, y) => x.creadoEn.localeCompare(y.creadoEn));
  if (!l.length) return null;
  const pend = l.filter((n) => !n.vista).length;
  return (
    <div className="panel notas-jornada">
      <span className="etiqueta-seccion">Notas dejadas en esta jornada para la próxima pasada: {num(l.length)}{pend ? ` (${num(pend)} sin ver)` : ''}</span>
      <TablaDatos<(typeof l)[number]>
        filas={l} clave={(n) => n.id} alto="min(40vh, 360px)" animal={(n) => porId.get(n.animalId)}
        columnas={[
          { titulo: 'Hora', valor: (n) => n.creadoEn.slice(11, 16) },
          { titulo: 'Animal', valor: (n) => porId.get(n.animalId)?.eid ?? '', celda: (n) => { const a = porId.get(n.animalId); return a ? <ChipAnimal a={a} /> : n.animalId; } },
          { titulo: 'Tropa', valor: (n) => porId.get(n.animalId)?.lote ?? '' },
          { titulo: 'Nota', valor: (n) => n.texto, celda: (n) => <strong>{n.texto}</strong> },
          { titulo: 'Estado', valor: (n) => (n.vista ? `Vista${n.vistaEn ? ' el ' + fmt(n.vistaEn.slice(0, 10)) : ''}` : 'Pendiente'), clase: (n) => 'resultado ' + (n.vista ? 'ok' : 'falta') },
        ]}
      />
    </div>
  );
}
