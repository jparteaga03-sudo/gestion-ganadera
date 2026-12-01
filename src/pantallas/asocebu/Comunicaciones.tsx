// Comunicaciones de servicio (IA, MN, FIV) y de nacimiento: lo que falta comunicar (agrupado como va en cada documento,
// con su plazo: 15 días desde el servicio, 45 días desde el primer ternero de la camada) y lo ya emitido. Al crear, la app propone el N.º que sigue en esa serie (tipo, método y raza),
// llena el formulario oficial y lo guarda en Descargas; lo comunicado ya no vuelve a salir. Lo que ya se mandó por fuera de la
// app (la mayoría de lo viejo) se marca como «ya enviada», de a una o todas las de la lista filtrada, sin armar documento;
// se puede desmarcar.
import { useContext, useEffect, useMemo, useState } from 'react';
import type { FilaNacimiento, GrupoNacimiento, GrupoServicio, GrupoTransferencias, MetodoCdn } from '../../../packages/reglas/src/asocebu.ts';
import {
  METODOS_CDN, METODOS_CDS, NOMBRE_METODO, RAZAS_ASOCEBU, agruparNacimientos, agruparServicios, claveRgn, nacimientosParaCdn, nombreRepetido,
  cdsDeNacimiento, esMarcada, estadosActuales, nombreCdn, ordenarCdn, prefijoRgn, proponerRgns, razaAsocebu, rgnRepetidos, serviciosParaCds, serviciosSinToro, siguienteNumero, transferenciasParaCds, identReceptora, siguienteRgn, tituloMarcada,
} from '../../../packages/reglas/src/asocebu.ts';
import { leerFecha } from '../../../packages/reglas/src/campos.ts';
import { fmt, sumarDias } from '../../../packages/reglas/src/texto.ts';
import * as api from '../../datos/api.ts';
import type { DocumentoAso } from '../../datos/asocebu.ts';
import { filaDocumento, filaEstado, guardar } from '../../datos/asocebu.ts';
import type { ClavePlantilla, DocCdn, DocCds, DocFiv } from '../../datos/formulariosAsocebu.ts';
import { formularioCdn, formularioCds, formularioFiv } from '../../datos/formulariosAsocebu.ts';
import { num } from '../../util.ts';
import type { Animal } from '../../datos/tipos.ts';
import { ahoraLocal, cambiosParaGuardar, nuevoId } from '../../datos/convertir.ts';
import { rgdParaGuardar } from '../../datos/toros.ts';
import { CorregirAcasalamientos, transferenciasDelTrabajo } from '../repro/CorregirAcasalamientos.tsx';
import { POR_HOJA, clavePlantilla, excelDeFormato, htmlDocumentoAsocebu, trozos } from '../../datos/imprimirAsocebu.ts';
import { EditorAnimal } from '../editorContexto.ts';
import TablaDatos from '../../componentes/TablaDatos.tsx';
import { cruzasDe, razaDelToro } from '../../datos/razaTernero.ts';
import { AvisoRazas } from '../repro/CompletarRazas.tsx';
import { conBaja } from '../../datos/identidad.ts';
import { clavesHechas, quitadosAso, quitarDeComunicacion, volverAPonerAso } from '../../datos/asocebuQuitados.ts';
import { ChipAnimal, textoAnimal } from '../Identidad.tsx';
import type { Ctx } from './comun.tsx';
import { BadgePlazo, armarArchivo, bajar, entregarDocumento, identCorta } from './comun.tsx';
import type { ModoEntrega } from './comun.tsx';

const MESES = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
/** IA: el día del servicio (una comunicación por fecha de trabajo, v0.9.28); MN: el período. */
const cuandoTxt = (g: GrupoServicio) => (g.fecha ? fmt(g.fecha) : mesTxt(g.mes));
const mesTxt = (aaaamm: string) => (/^\d{4}-\d{2}$/.test(aaaamm) ? `${MESES[Number(aaaamm.slice(5)) - 1]} ${aaaamm.slice(0, 4)}` : aaaamm);

function Chips<T extends string>({ opciones, valor, poner, cuenta, nombre }: { opciones: T[]; valor: T; poner: (v: T) => void; cuenta: (v: T) => number; nombre?: (v: T) => string }) {
  return (
    <div className="lotes-elegir">
      {opciones.map((o) => <button key={o} className={valor === o ? 'on' : ''} onClick={() => poner(o)}>{nombre ? nombre(o) : o} ({num(cuenta(o))})</button>)}
    </div>
  );
}

/** Qué toro va cuando el Excel dice dos juntos (lo elige el dueño; queda guardado en esta computadora). */
const CLAVE_DOS_TOROS = 'asocebu-dos-toros';
function leerElecciones(): Record<string, string> {
  try { return JSON.parse(localStorage.getItem(CLAVE_DOS_TOROS) ?? '{}') as Record<string, string>; } catch { return {}; }
}
function guardarElecciones(e: Record<string, string>) {
  try { localStorage.setItem(CLAVE_DOS_TOROS, JSON.stringify(e)); } catch { /* sin almacenamiento: vale para esta sesión */ }
}

/** Lo ya comunicado: claves de los documentos emitidos (y de los marcados como ya enviados). */
const comunicadas = (docs: DocumentoAso[]) => new Set(docs.flatMap((d) => d.claves));

/** Guarda en el estado la lista que deja ver la tabla, sin volver a dibujar si no cambió. */
function useVisibles<T>(): [T[], (v: T[]) => void] {
  const [vis, setVis] = useState<T[]>([]);
  const poner = (v: T[]) => setVis((old) => (old.length === v.length && old.every((x, i) => x === v[i]) ? old : v));
  return [vis, poner];
}

/** Un grupo para marcar como ya enviado: sus claves, los animales y cómo se llama. */
interface ParaMarcar { claves: string[]; animales: string[]; detalle: string }

/** Botón «marcar todas las de la lista» (las que dejan ver los filtros de la tabla). */
function BotonMarcarLista({ n, marcar }: { n: number; marcar: () => void }) {
  return (
    <button className="boton chico" disabled={!n} onClick={marcar} title="Para las que ya mandaste antes de usar la app o por fuera de ella: no se arma documento y dejan de avisar.">
      {!n ? 'Marcar como ya enviadas' : `Marcar ${n === 1 ? 'la de la lista' : `las ${num(n)} de la lista`} como ya enviadas…`}
    </button>
  );
}

// ---------------------------------------------------------------- servicio

// 25/11/2026: la CDS FIV sale solo de las transferencias de embriones (sin aspiración ni producción de embriones)
type GrupoFiv = GrupoTransferencias;
const receptorasDe = (g: GrupoFiv) => g.pares.flatMap((p) => p.receptoras);
const clavesFiv = (g: GrupoFiv) => [...new Set(receptorasDe(g).flatMap((r) => [r.clave, r.claveSesion]).filter(Boolean))];

