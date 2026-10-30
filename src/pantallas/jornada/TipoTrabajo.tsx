// TIPO DE TRABAJO (v0.9): primero se elige si es una jornada (un día), una campaña (varias fechas) o un trabajo ya
// programado en el calendario; después, uno o más TRABAJOS del catálogo (reproductivo, sanitario, pesaje, control
// lechero, ASOCEBÚ, baja, alta, solo asistencia, DIVIDIR TROPAS), cada uno con los datos que se registran o solo el
// check de «trabajado / pasó por la manga»; «+ Agregar otro trabajo» repite lo mismo. Al final, qué datos extra se ven
// en la manga (del animal y de su participación en otros trabajos), sin tocar lo que la manga ya muestra fijo.
import { useEffect, useMemo, useState } from 'react';
import type { CSSProperties } from 'react';
import './tipo-trabajo.css';
import type { Jornada } from '../../../packages/reglas/src/jornada.ts';
import { nombreJornada } from '../../../packages/reglas/src/jornada.ts';
import type { Campana, TrabajoElegible } from '../../../packages/reglas/src/campanas.ts';
import { TIPOS_CAMPANA, seleccionarPorTrabajos } from '../../../packages/reglas/src/campanas.ts';
import type { Filtros } from '../../../packages/reglas/src/filtros.ts';
import { aplicarFiltros, textoFiltro } from '../../../packages/reglas/src/filtros.ts';
import FiltrosDatos from '../../componentes/FiltrosDatos.tsx';
import { GRUPOS_FILTRO, dimensionesAnimal } from '../../datos/dimensionesAnimal.ts';
import type { ClaseTrabajo, DatoTrabajo, DiaEditado, DiaPlan, Programado, RangoPeso, TrabajoJornada, VerManga } from '../../../packages/reglas/src/tipoTrabajo.ts';
import {
  CATALOGO_TRABAJOS, NOMBRE_DATO, actividadesDeTrabajos, claseDe, nombreCorto, nombreTrabajo, nuevoTrabajo, revisarTrabajos, soloCheck, subDe, tipoDeTrabajos,
  trabajosProgramados, txtRango,
} from '../../../packages/reglas/src/tipoTrabajo.ts';
import { CAMPOS_ANIMAL } from '../../../packages/reglas/src/campos.ts';
import { fmt, sumarDias, toDate } from '../../../packages/reglas/src/texto.ts';
import type { Datos } from '../../App.tsx';
import * as api from '../../datos/api.ts';
import { datosCampanaNueva, nuevoId } from '../../datos/convertir.ts';
import { conBaja } from '../../datos/identidad.ts';
import type { Animal } from '../../datos/tipos.ts';
import { num, ordenarConteo } from '../../util.ts';
import TablaDatos from '../../componentes/TablaDatos.tsx';
import { ElegirTrabajos, columnasDatos, useTrabajos } from './Campanas.tsx';
import { ArmarProtocolo } from './Protocolo.tsx';
import type { EtapaDia, ProtocoloCampana } from '../../../packages/reglas/src/protocolo.ts';
import { textoEtapa } from '../../../packages/reglas/src/protocolo.ts';

/** Lo que la manga ya muestra siempre (no se ofrece como dato extra). */
const FIJOS = new Set(['eid', 'lomo', 'ternero', 'areteA', 'rgn', 'rgd', 'la', 'raza', 'grado', 'sexo', 'nacimiento', 'categoria', 'lote', 'estado', 'funciones', 'estadoRepro']);
export const CAMPOS_EXTRA = CAMPOS_ANIMAL.filter((c) => !FIJOS.has(c.clave));

const COLOR_CLASE: Record<ClaseTrabajo, string> = {
  reproductivo: '#B4235A', sanitario: '#0F7A5C', pesaje: '#8A5A00', leche: '#1F6FB2', asocebu: '#5B3FA6', baja: '#B42318', alta: '#2F7D32', asistencia: '#4A5868', dividir: '#C2410C',
};

/** Copia un trabajo con id nuevo (para «copiar los trabajos del día anterior» o al crear la jornada de un día del plan). */
export const copiarTrabajo = (t: TrabajoJornada): TrabajoJornada => ({ ...JSON.parse(JSON.stringify(t)), id: nuevoTrabajo(t.clase).id });

// ---------------------------------------------------------------- un trabajo

