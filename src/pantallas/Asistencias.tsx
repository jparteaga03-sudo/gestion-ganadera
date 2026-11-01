// ASISTENCIAS (v0.9.22, pedido del 01/11/2026): un módulo solo para saber quién vino y quién no, y los cambios de tropa.
// Submódulos: Última asistencia (cada animal activo con la última vez que pasó por la manga, en qué trabajo y hace
// cuántos días), Sin venir hace tiempo (lo mismo, desde 90 días: los que no aparecen), Historial de un animal (cada vez
// que vino, las jornadas a las que faltó y sus cambios de tropa) y Cambios de tropa (informe del mes o de un rango, con
// el resumen por tropa). Todo sale de las pasadas, lo del Excel y la auditoría de ANIMALES: no se guarda nada nuevo,
// salvo el aviso «Paradero por confirmar» (una alerta de la manga).
import { useMemo, useState } from 'react';
import type { CambioTropa, Presencia } from '../../packages/reglas/src/asistencias.ts';
import { CAMBIO_A_MANO, faltasSeguidas, resumenCambiosPorTropa, textoHace, tropaEnFecha } from '../../packages/reglas/src/asistencias.ts';
import type { AnimalJornada } from '../../packages/reglas/src/jornada.ts';
import { enLista } from '../../packages/reglas/src/jornada.ts';
import { diasEntre, fmt, sumarDias, toDate } from '../../packages/reglas/src/texto.ts';
import type { Datos, Pantalla } from '../App.tsx';
import * as api from '../datos/api.ts';
import { excelHojas, useCambiosTropa, usePresencias } from '../datos/asistencias.ts';
import { nuevoId } from '../datos/convertir.ts';
import { fecha as fechaExcel } from '../datos/exportar.ts';
import { nombreArchivo } from '../datos/exportarSanidad.ts';
import type { Animal } from '../datos/tipos.ts';
import { num } from '../util.ts';
import type { NombreDibujo, Tarjeta } from '../componentes/Dibujos.tsx';
import { CabeceraSub, Submodulos } from '../componentes/Dibujos.tsx';
import { celdaDato } from '../componentes/Etiqueta.tsx';
import TablaDatos from '../componentes/TablaDatos.tsx';
import { ChipAnimal, coincideAnimal, textoAnimal } from './Identidad.tsx';
import { Buscador } from './repro/comun.tsx';
import { BotonExcel } from './sanidad/comun.tsx';
import { PARADERO } from './jornada/FaltanJornada.tsx';
import { recargarAlertasManga, useAlertasManga } from './jornada/AlertasManga.tsx';

interface Props {
  datos: Datos;
  ir: (p: Pantalla, alerta?: string) => void;
}

type Vista = 'hub' | 'ultima' | 'sin-venir' | 'historial' | 'cambios';

const SUBS: { k: Exclude<Vista, 'hub'>; t: string; dibujo: NombreDibujo; color: string }[] = [
  { k: 'ultima', t: 'Última asistencia', dibujo: 'manga', color: '#1c5d7a' },
  { k: 'sin-venir', t: 'Sin venir hace tiempo', dibujo: 'alerta', color: '#B42318' },
  { k: 'historial', t: 'Historial de un animal', dibujo: 'lupa', color: '#2F6FC0' },
  { k: 'cambios', t: 'Cambios de tropa', dibujo: 'calendario', color: '#1E7A4C' },
];
const DIAS_SIN_VENIR = 90;
const MES = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
const mesTxt = (k: string) => `${MES[Number(k.slice(5, 7)) - 1]} ${k.slice(0, 4)}`;
const horaTxt = (cuando: string) => (cuando.length >= 16 ? cuando.slice(11, 16) : '');

interface FilaAsistencia {
  a: Animal;
  u: Presencia | null;
  dias: number | null;
  veces: number;
  seguidas: number;
}

