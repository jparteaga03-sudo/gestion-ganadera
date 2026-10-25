// Avance de una jornada: cuántos están en lista, cuántos vinieron y quiénes faltan (por lote), lo que se cargó, y cada
// pasada con la opción de anularla. Se baja a Excel.
import { useMemo, useState } from 'react';
import type { Jornada } from '../../../packages/reglas/src/jornada.ts';
import { CALIF_OPCIONES, califConMotivo, enLista, resumirJornada } from '../../../packages/reglas/src/jornada.ts';
import { fmt } from '../../../packages/reglas/src/texto.ts';
import type { Datos } from '../../App.tsx';
import * as api from '../../datos/api.ts';
import { excelLista, nombreArchivo } from '../../datos/exportarSanidad.ts';
import { num } from '../../util.ts';
import { textoCuenta } from '../../componentes/marcaBaja.ts';
import TablaDatos from '../../componentes/TablaDatos.tsx';
import { ChipAnimal, coincideAnimal, textoAnimal } from '../Identidad.tsx';
import { Buscador, pct } from '../repro/comun.tsx';
import { BotonExcel } from '../sanidad/comun.tsx';
import { resumenPasada } from './Manga.tsx';
import { cargasDe, trabajosDe } from '../../../packages/reglas/src/tipoTrabajo.ts';
import { abrirInformeLeche } from '../leche/informe.ts'; // v0.9.4 informe del control lechero
import { turnosControl } from '../../../packages/reglas/src/leche.ts';

interface Props {
  datos: Datos;
  jornada: Jornada;
  recargar: () => Promise<void>;
  irManga: () => void;
  volver: () => void;
}

