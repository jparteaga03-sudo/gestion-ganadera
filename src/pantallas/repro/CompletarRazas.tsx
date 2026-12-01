// Completar lo que falta para saber la raza de los terneros por nacer (pedido del 01/12/2026: «no podemos dejar pasar a
// ninguna»): la raza de cada toro, de cada donante de otra cabaña y de cada madre sin raza, y el nombre de cada cruza que
// no es una raza conocida. Mientras falte algo, esos servicios quedan con la raza esperada «Por definir».
import { useState } from 'react';
import type { Datos } from '../../App.tsx';
import * as api from '../../datos/api.ts';
import { cambiosParaGuardar } from '../../datos/convertir.ts';
import { claveRegistro } from '../../../packages/reglas/src/familia.ts';
import { RAZAS_ELEGIR, claveDonanteExt, cruzasDe, faltasRaza, guardarCruza, guardarRazaToro, razaDelToro } from '../../datos/razaTernero.ts';
import { claveCruza, razaDeCria } from '../../../packages/reglas/src/razaCria.ts';
import { limpiarToro } from '../../../packages/reglas/src/importador.ts';
import type { Animal } from '../../datos/tipos.ts';
import type { FaltaRaza } from '../../datos/razaTernero.ts';
import { num } from '../../util.ts';

const equipoDe = (d: Datos) => ({ cabanaId: d.info?.cabanaId ?? 'el-reino', dispositivoId: d.info?.dispositivoId ?? '' });

/** Aviso rojo con cuántos servicios no tienen la raza esperada y el botón para completarlas. */
export function AvisoRazas({ datos, recargar }: { datos: Datos; recargar: () => Promise<void> }) {
  const faltas = faltasRaza(datos.eventos, datos.hoy);
  const [abierto, setAbierto] = useState(false);
  if (!faltas.length) return null;
  const servicios = faltas.reduce((a, f) => a + f.servicios, 0);
  return (
    <>
      <div className="aviso error aviso-razas" role="alert">
        <span><b>{num(servicios)} {servicios === 1 ? 'servicio no tiene' : 'servicios no tienen'} la raza del ternero por nacer</b> ({faltas.slice(0, 3).map((f) => f.texto.replace(/^Falta /, '')).join(' · ')}{faltas.length > 3 ? '…' : ''}). Sin la raza del padre y de la madre genética no se asume nada: queda «Por definir» en partos, cumplimiento y comunicaciones de servicio.</span>
        <button type="button" className="boton chico" onClick={() => setAbierto(true)}>Completar las razas…</button>
      </div>
      {abierto && <CompletarRazas datos={datos} recargar={recargar} cerrar={() => setAbierto(false)} />}
    </>
  );
}

