// SANIDAD › Vacunas obligatorias (v0.9): el calendario sanitario de la cabaña como reglas editables (clostridiales,
// rabia, brucelosis B19 y RB51, reproductiva IBR-DVB-leptospirosis). Con lo aplicado se alerta sí o sí, de lo más
// urgente a lo menos —vencidas, las que ya se pueden aplicar y las de los próximos 30 días—, en SANIDAD (Refuerzos y
// trabajos próximos) y en INICIO. Cada lista se baja en Excel y con un botón se arma una campaña de vacunación con esos
// animales (JORNADA › Campañas). La vacuna reproductiva usa la fecha del próximo servicio programado (campaña IATF/FIV).
import { useCallback, useEffect, useMemo, useState } from 'react';
import type { AnimalTocaVacuna, AplicacionVacuna, DosisRegla, LineaAlerta, ReglaVacuna, ResultadoRegla } from '../../../packages/reglas/src/vacunasObligatorias.ts';
import { alertasVacunas, evaluarReglas, textoDosis, textoRegla, validarRegla } from '../../../packages/reglas/src/vacunasObligatorias.ts';
import type { Campana } from '../../../packages/reglas/src/campanas.ts';
import { fmt, toDate } from '../../../packages/reglas/src/texto.ts';
import type { Datos, Pantalla } from '../../App.tsx';
import * as api from '../../datos/api.ts';
import { datosCampanaNueva, nuevoId } from '../../datos/convertir.ts';
import { excelLista, nombreArchivo } from '../../datos/exportarSanidad.ts';
import type { Animal } from '../../datos/tipos.ts';
import { num } from '../../util.ts';
import TablaDatos from '../../componentes/TablaDatos.tsx';
import { ChipAnimal, textoAnimal } from '../Identidad.tsx';
import type { IndiceSanidad } from './comun.tsx';
import { BotonExcel, indiceSanidad, relativo } from './comun.tsx';

// ---------------------------------------------------------------- abrir el submódulo desde INICIO
let vistaPedida: string | null = null;
/** INICIO pide abrir SANIDAD en «Vacunas obligatorias» (con una regla elegida) antes de ir('sanidad'). */
export function pedirVacunasObligatorias(reglaId: string) { vistaPedida = reglaId; }
/** SANIDAD la toma una sola vez al abrirse. */
export function tomarVacunasObligatorias(): string | null { const v = vistaPedida; vistaPedida = null; return v; }

// ---------------------------------------------------------------- datos
/** Reglas de vacunas obligatorias (se cargan de la base; el calendario viene sembrado). */
export function useReglasVacunas() {
  const [reglas, setReglas] = useState<ReglaVacuna[] | null>(null);
  const cargar = useCallback(async () => {
    try { setReglas(await api.vacunasObligatorias()); } catch { setReglas([]); }
  }, []);
  useEffect(() => { void cargar(); }, [cargar]);
  return { reglas: reglas ?? [], cargando: reglas === null, cargar };
}

/** Lo aplicado (sin las pruebas), con el nombre, la clave y el tipo de su producto para reconocerlo. */
export function aplicacionesDe(datos: Datos, ix: IndiceSanidad): AplicacionVacuna[] {
  return datos.sanidad.filter((e) => e.tipo !== 'prueba').map((e) => {
    const p = ix.prodPorId.get(e.productoId);
    return { animalId: e.animalId, fecha: e.fecha, producto: [p?.nombre, p?.clave, e.producto].filter(Boolean).join(' · '), tipoProducto: e.tipo === 'tratamiento' ? 'Tratamiento' : p?.tipo ?? '' };
  });
}

const TIPOS_REPRO = /IATF|FIV|MONTA|SERVICIO|INSEMIN/i;

/** Próximo servicio programado de cada animal: la primera jornada (o el inicio) de una campaña reproductiva abierta. */
export function serviciosProgramados(datos: Datos): Map<string, string> {
  const m = new Map<string, string>();
  for (const c of datos.campanas) {
    if (c.estado !== 'abierta' || !TIPOS_REPRO.test(c.tipo)) continue;
    const fechas = [c.desde, ...datos.jornadas.filter((j) => j.campanaId === c.id && j.estado === 'abierta').map((j) => j.fecha)].filter((f): f is string => !!f && f >= datos.hoy).sort();
    if (!fechas.length) continue;
    for (const mi of datos.miembros) if (mi.campanaId === c.id && (!m.has(mi.animalId) || fechas[0] < m.get(mi.animalId)!)) m.set(mi.animalId, fechas[0]);
  }
  return m;
}