function TarjetaTrabajo({ datos, t, cambiar, quitar, tropasCampana }: { datos: Datos; t: TrabajoJornada; cambiar: (t: TrabajoJornada) => void; quitar: () => void; tropasCampana?: string[] }) {
  const cl = claseDe(t.clase);
  const sub = subDe(t.clase, t.sub);
  const productos = useMemo(() => [...datos.productos].sort((a, b) => Number(b.tipo === t.sub) - Number(a.tipo === t.sub) || a.nombre.localeCompare(b.nombre)), [datos.productos, t.sub]);
  const [otroProducto, setOtroProducto] = useState(!!t.producto && !t.producto.id && !!t.producto.nombre);
  const togDato = (d: DatoTrabajo) => cambiar({ ...t, datos: t.datos.includes(d) ? t.datos.filter((x) => x !== d) : [...t.datos, d] });
  return (
    <div className="trabajo-tarjeta" style={{ '--c': COLOR_CLASE[t.clase] } as CSSProperties} data-clase={t.clase}>
      <div className="cab">
        <span className="clase">{cl.nombre}</span>
        <strong className="nombre">{nombreTrabajo(t)}</strong>
        <button type="button" className="quitar" onClick={quitar} aria-label={`Quitar ${nombreTrabajo(t)}`}>Quitar</button>
      </div>
      {cl.subs.filter((s) => !s.soloAislado).length > 1 && (
        <div className="lotes-elegir subs">
          {cl.subs.filter((s) => !s.soloAislado).map((s) => (
            <button key={s.sub} type="button" className={t.sub === s.sub ? 'on' : ''} onClick={() => cambiar({ ...nuevoTrabajo(t.clase, s.sub, t.id), producto: t.producto ?? (t.clase === 'sanitario' ? null : undefined), detalle: t.detalle, tropas: t.tropas, rangos: t.rangos, asignados: t.asignados })}>{s.nombre}</button>
          ))}
        </div>
      )}
      <span className="ayuda">{sub.ayuda}</span>
      {t.clase === 'sanitario' && (
        <div className="fila-campos">
          <label>Producto
            {!otroProducto ? (
              <select aria-label="Producto" value={t.producto?.id ?? ''} onChange={(e) => {
                const v = e.currentTarget.value;
                if (v === '__otro') { setOtroProducto(true); cambiar({ ...t, producto: { id: null, nombre: '', tipo: t.sub, dosis: t.producto?.dosis ?? '' } }); return; }
                const p = datos.productos.find((x) => x.id === v);
                cambiar({ ...t, producto: p ? { id: p.id, nombre: p.nombre, tipo: p.tipo, dosis: t.producto?.dosis || p.dosis } : null });
              }}>
                <option value="">Elige del catálogo de productos…</option>
                {productos.map((p) => <option key={p.id} value={p.id}>{p.nombre}{p.tipo ? ` (${p.tipo.toLowerCase()})` : ''}</option>)}
                <option value="__otro">Otro (escribirlo)</option>
              </select>
            ) : (
              <span className="fila" style={{ gap: 6 }}>
                <input type="text" aria-label="Producto escrito" value={t.producto?.nombre ?? ''} placeholder="Nombre del producto" onChange={(e) => cambiar({ ...t, producto: { id: null, nombre: e.currentTarget.value, tipo: t.sub, dosis: t.producto?.dosis ?? '' } })} />
                <button type="button" className="boton chico" onClick={() => { setOtroProducto(false); cambiar({ ...t, producto: null }); }}>Del catálogo</button>
              </span>
            )}
          </label>
          <label>Dosis
            <input type="text" aria-label="Dosis" value={t.producto?.dosis ?? ''} placeholder="ej. 2 ml" onChange={(e) => cambiar({ ...t, producto: { id: t.producto?.id ?? null, nombre: t.producto?.nombre ?? '', tipo: t.sub, dosis: e.currentTarget.value } })} />
          </label>
          {t.sub === 'Tratamiento' && (
            <label>Motivo del tratamiento
              <input type="text" aria-label="Motivo del tratamiento" value={t.motivo ?? ''} placeholder="ej. mastitis, pietín, diarrea" onChange={(e) => cambiar({ ...t, motivo: e.currentTarget.value })} />
            </label>
          )}
        </div>
      )}
      {t.clase !== 'sanitario' && t.clase !== 'dividir' && (
        <label className="detalle">Detalle (opcional)
          <input type="text" aria-label="Detalle del trabajo" value={t.detalle ?? ''} placeholder={t.sub === 'preservicio' ? 'Ej. Día 8, retiro del implante' : 'Qué se hace, para recordarlo'} onChange={(e) => cambiar({ ...t, detalle: e.currentTarget.value })} />
        </label>
      )}
      {t.clase === 'alta' && (
        <div className="fila-campos">
          <label>Procedencia
            <input type="text" aria-label="Procedencia" value={t.procedencia ?? ''} placeholder="ej. Remate Santa Cruz" onChange={(e) => cambiar({ ...t, procedencia: e.currentTarget.value.toUpperCase() })} />
          </label>
          <label>Marca que lleva
            <input type="text" aria-label="Marca" value={t.marca ?? ''} placeholder="ej. R" onChange={(e) => cambiar({ ...t, marca: e.currentTarget.value.toUpperCase() })} />
          </label>
        </div>
      )}
      {t.clase === 'dividir' && <EditorDividir datos={datos} t={t} cambiar={cambiar} tropasCampana={tropasCampana} />}
      {sub.opcionales.length > 0 && (
        <div className="datos-registrar">
          <span className="k">Qué se registra</span>
          {sub.opcionales.map((d) => (
            <label key={d} className={t.datos.includes(d) ? 'on' : ''}><input type="checkbox" checked={t.datos.includes(d)} onChange={() => togDato(d)} /> {NOMBRE_DATO[d]}</label>
          ))}
          <label className={soloCheck(t) ? 'on check' : 'check'}><input type="checkbox" checked={soloCheck(t)} onChange={() => cambiar({ ...t, datos: soloCheck(t) ? [...sub.datos] : [] })} /> Solo el check (trabajado / pasó por la manga)</label>
        </div>
      )}
      {t.clase === 'asistencia' && <span className="ayuda">En la manga queda el check de que pasó (y la hora).</span>}
    </div>
  );
}

