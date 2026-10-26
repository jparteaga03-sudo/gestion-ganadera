// PLANES DE PESAJE (v0.9): un grupo que se pesa (y se le toma la condición corporal) cada tantos días, p. ej. «mis
// destetes cada 15 días». El grupo se elige como en CAMPAÑAS: por trabajos (trabajados o NO trabajados en lo que elijas)
// y por datos (cada columna con su filtro tipo Excel). El calendario y el inicio avisan cuando toca. El tablero muestra la
// evolución del grupo: por fecha de pesaje los pesados, el peso y la CC promedio, la ganancia o pérdida contra la fecha
// anterior y contra el inicio (sobre los mismos animales) y la ganancia diaria; el gráfico; cada animal con su primer y
// último peso; la mortalidad del grupo desde el inicio de la etapa y los animales enfermos. El pesaje del plan se puede
// anotar aquí mismo (peso y CC de cada animal) o en la manga, como siempre.
import { useMemo, useState } from 'react';
import type { AnimalCampos } from '../../../packages/reglas/src/campos.ts';
import { CAMPOS_ANIMAL } from '../../../packages/reglas/src/campos.ts';
import { seleccionarPorTrabajos } from '../../../packages/reglas/src/campanas.ts';
import type { PlanPesaje } from '../../../packages/reglas/src/planes.ts';
import { evolucionPlan, fechasQueVienen, porAnimalPlan, saludPlan } from '../../../packages/reglas/src/planes.ts';
import { fmt, frases, toDate } from '../../../packages/reglas/src/texto.ts';
import type { Datos } from '../../App.tsx';
import * as api from '../../datos/api.ts';
import { ahoraLocal, nuevoId } from '../../datos/convertir.ts';
import { conBaja } from '../../datos/identidad.ts';
import type { Animal } from '../../datos/tipos.ts';
import { num, ordenarConteo } from '../../util.ts';
import { GraficoLinea } from '../../componentes/Graficos.tsx';
import TablaDatos from '../../componentes/TablaDatos.tsx';
import type { ColumnaTabla } from '../../componentes/TablaDatos.tsx';
import { ChipAnimal, textoAnimal } from '../Identidad.tsx';
import { ElegirTrabajos, useTrabajos } from '../jornada/Campanas.tsx';
import { gananciaTxt } from './comun.tsx';
import type { PlanConEstado } from './planesComun.ts';
import { estadosPlanes } from './planesComun.ts';

const equipoDe = (datos: Datos) => ({ cabanaId: datos.info?.cabanaId ?? 'el-reino', dispositivoId: datos.info?.dispositivoId ?? '' });
const kg = (x: number | null | undefined, d = 1) => (x === null || x === undefined ? '—' : `${num(x, d).replace(/,0+$/, '')} kg`);
const conSigno = (x: number | null | undefined, d = 1, u = ' kg') => (x === null || x === undefined ? '—' : `${x > 0 ? '+' : ''}${num(x, d)}${u}`);
const pct = (x: number) => `${num(x * 100, 1).replace(',0', '')} %`;
const queRegistra = (p: Pick<PlanPesaje, 'peso' | 'cc'>) => (p.peso && p.cc ? 'peso y condición corporal' : p.cc ? 'condición corporal' : 'peso');
const claseNivel = (n: string) => (n === 'atrasado' ? 'resultado mal' : n === 'hoy' || n === 'pronto' ? 'resultado falta' : '');

/** Columnas de datos del animal (todas las de la planilla), cada una con su filtro tipo Excel. */
const columnasDatos = (): ColumnaTabla<Animal>[] => [
  { titulo: 'Animal', valor: (a) => textoAnimal(a), celda: (a) => <ChipAnimal a={a} /> },
  ...CAMPOS_ANIMAL.filter((d) => d.clave !== 'eid').map((d) => ({ titulo: d.titulo, valor: (a: Animal) => d.texto(a as unknown as AnimalCampos) })),
];

