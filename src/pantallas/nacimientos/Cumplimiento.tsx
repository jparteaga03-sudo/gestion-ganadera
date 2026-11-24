// NACIMIENTOS › Cumplimiento de partos (v0.9.33, pedido del 11/11/2026): de las que debían parir en un período (un mes
// con un toque, o entre dos fechas) o que preñó uno o más trabajos, cuántas ya parieron (ternero vivo o cría muerta al
// nacer), cuántas abortaron, cuántas siguen en plazo (hasta 30 días después de su fecha) y cuántas están atrasadas sin
// parto anotado (¿aborto o cría muerta?). Las atrasadas solo se avisan: el dueño confirma registrando el parto o
// anotando el aborto. Las reglas están en packages/reglas/src/cumplimiento.ts.
import { useMemo, useState } from 'react';
import { leerFecha } from '../../../packages/reglas/src/campos.ts';
import type { ResultadoParto } from '../../../packages/reglas/src/cumplimiento.ts';
import { filtrarCumplimiento, mesesConPartos, rangoMes, RESULTADOS, resumenPor, resumirCumplimiento, TEXTO_RESULTADO, TOLERANCIA_PARTO, trabajoDe } from '../../../packages/reglas/src/cumplimiento.ts';
import { nuevoTrabajo, actividadesDeTrabajos, tipoDeTrabajos } from '../../../packages/reglas/src/tipoTrabajo.ts';
import { fmt, sumarDias } from '../../../packages/reglas/src/texto.ts';
import type { Datos } from '../../App.tsx';
import * as api from '../../datos/api.ts';
import { datosAnotados, datosJornadaNueva, nuevoId } from '../../datos/convertir.ts';
import type { FilaCumplimiento } from '../../datos/cumplimiento.ts';
import { cumplimientoDe } from '../../datos/cumplimiento.ts';
import { excelCumplimiento } from '../../datos/exportarCumplimiento.ts';
import { nombreArchivo } from '../../datos/exportarSanidad.ts';
import { indiceToros } from '../../datos/toros.ts';
import { num } from '../../util.ts';
import TablaDatos from '../../componentes/TablaDatos.tsx';
import { ChipAnimal, registroDe } from '../Identidad.tsx';
import { recargarAlertasManga, useAlertasManga } from '../jornada/AlertasManga.tsx';
import { BotonExcel } from '../sanidad/comun.tsx';
import { Desplegable, MarcaMetodo } from './Pendientes.tsx';

const MESES = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
const mesTxt = (k: string) => `${MESES[Number(k.slice(5, 7)) - 1]} ${k.slice(0, 4)}`;
const mesCorto = (k: string) => `${MESES[Number(k.slice(5, 7)) - 1].slice(0, 3)} ${k.slice(2, 4)}`;
/** Aviso que se deja en la manga (sale arriba de su ficha la próxima vez que pase). */
export const AVISO_PARTO = 'Revisar parto';
const CLASE: Record<ResultadoParto, string> = { vivo: 'vivo', muerta: 'muerta', aborto: 'aborto', plazo: 'plazo', atrasada: 'atrasada', baja: 'baja' };
const CORTO: Record<ResultadoParto, string> = { vivo: 'Parió: vivo', muerta: 'Cría muerta al nacer', aborto: 'Aborto', plazo: 'En plazo', atrasada: 'Atrasada', baja: 'Madre con baja' };

type Periodo = { t: 'mes'; mes: string } | { t: 'rango' } | { t: 'todas' };
type Por = 'trabajo' | 'metodo' | 'toro' | 'tropa' | 'raza';
const POR: { k: Por; t: string }[] = [{ k: 'trabajo', t: 'Trabajo' }, { k: 'metodo', t: 'Método' }, { k: 'toro', t: 'Toro' }, { k: 'tropa', t: 'Tropa' }, { k: 'raza', t: 'Raza esperada' }];

const equipoDe = (d: Datos) => ({ cabanaId: d.info?.cabanaId ?? 'el-reino', dispositivoId: d.info?.dispositivoId ?? '' });
const impDe = (d: Datos) => d.info?.ultimaImportacion?.id ?? d.importaciones[0]?.id ?? null;

export function PildoraResultado({ r }: { r: ResultadoParto }) {
  return <span className={'res-parto ' + CLASE[r]}>{CORTO[r]}</span>;
}

