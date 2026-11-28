// Lo que se hace con un animal fuera de la manga (pedido del 27/11/2026): notas permanentes, trabajos aislados (en ANIMALES
// todos los de la manga; en cada módulo, solo los suyos) y marcarla como candidata a descarte. Lo usan el lápiz ✎
// (EditarAnimal) y el botón «+ Trabajo aislado» de cada módulo.
import { useMemo, useState } from 'react';
import { MOTIVOS_DESCARTE, detalleAislado } from '../../../packages/reglas/src/jornada.ts';
import type { DatosPasada, Pasada } from '../../../packages/reglas/src/jornada.ts';
import type { TrabajoJornada } from '../../../packages/reglas/src/tipoTrabajo.ts';
import { leerFecha } from '../../../packages/reglas/src/campos.ts';
import { casoAbierto, textoCaso } from '../../../packages/reglas/src/casos.ts';
import { fmt, hoyLocal } from '../../../packages/reglas/src/texto.ts';
import type { Datos } from '../../App.tsx';
import * as api from '../../datos/api.ts';
import type { Competencia } from '../../datos/aislados.ts';
import { aisladosDelAnimal, guardarFueraDeManga, productoAlCatalogo, quitarFueraDeManga } from '../../datos/aislados.ts';
import { candidatasDe } from '../../datos/candidatas.ts';
import { coincideAnimal, conBaja, textoAnimal } from '../../datos/identidad.ts';
import { infoAnimales } from '../../datos/infoAnimal.ts';
import { crearNota, notasPorAnimal, quitarNota } from '../../datos/notas.ts';
import type { Animal } from '../../datos/tipos.ts';
import { AgregarAislado } from '../jornada/MangaTrabajos.tsx';
import type { AvisoGuardado } from '../jornada/MangaTrabajos.tsx';
import { ChipAnimal } from '../Identidad.tsx';

/** Las notas permanentes del animal (en ámbar), con «Quitar» y «+ Nota permanente». */
export function NotasAnimal({ datos, animalId, recargar, donde, grande = false, soloLista = false }: { datos: Datos; animalId: string; recargar: () => Promise<void>; donde: string; grande?: boolean; soloLista?: boolean }) {
  const notas = notasPorAnimal(datos.trabajos).get(animalId) ?? [];
  const [escribiendo, setEscribiendo] = useState(false);
  const [texto, setTexto] = useState('');
  const [error, setError] = useState('');
  const [guardando, setGuardando] = useState(false);
  const guardar = async () => {
    if (!texto.trim()) { setError('Escribe la nota.'); return; }
    setGuardando(true);
    try { await crearNota(datos, animalId, texto, donde); await recargar(); setTexto(''); setEscribiendo(false); setError(''); }
    catch (err) { setError('No se guardó: ' + api.textoError(err)); }
    finally { setGuardando(false); }
  };
  const quitar = async (id: string) => {
    const motivo = window.prompt('¿Quitar esta nota permanente? Escribe el motivo (opcional) y confirma.', '');
    if (motivo === null) return;
    try { await quitarNota(id, motivo); await recargar(); }
    catch (err) { setError('No se quitó: ' + api.textoError(err)); }
  };
  if (soloLista && !notas.length && !error) return null;
  return (
    <div className={'notas-permanentes' + (grande ? ' grande' : '')}>
      {notas.map((n) => (
        <div key={n.id} className="nota-permanente" role="note">
          <span className="icono" aria-hidden="true">📌</span>
          <span className="texto"><b>{n.texto}</b><i>Nota permanente{n.fecha ? ` · Desde el ${fmt(n.fecha)}` : ''}{n.donde ? ` · ${n.donde}` : ''}</i></span>
          <button type="button" className="boton chico" onClick={() => void quitar(n.id)}>Quitar</button>
        </div>
      ))}
      {soloLista ? null : escribiendo ? (
        <div className="nota-nueva">
          <textarea autoFocus rows={2} value={texto} aria-label="Nota permanente" placeholder="Ej.: patea al ordeñar; ciega del ojo izquierdo; no vacunar con…"
            onChange={(e) => setTexto(e.currentTarget.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); void guardar(); } if (e.key === 'Escape') setEscribiendo(false); }} />
          <div className="fila" style={{ gap: 8, alignItems: 'center' }}>
            <button type="button" className="boton chico primario" disabled={guardando} onClick={() => void guardar()}>{guardando ? 'Guardando…' : 'Guardar nota'}</button>
            <button type="button" className="boton chico" onClick={() => { setEscribiendo(false); setError(''); }}>Cancelar</button>
            <span className="suave">Se ve cada vez que se lea en la manga y en ANIMALES, hasta que la quites.</span>
          </div>
        </div>
      ) : (
        <button type="button" className="boton chico" onClick={() => setEscribiendo(true)} title="Una nota que se ve siempre (en la manga y en ANIMALES) hasta que la quites">+ Nota permanente</button>
      )}
      {error && <span className="rojo-txt">{error}</span>}
    </div>
  );
}

