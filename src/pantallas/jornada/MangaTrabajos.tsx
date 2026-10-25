// La manga con varios trabajos a la vez (v0.9): lo sanitario de cada pasada (marcado al pasar, se desmarca si no se
// aplicó), la inseminación con su toro, la transferencia, el diagnóstico, la tropa al dividir (recomendada por el peso o
// elegida antes), la baja (venta o descarte), los trabajos de solo el check, el alta de un animal que no está en la
// base y los datos extra que se eligieron para ver en la manga.
import { useMemo, useState } from 'react';
import type { CSSProperties } from 'react';
import type { DatosPasada } from '../../../packages/reglas/src/jornada.ts';
import type { TrabajoElegible } from '../../../packages/reglas/src/campanas.ts';
import type { TrabajoJornada, VerManga } from '../../../packages/reglas/src/tipoTrabajo.ts';
import { nombreTrabajo, soloCheck } from '../../../packages/reglas/src/tipoTrabajo.ts';
import type { AnimalCampos } from '../../../packages/reglas/src/campos.ts';
import { CAMPOS_ANIMAL, CATEGORIAS, RAZAS_APP, SEXOS, funcionesSugeridas, identificacionDe, leerFecha, tipoRegistroDe } from '../../../packages/reglas/src/campos.ts';
import { fmt } from '../../../packages/reglas/src/texto.ts';
import type { Animal } from '../../datos/tipos.ts';
import { nuevoId } from '../../datos/convertir.ts';
import { colorTropa } from '../../colores.ts';

const CAMPO = new Map(CAMPOS_ANIMAL.map((c) => [c.clave as string, c]));

/** Los datos extra elegidos para la jornada: columnas del animal y «trabajado en …». */
export function VerExtras({ animal, ver, trabajos }: { animal: Animal; ver: VerManga | undefined; trabajos: TrabajoElegible[] }) {
  if (!ver || (!ver.campos.length && !ver.trabajos.length)) return null;
  const porClave = new Map(trabajos.map((t) => [t.clave, t]));
  return (
    <div className="ver-extras" aria-label="Datos elegidos para esta jornada">
      {ver.campos.map((k) => {
        const c = CAMPO.get(k);
        if (!c) return null;
        const v = c.texto(animal as unknown as AnimalCampos);
        return <span key={k} className={v ? '' : 'vacio'}><b>{c.titulo}</b><i>{v || '—'}</i></span>;
      })}
      {ver.trabajos.map((t) => {
        const x = porClave.get(t.clave);
        const si = !!x?.trabajados.has(animal.id);
        const vino = !!x?.vinieron.has(animal.id);
        return <span key={t.clave} className={si ? 'si' : 'no'} title={t.nombre}><b>{t.nombre}</b><i>{si ? 'Sí' : vino ? 'Vino, sin trabajar' : 'No'}</i></span>;
      })}
    </div>
  );
}

interface PropsTrabajos {
  ts: TrabajoJornada[];
  d: DatosPasada;
  animal: Animal;
  cambiar: (c: Partial<DatosPasada>) => void;
  /** Tropas para dividir (de los trabajos y de la campaña). */
  tropas: string[];
  lotesTodos: string[];
  recomendada: { tropa: string; por: string } | null;
  opcionesToro: string[];
  darDeBaja: () => void;
  enfocarScan: () => void;
}