export default function Avance({ datos, jornada: j, recargar, irManga, volver }: Props) {
  const [q, setQ] = useState('');
  const [aviso, setAviso] = useState('');
  const porId = useMemo(() => new Map(datos.animales.map((a) => [a.id, a])), [datos.animales]);
  const suyas = useMemo(() => datos.pasadas.filter((p) => p.jornadaId === j.id).sort((x, y) => x.orden - y.orden), [datos.pasadas, j.id]);
  const r = useMemo(() => resumirJornada(j, suyas, datos.animales), [j, suyas, datos.animales]);
  const faltan = r.faltan.map((id) => porId.get(id)!).filter(Boolean).filter((a) => !q.trim() || coincideAnimal(a, q));
  const [verFaltan, setVerFaltan] = useState(false);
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
          <span className="muted">Avance · {fmt(j.fecha)}{j.estado === 'cerrada' ? ' · cerrada' : ''}</span>
        </div>
        <div className="fila" style={{ gap: 8 }}>
          <BotonExcel texto="Descargar Excel de la jornada" armar={() => ({
            nombre: nombreArchivo(j.nombre, datos.hoy),
            datos: excelLista([
              {
                nombre: 'Pasadas',
                titulos: ['Hora', 'Calificación', 'Peso (kg)', 'Condición corporal', 'No se trabajó (motivo)', 'Nota', 'Fuera de lista', 'Leído por'],
                filas: suyas.map((p) => ({
                  a: porId.get(p.animalId),
                  resto: [p.hora, p.datos.calif ?? '', p.datos.peso ?? '', p.datos.cc ?? '', p.datos.noTrab && !p.datos.noTrab.refugo ? p.datos.noTrab.motivo : p.datos.noTrab?.refugo ? `${p.datos.calif ?? 'Refugo'}: ${p.datos.noTrab.motivo}` : '', p.datos.nota, p.datos.fueraDeLista ? 'Sí' : '', p.datos.por],
                })),
              },
              { nombre: 'Faltan', titulos: ['Motivo'], filas: r.faltan.map((id) => ({ a: porId.get(id), resto: ['No vino'] })) },
            ]),
          })} />
          {conLeche && r.leche.enProduccion + r.leche.secas > 0 && <button className="boton chico primario" onClick={() => abrirInformeLeche(datos, j.fecha, j.nombre)}>Informe del control lechero (PDF)</button>}
          {j.estado === 'abierta' && <button className="boton chico primario" onClick={irManga}>Ir a la manga</button>}
          <button className="boton chico" onClick={volver}>Volver</button>
        </div>
      </div>
      {aviso && <div className="aviso error" onClick={() => setAviso('')}><span>{aviso}</span></div>}
      <div className="rejilla">
        <div className="tarjeta dato"><span className="etiqueta">En lista</span><span className="valor">{num(r.enLista)}</span><span className="detalle">{j.alcance.lotes.length ? j.alcance.lotes.join(', ') : 'todos los activos'}</span></div>
        <div className="tarjeta dato"><span className="etiqueta">Vinieron</span><span className="valor">{num(r.vinieron)}</span><span className="detalle">{pct0} de la lista{r.fueraDeLista ? ` · ${num(r.fueraDeLista)} fuera de lista` : ''}{r.conBaja.length ? ` · sin contar ${num(r.conBaja.length)} con baja` : ''}</span></div>
        <div className="tarjeta dato"><span className="etiqueta">Faltan</span><span className="valor" style={{ color: r.faltan.length ? 'var(--rojo)' : undefined }}>{num(r.faltan.length)}</span><span className="detalle">en lista y todavía no pasaron</span></div>
        {conLeche && <div className="tarjeta dato"><span className="etiqueta">Leche del día</span><span className="valor">{num(r.leche.litros, 1)} L</span><span className="detalle">{num(r.leche.enProduccion)} en producción · {num(r.leche.secas)} secas{r.leche.promedio !== null ? ` · ${num(r.leche.promedio, 1)} L por vaca` : ''}</span></div>}
        <div className="tarjeta dato"><span className="etiqueta">Trabajadas</span><span className="valor">{num(r.trabajadas)}</span><span className="detalle">{num(r.noTrabajadas)} vinieron sin trabajarse</span></div>
        {j.actividades.calif && <div className="tarjeta dato"><span className="etiqueta">Calificación</span><span className="valor">{num((r.porCalif.Buena ?? 0) + (r.porCalif.Regular ?? 0))}</span><span className="detalle">entran a servicio · {num(r.refugadas)} refugo · {num(r.descartes)} descarte</span></div>}
        {j.actividades.peso && <div className="tarjeta dato"><span className="etiqueta">Pesadas</span><span className="valor">{num(r.pesados)}</span><span className="detalle">{r.promedio !== null ? `promedio ${num(r.promedio, 1)} kg` : ''}</span></div>}
      </div>

      {turnos && (
        <div className="panel turnos-leche">
          <span className="etiqueta-seccion">Turnos del control lechero</span>
          <div className="turnos-cifras">
            <div><span className="n">{num(turnos.manana)}</span><span className="t">vacas en la mañana</span></div>
            <div><span className="n">{num(turnos.tarde)}</span><span className="t">vacas en la tarde</span></div>
            <div><span className="n">{num(turnos.ambos)}</span><span className="t">en los dos turnos{turnos.secas ? ` (${num(turnos.secas)} secas)` : ''}</span></div>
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
              {turnos.sinLitros.length > 0 && <ul>{turnos.sinLitros.map((id) => { const a = porId.get(id); return <li key={id}>{a ? <ChipAnimal a={a} /> : id}<span className="suave"> · pasó sin litros</span></li>; })}</ul>}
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

      <div className="fila" style={{ alignItems: 'stretch' }}>
        <div className="panel" style={{ flex: '1 1 320px' }}>
          <span className="etiqueta-seccion">Por lote</span>
          <TablaDatos sinCuenta alto="420px" filas={r.porLote} clave={(l) => l.lote} vacio="La lista está vacía." columnas={[
            { titulo: 'Lote', valor: (l) => l.lote || 'Sin lote' },
            { titulo: 'En lista', num: true, valor: (l) => l.enLista, celda: (l) => num(l.enLista) },
            { titulo: 'Vinieron', num: true, valor: (l) => l.vinieron, celda: (l) => num(l.vinieron) },
            { titulo: 'Faltan', num: true, valor: (l) => l.enLista - l.vinieron, celda: (l) => num(l.enLista - l.vinieron), clase: (l) => (l.enLista - l.vinieron ? 'resultado mal' : '') },
          ]} />
        </div>
        <div className="panel" style={{ flex: '2 1 420px' }}>
          <div className="fila" style={{ alignItems: 'center', justifyContent: 'space-between' }}>
            <span className="etiqueta-seccion">Faltan ({num(r.faltan.length)})</span>
            <button className="boton chico" onClick={() => setVerFaltan(!verFaltan)}>{verFaltan ? 'Ocultar' : 'Ver quiénes'}</button>
          </div>
          {verFaltan && (
            <>
              <div style={{ maxWidth: 420 }}><Buscador q={q} setQ={setQ} /></div>
              <TablaDatos filas={faltan} clave={(a) => a.id} vacio="Ninguno." columnas={[
                { titulo: 'Animal', valor: (a) => textoAnimal(a), celda: (a) => <ChipAnimal a={a} /> },
                { titulo: 'Lote', valor: (a) => a.lote },
                { titulo: 'Categoría', valor: (a) => a.categoria },
                { titulo: 'Raza', valor: (a) => a.raza },
              ]} />
            </>
          )}
        </div>
      </div>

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
          { titulo: 'Qué se cargó', valor: (p) => resumenPasada(p.datos) },
          { titulo: 'Nota', valor: (p) => p.datos.nota },
          { titulo: '', sinFiltro: true, valor: () => '', celda: (p) => <button className="boton chico" onClick={() => anular(p.id)}>Anular</button> },
        ]} />
      </div>
    </div>
  );
}