export function PestanaPlanes({ datos, recargar, abrirInicial }: { datos: Datos; recargar: () => Promise<void>; abrirInicial?: string | null }) {
  const [vista, setVista] = useState<string>(abrirInicial && datos.planes.some((p) => p.id === abrirInicial) ? abrirInicial : '');
  const [msg, setMsg] = useState('');
  const lista = useMemo(() => estadosPlanes(datos), [datos.planes, datos.trabajos, datos.hoy]);
  if (vista === 'nuevo') {
    return <NuevoPlan datos={datos} cancelar={() => setVista('')} creado={async (id, n) => { await recargar(); setMsg(`Plan creado con ${num(n)} animales.`); setVista(id); }} />;
  }
  const abierto = lista.find((x) => x.plan.id === vista);
  if (abierto) return <TableroPlan datos={datos} x={abierto} recargar={recargar} volver={() => setVista('')} msgInicial={msg} />;
  const tocan = lista.filter((x) => x.estado.nivel === 'atrasado' || x.estado.nivel === 'hoy');
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div className="tarjeta" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div className="fila" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
            <h2>Planes de pesaje</h2>
            <span className="muted">Un grupo que se pesa cada tantos días (p. ej. tus destetes cada 15 días): la app te avisa cuando toca y muestra cómo mejora el grupo.</span>
          </div>
          <button className="boton primario" onClick={() => setVista('nuevo')}>+ Nuevo plan de pesaje</button>
        </div>
        {tocan.map((x) => (
          <div key={x.plan.id} className={'aviso ' + (x.estado.nivel === 'atrasado' ? 'error' : 'atencion')}>
            <span><strong>Toca pesar «{x.plan.nombre}»</strong> · {x.estado.texto} · {num(x.plan.animales.length)} animales.</span>
            <div><button className="boton chico" onClick={() => setVista(x.plan.id)}>Abrir el plan</button></div>
          </div>
        ))}
        {!lista.length && <p className="muted" style={{ margin: 0 }}>Todavía no hay planes. Crea uno: elige el grupo con filtros por datos y por trabajos, cada cuántos días y qué se registra.</p>}
        {lista.length > 0 && (
          <TablaDatos sinCuenta alto="420px" filas={lista} clave={(x) => x.plan.id} alFila={(x) => setVista(x.plan.id)} columnas={[
            { titulo: 'Plan', valor: (x) => x.plan.nombre, celda: (x) => <strong>{x.plan.nombre}</strong> },
            { titulo: 'Animales', num: true, valor: (x) => x.plan.animales.length },
            { titulo: 'Cada', num: true, valor: (x) => x.plan.frecuencia, celda: (x) => `${num(x.plan.frecuencia)} días` },
            { titulo: 'Registra', valor: (x) => queRegistra(x.plan) },
            { titulo: 'Desde', valor: (x) => x.plan.desde, celda: (x) => fmt(x.plan.desde) + (x.plan.hasta ? ` al ${fmt(x.plan.hasta)}` : '') },
            { titulo: 'Pesajes hechos', num: true, valor: (x) => x.sesiones.length },
            { titulo: 'Último', valor: (x) => x.estado.ultima, celda: (x) => (x.estado.ultima ? fmt(x.estado.ultima) : '—') },
            { titulo: 'Próximo pesaje', valor: (x) => x.estado.texto, clase: (x) => claseNivel(x.estado.nivel) },
          ]} />
        )}
      </div>
    </div>
  );
}

