// La manga con varios trabajos a la vez (v0.9): lo sanitario de cada pasada (marcado al pasar, se desmarca si no se
// aplicó), la inseminación con su toro, la transferencia, el diagnóstico, la tropa al dividir (recomendada por el peso o
// elegida antes), la baja (venta o descarte), los trabajos de solo el check, el alta de un animal que no está en la
// base y los datos extra que se eligieron para ver en la manga.
import { useMemo, useRef, useState } from 'react';
import { nombreToroLimpio, pareceChip } from '../../datos/toros.ts';
import { TIPOS_SEMEN } from '../../../packages/reglas/src/toroAsignado.ts';
import { DIAS_POR_MES, leerGestacion, textoGestacion } from '../../../packages/reglas/src/gestacion.ts';
import { RANGO_CC, RANGO_PESO, embrionDe, leerNumero } from '../../../packages/reglas/src/jornada.ts';
import { partesEmbrion } from '../../../packages/reglas/src/reproManga.ts';
import { CATALOGO_TRABAJOS, claseDe, nuevoTrabajo } from '../../../packages/reglas/src/tipoTrabajo.ts';
import { ENFERMEDADES, HALLAZGOS_GINECO, PARTES_CUERPO, SIN_HALLAZGOS } from '../../../packages/reglas/src/casos.ts';
import type { ClaseTrabajo } from '../../../packages/reglas/src/tipoTrabajo.ts';
import type { AsignacionToro } from '../../../packages/reglas/src/toroAsignado.ts';
import type { ProductoSanitario } from '../../datos/tipos.ts';
import type { CSSProperties } from 'react';
import type { DatosPasada } from '../../../packages/reglas/src/jornada.ts';
import type { TrabajoElegible } from '../../../packages/reglas/src/campanas.ts';
import type { TrabajoJornada, VerManga } from '../../../packages/reglas/src/tipoTrabajo.ts';
import type { AnimalCampos } from '../../../packages/reglas/src/campos.ts';
import { CAMPOS_ANIMAL, CATEGORIAS, RAZAS_APP, SEXOS, funcionesSugeridas, identificacionDe, leerFecha, tipoRegistroDe } from '../../../packages/reglas/src/campos.ts';
import { fmt, hoyLocal, mayusculaInicial, sumarDias } from '../../../packages/reglas/src/texto.ts';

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

/**
 * Quién inseminó, transfirió o aspiró (v0.9.17). Se escribe una vez: las pasadas siguientes de la jornada lo repiten
 * solas hasta que se cambie. La lista ofrece los nombres ya usados.
 */
export function CampoTecnico({ rotulo, valor, opciones, cambiar, enfocarScan }: { rotulo: string; valor: string; opciones: string[]; cambiar: (t: string) => void; enfocarScan: () => void }) {
  const [txt, setTxt] = useState(valor);
  const guardar = () => { if (txt.trim() !== valor) cambiar(txt.trim()); };
  return (
    <label className="ancho campo-tecnico">{rotulo}
      <input className="texto" list="tecnicos-manga" value={txt} aria-label={rotulo} placeholder="Nombre (se repite en las siguientes)"
        onChange={(e) => setTxt(e.currentTarget.value)} onBlur={guardar}
        onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); guardar(); enfocarScan(); } }} />
      <datalist id="tecnicos-manga">{opciones.map((t) => <option key={t} value={t} />)}</datalist>
    </label>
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
  /** Preñada sin fecha de servicio conocida: al marcar PREÑADA, el cursor va a la gestación estimada. */
  sinFechaServicio?: boolean;
  /** Fecha de la jornada (la gestación estimada es a esa fecha). */
  fechaJornada?: string;
  /** Toro asignado antes (si hay, se muestra y se usa; la lista del catálogo solo si no hay o se cambia). */
  asignado?: AsignacionToro | null;
  /** «NO INSEMINADA» / «NO TRANSFERIDA»: pide el motivo y deja solo la asistencia. */
  noServir?: (que: 'inseminada' | 'transferida') => void;
  /** Nombres de inseminadores y técnicos ya usados. */
  tecnicos?: string[];
  /** Transferencia: las donantes para elegir (su registro). */
  donantes?: string[];
}