export function PestanaServicios({ ctx }: { ctx: Ctx }) {
  const { datos, aso } = ctx;
  const [metodo, setMetodo] = useState<'IA' | 'MN' | 'FIV'>('IA');
  const [raza, setRaza] = useState('Nelore');
  const [crear, setCrear] = useState<GrupoServicio | GrupoFiv | null>(null);
  const [corregir, setCorregir] = useState('');
  const [marcar, setMarcar] = useState<ParaMarcar[] | null>(null);
  const [visibles, setVisibles] = useVisibles<GrupoServicio>();
  const [visiblesFiv, setVisiblesFiv] = useVisibles<GrupoFiv>();
  const hechas = useMemo(() => clavesHechas(comunicadas(aso.documentos), datos.trabajos), [aso.documentos, datos.trabajos]);
  const [elecciones, setElecciones] = useState<Record<string, string>>(leerElecciones);
  const elegir = (toroExcel: string, toro: string) => { const e = { ...elecciones, [toroExcel.toUpperCase()]: toro }; setElecciones(e); guardarElecciones(e); };
  const grupos = useMemo(() => agruparServicios(serviciosParaCds(datos.animales, datos.eventos, ctx.toros.rgd, hechas, elecciones, ctx.toros.nombre), datos.hoy), [datos.animales, datos.eventos, ctx.toros, hechas, datos.hoy, elecciones]);
  const fiv = useMemo((): GrupoFiv[] => transferenciasParaCds(datos.animales, datos.eventos, hechas, datos.hoy, (t) => razaDelToro(datos.toros, t), cruzasDe(datos.info)), [datos.animales, datos.eventos, hechas, datos.hoy, datos.toros, datos.info]);
  // 27/11/2026: si se quitaron todos los animales del documento abierto, la ventana se cierra
  useEffect(() => { if (crear && !('filas' in crear ? grupos : fiv).some((x) => x.clave === crear.clave)) setCrear(null); }, [crear, grupos, fiv]);
  const cuenta = (met: string, rz?: string) => (met === 'FIV' ? fiv.filter((g) => !rz || g.raza === rz).length : grupos.filter((g) => g.metodo === met && (!rz || g.raza === rz)).length);
  const lista = grupos.filter((g) => g.metodo === metodo && g.raza === raza);
  // v0.9.22: inseminaciones sin toro anotado no pueden ir a la comunicación: se avisan (antes quedaban fuera en silencio)
  const sinToro = useMemo(() => serviciosSinToro(datos.animales, datos.eventos), [datos.animales, datos.eventos]);
  const sinToroAqui = metodo === 'IA' ? sinToro.filter((x) => razaAsocebu(ctx.porId.get(x.animalId)?.raza ?? '') === raza) : [];
  const listaFiv = fiv.filter((g) => g.raza === raza);
  const emitidos = aso.documentos.filter((d) => d.tipo === 'CDS' && d.metodo === metodo && d.raza === raza).sort((a, b) => (b.numero ?? 0) - (a.numero ?? 0));
  const deServicio = (g: GrupoServicio): ParaMarcar => ({ claves: g.filas.map((f) => f.clave), animales: g.filas.map((f) => f.animalId), detalle: `${g.toro} · ${cuandoTxt(g)}` });
  const deFiv = (g: GrupoFiv): ParaMarcar => ({ claves: clavesFiv(g), animales: receptorasDe(g).map((r) => r.animalId), detalle: `${g.programa} · transferencia ${fmt(g.desde)}` });
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <Chips opciones={METODOS_CDS} valor={metodo} poner={setMetodo} cuenta={(m) => cuenta(m)} nombre={(m) => NOMBRE_METODO[m]} />
      <Chips opciones={metodo === 'FIV' && fiv.some((g) => g.raza === POR_DEFINIR) ? [...RAZAS_ASOCEBU, POR_DEFINIR] : RAZAS_ASOCEBU} valor={raza} poner={setRaza} cuenta={(r) => cuenta(metodo, r)} />
      {/* 01/12/2026: la raza del embrión sale de la raza del toro y de la donante; si falta alguna, no se asume nada */}
      <AvisoRazas datos={ctx.datos} recargar={async () => { await ctx.recargarDatos?.(); }} />
      <div className="tarjeta" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <div className="fila" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
          <h2>Por comunicar · {NOMBRE_METODO[metodo]} · {raza}</h2>
          {metodo !== 'FIV'
            ? <BotonMarcarLista n={visibles.length} marcar={() => setMarcar(visibles.map(deServicio))} />
            : <BotonMarcarLista n={visiblesFiv.length} marcar={() => setMarcar(visiblesFiv.map(deFiv))} />}
        </div>
        {sinToroAqui.length > 0 && (
          <div className="aviso atencion" role="alert">
            <span>
              <b>{sinToroAqui.length === 1 ? '1 inseminación no tiene' : `${sinToroAqui.length} inseminaciones no tienen`} el toro anotado</b> y no
              {sinToroAqui.length === 1 ? ' puede' : ' pueden'} ir a la comunicación hasta que lo anotes (en la manga, con «Reproducción» del animal, o en
              REPRODUCCIÓN): {sinToroAqui.slice(0, 12).map((x) => `${identCorta(ctx.porId.get(x.animalId))} (${fmt(x.fecha)})`).join(', ')}{sinToroAqui.length > 12 ? '…' : ''}.
            </span>
          </div>
        )}
        {metodo !== 'FIV' && (
          <TablaDatos alFiltrar={setVisibles} filas={lista} clave={(g) => g.clave} vacio={metodo === 'MN' ? 'No hay servicios por monta natural anotados.' : 'Nada por comunicar.'} columnas={[
            { titulo: 'Toro', valor: (g) => g.toro, celda: (g) => (g.dosToros.length ? (
              <span style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                <span className="pill ambar">Servicio con dos toros: elige cuál va en la comunicación</span>
                <select aria-label="Toro de la comunicación" value="" onChange={(e) => elegir(g.filas[0].toroExcel, e.currentTarget.value)}>
                  <option value="">{g.toro}…</option>
                  {g.dosToros.map((t) => <option key={t} value={t}>{t}</option>)}
                </select>
              </span>
            ) : <strong>{g.toro}{g.filas.some((f) => f.toroExcel !== g.toro) ? <span className="suave" style={{ fontWeight: 400 }}> (en el Excel: {[...new Set(g.filas.filter((f) => f.toroExcel !== g.toro).map((f) => f.toroExcel))].join(', ')})</span> : null}</strong>) },
            { titulo: 'RGD del toro', valor: (g) => g.toroRgd, celda: (g) => (g.dosToros.length ? '' : g.toroRgd || <span className="pill ambar">Falta el RGD</span>) },
            { titulo: metodo === 'IA' ? 'Fecha del servicio' : 'Período', valor: (g) => g.fecha ?? g.mes, celda: (g) => cuandoTxt(g) },
            { titulo: 'Año', valor: (g) => g.desde.slice(0, 4) },
            { titulo: 'Vacas', num: true, valor: (g) => g.filas.length },
            { titulo: 'Vence', valor: (g) => g.plazo.vence, celda: (g) => fmt(g.plazo.vence) },
            { titulo: 'Plazo', valor: (g) => g.plazo.estado, celda: (g) => <BadgePlazo p={g.plazo} /> },
            { titulo: '', sinFiltro: true, valor: () => '', celda: (g) => (
              <span className="fila" style={{ gap: 6, flexWrap: 'nowrap' }}>
                <button className="boton chico primario" disabled={g.dosToros.length > 0} title={g.dosToros.length ? 'Primero elige el toro' : ''} onClick={() => setCrear(g)}>Crear CDS…</button>
                <button className="boton chico" onClick={() => setMarcar([deServicio(g)])}>Ya enviada</button>
              </span>
            ) },
          ]} />
        )}
        {metodo === 'FIV' && (
          <TablaDatos alFiltrar={setVisiblesFiv} filas={listaFiv} clave={(g) => g.clave} vacio="No hay transferencias de embriones por comunicar." columnas={[
            { titulo: 'Trabajo', valor: (g) => g.programa, celda: (g) => <strong>{g.programa}</strong> },
            { titulo: 'Transferencia', valor: (g) => g.desde, celda: (g) => (g.desde === g.hasta ? fmt(g.desde) : `${fmt(g.desde)} al ${fmt(g.hasta)}`) },
            { titulo: 'Receptoras', num: true, valor: (g) => receptorasDe(g).length },
            { titulo: 'Acasalamientos', num: true, valor: (g) => g.pares.length, celda: (g) => <span title={g.pares.map((p) => `${p.donante || 'sin donante'} × ${p.toro || 'sin toro'}: ${p.receptoras.length}`).join('\n')}>{num(g.pares.length)}</span> },
            { titulo: 'Sin toro', num: true, valor: (g) => g.sinToro, celda: (g) => (g.sinToro ? <span className="pill ambar">{num(g.sinToro)} sin toro</span> : '') },
            ...(raza === POR_DEFINIR ? [{ titulo: 'Por qué no se sabe la raza', valor: (g: GrupoFiv) => (g.faltan ?? []).join(' · '), celda: (g: GrupoFiv) => <span style={{ color: 'var(--rojo, #b3261e)', fontWeight: 600 }}>{(g.faltan ?? []).join(' · ') || 'Falta la raza de un padre'}</span> }] : []),
            { titulo: 'Plazo', valor: (g) => g.plazo.estado, celda: (g) => <BadgePlazo p={g.plazo} /> },
            { titulo: '', sinFiltro: true, valor: () => '', celda: (g) => (
              <span className="fila" style={{ gap: 6, flexWrap: 'nowrap' }}>
                {g.raza === POR_DEFINIR
                  ? <span className="pill rojo" title="Completa la raza del toro o de la donante (arriba, «Completar las razas…»)">Raza por definir</span>
                  : <button className="boton chico primario" onClick={() => setCrear(g)}>Crear CDS FIV…</button>}
                <button className="boton chico" onClick={() => setMarcar([deFiv(g)])}>Ya enviada</button>
                {transferenciasDelTrabajo(ctx.datos, g.programa).length > 0 && <button className="boton chico" title="Corregir donantes y toros de las transferencias de este trabajo" onClick={() => setCorregir(g.programa)}>Corregir donantes y toros…</button>}
              </span>
            ) },
          ]} />
        )}
        <span className="suave">Entran las vacas con registro (RGD, L.A., RGN, arete ASOCEBÚ o ASOCRALE) servidas con toro conocido, aunque el diagnóstico haya salido vacía. Plazo: 15 días desde el servicio (en FIV, desde la primera transferencia). La FIV sale de las transferencias de embriones de cada trabajo (no hace falta anotar la aspiración ni los embriones). Si el Excel dice dos toros juntos y uno es Carcaza, va Carcaza; en otros casos eliges tú.</span>
      </div>
      <Emitidos ctx={ctx} docs={emitidos} />
      {/* 27/11/2026: el documento sigue a la lista (si se quita un animal, se va de la ventana) */}
      {crear && 'filas' in crear && (() => { const g = grupos.find((x) => x.clave === crear.clave); return g ? <CrearCds ctx={ctx} g={g} cerrar={() => setCrear(null)} /> : null; })()}
      {crear && 'pares' in crear && (() => { const g = fiv.find((x) => x.clave === crear.clave); return g ? <CrearFiv ctx={ctx} g={g} cerrar={() => setCrear(null)} /> : null; })()}
      <Quitados ctx={ctx} tipo="CDS" />
      {corregir && <CorregirAcasalamientos datos={ctx.datos} programa={corregir} recargar={async () => { await ctx.recargarDatos?.(); }} cerrar={() => setCorregir('')} />}
      {marcar && <MarcarEnviadas ctx={ctx} tipo="CDS" metodo={metodo} raza={raza} grupos={marcar} cerrar={() => setMarcar(null)} />}
    </div>
  );
}

function CampoNumero({ n, setN, sugerido }: { n: string; setN: (v: string) => void; sugerido: number | null }) {
  return (
    <label className="campo-editar"><span className="k">N.º del documento</span>
      <input type="text" inputMode="numeric" value={n} onChange={(e) => setN(e.currentTarget.value)} placeholder={sugerido === null ? 'escribe el primero' : ''} />
      <span className="suave">{sugerido === null ? 'Es el primero de esta serie: escribe su número; después la app propone el siguiente.' : `La app propone el ${sugerido} (sigue al último de esta serie).`}</span>
    </label>
  );
}