export function useResultadosVacunas(datos: Datos, ix: IndiceSanidad, reglas: ReglaVacuna[]): ResultadoRegla<Animal>[] {
  return useMemo(() => evaluarReglas(reglas, datos.animales, aplicacionesDe(datos, ix), datos.hoy, { servicios: serviciosProgramados(datos) }),
    [datos.animales, datos.sanidad, datos.hoy, datos.campanas, datos.miembros, datos.jornadas, ix, reglas]);
}

/** Línea corta y cuántos urgentes (vencidas + ya), para las tarjetas. */
export function lineaVacunas(rs: ResultadoRegla<Animal>[]): { linea: string; ya: number } {
  const venc = rs.reduce((s, r) => s + r.vencidas.length, 0);
  const ya = rs.reduce((s, r) => s + r.ya.length, 0);
  const pronto = rs.reduce((s, r) => s + r.pronto.length, 0);
  if (!rs.length) return { linea: 'sin reglas: agrega las vacunas del calendario', ya: 0 };
  if (!venc && !ya) return { linea: `${num(rs.length)} vacunas · Todos al día${pronto ? ` · ${num(pronto)} en 30 días` : ''}`, ya: 0 };
  return { linea: `${num(venc)} vencidas · ${num(ya)} ya se pueden aplicar · ${num(pronto)} en 30 días`, ya: venc + ya };
}

// ---------------------------------------------------------------- alertas (SANIDAD y INICIO)
export function CajaAlertasVacunas({ resultados, ver, conProximas = true }: { resultados: ResultadoRegla<Animal>[]; ver: (reglaId: string, nivel: LineaAlerta['nivel']) => void; conProximas?: boolean }) {
  const lineas = alertasVacunas(resultados).filter((l) => conProximas || l.nivel !== 'pronto');
  if (!lineas.length) return null;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
      {lineas.map((l) => (
        <div key={l.regla.id + l.nivel + l.texto} className={'alerta-obligatoria ' + l.nivel} role={l.nivel === 'pronto' ? undefined : 'alert'}>
          <strong>{l.nivel === 'vencida' ? '⚠ ' : l.nivel === 'ya' ? '● ' : '◷ '}{l.texto}</strong>
          <span className="suave-alerta">{l.regla.vacuna}</span>
          <button className="boton chico" onClick={() => ver(l.regla.id, l.nivel)}>Ver la lista</button>
        </div>
      ))}
    </div>
  );
}

/** Para INICIO: una caja compacta con lo más urgente (3 líneas); cada línea abre SANIDAD › Vacunas obligatorias. */
export function AlertasVacunasInicio({ datos, ir }: { datos: Datos; ir: (p: Pantalla) => void }) {
  const { reglas } = useReglasVacunas();
  const ix = useMemo(() => indiceSanidad(datos), [datos.animales, datos.productos, datos.sanidad]);
  const rs = useResultadosVacunas(datos, ix, reglas);
  const lineas = alertasVacunas(rs).filter((l) => l.nivel !== 'pronto');
  if (!lineas.length) return null;
  const abrir = (id: string) => { pedirVacunasObligatorias(id); ir('sanidad'); };
  return (
    <section className="alertas-vacunas-inicio" role="alert">
      <span className="titulo">Vacunas obligatorias</span>
      {lineas.slice(0, 3).map((l) => (
        <button key={l.regla.id + l.nivel + l.texto} className={'linea ' + l.nivel} onClick={() => abrir(l.regla.id)}>{l.nivel === 'vencida' ? '⚠ ' : '● '}{l.texto}</button>
      ))}
      {lineas.length > 3 && <button className="mas" onClick={() => abrir(lineas[3].regla.id)}>Y {num(lineas.length - 3)} {lineas.length - 3 === 1 ? 'alerta más' : 'alertas más'} · Ver todas ›</button>}
    </section>
  );
}

