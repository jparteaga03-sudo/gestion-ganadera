// Eliminar una jornada o una campaña (v0.9.22, pedido del 01/11/2026: «creé una jornada solo para mostrarle a mi jefe
// cómo funciona y ahora no puedo quitarla»). Antes de eliminar se dice qué se va: cuántos animales pasaron y qué datos
// se cargaron. Nada se borra: se anula (queda en la auditoría con el motivo) y deja de contar en todos lados.
import { useState } from 'react';
import type { Datos } from '../../App.tsx';
import * as api from '../../datos/api.ts';
import { fmt } from '../../../packages/reglas/src/texto.ts';
import { num } from '../../util.ts';

export interface QueEliminar {
  /** Jornadas sueltas a eliminar. */
  jornadas: string[];
  /** O una campaña entera (con sus jornadas). */
  campana?: string;
}

/** Lo que se va con la eliminación, en palabras. */
export function queSeVa(datos: Datos, q: QueEliminar): { titulo: string; lineas: string[] } {
  const c = q.campana ? datos.campanas.find((x) => x.id === q.campana) : undefined;
  const ids = new Set([...q.jornadas, ...(c ? datos.jornadas.filter((j) => j.campanaId === c.id).map((j) => j.id) : [])]);
  const js = datos.jornadas.filter((j) => ids.has(j.id));
  const pas = datos.pasadas.filter((p) => ids.has(p.jornadaId));
  const pids = new Set(pas.map((p) => p.id));
  const animales = new Set(pas.map((p) => p.animalId)).size;
  const trab = datos.trabajos.filter((e) => e.pasadaId && pids.has(e.pasadaId));
  const cuenta = (t: string) => trab.filter((e) => e.tipo === t).length;
  const datosTxt = [
    cuenta('peso') ? `${num(cuenta('peso'))} pesos` : '',
    cuenta('cc') ? `${num(cuenta('cc'))} condiciones corporales` : '',
    cuenta('calificacion') ? `${num(cuenta('calificacion'))} calificaciones` : '',
    cuenta('servicio') ? `${num(cuenta('servicio'))} servicios` : '',
    cuenta('diagnostico') ? `${num(cuenta('diagnostico'))} diagnósticos` : '',
    cuenta('leche') ? `${num(cuenta('leche'))} registros de leche` : '',
  ].filter(Boolean);
  const cerradasConCambios = js.some((j) => j.estado === 'cerrada') && pas.some((p) => p.datos.tropa || p.datos.diag);
  const lineas = [
    c ? `La campaña «${c.nombre}» y sus ${num(datos.miembros.filter((m) => m.campanaId === c.id).length)} animales en la lista.` : '',
    js.length ? (js.length === 1 ? `La jornada «${js[0].nombre}» (${fmt(js[0].fecha)}).` : `${num(js.length)} jornadas: ${js.map((j) => j.nombre).join('; ')}.`) : c ? 'No tiene jornadas.' : '',
    pas.length ? `${num(pas.length)} ${pas.length === 1 ? 'pasada' : 'pasadas'} por la manga de ${num(animales)} ${animales === 1 ? 'animal' : 'animales'}${datosTxt.length ? `, con ${datosTxt.join(', ')}` : ''} y lo sanitario aplicado en esas pasadas: deja de contar en todos lados (PESAJES, SANIDAD, REPRODUCCIÓN, la hoja de vida).` : 'Todavía no pasó ningún animal.',
    cerradasConCambios ? 'Los cambios de tropa y de estado reproductivo que se aplicaron al terminarla no se deshacen solos: si hace falta, se corrigen en ANIMALES.' : '',
  ].filter(Boolean);
  return { titulo: c ? `Eliminar la campaña «${c.nombre}»` : js.length === 1 ? `Eliminar la jornada «${js[0].nombre}»` : `Eliminar ${num(js.length)} jornadas`, lineas };
}

/** El cuadro de confirmación con el motivo (opcional) y el botón rojo. */
export function DialogoEliminar({ datos, que, cerrar, listo }: { datos: Datos; que: QueEliminar; cerrar: () => void; listo: (texto: string) => Promise<void> }) {
  const [motivo, setMotivo] = useState('');
  const [error, setError] = useState('');
  const [guardando, setGuardando] = useState(false);
  const { titulo, lineas } = queSeVa(datos, que);
  const eliminar = async () => {
    setGuardando(true);
    try {
      const r = await api.anularJornadas({ jornadas: que.jornadas, campana: que.campana, motivo: motivo.trim() });
      await listo(`${que.campana ? 'Campaña eliminada' : r.jornadas === 1 ? 'Jornada eliminada' : `${num(r.jornadas)} jornadas eliminadas`}${r.pasadas ? ` (con ${num(r.pasadas)} ${r.pasadas === 1 ? 'pasada' : 'pasadas'})` : ''}.`);
    } catch (err) {
      setError('No se eliminó: ' + api.textoError(err));
      setGuardando(false);
    }
  };
  return (
    <div className="dialogo-fondo" onMouseDown={() => !guardando && cerrar()}>
      <div className="dialogo dialogo-eliminar" onMouseDown={(e) => e.stopPropagation()} role="dialog" aria-label={titulo}>
        <h2 style={{ margin: 0 }}>{titulo}</h2>
        <span className="muted">Se va:</span>
        <ul>{lineas.map((l) => <li key={l}>{l}</li>)}</ul>
        <label className="campo" style={{ display: 'flex', flexDirection: 'column', gap: 4, fontWeight: 700, fontSize: 13 }}>Motivo (opcional)
          <input type="text" value={motivo} autoFocus onChange={(e) => setMotivo(e.currentTarget.value)} placeholder="Ej.: Jornada de prueba para mostrar la app" aria-label="Motivo" style={{ maxWidth: 'none', height: 38, padding: '0 10px', fontSize: 15, fontWeight: 400, border: '1.5px solid #b8c3cf', borderRadius: 8 }}
            onKeyDown={(e) => { if (e.key === 'Escape') cerrar(); }} />
        </label>
        <span className="suave">Queda registrado en la auditoría, con la fecha y el motivo.</span>
        {error && <span className="campo-aviso" role="alert">{error}</span>}
        <div className="fila" style={{ gap: 8 }}>
          <button type="button" className="boton rojo" disabled={guardando} onClick={() => void eliminar()}>{guardando ? 'Eliminando…' : 'Eliminar'}</button>
          <button type="button" className="boton" disabled={guardando} onClick={cerrar}>Cancelar</button>
        </div>
      </div>
    </div>
  );
}
