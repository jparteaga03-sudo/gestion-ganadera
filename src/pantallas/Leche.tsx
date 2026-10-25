// PRODUCCIÓN LECHERA: los controles lecheros de cada vaca (mañana, tarde y total del día). Salen de la hoja LECHERÍA de tu
// Excel (se pasan una vez) y de la manga con el bastón (jornada «Control lechero»). El resumen de cada control (vacas en
// producción, totales, promedios y rangos de litros) lo calcula la app: no se copia el cuadro del Excel.
import { useMemo, useState } from 'react';
import type { FilaEnlazada, PlanillaLeche } from '../../packages/reglas/src/leche.ts';
import { ESTADO_PRODUCCION, ESTADO_SECA, enlazarLeche, estadisticaVaca, eventosDeLeche, leerPlanillaLeche, rangosExclusivos, resumirControles } from '../../packages/reglas/src/leche.ts';
import { fmt } from '../../packages/reglas/src/texto.ts';
import type { Datos, Pantalla } from '../App.tsx';
import * as api from '../datos/api.ts';
import { datosLeche } from '../datos/convertir.ts';
import { conBaja } from '../datos/identidad.ts';
import type { Animal, EventoTrabajo } from '../datos/tipos.ts';
import { leerLibro } from '../importar/leerExcel.ts';
import { num } from '../util.ts';
import TablaDatos from '../componentes/TablaDatos.tsx';
import { GraficoBarras, GraficoLinea } from '../componentes/Graficos.tsx';
import { ChipAnimal, coincideAnimal, puntajeAnimal, textoAnimal } from './Identidad.tsx';
import { Buscador, descripcionAnimal } from './repro/comun.tsx';
import { aLeche, LecheDeVaca, litrosTxt } from './leche/comun.tsx';

interface Props {
  datos: Datos;
  ir: (p: Pantalla, alerta?: string) => void;
  recargar: () => Promise<void>;
}

type Pestana = 'panel' | 'vacas' | 'controles' | 'hoja';