export function CompletarRazas({ datos, recargar, cerrar }: { datos: Datos; recargar: () => Promise<void>; cerrar: () => void }) {
  const faltas = faltasRaza(datos.eventos, datos.hoy);
  const [valores, setValores] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null);
  const [guardando, setGuardando] = useState('');
  const k = (f: FaltaRaza) => f.tipo + '|' + f.clave;
  const guardar = async (f: FaltaRaza) => {
    const v = (valores[k(f)] ?? '').trim();
    if (!v) { setMsg({ ok: false, t: f.tipo === 'cruza' ? 'Escribe el nombre de la cruza.' : 'Elige la raza.' }); return; }
    setGuardando(k(f));
    try {
      if (f.tipo === 'padre') await guardarRazaToro(datos, f.toro ?? f.clave, v);
      else if (f.tipo === 'cruza') await guardarCruza(datos, f.clave, v);
      else if (f.donante) await guardarCruza(datos, claveDonanteExt(f.donante), v); // vale para las del Excel y las de la manga
      else if (f.madreId) {
        const a = datos.animales.find((x) => x.id === f.madreId);
        if (a) await api.guardarCambios(cambiosParaGuardar(new Map([[a.id, a]]), new Map([[a.id, { raza: v }]]), [], new Set(), datos.hoy, equipoDe(datos)));
      }
      await recargar();
      setMsg({ ok: true, t: `Listo: ${f.texto.replace(/^Falta (la raza del |la raza de la |el nombre de la )/, '')} → ${v}.` });
    } catch (err) {
      setMsg({ ok: false, t: 'No se guardó: ' + api.textoError(err) });
    } finally {
      setGuardando('');
    }
  };
  const poner = (f: FaltaRaza, v: string) => setValores((x) => ({ ...x, [k(f)]: v }));
  return (
    <div className="dialogo-fondo" onMouseDown={cerrar}>
      <div className="dialogo completar-razas" style={{ width: 'min(820px, 100%)', maxHeight: '90vh', overflow: 'auto', display: 'flex', flexDirection: 'column', gap: 10 }} onMouseDown={(e) => e.stopPropagation()}>
        <div className="fila" style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
          <div>
            <h2 style={{ margin: 0 }}>Completar las razas</h2>
            <span className="muted">La raza del ternero sale de la raza del toro y de la madre genética (en FIV, la donante). Misma raza = esa raza; Gyr, Holstein y Girolando entre sí = Girolando; madre Criolla × toro X = Criolla de X; otra cruza = el nombre que le des (una sola vez).</span>
          </div>
          <button className="boton chico" onClick={cerrar}>Cerrar</button>
        </div>
        {!faltas.length && <div className="aviso ok"><span>No falta nada: todos los servicios tienen la raza del ternero.</span></div>}
        {faltas.length > 0 && (
          <table className="tabla-mini">
            <thead><tr><th>Qué falta</th><th className="num">Servicios</th><th>Completar</th><th /></tr></thead>
            <tbody>
              {faltas.map((f) => (
                <tr key={k(f)}>
                  <td>{f.texto}{f.tipo === 'madre' && f.donante ? <span className="suave"> (de otra cabaña)</span> : null}</td>
                  <td className="num">{num(f.servicios)}</td>
                  <td>
                    {f.tipo === 'cruza'
                      ? <input value={valores[k(f)] ?? ''} placeholder={`Ej.: ${f.padre} × ${f.madre}`} aria-label={`Nombre de la cruza ${f.padre} × ${f.madre}`} onChange={(e) => poner(f, e.currentTarget.value)} />
                      : <select value={valores[k(f)] ?? ''} aria-label={f.texto} onChange={(e) => poner(f, e.currentTarget.value)}><option value="">Elige la raza…</option>{RAZAS_ELEGIR.map((r) => <option key={r} value={r}>{r}</option>)}</select>}
                  </td>
                  <td><button type="button" className="boton chico primario" disabled={!!guardando} onClick={() => void guardar(f)}>{guardando === k(f) ? 'Guardando…' : 'Guardar'}</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {msg && <div className={'aviso ' + (msg.ok ? 'ok' : 'error')}><span>{msg.t}</span></div>}
      </div>
    </div>
  );
}

/** En la manga (pedido del 01/12/2026: «al momento, también en la manga»): la raza esperada del ternero del servicio o la
 *  transferencia de hoy y, si falta la raza de un padre o el nombre de la cruza, se pide ahí mismo. El servicio se guarda
 *  igual (no se pierde lo cargado); mientras falte, queda «Por definir» y se avisa en REPRODUCCIÓN, NACIMIENTOS e INICIO. */
export function RazaEsperadaManga({ datos, animal, toro, transferencia, cambiarRazaDonante, recargar }: {
  datos: Datos;
  animal: Animal;
  /** Toro del servicio, del embrión o el asignado. */
  toro: string;
  /** Si es una transferencia: la donante escrita y la raza anotada (donante de otra cabaña). */
  transferencia?: { donante: string; razaDonante?: string } | null;
  cambiarRazaDonante: (raza: string) => void;
  recargar: () => Promise<void>;
}) {
  const [elegido, setElegido] = useState('');
  const [msg, setMsg] = useState('');
  const t = limpiarToro(toro).trim();
  if (!t && !transferencia) return null;
  let madre = animal.raza, madreTxt = 'esta vaca', madreAnimal: Animal | null = animal, externa = '';
  if (transferencia) {
    const c = claveRegistro(transferencia.donante.trim());
    const don = c ? datos.animales.find((a) => [a.rgn, a.rgd, a.la, a.areteA].some((r) => r && claveRegistro(r) === c)) : undefined;
    if (don) { madre = don.raza; madreTxt = `la donante ${transferencia.donante}`; madreAnimal = don; }
    else { madre = transferencia.razaDonante || cruzasDe(datos.info)[claveDonanteExt(transferencia.donante)] || ''; madreTxt = transferencia.donante ? `la donante ${transferencia.donante} (de otra cabaña)` : 'la donante'; madreAnimal = null; externa = transferencia.donante; }
  }
  if (!t) return null;
  const rc = razaDeCria(razaDelToro(datos.toros, t), madre, cruzasDe(datos.info));
  if (rc.raza) return <div className="raza-esperada ok"><span className="k">Raza esperada del ternero</span><b>{rc.raza}</b><span className="suave">{rc.padre} × {rc.madre}</span></div>;
  if (rc.falta === 'madre' && transferencia && !externa && !madreAnimal) return null;
  const guardar = async () => {
    const v = elegido.trim();
    if (!v) { setMsg(rc.falta === 'cruza' ? 'Escribe el nombre.' : 'Elige la raza.'); return; }
    setMsg('');
    try {
      if (rc.falta === 'padre') await guardarRazaToro(datos, t, v, 'Manga · raza del toro');
      else if (rc.falta === 'cruza') await guardarCruza(datos, claveCruza(rc.padre, rc.madre), v);
      else if (externa) { cambiarRazaDonante(v); await guardarCruza(datos, claveDonanteExt(externa), v); }
      else if (madreAnimal) await api.guardarCambios(cambiosParaGuardar(new Map([[madreAnimal.id, madreAnimal]]), new Map([[madreAnimal.id, { raza: v }]]), [], new Set(), datos.hoy, equipoDe(datos)));
      setElegido('');
      await recargar();
    } catch (err) { setMsg('No se guardó: ' + api.textoError(err)); }
  };
  const texto = rc.falta === 'padre' ? `Falta la raza del toro ${t}` : rc.falta === 'madre' ? `Falta la raza de ${madreTxt}` : `¿Cómo se llama la cruza ${rc.padre} × ${rc.madre}?`;
  return (
    <div className="raza-esperada falta" role="alert">
      <span className="k">Raza esperada del ternero: no se sabe</span>
      <span>{texto}. Sin ella no se asume ninguna raza.</span>
      <span className="fila" style={{ gap: 6, alignItems: 'center' }}>
        {rc.falta === 'cruza'
          ? <input className="texto" value={elegido} aria-label="Nombre de la cruza" placeholder="Nombre de la cruza" onChange={(e) => setElegido(e.currentTarget.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); void guardar(); } }} />
          : <select value={elegido} aria-label={texto} onChange={(e) => setElegido(e.currentTarget.value)}><option value="">Elige la raza…</option>{RAZAS_ELEGIR.map((r) => <option key={r} value={r}>{r}</option>)}</select>}
        <button type="button" className="boton chico primario" onClick={() => void guardar()}>Guardar</button>
        {msg && <span style={{ color: 'var(--rojo, #b3261e)' }}>{msg}</span>}
      </span>
    </div>
  );
}