/** Cada animal activo con su última presencia, cuántas veces vino en el año y cuántas veces seguidas faltó. */
function useFilasAsistencia(datos: Datos, cambios: CambioTropa[]) {
  const { todas, ultima } = usePresencias(datos);
  const filas = useMemo<FilaAsistencia[]>(() => {
    const hace365 = sumarDias(datos.hoy, -365);
    const veces = new Map<string, number>();
    for (const p of todas) if (p.fecha >= hace365 && p.fecha <= datos.hoy) veces.set(p.animalId, (veces.get(p.animalId) ?? 0) + 1);
    const vinieronPor = new Map<string, Set<string>>();
    for (const p of datos.pasadas) { const s = vinieronPor.get(p.jornadaId) ?? new Set<string>(); s.add(p.animalId); vinieronPor.set(p.jornadaId, s); }
    const jornadas = datos.jornadas.filter((j) => !j.campanaId).sort((x, y) => x.fecha.localeCompare(y.fecha));
    return datos.animales.filter((a) => a.estado === 'Activo').map((a) => {
      const u = ultima.get(a.id) ?? null;
      const seguidas = faltasSeguidas(a as unknown as AnimalJornada, u?.fecha ?? null, jornadas, vinieronPor, (fe) => tropaEnFecha(a.id, a.lote, fe, cambios), datos.hoy);
      return { a, u, dias: u ? diasEntre(u.fecha, datos.hoy) : null, veces: veces.get(a.id) ?? 0, seguidas };
    });
  }, [datos.animales, datos.pasadas, datos.jornadas, datos.hoy, todas, ultima, cambios]);
  return { filas, todas };
}

export default function Asistencias({ datos, ir }: Props) {
  const [vista, setVista] = useState<Vista>('hub');
  const [animalId, setAnimalId] = useState<string | null>(null);
  const { cambios, cargando } = useCambiosTropa(datos);
  const { filas, todas } = useFilasAsistencia(datos, cambios);

  if (!datos.animales.length) {
    return (
      <div className="pagina">
        <div className="tarjeta vacio">
          <h2>Todavía no hay animales</h2>
          <p className="muted" style={{ maxWidth: 560, margin: 0 }}>Importa tu Excel: después, cada pasada por la manga queda como asistencia.</p>
          <button className="boton primario" onClick={() => ir('importar')}>Importar mi base de Excel</button>
        </div>
      </div>
    );
  }

  const verHistorial = (id: string) => { setAnimalId(id); setVista('historial'); };
  const sub = SUBS.find((x) => x.k === vista);
  if (sub) {
    return (
      <div className="pagina">
        <CabeceraSub modulo="Asistencias" titulo={sub.t} dibujo={sub.dibujo} color={sub.color} volver={() => setVista('hub')} />
        {vista === 'ultima' && <UltimaAsistencia key="u" datos={datos} filas={filas} minInicial="" verHistorial={verHistorial} />}
        {vista === 'sin-venir' && <UltimaAsistencia key="s" datos={datos} filas={filas} minInicial={String(DIAS_SIN_VENIR)} verHistorial={verHistorial} />}
        {vista === 'historial' && <Historial datos={datos} todas={todas} cambios={cambios} animalId={animalId} setAnimalId={setAnimalId} />}
        {vista === 'cambios' && <CambiosTropa datos={datos} cambios={cambios} cargando={cargando} verHistorial={verHistorial} />}
      </div>
    );
  }

  const nunca = filas.filter((f) => !f.u).length;
  const sinVenir = filas.filter((f) => f.dias !== null && f.dias > DIAS_SIN_VENIR).length;
  const mes = datos.hoy.slice(0, 7);
  const cambiosMes = cambios.filter((c) => c.fecha.startsWith(mes)).length;
  const hace30 = filas.filter((f) => f.dias !== null && f.dias <= 30).length;
  const linea: Record<Exclude<Vista, 'hub'>, string> = {
    ultima: `${num(hace30)} de ${num(filas.length)} activos pasaron en los últimos 30 días`,
    'sin-venir': `${num(sinVenir)} sin venir hace más de ${DIAS_SIN_VENIR} días · ${num(nunca)} nunca pasaron`,
    historial: 'Cuándo vino, a qué faltó y sus cambios de tropa',
    cambios: cargando ? 'Leyendo…' : `${num(cambiosMes)} en ${mesTxt(mes).toLowerCase()} · ${num(cambios.length)} en total`,
  };
  const tarjetas: Tarjeta[] = SUBS.map((x) => ({
    t: x.t, dibujo: x.dibujo, color: x.color, n: linea[x.k], ir: () => setVista(x.k),
    ...(x.k === 'sin-venir' && sinVenir + nunca > 0 ? { insignia: num(sinVenir + nunca), alerta: true } : {}),
  }));
  return (
    <div className="pagina">
      <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
        <h1>ASISTENCIAS</h1>
        <span className="muted">
          Quién vino y quién no: la última vez que cada animal pasó por la manga (y en qué trabajo), los que no aparecen hace tiempo y los
          cambios de tropa para tus informes del mes.
        </span>
      </div>
      <Submodulos tarjetas={tarjetas} />
    </div>
  );
}