export default function Leche({ datos, ir, recargar }: Props) {
  const [pestana, setPestana] = useState<Pestana>('panel');
  const [pasar, setPasar] = useState(false);
  const [aviso, setAviso] = useState<{ ok: boolean; t: string } | null>(null);
  const [sel, setSel] = useState<string | null>(null);
  const porId = useMemo(() => new Map(datos.animales.map((a) => [a.id, a])), [datos.animales]);
  const leche = useMemo(() => datos.trabajos.filter((e) => e.tipo === 'leche'), [datos.trabajos]);
  const porVaca = useMemo(() => {
    const m = new Map<string, EventoTrabajo[]>();
    for (const e of leche) m.set(e.animalId, [...(m.get(e.animalId) ?? []), e]);
    return m;
  }, [leche]);
  const controles = useMemo(() => resumirControles(leche.map(aLeche)), [leche]);
  const imp = datos.importaciones.find((i) => i.id === datos.info?.ultimaImportacion?.id) ?? datos.importaciones[0] ?? null;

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
        {avisoCaja}
        <PasarLeche datos={datos} volver={leche.length ? () => setPasar(false) : undefined} guardar={async (evs) => {
          try {
            const r = await api.guardarTrabajos(datosLeche(evs, imp, { cabanaId: datos.info?.cabanaId ?? 'el-reino', dispositivoId: datos.info?.dispositivoId ?? '' }));
            await recargar();
            setPasar(false);
            setPestana('panel');
            setAviso({ ok: true, t: `Guardados ${num(r.insertados)} controles lecheros.${r.anulados ? ` Los que se habían pasado antes (${num(r.anulados)}) quedaron anulados.` : ''}` });
          } catch (err) {
            setAviso({ ok: false, t: 'No se guardó nada: ' + api.textoError(err) });
          }
        }} />
      </div>
    );
  }

  const u = controles[controles.length - 1];
  const filasVacas = [...porVaca.entries()].map(([id, evs]) => {
    const st = estadisticaVaca(evs.map(aLeche));
    return { id, a: porId.get(id), st, ultimo: st.ultimo };
  }).filter((x) => x.a);
  const ultimosLitros = u ? leche.filter((e) => e.fecha === u.fecha && e.texto === ESTADO_PRODUCCION).map((e) => e.valor ?? 0) : [];
  const ranking = filasVacas.filter((x) => x.ultimo?.fecha === u?.fecha && x.ultimo?.texto === ESTADO_PRODUCCION).sort((x, y) => (y.ultimo?.valor ?? 0) - (x.ultimo?.valor ?? 0));

  const elegido = sel ? porId.get(sel) ?? null : null;
  return (
    <div className="pagina">
      <div className="fila" style={{ justifyContent: 'space-between', alignItems: 'baseline' }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          <h1>PRODUCCIÓN LECHERA</h1>
          <span className="muted">{num(controles.length)} controles de {num(porVaca.size)} vacas{u ? ` · el último el ${fmt(u.fecha)}` : ''}. Del Excel (hoja LECHERÍA) y de la manga (jornada «Control lechero»).</span>
        </div>
        <div className="fila" style={{ gap: 8 }}>
          <button className="boton chico" onClick={() => ir('jornada')}>Nuevo control con el bastón</button>
          <button className="boton chico" onClick={() => { setAviso(null); setPasar(true); }}>Volver a pasar el Excel…</button>
        </div>
      </div>
      {avisoCaja}
      <div className="pestanas" role="tablist">
        {([['panel', 'Panel'], ['vacas', 'Vacas'], ['controles', 'Controles'], ['hoja', 'Hoja de una vaca']] as [Pestana, string][]).map(([p, t]) => (
          <button key={p} role="tab" aria-selected={pestana === p} className={pestana === p ? 'activa' : ''} onClick={() => setPestana(p)}>{t}</button>
        ))}
      </div>

      {pestana === 'panel' && u && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div className="rejilla">
            <div className="tarjeta dato"><span className="etiqueta">Producción del último control</span><span className="valor">{litrosTxt(u.total)}</span><span className="detalle">{fmt(u.fecha)} · mañana {litrosTxt(u.totalAm)} · tarde {litrosTxt(u.totalPm)}</span></div>
            <div className="tarjeta dato"><span className="etiqueta">Vacas en producción</span><span className="valor">{num(u.enProduccion)}</span><span className="detalle">{num(u.secas)} secas en ese control</span></div>
            <div className="tarjeta dato"><span className="etiqueta">Promedio por vaca</span><span className="valor">{litrosTxt(u.promedio)}</span><span className="detalle">por día · mañana {litrosTxt(u.promedioAm)} · tarde {litrosTxt(u.promedioPm)}</span></div>
            <div className="tarjeta dato"><span className="etiqueta">12 litros o más</span><span className="valor">{num(u.rangos.desde12)}</span><span className="detalle">{num(u.rangos.menos2)} vacas con menos de 2 litros</span></div>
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
              <GraficoBarras titulo={`Vacas por litros al día · control del ${fmt(u.fecha)}`} unidad="vacas" barras={rangosExclusivos(ultimosLitros)} />
            </div>
            <div className="tarjeta" style={{ flex: '1 1 380px', display: 'flex', flexDirection: 'column', gap: 8 }}>
              <h2>De la más a la menos productiva ({fmt(u.fecha)})</h2>
              <TablaDatos alto="300px" sinCuenta filas={ranking} clave={(x) => x.id} alFila={(x) => { setSel(x.id); setPestana('hoja'); }} columnas={[
                { titulo: 'N.º', num: true, valor: (x) => ranking.indexOf(x) + 1 },
                { titulo: 'Vaca', valor: (x) => textoAnimal(x.a!), celda: (x) => <ChipAnimal a={x.a!} /> },
                { titulo: 'Raza', valor: (x) => x.a!.raza },
                { titulo: 'Litros', num: true, valor: (x) => x.ultimo?.valor ?? null, celda: (x) => litrosTxt(x.ultimo?.valor) },
              ]} />
            </div>
          </div>
        </div>
      )}

      {pestana === 'vacas' && (
        <div className="tarjeta" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <TablaDatos filas={filasVacas.sort((x, y) => (y.st.promedio ?? -1) - (x.st.promedio ?? -1))} clave={(x) => x.id} alFila={(x) => { setSel(x.id); setPestana('hoja'); }} columnas={[
            { titulo: 'Vaca', valor: (x) => textoAnimal(x.a!), celda: (x) => <ChipAnimal a={x.a!} /> },
            { titulo: 'Raza', valor: (x) => x.a!.raza },
            { titulo: 'Tropa', valor: (x) => x.a!.lote },
            { titulo: 'Estado', valor: (x) => x.a!.estado },
            { titulo: 'Último control', valor: (x) => x.ultimo?.fecha ?? '', celda: (x) => fmt(x.ultimo?.fecha) },
            { titulo: 'Estado en el control', valor: (x) => x.ultimo?.texto ?? '', clase: (x) => (x.ultimo?.texto === ESTADO_SECA ? 'resultado falta' : '') },
            { titulo: 'Litros (último)', num: true, valor: (x) => x.ultimo?.valor ?? null, celda: (x) => litrosTxt(x.ultimo?.valor) },
            { titulo: 'Promedio en producción', num: true, valor: (x) => x.st.promedio, celda: (x) => litrosTxt(x.st.promedio) },
            { titulo: 'Máximo', num: true, valor: (x) => x.st.maximo, celda: (x) => litrosTxt(x.st.maximo) },
            { titulo: 'Controles', num: true, valor: (x) => x.st.controles },
          ]} />
          <span className="suave">Ordenadas por su promedio en producción. Toca una para ver su hoja.</span>
        </div>
      )}

      {pestana === 'controles' && (
        <div className="tarjeta" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <TablaDatos sinCuenta filas={[...controles].reverse()} clave={(c) => c.fecha} columnas={[
            { titulo: 'Fecha', valor: (c) => c.fecha, celda: (c) => <strong>{fmt(c.fecha)}</strong> },
            { titulo: 'En producción', num: true, valor: (c) => c.enProduccion },
            { titulo: 'Secas', num: true, valor: (c) => c.secas },
            { titulo: 'Total mañana', num: true, valor: (c) => c.totalAm, celda: (c) => litrosTxt(c.totalAm) },
            { titulo: 'Total tarde', num: true, valor: (c) => c.totalPm, celda: (c) => litrosTxt(c.totalPm) },
            { titulo: 'Total del día', num: true, valor: (c) => c.total, celda: (c) => <strong>{litrosTxt(c.total)}</strong> },
            { titulo: 'Promedio vaca/día', num: true, valor: (c) => c.promedio, celda: (c) => litrosTxt(c.promedio) },
            { titulo: '< 2 L', num: true, valor: (c) => c.rangos.menos2 },
            { titulo: '< 5 L', num: true, valor: (c) => c.rangos.menos5 },
            { titulo: '≥ 5 L', num: true, valor: (c) => c.rangos.desde5 },
            { titulo: '≥ 8 L', num: true, valor: (c) => c.rangos.desde8 },
            { titulo: '≥ 10 L', num: true, valor: (c) => c.rangos.desde10 },
            { titulo: '≥ 12 L', num: true, valor: (c) => c.rangos.desde12 },
          ]} />
          <span className="suave">Solo cuentan las vacas en producción. Los litros escritos como texto en el Excel («7.2») también se suman.</span>
        </div>
      )}

      {pestana === 'hoja' && <HojaVaca datos={datos} porVaca={porVaca} elegido={elegido} setSel={setSel} />}
    </div>
  );
}

