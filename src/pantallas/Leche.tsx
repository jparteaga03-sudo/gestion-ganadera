// PRODUCCIÓN LECHERA por submódulos (v0.9): vacas en producción (con sus días en leche), vacas secas (y qué tan cerca
// están del parto), controles, hoja de la vaca, alertas (pico productivo y más de 90 días abiertos), panel y pasar el
// Excel. Los controles salen de la hoja LECHERÍA de tu Excel (se pasan una vez) y de la manga con el bastón (jornada
// «Control lechero»). Todos los submódulos se filtran por rango de fechas y por trabajos específicos.
import { useMemo, useState } from 'react';
import type { FiltroLeche } from '../../packages/reglas/src/leche.ts';
import { ESTADO_PRODUCCION, LIMITE_ABIERTOS, fechaReferencia, filtrarLeche, rangosExclusivos, resumirControles } from '../../packages/reglas/src/leche.ts';
import { fmt } from '../../packages/reglas/src/texto.ts';
import type { Datos, Pantalla } from '../App.tsx';
import * as api from '../datos/api.ts';
import { datosLeche } from '../datos/convertir.ts';
import { num } from '../util.ts';
import type { NombreDibujo, Tarjeta } from '../componentes/Dibujos.tsx';
import { CabeceraSub, Submodulos } from '../componentes/Dibujos.tsx';
import TablaDatos from '../componentes/TablaDatos.tsx';
import { GraficoBarras, GraficoLinea } from '../componentes/Graficos.tsx';
import { ChipAnimal, textoAnimal } from './Identidad.tsx';
import { aLeche, litrosTxt } from './leche/comun.tsx';
import { Controles, HojaVaca } from './leche/Controles.tsx';
import type { QuitarDeControl } from './leche/Controles.tsx';
import { abrirInformeLeche } from './leche/informe.ts';
import type { OpcionTrabajo } from './leche/Filtro.tsx';
import { BarraFiltro, SIN_FILTRO, hayFiltro, textoFiltro } from './leche/Filtro.tsx';
import { PasarLeche } from './leche/Pasar.tsx';
import type { TipoAlerta } from './leche/Vacas.tsx';
import { AlertasLeche, VacasProduccion, VacasSecas } from './leche/Vacas.tsx';
import type { FilaVaca } from './leche/estado.ts';
import { contextos, vacasLeche } from './leche/estado.ts';
import { BotonTrabajoAislado } from './aislados/AccionesAnimal.tsx';
import { competenciaDe } from '../datos/aislados.ts';

interface Props {
  datos: Datos;
  ir: (p: Pantalla, alerta?: string) => void;
  recargar: () => Promise<void>;
  /** Desde INICIO: «pico» o «abiertas» abre las alertas. */
  vistaInicial?: string;
}

type Vista = 'hub' | 'produccion' | 'secas' | 'controles' | 'hoja' | 'alertas' | 'panel';

const SUBS: { k: Vista; t: string; dibujo: NombreDibujo; color: string }[] = [
  { k: 'produccion', t: 'Vacas en producción', dibujo: 'leche', color: '#15807A' },
  { k: 'secas', t: 'Vacas secas', dibujo: 'parto', color: '#8A5A2B' },
  { k: 'controles', t: 'Controles', dibujo: 'calendario', color: '#1F4E9A' },
  { k: 'hoja', t: 'Hoja de la vaca', dibujo: 'lupa', color: '#1c5d7a' },
  { k: 'alertas', t: 'Alertas: pico y días abiertos', dibujo: 'alerta', color: '#B42318' },
  { k: 'panel', t: 'Panel y resumen', dibujo: 'campana-trabajo', color: '#334155' },
];