function useCrear(ctx: Ctx, cerrar: () => void) {
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null);
  const [guardando, setGuardando] = useState(false);
  const correr = async (f: () => Promise<string>) => {
    setGuardando(true);
    try {
      const t = await f();
      await ctx.recargarAso();
      setMsg({ ok: true, t });
      setTimeout(cerrar, 2500);
    } catch (err) {
      setMsg({ ok: false, t: 'No se guardó: ' + api.textoError(err) });
    } finally {
      setGuardando(false);
    }
  };
  return { msg, setMsg, guardando, correr };
}

function CrearCds({ ctx, g, cerrar }: { ctx: Ctx; g: GrupoServicio; cerrar: () => void }) {
  const sugerido = siguienteNumero(ctx.aso.documentos, 'CDS', g.metodo, g.raza);
  const [n, setN] = useState(sugerido === null ? '' : String(sugerido));
  const [fecha, setFecha] = useState(fmt(ctx.datos.hoy));
  const [rgd, setRgd] = useState(g.toroRgd);
  const { msg, setMsg, guardando, correr } = useCrear(ctx, cerrar);
  const clave: ClavePlantilla = g.metodo === 'IA' ? 'CDS-IA' : 'CDS-MN';
  const nHojas = trozos(g.filas, POR_HOJA[clave]).length;
  const crear = (modo: ModoEntrega) => {
    const numero = Number(n);
    const f = leerFecha(fecha);
    if (!Number.isInteger(numero) || numero <= 0) { setMsg({ ok: false, t: 'Escribe el N.º del documento.' }); return; }
    if (!f || f === 'error') { setMsg({ ok: false, t: 'Escribe la fecha de envío como dd/mm/aaaa.' }); return; }
    void correr(async () => {
      // un solo documento: si no entra en una hoja, sigue en otra con el mismo N.º
      const doc: DocCds = {
        metodo: g.metodo as 'IA' | 'MN', raza: g.raza, numero, fechaEnvio: f, desde: g.desde, hasta: g.hasta, toro: g.toro, toroRgd: rgd.trim(),
        filas: g.filas.map((x) => ({ rgn: x.rgn, rgd: x.rgd, fecha: x.fecha, observacion: '' })),
      };
      const titulo = `CDS ${g.metodo} N.º ${numero} · ${g.raza} · ${g.toro} · ${cuandoTxt(g)}`;
      const { html, hojas } = htmlDocumentoAsocebu(clave, doc, titulo);
      await guardar('cds_crear', { insertar: { asocebu_documentos: [filaDocumento({ tipo: 'CDS', metodo: g.metodo, raza: g.raza, numero, fecha: f, titulo, datos: { ...doc, animales: g.filas.map((x) => x.animalId) }, claves: g.filas.map((x) => x.clave) }, ctx.equipo)] } });
      const como = await entregarDocumento(html, titulo, modo);
      return `Listo: la CDS N.º ${numero} quedó guardada${hojas > 1 ? ` (${hojas} hojas, todas con el N.º ${numero})` : ''}. ${como}; en «Ya emitidas» la vuelves a descargar, imprimir o bajar en Excel.`;
    });
  };
  return (
    <div className="dialogo-fondo" onMouseDown={cerrar}>
      <div className="dialogo" style={{ width: 'min(820px, 100%)', maxHeight: '90vh', overflow: 'auto' }} onMouseDown={(e) => e.stopPropagation()}>
        <h2 style={{ margin: 0 }}>Comunicación de servicio · {NOMBRE_METODO[g.metodo]} · {g.raza}</h2>
        <span className="muted">Toro {g.toro} · {g.fecha ? 'Servicio del ' : ''}{cuandoTxt(g)} · {num(g.filas.length)} vacas{nHojas > 1 ? ` · Van en ${nHojas} hojas (${POR_HOJA[clave]} por hoja), todas con el mismo N.º` : ''}</span>
        <div className="rejilla-editar">
          <CampoNumero n={n} setN={setN} sugerido={sugerido} />
          <label className="campo-editar"><span className="k">Fecha de envío</span><input type="text" value={fecha} onChange={(e) => setFecha(e.currentTarget.value)} /></label>
          <label className="campo-editar"><span className="k">RGD del toro</span><input type="text" value={rgd} onChange={(e) => setRgd(e.currentTarget.value)} placeholder="anótalo en REPRODUCCIÓN › Toros" /></label>
        </div>
        <TablaDatos alto="320px" filas={g.filas} clave={(x) => x.clave} animal={(x) => ctx.porId.get(x.animalId)} columnas={[
          { titulo: 'Matriz', valor: (x) => { const a = ctx.porId.get(x.animalId); return a ? textoAnimal(a) : ''; }, celda: (x) => { const a = ctx.porId.get(x.animalId); return a ? <ChipAnimal a={a} sinLapiz /> : '—'; } },
          { titulo: 'RGN', valor: (x) => x.rgn },
          { titulo: 'RGD / L.A.', valor: (x) => x.rgd },
          { titulo: 'Fecha', valor: (x) => x.fecha, celda: (x) => fmt(x.fecha) },
          { titulo: 'Diagnóstico', valor: (x) => x.diagnostico || 'sin diagnóstico' },
          { titulo: '', sinFiltro: true, valor: () => '', celda: (x) => <BotonQuitarFila ctx={ctx} filas={[{ animalId: x.animalId, clave: x.clave }]} tipo="CDS" texto={identCorta(ctx.porId.get(x.animalId))} /> },
        ]} />
        {msg && <div className={'aviso ' + (msg.ok ? 'ok' : 'error')}><span>{msg.t}</span></div>}
        <div className="fila" style={{ justifyContent: 'flex-end', gap: 8 }}>
          <button className="boton" onClick={cerrar}>Cancelar</button>
          <button className="boton" disabled={guardando} onClick={() => crear('imprimir')}>Crear e imprimir</button>
          <button className="boton primario" disabled={guardando} onClick={() => crear('pdf')}>{guardando ? 'Armando…' : 'Crear y descargar el PDF'}</button>
        </div>
      </div>
    </div>
  );
}

