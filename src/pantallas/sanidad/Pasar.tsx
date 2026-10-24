// Pasar lo sanitario del Excel: cada columna de vacunas, desparasitaciones, vitaminas, tratamientos y la prueba de
// brucelosis del INVENTARIO GENERAL ya importado (y, si se elige el archivo, la hoja TERNEROS), con lo que se entiende,
// de dónde sale la fecha, cuántos animales, qué revisar y «¿cuándo volver a aplicar?». El dueño corrige y guarda.
import { useMemo, useState } from 'react';
import type { Elecciones, EleccionColumna, PlanillaTerneros, TipoProducto } from '../../../packages/reglas/src/sanidad.ts';
import {
  COMO_ADAPTADOR, COMO_FECHA, COMO_NO, COMO_REPRO, TIPOS_PRODUCTO, eleccionesConLoGuardado, enlazarTerneros, leerTerneros, resumirTrabajosSanidad,
  sanidadDelExcel, textoComo, textoRepetir,
} from '../../../packages/reglas/src/sanidad.ts';
import { fmt } from '../../../packages/reglas/src/texto.ts';
import type { Datos } from '../../App.tsx';
import * as api from '../../datos/api.ts';
import { datosSanidad, inicioTrabajos, productosParaElegir } from '../../datos/convertir.ts';
import type { Importacion } from '../../datos/tipos.ts';
import { leerLibro } from '../../importar/leerExcel.ts';
import { num } from '../../util.ts';
import { rango } from '../repro/comun.tsx';
import { ElegirRepetir } from './comun.tsx';
import TablaDatos from '../../componentes/TablaDatos.tsx';

interface Props {
  datos: Datos;
  imp: Importacion;
  hayEventos: boolean;
  volver?: () => void;
  listo: (r: { insertados: number; anulados: number; productosNuevos: number; respaldo?: string | null }) => Promise<void>;
  fallo: (t: string) => void;
}

function leerPreferencias(txt: string | null | undefined): Elecciones {
  if (!txt) return {};
  try {
    const x = JSON.parse(txt) as Elecciones;
    return x && typeof x === 'object' ? x : {};
  } catch {
    return {};
  }
}