/** Los bloques de la derecha para los trabajos que no son calificación, peso, condición, leche ni aspiración. */
export function TrabajosManga({ ts, d, animal, cambiar, tropas, lotesTodos, recomendada, opcionesToro, darDeBaja, enfocarScan, sinFechaServicio, fechaJornada, asignado, noServir, tecnicos = [], donantes = [] }: PropsTrabajos) {
  const [servicio, setServicio] = useState(d.servicio?.toro ?? '');
  const [cambiandoToro, setCambiandoToro] = useState(!asignado || (!!d.servicio?.toro && d.servicio.toro !== asignado.toro));
  const [gestTxt, setGestTxt] = useState(d.diag?.dias ? String(Math.round((d.diag.dias / DIAS_POR_MES) * 10) / 10).replace('.', ',') : '');
  const [gestError, setGestError] = useState('');
  const gestRef = useRef<HTMLInputElement>(null);
  const guardarGest = (enter: boolean) => {
    if (!gestTxt.trim()) {
      setGestError('');
      if (d.diag?.dias) cambiar({ diag: { resultado: 'Preñada', dias: null } });
      if (enter) enfocarScan();
      return;
    }
    const g = leerGestacion(gestTxt);
    if (!g.ok) { setGestError(g.error); return; }
    setGestError('');
    if (g.dias !== d.diag?.dias || d.diag?.resultado !== 'Preñada') cambiar({ diag: { resultado: 'Preñada', dias: g.dias } });
    if (enter) enfocarScan();
  };
  // 23/11/2026 (punto 5): la donante a la izquierda y el toro a la derecha (para la comunicación de servicio)
  const pe0 = d.transferencia ? { donante: d.transferencia.donante ?? partesEmbrion(d.transferencia.embrion).donante, toro: d.transferencia.toro ?? partesEmbrion(d.transferencia.embrion).toro } : { donante: '', toro: '' };
  const [donanteTxt, setDonanteTxt] = useState(pe0.donante || (d.transferencia && !pe0.toro ? d.transferencia.embrion : ''));
  const [toroTe, setToroTe] = useState(pe0.toro);
  const guardarTe = (don: string, toro: string) => {
    if (pareceChip(toro)) { setToroTe(pe0.toro); return; }
    const x = embrionDe(don, toro);
    if (x.embrion === (d.transferencia?.embrion ?? '') && x.donante === (d.transferencia?.donante ?? pe0.donante) && x.toro === (d.transferencia?.toro ?? pe0.toro)) return;
    // escribir el embrión de una refugada la vuelve transferida
    cambiar({ transferencia: x.embrion ? x : null, ...(x.embrion && d.noTrab?.refugo ? { noTrab: null } : {}) });
  };
  const tiene = (x: string) => ts.some((t) => t.datos.includes(x as never));
  const baja = ts.find((t) => t.clase === 'baja');
  return (
    <>
      {/* v0.9.15/16: sin tarjetas de check: cada trabajo se marca o desmarca solo en las tareas de arriba */}
      {(tiene('servicio') || tiene('transferencia')) && (
        <div className="campos-manga">
          {tiene('servicio') && asignado && !cambiandoToro && (
            <div className="ancho toro-servicio">
              <span className="k">Toro asignado</span>
              <span className="v" title={`${asignado.origen}${asignado.fecha ? ` · ${fmt(asignado.fecha)}` : ''}`}>{asignado.toro}{asignado.semen ? <span className={'semen-tag ' + asignado.semen.toLowerCase()}>{asignado.semen}</span> : null}</span>
              <button type="button" className="boton chico" onClick={() => { setCambiandoToro(true); setServicio(''); }}>✎ Usar otro</button>
            </div>
          )}
          {tiene('servicio') && (!asignado || cambiandoToro) && (
            <label className="ancho">Toro o semen usado (inseminación){asignado ? ` · el asignado era ${asignado.toro}` : ' · no tiene toro asignado'}
              <input className="texto" list="toros-servicio" value={servicio} aria-label="Toro o semen usado" placeholder="Escribe o elige del catálogo"
                onChange={(e) => setServicio(e.currentTarget.value)} onBlur={() => { if (pareceChip(servicio)) { setServicio(d.servicio?.toro ?? ''); return; } if (servicio.trim() !== (d.servicio?.toro ?? '')) cambiar({ servicio: servicio.trim() ? { toro: servicio.trim(), semen: d.servicio?.semen ?? '' } : null }); }}
                onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); if (pareceChip(servicio)) { setServicio(d.servicio?.toro ?? ''); enfocarScan(); return; } cambiar({ servicio: servicio.trim() ? { toro: servicio.trim(), semen: d.servicio?.semen ?? '' } : null }); enfocarScan(); } }} />
              <datalist id="toros-servicio">{opcionesToro.map((t) => <option key={t} value={nombreToroLimpio(t)} label={t} />)}</datalist>
            </label>
          )}
          {tiene('servicio') && (
            <label className="semen-servicio">Tipo de semen
              <select value={d.servicio?.semen ?? (!cambiandoToro ? asignado?.semen ?? '' : '')} aria-label="Tipo de semen usado"
                onChange={(e) => { const sem = e.currentTarget.value as '' | 'Convencional' | 'Sexado'; const t = d.servicio?.toro || servicio.trim() || (!cambiandoToro ? asignado?.toro ?? '' : ''); if (t) cambiar({ servicio: { toro: t, semen: sem } }); enfocarScan(); }}>
                <option value="">Sin anotar</option>
                {TIPOS_SEMEN.map((x) => <option key={x} value={x}>{x}</option>)}
              </select>
            </label>
          )}
          {tiene('transferencia') && (
            <div className="ancho embrion-te">
              <span className="etiqueta-seccion">Embrión transferido (acasalamiento)</span>
              <div className="fila" style={{ gap: 8, alignItems: 'flex-end' }}>
                <label style={{ flex: 1 }}>Donante (madre)
                  <input className="texto" list="donantes-te" value={donanteTxt} aria-label="Donante del embrión" placeholder="Registro de la donante (ej. ROI-697)"
                    onChange={(e) => setDonanteTxt(e.currentTarget.value)} onBlur={() => guardarTe(donanteTxt, toroTe)}
                    onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); guardarTe(donanteTxt, toroTe); enfocarScan(); } }} />
                  <datalist id="donantes-te">{donantes.map((x) => <option key={x} value={x} />)}</datalist>
                </label>
                <span className="x-te" aria-hidden="true">×</span>
                <label style={{ flex: 1 }}>Toro (padre)
                  <input className="texto" list="toros-te" value={toroTe} aria-label="Toro del embrión" placeholder="Escribe o elige del catálogo"
                    onChange={(e) => setToroTe(e.currentTarget.value)} onBlur={() => guardarTe(donanteTxt, toroTe)}
                    onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); guardarTe(donanteTxt, toroTe); enfocarScan(); } }} />
                  <datalist id="toros-te">{opcionesToro.map((t) => <option key={t} value={nombreToroLimpio(t)} label={t} />)}</datalist>
                </label>
              </div>
              <span className="suave">La siguiente vaca trae este mismo acasalamiento hasta que lo cambies.</span>
            </div>
          )}
          <CampoTecnico rotulo={tiene('transferencia') ? 'Quién transfirió' : 'Inseminador'} valor={d.tecnico ?? ''} opciones={tecnicos} cambiar={(t) => cambiar({ tecnico: t })} enfocarScan={enfocarScan} />
        </div>
      )}
      {noServir && (tiene('servicio') || tiene('transferencia')) && (
        <div className="ancho no-servir">
          {tiene('servicio') && <button type="button" className="boton no-insem" onClick={() => noServir('inseminada')}>NO INSEMINADA</button>}
          {tiene('transferencia') && <button type="button" className="boton no-insem" onClick={() => noServir('transferida')}>REFUGO</button>}
          <span className="suave">{tiene('transferencia') && !tiene('servicio') ? 'Pide el motivo (no es obligatorio) y queda refugada, sin transferencia.' : 'Pide el motivo y queda solo la asistencia.'}</span>
        </div>
      )}
      {tiene('diagnostico') && (
        <div className="diag-manga">
          <span className="etiqueta-seccion">Diagnóstico de preñez</span>
          <div className="botones">
            {(['Preñada', 'Vacía'] as const).map((r) => (
              <button key={r} type="button" className={(d.diag?.resultado === r ? 'on ' : '') + (r === 'Preñada' ? 'p' : 'v')} onClick={() => {
                const quita = d.diag?.resultado === r;
                cambiar({ diag: quita ? null : r === 'Preñada' ? { resultado: r, dias: d.diag?.dias ?? null } : { resultado: r } });
                if (!quita && r === 'Preñada' && sinFechaServicio) setTimeout(() => gestRef.current?.focus(), 0);
                else enfocarScan();
              }}>{r.toUpperCase()}</button>
            ))}
          </div>
          {d.diag?.resultado === 'Preñada' && (
            <label className={'gestacion-input' + (sinFechaServicio && !d.diag.dias ? ' falta' : '')}>
              <span>Gestación estimada al palpar {sinFechaServicio ? '(no tiene fecha de servicio)' : '(opcional: corrige la fecha de servicio)'}</span>
              <span className="fila" style={{ gap: 6, alignItems: 'center' }}>
                <input ref={gestRef} value={gestTxt} inputMode="decimal" aria-label="Gestación estimada" placeholder="meses (5 o 5,5) o días (150 d)"
                  onChange={(e) => setGestTxt(e.currentTarget.value)} onBlur={() => guardarGest(false)}
                  onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); guardarGest(true); } else if (e.key === 'Escape') enfocarScan(); }} />
                {d.diag.dias ? <span className="ok-txt">= {textoGestacion(d.diag.dias)} · Servicio estimado el {fmt(sumarDias(fechaJornada ?? hoyLocal(), -d.diag.dias))}</span> : null}
              </span>
              {gestError && <span className="rojo-txt">{gestError}</span>}
            </label>
          )}
        </div>
      )}
      {tiene('ubre') && (
        <div className="diag-manga ubre-manga">
          <span className="etiqueta-seccion">Potencial maternal (ubre)</span>
          <div className="botones">
            {(['Buena', 'Regular', 'Mala'] as const).map((r) => (
              <button key={r} type="button" className={(d.ubre?.calif === r ? 'on ' : '') + (r === 'Buena' ? 'p' : r === 'Mala' ? 'v' : 'r')} onClick={() => {
                cambiar({ ubre: d.ubre?.calif === r ? null : { calif: r, nota: d.ubre?.nota ?? '' } });
                enfocarScan();
              }}>{r.toUpperCase()}</button>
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
          {recomendada && <span className="suave">★ Recomendada: {recomendada.tropa} ({recomendada.por}){d.tropa && d.tropa !== recomendada.tropa ? ` · Se eligió ${d.tropa}` : ''}{animal.lote === recomendada.tropa ? ' · Ya está en esa tropa' : ''}</span>}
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

/** Lo que dice el aviso animado al guardar un trabajo aislado: a qué módulo fue (v0.9.21). */
export type AvisoGuardado = { modulo: string; texto: string };

/** Unidades y vías para lo sanitario (trabajo aislado). */
export const UNIDADES_DOSIS = ['ml', 'cc', 'g', 'mg', 'dosis', 'bolo', 'comprimidos', 'pomo'];
export const VIAS_APLICACION = ['Subcutánea', 'Intramuscular', 'Intravenosa', 'Oral', 'Pour-on (sobre el lomo)', 'Tópica', 'Intramamaria', 'Intrauterina', 'Intranasal', 'Intradérmica'];
const normProducto = (x: string) => x.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/[^A-Z0-9%]+/g, ' ').trim();
/** Días escritos: null si está vacío; undefined si no es un número entero ≥ 0. */
const leerDias = (x: string): number | null | undefined => { const t = x.trim(); if (!t) return null; return /^\d{1,3}$/.test(t) ? Number(t) : undefined; };

/** Motivos sugeridos al secar una vaca (se puede escribir cualquier otro). */
export const MOTIVOS_SECADO = ['60 días antes del parto', 'Baja producción', 'Mastitis', 'Enferma o en tratamiento', 'Condición corporal baja', 'Fin de la lactancia'];

/**
 * Trabajo aislado en la manga (v0.9.8): cualquier trabajo del catálogo (reproductivo, sanitario, pesaje, leche, ASOCEBÚ,
 * baja…) para el animal que está en la manga, aunque no sea de lo planeado para la jornada. Queda en su pasada.
 * v0.9.21 (pedidos del 29/10/2026): para un animal, lo reproductivo es palpación o ecografía, aborto, celo observado,
 * revisión ginecológica (un hallazgo abre un caso) y tratamiento hormonal; lo sanitario suma el diagnóstico de una
 * enfermedad o problema (abre un caso) y la curación; el control lechero suma el secado. El botón es «Guardar» y avisa
 * a qué módulo va.
 */
export function AgregarAislado({ productos, agregar, cerrar, inicial, titulo = 'Trabajo aislado para este animal', boton = 'Guardar', porAnimal = false, fecha = hoyLocal(), casosAbiertos = [], nuevoProducto, soloClases, soloSubs }: {
  productos: ProductoSanitario[]; agregar: (t: TrabajoJornada, valores?: Partial<DatosPasada>, aviso?: AvisoGuardado) => void; cerrar: () => void; inicial?: { clase: ClaseTrabajo; sub?: string } | null;
  /** Para un trabajo extra de todo un día del protocolo (v0.9.15). */
  titulo?: string; boton?: string;
  /** Para un animal en la manga (v0.9.16): cada trabajo trae sus casillas. */
  porAnimal?: boolean; fecha?: string;
  /** Casos sanitarios abiertos del animal (para unirles un tratamiento o una curación). */
  casosAbiertos?: { id: string; texto: string }[];
  /**
   * Pedido del 01/11/2026: un producto escrito que no está en el catálogo se agrega a SANIDAD › Productos (con los días
   * de retiro si se anotaron); a uno del catálogo sin retiro se le anota. Devuelve el id del producto (o null).
   */
  nuevoProducto?: (p: { id: string | null; nombre: string; tipo: string; retiroLeche: number | null; retiroCarne: number | null }) => Promise<string | null>;
  /** 27/11/2026: fuera de la manga, cada módulo solo deja lo suyo (SANIDAD lo sanitario, REPRODUCCIÓN lo reproductivo…). */
  soloClases?: ClaseTrabajo[];
  /** Y dentro de una clase, solo estos trabajos (NACIMIENTOS: el potencial maternal). */
  soloSubs?: string[];
}) {
  const unaClase = soloClases?.length === 1 ? soloClases[0] : null;
  const [clase, setClase] = useState<ClaseTrabajo | null>(inicial?.clase ?? unaClase);
  const [sub, setSub] = useState<string>(inicial?.sub ?? (unaClase === 'reproductivo' && porAnimal && !soloSubs ? 'diagnostico' : unaClase === 'leche' && porAnimal ? 'secado' : soloSubs?.[0] ?? ''));
  const [ubre, setUbre] = useState<'' | 'Buena' | 'Regular' | 'Mala'>('');
  const [prodTxt, setProdTxt] = useState('');
  const [dosis, setDosis] = useState('');
  const [unidad, setUnidad] = useState('ml');
  const [via, setVia] = useState('');
  const [retL, setRetL] = useState('');
  const [retC, setRetC] = useState('');
  const [guardando, setGuardando] = useState(false);
  const [detalle, setDetalle] = useState('');
  const [motivo, setMotivo] = useState('');
  const [error, setError] = useState('');
  // valores del trabajo aislado de un animal
  const [pesoA, setPesoA] = useState('');
  const [ccA, setCcA] = useState('');
  const [fechaA, setFechaA] = useState(fmt(fecha));
  const [metodo, setMetodo] = useState<'Palpación rectal' | 'Ecografía'>('Palpación rectal');
  const [resultado, setResultado] = useState<'Preñada' | 'Vacía' | ''>('');
  const [gestA, setGestA] = useState('');
  const [hallazgo, setHallazgo] = useState('');
  const [enfermedad, setEnfermedad] = useState('');
  const [otraEnf, setOtraEnf] = useState('');
  const [parte, setParte] = useState('');
  const [caso, setCaso] = useState(casosAbiertos.length === 1 ? casosAbiertos[0].id : '');
  const clases = CATALOGO_TRABAJOS.filter((c) => c.clase !== 'alta' && c.clase !== 'dividir' && c.clase !== 'asistencia' && (!soloClases || soloClases.includes(c.clase)));
  const cl0 = clase ? claseDe(clase) : null;
  // un animal suelto: lo reproductivo de la manga no tiene protocolos (Día 0, inseminación, transferencia, aspiración)
  const REPRO_ANIMAL = ['diagnostico', 'ubre', 'aborto', 'celo', 'gineco', 'hormonal'].filter((x) => !soloSubs || soloSubs.includes(x));
  const cl = !cl0 ? null : porAnimal
    ? { ...cl0, subs: (cl0.clase === 'reproductivo' ? cl0.subs.filter((x) => REPRO_ANIMAL.includes(x.sub)).sort((a, b) => REPRO_ANIMAL.indexOf(a.sub) - REPRO_ANIMAL.indexOf(b.sub))
      // pedido del 01/11/2026: en un animal suelto, de la leche solo hace falta secarla (con su motivo; la fecha es la de hoy)
      : cl0.clase === 'leche' ? cl0.subs.filter((x) => x.sub === 'secado').map((x) => ({ ...x, nombre: 'Secar a esta vaca', ayuda: 'Queda Seca desde hoy. La función Ordeño no cambia.' }))
        : cl0.subs).map((x) => (x.sub === 'diagnostico' ? { ...x, nombre: 'Palpación rectal o ecografía', ayuda: 'Fecha, cómo se diagnosticó y el resultado.' } : x)) }
    : { ...cl0, subs: cl0.subs.filter((x) => !x.soloAislado && (!soloSubs || soloSubs.includes(x.sub))) };
  const s = cl ? cl.subs.find((x) => x.sub === sub) ?? cl.subs[0] : null;
  const repro = clase === 'reproductivo';
  const conProducto = clase === 'sanitario' && !!s && s.sub !== 'enfermedad' && s.sub !== 'curacion' || (repro && s?.sub === 'hormonal');
  const conValores = porAnimal && !!s && (clase === 'pesaje' || (repro && s.sub !== 'hormonal') || (clase === 'leche' && s.sub === 'secado') || (clase === 'sanitario' && (s.sub === 'enfermedad' || s.sub === 'curacion')));
  const conFecha = conValores && repro && s?.sub !== 'ubre';
  // un solo campo de producto: se escribe y sugiere del catálogo; si coincide con uno del catálogo, es ese
  const prodCat = useMemo(() => { const k = normProducto(prodTxt); return k ? productos.find((p) => normProducto(p.nombre) === k) ?? null : null; }, [productos, prodTxt]);
  const ordenados = useMemo(() => {
    const tipo = s?.sub === 'hormonal' ? 'hormon' : (s?.sub ?? '').toLowerCase();
    return [...productos].sort((a, b) => Number((b.tipo ?? '').toLowerCase().includes(tipo)) - Number((a.tipo ?? '').toLowerCase().includes(tipo)) || a.nombre.localeCompare(b.nombre));
  }, [productos, s?.sub]);
  const elegirClase = (c: ClaseTrabajo) => {
    setClase(c);
    setSub(soloSubs?.[0] ?? (c === 'reproductivo' && porAnimal ? 'diagnostico' : c === 'leche' && porAnimal ? 'secado' : claseDe(c).subs.filter((x) => porAnimal || !x.soloAislado)[0].sub));
    setError('');
  };
  const listo = async () => {
    if (!clase || !s || guardando) return;
    const t = nuevoTrabajo(clase, s.sub);
    let aviso: AvisoGuardado = { modulo: clase === 'sanitario' ? 'SANIDAD' : clase === 'reproductivo' ? 'REPRODUCCIÓN' : clase === 'pesaje' ? 'PESAJES' : clase === 'leche' ? 'PRODUCCIÓN LECHERA' : clase === 'asocebu' ? 'ASOCEBÚ' : clase === 'baja' ? 'BAJAS' : 'JORNADA', texto: s.nombre };
    if (conProducto) {
      const p = prodCat;
      const nombre = p?.nombre ?? prodTxt.trim().toUpperCase();
      if (!nombre) { setError('Elige o escribe el producto.'); return; }
      const tipo = s.sub === 'hormonal' ? 'Tratamiento' : s.sub;
      if ((tipo === 'Tratamiento') && !motivo.trim()) { setError('Escribe el motivo del tratamiento (qué tiene el animal).'); return; }
      const rl = leerDias(retL), rc = leerDias(retC);
      if (rl === undefined || rc === undefined) { setError('Días de retiro: escribe un número de días (0 si no tiene).'); return; }
      const dTxt = dosis.trim() ? (/^[\d.,]+$/.test(dosis.trim()) ? `${dosis.trim()} ${unidad}` : dosis.trim()) : '';
      let id = p?.id ?? null;
      // al catálogo: el producto escrito que no estaba, o los días de retiro que le faltaban
      if (nuevoProducto && tipo !== 'Prueba' && (!p || (rl !== null && p.retiroLeche === null) || (rc !== null && p.retiroCarne === null))) {
        setGuardando(true);
        try { id = (await nuevoProducto({ id, nombre, tipo, retiroLeche: rl, retiroCarne: rc })) ?? id; }
        catch (err) { setError('No se pudo agregar el producto al catálogo: ' + String(err)); setGuardando(false); return; }
        setGuardando(false);
      }
      t.producto = { id, nombre, tipo, dosis: dTxt || p?.dosis || '' };
      if (via) t.via = via;
      if (motivo.trim()) t.motivo = motivo.trim();
      if (caso) t.caso = caso;
      if (s.sub === 'hormonal') { t.hormonal = true; t.nombre = `Tratamiento hormonal · ${nombre}`; aviso = { modulo: 'SANIDAD y REPRODUCCIÓN', texto: `Tratamiento hormonal: ${nombre}` }; }
      else aviso = { modulo: 'SANIDAD', texto: `${s.nombre}: ${nombre}${t.producto.dosis ? ` · ${t.producto.dosis}` : ''}${via ? ` · Vía ${via.toLowerCase()}` : ''}${caso ? ' · Unido al caso abierto' : ''}${!p && nuevoProducto && tipo !== 'Prueba' ? ' · Agregado al catálogo de productos' : ''}` };
    }
    if (detalle.trim() && !conValores) t.detalle = detalle.trim();
    if (!conValores) { agregar(t, {}, aviso); return; }
    // peso y condición corporal en sus casillas: van a PESAJES con la fecha de la jornada
    if (clase === 'pesaje') {
      const p = leerNumero(pesoA, RANGO_PESO), c = leerNumero(ccA, RANGO_CC);
      if (!p.ok) { setError(`Peso: ${p.error}`); return; }
      if (!c.ok) { setError(`Condición corporal: ${c.error}`); return; }
      if (p.v === null && c.v === null) { setError('Escribe el peso, la condición corporal o los dos.'); return; }
      agregar(t, { ...(p.v !== null ? { peso: p.v } : {}), ...(c.v !== null ? { cc: c.v } : {}) }, { modulo: 'PESAJES', texto: [p.v !== null ? `${String(p.v).replace('.', ',')} kg` : '', c.v !== null ? `CC ${String(c.v).replace('.', ',')}` : ''].filter(Boolean).join(' · ') });
      return;
    }
    // diagnóstico de enfermedad o problema: abre un caso (sin gravedad, sin tratamiento obligatorio)
    if (s.sub === 'enfermedad') {
      const enf = enfermedad === 'Otro' ? otraEnf.trim() : enfermedad;
      if (!enf) { setError(enfermedad === 'Otro' ? 'Escribe cuál es la enfermedad o el problema.' : 'Elige la enfermedad o el problema.'); return; }
      t.nombre = `Diagnóstico · ${enf}`;
      agregar(t, { casos: [{ id: nuevoId(), trabajo: t.id, enfermedad: enf, parte, nota: detalle.trim() }] }, { modulo: 'SANIDAD', texto: `Caso abierto: ${enf}${parte ? ` (${parte})` : ''}` });
      return;
    }
    if (s.sub === 'curacion') {
      if (!parte) { setError('Elige la parte del cuerpo.'); return; }
      const p = prodCat;
      const nombre = p?.nombre ?? prodTxt.trim();
      if (!nombre) { setError('Elige o escribe el producto que se usó.'); return; }
      t.nombre = `Curación · ${parte}`;
      agregar(t, { curaciones: [{ id: nuevoId(), trabajo: t.id, parte, producto: nombre, caso: caso || null }] }, { modulo: 'SANIDAD', texto: `Curación: ${parte} con ${nombre}${caso ? ' · Unida al caso abierto' : ''}` });
      return;
    }
    // 27/11/2026: potencial maternal por la observación de la ubre
    if (s.sub === 'ubre') {
      if (!ubre) { setError('Elige el potencial maternal: BUENA, REGULAR o MALA.'); return; }
      t.nombre = `Potencial maternal: ${ubre}`;
      agregar(t, { ubre: { calif: ubre, nota: detalle.trim() } }, { modulo: 'ANIMALES y REPRODUCCIÓN', texto: `Potencial maternal (ubre): ${ubre}` });
      return;
    }
    if (s.sub === 'secado') {
      const m = motivo.trim();
      t.nombre = 'Secar a esta vaca';
      agregar(t, { secado: { fecha, nota: m ? `Motivo: ${m}` : '' } }, { modulo: 'PRODUCCIÓN LECHERA', texto: `Seca desde el ${fmt(fecha)}${m ? ` · ${m}` : ''} (sigue siendo de ordeño)` });
      return;
    }
    const f = leerFecha(fechaA.trim());
    if (!f) { setError('Escribe la fecha como dd/mm/aaaa.'); return; }
    if (f > hoyLocal()) { setError('La fecha no puede ser de después de hoy.'); return; }
    if (s.sub === 'aborto') { agregar(t, { aborto: { fecha: f, nota: detalle.trim() } }, { modulo: 'REPRODUCCIÓN', texto: `Aborto el ${fmt(f)}` }); return; }
    if (s.sub === 'celo') { agregar(t, { celo: { fecha: f, nota: detalle.trim() } }, { modulo: 'REPRODUCCIÓN', texto: `Celo observado el ${fmt(f)}` }); return; }
    if (s.sub === 'gineco') {
      if (!hallazgo) { setError('Elige lo que se encontró.'); return; }
      const abre = hallazgo !== SIN_HALLAZGOS;
      agregar(t, { gineco: { fecha: f, hallazgo, nota: detalle.trim(), caso: abre ? nuevoId() : null } }, { modulo: abre ? 'REPRODUCCIÓN y SANIDAD' : 'REPRODUCCIÓN', texto: `Revisión ginecológica: ${hallazgo}${abre ? ' · Caso abierto' : ''}` });
      return;
    }
    if (!resultado) { setError('Elige el resultado: PREÑADA o VACÍA.'); return; }
    let dias: number | null = null;
    if (resultado === 'Preñada' && gestA.trim()) {
      const g = leerGestacion(gestA);
      if (!g.ok) { setError(g.error); return; }
      dias = g.dias;
    }
    agregar(t, { diag: { resultado, dias, metodo, fecha: f } }, { modulo: 'REPRODUCCIÓN', texto: `${metodo}: ${resultado.toLowerCase()}` });
  };
  const elegirCaso = casosAbiertos.length > 0 && ((conProducto && (s?.sub === 'Tratamiento' || s?.sub === 'hormonal')) || s?.sub === 'curacion') && (
    <label className="ancho">Unir al caso abierto (opcional)
      <select value={caso} aria-label="Unir al caso abierto" onChange={(e) => setCaso(e.currentTarget.value)}>
        <option value="">No unir a un caso</option>
        {casosAbiertos.map((c) => <option key={c.id} value={c.id}>{c.texto}</option>)}
      </select>
    </label>
  );
  const listaProductos = (
    <label className="ancho">Producto
      <input value={prodTxt} list="productos-aislado" autoFocus placeholder="Escribe o elige del catálogo" aria-label="Producto" onChange={(e) => setProdTxt(e.currentTarget.value)} />
      <datalist id="productos-aislado">{ordenados.map((p) => <option key={p.id} value={p.nombre}>{p.tipo ? mayusculaInicial(p.tipo) : ''}</option>)}</datalist>
      <span className="suave">{!prodTxt.trim() ? '' : prodCat ? `Del catálogo${prodCat.tipo ? ` · ${mayusculaInicial(prodCat.tipo)}` : ''}${prodCat.dosis ? ` · Dosis habitual ${prodCat.dosis}` : ''}` : nuevoProducto ? 'No está en el catálogo: se agrega al guardar.' : 'No está en el catálogo.'}</span>
    </label>
  );
  const esPrueba = s?.sub === 'Prueba';
  const retiroTxt = (n: number | null) => (n === null ? 'Falta anotarlo' : n === 0 ? 'No tiene' : `${n} ${n === 1 ? 'día' : 'días'}`);
  return (
    <div className="aislado-manga" role="dialog" aria-label="Trabajo aislado">
      <div className="fila" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
        <span className="etiqueta-seccion">{titulo}</span>
        <button type="button" className="boton chico" onClick={cerrar}>Cancelar</button>
      </div>
      <div className="clases-aislado">
        {clases.map((c) => <button key={c.clase} type="button" className={clase === c.clase ? 'on' : ''} onClick={() => elegirClase(c.clase)}>{c.nombre}</button>)}
      </div>
      {cl && cl.subs.length > 1 && (
        <div className="lotes-elegir subs">
          {cl.subs.map((x) => <button key={x.sub} type="button" className={s?.sub === x.sub ? 'on' : ''} onClick={() => { setSub(x.sub); setError(''); }}>{x.nombre}</button>)}
        </div>
      )}
      {s && <span className="suave">{s.ayuda}</span>}
      {conProducto && (
        <div className="campos-aislado sanitario">
          {listaProductos}
          {!esPrueba && (
            <>
              <label>Dosis
                <span className="dosis-unidad">
                  <input value={dosis} inputMode="decimal" placeholder={prodCat?.dosis || 'Ej. 5'} aria-label="Dosis" onChange={(e) => setDosis(e.currentTarget.value)} />
                  <select value={unidad} aria-label="Unidad de la dosis" onChange={(e) => setUnidad(e.currentTarget.value)}>{UNIDADES_DOSIS.map((u) => <option key={u}>{u}</option>)}</select>
                </span>
              </label>
              <label>Vía de aplicación
                <select value={via} aria-label="Vía de aplicación" onChange={(e) => setVia(e.currentTarget.value)}>
                  <option value="">Sin indicar</option>{VIAS_APLICACION.map((v) => <option key={v}>{v}</option>)}
                </select>
              </label>
            </>
          )}
          {(s?.sub === 'Tratamiento' || s?.sub === 'hormonal') && (
            <label className="ancho">{s?.sub === 'hormonal' ? 'Para qué (motivo)' : 'Motivo del tratamiento (qué tiene)'}
              <input value={motivo} list="motivos-tratamiento" placeholder={s?.sub === 'hormonal' ? 'Ej. metritis, sincronizar celo, quiste' : 'Ej. mastitis, pietín, diarrea'} aria-label="Motivo del tratamiento" onChange={(e) => setMotivo(e.currentTarget.value)} />
              <datalist id="motivos-tratamiento">{ENFERMEDADES.filter((x) => x !== 'Otro').map((x) => <option key={x} value={x} />)}</datalist>
            </label>
          )}
          {!esPrueba && (!nuevoProducto || (prodCat && prodCat.retiroLeche !== null && prodCat.retiroCarne !== null) ? (prodCat && (
            <span className="suave ancho">Retiro (del catálogo): Leche {retiroTxt(prodCat.retiroLeche)} · Carne {retiroTxt(prodCat.retiroCarne)}</span>
          )) : (
            <>
              <label>Retiro de leche (días)<input value={retL} inputMode="numeric" placeholder={prodCat?.retiroLeche != null ? String(prodCat.retiroLeche) : 'Opcional'} aria-label="Días de retiro de leche" onChange={(e) => setRetL(e.currentTarget.value)} /></label>
              <label>Retiro de carne (días)<input value={retC} inputMode="numeric" placeholder={prodCat?.retiroCarne != null ? String(prodCat.retiroCarne) : 'Opcional'} aria-label="Días de retiro de carne" onChange={(e) => setRetC(e.currentTarget.value)} /></label>
            </>
          ))}
          {elegirCaso}
          <span className="fecha-auto ancho">Fecha: <b>{fmt(fecha)}</b> · Queda en SANIDAD{s?.sub === 'hormonal' ? ' y en REPRODUCCIÓN' : ''}.</span>
        </div>
      )}
      {conValores && clase === 'leche' && s?.sub === 'secado' && (
        <div className="campos-aislado">
          <label className="ancho">Motivo del secado
            <input value={motivo} autoFocus list="motivos-secado" placeholder="Ej. 60 días antes del parto, baja producción, mastitis" aria-label="Motivo del secado" onChange={(e) => setMotivo(e.currentTarget.value)} onKeyDown={(e) => { if (e.key === 'Enter') void listo(); }} />
            <datalist id="motivos-secado">{MOTIVOS_SECADO.map((x) => <option key={x} value={x} />)}</datalist>
          </label>
          <span className="fecha-auto ancho">Fecha: <b>{fmt(fecha)}</b> (hoy, se pone sola)</span>
        </div>
      )}
      {conValores && clase === 'pesaje' && (
        <div className="campos-aislado">
          <label>Peso (kg)<input value={pesoA} inputMode="decimal" autoFocus placeholder="Ej. 412" aria-label="Peso del trabajo aislado" onChange={(e) => setPesoA(e.currentTarget.value)} onKeyDown={(e) => { if (e.key === 'Enter') void listo(); }} /></label>
          <label>Condición corporal (1 a 5)<input value={ccA} inputMode="decimal" placeholder="Ej. 3,2" aria-label="Condición corporal del trabajo aislado" onChange={(e) => setCcA(e.currentTarget.value)} onKeyDown={(e) => { if (e.key === 'Enter') void listo(); }} /></label>
          <span className="fecha-auto ancho">Fecha del registro: <b>{fmt(fecha)}</b> · Se guardan en PESAJES (peso y condición corporal).</span>
        </div>
      )}
      {conValores && clase === 'sanitario' && s?.sub === 'enfermedad' && (
        <div className="campos-aislado">
          <label>Enfermedad o problema
            <select value={enfermedad} aria-label="Enfermedad o problema" onChange={(e) => setEnfermedad(e.currentTarget.value)}>
              <option value="">Elige…</option>{ENFERMEDADES.map((x) => <option key={x}>{x}</option>)}
            </select>
          </label>
          {enfermedad === 'Otro' && <label>¿Cuál?<input value={otraEnf} aria-label="Otra enfermedad" onChange={(e) => setOtraEnf(e.currentTarget.value)} /></label>}
          <label>Parte del cuerpo
            <select value={parte} aria-label="Parte del cuerpo" onChange={(e) => setParte(e.currentTarget.value)}>
              <option value="">Sin indicar</option>{PARTES_CUERPO.map((x) => <option key={x}>{x}</option>)}
            </select>
          </label>
        </div>
      )}
      {conValores && clase === 'sanitario' && s?.sub === 'curacion' && (
        <div className="campos-aislado">
          <label>Parte del cuerpo
            <select value={parte} aria-label="Parte del cuerpo" onChange={(e) => setParte(e.currentTarget.value)}>
              <option value="">Elige…</option>{PARTES_CUERPO.map((x) => <option key={x}>{x}</option>)}
            </select>
          </label>
          {listaProductos}
          {elegirCaso}
          <span className="suave ancho">Fecha: {fmt(fecha)}.</span>
        </div>
      )}
      {conValores && s?.sub === 'ubre' && (
        <div className="campos-aislado">
          <div className="ancho resultado-aislado ubre-aislado">
            {(['Buena', 'Regular', 'Mala'] as const).map((r) => <button key={r} type="button" className={ubre === r ? 'on ' + (r === 'Buena' ? 'p' : r === 'Mala' ? 'v' : 'r') : ''} onClick={() => setUbre(r)}>{r.toUpperCase()}</button>)}
          </div>
          <span className="fecha-auto ancho">Fecha: <b>{fmt(fecha)}</b> · Queda en la ficha del animal (ANIMALES) y en su hoja de vida.</span>
        </div>
      )}
      {conFecha && (
        <div className="campos-aislado">
          <label>Fecha<input value={fechaA} placeholder="dd/mm/aaaa" aria-label="Fecha del trabajo aislado" style={{ fontFamily: 'var(--mono)' }} onChange={(e) => setFechaA(e.currentTarget.value)} /></label>
          {s?.sub === 'diagnostico' && (
            <>
              <label>Cómo
                <select value={metodo} aria-label="Palpación o ecografía" onChange={(e) => setMetodo(e.currentTarget.value as typeof metodo)}>
                  <option>Palpación rectal</option><option>Ecografía</option>
                </select>
              </label>
              <div className="ancho resultado-aislado">
                {(['Preñada', 'Vacía'] as const).map((r) => <button key={r} type="button" className={resultado === r ? 'on ' + (r === 'Preñada' ? 'p' : 'v') : ''} onClick={() => setResultado(r)}>{r.toUpperCase()}</button>)}
              </div>
              {resultado === 'Preñada' && <label className="ancho">Gestación estimada (opcional, meses o días)<input value={gestA} placeholder="Ej. 5 o 150 d" aria-label="Gestación estimada del trabajo aislado" onChange={(e) => setGestA(e.currentTarget.value)} /></label>}
              {resultado === 'Vacía' && <span className="suave ancho">Si estaba preñada y no parió, se cuenta como aborto.</span>}
            </>
          )}
          {s?.sub === 'gineco' && (
            <label>Lo que se encontró
              <select value={hallazgo} aria-label="Hallazgo de la revisión ginecológica" onChange={(e) => setHallazgo(e.currentTarget.value)}>
                <option value="">Elige…</option>{HALLAZGOS_GINECO.map((x) => <option key={x}>{x}</option>)}
              </select>
            </label>
          )}
          {s?.sub === 'gineco' && hallazgo && hallazgo !== SIN_HALLAZGOS && <span className="suave ancho">Abre un caso en SANIDAD con su alerta, hasta que se marque «Resuelto».</span>}
        </div>
      )}
      {clase && !conProducto && clase !== 'pesaje' && !(conValores && s?.sub === 'diagnostico') && s?.sub !== 'secado' && (
        <input value={detalle} placeholder={s?.sub === 'aborto' ? 'Nota (opcional): qué se vio, cuántos meses tenía…' : conValores ? 'Nota (opcional)' : 'Detalle (opcional)'} aria-label="Detalle del trabajo aislado" onChange={(e) => setDetalle(e.currentTarget.value)} />
      )}
      {clase === 'pesaje' && !conValores && <input value={detalle} placeholder="Detalle (opcional)" aria-label="Detalle del trabajo aislado" onChange={(e) => setDetalle(e.currentTarget.value)} />}
      {error && <span className="rojo-txt">{error}</span>}
      <button type="button" className="boton primario" disabled={!clase || guardando} onClick={() => void listo()}>{guardando ? 'Guardando…' : boton}</button>
    </div>
  );
}
