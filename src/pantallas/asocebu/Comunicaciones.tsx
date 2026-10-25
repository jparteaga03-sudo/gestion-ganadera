// Comunicaciones de servicio (IA, MN, FIV) y de nacimiento: lo que falta comunicar (agrupado como va en cada documento,
// con su plazo: 15 días desde el servicio, 45 días desde el primer ternero de la camada) y lo ya emitido. Al crear, la app propone el N.º que sigue en esa serie (tipo, método y raza),
// llena el formulario oficial y lo guarda en Descargas; lo comunicado ya no vuelve a salir. Lo que ya se mandó por fuera de la
// app (la mayoría de lo viejo) se marca como «ya enviada», de a una o todas las de la lista filtrada, sin armar documento;
// se puede desmarcar.
import { useMemo, useState } from 'react';
import type { FilaNacimiento, GrupoNacimiento, GrupoServicio, MetodoCdn, SesionEmbriones } from '../../../packages/reglas/src/asocebu.ts';
import {
  FILAS_FORMULARIO, METODOS_CDN, METODOS_CDS, NOMBRE_METODO, RAZAS_ASOCEBU, agruparNacimientos, agruparServicios, enHojas, nacimientosParaCdn, nombreRepetido, plazoComunicacion,
  esMarcada, estadosActuales, razaAsocebu, serviciosParaCds, siguienteNumero, tituloMarcada,
} from '../../../packages/reglas/src/asocebu.ts';
import { leerFecha } from '../../../packages/reglas/src/campos.ts';
import { fmt } from '../../../packages/reglas/src/texto.ts';
import * as api from '../../datos/api.ts';
import type { DocumentoAso } from '../../datos/asocebu.ts';
import { filaDocumento, filaEstado, guardar } from '../../datos/asocebu.ts';
import type { ClavePlantilla, DocCdn, DocCds, DocFiv } from '../../datos/formulariosAsocebu.ts';
import { formularioCdn, formularioCds, formularioFiv } from '../../datos/formulariosAsocebu.ts';
import { num } from '../../util.ts';
import TablaDatos from '../../componentes/TablaDatos.tsx';
import { ChipAnimal, textoAnimal } from '../Identidad.tsx';
import type { Ctx } from './comun.tsx';
import { BadgePlazo, armarArchivo, bajar, identCorta } from './comun.tsx';

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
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

interface GrupoFiv { clave: string; raza: string; fechaOpu: string; sesiones: SesionEmbriones[] }

/** Desde cuándo corre el plazo de una CDS FIV: la primera transferencia; si no hay, la aspiración. */
const desdeFiv = (g: GrupoFiv): string | null => {
  const fs = g.sesiones.flatMap((s) => s.receptoras.map((r) => r.fecha)).filter((f): f is string => !!f).sort();
  return fs[0] ?? (g.fechaOpu || null);
};