/** Plan nuevo: qué es, cada cuánto, qué se registra y su grupo (por trabajos y por datos). */
function NuevoPlan({ datos, creado, cancelar }: { datos: Datos; creado: (id: string, n: number) => Promise<void>; cancelar: () => void }) {
  const activos = useMemo(() => datos.animales.filter((a) => !conBaja(a)), [datos.animales]);
  const categorias = useMemo(() => ordenarConteo(activos.reduce((m, a) => { const k = a.categoria || 'Sin categoría'; m[k] = (m[k] ?? 0) + 1; return m; }, {} as Record<string, number>)), [activos]);
  const [nombre, setNombre] = useState('');
  const [frecuencia, setFrecuencia] = useState('15');
  const [desdeTxt, setDesdeTxt] = useState(fmt(datos.hoy));
  const [hastaTxt, setHastaTxt] = useState('');
  const [peso, setPeso] = useState(true);
  const [cc, setCc] = useState(true);
  const [nota, setNota] = useState('');
  const [categoria, setCategoria] = useState('');
  const [elegidos, setElegidos] = useState<Set<string>>(new Set());
  const [modo, setModo] = useState<'trabajados' | 'no'>('trabajados');
  const [visibles, setVisibles] = useState<Animal[]>([]);
  const [error, setError] = useState('');
  const [guardando, setGuardando] = useState(false);
  const trabajos = useTrabajos(datos);
  const elegidosT = trabajos.filter((t) => elegidos.has(t.clave));
  const candidatos = useMemo(() => {
    const base = categoria ? activos.filter((a) => (a.categoria || 'Sin categoría') === categoria) : activos;
    const ids = new Set(seleccionarPorTrabajos(base.map((a) => a.id), elegidosT, modo));
    return base.filter((a) => ids.has(a.id));
  }, [activos, categoria, elegidosT.map((t) => t.clave).join('|'), modo]);
  const columnas = useMemo(columnasDatos, []);
  const f = Number(frecuencia);
  const sugerido = `${categoria || 'Grupo'} · ${queRegistra({ peso, cc })} cada ${Number.isFinite(f) && f > 0 ? f : '…'} días`;

  const crear = async () => {
    const desde = toDate(desdeTxt.trim());
    const hasta = hastaTxt.trim() ? toDate(hastaTxt.trim()) : null;
    if (!Number.isInteger(f) || f < 1 || f > 365) { setError('Escribe cada cuántos días se pesa (de 1 a 365).'); return; }
    if (!desde) { setError('Escribe el inicio de la etapa como dd/mm/aaaa.'); return; }
    if (hastaTxt.trim() && (!hasta || hasta < desde)) { setError('El fin de la etapa debe ser dd/mm/aaaa y después del inicio (o déjalo vacío).'); return; }
    if (!peso && !cc) { setError('Elige qué se registra: peso, condición corporal o los dos.'); return; }
    if (!visibles.length) { setError('El plan no tiene animales: revisa los filtros.'); return; }
    const sel = [
      categoria ? `Categoría ${categoria}` : '',
      elegidosT.length ? `${modo === 'trabajados' ? 'Trabajados' : 'NO trabajados'} en: ${elegidosT.map((t) => t.nombre).join('; ')}` : '',
      visibles.length < candidatos.length ? `filtrados por datos: ${num(visibles.length)} de ${num(candidatos.length)}` : '',
    ].filter(Boolean).join(' · ') || 'Todos los activos';
    const p: PlanPesaje = { id: nuevoId(), nombre: nombre.trim() || sugerido, frecuencia: f, desde, hasta, peso, cc, nota: nota.trim(), seleccion: sel, estado: 'activo', animales: visibles.map((a) => a.id) };
    setGuardando(true);
    try {
      const r = await api.guardarPlanPesaje({ nuevo: p, equipo: equipoDe(datos) });
      await creado(p.id, r.animales);
    } catch (err) {
      setError('No se creó el plan: ' + api.textoError(err));
    } finally {
      setGuardando(false);
    }
  };

  return (
    <div className="panel form-jornada" style={{ padding: 18, gap: 14 }}>
      <h2 style={{ fontSize: 22 }}>1. Qué plan es</h2>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))', gap: 12 }}>
        <label className="campo" style={{ gridColumn: 'span 2' }}>Nombre
          <input type="text" value={nombre} onChange={(e) => setNombre(e.currentTarget.value)} placeholder={sugerido} aria-label="Nombre del plan" style={{ maxWidth: 'none' }} />
        </label>
        <label className="campo">Cada cuántos días
          <input type="text" inputMode="numeric" value={frecuencia} onChange={(e) => setFrecuencia(e.currentTarget.value.replace(/\D/g, ''))} aria-label="Cada cuántos días" style={{ fontFamily: 'var(--mono)' }} />
        </label>
        <label className="campo">Inicio de la etapa
          <input type="text" value={desdeTxt} onChange={(e) => setDesdeTxt(e.currentTarget.value)} placeholder="dd/mm/aaaa" aria-label="Inicio de la etapa" style={{ fontFamily: 'var(--mono)' }} />
        </label>
        <label className="campo">Fin (opcional)
          <input type="text" value={hastaTxt} onChange={(e) => setHastaTxt(e.currentTarget.value)} placeholder="dd/mm/aaaa" aria-label="Fin de la etapa" style={{ fontFamily: 'var(--mono)' }} />
        </label>
      </div>
      <div className="fila" style={{ gap: 14, alignItems: 'center' }}>
        <span className="lotes-elegir">{[7, 15, 21, 30].map((n) => <button key={n} type="button" className={f === n ? 'on' : ''} onClick={() => setFrecuencia(String(n))}>Cada {n} días</button>)}</span>
        <label className="fila" style={{ gap: 6, alignItems: 'center' }}><input type="checkbox" checked={peso} onChange={(e) => setPeso(e.currentTarget.checked)} /> Registrar el peso</label>
        <label className="fila" style={{ gap: 6, alignItems: 'center' }}><input type="checkbox" checked={cc} onChange={(e) => setCc(e.currentTarget.checked)} /> Registrar la condición corporal</label>
      </div>
      <label className="campo">Nota
        <input type="text" value={nota} onChange={(e) => setNota(e.currentTarget.value)} placeholder="opcional (p. ej. etapa de recría con suplemento)" aria-label="Nota del plan" style={{ maxWidth: 'none' }} />
      </label>

      <h2 style={{ fontSize: 22 }}>2. Qué animales: por categoría y por trabajos</h2>
      <label className="campo-selector fila-corta" style={{ maxWidth: 360 }}>
        <span>Categoría</span>
        <select value={categoria} onChange={(e) => setCategoria(e.currentTarget.value)} aria-label="Categoría del grupo">
          <option value="">Todas las categorías</option>
          {categorias.map(([k, n]) => <option key={k} value={k}>{k} ({num(n)})</option>)}
        </select>
      </label>
      <ElegirTrabajos trabajos={trabajos} elegidos={elegidos} setElegidos={setElegidos} modo={modo} setModo={setModo} />

      <h2 style={{ fontSize: 22 }}>3. Qué animales: por datos</h2>
      <span className="muted" style={{ fontSize: 14 }}>
        {num(candidatos.length)} animales activos{categoria ? ` de la categoría ${categoria}` : ''}{elegidosT.length ? (modo === 'trabajados' ? ', trabajados en lo elegido' : ', NO trabajados en lo elegido') : ''}.
        {' '}Usa ▾ en cada columna para dejar solo los que quieras (tropa, sexo, raza…). El plan se crea con los que quedan en la lista.
      </span>
      <TablaDatos filas={candidatos} clave={(a) => a.id} columnas={columnas} alto="380px" alFiltrar={setVisibles} />

      {error && <div className="aviso error" role="alert" onClick={() => setError('')}><span>{error}</span></div>}
      <div className="fila" style={{ gap: 8, alignItems: 'center' }}>
        <button className="boton oscuro" style={{ height: 46, fontSize: 16 }} disabled={guardando || !visibles.length} onClick={() => void crear()}>
          {guardando ? 'Creando…' : `Crear el plan con ${num(visibles.length)} animales`}
        </button>
        <button className="boton" onClick={cancelar} disabled={guardando}>Cancelar</button>
      </div>
    </div>
  );
}