/** El mes anterior al de hoy (lo más común: «las que debían parir el mes pasado»). */
function mesPasado(hoy: string): string {
  const [a, m] = hoy.split('-').map(Number);
  return m === 1 ? `${a - 1}-12` : `${a}-${String(m - 1).padStart(2, '0')}`;
}

export default function Cumplimiento({ datos, registrar, recargar, avisar, inicial, plegado }: {
  datos: Datos; registrar: (id: string) => void; recargar: () => Promise<void>; avisar: (ok: boolean, t: string) => void; inicial?: 'atrasadas';
  /** 23/11/2026: arriba de «Partos y nacimientos», la lista de cada vaca se abre al tocar un número. */
  plegado?: boolean;
}) {
  const hoy = datos.hoy;
  const todas = useMemo(() => cumplimientoDe(datos), [datos.animales, datos.eventos, datos.trabajos, datos.partos, hoy]);
  // los últimos 12 meses y los 3 que vienen, siempre (con cuántas debían parir en cada uno), y los meses más viejos con datos
  const meses = useMemo(() => {
    const n = new Map<string, number>();
    for (const p of todas) if (p.resultado !== 'baja') n.set(p.esperado.slice(0, 7), (n.get(p.esperado.slice(0, 7)) ?? 0) + 1);
    const l: string[] = [];
    let [a, m] = hoy.split('-').map(Number);
    m -= 12; while (m < 1) { m += 12; a--; }
    for (let i = 0; i < 16; i++) { l.push(`${a}-${String(m).padStart(2, '0')}`); m++; if (m > 12) { m = 1; a++; } }
    return { lista: l, n, viejos: mesesConPartos(todas).filter((x) => x < l[0]) };
  }, [todas, hoy]);
  // desde INICIO («Partos atrasados»): las del último año que ya pasaron su plazo (las mismas que cuenta el aviso)
  const [periodo, setPeriodo] = useState<Periodo>(() => (inicial === 'atrasadas' ? { t: 'rango' } : { t: 'mes', mes: mesPasado(hoy) }));
  const [desdeTxt, setDesdeTxt] = useState(inicial === 'atrasadas' ? fmt(sumarDias(hoy, -365)) : '');
  const [hastaTxt, setHastaTxt] = useState(inicial === 'atrasadas' ? fmt(sumarDias(hoy, -TOLERANCIA_PARTO - 1)) : '');
  const [trabajos, setTrabajos] = useState<string[]>([]);
  const [ver, setVer] = useState<ResultadoParto | 'todas'>(inicial === 'atrasadas' ? 'atrasada' : 'todas');
  const [por, setPor] = useState<Por>('trabajo');
  const [abierta, setAbierta] = useState(!plegado || inicial === 'atrasadas');
  const [visibles, setVisibles] = useState<FilaCumplimiento[]>([]);
  const [aborto, setAborto] = useState<FilaCumplimiento | null>(null);
  const [guardando, setGuardando] = useState(false);
  const alertas = useAlertasManga();
  const toros = useMemo(() => indiceToros(datos.toros), [datos.toros]);

  const fechas = useMemo(() => {
    if (periodo.t === 'mes') return rangoMes(periodo.mes);
    if (periodo.t === 'todas') return { desde: null, hasta: null };
    const d = leerFecha(desdeTxt), h = leerFecha(hastaTxt);
    return { desde: d && d !== 'error' ? d : null, hasta: h && h !== 'error' ? h : null };
  }, [periodo, desdeTxt, hastaTxt]);
  const errorFecha = periodo.t === 'rango' && (leerFecha(desdeTxt) === 'error' || leerFecha(hastaTxt) === 'error');
  const delPeriodo = useMemo(() => filtrarCumplimiento(todas, { ...fechas, trabajos: [] }), [todas, fechas]);
  const opcionesTrabajo = useMemo(() => {
    const m = new Map<string, number>();
    for (const p of delPeriodo) m.set(trabajoDe(p), (m.get(trabajoDe(p)) ?? 0) + 1);
    for (const t of trabajos) if (!m.has(t)) m.set(t, 0);
    return [...m].sort((a, b) => (a[0].startsWith('(') ? 1 : b[0].startsWith('(') ? -1 : a[0].localeCompare(b[0], 'es', { numeric: true })));
  }, [delPeriodo, trabajos]);
  const elegidas = useMemo(() => filtrarCumplimiento(delPeriodo, { desde: null, hasta: null, trabajos }), [delPeriodo, trabajos]);
  const r = useMemo(() => resumirCumplimiento(elegidas), [elegidas]);
  const lista = useMemo(() => (ver === 'todas' ? elegidas : elegidas.filter((p) => p.resultado === ver)), [elegidas, ver]);
  const claveDe = (p: FilaCumplimiento): string => (por === 'trabajo' ? trabajoDe(p) : por === 'metodo' ? p.metodo || 'Sin método' : por === 'toro' ? (p.toro ? toros.texto(p.toro) : 'Sin toro') : por === 'tropa' ? p.a.lote : p.raza);
  const desglose = useMemo(() => resumenPor(elegidas, claveDe), [elegidas, por, toros]);

  const textoPeriodo = periodo.t === 'mes' ? `debían parir en ${mesTxt(periodo.mes).toLowerCase()}` : periodo.t === 'todas' ? 'todas las preñeces confirmadas' : `debían parir entre el ${fechas.desde ? fmt(fechas.desde) : '…'} y el ${fechas.hasta ? fmt(fechas.hasta) : '…'}`;
  const textoTrabajos = trabajos.length ? ` · ${trabajos.length === 1 ? 'trabajo' : 'trabajos'}: ${trabajos.join(', ')}` : '';
  const atrasadas = elegidas.filter((p) => p.resultado === 'atrasada' && p.a.estado === 'Activo');
  const conAviso = useMemo(() => new Set(alertas.filter((x) => !x.vista && x.texto.startsWith(AVISO_PARTO)).map((x) => x.animalId)), [alertas]);
  const sinAviso = atrasadas.filter((p) => !conAviso.has(p.animalId));

  const dejarAvisos = async () => {
    if (!sinAviso.length) return;
    if (!window.confirm(`¿Dejar el aviso «${AVISO_PARTO}» a ${num(sinAviso.length)} ${sinAviso.length === 1 ? 'vaca atrasada' : 'vacas atrasadas'}? Sale arriba de su ficha la próxima vez que pase por la manga, hasta que toques «Visto».`)) return;
    setGuardando(true);
    let n = 0;
    try {
      for (const p of sinAviso) {
        await api.guardarAlertaManga({ nueva: {
          id: nuevoId(), animalId: p.animalId, fecha: hoy, jornada: 'Cumplimiento de partos', pasadaId: '', ...equipoDe(datos),
          texto: `${AVISO_PARTO}: debía parir el ${fmt(p.esperado)} y no tiene parto anotado (${num(p.atraso ?? 0)} días de atraso). ¿Parió, abortó o la cría murió?`,
        } });
        n++;
      }
      await recargarAlertasManga();
      avisar(true, `Aviso dejado a ${num(n)} ${n === 1 ? 'vaca' : 'vacas'}: sale en la manga la próxima vez que pasen.`);
    } catch (e) {
      avisar(false, `Se dejaron ${num(n)} avisos; el resto no: ${api.textoError(e)}`);
    } finally {
      setGuardando(false);
    }
  };

  const crearJornada = async () => {
    const ids = atrasadas.map((p) => p.animalId);
    if (!ids.length) return;
    const nombre = `Revisión de partos atrasados · ${fmt(hoy)}`;
    if (!window.confirm(`¿Crear la jornada «${nombre}» (diagnóstico de preñez) con las ${num(ids.length)} atrasadas? La encuentras en JORNADAS Y CAMPAÑAS para trabajarla en la manga.`)) return;
    const ts = [nuevoTrabajo('reproductivo', 'diagnostico')];
    setGuardando(true);
    try {
      await api.guardarJornada(datosJornadaNueva({
        id: nuevoId(), nombre, tipo: tipoDeTrabajos(ts), fecha: hoy, actividades: actividadesDeTrabajos(ts), alcance: { lotes: [], animales: ids },
        nota: `Vacas que ${textoPeriodo}${textoTrabajos} y pasaron más de ${TOLERANCIA_PARTO} días de su fecha sin parto anotado.`, estado: 'abierta', cerradaEn: null,
      }, equipoDe(datos)));
      await recargar();
      avisar(true, `Jornada «${nombre}» creada con ${num(ids.length)} vacas. Ábrela desde JORNADAS Y CAMPAÑAS › Manga.`);
    } catch (e) {
      avisar(false, 'No se creó la jornada: ' + api.textoError(e));
    } finally {
      setGuardando(false);
    }
  };

  const excel = () => ({
    nombre: nombreArchivo('Cumplimiento de partos', hoy),
    datos: excelCumplimiento({ titulo: `Vacas que ${textoPeriodo}${textoTrabajos}`, hoy, resumen: r, porTitulo: POR.find((x) => x.k === por)!.t, desglose, vacas: visibles.length || !lista.length ? visibles : lista, toro: (t) => toros.texto(t) }),
  });

  const guardarAborto = async (fechaTxt: string, nota: string) => {
    if (!aborto) return;
    const f = leerFecha(fechaTxt);
    if (!f || f === 'error') { avisar(false, 'Escribe la fecha del aborto como dd/mm/aaaa.'); return; }
    setGuardando(true);
    try {
      await api.guardarTrabajos(datosAnotados([{ animalId: aborto.animalId, fecha: f, tipo: 'aborto', texto: 'Aborto', nota: nota.trim() || `Debía parir el ${fmt(aborto.esperado)}: confirmado como aborto`, resultado: 'Aborto' }], 'Cumplimiento de partos', 'anotar_aborto', impDe(datos), equipoDe(datos)));
      await recargar();
      avisar(true, `Aborto anotado el ${fmt(f)}: queda en su hoja de vida reproductiva (REPRODUCCIÓN) y cuenta para las candidatas a descarte.`);
      setAborto(null);
    } catch (e) {
      avisar(false, 'No se guardó el aborto: ' + api.textoError(e));
    } finally {
      setGuardando(false);
    }
  };

  const tarjeta = (k: ResultadoParto | 'todas', etiqueta: string, valor: number, detalle: string, clase = '') => (
    <button className={'tarjeta dato tile ' + clase + (abierta && ver === k ? ' sel' : '')} onClick={() => { if (!abierta) { setAbierta(true); setVer(k); } else setVer(ver === k ? 'todas' : k); }} aria-pressed={abierta && ver === k}>
      <span className="etiqueta">{etiqueta}</span><span className="valor">{num(valor)}</span><span className="detalle">{detalle}</span>
    </button>
  );
  const pct = (k: ResultadoParto | 'parieron') => `${num(r.pct[k], 1)} %`;

  return (
    <div className="tarjeta cumplimiento" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div className="filtros-partos">
        <div className="desplegable" style={{ flex: '1 1 520px' }}>
          <span className="etiqueta-seccion">Debían parir en</span>
          <div className="meses-cump" role="group" aria-label="Mes del parto probable">
            {meses.viejos.length > 0 && (
              <select aria-label="Meses anteriores" value={periodo.t === 'mes' && meses.viejos.includes(periodo.mes) ? periodo.mes : ''} onChange={(e) => { if (e.currentTarget.value) setPeriodo({ t: 'mes', mes: e.currentTarget.value }); }}>
                <option value="">Antes…</option>
                {meses.viejos.map((m) => <option key={m} value={m}>{mesTxt(m)} ({num(meses.n.get(m) ?? 0)})</option>)}
              </select>
            )}
            {meses.lista.map((m) => (
              <button key={m} className={'boton chico mes' + (periodo.t === 'mes' && periodo.mes === m ? ' activo' : '') + (meses.n.get(m) ? '' : ' sin')} aria-pressed={periodo.t === 'mes' && periodo.mes === m} title={`${mesTxt(m)}: ${num(meses.n.get(m) ?? 0)} debían parir`} onClick={() => setPeriodo({ t: 'mes', mes: m })}>
                {mesCorto(m)}<span className="n">{num(meses.n.get(m) ?? 0)}</span>
              </button>
            ))}
            <button className={'boton chico' + (periodo.t === 'rango' ? ' activo' : '')} aria-pressed={periodo.t === 'rango'} onClick={() => setPeriodo({ t: 'rango' })}>Entre dos fechas…</button>
            <button className={'boton chico' + (periodo.t === 'todas' ? ' activo' : '')} aria-pressed={periodo.t === 'todas'} onClick={() => setPeriodo({ t: 'todas' })}>Todas las fechas</button>
          </div>
        </div>
        {periodo.t === 'rango' && (
          <div className="desplegable">
            <span className="etiqueta-seccion">Desde · Hasta (parto probable)</span>
            <span className="fila" style={{ gap: 6 }}>
              <input type="text" value={desdeTxt} onChange={(e) => setDesdeTxt(e.currentTarget.value)} placeholder="dd/mm/aaaa" aria-label="Desde" style={{ width: 110 }} />
              <input type="text" value={hastaTxt} onChange={(e) => setHastaTxt(e.currentTarget.value)} placeholder="dd/mm/aaaa" aria-label="Hasta" style={{ width: 110 }} />
            </span>
            {errorFecha && <span className="error-txt">Escribe las fechas como dd/mm/aaaa.</span>}
          </div>
        )}
        <Desplegable titulo="Trabajos que las preñaron" opciones={opcionesTrabajo} sel={trabajos} cambiar={setTrabajos} />
      </div>

      <div className="fila" style={{ gap: 10, alignItems: 'baseline', flexWrap: 'wrap' }}>
        <h2 style={{ margin: 0 }}>{num(r.total)} {r.total === 1 ? 'vaca' : 'vacas'} {textoPeriodo}</h2>
        <span className="muted">{textoTrabajos.slice(3)}{r.porResultado.baja ? ` · sin contar ${num(r.porResultado.baja)} con baja` : ''}</span>
        <span style={{ flex: 1 }} />
        {(trabajos.length > 0 || ver !== 'todas') && <button className="boton chico" onClick={() => { setTrabajos([]); setVer('todas'); }}>Quitar filtros</button>}
      </div>

      {r.total > 0 && (
        <div className="barra-cump" role="img" aria-label={RESULTADOS.filter((k) => k !== 'baja').map((k) => `${CORTO[k]}: ${r.porResultado[k]}`).join(', ')}>
          {RESULTADOS.filter((k) => k !== 'baja' && r.porResultado[k]).map((k) => (
            <span key={k} className={'seg ' + CLASE[k]} style={{ flexGrow: r.porResultado[k] }} title={`${CORTO[k]}: ${num(r.porResultado[k])} (${pct(k)})`}>{r.pct[k] >= 6 ? `${num(r.porResultado[k])}` : ''}</span>
          ))}
        </div>
      )}

      <div className="rejilla">
        {tarjeta('todas', 'Debían parir', r.total, r.porResultado.baja ? `+ ${num(r.porResultado.baja)} con baja (no cuentan)` : 'Preñeces confirmadas')}
        {tarjeta('vivo', 'Parieron', r.parieron, `${pct('parieron')} · ${num(r.porResultado.vivo)} vivos · ${num(r.porResultado.muerta)} muertos al nacer`, 'verde')}
        {tarjeta('muerta', 'Cría muerta al nacer', r.porResultado.muerta, pct('muerta'))}
        {tarjeta('aborto', 'Abortos', r.porResultado.aborto, `${pct('aborto')} · anotados o detectados`)}
        {tarjeta('plazo', 'Pendientes en plazo', r.porResultado.plazo, `${pct('plazo')} · hasta ${TOLERANCIA_PARTO} días después de su fecha`)}
        {tarjeta('atrasada', 'Atrasadas', r.porResultado.atrasada, `${pct('atrasada')} · sin parto anotado: ¿aborto o cría muerta?`, r.porResultado.atrasada ? 'rojo' : '')}
      </div>

      {atrasadas.length > 0 && (
        <div className="aviso-atrasadas">
          <span><strong>{num(atrasadas.length)} {atrasadas.length === 1 ? 'vaca atrasada' : 'vacas atrasadas'}</strong>: pasaron más de {TOLERANCIA_PARTO} días de su fecha y no tienen parto anotado. No se cuentan como aborto hasta que lo confirmes: registra el parto o anota el aborto en cada una.</span>
          <span className="fila" style={{ gap: 8, flexWrap: 'wrap' }}>
            <button className="boton chico" disabled={guardando || !sinAviso.length} onClick={() => void dejarAvisos()} title="Sale arriba de su ficha la próxima vez que pase por la manga">
              {sinAviso.length ? `Avisar en la manga (${num(sinAviso.length)})` : 'Todas tienen el aviso en la manga'}
            </button>
            <button className="boton chico" disabled={guardando} onClick={() => void crearJornada()}>Crear una jornada para revisarlas</button>
            {(ver !== 'atrasada' || !abierta) && <button className="boton chico primario" onClick={() => { setAbierta(true); setVer('atrasada'); }}>Ver solo las atrasadas</button>}
          </span>
        </div>
      )}

      {aborto && <DialogoAborto f={aborto} hoy={hoy} guardando={guardando} cerrar={() => setAborto(null)} guardar={guardarAborto} />}

      {!abierta && (
        <div className="fila" style={{ gap: 10, alignItems: 'center' }}>
          <button className="boton chico" onClick={() => setAbierta(true)}>Ver cada vaca y el desglose por trabajo, toro o tropa</button>
          <span className="muted">o toca un número de arriba.</span>
        </div>
      )}
      {abierta && (<>
      <div className="fila" style={{ gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
        <h3 style={{ margin: 0 }}>{ver === 'todas' ? 'Cada vaca' : TEXTO_RESULTADO[ver]}</h3>
        <span className="muted">Tocando un número de arriba se ve solo eso.</span>
        <span style={{ flex: 1 }} />
        <BotonExcel armar={excel} />
      </div>
      <TablaDatos filas={lista} clave={(p) => p.id} alFiltrar={setVisibles} animal={(p) => p.a} vacio="Ninguna vaca con estos filtros." filaClase={(p) => (p.resultado === 'atrasada' ? 'fila-atrasada' : '')} columnas={[
        { titulo: 'Debía parir', valor: (p) => p.esperado, celda: (p) => <><strong>{fmt(p.esperado)}</strong>{p.aprox && <span className="suave" title="Sin servicio anotado: fecha estimada"> aprox.</span>}</> },
        { titulo: 'Madre (chip)', valor: (p) => p.a.eid || registroDe(p.a), celda: (p) => <ChipAnimal a={p.a} /> },
        { titulo: 'Resultado', valor: (p) => CORTO[p.resultado], celda: (p) => <PildoraResultado r={p.resultado} /> },
        { titulo: 'Qué pasó', valor: (p) => p.detalle, ancho: 300 },
        { titulo: 'Fecha', valor: (p) => p.fechaResultado ?? '' },
        { titulo: 'Días de atraso', num: true, valor: (p) => p.atraso ?? '', clase: (p) => (p.atraso ? 'resultado mal' : '') },
        { titulo: 'Tropa', valor: (p) => p.a.lote },
        { titulo: 'Servicio', valor: (p) => p.servicio ?? '' },
        { titulo: 'Método', valor: (p) => p.metodo, celda: (p) => <MarcaMetodo m={p.metodo} /> },
        { titulo: 'Trabajo', valor: (p) => p.programa },
        { titulo: 'Toro', valor: (p) => (p.toro ? toros.texto(p.toro) : '') },
        { titulo: 'Raza esperada', valor: (p) => p.raza },
        { titulo: 'Diagnóstico', valor: (p) => p.diagnostico ?? '', celda: (p) => (p.diagnostico ? fmt(p.diagnostico) : <span className="suave">{p.fuente === 'ficha' ? 'De la ficha' : ''}</span>) },
        {
          titulo: '', sinFiltro: true, valor: () => '', celda: (p) => (p.a.estado === 'Activo' && (p.resultado === 'atrasada' || p.resultado === 'plazo') ? (
            <span className="fila" style={{ gap: 6, flexWrap: 'nowrap' }}>
              <button className="boton chico primario" style={{ whiteSpace: 'nowrap' }} onClick={() => registrar(p.animalId)}>Registrar parto</button>
              <button className="boton chico" style={{ whiteSpace: 'nowrap' }} onClick={() => setAborto(p)}>Anotar aborto</button>
            </span>
          ) : null),
        },
      ]} />
      {visibles.length !== lista.length && <span className="muted">Con los filtros de las columnas se ven {num(visibles.length)} de {num(lista.length)}.</span>}

      <div className="fila" style={{ gap: 10, alignItems: 'center', flexWrap: 'wrap', marginTop: 6 }}>
        <h3 style={{ margin: 0 }}>Por</h3>
        <div className="pestanas" role="tablist">
          {POR.map((x) => <button key={x.k} role="tab" aria-selected={por === x.k} className={por === x.k ? 'activa' : ''} onClick={() => setPor(x.k)}>{x.t}</button>)}
        </div>
      </div>
      <TablaDatos filas={desglose} clave={(d) => d.clave} sinCuenta alto="none" columnas={[
        { titulo: POR.find((x) => x.k === por)!.t, valor: (d) => d.clave },
        { titulo: 'Debían parir', num: true, valor: (d) => d.r.total },
        { titulo: 'Parieron', num: true, valor: (d) => d.r.parieron },
        { titulo: '% parieron', num: true, valor: (d) => d.r.pct.parieron, celda: (d) => `${num(d.r.pct.parieron, 1)} %` },
        { titulo: 'Ternero vivo', num: true, valor: (d) => d.r.porResultado.vivo },
        { titulo: 'Cría muerta al nacer', num: true, valor: (d) => d.r.porResultado.muerta },
        { titulo: 'Abortos', num: true, valor: (d) => d.r.porResultado.aborto },
        { titulo: 'En plazo', num: true, valor: (d) => d.r.porResultado.plazo },
        { titulo: 'Atrasadas', num: true, valor: (d) => d.r.porResultado.atrasada, clase: (d) => (d.r.porResultado.atrasada ? 'resultado mal' : '') },
        { titulo: 'Con baja', num: true, valor: (d) => d.r.porResultado.baja },
      ]} />
      <p className="muted" style={{ margin: 0 }}>
        Cada preñez sale de la hoja de vida: un servicio con diagnóstico de preñez, la gestación estimada al palpar o la ficha (preñada con parto probable).
        Fecha esperada = servicio + 290 días (transferencia + 283). Parió = cría en el inventario con esta madre o parto registrado aquí, hasta 60 días antes o 90 después de la fecha.
        Aborto = anotado, o detectado (salió vacía antes de poder parir, o se volvió a servir). Una vaca que salió vacía cerca de su fecha y no tiene parto anotado queda atrasada hasta que lo confirmes.
      </p>
      {plegado && <button className="boton chico" style={{ alignSelf: 'flex-start' }} onClick={() => { setAbierta(false); setVer('todas'); }}>Ocultar la lista de cada vaca</button>}
      </>)}
    </div>
  );
}

function DialogoAborto({ f, hoy, guardando, cerrar, guardar }: { f: FilaCumplimiento; hoy: string; guardando: boolean; cerrar: () => void; guardar: (fecha: string, nota: string) => void }) {
  const [fecha, setFecha] = useState(fmt(hoy));
  const [nota, setNota] = useState('');
  return (
    // 23/11/2026: flota en el centro de la pantalla (antes se abría arriba de la lista y, desde más abajo, parecía que el
    // botón no hacía nada)
    <div className="fondo-flotante" onClick={(e) => { if (e.target === e.currentTarget) cerrar(); }}>
    <div className="panel raya flotante" style={{ display: 'flex', flexDirection: 'column', gap: 8, borderLeftColor: 'var(--rojo)' }} role="dialog" aria-label="Anotar aborto">
      <div className="fila" style={{ gap: 8, alignItems: 'center' }}><strong>Anotar aborto ·</strong> <ChipAnimal a={f.a} sinLapiz /> <span className="muted">debía parir el {fmt(f.esperado)}</span></div>
      <div className="fila" style={{ gap: 10, flexWrap: 'wrap', alignItems: 'flex-end' }}>
        <label className="campo">Fecha del aborto (o de hoy si no se sabe)<input type="text" autoFocus value={fecha} onChange={(e) => setFecha(e.currentTarget.value)} placeholder="dd/mm/aaaa" aria-label="Fecha del aborto" style={{ width: 120 }} /></label>
        <label className="campo ancho" style={{ flex: 1 }}>Nota (opcional)<input value={nota} onChange={(e) => setNota(e.currentTarget.value)} placeholder="Qué se vio, si se palpó vacía…" aria-label="Nota del aborto" /></label>
        <button className="boton primario" disabled={guardando} onClick={() => guardar(fecha, nota)}>{guardando ? 'Guardando…' : 'Guardar el aborto'}</button>
        <button className="boton" onClick={cerrar}>Cancelar</button>
      </div>
    </div>
    </div>
  );
}
