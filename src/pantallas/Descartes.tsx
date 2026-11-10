// PARA VENTA Y DESCARTES (v0.9.31, pedido del 10/11/2026; antes «Candidatas a descarte»). Al entrar se ven tarjetas
// con dibujo: Lista para venta (la principal: torillos + positivas a brucelosis + descartes listos para venta), Descartes
// (todas las candidatas con su situación: lista para venta, en protocolo esperando el diagnóstico o preñada, con filtro),
// Torillos, Positivas a brucelosis, Refugadas desde la fecha que elija el dueño (posibles descartes) y el Excel para el
// jefe. Las reglas están en packages/reglas/src/venta.ts.
import { useContext, useMemo, useState } from 'react';
import type { CSSProperties } from 'react';
import { TIPO_DESCARTE_CLASE, TIPO_DESCARTE_QUITADO } from '../../packages/reglas/src/descarte.ts';
import { fmt, frases, hoyLocal, toDate } from '../../packages/reglas/src/texto.ts';
import type { EstadoDescarte, Refugada, SituacionDescarte, TipoProtocolo } from '../../packages/reglas/src/venta.ts';
import { TEXTO_ESTADO, vecesRefugada } from '../../packages/reglas/src/venta.ts';
import type { Datos, Pantalla } from '../App.tsx';
import * as api from '../datos/api.ts';
import { datosAnotados } from '../datos/convertir.ts';
import { excelLista, nombreArchivo } from '../datos/exportarSanidad.ts';
import { excelParaVenta } from '../datos/exportarVenta.ts';
import type { DatoTabla } from '../datos/tablaAnimales.ts';
import { datosTabla, textoEdad } from '../datos/tablaAnimales.ts';
import type { Animal } from '../datos/tipos.ts';
import type { FilaVenta, Incluir } from '../datos/venta.ts';
import { desdeGuardado, guardarDesde, guardarIncluir, incluirGuardado, listaCompleta, paraVenta, refugadasDe } from '../datos/venta.ts';
import { num, ordenarConteo } from '../util.ts';
import type { NombreDibujo, Tarjeta } from '../componentes/Dibujos.tsx';
import { CabeceraSub, Submodulos } from '../componentes/Dibujos.tsx';
import { Etiqueta } from '../componentes/Etiqueta.tsx';
import type { ColumnaTabla } from '../componentes/TablaDatos.tsx';
import TablaDatos from '../componentes/TablaDatos.tsx';
import { EditorAnimal } from './editorContexto.ts';
import { ChipAnimal, textoAnimal } from './Identidad.tsx';
import { BotonExcel } from './sanidad/comun.tsx';

interface Props {
  datos: Datos;
  ir: (p: Pantalla, alerta?: string) => void;
  recargar: () => Promise<void>;
}

type Vista = 'hub' | 'lista' | 'descartes' | 'torillos' | 'brucelosis' | 'refugadas';

const COLOR_ESTADO_DESC: Record<EstadoDescarte, string> = { venta: '#B42318', protocolo: '#2F6FC0', prenada: '#1E7A4C' };
const CORTO: Record<EstadoDescarte, string> = { venta: 'Listas para venta', protocolo: 'En protocolo', prenada: 'Preñadas' };
const SUBS: { k: Exclude<Vista, 'hub'>; t: string; dibujo: NombreDibujo; color: string }[] = [
  { k: 'lista', t: 'Lista para venta', dibujo: 'balanza', color: '#B42318' },
  { k: 'descartes', t: 'Descartes', dibujo: 'descarte', color: '#8A5A2B' },
  { k: 'torillos', t: 'Torillos', dibujo: 'toro', color: '#1c5d7a' },
  { k: 'brucelosis', t: 'Positivas a brucelosis', dibujo: 'alerta', color: '#B42318' },
  { k: 'refugadas', t: 'Refugadas (posibles descartes)', dibujo: 'ecografo', color: '#6B4FBB' },
];

const TIPO_TXT: Record<TipoProtocolo, string> = { IATF: 'IATF', FIV: 'FIV', Otro: 'Sin especificar' };
const motivoCorto = (m: string) => frases(m.replace(/\s*\([^)]*\)/g, '').trim() || 'Sin motivo');
const sit = (estado: EstadoDescarte) => <Etiqueta color={COLOR_ESTADO_DESC[estado]}>{TEXTO_ESTADO[estado]}</Etiqueta>;