// ---------------------------------------------------------------- submódulo
type Pestana = 'vencidas' | 'ya' | 'pronto' | 'fuera' | 'sinFecha';
const PESTANAS: { k: Pestana; t: string }[] = [
  { k: 'vencidas', t: 'Vencidas' }, { k: 'ya', t: 'Ya se les puede aplicar' }, { k: 'pronto', t: 'Próximos 30 días' },
  { k: 'fuera', t: 'Fuera de la edad, sin registro' }, { k: 'sinFecha', t: 'Sin fecha de nacimiento' },
];
const ESTADO_TXT: Record<string, string> = { vencida: 'Vencida', ya: 'Ya se puede aplicar', pronto: 'Le toca pronto', fuera: 'Fuera de la edad', sinFecha: 'Sin fecha de nacimiento', alDia: 'Al día' };

export function VacunasObligatorias({ datos, ix, ir, recargar, inicial }: { datos: Datos; ix: IndiceSanidad; ir: (p: Pantalla) => void; recargar: () => Promise<void>; inicial?: string | null }) {
  const { reglas, cargando, cargar } = useReglasVacunas();
  const rs = useResultadosVacunas(datos, ix, reglas);
  const [sel, setSel] = useState<string | null>(inicial ?? null);
  const [pestana, setPestana] = useState<Pestana | null>(null);
  const [editando, setEditando] = useState<ReglaVacuna | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; t: string; jornada?: boolean } | null>(null);
  const elegida = rs.find((r) => r.regla.id === sel) ?? rs.find((r) => r.vencidas.length || r.ya.length) ?? rs[0] ?? null;
  const pest: Pestana = pestana ?? (elegida?.vencidas.length ? 'vencidas' : elegida?.ya.length ? 'ya' : 'pronto');

  const guardar = async (r: ReglaVacuna, nueva: boolean) => {
    const err = validarRegla(r);
    if (err.length) { setMsg({ ok: false, t: err.join(' ') }); return false; }
    try {
      if (nueva) await api.guardarVacunaObligatoria({ nueva: r, cabanaId: datos.info?.cabanaId ?? 'el-reino', dispositivoId: datos.info?.dispositivoId ?? '' });
      else await api.guardarVacunaObligatoria({ cambio: r });
      await cargar();
      setMsg({ ok: true, t: `Guardada la regla «${r.vacuna}».` });
      return true;
    } catch (e) {
      setMsg({ ok: false, t: 'No se guardó: ' + api.textoError(e) });
      return false;
    }
  };
  const quitar = async (r: ReglaVacuna) => {
    try { await api.guardarVacunaObligatoria({ quitar: r.id }); await cargar(); setMsg({ ok: true, t: `Quitada la regla «${r.vacuna}» (queda en la historia).` }); }
    catch (e) { setMsg({ ok: false, t: 'No se quitó: ' + api.textoError(e) }); }
  };
  const ver = (id: string, p?: Pestana) => { setSel(id); setPestana(p ?? null); };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      {msg && (
        <div className={'aviso ' + (msg.ok ? 'ok' : 'error')}>
          <strong>{msg.t}</strong>
          {msg.jornada && <div><button className="boton chico primario" onClick={() => ir('jornada')}>Abrir JORNADA › Campañas</button></div>}
        </div>
      )}
      <CajaAlertasVacunas resultados={rs} ver={(id, n) => ver(id, n === 'vencida' ? 'vencidas' : n)} />

      <div className="tarjeta" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div className="fila" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
          <h2>Calendario de vacunas ({num(reglas.length)})</h2>
          {!editando && <button className="boton chico primario" onClick={() => setEditando(reglaVacia())}>+ Nueva vacuna</button>}
        </div>
        <span className="muted">
          Cada vacuna dice a quiénes, con qué productos se reconoce lo aplicado (palabras del nombre, sin importar mayúsculas ni tildes) y su serie de dosis:
          la 1.ª en una ventana de edad o antes del servicio, la siguiente unos días después y el refuerzo cada cierto tiempo. Lo aplicado sale de SANIDAD (tu Excel y la manga).
        </span>
        {cargando && <span className="suave">Cargando…</span>}
        {editando && reglas.every((r) => r.id !== editando.id) && (
          <FormRegla datos={datos} reglas={reglas} r={editando} cancelar={() => setEditando(null)} guardar={async (r) => { if (await guardar(r, true)) { setEditando(null); setSel(r.id); } }} />
        )}
        {reglas.map((r) => {
          const res = rs.find((x) => x.regla.id === r.id);
          if (editando?.id === r.id) return <FormRegla key={r.id} datos={datos} reglas={reglas} r={editando} cancelar={() => setEditando(null)} guardar={async (x) => { if (await guardar(x, false)) setEditando(null); }} />;
          return (
            <div key={r.id} className="regla-vacuna" style={elegida?.regla.id === r.id ? { borderColor: 'var(--primario)' } : undefined}>
              <div className="titulo">
                <h3>{r.vacuna}</h3>
                {r.porConfirmar && <span className="etiqueta-confirmar">Por confirmar</span>}
                {!r.activa && <span className="suave">(desactivada: no alerta)</span>}
              </div>
              <span className="suave">{textoRegla(r)}</span>
              {r.nota && <span className="suave">{r.nota}</span>}
              {res && (
                <span>
                  <strong style={{ color: res.vencidas.length ? 'var(--rojo)' : undefined }}>{num(res.vencidas.length)} vencidas</strong> · {num(res.ya.length)} ya se les puede aplicar · {num(res.pronto.length)} en 30 días · {num(res.alDia)} al día
                  {res.fuera.length ? ` · ${num(res.fuera.length)} fuera de la edad sin registro` : ''} · {num(res.universo)} en la regla
                </span>
              )}
              <div className="fila" style={{ gap: 8 }}>
                {res && <button className="boton chico" onClick={() => ver(r.id)}>Ver la lista</button>}
                {r.porConfirmar && <button className="boton chico primario" onClick={() => void guardar({ ...r, porConfirmar: false }, false)}>Confirmar</button>}
                <button className="boton chico" onClick={() => setEditando({ ...r, dosis: r.dosis.map((d) => ({ ...d })) })}>✎ Editar</button>
                <button className="boton chico" onClick={() => void guardar({ ...r, activa: !r.activa }, false)}>{r.activa ? 'Desactivar' : 'Activar'}</button>
                <button className="boton chico" onClick={() => void quitar(r)}>Quitar</button>
              </div>
            </div>
          );
        })}
        {!cargando && !reglas.length && !editando && <span className="suave">Todavía no hay vacunas. Agrega la primera con «+ Nueva vacuna».</span>}
      </div>

      {elegida && <ListaRegla key={elegida.regla.id} r={elegida} datos={datos} pestana={pest} setPestana={setPestana} recargar={recargar} avisar={setMsg} />}
    </div>
  );
}