/** Tablero del plan: cuándo toca, evolución del grupo, cada animal, mortalidad y enfermos; anotar el pesaje. */
function TableroPlan({ datos, x, recargar, volver, msgInicial }: { datos: Datos; x: PlanConEstado; recargar: () => Promise<void>; volver: () => void; msgInicial: string }) {
  const { plan, sesiones, estado } = x;
  const [desdeTxt, setDesdeTxt] = useState('');
  const [hastaTxt, setHastaTxt] = useState('');
  const [anotar, setAnotar] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(msgInicial ? { ok: true, t: msgInicial } : null);
  const porId = useMemo(() => new Map(datos.animales.map((a) => [a.id, a])), [datos.animales]);
  const desde = desdeTxt.trim() ? toDate(desdeTxt.trim()) : null;
  const hasta = hastaTxt.trim() ? toDate(hastaTxt.trim()) : null;
  const filtroMal = (desdeTxt.trim() && !desde) || (hastaTxt.trim() && !hasta);
  const ev = useMemo(() => evolucionPlan(sesiones, desde, hasta), [sesiones, desde, hasta]);
  const filas = useMemo(() => porAnimalPlan(plan.animales, sesiones, desde, hasta), [plan.animales, sesiones, desde, hasta]);
  const salud = useMemo(() => saludPlan(plan, datos.animales, datos.sanidad, datos.hoy), [plan, datos.animales, datos.sanidad, datos.hoy]);
  const vienen = fechasQueVienen(plan, estado, '9999-12-31', datos.hoy, 3);
  const activos = plan.animales.filter((id) => !conBaja(porId.get(id))).length;
  const ult = ev[ev.length - 1];
  const muertos = new Set(salud.muertos);
  const enfermos = new Set(salud.enfermos);

  const cambiar = async (cambio: Partial<PlanPesaje>, ok: string) => {
    try { await api.guardarPlanPesaje({ cambio: { id: plan.id, ...cambio } }); await recargar(); setMsg({ ok: true, t: ok }); } catch (err) { setMsg({ ok: false, t: 'No se guardó: ' + api.textoError(err) }); }
  };
  const Tile = ({ et, v, d, rojo }: { et: string; v: string; d: string; rojo?: boolean }) => (
    <div className={'tarjeta dato' + (rojo ? ' rojo' : '')}><span className="etiqueta">{et}</span><span className="valor">{v}</span><span className="detalle">{frases(d)}</span></div>
  );
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div className="tarjeta" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div className="fila" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
            <button className="boton chico" onClick={volver} style={{ alignSelf: 'flex-start' }}>‹ Planes de pesaje</button>
            <h2>{plan.nombre}</h2>
            <span className="muted">
              {num(plan.animales.length)} animales · Cada {num(plan.frecuencia)} días · {queRegistra(plan)} · Desde el {fmt(plan.desde)}{plan.hasta ? ` hasta el ${fmt(plan.hasta)}` : ''}{plan.estado === 'terminado' ? ' · Etapa terminada' : ''}
            </span>
            {plan.seleccion && <span className="suave">Cómo se eligió: {plan.seleccion}</span>}
          </div>
          <div className="fila" style={{ gap: 8 }}>
            {plan.estado === 'activo' && <button className="boton primario" onClick={() => setAnotar((v) => !v)}>{anotar ? 'Cerrar el pesaje' : 'Anotar el pesaje de hoy'}</button>}
            {plan.estado === 'activo'
              ? <button className="boton chico" onClick={() => void cambiar({ estado: 'terminado' }, 'Etapa terminada: el plan ya no avisa.')}>Terminar la etapa</button>
              : <button className="boton chico" onClick={() => void cambiar({ estado: 'activo' }, 'El plan vuelve a avisar cuando toca.')}>Reabrir la etapa</button>}
          </div>
        </div>
        {plan.estado === 'activo' && estado.nivel !== 'terminado' && (
          <div className={'aviso ' + (estado.nivel === 'atrasado' ? 'error' : estado.nivel === 'hoy' || estado.nivel === 'pronto' ? 'atencion' : 'info')}>
            <span><strong>Próximo pesaje: {estado.texto}.</strong> {vienen.length > 1 ? `Después: ${vienen.slice(1).map(fmt).join(', ')}.` : ''} Se pesa aquí («Anotar el pesaje de hoy») o en la manga, como siempre.</span>
          </div>
        )}
        {msg && <div className={'aviso ' + (msg.ok ? 'ok' : 'error')} onClick={() => setMsg(null)}><span>{msg.t}</span></div>}
      </div>

      {anotar && <AnotarPesaje datos={datos} plan={plan} listo={async (n, f) => { await recargar(); setAnotar(false); setMsg({ ok: true, t: `Pesaje del ${fmt(f)} guardado: ${num(n)} datos.` }); }} />}

      <div className="tarjeta selector-trabajo">
        <label className="campo-selector fila-corta"><span>Desde</span><input type="text" value={desdeTxt} onChange={(e) => setDesdeTxt(e.currentTarget.value)} placeholder="dd/mm/aaaa" aria-label="Filtrar desde" style={{ height: 36, fontFamily: 'var(--mono)' }} /></label>
        <label className="campo-selector fila-corta"><span>Hasta</span><input type="text" value={hastaTxt} onChange={(e) => setHastaTxt(e.currentTarget.value)} placeholder="dd/mm/aaaa" aria-label="Filtrar hasta" style={{ height: 36, fontFamily: 'var(--mono)' }} /></label>
        {(desdeTxt || hastaTxt) && <button className="boton chico" onClick={() => { setDesdeTxt(''); setHastaTxt(''); }}>Todas las fechas</button>}
        <span className="suave" style={{ alignSelf: 'center' }}>{filtroMal ? 'Escribe las fechas como dd/mm/aaaa.' : `${num(ev.length)} ${ev.length === 1 ? 'pesaje' : 'pesajes'} del grupo${desde || hasta ? ' en el período' : ''}; el «inicio» es el primero del período.`}</span>
      </div>

      <div className="rejilla" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(185px, 1fr))', gap: 12 }}>
        <Tile et="Animales del grupo" v={num(activos)} d={`siguen en el hato, de ${num(plan.animales.length)} al empezar`} />
        <Tile et="Peso promedio" v={ult?.promedioPeso != null ? kg(ult.promedioPeso) : '—'} d={ult ? `${fmt(ult.fecha)} · ${num(ult.pesados)} pesados${ult.promedioCc != null ? ` · CC ${num(ult.promedioCc, 1)}` : ''}` : 'todavía sin pesajes del grupo'} />
        <Tile et="Desde el inicio" v={ult?.vsInicio ? conSigno(ult.vsInicio.kg) : '—'} d={ult?.vsInicio ? `${gananciaTxt(ult.vsInicio.gdp)} · ${num(ult.vsInicio.animales)} animales · ${num(ult.vsInicio.dias)} días` : 'hace falta un segundo pesaje'} rojo={!!ult?.vsInicio && ult.vsInicio.kg < 0} />
        <Tile et="Contra el pesaje anterior" v={ult?.vsAnterior ? conSigno(ult.vsAnterior.kg) : '—'} d={ult?.vsAnterior ? `${gananciaTxt(ult.vsAnterior.gdp)} · ${num(ult.vsAnterior.animales)} animales · ${num(ult.vsAnterior.dias)} días` : '—'} rojo={!!ult?.vsAnterior && ult.vsAnterior.kg < 0} />
        <Tile et="Mortalidad de la etapa" v={pct(salud.mortalidad)} d={`${num(salud.muertos.length)} ${salud.muertos.length === 1 ? 'muerto' : 'muertos'} de ${num(salud.grupo)} desde el ${fmt(plan.desde)}${salud.otrasBajas.length ? ` · ${num(salud.otrasBajas.length)} vendidos o descartados (no cuentan)` : ''}`} rojo={salud.muertos.length > 0} />
        <Tile et="Enfermos en la etapa" v={pct(salud.pctEnfermos)} d={`${num(salud.enfermos.length)} de ${num(salud.grupo)} animales · ${num(salud.tratamientos)} tratamientos · ${num(salud.positivos)} pruebas positivas (SANIDAD)${salud.porProducto.length ? ' · Más: ' + salud.porProducto.slice(0, 2).map(([k, n]) => `${k} (${num(n)})`).join(', ') : ''}`} rojo={salud.enfermos.length > 0} />
      </div>

      <div className="fila" style={{ alignItems: 'stretch' }}>
        {plan.peso && (
          <div className="tarjeta" style={{ flex: '1 1 380px' }}>
            <GraficoLinea titulo="Peso promedio del grupo en cada pesaje (kg)" unidad="kg" alto={190}
              puntos={ev.filter((p) => p.promedioPeso !== null).map((p) => ({ fecha: p.fecha, valor: p.promedioPeso!, detalle: `${fmt(p.fecha)}: ${kg(p.promedioPeso)} de promedio en ${num(p.pesados)} animales${p.vsAnterior ? ` · ${conSigno(p.vsAnterior.kg)} (${gananciaTxt(p.vsAnterior.gdp)})` : ''}` }))} />
          </div>
        )}
        {plan.cc && (
          <div className="tarjeta" style={{ flex: '1 1 380px' }}>
            <GraficoLinea titulo="Condición corporal promedio" unidad="" alto={190} color="#8A5A12"
              puntos={ev.filter((p) => p.promedioCc !== null).map((p) => ({ fecha: p.fecha, valor: p.promedioCc!, detalle: `${fmt(p.fecha)}: CC ${num(p.promedioCc ?? 0, 2)} en ${num(p.conCc)} animales` }))} />
          </div>
        )}
      </div>

      <div className="tarjeta" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <h2>Evolución del grupo</h2>
        {!ev.length && <p className="muted" style={{ margin: 0 }}>Todavía no hay pesajes del grupo{desde || hasta ? ' en el período' : ` desde el ${fmt(plan.desde)}`}. Cuenta un día en que se pesó o se tomó la CC a parte del grupo (días seguidos cuentan como un solo pesaje).</p>}
        {ev.length > 0 && (
          <TablaDatos sinCuenta alto="360px" filas={[...ev].reverse()} clave={(p) => p.fecha} columnas={[
            { titulo: 'Fecha', valor: (p) => p.fecha, celda: (p) => <strong>{fmt(p.fecha)}{p.hasta !== p.fecha ? ` al ${fmt(p.hasta)}` : ''}</strong> },
            { titulo: 'Pesados', num: true, valor: (p) => p.pesados },
            ...(plan.peso ? [
              { titulo: 'Peso promedio', num: true, valor: (p: typeof ev[number]) => p.promedioPeso, celda: (p: typeof ev[number]) => kg(p.promedioPeso) },
              { titulo: 'Contra el anterior', num: true, valor: (p: typeof ev[number]) => p.vsAnterior?.kg ?? null, celda: (p: typeof ev[number]) => (p.vsAnterior ? <>{conSigno(p.vsAnterior.kg)} <span className="suave">({num(p.vsAnterior.animales)} · {num(p.vsAnterior.dias)} días)</span></> : '—'), clase: (p: typeof ev[number]) => (p.vsAnterior && p.vsAnterior.kg < 0 ? 'resultado mal' : '') },
              { titulo: 'Ganancia diaria', num: true, valor: (p: typeof ev[number]) => p.vsAnterior?.gdp ?? null, celda: (p: typeof ev[number]) => (p.vsAnterior ? gananciaTxt(p.vsAnterior.gdp) : '—'), clase: (p: typeof ev[number]) => (p.vsAnterior?.gdp != null && p.vsAnterior.gdp < 0 ? 'resultado mal' : '') },
              { titulo: 'Desde el inicio', num: true, valor: (p: typeof ev[number]) => p.vsInicio?.kg ?? null, celda: (p: typeof ev[number]) => (p.vsInicio ? <>{conSigno(p.vsInicio.kg)} <span className="suave">({gananciaTxt(p.vsInicio.gdp)})</span></> : '—'), clase: (p: typeof ev[number]) => (p.vsInicio && p.vsInicio.kg < 0 ? 'resultado mal' : '') },
            ] : []),
            ...(plan.cc ? [
              { titulo: 'CC promedio', num: true, valor: (p: typeof ev[number]) => p.promedioCc, celda: (p: typeof ev[number]) => (p.promedioCc === null ? '—' : `${num(p.promedioCc, 2)} (${num(p.conCc)})`) },
              { titulo: 'CC contra el anterior', num: true, valor: (p: typeof ev[number]) => p.ccVsAnterior, celda: (p: typeof ev[number]) => conSigno(p.ccVsAnterior, 2, ''), clase: (p: typeof ev[number]) => (p.ccVsAnterior !== null && p.ccVsAnterior < 0 ? 'resultado mal' : '') },
            ] : []),
          ]} />
        )}
        <span className="suave">Las ganancias se calculan sobre los mismos animales pesados en las dos fechas (no se mezcla el promedio de animales distintos).</span>
      </div>

      <div className="tarjeta" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <h2>Cada animal del grupo</h2>
        <TablaDatos filas={filas} clave={(r) => r.animalId} alto="460px" animal={(r) => porId.get(r.animalId)} filaClase={(r) => (conBaja(porId.get(r.animalId)) ? 'plan-baja' : '')} columnas={[
          { titulo: 'Animal', valor: (r) => { const a = porId.get(r.animalId); return a ? textoAnimal(a) : ''; }, celda: (r) => { const a = porId.get(r.animalId); return a ? <ChipAnimal a={a} /> : <span className="suave">(ya no está en la base)</span>; } },
          { titulo: 'Categoría', valor: (r) => porId.get(r.animalId)?.categoria ?? '' },
          { titulo: 'Tropa', valor: (r) => porId.get(r.animalId)?.lote ?? '' },
          { titulo: 'Primer peso', num: true, valor: (r) => r.primero?.valor ?? null, celda: (r) => (r.primero ? <>{kg(r.primero.valor)} <span className="suave">({fmt(r.primero.fecha)})</span></> : '—') },
          { titulo: 'Último peso', num: true, valor: (r) => r.ultimo?.valor ?? null, celda: (r) => (r.ultimo ? <>{kg(r.ultimo.valor)} <span className="suave">({fmt(r.ultimo.fecha)})</span></> : '—') },
          { titulo: 'Ganancia', num: true, valor: (r) => r.kg, celda: (r) => (r.kg === null ? '—' : <>{conSigno(r.kg)} <span className="suave">En {num(r.dias ?? 0)} días</span></>), clase: (r) => (r.kg !== null && r.kg < 0 ? 'resultado mal' : '') },
          { titulo: 'Ganancia diaria', num: true, valor: (r) => r.gdp, celda: (r) => (r.gdp === null ? '—' : gananciaTxt(r.gdp)), clase: (r) => (r.gdp !== null && r.gdp < 0 ? 'resultado mal' : '') },
          { titulo: 'Pesajes', num: true, valor: (r) => r.pesajes },
          ...(plan.cc ? [{ titulo: 'Última CC', num: true, valor: (r: typeof filas[number]) => r.ultimaCc?.valor ?? null, celda: (r: typeof filas[number]) => (r.ultimaCc ? num(r.ultimaCc.valor, 1) : '—') }] : []),
          { titulo: 'Salud', valor: (r) => {
            const a = porId.get(r.animalId);
            if (muertos.has(r.animalId)) return `Muerto${a?.bajaFecha ? ' el ' + fmt(a.bajaFecha) : ''}`;
            if (conBaja(a)) return `${a?.estado ?? 'Baja'}${a?.bajaFecha ? ' el ' + fmt(a.bajaFecha) : ''} (no cuenta)`;
            return enfermos.has(r.animalId) ? 'Enfermo en la etapa' : 'Sano';
          }, clase: (r) => (muertos.has(r.animalId) || enfermos.has(r.animalId) ? 'resultado mal' : '') },
        ]} />
        <span className="suave">Mortalidad = muertos del grupo desde el inicio de la etapa ÷ animales del grupo al empezar. Enfermos = con un tratamiento o una prueba positiva en SANIDAD durante la etapa. Las bajas salen en rojo y no cuentan en los promedios de hoy.</span>
      </div>
    </div>
  );
}