/** DIVIDIR TROPAS: tropas nuevas o existentes, rangos de peso y la tropa de cada animal elegida antes con filtros. */
function EditorDividir({ datos, t, cambiar, tropasCampana = [] }: { datos: Datos; t: TrabajoJornada; cambiar: (t: TrabajoJornada) => void; tropasCampana?: string[] }) {
  const [nueva, setNueva] = useState('');
  const [filtrar, setFiltrar] = useState(false);
  const tropas = t.tropas ?? [];
  const rangos = t.rangos ?? [];
  const asignados = t.asignados ?? {};
  const lotes = useMemo(() => ordenarConteo(datos.animales.filter((a) => !conBaja(a)).reduce((m, a) => { const k = a.lote || 'Sin tropa'; m[k] = (m[k] ?? 0) + 1; return m; }, {} as Record<string, number>)).map(([l]) => l), [datos.animales]);
  const todas = [...new Set([...lotes, ...tropasCampana, ...tropas])];
  const togTropa = (x: string) => cambiar({ ...t, tropas: tropas.includes(x) ? tropas.filter((y) => y !== x) : [...tropas, x] });
  const agregar = () => { const x = nueva.trim().toUpperCase(); if (!x) return; cambiar({ ...t, tropas: [...new Set([...tropas, x])] }); setNueva(''); };
  const setRango = (i: number, r: Partial<RangoPeso>) => cambiar({ ...t, rangos: rangos.map((x, k) => (k === i ? { ...x, ...r } : x)) });
  const nKg = (v: string) => { const n = Number(v.replace(',', '.')); return v.trim() && Number.isFinite(n) ? n : null; };
  const porTropa = ordenarConteo(Object.values(asignados).reduce((m, x) => { m[x] = (m[x] ?? 0) + 1; return m; }, {} as Record<string, number>));
  return (
    <div className="dividir">
      <span className="k">Tropas (toca para usarla; las nuevas se crean al terminar)</span>
      <div className="lotes-elegir">
        {todas.map((x) => <button key={x} type="button" className={tropas.includes(x) ? 'on' : ''} onClick={() => togTropa(x)}>{x}{!lotes.includes(x) ? ' (nueva)' : ''}</button>)}
      </div>
      <div className="fila" style={{ gap: 6 }}>
        <input type="text" value={nueva} onChange={(e) => setNueva(e.currentTarget.value.toUpperCase())} placeholder="Nombre de una tropa nueva" aria-label="Tropa nueva para dividir" style={{ maxWidth: 260 }}
          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); agregar(); } }} />
        <button type="button" className="boton chico" disabled={!nueva.trim()} onClick={agregar}>Crear tropa</button>
      </div>
      <span className="k">Por rangos de peso (en la manga se recomienda la tropa al escribir el peso)</span>
      {rangos.map((r, i) => (
        <div key={i} className="fila rango" style={{ gap: 6, alignItems: 'center' }}>
          <span>Desde</span>
          <input type="text" inputMode="decimal" aria-label={`Rango ${i + 1} desde`} value={r.desde ?? ''} placeholder="sin mínimo" onChange={(e) => setRango(i, { desde: nKg(e.currentTarget.value) })} />
          <span>hasta</span>
          <input type="text" inputMode="decimal" aria-label={`Rango ${i + 1} hasta`} value={r.hasta ?? ''} placeholder="sin máximo" onChange={(e) => setRango(i, { hasta: nKg(e.currentTarget.value) })} />
          <span>kg →</span>
          <select aria-label={`Rango ${i + 1} tropa`} value={r.tropa} onChange={(e) => setRango(i, { tropa: e.currentTarget.value })}>
            <option value="">Tropa…</option>
            {tropas.map((x) => <option key={x} value={x}>{x}</option>)}
          </select>
          <span className="suave">{txtRango(r)}</span>
          <button type="button" className="boton chico" onClick={() => cambiar({ ...t, rangos: rangos.filter((_, k) => k !== i) })}>×</button>
        </div>
      ))}
      <div className="fila" style={{ gap: 6 }}>
        <button type="button" className="boton chico" disabled={!tropas.length} onClick={() => { const u = rangos[rangos.length - 1]; cambiar({ ...t, rangos: [...rangos, { desde: u?.hasta ?? null, hasta: null, tropa: '' }] }); }}>+ Rango de peso</button>
        <button type="button" className="boton chico" disabled={!tropas.length} onClick={() => setFiltrar((x) => !x)}>{filtrar ? 'Cerrar los filtros' : 'Elegir los animales de cada tropa con filtros'}</button>
        {porTropa.length > 0 && <span className="suave">Elegidos antes: {porTropa.map(([k, n]) => `${k} ${num(n)}`).join(' · ')}</span>}
        {porTropa.length > 0 && <button type="button" className="boton chico" onClick={() => cambiar({ ...t, asignados: {} })}>Quitar lo elegido</button>}
      </div>
      {filtrar && <AsignarConFiltros datos={datos} tropas={tropas} asignar={(ids, tropa) => cambiar({ ...t, asignados: { ...asignados, ...Object.fromEntries(ids.map((id) => [id, tropa])) } })} />}
    </div>
  );
}

/** Filtros por trabajos y por datos (cada columna con su lista, como en Excel) para asignar una tropa a los que se ven. */
function AsignarConFiltros({ datos, tropas, asignar }: { datos: Datos; tropas: string[]; asignar: (ids: string[], tropa: string) => void }) {
  const trabajos = useTrabajos(datos);
  const [elegidos, setElegidos] = useState<Set<string>>(new Set());
  const [modo, setModo] = useState<'trabajados' | 'no'>('trabajados');
  const [visibles, setVisibles] = useState<Animal[]>([]);
  const [tropa, setTropa] = useState(tropas[0] ?? '');
  const [hecho, setHecho] = useState('');
  const activos = useMemo(() => datos.animales.filter((a) => !conBaja(a)), [datos.animales]);
  const elegidosT = trabajos.filter((x) => elegidos.has(x.clave));
  const candidatos = useMemo(() => { const ids = new Set(seleccionarPorTrabajos(activos.map((a) => a.id), elegidosT, modo)); return activos.filter((a) => ids.has(a.id)); }, [activos, elegidosT.map((x) => x.clave).join('|'), modo]);
  const columnas = useMemo(columnasDatos, []);
  return (
    <div className="asignar-filtros">
      <ElegirTrabajos trabajos={trabajos} elegidos={elegidos} setElegidos={setElegidos} modo={modo} setModo={setModo} />
      <TablaDatos filas={candidatos} clave={(a) => a.id} columnas={columnas} alto="300px" alFiltrar={setVisibles} />
      <div className="fila" style={{ gap: 8, alignItems: 'center' }}>
        <select aria-label="Tropa para los filtrados" value={tropa} onChange={(e) => setTropa(e.currentTarget.value)}>{tropas.map((x) => <option key={x} value={x}>{x}</option>)}</select>
        <button type="button" className="boton chico primario" disabled={!tropa || !visibles.length} onClick={() => { asignar(visibles.map((a) => a.id), tropa); setHecho(`${num(visibles.length)} animales van a ${tropa}.`); }}>Asignar «{tropa}» a los {num(visibles.length)} que se ven</button>
        {hecho && <span className="suave">{hecho}</span>}
      </div>
    </div>
  );
}

