// Avance de una jornada: cuántos están en lista, cuántos vinieron y quiénes faltan (por lote), lo que se cargó, y cada
// pasada con la opción de anularla. Se baja a Excel.
import { useMemo, useState } from 'react';
import type { Jornada } from '../../../packages/reglas/src/jornada.ts';
import { enLista, resumirJornada } from '../../../packages/reglas/src/jornada.ts';
import { fmt } from '../../../packages/reglas/src/texto.ts';
import type { Datos } from '../../App.tsx';
import * as api from '../../datos/api.ts';
import { excelLista, nombreArchivo } from '../../datos/exportarSanidad.ts';
import { num } from '../../util.ts';
import { ChipAnimal, coincideAnimal } from '../Identidad.tsx';
import { Buscador, pct } from '../repro/comun.tsx';
import { BotonExcel } from '../sanidad/comun.tsx';
import { resumenPasada } from './Manga.tsx';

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
                  resto: [p.hora, p.datos.calif ?? '', p.datos.peso ?? '', p.datos.cc ?? '', p.datos.noTrab && !p.datos.noTrab.refugo ? p.datos.noTrab.motivo : p.datos.noTrab?.refugo ? `Refugo: ${p.datos.noTrab.motivo}` : '', p.datos.nota, p.datos.fueraDeLista ? 'Sí' : '', p.datos.por],
                })),
              },
              { nombre: 'Faltan', titulos: ['Motivo'], filas: r.faltan.map((id) => ({ a: porId.get(id), resto: ['No vino'] })) },
            ]),
          })} />
          {j.estado === 'abierta' && <button className="boton chico primario" onClick={irManga}>Ir a la manga</button>}
          <button className="boton chico" onClick={volver}>Volver</button>
        </div>
      </div>
      {aviso && <div className="aviso error" onClick={() => setAviso('')}><span>{aviso}</span></div>}
      <div className="rejilla">
        <div className="tarjeta dato"><span className="etiqueta">En lista</span><span className="valor">{num(r.enLista)}</span><span className="detalle">{j.alcance.lotes.length ? j.alcance.lotes.join(', ') : 'todos los activos'}</span></div>
        <div className="tarjeta dato"><span className="etiqueta">Vinieron</span><span className="valor">{num(r.vinieron)}</span><span className="detalle">{pct0} de la lista{r.fueraDeLista ? ` · ${num(r.fueraDeLista)} fuera de lista` : ''}</span></div>
        <div className="tarjeta dato"><span className="etiqueta">Faltan</span><span className="valor" style={{ color: r.faltan.length ? 'var(--rojo)' : undefined }}>{num(r.faltan.length)}</span><span className="detalle">en lista y todavía no pasaron</span></div>
        <div className="tarjeta dato"><span className="etiqueta">Trabajadas</span><span className="valor">{num(r.trabajadas)}</span><span className="detalle">{num(r.noTrabajadas)} vinieron sin trabajarse</span></div>
        {j.actividades.calif && <div className="tarjeta dato"><span className="etiqueta">Calificación</span><span className="valor">{num((r.porCalif.Buena ?? 0) + (r.porCalif.Regular ?? 0))}</span><span className="detalle">entran · {Object.entries(r.porCalif).map(([k, n]) => `${k} ${num(n)}`).join(' · ') || 'sin calificar'}</span></div>}
        {j.actividades.peso && <div className="tarjeta dato"><span className="etiqueta">Pesadas</span><span className="valor">{num(r.pesados)}</span><span className="detalle">{r.promedio !== null ? `promedio ${num(r.promedio, 1)} kg` : ''}</span></div>}
      </div>

      <div className="fila" style={{ alignItems: 'stretch' }}>
        <div className="tarjeta" style={{ flex: '1 1 320px', display: 'flex', flexDirection: 'column', gap: 8 }}>
          <h2>Por lote</h2>
          <table className="tabla compacta">
            <thead><tr><th>Lote</th><th className="num">En lista</th><th className="num">Vinieron</th><th className="num">Faltan</th></tr></thead>
            <tbody>
              {r.porLote.map((l) => <tr key={l.lote}><td>{l.lote || 'Sin lote'}</td><td className="num">{num(l.enLista)}</td><td className="num">{num(l.vinieron)}</td><td className={'num' + (l.enLista - l.vinieron ? ' resultado mal' : '')}>{num(l.enLista - l.vinieron)}</td></tr>)}
              {!r.porLote.length && <tr><td colSpan={4} className="muted">La lista está vacía.</td></tr>}
            </tbody>
          </table>
        </div>
        <div className="tarjeta" style={{ flex: '2 1 420px', display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div className="fila" style={{ alignItems: 'center', justifyContent: 'space-between' }}>
            <h2 style={{ margin: 0 }}>Faltan ({num(r.faltan.length)})</h2>
            <button className="boton chico" onClick={() => setVerFaltan(!verFaltan)}>{verFaltan ? 'Ocultar' : 'Ver quiénes'}</button>
          </div>
          {verFaltan && (
            <>
              <div style={{ maxWidth: 420 }}><Buscador q={q} setQ={setQ} /></div>
              <div className="chips-animales">
                {faltan.slice(0, 300).map((a) => <span key={a.id}><ChipAnimal a={a} sub={a.lote} /></span>)}
                {faltan.length > 300 && <span className="suave">… y {num(faltan.length - 300)} más</span>}
                {!faltan.length && <span className="suave">Ninguno.</span>}
              </div>
            </>
          )}
        </div>
      </div>

      <div className="tarjeta" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <h2>Pasadas ({num(suyas.length)})</h2>
        <div className="tabla-caja" style={{ flex: 'none', maxHeight: '60vh' }}>
          <table className="tabla compacta">
            <thead><tr><th>N.º</th><th>Hora</th><th>Animal</th><th>Lote</th><th>Qué se cargó</th><th>Nota</th><th /></tr></thead>
            <tbody>
              {[...suyas].reverse().map((p) => {
                const a = porId.get(p.animalId);
                return (
                  <tr key={p.id}>
                    <td className="num">{num(p.orden)}</td>
                    <td>{p.hora.slice(0, 5)}</td>
                    <td>{a ? <ChipAnimal a={a} /> : '—'}</td>
                    <td>{a?.lote ?? ''}{a && !enLista(j, a) ? <span className="suave"> · fuera de lista</span> : ''}</td>
                    <td className={p.datos.calif === 'Refugo' || p.datos.calif === 'Preñada' ? 'resultado mal' : ''}>{resumenPasada(p.datos)}</td>
                    <td>{p.datos.nota}</td>
                    <td><button className="boton chico" onClick={() => anular(p.id)}>Anular</button></td>
                  </tr>
                );
              })}
              {!suyas.length && <tr><td colSpan={7} className="muted">Todavía no pasó ningún animal.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
