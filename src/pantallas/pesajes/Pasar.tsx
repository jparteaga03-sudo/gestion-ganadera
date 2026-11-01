// Pasar los pesos del Excel: cada columna de pesajes del INVENTARIO GENERAL ya importado (pesajes por fecha, peso de
// ingreso, peso al nacimiento, el Día 0 de las L.A. con su calificación y condición corporal, asistencias al destete) y,
// si se elige el archivo, PESAJES_DESTETES. Cuando el título no trae la fecha, el dueño la escribe y la app la recuerda.
import { useMemo, useState } from 'react';
import type { ComoPeso, EleccionPeso, EleccionesPesos, PlanillaDestetes } from '../../../packages/reglas/src/pesajes.ts';
import { TEXTO_COMO, enlazarDestetes, leerDestetes, pesosDelExcel, resumirTrabajosPesos } from '../../../packages/reglas/src/pesajes.ts';
import { fmt, toDate } from '../../../packages/reglas/src/texto.ts';
import type { Datos } from '../../App.tsx';
import * as api from '../../datos/api.ts';
import { datosTrabajos } from '../../datos/convertir.ts';
import type { Importacion } from '../../datos/tipos.ts';
import { leerLibro } from '../../importar/leerExcel.ts';
import { num } from '../../util.ts';
import TablaDatos from '../../componentes/TablaDatos.tsx';
import { rango } from '../repro/comun.tsx';
import { ChipAnimal } from '../Identidad.tsx';
import { conBaja } from '../../datos/identidad.ts';
import type { Animal } from '../../datos/tipos.ts';

interface Props {
  datos: Datos;
  imp: Importacion;
  hayDatos: boolean;
  volver?: () => void;
  listo: (r: { insertados: number; anulados: number; respaldo?: string | null }) => Promise<void>;
  fallo: (t: string) => void;
  /** v0.9.17: solo el Excel de pesajes de destetes (un archivo aparte del INVENTARIO GENERAL). */
  soloDestetes?: boolean;
}

/** Lo pasado del Excel de destetes se guarda con este origen: volver a pasar el INVENTARIO («Excel») no lo toca. */
export const ORIGEN_DESTETES = 'Destetes · Excel';
/** Lo de destetes pasado antes de la 0.9.17 junto con el INVENTARIO («Excel · hoja · título (columna X, fila N)»). */
export const esDesteteViejo = (origen: string) => /^Excel · .*, fila \d+\)$/.test(origen);

const COMOS: ComoPeso[] = ['PESO', 'CC', 'CALIF', 'ASIST', 'NAC', 'NO'];
/** El Excel de destetes solo trae pesos, condición y asistencias: la calificación del Día 0 no va ahí (IMG_60, v0.9.22). */
const COMOS_DESTETES: ComoPeso[] = COMOS.filter((k) => k !== 'CALIF');

/** Decisiones del 20/10/2026: el Día 0 de las L.A. fue el 19/10/2026 y el peso de ingreso de las donantes es del 14/08/2026. */
const FECHAS_SABIDAS: Record<string, string> = { dia0: '2026-10-19', ingreso: '2026-08-14' };

function leerPreferencias(txt: string | null | undefined): EleccionesPesos {
  if (!txt) return {};
  try {
    const x = JSON.parse(txt) as EleccionesPesos;
    return x && typeof x === 'object' ? x : {};
  } catch {
    return {};
  }
}

/** Casilla de fecha dd/mm/aaaa que guarda aaaa-mm-dd (o nada mientras esté incompleta). */
function CasillaFecha({ valor, cambiar, etiqueta }: { valor: string | null; cambiar: (f: string | null) => void; etiqueta: string }) {
  const [txt, setTxt] = useState(valor ? fmt(valor) : '');
  const ok = !txt.trim() || !!toDate(txt.trim());
  return (
    <input
      type="text" value={txt} placeholder="dd/mm/aaaa" aria-label={etiqueta} className={ok ? '' : 'invalido'} style={{ width: 110 }}
      onChange={(e) => { const t = e.currentTarget.value; setTxt(t); cambiar(toDate(t.trim())); }}
    />
  );
}