function ListaRegla({ r, datos, pestana, setPestana, recargar, avisar }: {
  r: ResultadoRegla<Animal>; datos: Datos; pestana: Pestana; setPestana: (p: Pestana) => void; recargar: () => Promise<void>;
  avisar: (m: { ok: boolean; t: string; jornada?: boolean }) => void;
}) {
  const hoy = datos.hoy;
  const filas = r[pestana];
  const urgentes = [...r.vencidas, ...r.ya];
  const [campana, setCampana] = useState<{ nombre: string; desde: string } | null>(null);
  const [creando, setCreando] = useState(false);
  const titulo = PESTANAS.find((p) => p.k === pestana)!.t;
  const corto = r.regla.corto || r.regla.vacuna;
  const crear = async () => {
    if (!campana) return;
    const desde = toDate(campana.desde.trim());
    if (!desde) { avisar({ ok: false, t: 'Escribe la fecha de inicio de la campaña como dd/mm/aaaa.' }); return; }
    const c: Campana = {
      id: nuevoId(), nombre: campana.nombre.trim() || `Vacunación ${corto} · ${fmt(desde)}`, tipo: 'Vacunación', desde, hasta: null,
      nota: `Vacuna obligatoria: ${r.regla.vacuna} (${textoRegla(r.regla)}).`,
      seleccion: `Vacuna obligatoria «${r.regla.vacuna}»: ${num(r.vencidas.length)} vencidas y ${num(r.ya.length)} que ya podían recibirla el ${fmt(hoy)}`,
      tropas: [], estado: 'abierta', cerradaEn: null,
    };
    setCreando(true);
    try {
      await api.guardarCampana(datosCampanaNueva(c, urgentes.map((x) => ({ animalId: x.a.id, tropaDestino: '', toro: '' })), { cabanaId: datos.info?.cabanaId ?? 'el-reino', dispositivoId: datos.info?.dispositivoId ?? '' }));
      await recargar();
      setCampana(null);
      avisar({ ok: true, t: `Campaña «${c.nombre}» creada con ${num(urgentes.length)} animales. Ábrela en JORNADA › Campañas para trabajarla en la manga.`, jornada: true });
    } catch (e) {
      avisar({ ok: false, t: 'No se creó la campaña: ' + api.textoError(e) });
    } finally {
      setCreando(false);
    }
  };
  const ventana = (x: AnimalTocaVacuna<Animal>) => (x.desde ? (x.hasta ? `${fmt(x.desde)} a ${fmt(x.hasta)}` : `desde ${fmt(x.desde)}`) : '');
  return (
    <div className="tarjeta" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div className="fila" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
          <h2>{r.regla.vacuna}: {titulo.toLowerCase()} ({num(filas.length)})</h2>
          <span className="muted">{textoRegla(r.regla)}</span>
        </div>
        <div className="fila" style={{ gap: 8 }}>
          <BotonExcel texto="Descargar Excel de la lista" armar={() => ({
            nombre: nombreArchivo(`${corto} - ${titulo}`, hoy),
            datos: excelLista([{ nombre: titulo.slice(0, 30), titulos: ['Edad (meses)', 'Le toca', 'Desde', 'Hasta', 'Atraso (días)', 'Última aplicación', 'Estado'], filas: filas.map((x) => ({ a: x.a, resto: [x.meses ?? '', x.dosisTxt, { fecha: x.desde }, { fecha: x.hasta }, x.atraso || '', { fecha: x.ultima && x.ultima > '0001' ? x.ultima : null }, ESTADO_TXT[x.estado]] })) }]),
          })} />
          {urgentes.length > 0 && !campana && (
            <button className="boton primario" onClick={() => setCampana({ nombre: `Vacunación ${corto} · ${fmt(hoy)}`, desde: fmt(hoy) })}>Crear una campaña con {urgentes.length === 1 ? 'este animal' : `estos ${num(urgentes.length)}`}</button>
          )}
        </div>
      </div>
      {campana && (
        <div className="form-regla" style={{ alignItems: 'end' }}>
          <label className="campo ancho">Nombre de la campaña<input value={campana.nombre} onChange={(e) => setCampana({ ...campana, nombre: e.currentTarget.value })} aria-label="Nombre de la campaña" /></label>
          <label className="campo">Empieza el<input value={campana.desde} onChange={(e) => setCampana({ ...campana, desde: e.currentTarget.value })} placeholder="dd/mm/aaaa" aria-label="Empieza el" /></label>
          <div className="fila" style={{ gap: 8 }}>
            <button className="boton primario" disabled={creando} onClick={() => void crear()}>{creando ? 'Creando…' : `Crear la campaña (${num(urgentes.length)} animales: vencidas y las que ya se pueden aplicar)`}</button>
            <button className="boton" onClick={() => setCampana(null)}>Cancelar</button>
          </div>
        </div>
      )}
      <div className="pestanas chicas" role="tablist">
        {PESTANAS.map((p) => (
          <button key={p.k} role="tab" aria-selected={pestana === p.k} className={pestana === p.k ? 'activa' : ''} onClick={() => setPestana(p.k)}>{p.t} ({num(r[p.k].length)})</button>
        ))}
      </div>
      <TablaDatos filas={filas} clave={(x) => x.a.id} vacio="Ningún animal en esta lista." columnas={[
        { titulo: 'Animal', valor: (x) => textoAnimal(x.a), celda: (x) => <ChipAnimal a={x.a} /> },
        { titulo: 'Sexo', valor: (x) => x.a.sexo },
        { titulo: 'Categoría', valor: (x) => x.a.categoria },
        { titulo: 'Tropa', valor: (x) => x.a.lote },
        { titulo: 'Nacimiento', valor: (x) => x.a.nacimiento, celda: (x) => (x.a.nacimiento ? fmt(x.a.nacimiento) : <span className="suave">Sin fecha</span>) },
        { titulo: 'Edad (meses)', num: true, valor: (x) => x.meses, celda: (x) => (x.meses === null ? '' : num(x.meses)) },
        { titulo: 'Le toca', valor: (x) => x.dosisTxt },
        { titulo: 'Ventana', valor: (x) => x.desde ?? '', celda: (x) => <>{ventana(x)}{x.estado === 'pronto' && x.desde ? <span className="suave"> ({relativo(x.desde, hoy)})</span> : null}</> },
        { titulo: 'Atraso', num: true, valor: (x) => x.atraso, celda: (x) => (x.atraso ? `${num(x.atraso)} días` : ''), clase: (x) => (x.estado === 'vencida' ? 'resultado mal' : '') },
        { titulo: 'Última aplicación', valor: (x) => x.ultima ?? '', celda: (x) => (x.ultima ? (x.ultima > '0001' ? fmt(x.ultima) : 'sin fecha') : '—') },
        { titulo: 'Estado', valor: (x) => ESTADO_TXT[x.estado], clase: (x) => (x.estado === 'vencida' ? 'resultado mal' : x.estado === 'ya' ? 'resultado falta' : '') },
      ]} />
      {pestana === 'fuera' && <span className="suave">Pasaron la ventana de edad sin ningún registro de esta vacuna (o hace más de 6 meses): no alertan. Si se vacunaron, falta pasarlo a SANIDAD.</span>}
    </div>
  );
}