export default function Descartes({ datos, ir, recargar }: Props) {
  const editar = useContext(EditorAnimal);
  const hoy = datos.hoy;
  const [vista, setVista] = useState<Vista>('hub');
  const [desde, setDesdeF] = useState(() => desdeGuardado(hoy));
  const [desdeTxt, setDesdeTxt] = useState(() => fmt(desdeGuardado(hoy)));
  const [aviso, setAviso] = useState('');
  const porId = useMemo(() => new Map(datos.animales.map((a) => [a.id, a])), [datos.animales]);
  const v = useMemo(() => paraVenta(datos), [datos.animales, datos.eventos, datos.trabajos, datos.partos, datos.campanas, datos.sanidad, datos.productos, hoy]);
  const refugadas = useMemo(() => refugadasDe(datos, desde), [datos.animales, datos.eventos, datos.trabajos, datos.campanas, desde]);
  PESOS = useMemo(() => datosTabla(datos), [datos.animales, datos.eventos, datos.trabajos, datos.partos, datos.jornadas, datos.pasadas, hoy]);
  const cuenta = (e: EstadoDescarte) => v.descartes.filter((c) => c.estado === e).length;

  const cambiarDesde = (t: string) => {
    setDesdeTxt(t);
    const f = toDate(t.trim());
    if (f) { setDesdeF(f); guardarDesde(f); }
  };
  const excelTodo = () => ({ nombre: nombreArchivo('Animales para venta', hoy), datos: excelParaVenta(v, refugadas, desde, porId, PESOS, hoy) });
  const avisoListo = aviso && <div className="aviso ok" role="status" style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}><span>{aviso}</span><button className="boton chico" onClick={() => setAviso('')}>Cerrar</button></div>;

  if (vista === 'hub') {
    const linea: Record<Exclude<Vista, 'hub'>, string> = {
      lista: `${num(v.lista.length)} animales: ${num(v.torillos.length)} torillos · ${num(v.positivas.length)} positivas · ${num(cuenta('venta'))} descartes`,
      descartes: `${num(cuenta('venta'))} listas para venta · ${num(cuenta('protocolo'))} en protocolo · ${num(cuenta('prenada'))} preñadas`,
      torillos: `${num(v.torillos.length)} torillos activos`,
      brucelosis: `${num(v.positivas.length)} por salir${v.positivas.some((p) => !p.aislada) ? ` · ${num(v.positivas.filter((p) => !p.aislada).length)} fuera del lote aislado` : ''}`,
      refugadas: `${num(refugadas.length)} desde el ${fmt(desde)}`,
    };
    const tarjetas: Tarjeta[] = SUBS.map((s) => ({ t: s.t, dibujo: s.dibujo, color: s.color, n: linea[s.k], ir: () => setVista(s.k) }));
    return (
      <div className="pagina" style={{ gap: 12 }}>
        <div className="fila" style={{ justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
            <h1 style={{ margin: 0 }}>Para venta y descartes</h1>
            <span className="muted">Torillos, positivas a brucelosis y descartes que se pueden vender. Los descartes en un protocolo o preñados se ven aparte y no se cuentan para la venta.</span>
          </div>
          <div className="fila" style={{ gap: 8 }}>
            <BotonExcel texto="Descargar Excel" armar={excelTodo} />
            <button className="boton chico" onClick={() => ir('jornada')}>Ir a la jornada</button>
          </div>
        </div>
        <div className="rejilla">
          <div className="tarjeta dato"><span className="etiqueta">Lista para venta</span><span className="valor" style={{ color: v.lista.length ? 'var(--rojo)' : undefined }}>{num(v.lista.length)}</span><span className="detalle">Sin repetir: un animal en dos grupos cuenta una vez</span></div>
          <div className="tarjeta dato"><span className="etiqueta">Descartes en protocolo</span><span className="valor" style={{ color: COLOR_ESTADO_DESC.protocolo }}>{num(cuenta('protocolo'))}</span><span className="detalle">Esperan su diagnóstico: vacía = vuelve a la venta</span></div>
          <div className="tarjeta dato"><span className="etiqueta">Descartes preñadas</span><span className="valor" style={{ color: COLOR_ESTADO_DESC.prenada }}>{num(cuenta('prenada'))}</span><span className="detalle">No se venden mientras estén preñadas</span></div>
          <div className="tarjeta dato"><span className="etiqueta">Refugadas</span><span className="valor">{num(refugadas.length)}</span><span className="detalle">Desde el {fmt(desde)} (posibles descartes)</span></div>
        </div>
        <Submodulos tarjetas={tarjetas} />
      </div>
    );
  }

  const sub = SUBS.find((s) => s.k === vista)!;
  return (
    <div className="pagina" style={{ gap: 12 }}>
      <CabeceraSub modulo="Para venta" titulo={sub.t} dibujo={sub.dibujo} color={sub.color} volver={() => setVista('hub')}>
        <BotonExcel texto="Descargar Excel" armar={excelTodo} />
      </CabeceraSub>
      {avisoListo}
      {vista === 'lista' && <ListaVenta v={v} refugadas={refugadas} porId={porId} desde={desde} hoy={hoy} />}
      {vista === 'descartes' && <HojaDescartes v={v} porId={porId} datos={datos} recargar={recargar} editar={editar} alListo={setAviso} />}
      {vista === 'torillos' && <Torillos torillos={v.torillos} hoy={hoy} />}
      {vista === 'brucelosis' && <Brucelosis v={v} hoy={hoy} />}
      {vista === 'refugadas' && <Refugadas l={refugadas} v={v} porId={porId} desdeTxt={desdeTxt} desde={desde} cambiarDesde={cambiarDesde} hoy={hoy} />}
    </div>
  );
}

/** Último peso de cada animal (lo fija la pantalla con `datosTabla`, una vez por cambio de datos). */
let PESOS: Map<string, DatoTabla> = new Map();
const pesoTxt = (p: number) => num(p, Number.isInteger(p) ? 0 : 1);

/** Animal, raza (se paga distinto según la raza) y el último peso con su fecha al lado (pedido del 10/11/2026). */
const colsAnimal = <T,>(de: (f: T) => Animal | undefined): ColumnaTabla<T>[] => [
  { titulo: 'Animal', valor: (f: T) => { const a = de(f); return a ? textoAnimal(a) : ''; }, celda: (f: T) => { const a = de(f); return a ? <ChipAnimal a={a} /> : '—'; } },
  { titulo: 'Raza', valor: (f: T) => de(f)?.raza ?? '' },
  { titulo: 'Último peso (kg)', num: true, valor: (f: T) => { const p = PESOS.get(de(f)?.id ?? '')?.ultPeso; return p === null || p === undefined ? '' : String(p); }, celda: (f: T) => { const p = PESOS.get(de(f)?.id ?? '')?.ultPeso; return p === null || p === undefined ? <span className="suave">Sin peso</span> : pesoTxt(p); } },
  { titulo: 'Fecha del peso', valor: (f: T) => PESOS.get(de(f)?.id ?? '')?.fechaPeso ?? '', celda: (f: T) => fmt(PESOS.get(de(f)?.id ?? '')?.fechaPeso ?? null) },
];

function ListaVenta({ v, refugadas, porId, desde, hoy }: { v: ReturnType<typeof paraVenta>; refugadas: Refugada[]; porId: Map<string, Animal>; desde: string; hoy: string }) {
  const [inc, setInc] = useState<Incluir>(() => incluirGuardado());
  const cambiar = (k: keyof Incluir) => { const x = { ...inc, [k]: !inc[k] }; setInc(x); guardarIncluir(x); };
  const filas = useMemo(() => listaCompleta(v, refugadas, porId, inc), [v, refugadas, porId, inc]);
  const extra = filas.filter((f) => !f.paraVenta).length;
  const porGrupo = ordenarConteo(filas.flatMap((f) => f.grupos).reduce((m, g) => { m[g] = (m[g] ?? 0) + 1; return m; }, {} as Record<string, number>));
  const nProt = v.descartes.filter((c) => c.estado === 'protocolo').length, nPren = v.descartes.filter((c) => c.estado === 'prenada').length;
  return (
    <div className="panel">
      <div className="fila" style={{ gap: 16, flexWrap: 'wrap', alignItems: 'center' }}>
        <span className="etiqueta-seccion" style={{ margin: 0 }}>Sumar a la lista</span>
        <label className="fila" style={{ gap: 6 }}><input type="checkbox" checked={inc.protocolo} onChange={() => cambiar('protocolo')} /> Descartes en protocolo ({num(nProt)})</label>
        <label className="fila" style={{ gap: 6 }}><input type="checkbox" checked={inc.prenada} onChange={() => cambiar('prenada')} /> Descartes preñadas ({num(nPren)})</label>
        <label className="fila" style={{ gap: 6 }}><input type="checkbox" checked={inc.refugadas} onChange={() => cambiar('refugadas')} /> Refugadas desde el {fmt(desde)} ({num(refugadas.length)})</label>
      </div>
      <span className="muted">
        Cada animal sale una sola vez, con todos sus grupos y motivos juntos: {porGrupo.map(([k, n]) => `${k.toLowerCase()} ${num(n)}`).join(' · ') || 'ninguno'}.
        {extra ? ` ${num(filas.length - extra)} se pueden vender hoy; las otras ${num(extra)} (en otro color) todavía no.` : ' Todos se pueden vender hoy (las positivas a brucelosis aunque estén preñadas).'}
      </span>
      <TablaDatos filas={filas} clave={(f) => f.a.id} vacio="No hay animales para venta." filaClase={(f) => (f.paraVenta ? '' : f.grupos.includes('Descarte preñada') ? 'fila-prenada' : 'fila-protocolo')} columnas={[
        ...colsAnimal((f: FilaVenta) => f.a),
        { titulo: 'Se vende hoy', valor: (f) => (f.paraVenta ? 'Sí' : 'Todavía no'), celda: (f) => (f.paraVenta ? <Etiqueta color={COLOR_ESTADO_DESC.venta}>Sí</Etiqueta> : <Etiqueta color={COLOR_ESTADO_DESC.protocolo}>Todavía no</Etiqueta>) },
        { titulo: 'Grupo', valor: (f) => f.grupos.join(' · ') },
        { titulo: 'Motivo', valor: (f) => frases(f.motivo), ancho: 320 },
        { titulo: 'Tropa', valor: (f) => f.a.lote },
        { titulo: 'Categoría', valor: (f) => f.a.categoria },
        { titulo: 'Sexo', valor: (f) => f.a.sexo },
        { titulo: 'Edad', valor: (f) => (f.a.nacimiento ? f.a.nacimiento : ''), celda: (f) => (f.a.nacimiento ? textoEdad(Math.round((Date.parse(hoy) - Date.parse(f.a.nacimiento)) / 864e5)) : '—') },
      ]} />
    </div>
  );
}

function HojaDescartes({ v, porId, datos, recargar, editar, alListo }: {
  v: ReturnType<typeof paraVenta>; porId: Map<string, Animal>; datos: Datos; recargar: () => Promise<void>;
  editar: ((id: string, modo?: 'baja') => void) | null; alListo: (t: string) => void;
}) {
  const [filtro, setFiltro] = useState<EstadoDescarte | 'todas'>('todas');
  const [verLiberadas, setVerLiberadas] = useState(false);
  const [dialogo, setDialogo] = useState<SituacionDescarte | null>(null);
  const filas = v.descartes.filter((c) => filtro === 'todas' || c.estado === filtro);
  const porMotivo = ordenarConteo(filas.reduce((m, c) => { const k = motivoCorto(c.motivo); m[k] = (m[k] ?? 0) + 1; return m; }, {} as Record<string, number>));
  const n = (e: EstadoDescarte) => v.descartes.filter((c) => c.estado === e).length;
  return (
    <>
      <div className="pestanas" role="tablist">
        {([['todas', `Todas (${num(v.descartes.length)})`], ...(['venta', 'protocolo', 'prenada'] as EstadoDescarte[]).map((e) => [e, `${CORTO[e]} (${num(n(e))})`])] as [EstadoDescarte | 'todas', string][]).map(([k, t]) => (
          <button key={k} role="tab" aria-selected={filtro === k} className={filtro === k ? 'activa' : ''} onClick={() => setFiltro(k)}>{t}</button>
        ))}
      </div>
      <div className="rejilla">
        {(['venta', 'protocolo', 'prenada'] as EstadoDescarte[]).map((e) => (
          <div key={e} className="tarjeta dato" style={{ boxShadow: `inset 4px 0 0 ${COLOR_ESTADO_DESC[e]}` }}>
            <span className="etiqueta">{TEXTO_ESTADO[e]}</span><span className="valor" style={{ color: COLOR_ESTADO_DESC[e] }}>{num(n(e))}</span>
            <span className="detalle">{e === 'venta' ? 'Vacías o sin protocolo en curso' : e === 'protocolo' ? 'Entraron al Día 0 o están servidas: falta el diagnóstico' : 'No se venden; salen del descarte al parir un ternero vivo (motivo reproductivo)'}</span>
          </div>
        ))}
        <div className="tarjeta dato"><span className="etiqueta">Por motivo</span><span className="detalle" style={{ fontSize: 14 }}>{porMotivo.map(([k, x]) => `${k}: ${num(x)}`).join(' · ') || '—'}</span></div>
      </div>
      <div className="panel">
        <TablaDatos filas={filas} clave={(c) => c.animalId} vacio="Ninguna en este grupo."
          filaClase={(c) => (c.estado === 'protocolo' ? 'fila-protocolo' : c.estado === 'prenada' ? 'fila-prenada' : '')}
          columnas={[
            ...colsAnimal((c: SituacionDescarte) => porId.get(c.animalId)),
            { titulo: 'Situación', valor: (c) => TEXTO_ESTADO[c.estado], celda: (c) => sit(c.estado) },
            { titulo: 'Tropa', valor: (c) => porId.get(c.animalId)?.lote ?? '' },
            { titulo: 'Categoría', valor: (c) => porId.get(c.animalId)?.categoria ?? '' },
            { titulo: 'Marcada el', valor: (c) => c.fecha ?? '', celda: (c) => fmt(c.fecha) },
            { titulo: 'Origen', valor: (c) => (c.automatica ? 'Regla automática' : 'Manual') },
            { titulo: 'Trabajo', valor: (c) => (c.automatica && c.trabajo === 'Regla automática' ? '' : c.trabajo) },
            { titulo: 'Motivo', valor: (c) => c.motivo, clase: () => 'resultado mal', ancho: 280 },
            { titulo: 'Motivo reproductivo', valor: (c) => (c.reproductivo ? 'Sí' : 'No') + (c.claseManual ? ' (a mano)' : '') },
            { titulo: 'Qué pasó después', valor: (c) => c.detalle, ancho: 300 },
            { titulo: 'Protocolo', valor: (c) => c.programa },
            { titulo: 'Parto esperado', valor: (c) => c.partoEsperado ?? '', celda: (c) => (c.partoEsperado ? fmt(c.partoEsperado) : '') },
            { titulo: 'Revisar', valor: (c) => c.aviso ?? '', clase: (c) => (c.aviso ? 'resultado falta' : '') },
            { titulo: '', sinFiltro: true, valor: () => '', celda: (c) => (
              <span className="fila" style={{ gap: 4, flexWrap: 'nowrap' }}>
                {editar && c.estado === 'venta' && <button className="boton chico rojo" onClick={() => editar(c.animalId, 'baja')}>Confirmar descarte…</button>}
                <button className="boton chico" onClick={() => setDialogo(c)}>Cambiar…</button>
              </span>
            ) },
          ]} />
        <span className="suave">
          Un descarte que entró a un protocolo (calificada Buena o Regular en el Día 0, o servida) sigue aquí en azul hasta su diagnóstico: vacía = vuelve a la venta; preñada = verde, no se vende. Solo sale del todo al parir un ternero vivo, y solo si el motivo es reproductivo; con otro motivo (leche, temperamento, habilidad materna…) vuelve a la venta después del parto.
          {v.liberadas.length > 0 && <> {' '}<button className="boton chico" onClick={() => setVerLiberadas((x) => !x)}>{verLiberadas ? 'Ocultar' : 'Ver'} las {num(v.liberadas.length)} que salieron al parir un ternero vivo</button></>}
        </span>
        {verLiberadas && (
          <TablaDatos filas={v.liberadas} clave={(l) => l.animalId} columnas={[
            ...colsAnimal((l: (typeof v.liberadas)[number]) => porId.get(l.animalId)),
            { titulo: 'Marcada el', valor: (l) => l.fecha ?? '', celda: (l) => fmt(l.fecha) },
            { titulo: 'Motivo', valor: (l) => l.motivo },
            { titulo: 'Parió el', valor: (l) => l.parto.fecha, celda: (l) => fmt(l.parto.fecha) },
          ]} />
        )}
      </div>
      {dialogo && <DialogoDescarte c={dialogo} a={porId.get(dialogo.animalId)} datos={datos} recargar={recargar} cerrar={() => setDialogo(null)} alListo={alListo} />}
    </>
  );
}

/** «Cambiar…»: si el motivo es reproductivo o no (a mano) y «Ya no es descarte» (con motivo). Todo queda en la auditoría. */
function DialogoDescarte({ c, a, datos, recargar, cerrar, alListo }: { c: SituacionDescarte; a: Animal | undefined; datos: Datos; recargar: () => Promise<void>; cerrar: () => void; alListo: (t: string) => void }) {
  const [motivo, setMotivo] = useState('');
  const [error, setError] = useState('');
  const [guardando, setGuardando] = useState(false);
  const guardar = async (tipo: string, texto: string, nota: string, listo: string) => {
    setGuardando(true);
    setError('');
    try {
      await api.guardarTrabajos(datosAnotados([{ animalId: c.animalId, fecha: hoyLocal(), tipo, texto, nota, resultado: texto }], 'Para venta y descartes', tipo === TIPO_DESCARTE_QUITADO ? 'quitar_descarte' : 'clase_descarte',
        datos.info?.ultimaImportacion?.id ?? datos.importaciones[0]?.id ?? null, { cabanaId: datos.info?.cabanaId ?? 'el-reino', dispositivoId: datos.info?.dispositivoId ?? '' }));
      await recargar();
      cerrar();
      alListo(listo);
    } catch (err) {
      setError('No se guardó: ' + api.textoError(err));
    } finally {
      setGuardando(false);
    }
  };
  return (
    <div className="dialogo-fondo" onMouseDown={cerrar}>
      <div className="dialogo" onMouseDown={(x) => x.stopPropagation()} role="dialog" aria-label="Cambiar el descarte" style={{ maxWidth: 560 }}>
        <h2 style={{ margin: 0 }}>{a ? textoAnimal(a) : 'Descarte'}</h2>
        <span className="muted">Motivo: {c.motivo} · {TEXTO_ESTADO[c.estado]}{c.detalle ? ` · ${c.detalle}` : ''}</span>
        <h3 style={{ margin: '8px 0 0' }}>¿El motivo es reproductivo?</h3>
        <span className="suave">Reproductivo = sale del descarte al parir un ternero vivo. La app lo decide por el motivo{c.claseManual ? ' (ahora está elegido a mano)' : ''}: hoy dice «{c.reproductivo ? 'Sí' : 'No'}».</span>
        <div className="fila" style={{ gap: 8 }}>
          <button className={'boton chico' + (c.reproductivo ? ' primario' : '')} disabled={guardando} onClick={() => void guardar(TIPO_DESCARTE_CLASE, 'Sí', c.motivo, 'Guardado: su motivo cuenta como reproductivo.')}>Sí, reproductivo</button>
          <button className={'boton chico' + (!c.reproductivo ? ' primario' : '')} disabled={guardando} onClick={() => void guardar(TIPO_DESCARTE_CLASE, 'No', c.motivo, 'Guardado: su motivo no es reproductivo (el parto no la saca del descarte).')}>No es reproductivo</button>
        </div>
        <h3 style={{ margin: '8px 0 0' }}>Ya no es descarte</h3>
        <span className="suave">Sale de la hoja de descartes desde hoy (una marca nueva la vuelve a poner). No se borra: queda en la auditoría con tu motivo.</span>
        <input value={motivo} onChange={(x) => setMotivo(x.currentTarget.value)} placeholder="Motivo (ej.: se recuperó; marcada por error)" aria-label="Motivo para quitarla"
          style={{ fontSize: 16, padding: 10, borderRadius: 8, border: '1.5px solid #b8c3cf' }} />
        {error && <span className="campo-aviso" role="alert">{error}</span>}
        <div className="fila" style={{ gap: 8 }}>
          <button className="boton rojo" disabled={guardando} onClick={() => { if (!motivo.trim()) { setError('Escribe el motivo.'); return; } void guardar(TIPO_DESCARTE_QUITADO, motivo.trim(), c.motivo, 'Ya no es descarte. Queda en la auditoría con tu motivo.'); }}>{guardando ? 'Guardando…' : 'Quitar de los descartes'}</button>
          <button className="boton" onClick={cerrar}>Cerrar</button>
        </div>
      </div>
    </div>
  );
}

function Torillos({ torillos, hoy }: { torillos: Animal[]; hoy: string }) {
  const porTropa = ordenarConteo(torillos.reduce((m, a) => { const k = a.lote || 'Sin tropa'; m[k] = (m[k] ?? 0) + 1; return m; }, {} as Record<string, number>));
  return (
    <div className="panel">
      <span className="muted">Todos los torillos activos se conservan para venta. Por tropa: {porTropa.map(([k, n]) => `${k}: ${num(n)}`).join(' · ') || '—'}.</span>
      <TablaDatos filas={torillos} clave={(a) => a.id} vacio="No hay torillos activos." columnas={[
        ...colsAnimal((a: Animal) => a),
        { titulo: 'Tropa', valor: (a) => a.lote },
        { titulo: 'Nacimiento', valor: (a) => a.nacimiento ?? '', celda: (a) => fmt(a.nacimiento) },
        { titulo: 'Edad', valor: (a) => (a.nacimiento ? String(Math.round((Date.parse(hoy) - Date.parse(a.nacimiento)) / 864e5)).padStart(6, '0') : ''), celda: (a) => (a.nacimiento ? textoEdad(Math.round((Date.parse(hoy) - Date.parse(a.nacimiento)) / 864e5)) : '—') },
      ]} />
      <BotonExcel texto="Excel de torillos" armar={() => ({ nombre: nombreArchivo('Torillos para venta', hoy), datos: excelLista([{ nombre: 'Torillos', titulos: ['Nacimiento'], filas: torillos.map((a) => ({ a, resto: [{ fecha: a.nacimiento }] })) }]) })} />
    </div>
  );
}

function Brucelosis({ v, hoy }: { v: ReturnType<typeof paraVenta>; hoy: string }) {
  return (
    <div className="panel">
      <span className="muted">Positivas a brucelosis activas (su última prueba): se sacan del hato cuanto antes, también si están preñadas.</span>
      <TablaDatos filas={v.positivas} clave={(p) => p.a.id} vacio="No hay positivas activas." filaClase={(p) => (p.aislada ? '' : 'fila-baja')} columnas={[
        ...colsAnimal((p: (typeof v.positivas)[number]) => p.a),
        { titulo: 'Tropa', valor: (p) => p.a.lote },
        { titulo: 'Categoría', valor: (p) => p.a.categoria },
        { titulo: 'Resultado del', valor: (p) => p.fecha ?? '', celda: (p) => fmt(p.fecha) },
        { titulo: 'Días desde el resultado', num: true, valor: (p) => (p.dias === null ? '' : String(p.dias).padStart(5, '0')), celda: (p) => (p.dias === null ? '—' : num(p.dias)) },
        { titulo: 'En el lote aislado', valor: (p) => (p.aislada ? 'Sí' : 'No: moverla') },
        { titulo: 'En ordeño', valor: (p) => (p.ordeno ? 'Sí' : 'No') },
        { titulo: 'Preñada', valor: (p) => (p.prenada ? 'Sí' : 'No') },
        { titulo: 'Parto esperado', valor: (p) => p.partoEsperado ?? '', celda: (p) => (p.partoEsperado ? fmt(p.partoEsperado) : '') },
      ]} />
      <BotonExcel texto="Excel de positivas" armar={() => ({ nombre: nombreArchivo('Positivas a brucelosis para venta', hoy), datos: excelLista([{ nombre: 'Positivas', titulos: ['Resultado del', 'Días desde el resultado', 'En el lote aislado', 'Preñada'], filas: v.positivas.map((p) => ({ a: p.a, resto: [{ fecha: p.fecha }, p.dias ?? '', p.aislada ? 'Sí' : 'No', p.prenada ? 'Sí' : 'No'] })) }]) })} />
    </div>
  );
}

function Refugadas({ l, v, porId, desdeTxt, desde, cambiarDesde, hoy }: {
  l: Refugada[]; v: ReturnType<typeof paraVenta>; porId: Map<string, Animal>; desdeTxt: string; desde: string; cambiarDesde: (t: string) => void; hoy: string;
}) {
  const [tipo, setTipo] = useState<TipoProtocolo | 'todos'>('todos');
  const filas = l.filter((r) => tipo === 'todos' || r.tipo === tipo);
  const veces = vecesRefugada(l);
  const desc = new Map(v.descartes.map((c) => [c.animalId, c]));
  const porMotivo = ordenarConteo(filas.reduce((m, r) => { const k = frases(r.motivo || 'Sin motivo'); m[k] = (m[k] ?? 0) + 1; return m; }, {} as Record<string, number>));
  const errorFecha = desdeTxt.trim() && !toDate(desdeTxt.trim());
  const n = (t: TipoProtocolo) => l.filter((r) => r.tipo === t).length;
  return (
    <>
      <div className="tarjeta selector-trabajo" style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
        <label className="campo-selector fila-corta"><span>Refugadas desde</span>
          <input type="text" value={desdeTxt} onChange={(e) => cambiarDesde(e.currentTarget.value)} placeholder="dd/mm/aaaa" aria-label="Refugadas desde" style={{ height: 36, width: 130, fontFamily: 'var(--mono)' } as CSSProperties} />
        </label>
        {errorFecha ? <span className="campo-aviso">Escribe la fecha como dd/mm/aaaa</span> : <span className="suave">Se mira desde el {fmt(desde)}. La fecha queda guardada en esta computadora.</span>}
        <div className="pestanas" role="tablist" style={{ margin: 0 }}>
          {([['todos', `Todas (${num(l.length)})`], ['IATF', `IATF (${num(n('IATF'))})`], ['FIV', `FIV (${num(n('FIV'))})`], ...(n('Otro') ? [['Otro', `Sin especificar (${num(n('Otro'))})`]] : [])] as [TipoProtocolo | 'todos', string][]).map(([k, t]) => (
            <button key={k} role="tab" aria-selected={tipo === k} className={tipo === k ? 'activa' : ''} onClick={() => setTipo(k)}>{t}</button>
          ))}
        </div>
      </div>
      <div className="rejilla">
        <div className="tarjeta dato"><span className="etiqueta">Refugadas</span><span className="valor">{num(filas.length)}</span><span className="detalle">{num(new Set(filas.map((r) => r.animalId)).size)} vacas distintas</span></div>
        <div className="tarjeta dato"><span className="etiqueta">Por motivo</span><span className="detalle" style={{ fontSize: 14 }}>{porMotivo.map(([k, x]) => `${k}: ${num(x)}`).join(' · ') || '—'}</span></div>
      </div>
      <div className="panel">
        <span className="muted">Las que no entraron en el Día 0 (o no se inseminaron o transfirieron ese día) y su motivo. No salen las refugadas por preñez ni las que hoy están preñadas. Una vaca refugada en FIV puede servir para una IATF: fíjate en la columna «Después».</span>
        <TablaDatos filas={filas} clave={(r) => `${r.animalId}|${r.fecha}`} vacio="Ninguna refugada desde esa fecha." columnas={[
          ...colsAnimal((r: Refugada) => porId.get(r.animalId)),
          { titulo: 'Fecha', valor: (r) => r.fecha, celda: (r) => fmt(r.fecha) },
          { titulo: 'Protocolo', valor: (r) => r.programa },
          { titulo: 'IATF o FIV', valor: (r) => TIPO_TXT[r.tipo] },
          { titulo: 'Etapa', valor: (r) => r.etapa },
          { titulo: 'Motivo', valor: (r) => frases(r.motivo || 'Sin motivo'), clase: () => 'resultado mal' },
          { titulo: 'Veces refugada', num: true, valor: (r) => String(veces.get(r.animalId) ?? 1) },
          { titulo: 'Después', valor: (r) => r.despues },
          { titulo: 'Tropa', valor: (r) => porId.get(r.animalId)?.lote ?? '' },
          { titulo: 'Categoría', valor: (r) => porId.get(r.animalId)?.categoria ?? '' },
          { titulo: 'En descartes', valor: (r) => { const c = desc.get(r.animalId); return c ? TEXTO_ESTADO[c.estado] : ''; } },
        ]} />
        <BotonExcel texto="Excel de refugadas" armar={() => ({
          nombre: nombreArchivo(`Refugadas desde ${fmt(desde).replaceAll('/', '-')}`, hoy),
          datos: excelLista([{ nombre: 'Refugadas', titulos: ['Fecha', 'Protocolo', 'IATF o FIV', 'Etapa', 'Motivo', 'Veces refugada', 'Después', 'En descartes'],
            filas: filas.map((r) => ({ a: porId.get(r.animalId), resto: [{ fecha: r.fecha }, r.programa, TIPO_TXT[r.tipo], r.etapa, frases(r.motivo || 'Sin motivo'), veces.get(r.animalId) ?? 1, r.despues, desc.get(r.animalId) ? TEXTO_ESTADO[desc.get(r.animalId)!.estado] : ''] })) }]),
        })} />
      </div>
    </>
  );
}