/** Los trabajos de una jornada o de un día de campaña, con «+ Agregar otro trabajo». */
export function EditorTrabajos({ datos, trabajos, setTrabajos, tropasCampana }: { datos: Datos; trabajos: TrabajoJornada[]; setTrabajos: (t: TrabajoJornada[]) => void; tropasCampana?: string[] }) {
  const [eligiendo, setEligiendo] = useState(trabajos.length === 0);
  useEffect(() => { if (!trabajos.length) setEligiendo(true); }, [trabajos.length]);
  return (
    <div className="editor-trabajos">
      {trabajos.map((t, i) => (
        <TarjetaTrabajo key={t.id} datos={datos} t={t} tropasCampana={tropasCampana}
          cambiar={(x) => setTrabajos(trabajos.map((y, k) => (k === i ? x : y)))}
          quitar={() => setTrabajos(trabajos.filter((_, k) => k !== i))} />
      ))}
      {eligiendo ? (
        <div className="elegir-clase">
          <span className="k">{trabajos.length ? 'Otro trabajo para la misma jornada o campaña:' : 'Elige el trabajo:'}</span>
          <div className="clases">
            {CATALOGO_TRABAJOS.map((c) => (
              <button key={c.clase} type="button" style={{ '--c': COLOR_CLASE[c.clase] } as CSSProperties} onClick={() => { setTrabajos([...trabajos, nuevoTrabajo(c.clase)]); setEligiendo(false); }}>
                <strong>{c.nombre}</strong><span>{c.ayuda}</span>
              </button>
            ))}
          </div>
          {trabajos.length > 0 && <button type="button" className="boton chico" onClick={() => setEligiendo(false)}>Cancelar</button>}
        </div>
      ) : (
        <button type="button" className="boton agregar-trabajo" onClick={() => setEligiendo(true)}>+ Agregar otro trabajo</button>
      )}
    </div>
  );
}

// ---------------------------------------------------------------- qué más se ve en la manga