/** Los bloques de la derecha para los trabajos que no son calificación, peso, condición, leche ni aspiración. */
export function TrabajosManga({ ts, d, animal, cambiar, tropas, lotesTodos, recomendada, opcionesToro, darDeBaja, enfocarScan }: PropsTrabajos) {
  const [servicio, setServicio] = useState(d.servicio?.toro ?? '');
  const [embrion, setEmbrion] = useState(d.transferencia?.embrion ?? '');
  const hechos = new Set(d.hechos ?? []);
  const tog = (id: string) => { const h = new Set(hechos); if (h.has(id)) h.delete(id); else h.add(id); cambiar({ hechos: [...h] }); };
  const san = ts.filter((t) => t.clase === 'sanitario');
  const checks = ts.filter((t) => soloCheck(t) && t.clase !== 'asistencia' && t.clase !== 'sanitario');
  const tiene = (x: string) => ts.some((t) => t.datos.includes(x as never));
  const baja = ts.find((t) => t.clase === 'baja');
  const asocebu = ts.find((t) => t.clase === 'asocebu');
  return (
    <>
      {(san.length > 0 || checks.length > 0) && (
        <div className="checks-manga">
          {san.map((t) => (
            <button key={t.id} type="button" className={hechos.has(t.id) ? 'on' : ''} onClick={() => tog(t.id)} aria-pressed={hechos.has(t.id)}>
              <span className="c">{hechos.has(t.id) ? '✓' : ''}</span>
              <span className="n">{nombreTrabajo(t)}{t.producto?.dosis ? ` · ${t.producto.dosis}` : ''}</span>
              <span className="e">{hechos.has(t.id) ? 'Aplicado' : 'No se aplicó'}</span>
            </button>
          ))}
          {checks.map((t) => (
            <button key={t.id} type="button" className={hechos.has(t.id) ? 'on' : ''} onClick={() => tog(t.id)} aria-pressed={hechos.has(t.id)}>
              <span className="c">{hechos.has(t.id) ? '✓' : ''}</span>
              <span className="n">{nombreTrabajo(t)}</span>
              <span className="e">{hechos.has(t.id) ? 'Trabajado' : 'Toca si se trabajó'}</span>
            </button>
          ))}
        </div>
      )}
      {(tiene('servicio') || tiene('transferencia')) && (
        <div className="campos-manga">
          {tiene('servicio') && (
            <label className="ancho">Toro o semen usado (inseminación)
              <input className="texto" list="toros-servicio" value={servicio} aria-label="Toro o semen usado" placeholder="Escribe o elige del catálogo"
                onChange={(e) => setServicio(e.currentTarget.value)} onBlur={() => { if (servicio.trim() !== (d.servicio?.toro ?? '')) cambiar({ servicio: servicio.trim() ? { toro: servicio.trim() } : null }); }}
                onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); cambiar({ servicio: servicio.trim() ? { toro: servicio.trim() } : null }); enfocarScan(); } }} />
              <datalist id="toros-servicio">{opcionesToro.map((t) => <option key={t} value={t} />)}</datalist>
            </label>
          )}
          {tiene('transferencia') && (
            <label className="ancho">Embrión transferido (donante × toro)
              <input className="texto" value={embrion} aria-label="Embrión transferido" placeholder="ej. REIG-120 × Tsunami"
                onChange={(e) => setEmbrion(e.currentTarget.value)} onBlur={() => { if (embrion.trim() !== (d.transferencia?.embrion ?? '')) cambiar({ transferencia: embrion.trim() ? { embrion: embrion.trim() } : null }); }}
                onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); cambiar({ transferencia: embrion.trim() ? { embrion: embrion.trim() } : null }); enfocarScan(); } }} />
            </label>
          )}
        </div>
      )}
      {tiene('diagnostico') && (
        <div className="diag-manga">
          <span className="etiqueta-seccion">Diagnóstico de preñez</span>
          <div className="botones">
            {(['Preñada', 'Vacía'] as const).map((r) => (
              <button key={r} type="button" className={(d.diag?.resultado === r ? 'on ' : '') + (r === 'Preñada' ? 'p' : 'v')} onClick={() => { cambiar({ diag: d.diag?.resultado === r ? null : { resultado: r } }); enfocarScan(); }}>{r.toUpperCase()}</button>
            ))}
          </div>
        </div>
      )}
      {tropas.length > 0 && (
        <div className="destino-manga">
          <span className="etiqueta-seccion">Dividir tropas: va a</span>
          <div className="lotes-elegir tropas-manga">
            {tropas.map((t) => (
              <button key={t} type="button" className={(d.tropa === t ? 'on' : '') + (recomendada?.tropa === t ? ' rec' : '')} style={{ '--c': colorTropa(t, [...lotesTodos, ...tropas]) } as CSSProperties}
                onClick={() => cambiar({ tropa: d.tropa === t ? '' : t, tropaPor: 'mano' })}>{t}{recomendada?.tropa === t ? ' ★' : ''}</button>
            ))}
          </div>
          {recomendada && <span className="suave">★ Recomendada: {recomendada.tropa} ({recomendada.por}){d.tropa && d.tropa !== recomendada.tropa ? ` · se eligió ${d.tropa}` : ''}{animal.lote === recomendada.tropa ? ' · ya está en esa tropa' : ''}</span>}
          {!recomendada && d.tropa && d.tropaPor === 'antes' && <span className="suave">Elegida antes de empezar (con filtros).</span>}
        </div>
      )}
      {baja && (
        <div className="baja-manga">
          {animal.estado === 'Activo'
            ? <button type="button" className="boton chico rojo" onClick={darDeBaja}>Dar de baja: {baja.sub === 'venta' ? 'venta' : 'descarte'} (destino, comprador, peso y precio)</button>
            : <span className="pill rojo">Dado de baja: {animal.estado}{animal.bajaDestino ? ` · ${animal.bajaDestino}` : ''}</span>}
        </div>
      )}
      {asocebu && (
        // ASOCEBÚ: su componente de la manga va aquí (fork aso); mientras tanto, el check de revisado
        <div className="checks-manga" data-slot="asocebu">
          <button type="button" className={d.asocebu ? 'on' : ''} onClick={() => cambiar({ asocebu: d.asocebu ? null : { revisado: true } })} aria-pressed={!!d.asocebu}>
            <span className="c">{d.asocebu ? '✓' : ''}</span><span className="n">{nombreTrabajo(asocebu)}</span><span className="e">{d.asocebu ? 'Revisado' : 'Toca al revisarlo'}</span>
          </button>
        </div>
      )}
    </>
  );
}