export function PestanaServicios({ ctx }: { ctx: Ctx }) {
  const { datos, aso } = ctx;
  const [metodo, setMetodo] = useState<'IA' | 'MN' | 'FIV'>('IA');
  const [raza, setRaza] = useState('Nelore');
  const [crear, setCrear] = useState<GrupoServicio | GrupoFiv | null>(null);
  const [marcar, setMarcar] = useState<ParaMarcar[] | null>(null);
  const [visibles, setVisibles] = useVisibles<GrupoServicio>();
  const [visiblesFiv, setVisiblesFiv] = useVisibles<GrupoFiv>();
  const hechas = useMemo(() => comunicadas(aso.documentos), [aso.documentos]);
  const [elecciones, setElecciones] = useState<Record<string, string>>(leerElecciones);
  const elegir = (toroExcel: string, toro: string) => { const e = { ...elecciones, [toroExcel.toUpperCase()]: toro }; setElecciones(e); guardarElecciones(e); };
  const grupos = useMemo(() => agruparServicios(serviciosParaCds(datos.animales, datos.eventos, ctx.toros.rgd, hechas, elecciones), datos.hoy), [datos.animales, datos.eventos, ctx.toros, hechas, datos.hoy, elecciones]);
  const fiv = useMemo((): GrupoFiv[] => {
    const m = new Map<string, GrupoFiv>();
    for (const s of aso.sesiones) {
      if (hechas.has(`FIV|${s.id}`)) continue;
      const d = ctx.porId.get(s.donanteId);
      const r = razaAsocebu(d?.raza ?? '') || 'Gyr';
      const k = `${r}|${s.fechaOpu ?? 'sin fecha'}`;
      const g = m.get(k) ?? { clave: k, raza: r, fechaOpu: s.fechaOpu ?? '', sesiones: [] };
      g.sesiones.push(s);
      m.set(k, g);
    }
    return [...m.values()];
  }, [aso.sesiones, hechas, ctx.porId]);
  const cuenta = (met: string, rz?: string) => (met === 'FIV' ? fiv.filter((g) => !rz || g.raza === rz).length : grupos.filter((g) => g.metodo === met && (!rz || g.raza === rz)).length);
  const lista = grupos.filter((g) => g.metodo === metodo && g.raza === raza);
  const listaFiv = fiv.filter((g) => g.raza === raza);
  const emitidos = aso.documentos.filter((d) => d.tipo === 'CDS' && d.metodo === metodo && d.raza === raza).sort((a, b) => (b.numero ?? 0) - (a.numero ?? 0));
  const deServicio = (g: GrupoServicio): ParaMarcar => ({ claves: g.filas.map((f) => f.clave), animales: g.filas.map((f) => f.animalId), detalle: `${g.toro} · ${mesTxt(g.mes)}` });
  const deFiv = (g: GrupoFiv): ParaMarcar => ({ claves: g.sesiones.map((x) => `FIV|${x.id}`), animales: g.sesiones.map((x) => x.donanteId).filter(Boolean), detalle: `OPU ${g.fechaOpu ? fmt(g.fechaOpu) : 'sin fecha'}` });
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <Chips opciones={METODOS_CDS} valor={metodo} poner={setMetodo} cuenta={(m) => cuenta(m)} nombre={(m) => NOMBRE_METODO[m]} />
      <Chips opciones={RAZAS_ASOCEBU} valor={raza} poner={setRaza} cuenta={(r) => cuenta(metodo, r)} />
      <div className="tarjeta" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <div className="fila" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
          <h2>Por comunicar · {NOMBRE_METODO[metodo].toLowerCase()} · {raza}</h2>
          {metodo !== 'FIV'
            ? <BotonMarcarLista n={visibles.length} marcar={() => setMarcar(visibles.map(deServicio))} />
            : <BotonMarcarLista n={visiblesFiv.length} marcar={() => setMarcar(visiblesFiv.map(deFiv))} />}
        </div>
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
            { titulo: 'RGD del toro', valor: (g) => g.toroRgd, celda: (g) => (g.dosToros.length ? '' : g.toroRgd || <span className="pill ambar">falta el RGD</span>) },
            { titulo: metodo === 'IA' ? 'Mes' : 'Período', valor: (g) => g.mes, celda: (g) => mesTxt(g.mes) },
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
          <TablaDatos alFiltrar={setVisiblesFiv} filas={listaFiv} clave={(g) => g.clave} vacio="No hay sesiones de embriones por comunicar. Anótalas en la pestaña «Embriones (FIV)»." columnas={[
            { titulo: 'Aspiración (OPU)', valor: (g) => g.fechaOpu, celda: (g) => (g.fechaOpu ? fmt(g.fechaOpu) : <span className="pill ambar">sin fecha</span>) },
            { titulo: 'Donantes', num: true, valor: (g) => g.sesiones.length },
            { titulo: 'Receptoras', num: true, valor: (g) => g.sesiones.reduce((a, s) => a + s.receptoras.length, 0) },
            { titulo: 'Plazo', valor: (g) => desdeFiv(g) ?? '', celda: (g) => (desdeFiv(g) ? <BadgePlazo p={plazoComunicacion('CDS', desdeFiv(g)!, datos.hoy)} /> : '') },
            { titulo: '', sinFiltro: true, valor: () => '', celda: (g) => (
              <span className="fila" style={{ gap: 6, flexWrap: 'nowrap' }}>
                <button className="boton chico primario" onClick={() => setCrear(g)}>Crear CDS FIV…</button>
                <button className="boton chico" onClick={() => setMarcar([deFiv(g)])}>Ya enviada</button>
              </span>
            ) },
          ]} />
        )}
        <span className="suave">Entran las vacas con registro (RGD, L.A., RGN, arete ASOCEBÚ o ASOCRALE) servidas con toro conocido, aunque el diagnóstico haya salido vacía. Plazo: 15 días desde el servicio (en FIV, desde la primera transferencia). Si el Excel dice dos toros juntos y uno es Carcaza, va Carcaza; en otros casos eliges tú.</span>
      </div>
      <Emitidos ctx={ctx} docs={emitidos} />
      {crear && 'filas' in crear && <CrearCds ctx={ctx} g={crear} cerrar={() => setCrear(null)} />}
      {crear && 'sesiones' in crear && <CrearFiv ctx={ctx} g={crear} cerrar={() => setCrear(null)} />}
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
  const hojas = enHojas(g.filas, FILAS_FORMULARIO[g.metodo === 'IA' ? 'CDS-IA' : 'CDS-MN']);
  const crear = () => {
    const numero = Number(n);
    const f = leerFecha(fecha);
    if (!Number.isInteger(numero) || numero <= 0) { setMsg({ ok: false, t: 'Escribe el N.º del documento.' }); return; }
    if (!f || f === 'error') { setMsg({ ok: false, t: 'Escribe la fecha de envío como dd/mm/aaaa.' }); return; }
    void correr(async () => {
      const filas = [];
      let conPlantilla = true;
      for (const [i, h] of hojas.entries()) {
        const doc: DocCds = {
          metodo: g.metodo as 'IA' | 'MN', raza: g.raza, numero: numero + i, fechaEnvio: f, desde: h[0].fecha, hasta: h[h.length - 1].fecha, toro: g.toro, toroRgd: rgd.trim(),
          filas: h.map((x) => ({ rgn: x.rgn, rgd: x.rgd, fecha: x.fecha, observacion: '' })),
        };
        const clave: ClavePlantilla = g.metodo === 'IA' ? 'CDS-IA' : 'CDS-MN';
        const titulo = `CDS ${g.metodo} N.º ${numero + i} · ${g.raza} · ${g.toro} · ${mesTxt(g.mes)}`;
        const a = armarArchivo(ctx.aso, clave, titulo, formularioCds(doc), [['RGN', 'RGD', 'Fecha', 'Observación']]);
        conPlantilla &&= a.conPlantilla;
        await bajar(titulo, a.datos);
        filas.push(filaDocumento({ tipo: 'CDS', metodo: g.metodo, raza: g.raza, numero: numero + i, fecha: f, titulo, datos: { ...doc, animales: h.map((x) => x.animalId) }, claves: h.map((x) => x.clave) }, ctx.equipo));
      }
      await guardar('cds_crear', { insertar: { asocebu_documentos: filas } });
      return `Listo: ${hojas.length === 1 ? 'la comunicación quedó' : `${hojas.length} comunicaciones quedaron`} en Descargas${conPlantilla ? '' : ' como Excel simple (carga la plantilla oficial en «Plantillas y datos» para que salga con su formato)'}.`;
    });
  };
  return (
    <div className="dialogo-fondo" onMouseDown={cerrar}>
      <div className="dialogo" style={{ width: 'min(820px, 100%)', maxHeight: '90vh', overflow: 'auto' }} onMouseDown={(e) => e.stopPropagation()}>
        <h2 style={{ margin: 0 }}>Comunicación de servicio · {NOMBRE_METODO[g.metodo].toLowerCase()} · {g.raza}</h2>
        <span className="muted">Toro {g.toro} · {mesTxt(g.mes)} · {num(g.filas.length)} vacas{hojas.length > 1 ? ` · van en ${hojas.length} documentos (20 por hoja), con números seguidos` : ''}</span>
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
        ]} />
        {msg && <div className={'aviso ' + (msg.ok ? 'ok' : 'error')}><span>{msg.t}</span></div>}
        <div className="fila" style={{ justifyContent: 'flex-end', gap: 8 }}>
          <button className="boton" onClick={cerrar}>Cancelar</button>
          <button className="boton primario" disabled={guardando} onClick={crear}>{guardando ? 'Armando…' : 'Crear y descargar'}</button>
        </div>
      </div>
    </div>
  );
}