function CrearFiv({ ctx, g, cerrar }: { ctx: Ctx; g: GrupoFiv; cerrar: () => void }) {
  const sugerido = siguienteNumero(ctx.aso.documentos, 'CDS', 'FIV', g.raza);
  const [n, setN] = useState(sugerido === null ? '' : String(sugerido));
  const [fecha, setFecha] = useState(fmt(ctx.datos.hoy));
  // 01/12/2026: frescos = aspiración (día 1) y FIV (día 2) desde la transferencia (día 9), solo el stock;
  // congelados = embriones congelados transferidos y stock = las transferencias de cada acasalamiento, sin fechas
  const [embriones, setEmbriones] = useState<'' | 'frescos' | 'congelados'>('');
  const fechaTe = g.desde;
  const { msg, setMsg, guardando, correr } = useCrear(ctx, cerrar);
  const crear = (modo: ModoEntrega) => {
    const numero = Number(n);
    const f = leerFecha(fecha);
    if (!Number.isInteger(numero) || numero <= 0) { setMsg({ ok: false, t: 'Escribe el N.º del documento.' }); return; }
    if (!f || f === 'error') { setMsg({ ok: false, t: 'Escribe la fecha como dd/mm/aaaa.' }); return; }
    if (!embriones) { setMsg({ ok: false, t: 'Elige si los embriones transferidos eran frescos o congelados.' }); return; }
    void correr(async () => {
      const frescos = embriones === 'frescos';
      const doc: DocFiv = {
        raza: g.raza, numero, fechaEnvio: f, fechaOpu: frescos ? sumarDias(fechaTe, -8) : '', fechaFiv: frescos ? sumarDias(fechaTe, -7) : '',
        pares: g.pares.map((p) => { const d = p.donanteId ? ctx.porId.get(p.donanteId) : undefined; const tr = p.receptoras.length; return { toro: p.toro, toroRgd: ctx.toros.rgd(p.toro), dosis: null, donadora: d ? (d.nombre || (d.rgn && d.rgn !== (d.rgd || d.la) ? d.rgn : '') || identCorta(d)) : p.nombre || p.donante, donadoraRgd: d ? d.rgd || d.la || d.rgn : p.donante, congelados: frescos ? null : tr, viables: null, stock: tr }; }),
        receptoras: g.pares.flatMap((p, k) => p.receptoras.map((r) => { const a = ctx.porId.get(r.animalId); return { ac: k + 1, receptora: a ? identReceptora(a) : '', fecha: r.fecha }; })),
      };
      const titulo = `CDS FIV N.º ${numero} · ${g.raza} · ${g.programa}`;
      const { html, hojas } = htmlDocumentoAsocebu('CDS-FIV', doc, titulo);
      await guardar('cds_fiv_crear', { insertar: { asocebu_documentos: [filaDocumento({ tipo: 'CDS', metodo: 'FIV', raza: g.raza, numero, fecha: f, titulo, datos: doc as unknown as Record<string, unknown>, claves: clavesFiv(g) }, ctx.equipo)] } });
      const como = await entregarDocumento(html, titulo, modo);
      return `Listo: la CDS FIV N.º ${numero} quedó guardada${hojas > 1 ? ` (${hojas} hojas con el mismo N.º)` : ''}. ${como}.`;
    });
  };
  return (
    <div className="dialogo-fondo" onMouseDown={cerrar}>
      <div className="dialogo" style={{ width: 'min(760px, 100%)' }} onMouseDown={(e) => e.stopPropagation()}>
        <h2 style={{ margin: 0 }}>Comunicación de servicio FIV · {g.raza}</h2>
        <span className="muted">{g.programa} · transferencia {g.desde === g.hasta ? fmt(g.desde) : `del ${fmt(g.desde)} al ${fmt(g.hasta)}`} · {num(g.pares.length)} acasalamientos · {num(receptorasDe(g).length)} receptoras (10 acasalamientos y 75 receptoras por hoja)</span>
        {g.sinToro > 0 && <span className="pill ambar" style={{ alignSelf: 'flex-start' }}>{num(g.sinToro)} {g.sinToro === 1 ? 'transferencia no tiene' : 'transferencias no tienen'} el toro anotado: esa fila va sin toro.</span>}
        <TablaDatos sinCuenta alto="260px" filas={g.pares} clave={(p) => `${p.donanteId || p.donante}|${p.toro}`} columnas={[
          { titulo: 'Donante', valor: (p) => p.donante, celda: (p) => { const d = p.donanteId ? ctx.porId.get(p.donanteId) : undefined; return d ? <ChipAnimal a={d} sinLapiz /> : p.donante; } },
          { titulo: 'Toro', valor: (p) => (p.toro ? ctx.toros.texto(p.toro) : 'Sin toro') },
          { titulo: 'Receptoras', num: true, valor: (p) => p.receptoras.length, celda: (p) => (
            <details className="receptoras-quitar">
              <summary>{num(p.receptoras.length)}</summary>
              {p.receptoras.map((r) => (
                <span key={r.clave} className="fila" style={{ gap: 6, alignItems: 'center', justifyContent: 'flex-end' }}>
                  {identCorta(ctx.porId.get(r.animalId))} · {fmt(r.fecha)}
                  <BotonQuitarFila ctx={ctx} filas={[{ animalId: r.animalId, clave: r.clave }]} tipo="CDS" texto={`la receptora ${identCorta(ctx.porId.get(r.animalId))}`} chico />
                </span>
              ))}
            </details>
          ) },
        ]} />
        <div className={'embriones-elegir' + (embriones ? '' : ' falta')}>
          <span className="etiqueta-seccion">¿Los embriones transferidos eran frescos o congelados?</span>
          <span className="lotes-elegir">
            <button type="button" className={embriones === 'frescos' ? 'on' : ''} onClick={() => setEmbriones('frescos')}>Frescos</button>
            <button type="button" className={embriones === 'congelados' ? 'on' : ''} onClick={() => setEmbriones('congelados')}>Congelados</button>
          </span>
          <span className="suave">
            {embriones === 'frescos'
              ? `Se llenan la fecha de aspiración (${fmt(sumarDias(fechaTe, -8))}, día 1) y de FIV (${fmt(sumarDias(fechaTe, -7))}, día 2), contando desde la transferencia del ${fmt(fechaTe)} (día 9), y el stock a transferir de cada acasalamiento. Lo demás queda vacío.${g.desde !== g.hasta ? ` Ojo: las transferencias van del ${fmt(g.desde)} al ${fmt(g.hasta)}; se cuenta desde la primera.` : ''}`
              : embriones === 'congelados'
                ? 'En cada acasalamiento, «Cantidad de embriones congelados» y «Stock a transferir» = cuántas transferencias tuvo. Las fechas de aspiración y de FIV quedan vacías.'
                : 'Elige una: cambia lo que se llena en el documento.'}
          </span>
        </div>
        <div className="rejilla-editar">
          <CampoNumero n={n} setN={setN} sugerido={sugerido} />
          <label className="campo-editar"><span className="k">Fecha</span><input type="text" value={fecha} onChange={(e) => setFecha(e.currentTarget.value)} /></label>
        </div>
        {msg && <div className={'aviso ' + (msg.ok ? 'ok' : 'error')}><span>{msg.t}</span></div>}
        <div className="fila" style={{ justifyContent: 'flex-end', gap: 8 }}>
          <button className="boton" onClick={cerrar}>Cancelar</button>
          <button className="boton" disabled={guardando} onClick={() => crear('imprimir')}>Crear e imprimir</button>
          <button className="boton primario" disabled={guardando} onClick={() => crear('pdf')}>{guardando ? 'Armando…' : 'Crear y descargar el PDF'}</button>
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- nacimiento

const POR_DEFINIR = 'Por definir';

export function PestanaNacimientos({ ctx }: { ctx: Ctx }) {
  const { datos, aso } = ctx;
  const [metodo, setMetodo] = useState<string>('IA');
  const [raza, setRaza] = useState('Nelore');
  const [crear, setCrear] = useState<GrupoNacimiento | null>(null);
  const [marcar, setMarcar] = useState<ParaMarcar[] | null>(null);
  const [visibles, setVisibles] = useVisibles<GrupoNacimiento>();
  const hechas = useMemo(() => clavesHechas(comunicadas(aso.documentos), datos.trabajos), [aso.documentos, datos.trabajos]);
  const yaEnAsocebu = useMemo(() => new Set(datos.asocebu.map((r) => r.animalId).filter((x): x is string => !!x)), [datos.asocebu]);
  // 25/11/2026: los terneros que no van (y por qué), para que cuadren los números con NACIMIENTOS
  const { grupos, fuera } = useMemo(() => {
    const fuera: { a: Animal; motivo: string }[] = [];
    const g = agruparNacimientos(nacimientosParaCdn(datos.animales, datos.eventos, ctx.familia, ctx.toros.rgd, hechas, yaEnAsocebu, datos.hoy, (id, motivo) => {
      const a = ctx.porId.get(id);
      if (a && motivo !== 'ya comunicado' && !/archivo de terneros/.test(motivo)) fuera.push({ a, motivo });
    }), datos.hoy).map((x) => (x.raza ? x : { ...x, raza: POR_DEFINIR }));
    return { grupos: g, fuera };
  }, [datos.animales, datos.eventos, ctx.familia, ctx.toros, ctx.porId, hechas, yaEnAsocebu, datos.hoy]);
  const [verFuera, setVerFuera] = useState(false);
  useEffect(() => { if (crear && !grupos.some((x) => x.clave === crear.clave)) setCrear(null); }, [crear, grupos]);
  const fueraRaza = fuera.filter((x) => (razaAsocebu(x.a.raza) || POR_DEFINIR) === raza || (!razaAsocebu(x.a.raza) && raza === POR_DEFINIR));
  const razas = grupos.some((g) => g.raza === POR_DEFINIR) ? [...RAZAS_ASOCEBU, POR_DEFINIR] : RAZAS_ASOCEBU;
  const met = (g: GrupoNacimiento) => g.metodo || POR_DEFINIR;
  const metodos = [...METODOS_CDN, POR_DEFINIR];
  const lista = grupos.filter((g) => met(g) === metodo && g.raza === raza);
  const emitidos = aso.documentos.filter((d) => d.tipo === 'CDN' && (d.metodo === metodo || (metodo === 'FIV' && d.metodo === 'TE')) && d.raza === raza).sort((a, b) => (b.numero ?? 0) - (a.numero ?? 0));
  const deCamada = (g: GrupoNacimiento): ParaMarcar => ({ claves: g.filas.map((f) => f.clave), animales: g.filas.map((f) => f.animalId), detalle: g.trabajo });
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <Chips opciones={metodos} valor={metodo} poner={setMetodo} cuenta={(m) => grupos.filter((g) => met(g) === m).reduce((a, g) => a + g.filas.length, 0)} nombre={(m) => NOMBRE_METODO[m] ?? m} />
      <Chips opciones={razas} valor={raza} poner={setRaza} cuenta={(r) => grupos.filter((g) => met(g) === metodo && g.raza === r).reduce((a, g) => a + g.filas.length, 0)} />
      <div className="tarjeta" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <div className="fila" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
          <h2>Por comunicar · {NOMBRE_METODO[metodo] ?? metodo} · {raza}</h2>
          <BotonMarcarLista n={visibles.length} marcar={() => setMarcar(visibles.map(deCamada))} />
        </div>
        <TablaDatos alFiltrar={setVisibles} filas={lista} clave={(g) => g.clave} vacio="Ningún ternero por comunicar." columnas={[
          { titulo: 'Camada (trabajo)', valor: (g) => g.trabajo, celda: (g) => <strong>{g.trabajo}</strong> },
          { titulo: 'Terneros', num: true, valor: (g) => g.filas.length, celda: (g) => (
            // 01/12/2026: quitar un ternero (muerto, etc.) sin abrir la CDN
            <details className="receptoras-quitar">
              <summary>{num(g.filas.length)}</summary>
              {g.filas.map((f) => { const a = ctx.porId.get(f.animalId); return (
                <span key={f.clave} className="fila" style={{ gap: 6, alignItems: 'center', justifyContent: 'flex-end' }}>
                  {a ? (a.ternero ? `Ternero ${a.ternero}` : identCorta(a)) : f.animalId}{a && conBaja(a) ? ` · ${a.estado.toLowerCase()}` : ''}
                  <BotonQuitarFila ctx={ctx} filas={[{ animalId: f.animalId, clave: f.clave }]} tipo="CDN" texto={a?.ternero ? `el ternero ${a.ternero}` : `el ternero ${identCorta(a)}`} motivo={a && conBaja(a) ? 'Murió' : ''} chico />
                </span>
              ); })}
            </details>
          ) },
          { titulo: 'Por revisar', valor: (g) => g.filas.filter((f) => f.problemas.length).length, celda: (g) => { const k = g.filas.filter((f) => f.problemas.length).length; return k ? <span className="pill ambar" title={[...new Set(g.filas.flatMap((f) => f.problemas))].join(' · ')}>{num(k)} con algo que revisar</span> : ''; } },
          { titulo: 'Primer nacimiento', valor: (g) => g.desde, celda: (g) => fmt(g.desde) },
          { titulo: 'Vence', valor: (g) => g.plazo.vence, celda: (g) => fmt(g.plazo.vence) },
          { titulo: 'Plazo', valor: (g) => g.plazo.estado, celda: (g) => <BadgePlazo p={g.plazo} /> },
          { titulo: '', sinFiltro: true, valor: () => '', celda: (g) => (
            <span className="fila" style={{ gap: 6, flexWrap: 'nowrap' }}>
              <button className="boton chico primario" onClick={() => setCrear(g)}>Crear CDN…</button>
              <button className="boton chico" onClick={() => setMarcar([deCamada(g)])}>Ya enviada</button>
            </span>
          ) },
        ]} />
        <span className="suave">Terneros de los últimos 12 meses de padre y madre con registro (en FIV, la donante: RGN, RGD, L.A., arete -A o ASOCRALE), que todavía no están en tu archivo de terneros de ASOCEBÚ; sin padre o sin madre conocidos («PENDIENTE») o de madre comercial no van: se ven abajo, en «Terneros que no van a ASOCEBÚ», con el porqué. Si la raza está pendiente o la madre escrita no se encuentra, el ternero sale en su camada, marcado para corregirlo con el lápiz. La camada sale del servicio de la madre (entre 240 y 320 días antes) o de su último trabajo; si no, de los nacidos a ±20 días. Plazo: 45 días desde el primer ternero de la camada.</span>
      </div>
      {fueraRaza.length > 0 && (
        <div className="tarjeta" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div className="fila" style={{ gap: 10, alignItems: 'center' }}>
            <h3 style={{ margin: 0 }}>Terneros {raza} que no van a ASOCEBÚ ({num(fueraRaza.length)})</h3>
            <span className="muted">Nacidos en los últimos 12 meses que no se presentan, con el porqué. Corrígelos con el lápiz ✎ si corresponde.</span>
            <span style={{ flex: 1 }} />
            <button className="boton chico" onClick={() => setVerFuera(!verFuera)}>{verFuera ? 'Ocultar' : 'Ver cuáles y por qué'}</button>
          </div>
          {verFuera && (
            <TablaDatos sinCuenta alto="360px" filas={fueraRaza} clave={(x) => x.a.id} columnas={[
              { titulo: 'Ternero', valor: (x) => textoAnimal(x.a), celda: (x) => <ChipAnimal a={x.a} /> },
              { titulo: 'Nació', valor: (x) => x.a.nacimiento ?? '', celda: (x) => fmt(x.a.nacimiento) },
              { titulo: 'Padre', valor: (x) => x.a.padre },
              { titulo: 'Madre', valor: (x) => x.a.donante || x.a.madreEid || x.a.madreLid },
              { titulo: 'Por qué no va', valor: (x) => x.motivo },
            ]} />
          )}
        </div>
      )}
      <Emitidos ctx={ctx} docs={emitidos} />
      {crear && (() => { const g = grupos.find((x) => x.clave === crear.clave); return g ? <CrearCdn ctx={ctx} g={g} cerrar={() => setCrear(null)} /> : null; })()}
      <Quitados ctx={ctx} tipo="CDN" />
      {marcar && <MarcarEnviadas ctx={ctx} tipo="CDN" metodo={metodo} raza={raza} grupos={marcar} cerrar={() => setMarcar(null)} />}
    </div>
  );
}

/** Fecha del servicio que dice la clave «CDS|IA|vaca|aaaa-mm-dd» (para proponer la misma CDS a las vacas de ese día). */
/** Con qué servicio se agrupa: la fecha (IA, MN) o la sesión entera (FIV). */
const fechaServicio = (clave: string) => (clave.startsWith('FIV|') ? clave : clave.split('|')[3] ?? '');

function CrearCdn({ ctx, g, cerrar }: { ctx: Ctx; g: GrupoNacimiento; cerrar: () => void }) {
  const editar = useContext(EditorAnimal);
  const [metodo, setMetodo] = useState<MetodoCdn | ''>(g.metodo);
  const raza = g.raza === POR_DEFINIR ? '' : g.raza;
  const sugerido = metodo ? siguienteNumero(ctx.aso.documentos, 'CDN', metodo, raza) : null;
  const [n, setN] = useState(sugerido === null ? '' : String(sugerido));
  // nombre: el que escribe el dueño (o el que ya tiene el ternero), en mayúsculas y con «DEL REINO» si se marca
  const [nombres, setNombres] = useState<Record<string, string>>(() => Object.fromEntries(g.filas.map((f) => [f.clave, ctx.porId.get(f.animalId)?.nombre ?? ''])));
  const [sufijo, setSufijo] = useState(true);
  const final = (f: FilaNacimiento) => nombreCdn(nombres[f.clave] ?? '', sufijo);
  // RGN: el que escribe el dueño; la app propone los correlativos de cada serie (REI, REIG, REIL)
  const [rgns, setRgns] = useState<Record<string, string>>(() => Object.fromEntries(g.filas.filter((f) => f.rgn).map((f) => [f.clave, f.rgn])));
  // CDS del servicio de cada madre («IA-17»): la del documento que la comunicó; si no se sabe, se escribe
  const [cds, setCds] = useState<Record<string, string>>(() => Object.fromEntries(g.filas.map((f) => [f.clave, cdsDeNacimiento(f.claveServicio, ctx.aso.documentos)])));
  // RGD de cada toro: del catálogo; si falta, se pregunta una vez y queda en el catálogo
  const padres = useMemo(() => [...new Set(g.filas.map((f) => f.padre).filter(Boolean))], [g.filas]);
  // del catálogo; si no está, el que se anotó en una sesión de embriones FIV con ese toro
  const rgdSesion = (p: string) => ctx.aso.sesiones.find((s) => s.toroRgd && s.toro.trim().toUpperCase() === p.trim().toUpperCase())?.toroRgd ?? '';
  const [rgdToros, setRgdToros] = useState<Record<string, string>>(() => Object.fromEntries(padres.map((p) => [p, ctx.toros.rgd(p) || rgdSesion(p)])));
  const sinRgd = padres.filter((p) => !ctx.toros.rgd(p));
  const { msg, setMsg, guardando, correr } = useCrear(ctx, cerrar);
  const usados = useMemo(() => [
    ...ctx.aso.documentos.filter((d) => d.tipo === 'CDN').flatMap((d) => ((d.datos.filas as { nombre: string }[] | undefined) ?? []).map((f) => f.nombre)),
    ...ctx.datos.animales.filter((a) => a.nombre && !g.filas.some((f) => f.animalId === a.id)).map((a) => a.nombre ?? ''),
  ], [ctx.aso.documentos, ctx.datos.animales, g.filas]);
  const existentes = useMemo(() => ctx.datos.animales.flatMap((a) => [a.rgn, a.rgd]).filter(Boolean), [ctx.datos.animales]);
  const usadosPorOtros = useMemo(() => {
    const m = new Map<string, string>();
    for (const a of ctx.datos.animales) for (const r of [a.rgn, a.rgd]) if (r) m.set(claveRgn(r), textoAnimal(a));
    return m;
  }, [ctx.datos.animales]);
  const propios = Object.fromEntries(g.filas.map((f) => { const a = ctx.porId.get(f.animalId); return [f.clave, a ? textoAnimal(a) : '']; }));
  const repRgn = rgnRepetidos(Object.fromEntries(g.filas.map((f) => [f.clave, rgns[f.clave] ?? ''])), usadosPorOtros, propios);
  const repetido = (f: FilaNacimiento) => {
    const v = final(f);
    if (!v) return '';
    if (nombreRepetido(v, usados)) return 'ese nombre ya lo tiene otro animal';
    if (g.filas.some((o) => o.clave !== f.clave && nombreRepetido(v, [final(o)]))) return 'repetido en esta lista';
    return '';
  };
  // al escribir la CDS de una vaca, las demás del mismo toro y el mismo día de servicio que estén vacías toman la misma
  const ponerCds = (f: FilaNacimiento, v: string) => {
    const x = { ...cds, [f.clave]: v };
    const dia = fechaServicio(f.claveServicio);
    // 25/11/2026: en FIV una sola CDS comunica todas las transferencias del trabajo (con cualquier toro y donante)
    const fiv = (c: string) => c.startsWith('CDS|FIV|') || c.startsWith('FIV|');
    for (const o of g.filas) {
      if (o.clave === f.clave || (cds[o.clave] ?? '').trim()) continue;
      if (fiv(f.claveServicio) ? fiv(o.claveServicio) && o.trabajo === f.trabajo : o.padre === f.padre && dia && fechaServicio(o.claveServicio) === dia) x[o.clave] = v;
    }
    setCds(x);
  };
  const clave: ClavePlantilla = raza === 'Girolando' ? 'CDN-Girolando' : 'CDN';
  const nHojas = trozos(g.filas, POR_HOJA[clave]).length;
  const series = [...new Set(g.filas.map((f) => prefijoRgn(f.raza)).filter(Boolean))];
  const rellenar = () => setRgns({ ...propuestos, ...Object.fromEntries(Object.entries(rgns).filter(([, v]) => v.trim())) });
  const ordenadas = ordenarCdn(g.filas.map((f) => ({ ...f, cds: (cds[f.clave] ?? '').trim().toUpperCase() })));
  // los RGN se proponen en el orden del documento (correlativos de arriba abajo)
  const propuestos = useMemo(() => proponerRgns(ordenadas.map((f) => ({ clave: f.clave, raza: f.raza })), rgns, existentes), [rgns, existentes, cds]); // eslint-disable-line react-hooks/exhaustive-deps
  const crear = (modo: ModoEntrega) => {
    const numero = Number(n);
    if (!metodo) { setMsg({ ok: false, t: 'Elige el método reproductivo.' }); return; }
    if (!raza) { setMsg({ ok: false, t: 'La raza de estos terneros está pendiente: corrígela con el lápiz antes de crear la comunicación.' }); return; }
    if (!Number.isInteger(numero) || numero <= 0) { setMsg({ ok: false, t: 'Escribe el N.º del documento.' }); return; }
    if (g.filas.some((f) => !final(f))) { setMsg({ ok: false, t: 'Escribe el nombre de cada ternero.' }); return; }
    if (g.filas.some((f) => repetido(f))) { setMsg({ ok: false, t: 'Hay nombres repetidos (en rojo): cámbialos.' }); return; }
    const faltan = g.filas.filter((f) => !(rgns[f.clave] ?? '').trim()).length;
    if (faltan) { setMsg({ ok: false, t: `Falta el RGN de ${num(faltan)} ${faltan === 1 ? 'ternero' : 'terneros'}: escríbelo o usa «Rellenar automáticamente».` }); return; }
    if (Object.keys(repRgn).length) { setMsg({ ok: false, t: 'Hay RGN repetidos (en rojo): cámbialos.' }); return; }
    void correr(async () => {
      // los RGD de toro escritos aquí quedan en el catálogo (REPRODUCCIÓN › Toros)
      const cuandoT = ahoraLocal();
      const paraToros = rgdParaGuardar(ctx.datos.toros, padres.map((p) => ({ nombre: p, rgd: rgdToros[p] ?? '' })), ctx.equipo, cuandoT, nuevoId);
      const cambiosToros = [...paraToros.cambios, ...paraToros.nuevos];
      if (cambiosToros.length) await api.guardarToros({ cuando: cuandoT, usuario: '', ...paraToros });
      const doc: DocCdn = {
        metodo, raza, numero, anio: g.desde.slice(0, 4),
        filas: ordenadas.map((f) => {
          const a = ctx.porId.get(f.animalId);
          return {
            nombre: final(f), rgn: rgns[f.clave].trim().toUpperCase(), arete: a?.ternero || f.areteA, sexo: f.sexo, nacimiento: f.nacimiento, peso: a?.pesoNacimiento ?? null,
            padre: f.padre.toUpperCase(), padreRgd: (rgdToros[f.padre] ?? f.padreRgd).trim().toUpperCase(), recp: f.receptoraTxt, madreRgn: f.madreRgn, madreRgd: f.madreRgd, cds: f.cds,
          };
        }),
      };
      const titulo = `CDN ${metodo} N.º ${numero} · ${raza} · ${g.trabajo}`;
      const { html, hojas } = htmlDocumentoAsocebu(clave, doc, titulo);
      // cada ternero queda con su RGN y en estado PENDIENTE hasta que el técnico lo confirme
      const estados = g.filas.map((f) => filaEstado({ animalId: f.animalId, etapa: 'RGN', estado: 'Pendiente', motivo: 'Esperando confirmación del técnico', fecha: ctx.datos.hoy, adn: '', observacion: `RGN ${rgns[f.clave].trim().toUpperCase()} · CDN ${metodo} N.º ${numero}`, origen: `CDN ${metodo} N.º ${numero}` }, ctx.equipo));
      await guardar('cdn_crear', { insertar: { asocebu_documentos: [filaDocumento({ tipo: 'CDN', metodo, raza, numero, fecha: ctx.datos.hoy, titulo, datos: { ...doc, animales: ordenadas.map((f) => f.animalId) }, claves: g.filas.map((f) => f.clave) }, ctx.equipo)], asocebu_estados: estados } });
      // el RGN y el nombre quedan en la ficha de cada ternero
      const base = new Map<string, Animal>();
      const cambios = new Map<string, Partial<Animal>>();
      for (const f of g.filas) {
        const a = ctx.porId.get(f.animalId);
        if (!a) continue;
        const c: Partial<Animal> = {};
        const r = rgns[f.clave].trim().toUpperCase();
        if (a.rgn !== r) c.rgn = r;
        if ((a.nombre ?? '') !== final(f)) c.nombre = final(f);
        if (Object.keys(c).length) { base.set(a.id, a); cambios.set(a.id, c); }
      }
      if (cambios.size) await api.guardarCambios(cambiosParaGuardar(base, cambios, [], new Set(), ctx.datos.hoy, ctx.equipo));
      if (cambios.size || cambiosToros.length) await ctx.recargarDatos?.();
      const como = await entregarDocumento(html, titulo, modo);
      return `Listo: la CDN N.º ${numero} quedó guardada${hojas > 1 ? ` (${hojas} hojas con el mismo N.º)` : ''}. ${como}. ${num(g.filas.length)} terneros quedan con su nombre y su RGN en estado pendiente hasta que el técnico lo confirme.${cambiosToros.length ? ` El RGD de ${num(cambiosToros.length)} ${cambiosToros.length === 1 ? 'toro' : 'toros'} quedó en el catálogo.` : ''}`;
    });
  };
  return (
    <div className="dialogo-fondo" onMouseDown={cerrar}>
      <div className="dialogo" style={{ width: 'min(1220px, 100%)', maxHeight: '92vh', overflow: 'auto' }} onMouseDown={(e) => e.stopPropagation()}>
        <h2 style={{ margin: 0 }}>Comunicación de nacimiento · {raza || 'raza por definir'} · {g.trabajo}</h2>
        <span className="muted">{num(g.filas.length)} terneros{nHojas > 1 ? ` · Van en ${nHojas} hojas (${POR_HOJA[clave]} por hoja), todas con el mismo N.º` : ''} · Ordenados por la CDS de su servicio y la fecha de nacimiento</span>
        <div className="rejilla-editar">
          {!g.metodo && (
            <label className="campo-editar"><span className="k">Método reproductivo</span>
              <select value={metodo} onChange={(e) => { setMetodo(e.currentTarget.value as MetodoCdn); setN(''); }}>
                <option value="">Elige…</option>
                {METODOS_CDN.map((m) => <option key={m} value={m}>{NOMBRE_METODO[m]}</option>)}
              </select>
            </label>
          )}
          <CampoNumero n={n} setN={setN} sugerido={sugerido} />
          {padres.map((p) => (
            <label key={p} className="campo-editar"><span className="k">RGD de {p.toUpperCase()}</span>
              <input type="text" value={rgdToros[p] ?? ''} aria-label={'RGD del toro ' + p} placeholder={sinRgd.includes(p) ? 'falta: escríbelo una vez' : ''} style={{ borderColor: !(rgdToros[p] ?? '').trim() ? 'var(--ambar)' : undefined }}
                onChange={(e) => { const v = e.currentTarget.value.toUpperCase(); setRgdToros((x) => ({ ...x, [p]: v })); }} />
              {sinRgd.includes(p) && <span className="suave">No está en el catálogo de toros: queda guardado ahí.</span>}
            </label>
          ))}
        </div>
        <div className="fila" style={{ gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          <button className="boton chico primario" onClick={rellenar} disabled={!series.length}>Rellenar automáticamente los RGN</button>
          <label className="fila" style={{ gap: 6, alignItems: 'center' }}><input type="checkbox" checked={sufijo} onChange={(e) => setSufijo(e.currentTarget.checked)} /> Agregar «DEL REINO» al nombre</label>
          <span className="suave">
            Escribe el RGN del primer ternero de cada serie ({series.join(', ') || 'REI, REIG, REIL'}) y la app propone los que siguen, cada serie por su lado.
            {series.map((p) => { const s0 = siguienteRgn(p, existentes); return s0 ? ` ${p}: el siguiente en tu hato es ${s0}.` : ` ${p}: no hay ninguno todavía, escribe el primero.`; }).join('')}
          </span>
        </div>
        <span className="suave">El nombre lo escribes tú (va en mayúsculas; la app avisa si se repite). La columna CDS es la comunicación del servicio de la madre («IA-17», «FIV-5»): sale sola si esa CDS está en la app (armada o marcada como enviada con su N.º); si no, escríbela y se copia a las vacas del mismo toro y día (en FIV, a todas las del trabajo). Color y «Control Asocebu» quedan vacíos.</span>
        <table className="tabla-mini">
          <thead><tr><th>Ternero</th><th>Arete</th><th>Sexo</th><th>Nació</th><th>Peso</th><th>Padre</th><th>Madre</th><th>CDS</th><th>RGN</th><th>Nombre del animal</th><th></th></tr></thead>
          <tbody>
            {ordenadas.map((f) => {
              const a = ctx.porId.get(f.animalId);
              const rep = repetido(f);
              const rr = repRgn[f.clave];
              return (
                <tr key={f.clave} className={f.problemas.length ? 'fila-revisar' : ''}>
                  <td>
                    {a ? <ChipAnimal a={a} sinLapiz /> : '—'}
                    {f.problemas.length > 0 && (
                      <div className="problemas-cdn">
                        <span className="pill ambar">{f.problemas.join(' · ')}</span>
                        {editar && a && <button className="boton chico" title="Corregir los datos del ternero" onClick={() => editar(a.id)}>✎ Corregir</button>}
                      </div>
                    )}
                  </td>
                  <td>{a?.ternero || f.areteA || '—'}</td>
                  <td>{f.sexo === 'Macho' ? 'MACHO' : f.sexo === 'Hembra' ? 'HEMBRA' : f.sexo}</td>
                  <td>{fmt(f.nacimiento)}</td>
                  <td>{a?.pesoNacimiento != null ? String(a.pesoNacimiento).replace('.', ',') : <span className="suave">—</span>}</td>
                  <td>{f.padre ? f.padre.toUpperCase() : <span className="pill ambar">Falta</span>}{(rgdToros[f.padre] ?? '') ? ` (${rgdToros[f.padre]})` : ''}</td>
                  <td>{f.madreTxt}{f.madreRgn ? ` · RGN ${f.madreRgn}` : ''}{f.receptoraTxt ? ` · Receptora ${f.receptoraTxt}` : ''}</td>
                  <td>
                    <input type="text" value={cds[f.clave] ?? ''} aria-label="CDS del servicio" placeholder={metodo ? `${metodo}-…` : 'IA-…'} style={{ width: 70, borderColor: !(cds[f.clave] ?? '').trim() ? 'var(--ambar)' : undefined }}
                      onChange={(e) => ponerCds(f, e.currentTarget.value.toUpperCase())} />
                  </td>
                  <td>
                    <input type="text" value={rgns[f.clave] ?? ''} aria-label="RGN del ternero" placeholder={propuestos[f.clave] || prefijoRgn(f.raza) + '-…'} style={{ width: 100, borderColor: rr ? 'var(--rojo)' : undefined }}
                      onChange={(e) => { const v = e.currentTarget.value.toUpperCase(); setRgns((x) => ({ ...x, [f.clave]: v })); }}
                      onKeyDown={(e) => { if (e.key === 'Tab' && !(rgns[f.clave] ?? '').trim() && propuestos[f.clave]) setRgns((x) => ({ ...x, [f.clave]: propuestos[f.clave] })); }} />
                    {rr && <div style={{ color: 'var(--rojo)', fontSize: 12 }}>{rr}</div>}
                  </td>
                  <td>
                    <input type="text" value={nombres[f.clave] ?? ''} aria-label="Nombre del ternero" placeholder="Ej.: Aurora" style={{ width: 150, borderColor: rep ? 'var(--rojo)' : undefined }} onChange={(e) => { const v = e.currentTarget.value; setNombres((x) => ({ ...x, [f.clave]: v })); }} />
                    {final(f) && <div className="suave" style={{ fontSize: 11, fontWeight: 700 }}>{final(f)}</div>}
                    {rep && <div style={{ color: 'var(--rojo)', fontSize: 12 }}>{rep}</div>}
                  </td>
                  <td><BotonQuitarFila ctx={ctx} filas={[{ animalId: f.animalId, clave: f.clave }]} tipo="CDN" texto={`el ternero ${a?.ternero || identCorta(a)}`} motivo={f.muerto ? 'Murió' : ''} /></td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {msg && <div className={'aviso ' + (msg.ok ? 'ok' : 'error')}><span>{msg.t}</span></div>}
        <div className="fila" style={{ justifyContent: 'flex-end', gap: 8 }}>
          <button className="boton" onClick={cerrar}>Cancelar</button>
          <button className="boton" disabled={guardando} onClick={() => crear('imprimir')}>Crear e imprimir</button>
          <button className="boton primario" disabled={guardando} onClick={() => crear('pdf')}>{guardando ? 'Armando…' : 'Crear y descargar el PDF'}</button>
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- quitar un animal de la comunicación (27/11/2026)

/** «Quitar»: el animal deja de salir en esta comunicación (con el motivo; se vuelve a poner desde «Quitados»). */
function BotonQuitarFila({ ctx, filas, tipo, texto, motivo = '', chico = false }: { ctx: Ctx; filas: { animalId: string; clave: string }[]; tipo: 'CDS' | 'CDN'; texto: string; motivo?: string; chico?: boolean }) {
  const [guardando, setGuardando] = useState(false);
  const quitar = async () => {
    const m = window.prompt(`¿Quitar ${texto} de la comunicación? Deja de salir por comunicar (lo vuelves a poner en «Quitados de las comunicaciones»). Motivo:`, motivo);
    if (m === null) return;
    setGuardando(true);
    try { await quitarDeComunicacion(ctx.datos, filas, tipo, m || 'Sin motivo'); await ctx.recargarDatos?.(); }
    catch (err) { window.alert('No se pudo quitar: ' + api.textoError(err)); }
    finally { setGuardando(false); }
  };
  return <button type="button" className={'boton ' + (chico ? 'mini' : 'chico')} disabled={guardando} title="Quitar de esta comunicación" onClick={() => void quitar()}>{guardando ? '…' : 'Quitar'}</button>;
}

/** Los animales quitados a mano de las comunicaciones de este tipo, con «Volver a poner». */
function Quitados({ ctx, tipo }: { ctx: Ctx; tipo: 'CDS' | 'CDN' }) {
  const lista = quitadosAso(ctx.datos.trabajos).filter((x) => x.tipo === tipo);
  const [ver, setVer] = useState(false);
  const [error, setError] = useState('');
  if (!lista.length) return null;
  const poner = async (ids: string[]) => {
    try { await volverAPonerAso(ids); await ctx.recargarDatos?.(); setError(''); }
    catch (err) { setError('No se pudo: ' + api.textoError(err)); }
  };
  return (
    <div className="tarjeta" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      <div className="fila" style={{ gap: 10, alignItems: 'center' }}>
        <h3 style={{ margin: 0 }}>Quitados de las comunicaciones de {tipo === 'CDS' ? 'servicio' : 'nacimiento'} ({num(lista.length)})</h3>
        <span className="muted">No salen por comunicar. «Volver a poner» los devuelve a su comunicación.</span>
        <span style={{ flex: 1 }} />
        <button className="boton chico" onClick={() => setVer(!ver)}>{ver ? 'Ocultar' : 'Ver cuáles'}</button>
      </div>
      {ver && (
        <TablaDatos sinCuenta alto="300px" filas={lista} clave={(x) => x.id} animal={(x) => ctx.porId.get(x.animalId)} columnas={[
          { titulo: 'Animal', valor: (x) => { const a = ctx.porId.get(x.animalId); return a ? textoAnimal(a) : ''; }, celda: (x) => { const a = ctx.porId.get(x.animalId); return a ? <ChipAnimal a={a} /> : '—'; } },
          { titulo: tipo === 'CDS' ? 'Servicio' : 'Nació', valor: (x) => (tipo === 'CDS' ? x.clave.split('|')[3] ?? '' : ctx.porId.get(x.animalId)?.nacimiento ?? ''), celda: (x) => fmt(tipo === 'CDS' ? x.clave.split('|')[3] ?? null : ctx.porId.get(x.animalId)?.nacimiento ?? null) },
          { titulo: 'Motivo', valor: (x) => x.motivo },
          { titulo: 'Quitado el', valor: (x) => x.fecha ?? '', celda: (x) => fmt(x.fecha) },
          { titulo: '', sinFiltro: true, valor: () => '', celda: (x) => <button className="boton chico" onClick={() => void poner([x.id])}>Volver a poner</button> },
        ]} />
      )}
      {error && <span className="rojo-txt">{error}</span>}
    </div>
  );
}

// ---------------------------------------------------------------- marcar como ya enviadas

const ORIGEN_MARCA = 'Marcada como enviada';

/**
 * Marca uno o varios grupos como ya enviados a ASOCEBÚ sin armar el documento: queda un documento «marcado» por grupo
 * (con sus claves, para que no vuelvan a salir ni avisar). Con un solo grupo se puede anotar el N.º que tuvo, y así la
 * app sigue la numeración. En las de nacimiento, cada ternero sin revisión queda con su RGN pendiente.
 */
function MarcarEnviadas({ ctx, tipo, metodo, raza, grupos, cerrar }: { ctx: Ctx; tipo: 'CDS' | 'CDN'; metodo: string; raza: string; grupos: ParaMarcar[]; cerrar: () => void }) {
  const [fecha, setFecha] = useState('');
  const [n, setN] = useState('');
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null);
  const [guardando, setGuardando] = useState(false);
  const filasTotal = grupos.reduce((a, g) => a + g.claves.length, 0);
  const uno = grupos.length === 1;
  const sugerido = siguienteNumero(ctx.aso.documentos, tipo, metodo, raza);
  const marcar = async () => {
    let f: string | null = null;
    if (fecha.trim()) {
      const x = leerFecha(fecha);
      if (!x || x === 'error') { setMsg({ ok: false, t: 'Escribe la fecha de envío como dd/mm/aaaa, o déjala vacía si no la sabes.' }); return; }
      f = x;
    }
    let numero: number | null = null;
    if (uno && n.trim()) {
      numero = Number(n);
      if (!Number.isInteger(numero) || numero <= 0) { setMsg({ ok: false, t: 'El N.º tiene que ser un número entero (o déjalo vacío).' }); return; }
    }
    setGuardando(true);
    try {
      const docs = [];
      const estados = [];
      const actuales = estadosActuales(ctx.aso.estados);
      for (const g of grupos) {
        const doc = filaDocumento({ tipo, metodo, raza, numero, fecha: f, titulo: tituloMarcada(tipo, metodo, raza, g.detalle, g.claves.length, numero), datos: { marcada: true, animales: g.animales }, claves: g.claves }, ctx.equipo);
        docs.push(doc);
        if (tipo === 'CDN') {
          for (const id of g.animales) {
            if (actuales.get(id)?.RGN || !ctx.porId.has(id)) continue;
            estados.push(filaEstado({ animalId: id, etapa: 'RGN', estado: 'Pendiente', motivo: '', fecha: f ?? ctx.datos.hoy, adn: '', observacion: 'Comunicado a ASOCEBÚ (marcado como enviado)', origen: `${ORIGEN_MARCA} · ${String(doc.id)}` }, ctx.equipo));
          }
        }
      }
      await guardar(tipo === 'CDS' ? 'cds_marcar_enviada' : 'cdn_marcar_enviada', { insertar: { asocebu_documentos: docs, ...(estados.length ? { asocebu_estados: estados } : {}) } });
      await ctx.recargarAso();
      setMsg({ ok: true, t: `Listo: ${uno ? 'quedó marcada' : `${num(grupos.length)} quedaron marcadas`} como ya ${uno ? 'enviada' : 'enviadas'} (${num(filasTotal)} ${tipo === 'CDS' ? 'servicios' : 'terneros'}).${estados.length ? ` ${num(estados.length)} terneros quedan con su RGN pendiente.` : ''} Se puede desmarcar abajo, en «Ya emitidas».` });
      setTimeout(cerrar, 2200);
    } catch (err) {
      setMsg({ ok: false, t: 'No se guardó: ' + api.textoError(err) });
    } finally {
      setGuardando(false);
    }
  };
  return (
    <div className="dialogo-fondo" onMouseDown={cerrar}>
      <div className="dialogo" style={{ width: 'min(640px, 100%)' }} onMouseDown={(e) => e.stopPropagation()}>
        <h2 style={{ margin: 0 }}>Marcar como ya {uno ? 'enviada' : 'enviadas'}</h2>
        <span className="muted">
          {uno ? grupos[0].detalle : `${num(grupos.length)} grupos`} · {num(filasTotal)} {tipo === 'CDS' ? 'servicios' : 'terneros'} · {tipo} {NOMBRE_METODO[metodo] ?? metodo} · {raza}.
          No se arma ningún documento: solo dejan de estar «por comunicar» y no vuelven a avisar.
        </span>
        <div className="rejilla-editar">
          <label className="campo-editar"><span className="k">Fecha de envío (si la sabes)</span><input type="text" value={fecha} placeholder="dd/mm/aaaa" onChange={(e) => setFecha(e.currentTarget.value)} /></label>
          {uno && (
            <label className="campo-editar"><span className="k">N.º que tuvo (si lo sabes)</span>
              <input type="text" inputMode="numeric" value={n} placeholder={sugerido ? `el siguiente sería ${sugerido}` : ''} onChange={(e) => setN(e.currentTarget.value)} />
              <span className="suave">Si lo escribes, la app sigue la numeración desde ahí.</span>
            </label>
          )}
        </div>
        {tipo === 'CDN' && <span className="suave">Cada ternero que todavía no tiene revisión queda con su RGN pendiente (lo cambias en «Registros»).</span>}
        {msg && <div className={'aviso ' + (msg.ok ? 'ok' : 'error')}><span>{msg.t}</span></div>}
        <div className="fila" style={{ justifyContent: 'flex-end', gap: 8 }}>
          <button className="boton" onClick={cerrar}>Cancelar</button>
          <button className="boton primario" disabled={guardando || !!msg?.ok} onClick={() => void marcar()}>{guardando ? 'Guardando…' : uno ? 'Marcar como enviada' : `Marcar las ${num(grupos.length)} como enviadas`}</button>
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- emitidos

function Emitidos({ ctx, docs }: { ctx: Ctx; docs: DocumentoAso[] }) {
  const [msg, setMsg] = useState('');
  const [preguntar, setPreguntar] = useState<DocumentoAso[] | null>(null);
  const [visibles, setVisibles] = useVisibles<DocumentoAso>();
  const marcadasVis = visibles.filter(esMarcada);
  const pdf = async (d: DocumentoAso, modo: ModoEntrega) => {
    try {
      const clave = clavePlantilla(d.tipo, d.metodo, d.raza);
      const como = await entregarDocumento(htmlDocumentoAsocebu(clave, d.datos as unknown as DocCds, d.titulo).html, d.titulo, modo);
      if (modo === 'pdf') setMsg(`«${d.titulo}»: ${como.charAt(0).toLowerCase() + como.slice(1)}.`);
    } catch (err) {
      setMsg('No se pudo: ' + api.textoError(err));
    }
  };
  const otraVez = async (d: DocumentoAso) => {
    try {
      const datos = d.datos as unknown;
      const f = d.tipo === 'CDN' ? formularioCdn(datos as DocCdn) : d.metodo === 'FIV' ? formularioFiv(datos as DocFiv) : formularioCds(datos as DocCds);
      const clave: ClavePlantilla = d.tipo === 'CDN' ? (d.raza === 'Girolando' ? 'CDN-Girolando' : 'CDN') : d.metodo === 'FIV' ? 'CDS-FIV' : d.metodo === 'IA' ? 'CDS-IA' : 'CDS-MN';
      // con la plantilla que cargó el dueño, esa; si no, la misma disposición del formulario (no la lista simple)
      const datosXlsx = ctx.aso.plantillas.some((p) => p.clave === clave) ? armarArchivo(ctx.aso, clave, d.titulo, f, []).datos : excelDeFormato(clave, datos as DocCds | DocFiv | DocCdn);
      setMsg('Guardado: ' + (await bajar(d.titulo, datosXlsx)));
    } catch (err) {
      setMsg('No se pudo: ' + api.textoError(err));
    }
  };
  const anular = async (ds: DocumentoAso[]) => {
    try {
      // al desmarcar una de nacimiento también se quitan los RGN pendientes que puso la marca
      const marcadas = ds.filter(esMarcada);
      await guardar(marcadas.length === ds.length ? 'asocebu_desmarcar' : 'asocebu_documento_anular', { anular: { asocebu_documentos: ds.map((d) => d.id) } });
      for (const d of marcadas.filter((x) => x.tipo === 'CDN')) await guardar('asocebu_desmarcar', { anular_origen: { tabla: 'asocebu_estados', origen: `${ORIGEN_MARCA} · ${d.id}` } });
      await ctx.recargarAso();
      setMsg(ds.length === 1 ? `«${ds[0].titulo}» volvió a «Por comunicar».` : `${num(ds.length)} volvieron a «Por comunicar».`);
    } catch (err) {
      setMsg('No se pudo: ' + api.textoError(err));
    }
    setPreguntar(null);
  };
  const nMarcadas = docs.filter(esMarcada).length;
  return (
    <div className="tarjeta" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      <div className="fila" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
        <h2>Ya emitidas ({num(docs.length - nMarcadas)}){nMarcadas ? ` · Marcadas como enviadas (${num(nMarcadas)})` : ''}</h2>
        {marcadasVis.length > 0 && <button className="boton chico" onClick={() => setPreguntar(marcadasVis)}>Desmarcar {marcadasVis.length === 1 ? 'la marcada' : `las ${num(marcadasVis.length)} marcadas`} de la lista…</button>}
      </div>
      <TablaDatos sinCuenta alto="320px" alFiltrar={setVisibles} filas={docs} clave={(d) => d.id} vacio="Todavía ninguna." columnas={[
        { titulo: 'N.º', num: true, valor: (d) => d.numero },
        { titulo: 'Fecha', valor: (d) => d.fecha ?? '', celda: (d) => (d.fecha ? fmt(d.fecha) : <span className="suave">Sin fecha</span>) },
        { titulo: 'Cómo', valor: (d) => (esMarcada(d) ? 'Marcada como enviada' : 'Armada en la app'), celda: (d) => (esMarcada(d) ? <span className="pill por">Marcada como enviada</span> : <span className="pill verde">Armada en la app</span>) },
        { titulo: 'Documento', valor: (d) => d.titulo },
        { titulo: 'Filas', num: true, valor: (d) => d.claves.length },
        { titulo: '', sinFiltro: true, valor: () => '', celda: (d) => (
          <span className="fila" style={{ gap: 6, flexWrap: 'nowrap' }}>
            {!esMarcada(d) && <button className="boton chico primario" onClick={() => void pdf(d, 'pdf')} title="El formulario oficial en PDF, en tu carpeta Descargas">Descargar PDF</button>}
            {!esMarcada(d) && <button className="boton chico" onClick={() => void pdf(d, 'imprimir')} title="Abre el formulario oficial para imprimirlo">Imprimir</button>}
            {!esMarcada(d) && <button className="boton chico" onClick={() => void otraVez(d)}>Excel</button>}
            <button className="boton chico" onClick={() => setPreguntar([d])}>{esMarcada(d) ? 'Desmarcar' : 'Anular'}</button>
          </span>
        ) },
      ]} />
      {msg && <span className="suave">{msg}</span>}
      {preguntar && (
        <div className="dialogo-fondo" onMouseDown={() => setPreguntar(null)}>
          <div className="dialogo" style={{ width: 'min(560px, 100%)' }} onMouseDown={(e) => e.stopPropagation()}>
            <h2 style={{ margin: 0 }}>{preguntar.every(esMarcada) ? (preguntar.length === 1 ? '¿Desmarcar?' : `¿Desmarcar las ${num(preguntar.length)}?`) : '¿Anular?'}</h2>
            <span className="muted">{preguntar.length === 1 ? `«${preguntar[0].titulo}»` : `${num(preguntar.length)} marcadas`}: lo que tenía vuelve a «Por comunicar» y a avisar por su plazo.</span>
            <div className="fila" style={{ justifyContent: 'flex-end', gap: 8 }}>
              <button className="boton" onClick={() => setPreguntar(null)}>Cancelar</button>
              <button className="boton primario" onClick={() => void anular(preguntar)}>{preguntar.every(esMarcada) ? 'Desmarcar' : 'Anular'}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