// ---------------------------------------------------------------- formulario
function dosisVacia(nombre: string): DosisRegla {
  return { nombre, edadDesde: null, edadHasta: null, diasDesde: null, diasHasta: null, antesServicioDesde: null, antesServicioHasta: null };
}
const reglaVacia = (): ReglaVacuna => ({
  id: nuevoId(), vacuna: '', corto: '', quienes: '', sexo: '', categorias: [], raza: '', sinReglas: [], palabras: [], excluir: [], tipoProducto: '',
  dosis: [dosisVacia('1.ª dosis')], cadaDias: null, refuerzoAntesServicio: false, edadServicioMeses: null, soloEnVentana: false, nota: '', porConfirmar: false, activa: true,
});
const numTxt = (n: number | null) => (n === null ? '' : String(n).replace('.', ','));
const txtNum = (t: string): number | null => { const x = t.trim().replace(',', '.'); if (!x) return null; const n = Number(x); return Number.isFinite(n) ? n : NaN; };
const listaTxt = (l: string[]) => l.join(', ');
const txtLista = (t: string) => t.split(',').map((x) => x.trim()).filter(Boolean);
type CampoDosis = 'edadDesde' | 'edadHasta' | 'diasDesde' | 'diasHasta' | 'antesServicioDesde' | 'antesServicioHasta';
const CAMPOS_DOSIS: { k: CampoDosis; t: string }[] = [
  { k: 'edadDesde', t: 'Edad desde (meses)' }, { k: 'edadHasta', t: 'Edad hasta (meses)' }, { k: 'diasDesde', t: 'Días después de la anterior: desde' },
  { k: 'diasHasta', t: 'hasta' }, { k: 'antesServicioDesde', t: 'Días antes del servicio: desde' }, { k: 'antesServicioHasta', t: 'hasta' },
];
const dosisDeTexto = (d: Record<string, string>): DosisRegla => ({
  nombre: (d.nombre ?? '').trim() || 'Dosis', edadDesde: txtNum(d.edadDesde ?? ''), edadHasta: txtNum(d.edadHasta ?? ''), diasDesde: txtNum(d.diasDesde ?? ''),
  diasHasta: txtNum(d.diasHasta ?? ''), antesServicioDesde: txtNum(d.antesServicioDesde ?? ''), antesServicioHasta: txtNum(d.antesServicioHasta ?? ''),
});