/** Botón «+ Nota permanente» con su ventana (para la manga, donde no hay lugar para la casilla). */
export function BotonNotaPermanente({ datos, animalId, recargar, donde }: { datos: Datos; animalId: string; recargar: () => Promise<void>; donde: string }) {
  const [abierto, setAbierto] = useState(false);
  const [texto, setTexto] = useState('');
  const [error, setError] = useState('');
  const [guardando, setGuardando] = useState(false);
  const guardar = async () => {
    if (!texto.trim()) { setError('Escribe la nota.'); return; }
    setGuardando(true);
    try { await crearNota(datos, animalId, texto, donde); await recargar(); setTexto(''); setAbierto(false); setError(''); }
    catch (err) { setError('No se guardó: ' + api.textoError(err)); }
    finally { setGuardando(false); }
  };
  return (
    <>
      <button type="button" className="boton chico" title="Una nota que se ve siempre (en la manga y en ANIMALES) hasta que la quites" onClick={() => setAbierto(true)}>+ Nota permanente</button>
      {abierto && (
        <div className="dialogo-fondo" onMouseDown={() => setAbierto(false)}>
          <div className="dialogo" onMouseDown={(e) => e.stopPropagation()} role="dialog" aria-label="Nota permanente">
            <h2 style={{ margin: 0 }}>Nota permanente</h2>
            <span className="muted">Se ve cada vez que este animal se lea en la manga y en ANIMALES, hasta que la quites.</span>
            <div className="nota-nueva">
              <textarea autoFocus rows={3} value={texto} aria-label="Nota permanente" placeholder="Ej.: patea al ordeñar; ciega del ojo izquierdo"
                onChange={(e) => setTexto(e.currentTarget.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); void guardar(); } if (e.key === 'Escape') setAbierto(false); }} />
            </div>
            {error && <span className="rojo-txt">{error}</span>}
            <div className="fila" style={{ gap: 8 }}>
              <button className="boton primario" disabled={guardando} onClick={() => void guardar()}>{guardando ? 'Guardando…' : 'Guardar nota'}</button>
              <button className="boton" onClick={() => setAbierto(false)}>Cancelar</button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

/** Lo que dejó cada trabajo aislado anotado fuera de la manga (para la lista y para quitarlo). */
function itemsDe(p: Pasada): { id: string; texto: string; detalle: string }[] {
  const d: DatosPasada = p.datos;
  const l = (d.extras ?? []).map((t: TrabajoJornada) => ({ id: t.id, texto: t.producto?.nombre && !t.nombre.includes(t.producto.nombre) ? `${t.nombre}: ${t.producto.nombre}` : t.nombre, detalle: detalleAislado(t, d) }));
  if (d.descarte?.motivo) l.push({ id: 'descarte', texto: 'Candidata a descarte', detalle: d.descarte.motivo });
  if (d.ubre?.calif && !(d.extras ?? []).some((t) => t.sub === 'ubre')) l.push({ id: 'ubre', texto: `Potencial maternal: ${d.ubre.calif}`, detalle: d.ubre.nota ?? '' });
  return l;
}

/** Los trabajos aislados anotados fuera de la manga de un animal, con «Quitar». */
export function AisladosAnotados({ datos, animalId, recargar }: { datos: Datos; animalId: string; recargar: () => Promise<void> }) {
  const lista = aisladosDelAnimal(datos, animalId);
  const [error, setError] = useState('');
  if (!lista.length) return null;
  const quitar = async (p: Pasada, id: string, texto: string) => {
    if (!window.confirm(`¿Quitar «${texto}»? Se va también de la hoja de vida (lo que cambió en la ficha, como el estado reproductivo, no se deshace solo).`)) return;
    try { await quitarFueraDeManga(datos, p, id); await recargar(); setError(''); }
    catch (err) { setError('No se quitó: ' + api.textoError(err)); }
  };
  return (
    <div className="aislados-anotados">
      <span className="etiqueta-seccion">Anotado fuera de la manga</span>
      <table className="tabla-mini">
        <tbody>
          {lista.flatMap(({ pasada, jornada }) => itemsDe(pasada).map((x) => (
            <tr key={pasada.id + x.id}>
              <td style={{ whiteSpace: 'nowrap' }}>{fmt(jornada.fecha)}</td>
              <td><b>{x.texto}</b>{x.detalle ? <span className="suave"> · {x.detalle}</span> : null}</td>
              <td style={{ textAlign: 'right' }}><button type="button" className="boton chico" onClick={() => void quitar(pasada, x.id, x.texto)}>Quitar</button></td>
            </tr>
          )))}
        </tbody>
      </table>
      {error && <span className="rojo-txt">{error}</span>}
    </div>
  );
}

/** Fecha del trabajo (hoy o un día anterior) + el formulario de la manga limitado a lo que deja este módulo. */
export function TrabajoAisladoAnimal({ datos, animal, recargar, competencia, cerrar }: { datos: Datos; animal: Animal; recargar: () => Promise<void>; competencia: Competencia; cerrar: () => void }) {
  const [fechaTxt, setFechaTxt] = useState(fmt(datos.hoy));
  const [aviso, setAviso] = useState<AvisoGuardado | null>(null);
  const [error, setError] = useState('');
  const [guardando, setGuardando] = useState(false);
  const [n, setN] = useState(0);
  const f = leerFecha(fechaTxt.trim());
  const fechaOk = f && f <= hoyLocal() ? f : null;
  const info = infoAnimales(datos).get(animal.id);
  const casos = (info?.casos ?? []).filter(casoAbierto).map((c) => ({ id: c.id, texto: textoCaso(c, fmt) }));
  const agregar = async (t: TrabajoJornada, valores: Partial<DatosPasada> = {}, av?: AvisoGuardado) => {
    if (!fechaOk) { setError('Escribe la fecha del trabajo como dd/mm/aaaa (no puede ser de después de hoy).'); return; }
    setGuardando(true);
    try {
      const r = await guardarFueraDeManga(datos, animal.id, fechaOk, t, valores);
      await recargar();
      setAviso(av ? { ...av, texto: `${av.texto}${r.repro ? ' · Estado reproductivo al día' : ''} · ${fmt(fechaOk)}` } : { modulo: competencia.titulo, texto: `${t.nombre} · ${fmt(fechaOk)}` });
      setError('');
      setN((x) => x + 1);
    } catch (err) {
      setError('No se guardó: ' + api.textoError(err));
    } finally {
      setGuardando(false);
    }
  };
  const nuevoProducto = async (p: { id: string | null; nombre: string; tipo: string; retiroLeche: number | null; retiroCarne: number | null }) => {
    const r = await productoAlCatalogo(datos, p, `Agregado desde ${competencia.titulo}`);
    if (r.cambio) await recargar();
    return r.id;
  };
  return (
    <div className="trabajo-aislado-fuera">
      <div className="fila" style={{ gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
        <label className="campo-editar" style={{ maxWidth: 220 }}><span className="k">Fecha del trabajo</span>
          <input value={fechaTxt} placeholder="dd/mm/aaaa" aria-label="Fecha del trabajo aislado (fuera de la manga)" onChange={(e) => { setFechaTxt(e.currentTarget.value); setN((x) => x + 1); }} style={!fechaOk ? { borderColor: '#C98A12', background: '#FFF8E6' } : undefined} />
        </label>
        <span className="suave">El día en que se hizo (si lo anotas después, cambia la fecha).</span>
      </div>
      {aviso && (
        <div className="guardado-inline" role="status">
          <span><b>Guardado en {aviso.modulo}</b> <i>{aviso.texto}</i></span>
        </div>
      )}
      {error && <span className="rojo-txt">{error}</span>}
      {guardando && <span className="suave">Guardando…</span>}
      {fechaOk && (
        <AgregarAislado key={fechaOk + '|' + n} productos={datos.productos} porAnimal fecha={fechaOk} soloClases={competencia.clases} soloSubs={competencia.subs}
          titulo={`Trabajo aislado · ${competencia.titulo}`} agregar={(t, v, av) => void agregar(t, v, av)} cerrar={cerrar} casosAbiertos={casos} nuevoProducto={nuevoProducto} />
      )}
    </div>
  );
}

/** Marcar como candidata a descarte fuera de la manga (con su motivo), como «Marcar candidata a descarte» de la manga. */
export function DescarteAnimal({ datos, animal, recargar }: { datos: Datos; animal: Animal; recargar: () => Promise<void> }) {
  const actual = useMemo(() => candidatasDe(datos, (id) => id === animal.id).find((c) => c.animalId === animal.id), [datos, animal.id]);
  const [abierto, setAbierto] = useState(false);
  const [motivo, setMotivo] = useState('');
  const [error, setError] = useState('');
  const [ok, setOk] = useState('');
  const guardar = async () => {
    if (!motivo.trim()) { setError('Elige o escribe el motivo.'); return; }
    try {
      await guardarFueraDeManga(datos, animal.id, datos.hoy, null, { descarte: { motivo: motivo.trim() } });
      await recargar();
      setOk(`Marcada como candidata a descarte: ${motivo.trim()}. Sale en PARA VENTA Y DESCARTES.`);
      setAbierto(false); setMotivo(''); setError('');
    } catch (err) { setError('No se guardó: ' + api.textoError(err)); }
  };
  if (conBaja(animal)) return null;
  return (
    <div className="descarte-animal">
      <div className="fila" style={{ gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
        {actual ? <span className="rojo-txt"><b>Candidata a descarte</b> · {actual.motivo}</span> : <span className="suave">No es candidata a descarte.</span>}
        {!abierto && <button type="button" className="boton chico descarte-btn" onClick={() => setAbierto(true)}>{actual ? 'Marcar otra vez (otro motivo)…' : 'Marcar candidata a descarte…'}</button>}
      </div>
      {abierto && (
        <div className="nota-nueva">
          <div className="lotes-elegir">{MOTIVOS_DESCARTE.map((m) => <button key={m} type="button" className={motivo === m ? 'on' : ''} onClick={() => setMotivo(m)}>{m}</button>)}</div>
          <input value={motivo} autoFocus placeholder="O escribe el motivo" aria-label="Motivo del descarte" onChange={(e) => setMotivo(e.currentTarget.value)} onKeyDown={(e) => { if (e.key === 'Enter') void guardar(); }} />
          <div className="fila" style={{ gap: 8 }}>
            <button type="button" className="boton chico rojo" onClick={() => void guardar()}>Marcar como candidata a descarte</button>
            <button type="button" className="boton chico" onClick={() => setAbierto(false)}>Cancelar</button>
          </div>
        </div>
      )}
      {ok && <span className="ok-txt">{ok}</span>}
      {error && <span className="rojo-txt">{error}</span>}
    </div>
  );
}

/**
 * «+ Trabajo aislado» de un módulo (pedido del 27/11/2026): buscar el animal por cualquier identificación y anotarle un
 * trabajo, solo de lo que le compete a ese módulo.
 */
export function BotonTrabajoAislado({ datos, recargar, competencia }: { datos: Datos; recargar: () => Promise<void>; competencia: Competencia }) {
  const [abierto, setAbierto] = useState(false);
  const [q, setQ] = useState('');
  const [elegido, setElegido] = useState<Animal | null>(null);
  const encontrados = useMemo(() => {
    const t = q.trim();
    if (t.length < 2) return [];
    return datos.animales.filter((a) => !conBaja(a) && coincideAnimal(a, t)).slice(0, 12);
  }, [q, datos.animales]);
  const actual = elegido ? datos.animales.find((a) => a.id === elegido.id) ?? elegido : null;
  const cerrar = () => { setAbierto(false); setElegido(null); setQ(''); };
  return (
    <>
      <button type="button" className="boton chico" onClick={() => setAbierto(true)} title={`Anotar a un animal un trabajo de ${competencia.titulo} hecho fuera de la manga`}>+ Trabajo aislado</button>
      {abierto && (
        <div className="dialogo-fondo" onMouseDown={cerrar}>
          <div className="dialogo trabajo-aislado-dialogo" onMouseDown={(e) => e.stopPropagation()} role="dialog" aria-label="Trabajo aislado">
            <div className="fila" style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
              <div>
                <span className="etiqueta-seccion">{competencia.titulo}</span>
                <h2 style={{ margin: '2px 0 0' }}>Trabajo aislado</h2>
                <span className="muted">Un trabajo hecho fuera de la manga a un animal. Aquí solo lo de {competencia.titulo}; en ANIMALES (lápiz ✎) está todo.</span>
              </div>
              <button className="boton chico" onClick={cerrar} aria-label="Cerrar">✕</button>
            </div>
            {!actual ? (
              <>
                <input autoFocus value={q} placeholder="Chip, últimos 4, lomo, N.º de ternero o registro" aria-label="Buscar el animal" onChange={(e) => setQ(e.currentTarget.value)}
                  onKeyDown={(e) => { if (e.key === 'Enter' && encontrados.length === 1) setElegido(encontrados[0]); }} style={{ fontSize: 16, padding: 10 }} />
                {q.trim().length >= 2 && !encontrados.length && <span className="suave">No hay un animal activo con esa identificación.</span>}
                <div className="lista-elegir-animal">
                  {encontrados.map((a) => (
                    <button key={a.id} type="button" className="fila-animal" onClick={() => setElegido(a)}>
                      <ChipAnimal a={a} sinLapiz /><span className="suave">{[a.raza, a.categoria, a.lote].filter(Boolean).join(' · ')}</span>
                    </button>
                  ))}
                </div>
              </>
            ) : (
              <>
                <div className="fila" style={{ gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
                  <ChipAnimal a={actual} grande sinLapiz />
                  <span className="muted">{[actual.raza, actual.categoria, actual.lote && `tropa ${actual.lote}`].filter(Boolean).join(' · ')}</span>
                  <button type="button" className="boton chico" onClick={() => setElegido(null)} title={textoAnimal(actual)}>Otro animal</button>
                </div>
                <NotasAnimal datos={datos} animalId={actual.id} recargar={recargar} donde={competencia.titulo} />
                {competencia.clases.length > 0 && <TrabajoAisladoAnimal datos={datos} animal={actual} recargar={recargar} competencia={competencia} cerrar={cerrar} />}
                {competencia.descarte && <DescarteAnimal datos={datos} animal={actual} recargar={recargar} />}
                <AisladosAnotados datos={datos} animalId={actual.id} recargar={recargar} />
              </>
            )}
          </div>
        </div>
      )}
    </>
  );
}