const leerNum = (t: string): number | null => {
  const x = t.trim().replace(',', '.');
  if (!x) return null;
  const n = Number(x);
  return Number.isFinite(n) ? n : NaN;
};

/** Anotar el pesaje del plan: fecha y, para cada animal del grupo que sigue en el hato, su peso y su CC. */
function AnotarPesaje({ datos, plan, listo }: { datos: Datos; plan: PlanPesaje; listo: (n: number, fecha: string) => Promise<void> }) {
  const porId = useMemo(() => new Map(datos.animales.map((a) => [a.id, a])), [datos.animales]);
  const animales = useMemo(() => plan.animales.map((id) => porId.get(id)).filter((a): a is Animal => !!a && !conBaja(a)), [plan.animales, porId]);
  const [fechaTxt, setFechaTxt] = useState(fmt(datos.hoy));
  const [val, setVal] = useState<Map<string, { peso: string; cc: string }>>(new Map());
  const [error, setError] = useState('');
  const [guardando, setGuardando] = useState(false);
  const poner = (id: string, k: 'peso' | 'cc', v: string) => setVal((m) => new Map(m).set(id, { ...(m.get(id) ?? { peso: '', cc: '' }), [k]: v }));
  const anotados = [...val.values()].filter((v) => v.peso.trim() || v.cc.trim()).length;
  const ultimoPeso = useMemo(() => {
    const m = new Map<string, { fecha: string; valor: number }>();
    const del = new Set(plan.animales);
    for (const e of datos.trabajos) {
      if (e.tipo !== 'peso' || !e.fecha || e.valor === null || !del.has(e.animalId)) continue;
      const u = m.get(e.animalId);
      if (!u || e.fecha > u.fecha) m.set(e.animalId, { fecha: e.fecha, valor: e.valor });
    }
    return m;
  }, [datos.trabajos, plan.animales]);

  const guardar = async () => {
    const fecha = toDate(fechaTxt.trim());
    if (!fecha) { setError('Escribe la fecha del pesaje como dd/mm/aaaa.'); return; }
    if (fecha > datos.hoy) { setError('La fecha del pesaje no puede ser futura.'); return; }
    const imp = datos.info?.ultimaImportacion?.id ?? datos.importaciones[0]?.id ?? null;
    const cuando = ahoraLocal();
    const eq = equipoDe(datos);
    const comun = { cabana_id: eq.cabanaId, creado_en: cuando, creado_por: '', dispositivo_id: eq.dispositivoId, anulado: 0 };
    const trabajo = `${plan.nombre} · ${fmt(fecha)}`;
    const eventos: Record<string, unknown>[] = [];
    for (const a of animales) {
      const v = val.get(a.id);
      if (!v) continue;
      const p = plan.peso ? leerNum(v.peso) : null;
      const c = plan.cc ? leerNum(v.cc) : null;
      if (p !== null && (Number.isNaN(p) || p < 20 || p > 1300)) { setError(`${textoAnimal(a)}: el peso debe estar entre 20 y 1.300 kg.`); return; }
      if (c !== null && (Number.isNaN(c) || c < 1 || c > 5)) { setError(`${textoAnimal(a)}: la condición corporal va de 1 a 5.`); return; }
      // origen «Manga …»: lo anotado en la app sobrevive a una importación nueva y sigue al animal
      const base = { ...comun, animal_id: a.id, importacion_id: imp, fecha, fecha_aprox: 0, trabajo, texto: '', nota: '', resultado: '', origen: `Manga · Plan de pesaje «${plan.nombre}»` };
      if (p !== null) eventos.push({ ...base, id: nuevoId(), tipo: 'peso', valor: p });
      if (c !== null) eventos.push({ ...base, id: nuevoId(), tipo: 'cc', valor: c });
    }
    if (!eventos.length) { setError('Anota al menos un peso o una condición corporal.'); return; }
    setGuardando(true);
    try {
      await api.guardarTrabajos({ cuando, usuario: '', importacion_id: imp ?? '', eventos, anular_origen: '', accion: 'pesaje_plan' });
      await listo(eventos.length, fecha);
    } catch (err) {
      setError('No se guardó: ' + api.textoError(err));
    } finally {
      setGuardando(false);
    }
  };

  return (
    <div className="tarjeta" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div className="fila" style={{ alignItems: 'flex-end', gap: 12 }}>
        <h2 style={{ margin: 0 }}>Anotar el pesaje</h2>
        <label className="campo-selector fila-corta"><span>Fecha</span><input type="text" value={fechaTxt} onChange={(e) => setFechaTxt(e.currentTarget.value)} aria-label="Fecha del pesaje" style={{ height: 36, fontFamily: 'var(--mono)' }} /></label>
        <span className="suave">{num(anotados)} de {num(animales.length)} anotados · Los que no anotes quedan sin dato ese día.</span>
      </div>
      <TablaDatos filas={animales} clave={(a) => a.id} alto="420px" columnas={[
        { titulo: 'Animal', valor: (a) => textoAnimal(a), celda: (a) => <ChipAnimal a={a} /> },
        { titulo: 'Tropa', valor: (a) => a.lote },
        { titulo: 'Último peso', num: true, valor: (a) => ultimoPeso.get(a.id)?.valor ?? null, celda: (a) => { const u = ultimoPeso.get(a.id); return u ? <>{kg(u.valor)} <span className="suave">({fmt(u.fecha)})</span></> : '—'; } },
        ...(plan.peso ? [{ titulo: 'Peso (kg)', sinFiltro: true, valor: () => '', celda: (a: Animal) => <input type="text" inputMode="decimal" className="entrada-plan" aria-label={`Peso de ${textoAnimal(a)}`} value={val.get(a.id)?.peso ?? ''} onChange={(e) => poner(a.id, 'peso', e.currentTarget.value)} /> }] : []),
        ...(plan.cc ? [{ titulo: 'CC (1 a 5)', sinFiltro: true, valor: () => '', celda: (a: Animal) => <input type="text" inputMode="decimal" className="entrada-plan" aria-label={`CC de ${textoAnimal(a)}`} value={val.get(a.id)?.cc ?? ''} onChange={(e) => poner(a.id, 'cc', e.currentTarget.value)} /> }] : []),
      ]} />
      {error && <div className="aviso error" role="alert" onClick={() => setError('')}><span>{error}</span></div>}
      <div><button className="boton oscuro" disabled={guardando || !anotados} onClick={() => void guardar()}>{guardando ? 'Guardando…' : `Guardar el pesaje (${num(anotados)} animales)`}</button></div>
    </div>
  );
}