function HojaVaca({ datos, porVaca, elegido, setSel }: { datos: Datos; porVaca: Map<string, EventoTrabajo[]>; elegido: Animal | null; setSel: (id: string) => void }) {
  const [q, setQ] = useState('');
  const encontrados = useMemo(() => {
    const base = q.trim() ? datos.animales.filter((a) => coincideAnimal(a, q)) : datos.animales.filter((a) => porVaca.has(a.id));
    return base.sort((x, y) => (q.trim() ? puntajeAnimal(x, q) - puntajeAnimal(y, q) : 0) || Number(porVaca.has(y.id)) - Number(porVaca.has(x.id))).slice(0, 80);
  }, [q, datos.animales, porVaca]);
  const a = elegido ?? (encontrados.length === 1 ? encontrados[0] : null);
  return (
    <div className="repro-hoja">
      <div className="tarjeta repro-lista">
        <Buscador q={q} setQ={setQ} autoFocus />
        <div className="lista-animales">
          {encontrados.map((x) => (
            <button key={x.id} className={a?.id === x.id ? 'sel' : ''} onClick={() => setSel(x.id)}>
              <ChipAnimal a={x} sinLapiz />
              <span className="suave" style={{ textAlign: 'right' }}>{x.raza}<br />{porVaca.get(x.id)?.length ?? 0} controles</span>
            </button>
          ))}
        </div>
      </div>
      <div className="tarjeta">
        {!a && <p className="muted" style={{ margin: 0 }}>Elige una vaca de la lista.</p>}
        {a && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div><h2><ChipAnimal a={a} grande /></h2><span className="muted">{descripcionAnimal(a)}{conBaja(a) ? ` · ${a.estado}` : ''}</span></div>
            <LecheDeVaca eventos={porVaca.get(a.id) ?? []} />
          </div>
        )}
      </div>
    </div>
  );
}