export function PasarPesos({ datos, imp, hayDatos, volver, listo, fallo, soloDestetes = false }: Props) {
  const animales = useMemo(
    () => datos.animales.filter((a) => a.importacionId === imp.id && a.origen.length).map((a) => ({ clave: a.id, origen: a.origen, nacimiento: a.nacimiento })),
    [datos.animales, imp.id],
  );
  const titulos = useMemo(() => (soloDestetes ? [] : imp.encabezados.titulos), [soloDestetes, imp.encabezados.titulos]);
  const [elecciones, setElecciones] = useState<EleccionesPesos>(() => {
    const pref = leerPreferencias(datos.info?.preferenciasPesos);
    // las fechas que ya sabemos, por si no se eligieron nunca
    const base = pesosDelExcel(titulos, [], { hoy: imp.fecha });
    for (const c of base.columnas) {
      if (!c.necesitaFecha || pref[c.clave]?.fecha) continue;
      const f = FECHAS_SABIDAS[c.grupo];
      if (f) pref[c.clave] = { como: pref[c.clave]?.como ?? c.sugerido, fecha: f };
    }
    return pref;
  });
  const [destetes, setDestetes] = useState<{ archivo: string; p: PlanillaDestetes | null; error: string } | null>(null);
  const [guardando, setGuardando] = useState(false);
  const enlace = useMemo(() => {
    if (!destetes?.p) return null;
    return enlazarDestetes(destetes.p, datos.animales.map((a) => ({
      clave: a.id, ternero: a.ternero, areteA: a.areteA, estado: a.estado, lote: a.lote,
      eid: a.eid, lomo: a.lomo, registros: [a.rgn, a.rgd, a.la].filter(Boolean), categoria: a.categoria,
    })));
  }, [destetes, datos.animales]);

  const leido = useMemo(() => {
    try {
      const r = pesosDelExcel(titulos, animales, { hoy: imp.fecha, elecciones, destetes: destetes?.p && enlace ? { p: destetes.p, enlace } : undefined });
      return { r, error: '' };
    } catch (err) {
      return { r: null, error: api.textoError(err) };
    }
  }, [animales, titulos, imp.fecha, elecciones, destetes, enlace]);
  const r = leido.r;
  const trabajos = useMemo(() => (r ? resumirTrabajosPesos(r.eventos.map((e, i) => ({ ...e, id: String(i) }))) : []), [r]);

  const elegir = (clave: string, x: Partial<EleccionPeso>, actual: EleccionPeso) => setElecciones((el) => ({ ...el, [clave]: { ...actual, ...x } }));

  async function elegirDestetes(f: File | undefined) {
    if (!f) return;
    try {
      const p = leerDestetes(leerLibro(await f.arrayBuffer()), imp.fecha);
      setDestetes({ archivo: f.name, p, error: p ? '' : 'Ese archivo no tiene una hoja con N° TERNERO y columnas PESO (dd/mm/aa).' });
    } catch (err) {
      setDestetes({ archivo: f.name, p: null, error: 'No se pudo leer el archivo: ' + api.textoError(err) });
    }
  }

  async function guardar() {
    if (!r) return;
    setGuardando(true);
    try {
      const equipo = { cabanaId: datos.info?.cabanaId ?? 'el-reino', dispositivoId: datos.info?.dispositivoId ?? '' };
      let d = datosTrabajos(r.eventos, imp, equipo, JSON.stringify(elecciones));
      if (soloDestetes) {
        // origen propio: volver a pasar el INVENTARIO no lo anula, y volver a pasar este archivo reemplaza solo lo suyo
        const { preferencias: _p, ...resto } = datosTrabajos(r.eventos.map((e) => ({ ...e, origen: e.origen.replace(/^Excel · /, ORIGEN_DESTETES + ' · ') })), imp, equipo, '');
        const viejos = datos.trabajos.filter((e) => esDesteteViejo(e.origen)).map((e) => e.id);
        d = { ...resto, anular_origen: ORIGEN_DESTETES, accion: 'pasar_pesos_destetes', ...(viejos.length ? { anular_ids: viejos, motivo: 'Reemplazado por el Excel de destetes pasado aparte' } : {}) } as typeof d;
      }
      const res = await api.guardarTrabajos(d);
      await listo(res);
    } catch (err) {
      fallo(api.textoError(err));
    } finally {
      setGuardando(false);
    }
  }

  const info = r?.info ?? {};
  const revisarDe = (clave: string): string[] => {
    const x = info[clave];
    if (!x) return [];
    return [
      x.asistencias ? `${num(x.asistencias)} ${x.como === 'ASIST' ? 'asistencias' : 'vinieron sin dato («ASISTENCIA», «SE PASÓ»): queda la asistencia'}` : '',
      x.sinVenir ? `${num(x.sinVenir)} «PENDIENTE», «FALTÓ» o «-»: no vinieron, no se guarda nada` : '',
      x.sinAnimal ? `${num(x.sinAnimal)} terneros no se encontraron en la base` : '',
      ...x.raros.map((y) => `«${y.valor}» (${num(y.n)}): fuera de rango o no se entiende, no se pasa`),
      x.min !== null ? `De ${num(x.min, 1).replace(',0', '')} a ${num(x.max ?? 0, 1).replace(',0', '')} · Promedio ${num(x.promedio ?? 0, 1)}` : '',
      Object.keys(x.calificaciones).length ? Object.entries(x.calificaciones).map(([k, n]) => `${k}: ${num(n)}`).join(' · ') : '',
    ].filter(Boolean);
  };
  const animalesCon = r ? new Set(r.eventos.map((e) => e.animal)).size : 0;
  const nPesos = r ? r.eventos.filter((e) => e.tipo === 'peso').length : 0;
  const nCalif = r ? r.eventos.filter((e) => e.tipo === 'calificacion').length : 0;
  const faltanFechas = r ? r.columnas.filter((c) => info[c.clave] && info[c.clave].como !== 'NO' && info[c.clave].como !== 'NAC' && info[c.clave].n > 0 && /escríbela/.test(info[c.clave].fechaTxt)).length : 0;
  const nEnlazados = enlace ? [...enlace.values()].filter((x) => x.clave).length : 0;
  const motivos = enlace ? [...enlace.values()].filter((x) => !x.clave).reduce((m, x) => m.set(x.como, (m.get(x.como) ?? 0) + 1), new Map<string, number>()) : null;
  const sinEnlazar = enlace && destetes?.p ? destetes.p.filas.filter((f) => !enlace.get(f.fila)?.clave).map((f) => f.ternero) : [];

  return (
    <div className="tarjeta" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        <h1>{soloDestetes ? (hayDatos ? 'Volver a pasar tu Excel de pesajes de destetes' : 'Pasar tu Excel de pesajes de destetes') : hayDatos ? 'Volver a pasar los pesos de tu Excel' : 'Pasar los pesos de tu Excel'}</h1>
        {soloDestetes ? (
          <p className="muted" style={{ margin: 0, maxWidth: 900 }}>
            Tu archivo de destetes es aparte del INVENTARIO GENERAL: un ternero por fila con sus pesos por fecha («PESO (20/10/2026)»). Cada ternero se
            busca por su N.º de ternero, su arete ASOCEBÚ, su registro, su lomo o los últimos 4 del chip. Volver a pasar el INVENTARIO no borra lo que pases
            aquí, y volver a pasar este archivo reemplaza solo lo suyo. Tu Excel no se toca.
          </p>
        ) : (
        <p className="muted" style={{ margin: 0, maxWidth: 900 }}>
          La app lee los pesajes de tu INVENTARIO GENERAL (importado el {fmt(imp.fecha)}): cada columna PESAJE con su fecha, el peso de ingreso de las
          donantes, el peso al nacimiento y el <strong>Día 0 de las L.A.</strong> (peso, condición corporal y calificación para el servicio, con sus notas).
          No hace falta volver a importar. Revisa cada columna y escribe la fecha donde el título no la trae. Tu Excel no se toca.
          {' '}El Excel de pesajes de destetes se pasa aparte (PESAJES › «Pasar el Excel de destetes…»).
        </p>
        )}
      </div>
      {leido.error && <div className="aviso error"><strong>No se pudieron leer los pesos</strong><span>{leido.error}</span></div>}
      {r && (
        <>
          <div className="rejilla">
            <div className="tarjeta dato"><span className="etiqueta">Pesos</span><span className="valor">{num(nPesos)}</span>
              <span className="detalle">De {num(animalesCon)} animales</span></div>
            {!soloDestetes && <div className="tarjeta dato"><span className="etiqueta">Calificaciones del Día 0</span><span className="valor">{num(nCalif)}</span>
              <span className="detalle">Buena, Regular, Refugo o Preñada</span></div>}
            <div className="tarjeta dato"><span className="etiqueta">Trabajos</span><span className="valor">{num(trabajos.length)}</span>
              <span className="detalle">Pesajes, Día 0, destetes…</span></div>
            <div className="tarjeta dato"><span className="etiqueta">Columnas sin fecha</span><span className="valor">{num(faltanFechas)}</span>
              <span className="detalle">{faltanFechas ? 'escribe la fecha para pasarlas' : 'todas tienen fecha'}</span></div>
          </div>

          {soloDestetes && <div className="caja-formulario">
            <strong>Archivo de pesajes de destetes</strong>
            <span className="muted">
              Un ternero por fila, con sus pesos por fecha y su condición corporal. La habilidad materna y el grupo o lote asignado no se guardan
              (decisión del 20/10/2026).
            </span>
            <label className="archivo">
              <input type="file" accept=".xlsx,.xls" onChange={(e) => elegirDestetes(e.currentTarget.files?.[0])} />
              <span className="boton">Elegir el archivo de pesajes de destetes…</span>
              <span className="nombre">{destetes?.archivo || 'Ningún archivo elegido'}</span>
            </label>
            {destetes?.error && <div className="aviso error"><span>{destetes.error}</span></div>}
            {destetes?.p && enlace && (
              <span>
                <strong>{num(nEnlazados)}</strong> de {num(destetes.p.filas.length)} terneros encontrados en tu base.
                {motivos && [...motivos.entries()].map(([t, n]) => <span key={t}> {num(n)}: {t}.</span>)}
                {sinEnlazar.length > 0 && <div className="suave">Sin enlazar: {sinEnlazar.slice(0, 40).join(', ')}{sinEnlazar.length > 40 ? '…' : ''}</div>}
              </span>
            )}
            {destetes?.p && enlace && <TernerosDelArchivo p={destetes.p} enlace={enlace} animales={datos.animales} />}
          </div>}

          <div>
            <h3 className="titulo-seccion">Columnas de tu Excel</h3>
            <TablaDatos alto="min(75vh, 900px)" porPagina={500} filas={r.columnas.filter((c) => info[c.clave])} clave={(c) => c.clave}
              filaClase={(c) => { const x = info[c.clave]; return x.guardados + x.asistencias === 0 && x.n > 0 && x.como === 'NO' ? 'fila-no-pasa' : ''; }}
              columnas={[
                { titulo: 'Columna', valor: (c) => (c.hoja !== 'INVENTARIO GENERAL' ? 'DESTETES · ' : '') + c.letra, clase: () => 'ident' },
                { titulo: 'Título en tu Excel', valor: (c) => c.titulo, celda: (c) => <>{c.titulo}{info[c.clave].ejemplos.length > 0 && <div className="suave">Ej.: {info[c.clave].ejemplos.join(' · ')}</div>}</> },
                {
                  titulo: 'Se guarda como', valor: (c) => TEXTO_COMO[info[c.clave].como], celda: (c) => {
                    const x = info[c.clave];
                    const actual: EleccionPeso = { como: x.como, fecha: elecciones[c.clave]?.fecha ?? null };
                    return (
                      <select value={x.como} onChange={(e) => elegir(c.clave, { como: e.currentTarget.value as ComoPeso }, actual)} aria-label={`Se guarda como (columna ${c.letra})`}>
                        {(soloDestetes && x.como !== 'CALIF' ? COMOS_DESTETES : COMOS).map((k) => <option key={k} value={k}>{TEXTO_COMO[k]}</option>)}
                      </select>
                    );
                  },
                },
                {
                  titulo: 'Fecha', valor: (c) => info[c.clave].fechaTxt, celda: (c) => {
                    const x = info[c.clave];
                    const actual: EleccionPeso = { como: x.como, fecha: elecciones[c.clave]?.fecha ?? null };
                    const pideFecha = x.como !== 'NO' && x.como !== 'NAC' && (c.necesitaFecha || !c.fechaTitulo);
                    return x.como === 'NO' ? <span className="suave">—</span> : pideFecha ? (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                        <CasillaFecha key={c.clave} valor={actual.fecha} cambiar={(f) => elegir(c.clave, { fecha: f }, actual)} etiqueta={`Fecha (columna ${c.letra})`} />
                        <span className="suave">{x.fechaTxt}</span>
                      </div>
                    ) : <span className="suave">{x.fechaTxt}</span>;
                  },
                },
                {
                  titulo: 'Animales', num: true, valor: (c) => info[c.clave].guardados + info[c.clave].asistencias, celda: (c) => {
                    const x = info[c.clave];
                    return <><strong>{num(x.guardados + x.asistencias)}</strong>{x.n !== x.guardados + x.asistencias && <div className="suave">De {num(x.n)} celdas</div>}</>;
                  },
                },
                {
                  titulo: 'Qué revisar', valor: (c) => revisarDe(c.clave).join(' · '), clase: () => 'revisar', celda: (c) => {
                    const x = info[c.clave];
                    return <>{revisarDe(c.clave).map((t) => <div key={t} className="suave">{t}</div>)}{x.guardados + x.asistencias > 0 && x.trabajo && <div className="trabajo">→ {x.trabajo}</div>}</>;
                  },
                },
              ]} />
            <p className="suave" style={{ margin: '8px 0 0' }}>
              La hoja PESAJES del INVENTARIO GENERAL no se usa (decisión del 20/10/2026). Un peso fuera de rango (menos de 20 kg o más de 1.300) no se pasa:
              se muestra para que lo revises en tu Excel. Las columnas del Día 0 (PESO, CC y EVALUACIÓN REPROD.) comparten la fecha: basta escribirla en una.
            </p>
          </div>

          <div>
            <h3 className="titulo-seccion">Así quedan los trabajos</h3>
            <TablaDatos sinCuenta alto="480px" filas={[...trabajos].reverse()} clave={(t) => t.nombre} columnas={[
              { titulo: 'Trabajo', valor: (t) => t.nombre, celda: (t) => <strong>{t.nombre}</strong> },
              { titulo: 'Fechas', valor: (t) => t.desde, celda: (t) => <>{rango(t.desde, t.hasta)}{t.aprox ? <div className="suave">{num(t.aprox)} con fecha aproximada</div> : null}</> },
              { titulo: 'Animales', num: true, valor: (t) => t.animales, celda: (t) => num(t.animales) },
              { titulo: 'Qué tiene', valor: (t) => [
                t.pesados ? `${num(t.pesados)} pesos (promedio ${num(t.promedio ?? 0, 1)} kg)` : '',
                t.conCc ? `${num(t.conCc)} condición corporal (promedio ${num(t.promedioCc ?? 0, 1)})` : '',
                Object.keys(t.calificaciones).length ? Object.entries(t.calificaciones).map(([k, n]) => `${k} ${num(n)}`).join(' · ') : '',
                Object.keys(t.asistencias).length ? Object.entries(t.asistencias).map(([k, n]) => `${k.toLowerCase()} ${num(n)}`).join(' · ') : '',
              ].filter(Boolean).join(' · ') },
            ]} />
          </div>

          <span className="suave">
            Antes de guardar se crea un respaldo.{hayDatos ? ' Lo que ya se pasó de este Excel se anula (no se borra) y se reemplaza por esto.' : ''} Cada peso queda en la
            hoja de vida del animal y alimenta «Último peso» y la ganancia diaria.
          </span>
          <div className="fila" style={{ gap: 8 }}>
            <button className="boton primario" onClick={guardar} disabled={guardando || !r.eventos.length}>
              {guardando ? 'Guardando…' : `Guardar los pesos en la app (${num(r.eventos.length)})`}
            </button>
            {volver && <button className="boton" onClick={volver} disabled={guardando}>Volver</button>}
          </div>
        </>
      )}
    </div>
  );
}

