// Alertas para la próxima pasada (v0.9): al pasar cualquier animal por la manga se deja un aviso en texto libre
// («revisar la pata trasera», «volver a pesar», «sacar muestra de sangre»). La próxima vez que ese animal pase, en
// cualquier jornada y sea cuando sea, el aviso sale arriba de sus datos hasta que se toca «Visto». En la misma pasada
// en que se dejó solo se ve como «para la próxima pasada» (se puede quitar).
import { useEffect, useState } from 'react';
import { fmt } from '../../../packages/reglas/src/texto.ts';
import * as api from '../../datos/api.ts';
import type { AlertaManga } from '../../datos/api.ts';
import { nuevoId } from '../../datos/convertir.ts';

// Lista compartida por el aviso y el botón (se lee una vez y se recarga al guardar).
let cache: AlertaManga[] = [];
let cargado = false;
let leidas = false;
const subs = new Set<() => void>();
async function recargarAlertas() {
  try { cache = await api.alertasManga(); leidas = true; } catch { cache = []; }
  subs.forEach((f) => f());
}
/** ¿Ya se leyeron las alertas de la base? (antes, la lista vacía no quiere decir que no haya ninguna). */
export const alertasMangaLeidas = (): boolean => leidas;
/** v0.9.22: volver a leer las alertas (después de dejar avisos desde el AVANCE o ASISTENCIAS). */
export function recargarAlertasManga(): Promise<void> { cargado = true; return recargarAlertas(); }
/** v0.9.21: la lista de alertas de la manga para cualquier pantalla (Avance, INICIO, ANIMALES). */
export function useAlertasManga(): AlertaManga[] { return useAlertas(); }

function useAlertas(): AlertaManga[] {
  const [, setN] = useState(0);
  useEffect(() => {
    const f = () => setN((x) => x + 1);
    subs.add(f);
    if (!cargado) { cargado = true; void recargarAlertas(); }
    return () => { subs.delete(f); };
  }, []);
  return cache;
}

/** Pendientes de un animal en esta pasada: no vistas y dejadas en otra pasada (las más viejas primero). */
export function alertasPendientes(lista: AlertaManga[], animalId: string, pasadaId: string): AlertaManga[] {
  return lista.filter((a) => a.animalId === animalId && !a.vista && a.pasadaId !== pasadaId).sort((x, y) => x.creadoEn.localeCompare(y.creadoEn));
}

/** Los avisos del animal que pasa: los pendientes (grandes, en ámbar) y los que se dejaron en esta pasada. */
export function AvisosAlertaManga({ animalId, pasadaId, jornada }: { animalId: string; pasadaId: string; jornada: string }) {
  const lista = useAlertas();
  const [error, setError] = useState('');
  const pend = alertasPendientes(lista, animalId, pasadaId);
  const dejadas = lista.filter((a) => a.animalId === animalId && !a.vista && a.pasadaId === pasadaId);
  if (!pend.length && !dejadas.length && !error) return null;
  const hacer = async (op: Parameters<typeof api.guardarAlertaManga>[0]) => {
    try { await api.guardarAlertaManga(op); setError(''); await recargarAlertas(); } catch (err) { setError('No se guardó: ' + api.textoError(err)); }
  };
  return (
    <div className="alertas-manga">
      {pend.map((a) => (
        <div key={a.id} className="alerta-manga" role="alert">
          <span className="icono" aria-hidden="true">⚠</span>
          <span className="texto"><b>{a.texto}</b><i>Alerta dejada el {fmt(a.fecha)}{a.jornada ? ` en «${a.jornada}»` : ''}</i></span>
          <button className="boton chico" onClick={() => void hacer({ vista: { id: a.id, jornada } })}>Visto ✓</button>
        </div>
      ))}
      {dejadas.map((a) => (
        <div key={a.id} className="alerta-manga dejada">
          <span className="icono" aria-hidden="true">🔔</span>
          <span className="texto">Para la próxima pasada: <b>{a.texto}</b></span>
          <button className="boton chico" onClick={() => void hacer({ quitar: a.id })}>Quitar</button>
        </div>
      ))}
      {error && <span className="campo-aviso" role="alert">{error}</span>}
    </div>
  );
}

/** Botón «+ Alerta» para dejar un aviso que salga la próxima vez que este animal pase. */
export function BotonAlertaManga({ animalId, pasadaId, jornada, fecha, equipo }: { animalId: string; pasadaId: string; jornada: string; fecha: string; equipo: { cabanaId: string; dispositivoId: string } }) {
  useAlertas();
  const [abierto, setAbierto] = useState(false);
  const [texto, setTexto] = useState('');
  const [error, setError] = useState('');
  const [guardando, setGuardando] = useState(false);
  const guardar = async () => {
    if (!texto.trim()) { setError('Escribe qué dice la alerta.'); return; }
    setGuardando(true);
    try {
      await api.guardarAlertaManga({ nueva: { id: nuevoId(), animalId, texto: texto.trim(), fecha, jornada, pasadaId, ...equipo } });
      await recargarAlertas();
      setAbierto(false); setTexto(''); setError('');
    } catch (err) {
      setError('No se guardó: ' + api.textoError(err));
    } finally {
      setGuardando(false);
    }
  };
  return (
    <>
      <button className="boton chico" title="Un aviso que sale la próxima vez que este animal pase por la manga" onClick={() => setAbierto(true)}>+ Alerta próxima pasada</button>
      {abierto && (
        <div className="dialogo-fondo" onMouseDown={() => setAbierto(false)}>
          <div className="dialogo" onMouseDown={(e) => e.stopPropagation()} role="dialog" aria-label="Alerta para la próxima pasada">
            <h2 style={{ margin: 0 }}>Alerta para la próxima pasada</h2>
            <span className="muted">Sale arriba de los datos de este animal la próxima vez que pase por la manga, en cualquier jornada, hasta que toques «Visto».</span>
            <textarea autoFocus rows={3} value={texto} aria-label="Texto de la alerta" placeholder="Ej.: revisar la pata trasera derecha; volver a pesar; sacar muestra de sangre"
              onChange={(e) => setTexto(e.currentTarget.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); void guardar(); } if (e.key === 'Escape') setAbierto(false); }}
              style={{ fontFamily: 'inherit', fontSize: 16, padding: 10, borderRadius: 8, border: '1.5px solid #b8c3cf', resize: 'vertical' }} />
            {error && <span className="campo-aviso" role="alert">{error}</span>}
            <div className="fila" style={{ gap: 8 }}>
              <button className="boton primario" disabled={guardando} onClick={() => void guardar()}>{guardando ? 'Guardando…' : 'Guardar alerta'}</button>
              <button className="boton" onClick={() => setAbierto(false)}>Cancelar</button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