export function PasarSanidad({ datos, imp, hayEventos, volver, listo, fallo }: Props) {
  const elegibles = useMemo(() => productosParaElegir(datos.productos), [datos.productos]);
  const porClave = useMemo(() => new Map(elegibles.map((p) => [p.clave, p])), [elegibles]);
  const animales = useMemo(
    () => datos.animales.filter((a) => a.importacionId === imp.id && a.origen.length).map((a) => ({ clave: a.id, origen: a.origen })),
    [datos.animales, imp.id],
  );
  const opciones = {
    hoy: imp.fecha, inicio: inicioTrabajos(imp.mapa),
    tipoDe: (c: string) => porClave.get(c)?.tipo as TipoProducto | undefined, nombreDe: (c: string) => porClave.get(c)?.nombre ?? '',
  };
  // lo elegido la última vez y, encima, lo que ya está guardado (si se cambió en Refuerzos, no se pierde)
  const [elecciones, setElecciones] = useState<Elecciones>(() => {
    const pref = leerPreferencias(datos.info?.preferenciasSanidad);
    if (!datos.sanidad.length) return pref;
    const claveDe = new Map(datos.productos.map((p) => [p.id, p.clave]));
    const guardado = new Map<string, number | null>();
    for (const e of datos.sanidad) {
      if (!e.origen.startsWith('Excel')) continue;
      const k = e.trabajo + '|' + (claveDe.get(e.productoId) ?? '');
      if (!guardado.has(k) || (guardado.get(k) === null && e.repetirDias !== null)) guardado.set(k, e.repetirDias);
    }
    try {
      return eleccionesConLoGuardado(sanidadDelExcel(imp.encabezados, animales, { ...opciones, elecciones: pref }), pref, guardado);
    } catch {
      return pref;
    }
  });
  const [terneros, setTerneros] = useState<{ archivo: string; p: PlanillaTerneros | null; error: string } | null>(null);
  const [guardando, setGuardando] = useState(false);
  const enlace = useMemo(() => {
    if (!terneros?.p) return null;
    return enlazarTerneros(terneros.p, datos.animales.map((a) => ({ clave: a.id, ternero: a.ternero, raza: a.raza })));
  }, [terneros, datos.animales]);

  const leido = useMemo(() => {
    try {
      const r = sanidadDelExcel(imp.encabezados, animales, {
        ...opciones, elecciones, terneros: terneros?.p && enlace ? { p: terneros.p, enlace } : undefined,
      });
      return { r, error: '' };
    } catch (err) {
      return { r: null, error: api.textoError(err) };
    }
  }, [animales, imp, elecciones, porClave, terneros, enlace]);
  const r = leido.r;
  const trabajos = useMemo(() => (r ? resumirTrabajosSanidad(r.eventos.map((e, i) => ({ ...e, id: String(i) }))) : []), [r]);

  const elegir = (clave: string, x: Partial<EleccionColumna>, actual: EleccionColumna) => setElecciones((el) => ({ ...el, [clave]: { ...actual, ...x } }));

  async function elegirTerneros(f: File | undefined) {
    if (!f) return;
    try {
      const p = leerTerneros(leerLibro(await f.arrayBuffer(), ['TERNEROS']), imp.fecha);
      setTerneros({ archivo: f.name, p, error: p ? '' : 'Ese archivo no tiene la hoja TERNEROS con las columnas TERNERO N°, RAZA y las vacunas.' });
    } catch (err) {
      setTerneros({ archivo: f.name, p: null, error: 'No se pudo leer el archivo: ' + api.textoError(err) });
    }
  }

  async function guardar() {
    if (!r) return;
    setGuardando(true);
    try {
      const res = await api.guardarSanidad(datosSanidad(r.eventos, datos.productos, imp, {
        cabanaId: datos.info?.cabanaId ?? 'el-reino', dispositivoId: datos.info?.dispositivoId ?? '',
      }, JSON.stringify(elecciones)));
      await listo(res);
    } catch (err) {
      fallo(api.textoError(err));
    } finally {
      setGuardando(false);
    }
  }

  const info = r?.info ?? {};
  const suma = (k: 'invertidas' | 'aprox' | 'raros' | 'repetidos' | 'sinAnimal') =>
    Object.values(info).reduce((t, x) => t + (k === 'raros' ? x.raros.reduce((u, y) => u + y.n, 0) : x[k]), 0);
  const animalesCon = r ? new Set(r.eventos.map((e) => e.animal)).size : 0;
  const nEnlazados = enlace ? [...enlace.values()].filter((x) => x.clave).length : 0;
  const motivos = enlace ? [...enlace.values()].filter((x) => !x.clave).reduce((m, x) => m.set(x.como, (m.get(x.como) ?? 0) + 1), new Map<string, number>()) : null;

  return (
    <div className="tarjeta" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        <h1>{hayEventos ? 'Volver a pasar lo sanitario de tu Excel' : 'Pasar lo sanitario de tu Excel'}</h1>
        <p className="muted" style={{ margin: 0, maxWidth: 900 }}>
          La app lee las columnas de vacunas, desparasitaciones, vitaminas, tratamientos y la prueba de brucelosis de tu INVENTARIO GENERAL
          (importado el {fmt(imp.fecha)}): no hace falta volver a importarlo. Revisa cada columna: cómo se guarda (lo corriges en la lista),
          de dónde sale la fecha y <strong>cuándo volver a aplicar</strong>. Tu Excel no se toca.
        </p>
      </div>
      {leido.error && <div className="aviso error"><strong>No se pudo leer lo sanitario</strong><span>{leido.error}</span></div>}
      {r && (
        <>
          <div className="rejilla">
            <div className="tarjeta dato"><span className="etiqueta">Aplicaciones, tratamientos y pruebas</span><span className="valor">{num(r.eventos.length)}</span>
              <span className="detalle">cada ✔ de Adaptador Min y Vit son dos productos</span></div>
            <div className="tarjeta dato"><span className="etiqueta">Animales</span><span className="valor">{num(animalesCon)}</span>
              <span className="detalle">de {num(datos.animales.length)}</span></div>
            <div className="tarjeta dato"><span className="etiqueta">Trabajos sanitarios</span><span className="valor">{num(trabajos.length)}</span>
              <span className="detalle">jornadas, muestreo, tratamientos…</span></div>
            <div className="tarjeta dato"><span className="etiqueta">Fechas corregidas</span><span className="valor">{num(suma('invertidas'))}</span>
              <span className="detalle">día y mes invertidos por Excel</span></div>
            <div className="tarjeta dato"><span className="etiqueta">Fechas aproximadas</span><span className="valor">{num(suma('aprox'))}</span>
              <span className="detalle">el título solo dice el mes o faltaba la fecha</span></div>
          </div>

          <div className="caja-formulario">
            <strong>Hoja TERNEROS (opcional)</strong>
            <span className="muted">
              Tiene vacunas de terneros que no están en el INVENTARIO GENERAL (rabia de mayo y las de junio). Elige tu Excel del inventario para
              sumarlas: cada ternero se une por su N.º de ternero y raza, y lo que ya está en el inventario no se repite.
            </span>
            <label className="archivo">
              <input type="file" accept=".xlsx,.xls" onChange={(e) => elegirTerneros(e.currentTarget.files?.[0])} />
              <span className="boton">Elegir el Excel con la hoja TERNEROS…</span>
              <span className="nombre">{terneros?.archivo || 'Ningún archivo elegido'}</span>
            </label>
            {terneros?.error && <div className="aviso error"><span>{terneros.error}</span></div>}
            {terneros?.p && enlace && (
              <span>
                <strong>{num(nEnlazados)}</strong> de {num(terneros.p.filas.length)} terneros encontrados en tu base.
                {motivos && [...motivos.entries()].map(([t, n]) => <span key={t}> {num(n)}: {t}.</span>)}
              </span>
            )}
          </div>

          <div>
            <h3 className="titulo-seccion">Columnas de tu Excel</h3>
            <div className="tabla-pasar">
              <TablaDatos
                filas={r.columnas.filter((c) => info[c.clave]).map((c) => {
                  const x = info[c.clave];
                  const fija = c.sugerido === COMO_FECHA || c.sugerido === COMO_REPRO;
                  const actual: EleccionColumna = { como: x.como, repetir: elecciones[c.clave]?.repetir ?? null };
                  const esPrueba = porClave.get(c.sugerido)?.tipo === 'Prueba';
                  const opciones = esPrueba ? elegibles.filter((p) => p.tipo === 'Prueba') : elegibles.filter((p) => p.tipo !== 'Prueba');
                  const pasa = x.aplicados > 0;
                  const revisar = [
                    x.invertidas ? `${num(x.invertidas)} fechas con día y mes invertidos: se corrigen` : '',
                    x.aprox ? `${num(x.aprox)} con fecha aproximada` : '',
                    x.sinAplicar ? `${num(x.sinAplicar)} «PENDIENTE» o «NO»: no se aplicó` : '',
                    x.sinFecha ? `${num(x.sinFecha)} sin fecha` : '',
                    x.repetidos ? `${num(x.repetidos)} ya estaban en el INVENTARIO: no se repiten` : '',
                    x.lejanas.length ? `${num(x.lejanas.reduce((s, y) => s + y.n, 0))} con fecha lejos de las demás (revísalas en tu Excel): ${x.lejanas.slice(0, 4).map((y) => fmt(y.fecha) + (y.n > 1 ? ` (${num(y.n)})` : '')).join(', ')}${x.lejanas.length > 4 ? '…' : ''}` : '',
                    x.sinAnimal ? `${num(x.sinAnimal)} terneros no se encontraron` : '',
                    ...x.raros.map((y) => `«${y.valor}» (${num(y.n)}): no se entiende, no se pasa`),
                    x.resultados && Object.keys(x.resultados).length ? Object.entries(x.resultados).map(([k, n]) => `${k}: ${num(n)}`).join(' · ') : '',
                  ].filter(Boolean);
                  return { c, x, fija, actual, esPrueba, opciones, pasa, revisar };
                })}
                clave={(f) => f.c.clave}
                filaClase={(f) => (!f.fija && !f.pasa && f.x.n > 0 && f.x.como === COMO_NO ? 'fila-no-pasa' : '')}
                columnas={[
                  { titulo: 'Columna', valor: (f) => (f.c.hoja === 'TERNEROS' ? 'TERNEROS · ' : '') + f.c.letra, clase: () => 'ident' },
                  { titulo: 'Título en tu Excel', valor: (f) => f.c.titulo, celda: (f) => <>{f.c.titulo}{f.x.ejemplos.length > 0 && <div className="suave">ej.: {f.x.ejemplos.join(' · ')}</div>}</> },
                  {
                    titulo: 'Se guarda como', valor: (f) => (f.fija ? textoComo(f.c.sugerido) : f.x.como === COMO_NO ? 'No pasar' : f.x.como === COMO_ADAPTADOR ? 'Adaptador Min + Adaptador Vit' : (porClave.get(f.x.como)?.nombre ?? f.x.como)),
                    celda: (f) => (f.fija ? <span className="suave">{textoComo(f.c.sugerido)}</span> : (
                      <select value={f.x.como} onChange={(e) => elegir(f.c.clave, { como: e.currentTarget.value }, f.actual)} aria-label={`Se guarda como (columna ${f.c.letra})`}>
                        {(f.esPrueba ? [] : TIPOS_PRODUCTO.filter((t) => t !== 'Prueba')).map((t) => (
                          <optgroup key={t} label={t}>
                            {f.opciones.filter((p) => p.tipo === t).map((p) => <option key={p.clave} value={p.clave}>{p.nombre}</option>)}
                            {t === 'Vitamina o mineral' && <option value={COMO_ADAPTADOR}>Adaptador Min + Adaptador Vit (dos productos)</option>}
                          </optgroup>
                        ))}
                        {f.esPrueba && f.opciones.map((p) => <option key={p.clave} value={p.clave}>{p.nombre}</option>)}
                        <option value={COMO_NO}>No pasar</option>
                      </select>
                    )),
                  },
                  {
                    titulo: '¿Cuándo volver a aplicar?', valor: (f) => (f.fija || f.x.como === COMO_NO ? '' : f.x.repetirDe ? `Como en la ${f.x.repetirDe}` : textoRepetir(f.actual.repetir ?? null)),
                    celda: (f) => (f.fija || f.x.como === COMO_NO ? <span className="suave">—</span> : f.x.repetirDe ? <span className="suave">Como en la {f.x.repetirDe} (mismo trabajo)</span> : (
                      <ElegirRepetir key={f.c.clave + String(f.actual.repetir)} valor={f.actual.repetir} cambiar={(v) => elegir(f.c.clave, { repetir: v }, f.actual)} />
                    )),
                  },
                  {
                    titulo: 'Animales', num: true, valor: (f) => (f.fija ? f.x.n : f.x.aplicados),
                    celda: (f) => <>{f.fija ? num(f.x.n) : <strong>{num(f.x.aplicados)}</strong>}{!f.fija && f.x.n !== f.x.aplicados && <div className="suave">de {num(f.x.n)} celdas</div>}</>,
                  },
                  {
                    titulo: 'Fecha y qué revisar', valor: (f) => [f.x.fechaTxt, ...f.revisar].join(' · '), clase: () => 'revisar',
                    celda: (f) => <><div>{f.x.fechaTxt}</div>{f.revisar.map((t) => <div key={t} className="suave">{t}</div>)}{f.pasa && f.x.trabajo && <div className="trabajo">→ {f.x.trabajo}</div>}</>,
                  },
                ]}
              />
            </div>
            <p className="suave" style={{ margin: '8px 0 0' }}>
              No se usan la hoja «1» (el Hemolab y el Albendazol que ya están en las columnas CY y DC del INVENTARIO) ni la hoja VAC. Y TRATAM.
              (copia anterior: el INVENTARIO GENERAL tiene todo). «¿Cuándo volver a aplicar?» se guarda con cada aplicación y arma los refuerzos;
              si lo dejas sin recordatorio, lo puedes anotar después en SANIDAD › Refuerzos.
            </p>
          </div>

          <div>
            <h3 className="titulo-seccion">Así quedan los trabajos sanitarios</h3>
            <TablaDatos
              filas={[...trabajos].reverse()} clave={(t) => t.nombre} alto="50vh"
              columnas={[
                { titulo: 'Trabajo', valor: (t) => t.nombre, celda: (t) => <strong>{t.nombre}</strong> },
                { titulo: 'Fechas', valor: (t) => t.desde ?? '', celda: (t) => <>{rango(t.desde, t.hasta)}{t.aprox ? <div className="suave">{num(t.aprox)} con fecha aproximada</div> : null}</> },
                { titulo: 'Animales', valor: (t) => t.animales, celda: (t) => num(t.animales), num: true },
                {
                  titulo: 'Productos',
                  valor: (t) => (t.pruebas
                    ? Object.entries(t.pruebas).map(([k, n]) => `${k} ${num(n)}`).join(' · ')
                    : t.porProducto.map((p) => `${porClave.get(p.producto)?.nombre ?? p.producto} ${num(p.animales)}`).join(' · ')),
                },
              ]}
            />
          </div>

          <span className="suave">
            Antes de guardar se crea un respaldo.{hayEventos ? ' Lo que ya se pasó de este Excel se anula (no se borra) y se reemplaza por esto.' : ''} Los
            productos nuevos quedan en SANIDAD › Productos para anotar su dosis y su retiro de leche y carne.
          </span>
          <div className="fila" style={{ gap: 8 }}>
            <button className="boton primario" onClick={guardar} disabled={guardando || !r.eventos.length}>
              {guardando ? 'Guardando…' : `Guardar lo sanitario en la app (${num(r.eventos.length)})`}
            </button>
            {volver && <button className="boton" onClick={volver} disabled={guardando}>Volver</button>}
          </div>
        </>
      )}
    </div>
  );
}