/**
 * Cada fila del archivo de destetes con el animal que se encontró (v0.9.18): cómo se encontró, los que no se encontraron
 * (en ámbar, con el porqué) y los que tienen baja (muertos, vendidos: en rojo; sus pesos se guardan igual, son su historia).
 */
function TernerosDelArchivo({ p, enlace, animales }: { p: PlanillaDestetes; enlace: Map<number, { clave: string | null; como: string }>; animales: Animal[] }) {
  const [ver, setVer] = useState<'todos' | 'sin' | 'baja' | 'otra'>('todos');
  const porId = useMemo(() => new Map(animales.map((a) => [a.id, a])), [animales]);
  const filas = useMemo(() => {
    const veces = new Map<string, number>();
    for (const f of p.filas) { const k = enlace.get(f.fila)?.clave; if (k) veces.set(k, (veces.get(k) ?? 0) + 1); }
    return p.filas.map((f) => {
      const en = enlace.get(f.fila);
      const a = en?.clave ? porId.get(en.clave) : undefined;
      return { fila: f.fila, escrito: f.ternero, a, como: en?.como ?? '', repetido: !!a && (veces.get(a.id) ?? 0) > 1 };
    });
  }, [p, enlace, porId]);
  const otra = (x: { a?: Animal; como: string }) => !!x.a && x.como !== 'N.º de ternero' && x.como !== 'arete ASOCEBÚ';
  const n = { sin: filas.filter((x) => !x.a).length, baja: filas.filter((x) => x.a && conBaja(x.a)).length, otra: filas.filter(otra).length };
  const vis = filas.filter((x) => ver === 'todos' || (ver === 'sin' ? !x.a : ver === 'baja' ? !!x.a && conBaja(x.a) : otra(x)));
  return (
    <details className="terneros-archivo" open={n.sin > 0 || n.baja > 0}>
      <summary>Ver cada ternero del archivo ({num(filas.length)}): {num(n.sin)} sin encontrar · {num(n.baja)} con baja (en rojo) · {num(n.otra)} encontrados por otro dato</summary>
      <div className="fila" style={{ gap: 8, margin: '8px 0' }}>
        <select value={ver} onChange={(e) => setVer(e.currentTarget.value as typeof ver)} aria-label="Ver terneros del archivo" style={{ maxWidth: 'none' }}>
          <option value="todos">Todos ({num(filas.length)})</option>
          <option value="sin">Sin encontrar ({num(n.sin)})</option>
          <option value="baja">Con baja: muertos, vendidos o descartados ({num(n.baja)})</option>
          <option value="otra">Encontrados por otro dato: chip, lomo, registro ({num(n.otra)})</option>
        </select>
      </div>
      <TablaDatos<(typeof filas)[number]>
        filas={vis} clave={(x) => String(x.fila)} alto="min(50vh, 460px)" animal={(x) => x.a}
        filaClase={(x) => (!x.a ? 'fila-sin-encontrar' : '')}
        columnas={[
          { titulo: 'Fila', num: true, valor: (x) => x.fila },
          { titulo: 'Escrito en tu Excel', valor: (x) => x.escrito, celda: (x) => <strong>{x.escrito}</strong> },
          { titulo: 'Animal', valor: (x) => x.a?.eid ?? '', celda: (x) => (x.a ? <ChipAnimal a={x.a} /> : <span className="suave">—</span>) },
          { titulo: 'Cómo se encontró', valor: (x) => (x.a ? x.como : 'Sin encontrar: ' + x.como), celda: (x) => (x.a ? <>{x.como}{x.repetido && <div className="rojo-txt">Está más de una vez en tu archivo</div>}</> : <span className="rojo-txt">No se encontró: {x.como}</span>) },
          { titulo: 'Categoría', valor: (x) => x.a?.categoria ?? '' },
          { titulo: 'Tropa', valor: (x) => x.a?.lote ?? '' },
          { titulo: 'Estado', valor: (x) => x.a?.estado ?? '' },
        ]}
      />
    </details>
  );
}