/** Pasar los controles de la hoja LECHERÍA: se elige el Excel, se ve qué entendió la app y se guarda. */
function PasarLeche({ datos, volver, guardar }: { datos: Datos; volver?: () => void; guardar: (evs: ReturnType<typeof eventosDeLeche>) => Promise<void> }) {
  const [p, setP] = useState<PlanillaLeche | null>(null);
  const [archivo, setArchivo] = useState('');
  const [error, setError] = useState('');
  const [guardando, setGuardando] = useState(false);
  const enlazadas: FilaEnlazada[] = useMemo(() => (p ? enlazarLeche(p.filas, datos.animales) : []), [p, datos.animales]);
  const evs = useMemo(() => (p ? eventosDeLeche(p, enlazadas) : []), [p, enlazadas]);
  const porId = useMemo(() => new Map(datos.animales.map((a) => [a.id, a])), [datos.animales]);
  const elegir = async (f: File | undefined) => {
    if (!f) return;
    setError('');
    setArchivo(f.name);
    try {
      const r = leerPlanillaLeche(leerLibro(await f.arrayBuffer()));
      if (!r) { setP(null); setError('Ese archivo no tiene una hoja LECHERÍA con columnas de chip y de pesaje.'); return; }
      setP(r);
    } catch (err) {
      setError('No se pudo leer el archivo: ' + api.textoError(err));
    }
  };
  const como = (k: string) => enlazadas.filter((f) => f.como === k).length;
  const sin = enlazadas.filter((f) => !f.animalId);
  const resumen = useMemo(() => resumirControles(evs.map((e) => ({ animalId: e.animal, fecha: e.fecha, valor: e.valor, texto: e.texto, datos: e.datos }))), [evs]);
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div className="fila" style={{ justifyContent: 'space-between', alignItems: 'baseline' }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          <h1>Pasar los controles lecheros de tu Excel</h1>
          <span className="muted">Elige tu Excel (el que tiene la hoja LECHERÍA). La app lee cada control por el título de sus columnas y te muestra lo que entendió antes de guardar.</span>
        </div>
        {volver && <button className="boton chico" onClick={volver}>Volver</button>}
      </div>
      <div className="caja-formulario">
        <input type="file" accept=".xlsx,.xls" onChange={(e) => void elegir(e.currentTarget.files?.[0])} />
        {archivo && <span className="suave">{archivo}</span>}
      </div>
      {error && <div className="aviso error"><span>{error}</span></div>}
      {p && (
        <>
          <div className="rejilla">
            <div className="tarjeta dato"><span className="etiqueta">Controles</span><span className="valor">{num(p.controles.length)}</span><span className="detalle">{p.controles.map((c) => fmt(c.fecha)).join(' · ')}</span></div>
            <div className="tarjeta dato"><span className="etiqueta">Vacas en la hoja</span><span className="valor">{num(p.filas.length)}</span><span className="detalle">{num(enlazadas.length - sin.length)} encontradas: {num(como('chip'))} por chip, {num(como('lomo'))} por lomo, {num(como('últimos 4 del chip'))} por los últimos 4</span></div>
            <div className="tarjeta dato"><span className="etiqueta">Sin encontrar</span><span className="valor" style={{ color: sin.length ? 'var(--rojo)' : undefined }}>{num(sin.length)}</span><span className="detalle">no se guardan (revisa el chip o el lomo)</span></div>
            <div className="tarjeta dato"><span className="etiqueta">Litros escritos como texto</span><span className="valor">{num(p.textosComoNumero)}</span><span className="detalle">se leen igual (en tu Excel, SUMA no los cuenta)</span></div>
          </div>
          <div className="tarjeta" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <h2>Así queda cada control</h2>
            <TablaDatos sinCuenta filas={resumen} clave={(c) => c.fecha} columnas={[
              { titulo: 'Fecha', valor: (c) => c.fecha, celda: (c) => fmt(c.fecha) },
              { titulo: 'En producción', num: true, valor: (c) => c.enProduccion },
              { titulo: 'Secas', num: true, valor: (c) => c.secas },
              { titulo: 'Total del día', num: true, valor: (c) => c.total, celda: (c) => litrosTxt(c.total) },
              { titulo: 'Promedio vaca/día', num: true, valor: (c) => c.promedio, celda: (c) => litrosTxt(c.promedio) },
            ]} />
          </div>
          {sin.length > 0 && (
            <div className="tarjeta" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <h2>Vacas que no se encontraron ({num(sin.length)})</h2>
              <TablaDatos sinCuenta filas={sin} clave={(f) => String(f.fila)} columnas={[
                { titulo: 'Fila', num: true, valor: (f) => f.fila },
                { titulo: 'Chip', valor: (f) => f.chip },
                { titulo: 'Lomo', valor: (f) => f.lomo },
                { titulo: 'Raza', valor: (f) => f.raza },
              ]} />
              <span className="suave">Si murieron o se vendieron, búscalas en BAJAS; si no, corrige el chip o el lomo en tu Excel y vuelve a pasarlo.</span>
            </div>
          )}
          <div className="tarjeta" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <h2>Encontradas por lomo o por los últimos 4 ({num(enlazadas.filter((f) => f.como && f.como !== 'chip').length)})</h2>
            <span className="suave">En tu hoja LECHERÍA muchos chips tienen 14 números (les falta uno). Revisa que la vaca sea la correcta, sobre todo si la raza no coincide.</span>
            <TablaDatos alto="260px" filas={enlazadas.filter((f) => f.como && f.como !== 'chip')} clave={(f) => String(f.fila)} columnas={[
              { titulo: 'Fila', num: true, valor: (f) => f.fila },
              { titulo: 'Chip en el Excel', valor: (f) => f.chip },
              { titulo: 'Lomo', valor: (f) => f.lomo },
              { titulo: 'Cómo', valor: (f) => f.como },
              { titulo: 'Raza en el Excel', valor: (f) => f.raza },
              { titulo: 'Raza en la app', valor: (f) => porId.get(f.animalId!)?.raza ?? '' },
              { titulo: 'Vaca en la app', valor: (f) => { const a = porId.get(f.animalId!); return a ? textoAnimal(a) : ''; }, celda: (f) => { const a = porId.get(f.animalId!); return a ? <ChipAnimal a={a} sinLapiz /> : '—'; } },
            ]} />
          </div>
          <div className="fila" style={{ gap: 8 }}>
            <button className="boton primario" disabled={guardando || !evs.length} onClick={async () => { setGuardando(true); await guardar(evs); setGuardando(false); }}>
              {guardando ? 'Guardando…' : `Guardar ${num(evs.length)} controles en la app`}
            </button>
            <span className="suave" style={{ alignSelf: 'center' }}>Si ya los habías pasado, se reemplazan (lo de la manga no se toca).</span>
          </div>
        </>
      )}
    </div>
  );
}