export function VerEnManga({ datos, ver, setVer }: { datos: Datos; ver: VerManga; setVer: (v: VerManga) => void }) {
  const trabajos = useTrabajos(datos);
  const [q, setQ] = useState('');
  const tog = (k: string) => setVer({ ...ver, campos: ver.campos.includes(k) ? ver.campos.filter((x) => x !== k) : [...ver.campos, k] });
  const vis = q.trim() ? trabajos.filter((t) => t.nombre.toLowerCase().includes(q.trim().toLowerCase()) && !ver.trabajos.some((x) => x.clave === t.clave)).slice(0, 12) : [];
  const agregarT = (t: TrabajoElegible) => { setVer({ ...ver, trabajos: [...ver.trabajos, { clave: t.clave, nombre: t.nombre }] }); setQ(''); };
  return (
    <div className="ver-en-manga">
      <span className="muted" style={{ fontSize: 14 }}>La manga ya muestra siempre el chip, los registros, raza, sexo, nacimiento, tropa, estado, categoría, funciones, estado reproductivo, la cría y las alertas. Agrega lo que quieras ver además:</span>
      <span className="k">Datos del animal</span>
      <div className="lotes-elegir">
        {CAMPOS_EXTRA.map((c) => <button key={c.clave} type="button" className={ver.campos.includes(c.clave) ? 'on' : ''} onClick={() => tog(c.clave)}>{c.titulo}</button>)}
      </div>
      <span className="k">Participación en trabajos («trabajado en …: sí / no»)</span>
      <div className="lotes-elegir">
        {ver.trabajos.map((t) => <button key={t.clave} type="button" className="on" onClick={() => setVer({ ...ver, trabajos: ver.trabajos.filter((x) => x.clave !== t.clave) })}>{t.nombre} ×</button>)}
      </div>
      <input type="search" value={q} onChange={(e) => setQ(e.currentTarget.value)} placeholder="Buscar un trabajo de cualquier tipo (ej. aftosa, pesaje, IATF)" aria-label="Buscar un trabajo para ver en la manga" style={{ maxWidth: 480 }} />
      {vis.length > 0 && (
        <div className="lista-trabajos corta">
          {vis.map((t) => <button key={t.clave} type="button" onClick={() => agregarT(t)}><span className="n">{t.nombre}</span><span className="m">{t.modulo}{t.fecha ? ` · ${fmt(t.fecha)}` : ''} · {num(t.trabajados.size)} trabajados</span></button>)}
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------- el formulario: TIPO DE TRABAJO

export interface InicialJornada {
  campana?: Campana | null;
  dia?: DiaPlan | null;
  nombre?: string;
  fecha?: string;
  nota?: string;
}

export type Modo = 'jornada' | 'campana' | 'programado';

/**
 * Crear una jornada (un día) o una campaña (varias fechas) con el mismo formulario (v0.9.8): cuándo y qué se hace,
 * qué animales (tropas, filtros por cada dato en listas desplegables, por participación en trabajos y la tabla con su
 * ▾ por columna), tropas de destino, qué más se ve en la manga, nombre y nota. Un día = jornada (se abre la manga);
 * varias fechas = campaña con su plan.
 */
export function NuevoTrabajo({ datos, crear, cancelar, inicial, campanaCreada, modoInicial = 'jornada' }: {
  datos: Datos; crear: (j: Jornada) => Promise<void>; cancelar: () => void; inicial?: InicialJornada | null; campanaCreada: (id: string) => Promise<void>; modoInicial?: Modo;
}) {
  const [modo, setModo] = useState<Modo>(modoInicial);
  const [campana, setCampana] = useState<Campana | null>(inicial?.campana ?? null);
  const [trabajos, setTrabajos] = useState<TrabajoJornada[]>(() => (inicial?.dia?.trabajos ?? []).map(copiarTrabajo));
  const [dias, setDias] = useState<DiaEditado[]>([]);
  const [tipoC, setTipoC] = useState(TIPOS_CAMPANA[0]);
  const [ver, setVer] = useState<VerManga>(() => inicial?.campana?.plan?.ver ?? { campos: [], trabajos: [] });
  const [fechaTxt, setFechaTxt] = useState(fmt(inicial?.dia?.fecha ?? inicial?.fecha ?? datos.hoy));
  const [lotes, setLotes] = useState<string[]>([]);
  const [filtros, setFiltros] = useState<Filtros>({});
  const [porTrabajos, setPorTrabajos] = useState(false);
  const [elegidos, setElegidos] = useState<Set<string>>(new Set());
  const [modoT, setModoT] = useState<'trabajados' | 'no'>('trabajados');
  const [visibles, setVisibles] = useState<Animal[]>([]);
  const [tropas, setTropas] = useState<string[]>([]);
  const [tropaNueva, setTropaNueva] = useState('');
  const [nombre, setNombre] = useState(inicial?.nombre ?? '');
  const [nota, setNota] = useState(inicial?.nota ?? inicial?.dia?.detalle ?? '');
  const [guardando, setGuardando] = useState(false);
  const [errores, setErrores] = useState<string[]>([]);
  // v0.9.13: protocolo armado con la plantilla (campaña) y el día del protocolo (jornada de un día de una campaña)
  const [protocolo, setProtocolo] = useState<Omit<ProtocoloCampana, 'programa'> | null>(null);
  const [diaProt, setDiaProt] = useState<EtapaDia | null>(inicial?.dia?.prot ?? null);
  const [recordatorios, setRecordatorios] = useState<{ id: string; fecha: string; texto: string; hecho: boolean }[]>([]);
  useEffect(() => { api.recordatorios().then(setRecordatorios).catch(() => undefined); }, []);
  const programados = useMemo(() => trabajosProgramados({ hoy: datos.hoy, campanas: datos.campanas, jornadas: datos.jornadas, recordatorios }), [datos.hoy, datos.campanas, datos.jornadas, recordatorios]);
  const varios = modo === 'campana';
  const fecha = toDate(fechaTxt.trim());
  const activos = useMemo(() => datos.animales.filter((a) => !conBaja(a)), [datos.animales]);
  const lotesHato = useMemo(() => ordenarConteo(activos.reduce((m, a) => { const k = a.lote || 'Sin tropa'; m[k] = (m[k] ?? 0) + 1; return m; }, {} as Record<string, number>)), [activos]);
  const miembros = campana ? datos.miembros.filter((m) => m.campanaId === campana.id) : [];
  // los animales: tropas → por trabajos → filtros por dato → ▾ de la tabla
  const dims = useMemo(() => dimensionesAnimal(datos), [datos.animales, datos.eventos, datos.trabajos, datos.alertas, datos.partos, datos.sanidad, datos.pasadas]);
  const trabajosE = useTrabajos(datos);
  const elegidosT = trabajosE.filter((x) => elegidos.has(x.clave));
  const deLotes = useMemo(() => (lotes.length ? activos.filter((a) => lotes.includes(a.lote || 'Sin tropa')) : activos), [activos, lotes]);
  const porT = useMemo(() => { const ids = new Set(seleccionarPorTrabajos(deLotes.map((a) => a.id), porTrabajos ? elegidosT : [], modoT)); return deLotes.filter((a) => ids.has(a.id)); }, [deLotes, porTrabajos, elegidosT.map((x) => x.clave).join('|'), modoT]);
  const candidatos = useMemo(() => aplicarFiltros(porT, dims, filtros), [porT, dims, filtros]);
  const columnas = useMemo(columnasDatos, []);
  const filtrado = Object.keys(filtros).length > 0 || (porTrabajos && elegidosT.length > 0) || visibles.length !== candidatos.length;

  const diasOrden = [...dias].sort((x, y) => x.fecha.localeCompare(y.fecha));
  const todos = varios ? diasOrden.flatMap((d) => d.trabajos) : trabajos;
  const etiqueta = trabajos.length === 1 ? tipoDeTrabajos(trabajos) : trabajos.map(nombreCorto).join(' + ');
  const sugerido = varios
    ? `${tipoC}${diasOrden.length ? ' · ' + fmt(diasOrden[0].fecha) : ''}`
    : fecha && trabajos.length ? (campana ? `${campana.nombre} · ${nota.trim() || etiqueta} · ${fmt(fecha)}` : nombreJornada(etiqueta, fecha, lotes.filter((l) => l !== 'Sin tropa'))) : '';
  const lotesTodos = [...new Set([...lotesHato.map(([l]) => l), ...tropas])];
  const cambiarModo = (m: Modo) => {
    if (m === 'campana' && !dias.length) {
      setDias([{ fecha: fecha ?? datos.hoy, detalle: nota, trabajos }]);
      // el tipo de campaña según el primer trabajo
      const t0 = trabajos[0];
      const tipo = !t0 ? '' : t0.clase === 'reproductivo' ? (t0.sub === 'diagnostico' ? 'Diagnóstico de preñez' : t0.sub === 'aspiracion' ? 'Aspiración' : t0.sub === 'transferencia' ? 'Protocolo FIV' : 'Protocolo IATF')
        : t0.clase === 'sanitario' ? (t0.sub === 'Desparasitación' ? 'Desparasitación' : 'Vacunación') : t0.clase === 'pesaje' ? 'Pesaje' : t0.clase === 'leche' ? 'Control lechero' : t0.clase === 'dividir' ? 'Aparte de tropas' : 'Otro';
      if (tipo && TIPOS_CAMPANA.includes(tipo)) setTipoC(tipo);
    }
    if (m === 'jornada' && dias.length && !trabajos.length) { setTrabajos(diasOrden[0].trabajos); setFechaTxt(fmt(diasOrden[0].fecha)); }
    setModo(m);
  };

  const usarProgramado = (p: Programado) => {
    const c = p.campanaId ? datos.campanas.find((x) => x.id === p.campanaId) ?? null : null;
    setCampana(c);
    if (p.dia) { setTrabajos(p.dia.trabajos.map(copiarTrabajo)); setNota(p.dia.detalle); }
    setDiaProt(p.dia?.prot ?? null);
    if (c?.plan?.ver) setVer(c.plan.ver);
    if (p.fecha) setFechaTxt(fmt(p.fecha < datos.hoy && p.tipo === 'campana' ? datos.hoy : p.fecha));
    if (p.tipo === 'recordatorio') { setNombre(''); setNota(p.nombre); }
    setModo('jornada');
  };

  const seleccionTxt = () => [
    lotes.length ? `Tropas: ${lotes.join(', ')}` : 'Todos los activos',
    porTrabajos && elegidosT.length ? `${modoT === 'trabajados' ? 'Trabajados' : 'NO trabajados'} en: ${elegidosT.map((x) => x.nombre).join('; ')}` : '',
    ...Object.entries(filtros).map(([k, f]) => { const d = dims.find((x) => x.clave === k); return d ? textoFiltro(d, f, fmt) : ''; }),
    visibles.length !== candidatos.length ? `y en la tabla: ${num(visibles.length)} de ${num(candidatos.length)}` : '',
  ].filter(Boolean).join(' · ');

  const crearTodo = async () => {
    if (varios) {
      const errs: string[] = [];
      if (!diasOrden.length) errs.push('Agrega al menos una fecha.');
      for (const d of diasOrden) for (const e of revisarTrabajos(d.trabajos).filter((x) => x !== 'Elige al menos un trabajo.')) errs.push(`${fmt(d.fecha)}: ${e}`);
      if (!visibles.length) errs.push('No quedó ningún animal: revisa los filtros.');
      setErrores(errs);
      if (errs.length) return;
      const c: Campana = {
        id: nuevoId(), nombre: nombre.trim() || sugerido, tipo: tipoC, desde: diasOrden[0].fecha, hasta: diasOrden.length > 1 ? diasOrden[diasOrden.length - 1].fecha : null,
        nota: nota.trim(), seleccion: seleccionTxt(), tropas, estado: 'abierta', cerradaEn: null,
        plan: {
          dias: diasOrden.map(({ orig: _o, ...d }) => d), ver,
          ...(protocolo && diasOrden.some((d) => d.prot) ? { protocolo: { ...protocolo, programa: nombre.trim() || sugerido } } : {}),
        },
      };
      setGuardando(true);
      try {
        await api.guardarCampana(datosCampanaNueva(c, visibles.map((a) => ({ animalId: a.id, tropaDestino: '', toro: '' })), { cabanaId: datos.info?.cabanaId ?? 'el-reino', dispositivoId: datos.info?.dispositivoId ?? '' }));
        await campanaCreada(c.id);
      } catch (err) {
        setErrores(['No se creó la campaña: ' + api.textoError(err)]);
      } finally {
        setGuardando(false);
      }
      return;
    }
    const errs = revisarTrabajos(trabajos);
    if (!fecha) errs.unshift('Escribe la fecha como dd/mm/aaaa.');
    if (!campana && filtrado && !visibles.length) errs.push('No quedó ningún animal: revisa los filtros.');
    setErrores(errs);
    if (errs.length || !fecha) return;
    // tropas de destino en una jornada suelta = DIVIDIR TROPAS con esas tropas
    let ts = trabajos;
    if (tropas.length) {
      const div = ts.find((x) => x.clase === 'dividir');
      ts = div ? ts.map((x) => (x === div ? { ...x, tropas: [...new Set([...(x.tropas ?? []), ...tropas])] } : x)) : [...ts, { ...nuevoTrabajo('dividir'), tropas }];
    }
    setGuardando(true);
    await crear({
      id: nuevoId(), nombre: nombre.trim() || sugerido, tipo: tipoDeTrabajos(ts), fecha,
      actividades: { ...actividadesDeTrabajos(ts), ver, ...(campana?.plan?.protocolo && diaProt ? { protocolo: { campanaId: campana.id, ...diaProt } } : {}) },
      alcance: campana ? { lotes: [], animales: [] } : filtrado ? { lotes: [], animales: visibles.map((a) => a.id) } : { lotes: lotes.filter((l) => l !== 'Sin tropa'), animales: [] },
      nota: [nota.trim(), !campana && filtrado ? `Animales: ${seleccionTxt()}` : ''].filter(Boolean).join(' · '), estado: 'abierta', cerradaEn: null, campanaId: campana?.id ?? null,
    });
    setGuardando(false);
  };

  return (
    <div className="pagina">
      <div className="panel form-jornada tipo-trabajo" style={{ padding: 18, gap: 14 }}>
        <h2 className="banda-tipo">NUEVA JORNADA O CAMPAÑA</h2>
        <div className="modos">
          <button type="button" className={modo === 'jornada' ? 'on' : ''} onClick={() => cambiarModo('jornada')} aria-pressed={modo === 'jornada'}><strong>Un día</strong><span>Jornada: se abre la manga</span></button>
          <button type="button" className={modo === 'campana' ? 'on' : ''} onClick={() => cambiarModo('campana')} aria-pressed={modo === 'campana'}><strong>Varias fechas</strong><span>Campaña: qué se hace cada día</span></button>
          <button type="button" className={modo === 'programado' ? 'on' : ''} onClick={() => setModo('programado')} aria-pressed={modo === 'programado'}><strong>Trabajo ya programado</strong><span>{programados.length ? `${num(programados.length)} en el calendario` : 'Del calendario de trabajo'}</span></button>
        </div>
        {modo === 'programado' && (
          <div className="programados">
            {!programados.length && <span className="muted">No hay trabajos programados pendientes (días de campañas sin su jornada ni recordatorios del calendario).</span>}
            {programados.map((p) => (
              <button key={p.clave} type="button" onClick={() => usarProgramado(p)}>
                <span className="f">{p.fecha ? fmt(p.fecha) : 'sin fecha'}</span>
                <span className="n">{p.nombre}</span>
                <span className="d">{p.tipo === 'recordatorio' ? 'Recordatorio' : p.tipo === 'campana' ? 'Campaña' : 'Día de campaña'} · {p.detalle}</span>
              </button>
            ))}
          </div>
        )}

        {modo !== 'programado' && (
          <>
            {campana && (
              <div className="aviso ok" style={{ alignItems: 'center' }}>
                <span>Jornada de la campaña «{campana.nombre}»{campana.plan?.protocolo && diaProt ? <>, <strong>{textoEtapa(diaProt)}</strong> del protocolo: la lista son las de ese día</> : <>: la lista son sus {num(miembros.length)} animales (con su tropa de destino y su toro asignado)</>}.</span>
                <button type="button" className="boton chico" onClick={() => setCampana(null)}>Hacerla suelta</button>
              </div>
            )}
            <h2 className="paso">1. {varios ? 'Fechas y qué se hace cada día' : 'Fecha y qué se hace'}</h2>
            {varios ? (
              <>
                <label className="campo" style={{ maxWidth: 320 }}>Tipo de campaña
                  <select value={tipoC} onChange={(e) => setTipoC(e.currentTarget.value)} aria-label="Tipo de campaña">{TIPOS_CAMPANA.map((x) => <option key={x} value={x}>{x}</option>)}</select>
                </label>
                {(tipoC === 'Protocolo IATF' || tipoC === 'Protocolo FIV') && (
                  <ArmarProtocolo key={tipoC} tipo={tipoC === 'Protocolo FIV' ? 'FIV' : 'IATF'} hoy={datos.hoy} armar={(d, p) => { setDias(d); setProtocolo(p); }} />
                )}
                <EditorPlan datos={datos} dias={dias} setDias={setDias} tropas={tropas} />
              </>
            ) : (
              <>
                <label className="campo" style={{ maxWidth: 220 }}>Fecha
                  <input type="text" value={fechaTxt} onChange={(e) => setFechaTxt(e.currentTarget.value)} placeholder="dd/mm/aaaa" aria-label="Fecha" style={{ fontFamily: 'var(--mono)' }} />
                  {!fecha && <span className="suave" style={{ textTransform: 'none', letterSpacing: 0, fontWeight: 400, color: 'var(--rojo)' }}>Escribe la fecha como dd/mm/aaaa.</span>}
                </label>
                <EditorTrabajos datos={datos} trabajos={trabajos} setTrabajos={setTrabajos} tropasCampana={campana?.tropas ?? tropas} />
              </>
            )}

            <h2 className="paso">2. Qué animales</h2>
            {campana ? (
              <span className="muted" style={{ fontSize: 14 }}>Los {num(miembros.length)} animales de la campaña.</span>
            ) : (
              <div className="elegir-animales">
                <span className="k">Tropas (sin elegir = todas)</span>
                <div className="lotes-elegir">
                  {lotesHato.map(([l, n]) => <button key={l} type="button" className={lotes.includes(l) ? 'on' : ''} onClick={() => setLotes((x) => (x.includes(l) ? x.filter((y) => y !== l) : [...x, l]))}>{l} ({num(n)})</button>)}
                </div>
                <span className="k">Filtrar por cualquier dato (cada uno es una lista desplegable)</span>
                <FiltrosDatos filas={porT} dims={dims} filtros={filtros} setFiltros={setFiltros} grupos={GRUPOS_FILTRO} />
                <label className="fd-check"><input type="checkbox" checked={porTrabajos} onChange={() => setPorTrabajos(!porTrabajos)} /> Filtrar también por participación en trabajos (trabajados o NO trabajados en una jornada, un protocolo, una vacuna…)</label>
                {porTrabajos && <ElegirTrabajos trabajos={trabajosE} elegidos={elegidos} setElegidos={setElegidos} modo={modoT} setModo={setModoT} />}
                <span className="k">La lista: {num(visibles.length)} animales {visibles.length !== candidatos.length ? `(de ${num(candidatos.length)}; quitaste algunos con ▾ en la tabla)` : ''}</span>
                <TablaDatos filas={candidatos} clave={(a) => a.id} columnas={columnas} alto="360px" alFiltrar={setVisibles} />
                <span className="suave">{filtrado ? 'La jornada queda con exactamente estos animales.' : lotes.length ? 'La jornada queda con las tropas elegidas (si alguien cambia de tropa, entra o sale de la lista).' : 'Sin filtros: todos los activos.'} Un animal que no está en la lista se puede trabajar igual: queda marcado «fuera de lista».</span>
              </div>
            )}

            {!campana && (
              <>
                <h2 className="paso">3. Tropas de destino (opcional)</h2>
                <span className="muted" style={{ fontSize: 14 }}>Si se van a separar, elige las tropas existentes o crea nuevas: en la manga aparecen como botones «Va a…»{varios ? ' y en la campaña se asignan por filtros' : ''}.</span>
                <div className="lotes-elegir">
                  {lotesTodos.map((l) => <button key={l} type="button" className={tropas.includes(l) ? 'on' : ''} onClick={() => setTropas((x) => (x.includes(l) ? x.filter((y) => y !== l) : [...x, l]))}>{l}{!lotesHato.some(([x]) => x === l) ? ' (nueva)' : ''}</button>)}
                </div>
                <div className="fila" style={{ gap: 8 }}>
                  <input type="text" value={tropaNueva} onChange={(e) => setTropaNueva(e.currentTarget.value.toUpperCase())} placeholder="Nombre de una tropa nueva" aria-label="Tropa nueva" style={{ maxWidth: 320 }}
                    onKeyDown={(e) => { if (e.key === 'Enter' && tropaNueva.trim()) { setTropas((x) => [...new Set([...x, tropaNueva.trim()])]); setTropaNueva(''); } }} />
                  <button className="boton chico" type="button" disabled={!tropaNueva.trim()} onClick={() => { setTropas((x) => [...new Set([...x, tropaNueva.trim()])]); setTropaNueva(''); }}>Agregar tropa</button>
                </div>
              </>
            )}

            <h2 className="paso">{campana ? '2' : '4'}. Qué más se ve en la manga</h2>
            <VerEnManga datos={datos} ver={ver} setVer={setVer} />

            <h2 className="paso">{campana ? '3' : '5'}. Nombre y nota</h2>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: 12 }}>
              <label className="campo" style={{ gridColumn: '1 / -1' }}>Nombre
                <input type="text" value={nombre} onChange={(e) => setNombre(e.currentTarget.value)} placeholder={sugerido || 'Día 0 L.A. VACIAS · 20/10/2026'} aria-label="Nombre" style={{ maxWidth: 'none' }} />
              </label>
              <label className="campo" style={{ gridColumn: '1 / -1' }}>Nota
                <input type="text" value={nota} onChange={(e) => setNota(e.currentTarget.value)} placeholder="Opcional" aria-label="Nota" style={{ maxWidth: 'none' }} />
              </label>
            </div>

            {errores.length > 0 && <div className="aviso error" onClick={() => setErrores([])}><span>{errores.join(' ')}</span></div>}
            <div className="fila crear-fijo" style={{ gap: 8, alignItems: 'center' }}>
              <button type="button" className="boton oscuro" style={{ height: 46, fontSize: 16 }} disabled={guardando || (!varios && (!trabajos.length || !fecha)) || (varios && !dias.length)} onClick={() => void crearTodo()}>
                {guardando ? 'Creando…' : varios ? `Crear la campaña (${num(dias.length)} ${dias.length === 1 ? 'fecha' : 'fechas'}, ${num(visibles.length)} animales)` : `Crear y abrir la manga${campana ? '' : ` (${num(filtrado ? visibles.length : candidatos.length)} animales)`}`}
              </button>
              <button type="button" className="boton" onClick={cancelar} disabled={guardando}>Cancelar</button>
              <span className="muted" style={{ fontSize: 14 }}>{sugerido ? `Se llamará «${nombre.trim() || sugerido}»: ` : ''}{todos.length ? [...new Set(todos.map(nombreTrabajo))].join(', ') + ' y asistencia.' : 'elige al menos un trabajo.'}</span>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- el plan de una campaña (fechas y qué se hace)

/** `bloqueo` (al editar un plan ya creado): por qué no se puede quitar un día (su jornada ya tiene animales pasados). */
export function EditorPlan({ datos, dias, setDias, tropas, bloqueo }: { datos: Datos; dias: DiaEditado[]; setDias: (d: DiaEditado[]) => void; tropas: string[]; bloqueo?: (d: DiaEditado) => string | null }) {
  const [txt, setTxt] = useState<string[]>(() => dias.map((d) => fmt(d.fecha)));
  useEffect(() => { if (txt.length !== dias.length) setTxt(dias.map((d) => fmt(d.fecha))); }, [dias.length]);
  const cambiar = (i: number, d: Partial<DiaPlan>) => setDias(dias.map((x, k) => (k === i ? { ...x, ...d } : x)));
  return (
    <div className="editor-plan">
      {dias.map((d, i) => (
        <div key={i} className="dia-plan">
          <div className="cab-dia">
            <span className="n">Día {i + 1}</span>
            <label className="campo">Fecha
              <input type="text" aria-label={`Fecha del día ${i + 1}`} value={txt[i] ?? ''} placeholder="dd/mm/aaaa" style={{ fontFamily: 'var(--mono)', maxWidth: 150 }}
                onChange={(e) => { const v = e.currentTarget.value; setTxt(txt.map((x, k) => (k === i ? v : x))); const f = toDate(v.trim()); if (f) cambiar(i, { fecha: f }); }} />
            </label>
            <label className="campo" style={{ flex: 1 }}>Qué se hace ese día
              <input type="text" aria-label={`Detalle del día ${i + 1}`} value={d.detalle} placeholder="ej. Implante y benzoato · Día 8 · Inseminación" style={{ maxWidth: 'none' }} onChange={(e) => cambiar(i, { detalle: e.currentTarget.value })} />
            </label>
            {i > 0 && <button type="button" className="boton chico" onClick={() => cambiar(i, { trabajos: dias[i - 1].trabajos.map(copiarTrabajo) })}>Copiar los trabajos del día anterior</button>}
            {(() => { const b = bloqueo?.(d) ?? null; return <button type="button" className="boton chico" disabled={!!b} title={b ?? undefined} onClick={() => { setDias(dias.filter((_, k) => k !== i)); setTxt(txt.filter((_, k) => k !== i)); }}>Quitar el día</button>; })()}
          </div>
          <EditorTrabajos datos={datos} trabajos={d.trabajos} setTrabajos={(ts) => cambiar(i, { trabajos: ts })} tropasCampana={tropas} />
        </div>
      ))}
      <button type="button" className="boton" onClick={() => {
        const u = dias[dias.length - 1];
        const f = u ? sumarDias(u.fecha, 1) : datos.hoy;
        setDias([...dias, { fecha: f, detalle: '', trabajos: [] }]);
        setTxt([...txt, fmt(f)]);
      }}>+ Agregar otra fecha</button>
    </div>
  );
}