function FormRegla({ datos, reglas, r: r0, guardar, cancelar }: { datos: Datos; reglas: ReglaVacuna[]; r: ReglaVacuna; guardar: (r: ReglaVacuna) => Promise<void>; cancelar: () => void }) {
  const [r, setR] = useState(r0);
  const [palabras, setPalabras] = useState(listaTxt(r0.palabras));
  const [excluir, setExcluir] = useState(listaTxt(r0.excluir));
  const [cada, setCada] = useState(numTxt(r0.cadaDias));
  const [edadServ, setEdadServ] = useState(numTxt(r0.edadServicioMeses));
  const [dosis, setDosis] = useState<Record<string, string>[]>(r0.dosis.map((d) => {
    const x: Record<string, string> = { nombre: d.nombre };
    for (const c of CAMPOS_DOSIS) x[c.k] = numTxt(d[c.k]);
    return x;
  }));
  const [err, setErr] = useState<string[]>([]);
  const categorias = useMemo(() => [...new Set(datos.animales.map((a) => a.categoria).filter(Boolean))].sort(), [datos.animales]);
  const razas = useMemo(() => [...new Set(datos.animales.map((a) => a.raza).filter(Boolean))].sort(), [datos.animales]);
  const tipos = useMemo(() => [...new Set(datos.productos.map((p) => p.tipo).filter((t) => t && t !== 'Prueba'))].sort(), [datos.productos]);
  const enviar = async () => {
    const ds = dosis.map(dosisDeTexto);
    const x: ReglaVacuna = { ...r, palabras: txtLista(palabras), excluir: txtLista(excluir), cadaDias: txtNum(cada), edadServicioMeses: txtNum(edadServ), dosis: ds };
    const e: string[] = [];
    if ([x.cadaDias, x.edadServicioMeses, ...ds.flatMap((d) => CAMPOS_DOSIS.map((c) => d[c.k]))].some((n) => n !== null && Number.isNaN(n))) e.push('Escribe las edades y los días con números.');
    else e.push(...validarRegla(x));
    setErr(e);
    if (!e.length) await guardar(x);
  };
  const chk = { width: 'auto', height: 'auto' };
  const caja = { display: 'inline-flex', alignItems: 'center', gap: 4, fontWeight: 400, textTransform: 'none' } as const;
  return (
    <div className="regla-vacuna" style={{ borderColor: 'var(--primario)' }}>
      <h3 style={{ margin: 0 }}>{r0.vacuna ? `Editar «${r0.vacuna}»` : 'Nueva vacuna'}</h3>
      <div className="form-regla">
        <label className="campo ancho">Vacuna (nombre completo)<input value={r.vacuna} onChange={(e) => setR({ ...r, vacuna: e.currentTarget.value })} aria-label="Vacuna" placeholder="Rabia paresiante" /></label>
        <label className="campo">Nombre corto (alertas)<input value={r.corto} onChange={(e) => setR({ ...r, corto: e.currentTarget.value })} aria-label="Nombre corto" placeholder="rabia" /></label>
        <label className="campo">A quiénes (en palabras)<input value={r.quienes} onChange={(e) => setR({ ...r, quienes: e.currentTarget.value })} aria-label="A quiénes" placeholder="vacío = se arma solo" /></label>
        <label className="campo">Sexo
          <select value={r.sexo} onChange={(e) => setR({ ...r, sexo: e.currentTarget.value as ReglaVacuna['sexo'] })} aria-label="Sexo">
            <option value="">Machos y hembras</option><option value="Hembra">Solo hembras</option><option value="Macho">Solo machos</option>
          </select>
        </label>
        <label className="campo">Raza (vacío = todas)<input value={r.raza} list="razas-regla" onChange={(e) => setR({ ...r, raza: e.currentTarget.value })} aria-label="Raza" /></label>
        <datalist id="razas-regla">{razas.map((x) => <option key={x} value={x} />)}</datalist>
        <div className="campo ancho">Categorías (ninguna marcada = todas)
          <div className="fila" style={{ gap: '4px 12px' }}>
            {categorias.map((k) => (
              <label key={k} style={caja}>
                <input type="checkbox" checked={r.categorias.includes(k)} onChange={() => setR({ ...r, categorias: r.categorias.includes(k) ? r.categorias.filter((x) => x !== k) : [...r.categorias, k] })} style={chk} />{k}
              </label>
            ))}
          </div>
        </div>
        <label className="campo ancho">Palabras del producto (separadas por comas)<input value={palabras} onChange={(e) => setPalabras(e.currentTarget.value)} aria-label="Palabras del producto" placeholder="rabia" /></label>
        <label className="campo">No cuenta si dice<input value={excluir} onChange={(e) => setExcluir(e.currentTarget.value)} aria-label="No cuenta si dice" placeholder="RB51" /></label>
        <label className="campo">También todo producto del tipo
          <select value={r.tipoProducto} onChange={(e) => setR({ ...r, tipoProducto: e.currentTarget.value })} aria-label="Tipo de producto">
            <option value="">— solo por palabras —</option>{tipos.map((t) => <option key={t} value={t}>{t}</option>)}
          </select>
        </label>
        <div className="campo ancho">Solo los que no tienen
          <div className="fila" style={{ gap: '4px 12px' }}>
            {reglas.filter((x) => x.id !== r.id).map((x) => (
              <label key={x.id} style={caja}>
                <input type="checkbox" checked={r.sinReglas.includes(x.id)} onChange={() => setR({ ...r, sinReglas: r.sinReglas.includes(x.id) ? r.sinReglas.filter((y) => y !== x.id) : [...r.sinReglas, x.id] })} style={chk} />{x.corto || x.vacuna}
              </label>
            ))}
          </div>
        </div>
      </div>
      <strong>Dosis</strong>
      {dosis.map((d, i) => (
        <div key={i} className="form-regla" style={{ paddingLeft: 10, borderLeft: '3px solid var(--borde-fuerte)' }}>
          <label className="campo">Dosis {i + 1}<input value={d.nombre ?? ''} onChange={(e) => { const v = e.currentTarget.value; setDosis(dosis.map((x, j) => (j === i ? { ...x, nombre: v } : x))); }} aria-label={`Nombre de la dosis ${i + 1}`} /></label>
          {CAMPOS_DOSIS.filter((c) => i > 0 || (c.k !== 'diasDesde' && c.k !== 'diasHasta')).map((c) => (
            <label key={c.k} className="campo">{c.t}<input value={d[c.k] ?? ''} inputMode="decimal" onChange={(e) => { const v = e.currentTarget.value; setDosis(dosis.map((x, j) => (j === i ? { ...x, [c.k]: v } : x))); }} aria-label={`${c.t} (dosis ${i + 1})`} /></label>
          ))}
          {dosis.length > 1 && <div><button className="boton chico" onClick={() => setDosis(dosis.filter((_, j) => j !== i))}>Quitar esta dosis</button></div>}
        </div>
      ))}
      <div><button className="boton chico" onClick={() => setDosis([...dosis, { nombre: 'Refuerzo' }])}>+ Otra dosis</button></div>
      <div className="form-regla">
        <label className="campo">Después, refuerzo cada (días)<input value={cada} onChange={(e) => setCada(e.currentTarget.value)} inputMode="numeric" aria-label="Refuerzo cada (días)" placeholder="vacío = no se repite (365 = cada año)" /></label>
        <label className="campo">Edad habitual de servicio (meses)<input value={edadServ} onChange={(e) => setEdadServ(e.currentTarget.value)} inputMode="decimal" aria-label="Edad de servicio (meses)" placeholder="18" /></label>
        <label className="campo" style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}><input type="checkbox" checked={r.refuerzoAntesServicio} onChange={(e) => setR({ ...r, refuerzoAntesServicio: e.currentTarget.checked })} style={chk} /> El refuerzo también antes de cada servicio programado</label>
        <label className="campo" style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}><input type="checkbox" checked={r.soloEnVentana} onChange={(e) => setR({ ...r, soloEnVentana: e.currentTarget.checked })} style={chk} /> Pasada la edad ya no se aplica</label>
        <label className="campo ancho">Nota<input value={r.nota} onChange={(e) => setR({ ...r, nota: e.currentTarget.value })} aria-label="Nota" /></label>
      </div>
      <span className="suave">Así queda: {dosis.map((d, i) => `${d.nombre || 'Dosis ' + (i + 1)}: ${textoDosis(dosisDeTexto(d))}`).join('; ')}</span>
      {err.length > 0 && <span style={{ color: 'var(--rojo)' }}>{err.join(' ')}</span>}
      <div className="fila" style={{ gap: 8 }}>
        <button className="boton primario" onClick={() => void enviar()}>Guardar</button>
        <button className="boton" onClick={cancelar}>Cancelar</button>
      </div>
    </div>
  );
}