export default function Leche({ datos, ir, recargar, vistaInicial }: Props) {
  const inicialAlerta = vistaInicial === 'pico' || vistaInicial === 'abiertas';
  const [vista, setVista] = useState<Vista>(inicialAlerta ? 'alertas' : 'hub');
  const [tipoAlerta, setTipoAlerta] = useState<TipoAlerta>(vistaInicial === 'abiertas' ? 'abiertas' : 'pico');
  const [pasar, setPasar] = useState(false);
  const [aviso, setAviso] = useState<{ ok: boolean; t: string } | null>(null);
  const [sel, setSel] = useState<string | null>(null);
  const [f, setF] = useState<FiltroLeche>(SIN_FILTRO);
  const hoy = datos.hoy;
  const porId = useMemo(() => new Map(datos.animales.map((a) => [a.id, a])), [datos.animales]);
  const leche = useMemo(() => datos.trabajos.filter((e) => e.tipo === 'leche'), [datos.trabajos]);
  const filtrada = useMemo(() => filtrarLeche(leche, f), [leche, f]);
  const ref = fechaReferencia(f, hoy);
  const ctx = useMemo(() => contextos(datos), [datos.animales, datos.partos, datos.eventos]);
  const filas = useMemo(() => vacasLeche(datos, filtrada, ref), [datos.animales, datos.partos, datos.eventos, filtrada, ref]);
  const filasHoy = useMemo(() => vacasLeche(datos, leche, hoy), [datos.animales, datos.partos, datos.eventos, leche, hoy]);
  const opciones: OpcionTrabajo[] = useMemo(() => {
    const m = new Map<string, OpcionTrabajo>();
    for (const e of leche) {
      const t = e.trabajo || 'Sin trabajo';
      const o = m.get(t) ?? { t, fecha: e.fecha, n: 0 };
      o.n++;
      if (e.fecha && (!o.fecha || e.fecha > o.fecha)) o.fecha = e.fecha;
      m.set(t, o);
    }
    for (const j of datos.jornadas) if (j.actividades.leche && !m.has(j.nombre)) m.set(j.nombre, { t: j.nombre, fecha: j.fecha, n: 0 });
    return [...m.values()].sort((a, b) => (b.fecha ?? '').localeCompare(a.fecha ?? ''));
  }, [leche, datos.jornadas]);
  const imp = datos.importaciones.find((i) => i.id === datos.info?.ultimaImportacion?.id) ?? datos.importaciones[0] ?? null;
  const quitados = useMemo(() => { try { return new Set<string>(JSON.parse(datos.info?.lecheQuitados ?? '[]')); } catch { return new Set<string>(); } }, [datos.info?.lecheQuitados]);
  const quitar: QuitarDeControl = async (evs, motivo) => {
    const nuevos = new Set(quitados);
    for (const e of evs) nuevos.add(`${e.animalId}|${e.fecha}`);
    try {
      const r = await api.guardarTrabajos({ cuando: new Date().toISOString().slice(0, 19), usuario: '', importacion_id: '', eventos: [], anular_origen: '', accion: 'quitar_de_control', anular_ids: evs.map((e) => e.id), motivo, leche_quitados: JSON.stringify([...nuevos]) });
      await recargar();
      setAviso({ ok: true, t: `${num(r.anulados)} ${r.anulados === 1 ? 'vaca quitada' : 'vacas quitadas'} del control (motivo: ${motivo}).` });
    } catch (err) {
      setAviso({ ok: false, t: 'No se quitó: ' + api.textoError(err) });
      throw err;
    }
  };

  if (!datos.animales.length || !imp) {
    return (
      <div className="pagina">
        <div className="tarjeta vacio">
          <h2>Todavía no hay animales</h2>
          <p className="muted" style={{ maxWidth: 560, margin: 0 }}>Importa tu Excel; después pasas aquí los controles de la hoja LECHERÍA.</p>
          <button className="boton primario" onClick={() => ir('importar')}>Importar mi base de Excel</button>
        </div>
      </div>
    );
  }

  const avisoCaja = aviso && <div className={'aviso ' + (aviso.ok ? 'ok' : 'error')} onClick={() => setAviso(null)}><strong>{aviso.t}</strong></div>;
  if (pasar || !leche.length) {
    return (
      <div className="pagina ancha">
        {leche.length > 0 && <CabeceraSub modulo="Producción lechera" titulo="Pasar el Excel (hoja LECHERÍA)" dibujo="excel" color="#4a5868" volver={() => setPasar(false)} />}
        {avisoCaja}
        <PasarLeche datos={datos} quitados={quitados} volver={leche.length ? () => setPasar(false) : undefined} guardar={async (evs0) => {
          // las vacas que quitaste de un control no vuelven a ese control
          const evs = evs0.filter((e) => !quitados.has(`${e.animal}|${e.fecha}`));
          try {
            const r = await api.guardarTrabajos(datosLeche(evs, imp, { cabanaId: datos.info?.cabanaId ?? 'el-reino', dispositivoId: datos.info?.dispositivoId ?? '' }));
            await recargar();
            setPasar(false);
            setVista('hub');
            setAviso({ ok: true, t: `Guardados ${num(r.insertados)} controles lecheros.${r.anulados ? ` Los que se habían pasado antes (${num(r.anulados)}) quedaron anulados.` : ''}` });
          } catch (err) {
            setAviso({ ok: false, t: 'No se guardó nada: ' + api.textoError(err) });
          }
        }} />
      </div>
    );
  }

  const abrir = (id: string) => { setSel(id); setVista('hoja'); };
  const sub = SUBS.find((x) => x.k === vista);
  if (vista !== 'hub' && sub) {
    return (
      <div className="pagina">
        <CabeceraSub modulo="Producción lechera" titulo={sub.t} dibujo={sub.dibujo} color={sub.color} volver={() => setVista('hub')}>
          <button className="boton chico" onClick={() => ir('jornada', 'nueva')}>Nuevo control con el bastón</button>
        </CabeceraSub>
        {avisoCaja}
        <BarraFiltro f={f} setF={setF} opciones={opciones} hoy={hoy} controles={new Set(filtrada.map((e) => e.fecha)).size} />
        {ref !== hoy && <span className="suave">Días en leche y alertas calculados al {fmt(ref)} (fin del rango elegido).</span>}
        {vista === 'produccion' && <VacasProduccion filas={filas} abrir={abrir} />}
        {vista === 'secas' && <VacasSecas filas={filas} hoy={ref} abrir={abrir} />}
        {vista === 'controles' && <Controles datos={datos} leche={filtrada} porId={porId} ctx={ctx} abrir={abrir} quitar={quitar} />}
        {vista === 'hoja' && <HojaVaca datos={datos} filas={filas} leche={filtrada} ctx={ctx} elegido={sel ? porId.get(sel) ?? null : null} setSel={setSel} quitar={quitar} />}
        {vista === 'alertas' && <AlertasLeche filas={filas} abrir={abrir} tipo={tipoAlerta} setTipo={setTipoAlerta} />}
        {vista === 'panel' && <Panel leche={filtrada} filas={filas} abrir={abrir} irA={setVista} />}
      </div>
    );
  }

  // hub: las líneas de cada tarjeta, con los números de hoy
  const controles = resumirControles(leche.map(aLeche));
  const u = controles[controles.length - 1];
  const ordeno = filasHoy.filter((x) => x.v.estado === 'produccion' || x.v.estado === 'parida');
  const secas = filasHoy.filter((x) => x.v.estado === 'seca');
  const paren30 = secas.filter((x) => x.v.diasAlParto !== null && x.v.diasAlParto <= 30).length;
  const pico = filasHoy.filter((x) => x.v.pico).length;
  const abiertas = filasHoy.filter((x) => x.v.abiertaMas90).length;
  const dels = ordeno.map((x) => x.v.del).filter((d): d is number => d !== null);
  const linea: Record<Vista, string> = {
    hub: '',
    produccion: `${num(ordeno.length)} vacas${dels.length ? ` · ${num(Math.round(dels.reduce((a, b) => a + b, 0) / dels.length))} días en leche en promedio` : ''}${u ? ` · ${litrosTxt(u.total)} el ${fmt(u.fecha)}` : ''}`,
    secas: `${num(secas.length)} secas · ${num(paren30)} paren en 30 días`,
    controles: `${num(controles.length)} controles${u ? ` · El último el ${fmt(u.fecha)}` : ''}`,
    hoja: 'Busca una vaca: su curva, días en leche y cada control',
    alertas: `${num(pico)} en su pico · ${num(abiertas)} con más de ${LIMITE_ABIERTOS} días abiertas`,
    panel: 'Totales, promedios, rangos de litros y ranking',
  };
  const tarjetas: Tarjeta[] = SUBS.map((x) => ({
    t: x.t, dibujo: x.dibujo, color: x.color, n: linea[x.k],
    insignia: x.k === 'alertas' && pico + abiertas ? num(pico + abiertas) : x.k === 'secas' && paren30 ? num(paren30) : undefined,
    alerta: x.k === 'alertas' ? abiertas > 0 : undefined,
    ir: () => { setAviso(null); if (x.k === 'alertas') setTipoAlerta(abiertas && !pico ? 'abiertas' : 'pico'); setVista(x.k); },
  }));
  tarjetas.push({ t: 'Pasar el Excel', dibujo: 'excel', color: '#4a5868', n: `${num(leche.filter((e) => e.origen.startsWith('Leche · Excel')).length)} controles pasados · Volver a pasar`, ir: () => { setAviso(null); setPasar(true); } });
  return (
    <div className="pagina">
      <div className="fila" style={{ justifyContent: 'space-between', alignItems: 'baseline' }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          <h1>PRODUCCIÓN LECHERA</h1>
          <span className="muted">{num(controles.length)} controles de {num(new Set(leche.map((e) => e.animalId)).size)} vacas{u ? ` · El último el ${fmt(u.fecha)}` : ''}. Del Excel (hoja LECHERÍA) y de la manga (jornada «Control lechero»).{hayFiltro(f) ? ` Filtro: ${textoFiltro(f)}.` : ''}</span>
        </div>
        <div className="fila" style={{ gap: 6 }}>
          <BotonTrabajoAislado datos={datos} recargar={recargar} competencia={competenciaDe('leche')!} />
          {u && <button className="boton chico primario" onClick={() => abrirInformeLeche(datos, u.fecha)}>Informe del último control (PDF)</button>}
          <button className="boton chico" onClick={() => ir('jornada', 'nueva')}>Nuevo control con el bastón</button>
        </div>
      </div>
      {avisoCaja}
      <Submodulos tarjetas={tarjetas} />
    </div>
  );
}

function Panel({ leche, filas, abrir, irA }: { leche: Datos['trabajos']; filas: FilaVaca[]; abrir: (id: string) => void; irA: (v: Vista) => void }) {
  const controles = useMemo(() => resumirControles(leche.map(aLeche)), [leche]);
  const u = controles[controles.length - 1];
  if (!u) return <div className="tarjeta"><p className="muted" style={{ margin: 0 }}>Ningún control en el filtro.</p></div>;
  const ultimosLitros = leche.filter((e) => e.fecha === u.fecha && e.texto === ESTADO_PRODUCCION).map((e) => e.valor ?? 0);
  const ranking = filas.filter((x) => x.v.ultimo?.fecha === u.fecha && x.v.estado === 'produccion').sort((x, y) => (y.v.ultimo?.valor ?? 0) - (x.v.ultimo?.valor ?? 0));
  const pico = filas.filter((x) => x.v.pico).length;
  const abiertas = filas.filter((x) => x.v.abiertaMas90).length;
  const paren = filas.filter((x) => x.v.estado === 'seca' && x.v.diasAlParto !== null && x.v.diasAlParto <= 30).length;
  const boton = { textAlign: 'left', cursor: 'pointer', font: 'inherit' } as const;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div className="rejilla">
        <div className="tarjeta dato"><span className="etiqueta">Producción del último control</span><span className="valor">{litrosTxt(u.total)}</span><span className="detalle">{fmt(u.fecha)} · Mañana {litrosTxt(u.totalAm)} · Tarde {litrosTxt(u.totalPm)}</span></div>
        <button className="tarjeta dato" style={boton} onClick={() => irA('produccion')}><span className="etiqueta">Vacas en producción</span><span className="valor">{num(u.enProduccion)}</span><span className="detalle">{num(u.secas)} secas en ese control</span></button>
        <div className="tarjeta dato"><span className="etiqueta">Promedio por vaca</span><span className="valor">{litrosTxt(u.promedio)}</span><span className="detalle">Por día · Mañana {litrosTxt(u.promedioAm)} · Tarde {litrosTxt(u.promedioPm)}</span></div>
        <button className="tarjeta dato" style={boton} onClick={() => irA('alertas')}><span className="etiqueta">Alertas</span><span className="valor" style={{ color: abiertas ? 'var(--rojo)' : undefined }}>{num(pico + abiertas)}</span><span className="detalle">{num(pico)} en su pico · {num(abiertas)} con más de {LIMITE_ABIERTOS} días abiertas</span></button>
        <button className="tarjeta dato" style={boton} onClick={() => irA('secas')}><span className="etiqueta">Secas que paren en 30 días</span><span className="valor">{num(paren)}</span><span className="detalle">{num(u.rangos.desde12)} vacas con 12 litros o más</span></button>
      </div>
      <div className="fila" style={{ alignItems: 'stretch' }}>
        <div className="tarjeta" style={{ flex: '1 1 380px' }}>
          <GraficoLinea titulo="Producción total por control (litros por día)" unidad="L" desdeCero puntos={controles.map((c) => ({ fecha: c.fecha, valor: c.total, detalle: `${fmt(c.fecha)}: ${litrosTxt(c.total)} de ${num(c.enProduccion)} vacas` }))} />
        </div>
        <div className="tarjeta" style={{ flex: '1 1 380px' }}>
          <GraficoLinea titulo="Promedio por vaca en producción (litros por día)" unidad="L" desdeCero color="var(--acento)" puntos={controles.filter((c) => c.promedio !== null).map((c) => ({ fecha: c.fecha, valor: c.promedio!, detalle: `${fmt(c.fecha)}: ${litrosTxt(c.promedio)} por vaca` }))} />
        </div>
      </div>
      <div className="fila" style={{ alignItems: 'stretch' }}>
        <div className="tarjeta" style={{ flex: '1 1 380px' }}>
          <GraficoBarras titulo={`Vacas por litros al día · Control del ${fmt(u.fecha)}`} unidad="vacas" barras={rangosExclusivos(ultimosLitros)} />
        </div>
        <div className="tarjeta" style={{ flex: '1 1 380px', display: 'flex', flexDirection: 'column', gap: 8 }}>
          <h2>De la más a la menos productiva ({fmt(u.fecha)})</h2>
          <TablaDatos alto="300px" sinCuenta filas={ranking} clave={(x) => x.id} alFila={(x) => abrir(x.id)} columnas={[
            { titulo: 'N.º', num: true, valor: (x) => ranking.indexOf(x) + 1 },
            { titulo: 'Vaca', valor: (x) => textoAnimal(x.a), celda: (x) => <ChipAnimal a={x.a} /> },
            { titulo: 'Raza', valor: (x) => x.a.raza },
            { titulo: 'Días en leche', num: true, valor: (x) => x.v.del },
            { titulo: 'Litros', num: true, valor: (x) => x.v.ultimo?.valor ?? null, celda: (x) => litrosTxt(x.v.ultimo?.valor) },
          ]} />
        </div>
      </div>
    </div>
  );
}