/** Alta en la manga: el chip leído no está en la base y la jornada da de alta animales. */
export function AltaManga({ leido, trabajo, fecha, lotes, crear, cancelar }: {
  leido: string; trabajo: TrabajoJornada; fecha: string; lotes: string[]; crear: (a: Animal) => Promise<void>; cancelar: () => void;
}) {
  const esChip = /^\d{15}$/.test(leido);
  const [f, setF] = useState({
    eid: esChip ? leido : '', ternero: esChip ? '' : leido, sexo: 'Hembra', raza: 'Nelore', categoria: 'Nulípara', lote: lotes[0] ?? '',
    procedencia: trabajo.procedencia ?? '', marca: trabajo.marca ?? '', ingreso: fmt(fecha), nacimiento: '',
  });
  const [error, setError] = useState('');
  const [guardando, setGuardando] = useState(false);
  const set = (k: keyof typeof f, v: string) => setF({ ...f, [k]: v });
  const lotesOrden = useMemo(() => [...new Set(lotes)].filter(Boolean), [lotes]);
  const guardar = async () => {
    const ingreso = leerFecha(f.ingreso);
    const nac = leerFecha(f.nacimiento);
    if (!f.eid && !f.ternero) { setError('Escribe el chip o el N.º de ternero.'); return; }
    if (f.eid && !/^\d{15}$/.test(f.eid)) { setError('El chip debe tener 15 números.'); return; }
    if (ingreso === 'error' || !ingreso) { setError('Escribe la fecha de ingreso como dd/mm/aaaa.'); return; }
    if (nac === 'error') { setError('La fecha de nacimiento no se entiende (dd/mm/aaaa o vacía).'); return; }
    const base = {
      id: nuevoId(), importacionId: '', fila: 0, identificacion: '', eid: f.eid, eid4: '', lomo: '', ternero: f.ternero.toUpperCase(), raza: f.raza, mocho: false,
      grado: '', sexo: f.sexo, categoria: f.categoria, funciones: [] as string[], lote: f.lote.toUpperCase(), estado: 'Activo',
      rgn: '', rgd: '', la: '', tipoRegistro: '', numRegistro: '', resultadoAsocebu: '', areteA: '', madreEid: '', madreLid: '', madre: '', donante: '', padre: '',
      estadoRepro: '', fechaServicio: null, partoProbable: null, ultimoTrabajo: null, nacimiento: nac, nota: `Alta en la manga el ${fmt(fecha)}`,
      baja: '', bajaFecha: null, bajaFechaAprox: false, bajaCausa: '', bajaDestino: '', bajaComprador: '', bajaPeso: null, bajaPrecio: null,
      pesoNacimiento: null, separadoMadre: false, procedencia: f.procedencia.toUpperCase(), marca: f.marca.toUpperCase(), fechaIngreso: ingreso,
      alertasImportacion: [], origen: [],
    } as Animal;
    const t = tipoRegistroDe(base);
    const a: Animal = { ...base, identificacion: identificacionDe(base), tipoRegistro: t.tipo, numRegistro: t.num, funciones: funcionesSugeridas(base) };
    setGuardando(true);
    try { await crear(a); } catch (err) { setError(String(err)); } finally { setGuardando(false); }
  };
  return (
    <div className="alta-manga">
      <span className="etiqueta-seccion">Dar de alta este animal</span>
      <div className="rejilla-alta">
        <label>Chip (15 números)<input value={f.eid} aria-label="Chip del animal nuevo" onChange={(e) => set('eid', e.currentTarget.value.replace(/\s/g, ''))} /></label>
        <label>N.º de ternero<input value={f.ternero} aria-label="N.º de ternero del animal nuevo" onChange={(e) => set('ternero', e.currentTarget.value)} /></label>
        <label>Sexo<select aria-label="Sexo del animal nuevo" value={f.sexo} onChange={(e) => set('sexo', e.currentTarget.value)}>{SEXOS.map((x) => <option key={x}>{x}</option>)}</select></label>
        <label>Raza<select aria-label="Raza del animal nuevo" value={f.raza} onChange={(e) => set('raza', e.currentTarget.value)}>{RAZAS_APP.map((x) => <option key={x}>{x}</option>)}</select></label>
        <label>Categoría<select aria-label="Categoría del animal nuevo" value={f.categoria} onChange={(e) => set('categoria', e.currentTarget.value)}>{CATEGORIAS.map((x) => <option key={x}>{x}</option>)}</select></label>
        <label>Tropa<input list="tropas-alta" value={f.lote} aria-label="Tropa del animal nuevo" onChange={(e) => set('lote', e.currentTarget.value.toUpperCase())} /><datalist id="tropas-alta">{lotesOrden.map((l) => <option key={l} value={l} />)}</datalist></label>
        <label>Procedencia<input value={f.procedencia} aria-label="Procedencia del animal nuevo" onChange={(e) => set('procedencia', e.currentTarget.value.toUpperCase())} /></label>
        <label>Marca<input value={f.marca} aria-label="Marca del animal nuevo" onChange={(e) => set('marca', e.currentTarget.value.toUpperCase())} /></label>
        <label>Fecha de ingreso<input value={f.ingreso} aria-label="Fecha de ingreso del animal nuevo" onChange={(e) => set('ingreso', e.currentTarget.value)} /></label>
        <label>Nacimiento (opcional)<input value={f.nacimiento} aria-label="Nacimiento del animal nuevo" placeholder="dd/mm/aaaa" onChange={(e) => set('nacimiento', e.currentTarget.value)} /></label>
      </div>
      {error && <div className="campo-aviso" role="alert"><span>{error}</span></div>}
      <div className="fila" style={{ gap: 8 }}>
        <button type="button" className="boton primario" disabled={guardando} onClick={() => void guardar()}>{guardando ? 'Guardando…' : 'Dar de alta y trabajarlo'}</button>
        <button type="button" className="boton" onClick={cancelar}>Cancelar</button>
      </div>
    </div>
  );
}