function CrearFiv({ ctx, g, cerrar }: { ctx: Ctx; g: GrupoFiv; cerrar: () => void }) {
  const sugerido = siguienteNumero(ctx.aso.documentos, 'CDS', 'FIV', g.raza);
  const [n, setN] = useState(sugerido === null ? '' : String(sugerido));
  const [fecha, setFecha] = useState(fmt(ctx.datos.hoy));
  const { msg, setMsg, guardando, correr } = useCrear(ctx, cerrar);
  const hojas = enHojas(g.sesiones, FILAS_FORMULARIO['CDS-FIV']);
  const crear = () => {
    const numero = Number(n);
    const f = leerFecha(fecha);
    if (!Number.isInteger(numero) || numero <= 0) { setMsg({ ok: false, t: 'Escribe el N.º del documento.' }); return; }
    if (!f || f === 'error') { setMsg({ ok: false, t: 'Escribe la fecha como dd/mm/aaaa.' }); return; }
    void correr(async () => {
      const filas = [];
      for (const [i, h] of hojas.entries()) {
        const doc: DocFiv = {
          raza: g.raza, numero: numero + i, fechaEnvio: f, fechaOpu: g.fechaOpu, fechaFiv: h.find((s) => s.fechaFiv)?.fechaFiv ?? '',
          pares: h.map((s) => { const d = ctx.porId.get(s.donanteId); return { toro: s.toro, toroRgd: s.toroRgd || ctx.toros.rgd(s.toro), dosis: s.dosis, donadora: s.donanteTxt || identCorta(d), donadoraRgd: d ? d.rgd || d.la || d.rgn : s.donanteTxt, congelados: s.congelados, viables: s.viables, stock: s.stock }; }),
          receptoras: h.flatMap((s, k) => s.receptoras.map((r) => ({ ac: k + 1, receptora: identCorta(ctx.porId.get(r.animalId)), fecha: r.fecha ?? '' }))),
        };
        const titulo = `CDS FIV N.º ${numero + i} · ${g.raza} · OPU ${g.fechaOpu ? fmt(g.fechaOpu) : 'sin fecha'}`;
        const a = armarArchivo(ctx.aso, 'CDS-FIV', titulo, formularioFiv(doc), [['Toro', 'RGD', 'Dosis', 'Donadora', 'RGD', 'Congelados transferidos', 'Viables', 'Stock']]);
        await bajar(titulo, a.datos);
        filas.push(filaDocumento({ tipo: 'CDS', metodo: 'FIV', raza: g.raza, numero: numero + i, fecha: f, titulo, datos: doc as unknown as Record<string, unknown>, claves: h.map((s) => `FIV|${s.id}`) }, ctx.equipo));
      }
      await guardar('cds_fiv_crear', { insertar: { asocebu_documentos: filas } });
      return 'Listo: la comunicación de FIV quedó en Descargas.';
    });
  };
  return (
    <div className="dialogo-fondo" onMouseDown={cerrar}>
      <div className="dialogo" style={{ width: 'min(760px, 100%)' }} onMouseDown={(e) => e.stopPropagation()}>
        <h2 style={{ margin: 0 }}>Comunicación de servicio FIV · {g.raza}</h2>
        <span className="muted">Aspiración del {g.fechaOpu ? fmt(g.fechaOpu) : '(sin fecha)'} · {num(g.sesiones.length)} donantes · {num(g.sesiones.reduce((a, s) => a + s.receptoras.length, 0))} receptoras</span>
        <div className="rejilla-editar">
          <CampoNumero n={n} setN={setN} sugerido={sugerido} />
          <label className="campo-editar"><span className="k">Fecha</span><input type="text" value={fecha} onChange={(e) => setFecha(e.currentTarget.value)} /></label>
        </div>
        {msg && <div className={'aviso ' + (msg.ok ? 'ok' : 'error')}><span>{msg.t}</span></div>}
        <div className="fila" style={{ justifyContent: 'flex-end', gap: 8 }}>
          <button className="boton" onClick={cerrar}>Cancelar</button>
          <button className="boton primario" disabled={guardando} onClick={crear}>{guardando ? 'Armando…' : 'Crear y descargar'}</button>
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
  const hechas = useMemo(() => comunicadas(aso.documentos), [aso.documentos]);
  const yaEnAsocebu = useMemo(() => new Set(datos.asocebu.map((r) => r.animalId).filter((x): x is string => !!x)), [datos.asocebu]);
  const grupos = useMemo(() => agruparNacimientos(nacimientosParaCdn(datos.animales, datos.eventos, ctx.familia, ctx.toros.rgd, hechas, yaEnAsocebu), datos.hoy), [datos.animales, datos.eventos, ctx.familia, ctx.toros, hechas, yaEnAsocebu, datos.hoy]);
  const met = (g: GrupoNacimiento) => g.metodo || POR_DEFINIR;
  const metodos = [...METODOS_CDN, POR_DEFINIR];
  const lista = grupos.filter((g) => met(g) === metodo && g.raza === raza);
  const emitidos = aso.documentos.filter((d) => d.tipo === 'CDN' && (d.metodo === metodo) && d.raza === raza).sort((a, b) => (b.numero ?? 0) - (a.numero ?? 0));
  const deCamada = (g: GrupoNacimiento): ParaMarcar => ({ claves: g.filas.map((f) => f.clave), animales: g.filas.map((f) => f.animalId), detalle: g.trabajo });
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <Chips opciones={metodos} valor={metodo} poner={setMetodo} cuenta={(m) => grupos.filter((g) => met(g) === m).reduce((a, g) => a + g.filas.length, 0)} nombre={(m) => NOMBRE_METODO[m] ?? m} />
      <Chips opciones={RAZAS_ASOCEBU} valor={raza} poner={setRaza} cuenta={(r) => grupos.filter((g) => met(g) === metodo && g.raza === r).reduce((a, g) => a + g.filas.length, 0)} />
      <div className="tarjeta" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <div className="fila" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
          <h2>Por comunicar · {(NOMBRE_METODO[metodo] ?? metodo).toLowerCase()} · {raza}</h2>
          <BotonMarcarLista n={visibles.length} marcar={() => setMarcar(visibles.map(deCamada))} />
        </div>
        <TablaDatos alFiltrar={setVisibles} filas={lista} clave={(g) => g.clave} vacio="Ningún ternero por comunicar." columnas={[
          { titulo: 'Camada (trabajo)', valor: (g) => g.trabajo, celda: (g) => <strong>{g.trabajo}</strong> },
          { titulo: 'Terneros', num: true, valor: (g) => g.filas.length },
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
        <span className="suave">Solo terneros de padre y madre con registro (en FIV, la donante), que todavía no están en tu archivo de terneros de ASOCEBÚ. Plazo: 45 días desde el primer ternero de la camada. «Por definir»: la app no encontró el servicio de la madre; eliges el método al crear.</span>
      </div>
      <Emitidos ctx={ctx} docs={emitidos} />
      {crear && <CrearCdn ctx={ctx} g={crear} cerrar={() => setCrear(null)} />}
      {marcar && <MarcarEnviadas ctx={ctx} tipo="CDN" metodo={metodo} raza={raza} grupos={marcar} cerrar={() => setMarcar(null)} />}
    </div>
  );
}

function CrearCdn({ ctx, g, cerrar }: { ctx: Ctx; g: GrupoNacimiento; cerrar: () => void }) {
  const [metodo, setMetodo] = useState<MetodoCdn | ''>(g.metodo);
  const sugerido = metodo ? siguienteNumero(ctx.aso.documentos, 'CDN', metodo, g.raza) : null;
  const [n, setN] = useState(sugerido === null ? '' : String(sugerido));
  const [nombres, setNombres] = useState<Record<string, string>>({});
  const { msg, setMsg, guardando, correr } = useCrear(ctx, cerrar);
  const usados = useMemo(() => ctx.aso.documentos.filter((d) => d.tipo === 'CDN').flatMap((d) => ((d.datos.filas as { nombre: string }[] | undefined) ?? []).map((f) => f.nombre)), [ctx.aso.documentos]);
  const repetido = (f: FilaNacimiento) => {
    const v = nombres[f.clave] ?? '';
    if (!v.trim()) return '';
    if (nombreRepetido(v, usados)) return 'ya se usó en otra CDN';
    if (g.filas.some((o) => o.clave !== f.clave && nombreRepetido(v, [nombres[o.clave] ?? '']))) return 'repetido en esta lista';
    return '';
  };
  const cdsDe = (f: FilaNacimiento) => {
    const d = ctx.aso.documentos.find((x) => x.tipo === 'CDS' && x.claves.includes(f.claveServicio));
    return d ? `${d.numero} ${d.metodo}` : metodo;
  };
  const hojas = enHojas(g.filas, 15);
  const crear = () => {
    const numero = Number(n);
    if (!metodo) { setMsg({ ok: false, t: 'Elige el método reproductivo.' }); return; }
    if (!Number.isInteger(numero) || numero <= 0) { setMsg({ ok: false, t: 'Escribe el N.º del documento.' }); return; }
    if (g.filas.some((f) => !(nombres[f.clave] ?? '').trim())) { setMsg({ ok: false, t: 'Escribe el nombre de cada ternero.' }); return; }
    if (g.filas.some((f) => repetido(f))) { setMsg({ ok: false, t: 'Hay nombres repetidos (en rojo): cámbialos.' }); return; }
    void correr(async () => {
      const docs = [];
      const estados = [];
      for (const [i, h] of hojas.entries()) {
        const doc: DocCdn = {
          metodo, raza: g.raza, numero: numero + i, anio: g.desde.slice(0, 4),
          filas: h.map((f) => ({
            nombre: nombres[f.clave].trim(), rgn: f.rgn, arete: f.areteA, sexo: f.sexo, nacimiento: f.nacimiento, peso: ctx.porId.get(f.animalId)?.pesoNacimiento ?? null, padre: f.padre, padreRgd: f.padreRgd,
            recp: f.receptoraTxt, madreRgn: f.madreRgn, madreRgd: f.madreRgd, cds: cdsDe(f),
          })),
        };
        const clave: ClavePlantilla = g.raza === 'Girolando' ? 'CDN-Girolando' : 'CDN';
        const titulo = `CDN ${metodo} N.º ${numero + i} · ${g.raza} · ${g.trabajo}`;
        const a = armarArchivo(ctx.aso, clave, titulo, formularioCdn(doc), [['Nombre', 'RGN', ...(g.raza === 'Girolando' ? ['Arete'] : []), 'Sexo', 'Nacimiento', 'Peso', 'Padre', 'RGD', 'Receptora', 'RGN madre', 'RGD madre', 'CDS']]);
        await bajar(titulo, a.datos);
        docs.push(filaDocumento({ tipo: 'CDN', metodo, raza: g.raza, numero: numero + i, fecha: ctx.datos.hoy, titulo, datos: { ...doc, animales: h.map((f) => f.animalId) }, claves: h.map((f) => f.clave) }, ctx.equipo));
        // cada ternero comunicado queda con su RGN pendiente hasta que se revise
        for (const f of h) estados.push(filaEstado({ animalId: f.animalId, etapa: 'RGN', estado: 'Pendiente', motivo: '', fecha: ctx.datos.hoy, adn: '', observacion: `Comunicado en la CDN ${metodo} N.º ${numero + i}`, origen: `CDN ${metodo} N.º ${numero + i}` }, ctx.equipo));
      }
      await guardar('cdn_crear', { insertar: { asocebu_documentos: docs, asocebu_estados: estados } });
      return `Listo: la comunicación de nacimiento quedó en Descargas y ${num(g.filas.length)} terneros quedan con su RGN pendiente.`;
    });
  };
  return (
    <div className="dialogo-fondo" onMouseDown={cerrar}>
      <div className="dialogo" style={{ width: 'min(900px, 100%)', maxHeight: '90vh', overflow: 'auto' }} onMouseDown={(e) => e.stopPropagation()}>
        <h2 style={{ margin: 0 }}>Comunicación de nacimiento · {g.raza} · {g.trabajo}</h2>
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
        </div>
        <span className="suave">Escribe el nombre de cada ternero (la app te avisa si ya se usó). El color queda en blanco y «Control Asocebu» vacío.</span>
        <table className="tabla-mini">
          <thead><tr><th>Ternero</th><th>Sexo</th><th>Nació</th><th>Padre</th><th>Madre</th><th>Nombre</th></tr></thead>
          <tbody>
            {g.filas.map((f) => {
              const a = ctx.porId.get(f.animalId);
              const rep = repetido(f);
              return (
                <tr key={f.clave}>
                  <td>{a ? <ChipAnimal a={a} sinLapiz /> : '—'}</td>
                  <td>{f.sexo}</td>
                  <td>{fmt(f.nacimiento)}</td>
                  <td>{f.padre}{f.padreRgd ? ` (${f.padreRgd})` : ''}</td>
                  <td>{f.madreTxt}{f.receptoraTxt ? ` · receptora ${f.receptoraTxt}` : ''}</td>
                  <td>
                    <input type="text" value={nombres[f.clave] ?? ''} aria-label="Nombre del ternero" style={{ borderColor: rep ? 'var(--rojo)' : undefined }} onChange={(e) => { const v = e.currentTarget.value; setNombres((x) => ({ ...x, [f.clave]: v })); }} />
                    {rep && <div style={{ color: 'var(--rojo)', fontSize: 12 }}>{rep}</div>}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {msg && <div className={'aviso ' + (msg.ok ? 'ok' : 'error')}><span>{msg.t}</span></div>}
        <div className="fila" style={{ justifyContent: 'flex-end', gap: 8 }}>
          <button className="boton" onClick={cerrar}>Cancelar</button>
          <button className="boton primario" disabled={guardando} onClick={crear}>{guardando ? 'Armando…' : 'Crear y descargar'}</button>
        </div>
      </div>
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
  const otraVez = async (d: DocumentoAso) => {
    try {
      const datos = d.datos as unknown;
      const f = d.tipo === 'CDN' ? formularioCdn(datos as DocCdn) : d.metodo === 'FIV' ? formularioFiv(datos as DocFiv) : formularioCds(datos as DocCds);
      const clave: ClavePlantilla = d.tipo === 'CDN' ? (d.raza === 'Girolando' ? 'CDN-Girolando' : 'CDN') : d.metodo === 'FIV' ? 'CDS-FIV' : d.metodo === 'IA' ? 'CDS-IA' : 'CDS-MN';
      const a = armarArchivo(ctx.aso, clave, d.titulo, f, []);
      setMsg('Guardado: ' + (await bajar(d.titulo, a.datos)));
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
        <h2>Ya emitidas ({num(docs.length - nMarcadas)}){nMarcadas ? ` · marcadas como enviadas (${num(nMarcadas)})` : ''}</h2>
        {marcadasVis.length > 0 && <button className="boton chico" onClick={() => setPreguntar(marcadasVis)}>Desmarcar {marcadasVis.length === 1 ? 'la marcada' : `las ${num(marcadasVis.length)} marcadas`} de la lista…</button>}
      </div>
      <TablaDatos sinCuenta alto="320px" alFiltrar={setVisibles} filas={docs} clave={(d) => d.id} vacio="Todavía ninguna." columnas={[
        { titulo: 'N.º', num: true, valor: (d) => d.numero },
        { titulo: 'Fecha', valor: (d) => d.fecha ?? '', celda: (d) => (d.fecha ? fmt(d.fecha) : <span className="suave">sin fecha</span>) },
        { titulo: 'Cómo', valor: (d) => (esMarcada(d) ? 'Marcada como enviada' : 'Armada en la app'), celda: (d) => (esMarcada(d) ? <span className="pill por">marcada como enviada</span> : <span className="pill verde">armada en la app</span>) },
        { titulo: 'Documento', valor: (d) => d.titulo },
        { titulo: 'Filas', num: true, valor: (d) => d.claves.length },
        { titulo: '', sinFiltro: true, valor: () => '', celda: (d) => (
          <span className="fila" style={{ gap: 6, flexWrap: 'nowrap' }}>
            {!esMarcada(d) && <button className="boton chico" onClick={() => void otraVez(d)}>Descargar</button>}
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