/** Última asistencia de cada animal activo; con «Sin venir hace más de N días» y el aviso «Paradero por confirmar». */
function UltimaAsistencia({ datos, filas, minInicial, verHistorial }: { datos: Datos; filas: FilaAsistencia[]; minInicial: string; verHistorial: (id: string) => void }) {
  const [q, setQ] = useState('');
  const [tropa, setTropa] = useState('');
  const [minTxt, setMinTxt] = useState(minInicial);
  const [conNunca, setConNunca] = useState(true);
  const min = /^\d+$/.test(minTxt.trim()) ? Number(minTxt.trim()) : null;
  const tropas = useMemo(() => [...new Set(filas.map((f) => f.a.lote || 'Sin tropa'))].sort(), [filas]);
  const visibles = filas.filter((f) => (!tropa || (f.a.lote || 'Sin tropa') === tropa)
    && (min === null || (f.dias === null ? conNunca : f.dias > min))
    && (!q.trim() || coincideAnimal(f.a, q)))
    .sort((x, y) => (y.dias ?? 1e9) - (x.dias ?? 1e9));
  const alertas = useAlertasManga();
  const conAviso = useMemo(() => new Set(alertas.filter((x) => !x.vista && x.texto.startsWith(PARADERO)).map((x) => x.animalId)), [alertas]);
  const sinAviso = visibles.filter((f) => !conAviso.has(f.a.id));
  const [aviso, setAviso] = useState<{ ok: boolean; t: string } | null>(null);
  const [guardando, setGuardando] = useState(false);
  const dejarAviso = async () => {
    if (!sinAviso.length) return;
    if (!window.confirm(`¿Dejar el aviso «${PARADERO}» a ${num(sinAviso.length)} ${sinAviso.length === 1 ? 'animal' : 'animales'}? Sale arriba de su ficha la próxima vez que pase por la manga, hasta que toques «Visto».`)) return;
    setGuardando(true);
    let n = 0;
    try {
      for (const f of sinAviso) {
        await api.guardarAlertaManga({ nueva: {
          id: nuevoId(), animalId: f.a.id, fecha: datos.hoy, jornada: 'ASISTENCIAS', pasadaId: '',
          texto: `${PARADERO}: ${f.u ? `no viene desde el ${fmt(f.u.fecha)} (${f.u.trabajo})` : 'nunca pasó por la manga'}`,
          cabanaId: datos.info?.cabanaId ?? 'el-reino', dispositivoId: datos.info?.dispositivoId ?? '',
        } });
        n++;
      }
      setAviso({ ok: true, t: `Aviso dejado a ${num(n)} ${n === 1 ? 'animal' : 'animales'}.` });
    } catch (err) {
      setAviso({ ok: false, t: `Se dejó a ${num(n)}; el resto no: ${api.textoError(err)}` });
    } finally {
      setGuardando(false);
      await recargarAlertasManga();
    }
  };
  return (
    <>
      <div className="tarjeta filtros-sub">
        <div className="fila" style={{ gap: 12, alignItems: 'flex-end', flexWrap: 'wrap' }}>
          <label className="campo-selector"><span>Tropa</span>
            <select value={tropa} onChange={(e) => setTropa(e.currentTarget.value)} aria-label="Tropa">
              <option value="">Todas las tropas</option>
              {tropas.map((t) => <option key={t} value={t}>{t}</option>)}
            </select>
          </label>
          <label className="campo-selector"><span>Sin venir hace más de</span>
            <span className="fila" style={{ gap: 4, alignItems: 'center' }}>
              <input type="text" inputMode="numeric" value={minTxt} onChange={(e) => setMinTxt(e.currentTarget.value)} placeholder="Días" aria-label="Sin venir hace más de (días)" style={{ width: 70 }} />
              <span className="suave">días</span>
            </span>
          </label>
          {min !== null && <label className="fila" style={{ gap: 6, alignItems: 'center' }}><input type="checkbox" checked={conNunca} onChange={(e) => setConNunca(e.currentTarget.checked)} /> Incluir los que nunca pasaron</label>}
          <div style={{ minWidth: 260, flex: '1 1 260px', maxWidth: 420 }}><Buscador q={q} setQ={setQ} /></div>
        </div>
      </div>
      <div className="panel">
        <div className="fila" style={{ alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
          <span className="etiqueta-seccion">{num(visibles.length)} animales activos{min !== null ? ` sin venir hace más de ${num(min)} días` : ''}</span>
          <div className="fila" style={{ gap: 8 }}>
            <BotonExcel texto="Descargar Excel" armar={() => ({
              nombre: nombreArchivo('Asistencias', datos.hoy),
              datos: excelHojas([{
                nombre: 'Última asistencia', titulos: ['Última vez en la manga', 'En qué trabajo', 'Qué se hizo', 'Días sin venir', 'Veces en el último año', 'Faltas seguidas'],
                animales: visibles.map((f) => ({ a: f.a, resto: [fechaExcel(f.u?.fecha), f.u?.trabajo ?? 'Nunca pasó por la manga', f.u?.que ?? '', f.dias ?? '', f.veces, f.seguidas] })),
              }]),
            })} />
            <button className="boton chico" disabled={guardando || !sinAviso.length} onClick={() => void dejarAviso()}>
              {guardando ? 'Guardando…' : `Dejar aviso «${PARADERO}» (${num(sinAviso.length)})`}
            </button>
          </div>
        </div>
        {aviso && <div className={'aviso ' + (aviso.ok ? 'ok' : 'error')} onClick={() => setAviso(null)}><span>{aviso.t}</span></div>}
        <TablaDatos filas={visibles} clave={(f) => f.a.id} alFila={(f) => verHistorial(f.a.id)} columnas={[
          { titulo: 'Animal', valor: (f) => textoAnimal(f.a), celda: (f) => <ChipAnimal a={f.a} /> },
          { titulo: 'Tropa', valor: (f) => f.a.lote },
          { titulo: 'Categoría', valor: (f) => f.a.categoria },
          { titulo: 'Raza', valor: (f) => f.a.raza },
          { titulo: 'Última vez en la manga', valor: (f) => f.u?.fecha ?? '', celda: (f) => (f.u ? fmt(f.u.fecha) : <span className="suave">Nunca</span>) },
          { titulo: 'Hace', num: true, valor: (f) => f.dias ?? 99999, celda: (f) => textoHace(f.u?.fecha, datos.hoy), clase: (f) => (f.dias === null || f.dias > DIAS_SIN_VENIR ? 'resultado mal' : '') },
          { titulo: 'En qué trabajo', valor: (f) => f.u?.trabajo ?? '' },
          { titulo: 'Qué se hizo', valor: (f) => f.u?.que ?? '' },
          { titulo: 'Veces en el último año', num: true, valor: (f) => f.veces, celda: (f) => num(f.veces) },
          { titulo: 'Faltas seguidas', num: true, valor: (f) => f.seguidas, celda: (f) => (f.seguidas ? num(f.seguidas) : ''), clase: (f) => (f.seguidas >= 2 ? 'resultado mal' : '') },
          { titulo: 'Aviso', valor: (f) => (conAviso.has(f.a.id) ? PARADERO : '') },
        ]} />
        <span className="suave">Toca una fila para ver su historial. La última vez sale de las pasadas por la manga y de lo que trae tu Excel (pesos, asistencias, días de protocolo, servicios y diagnósticos).</span>
      </div>
    </>
  );
}

/** Historial de asistencias de un animal: cada vez que vino, las jornadas a las que faltó y sus cambios de tropa. */
function Historial({ datos, todas, cambios, animalId, setAnimalId }: { datos: Datos; todas: Presencia[]; cambios: CambioTropa[]; animalId: string | null; setAnimalId: (id: string | null) => void }) {
  const [q, setQ] = useState('');
  const a = animalId ? datos.animales.find((x) => x.id === animalId) ?? null : null;
  const encontrados = q.trim().length >= 2 ? datos.animales.filter((x) => coincideAnimal(x, q)).slice(0, 12) : [];
  const suyas = useMemo(() => (a ? todas.filter((p) => p.animalId === a.id).sort((x, y) => y.fecha.localeCompare(x.fecha)) : []), [a, todas]);
  const susCambios = useMemo(() => (a ? cambios.filter((c) => c.animalId === a.id).sort((x, y) => y.cuando.localeCompare(x.cuando)) : []), [a, cambios]);
  const faltas = useMemo(() => {
    if (!a) return [];
    const vinieron = new Map<string, Set<string>>();
    for (const p of datos.pasadas) { const s = vinieron.get(p.jornadaId) ?? new Set<string>(); s.add(p.animalId); vinieron.set(p.jornadaId, s); }
    return datos.jornadas.filter((j) => {
      if (j.campanaId || j.fecha > datos.hoy || (!j.alcance.lotes.length && !j.alcance.animales.length)) return false;
      const v = vinieron.get(j.id);
      if (!v || !v.size || v.has(a.id)) return false;
      if (a.estado !== 'Activo' && a.bajaFecha && a.bajaFecha < j.fecha) return false;
      return enLista(j, { ...(a as unknown as AnimalJornada), estado: 'Activo', lote: tropaEnFecha(a.id, a.lote, j.fecha, cambios) });
    }).sort((x, y) => y.fecha.localeCompare(x.fecha));
  }, [a, datos.jornadas, datos.pasadas, datos.hoy, cambios]);
  return (
    <>
      <div className="tarjeta filtros-sub">
        <div style={{ maxWidth: 480 }}><Buscador q={q} setQ={setQ} autoFocus={!a} /></div>
        {encontrados.length > 0 && (
          <div className="fila" style={{ gap: 6, flexWrap: 'wrap', marginTop: 8 }}>
            {encontrados.map((x) => <button key={x.id} className={'boton chico' + (x.id === a?.id ? ' primario' : '')} onClick={() => { setAnimalId(x.id); setQ(''); }}><ChipAnimal a={x} sinLapiz /> <span className="suave">· {x.lote || 'Sin tropa'}</span></button>)}
          </div>
        )}
        {q.trim().length >= 2 && !encontrados.length && <span className="suave">No se encontró ningún animal.</span>}
      </div>
      {!a ? <div className="tarjeta"><span className="muted">Busca un animal por chip, los últimos números, lomo, N.º de ternero o registro.</span></div> : (
        <>
          <div className="rejilla">
            <div className="tarjeta dato"><span className="etiqueta">Animal</span><span className="valor" style={{ fontSize: 20 }}><ChipAnimal a={a} /></span><span className="detalle">{a.categoria} · {a.raza}{a.estado !== 'Activo' ? ` · ${a.estado}` : ''}</span></div>
            <div className="tarjeta dato"><span className="etiqueta">Tropa de hoy</span><span className="valor" style={{ fontSize: 20 }}>{celdaDato('Tropa', a.lote) ?? (a.lote || 'Sin tropa')}</span><span className="detalle">{num(susCambios.length)} cambios de tropa guardados</span></div>
            <div className="tarjeta dato"><span className="etiqueta">Última vez en la manga</span><span className="valor" style={{ fontSize: 20 }}>{suyas[0] ? fmt(suyas[0].fecha) : 'Nunca'}</span><span className="detalle">{suyas[0] ? `${textoHace(suyas[0].fecha, datos.hoy)} · ${suyas[0].trabajo}` : 'No hay pasadas ni registros del Excel'}</span></div>
            <div className="tarjeta dato"><span className="etiqueta">Vino / faltó</span><span className="valor">{num(suyas.length)} / {num(faltas.length)}</span><span className="detalle">Veces que vino · jornadas de la app a las que faltó</span></div>
          </div>
          <div className="fila" style={{ justifyContent: 'flex-end' }}>
            <BotonExcel texto="Excel del historial" armar={() => ({
              nombre: nombreArchivo(`Asistencias - ${textoAnimal(a)}`, datos.hoy),
              datos: excelHojas([
                { nombre: 'Vino', titulos: ['Fecha', 'Trabajo', 'Qué se hizo', 'De dónde'], animales: suyas.map((p) => ({ a, resto: [fechaExcel(p.fecha), p.trabajo, p.que, p.fuente === 'Manga' ? 'Manga (app)' : 'Excel'] })) },
                { nombre: 'Faltó', titulos: ['Fecha', 'Jornada'], animales: faltas.map((j) => ({ a, resto: [fechaExcel(j.fecha), j.nombre] })) },
                { nombre: 'Cambios de tropa', titulos: ['Fecha', 'Hora', 'De la tropa', 'A la tropa', 'Cómo'], animales: susCambios.map((c) => ({ a, resto: [fechaExcel(c.fecha), horaTxt(c.cuando), c.de, c.a, c.como] })) },
              ]),
            })} />
          </div>
          <div className="fila" style={{ alignItems: 'stretch', gap: 12 }}>
            <div className="panel" style={{ flex: '2 1 480px' }}>
              <span className="etiqueta-seccion">Cada vez que vino ({num(suyas.length)})</span>
              <TablaDatos filas={suyas} clave={(p, i) => `${p.fecha}|${p.trabajo}|${i}`} alto="460px" vacio="Nunca pasó por la manga." columnas={[
                { titulo: 'Fecha', valor: (p) => p.fecha },
                { titulo: 'Trabajo', valor: (p) => p.trabajo },
                { titulo: 'Qué se hizo', valor: (p) => p.que },
                { titulo: 'De dónde', valor: (p) => (p.fuente === 'Manga' ? 'Manga (app)' : 'Excel') },
              ]} />
            </div>
            <div style={{ flex: '1 1 340px', display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div className="panel">
                <span className="etiqueta-seccion">Jornadas a las que faltó ({num(faltas.length)})</span>
                <TablaDatos sinCuenta filas={faltas} clave={(j) => j.id} alto="220px" vacio="Ninguna: vino a todas las jornadas de su tropa." columnas={[
                  { titulo: 'Fecha', valor: (j) => j.fecha },
                  { titulo: 'Jornada', valor: (j) => j.nombre },
                ]} />
              </div>
              <div className="panel">
                <span className="etiqueta-seccion">Cambios de tropa ({num(susCambios.length)})</span>
                <TablaDatos sinCuenta filas={susCambios} clave={(c) => c.id} alto="220px" vacio="Sin cambios de tropa guardados en la app." columnas={[
                  { titulo: 'Fecha', valor: (c) => c.fecha },
                  { titulo: 'De la tropa', valor: (c) => c.de, celda: (c) => celdaDato('Tropa', c.de) ?? c.de },
                  { titulo: 'A la tropa', valor: (c) => c.a, celda: (c) => celdaDato('Tropa', c.a) ?? c.a },
                  { titulo: 'Cómo', valor: (c) => c.como },
                ]} />
              </div>
            </div>
          </div>
        </>
      )}
    </>
  );
}

/** Informe de cambios de tropa: por mes o por un rango, con el resumen por tropa y el Excel. */
function CambiosTropa({ datos, cambios, cargando, verHistorial }: { datos: Datos; cambios: CambioTropa[]; cargando: boolean; verHistorial: (id: string) => void }) {
  const meses = useMemo(() => [...new Set([datos.hoy.slice(0, 7), ...cambios.map((c) => c.fecha.slice(0, 7))])].sort().reverse(), [cambios, datos.hoy]);
  const [mes, setMes] = useState(datos.hoy.slice(0, 7));
  const [desdeTxt, setDesdeTxt] = useState('');
  const [hastaTxt, setHastaTxt] = useState('');
  const [tropa, setTropa] = useState('');
  const [como, setComo] = useState<'' | 'jornada' | 'mano'>('');
  const libre = !!(desdeTxt.trim() || hastaTxt.trim());
  const dT = desdeTxt.trim() ? toDate(desdeTxt.trim()) : null;
  const hT = hastaTxt.trim() ? toDate(hastaTxt.trim()) : null;
  const errorFecha = (desdeTxt.trim() && !dT) || (hastaTxt.trim() && !hT);
  const desde = libre ? dT : mes ? `${mes}-01` : null;
  const hasta = libre ? hT : mes ? `${mes}-31` : null;
  const periodo = libre ? (desde && hasta ? `Del ${fmt(desde)} al ${fmt(hasta)}` : desde ? `Desde el ${fmt(desde)}` : hasta ? `Hasta el ${fmt(hasta)}` : 'Todas las fechas') : mes ? mesTxt(mes) : 'Todas las fechas';
  const porId = useMemo(() => new Map(datos.animales.map((a) => [a.id, a])), [datos.animales]);
  const enPeriodo = cambios.filter((c) => (!desde || c.fecha >= desde) && (!hasta || c.fecha <= hasta));
  const tropas = useMemo(() => [...new Set(cambios.flatMap((c) => [c.de || 'Sin tropa', c.a || 'Sin tropa']))].sort(), [cambios]);
  const visibles = enPeriodo.filter((c) => (!tropa || (c.de || 'Sin tropa') === tropa || (c.a || 'Sin tropa') === tropa)
    && (!como || (como === 'mano') === (c.como === CAMBIO_A_MANO))).sort((x, y) => y.cuando.localeCompare(x.cuando));
  const resumen = resumenCambiosPorTropa(visibles).filter((r) => !tropa || r.tropa === tropa);
  const nJornada = visibles.filter((c) => c.como !== CAMBIO_A_MANO).length;
  return (
    <>
      <div className="tarjeta filtros-sub">
        <div className="fila" style={{ gap: 12, alignItems: 'flex-end', flexWrap: 'wrap' }}>
          <label className="campo-selector"><span>Mes</span>
            <select value={libre ? '' : mes} onChange={(e) => { setMes(e.currentTarget.value); setDesdeTxt(''); setHastaTxt(''); }} aria-label="Mes">
              <option value="">Todos los meses</option>
              {meses.map((m) => <option key={m} value={m}>{mesTxt(m)}</option>)}
            </select>
          </label>
          <label className="campo-selector"><span>O desde</span><input type="text" value={desdeTxt} onChange={(e) => setDesdeTxt(e.currentTarget.value)} placeholder="dd/mm/aaaa" aria-label="Desde" /></label>
          <label className="campo-selector"><span>Hasta</span><input type="text" value={hastaTxt} onChange={(e) => setHastaTxt(e.currentTarget.value)} placeholder="dd/mm/aaaa" aria-label="Hasta" /></label>
          <label className="campo-selector"><span>Tropa (de o a)</span>
            <select value={tropa} onChange={(e) => setTropa(e.currentTarget.value)} aria-label="Tropa">
              <option value="">Todas las tropas</option>
              {tropas.map((t) => <option key={t} value={t}>{t}</option>)}
            </select>
          </label>
          <label className="campo-selector"><span>Cómo</span>
            <select value={como} onChange={(e) => setComo(e.currentTarget.value as '' | 'jornada' | 'mano')} aria-label="Cómo">
              <option value="">Todos</option>
              <option value="jornada">Al terminar una jornada o campaña</option>
              <option value="mano">A mano (lápiz o planilla)</option>
            </select>
          </label>
        </div>
        {errorFecha && <span className="campo-aviso" role="alert">Escribe las fechas como dd/mm/aaaa.</span>}
      </div>
      <div className="rejilla">
        <div className="tarjeta dato"><span className="etiqueta">Cambios de tropa</span><span className="valor">{cargando ? '…' : num(visibles.length)}</span><span className="detalle">{periodo}</span></div>
        <div className="tarjeta dato"><span className="etiqueta">Al terminar una jornada o campaña</span><span className="valor">{num(nJornada)}</span><span className="detalle">Dividir tropas en la manga</span></div>
        <div className="tarjeta dato"><span className="etiqueta">A mano</span><span className="valor">{num(visibles.length - nJornada)}</span><span className="detalle">Lápiz ✎ o planilla de ANIMALES</span></div>
        <div className="tarjeta dato"><span className="etiqueta">Animales</span><span className="valor">{num(new Set(visibles.map((c) => c.animalId)).size)}</span><span className="detalle">Que cambiaron de tropa</span></div>
      </div>
      <div className="fila" style={{ alignItems: 'stretch', gap: 12 }}>
        <div className="panel" style={{ flex: '1 1 340px' }}>
          <span className="etiqueta-seccion">Por tropa · {periodo}</span>
          <TablaDatos sinCuenta filas={resumen} clave={(r) => r.tropa} alto="460px" vacio="Sin cambios en el período." columnas={[
            { titulo: 'Tropa', valor: (r) => r.tropa },
            { titulo: 'Entraron', num: true, valor: (r) => r.entraron, celda: (r) => num(r.entraron) },
            { titulo: 'Salieron', num: true, valor: (r) => r.salieron, celda: (r) => num(r.salieron) },
            { titulo: 'Diferencia', num: true, valor: (r) => r.entraron - r.salieron, celda: (r) => (r.entraron - r.salieron > 0 ? '+' : '') + num(r.entraron - r.salieron) },
          ]} />
        </div>
        <div className="panel" style={{ flex: '2 1 560px' }}>
          <div className="fila" style={{ alignItems: 'center', justifyContent: 'space-between' }}>
            <span className="etiqueta-seccion">Cada cambio ({num(visibles.length)})</span>
            <BotonExcel texto="Excel del informe" armar={() => ({
              nombre: nombreArchivo(`Cambios de tropa - ${periodo}`, datos.hoy),
              datos: excelHojas([
                { nombre: 'Resumen por tropa', titulos: ['Tropa', 'Entraron', 'Salieron', 'Diferencia'], filas: [['Período: ' + periodo, '', '', ''], ...resumen.map((r) => [r.tropa, r.entraron, r.salieron, r.entraron - r.salieron])] },
                { nombre: 'Cambios de tropa', titulos: ['Fecha', 'Hora', 'De la tropa', 'A la tropa', 'Cómo', 'Usuario'], animales: visibles.map((c) => ({ a: porId.get(c.animalId), resto: [fechaExcel(c.fecha), horaTxt(c.cuando), c.de, c.a, c.como, c.usuario] })) },
              ]),
            })} />
          </div>
          <TablaDatos filas={visibles} clave={(c) => c.id} alto="460px" alFila={(c) => verHistorial(c.animalId)} vacio={cargando ? 'Leyendo los cambios…' : 'Sin cambios de tropa en el período.'} animal={(c) => porId.get(c.animalId)} columnas={[
            { titulo: 'Fecha', valor: (c) => c.fecha },
            { titulo: 'Hora', valor: (c) => horaTxt(c.cuando) },
            { titulo: 'Animal', valor: (c) => { const a = porId.get(c.animalId); return a ? textoAnimal(a) : c.animalId; }, celda: (c) => { const a = porId.get(c.animalId); return a ? <ChipAnimal a={a} /> : <span className="suave">Animal que ya no está en la base</span>; } },
            { titulo: 'De la tropa', valor: (c) => c.de, celda: (c) => celdaDato('Tropa', c.de) ?? (c.de || <span className="suave">Sin tropa</span>) },
            { titulo: 'A la tropa', valor: (c) => c.a, celda: (c) => celdaDato('Tropa', c.a) ?? (c.a || <span className="suave">Sin tropa</span>) },
            { titulo: 'Cómo', valor: (c) => c.como },
            { titulo: 'Usuario', valor: (c) => c.usuario },
          ]} />
          <span className="suave">
            Salen de lo que la app guarda cada vez que cambia la tropa de un animal (al terminar una jornada o campaña que divide tropas, con el lápiz ✎
            o en la planilla de ANIMALES). Volver a importar el Excel no deja estos cambios: si una tropa cambió en tu Excel, no se ve aquí.
          </span>
        </div>
      </div>
    </>
  );
}
