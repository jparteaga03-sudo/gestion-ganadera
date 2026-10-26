import { useState } from 'react';
import type { CampoInventario, ColumnaDetectada, Mapa } from '../../packages/reglas/src/columnas.ts';
import { letraColumna } from '../../packages/reglas/src/columnas.ts';
import { fmt, s } from '../../packages/reglas/src/texto.ts';
import type { Libro } from '../../packages/reglas/src/texto.ts';
import type { ResultadoImportacion } from '../../packages/reglas/src/importador.ts';
import { importar, ErrorImportacion } from '../../packages/reglas/src/importador.ts';
import { hoyLocal } from '../../packages/reglas/src/texto.ts';
import type { Datos, Pantalla } from '../App.tsx';
import * as api from '../datos/api.ts';
import { filasParaGuardar } from '../datos/convertir.ts';
import type { ResultadoGuardar } from '../datos/tipos.ts';
import { HOJAS_ASOCEBU, HOJAS_INVENTARIO, leerLibro } from '../importar/leerExcel.ts';
import TablaDatos from '../componentes/TablaDatos.tsx';
import { fechaHora, num, ordenarConteo, tamano } from '../util.ts';

interface Props {
  datos: Datos;
  ir: (p: Pantalla, alerta?: string) => void;
  recargar: () => Promise<void>;
  hayCambiosSinGuardar: boolean;
}

type Paso = 'elegir' | 'leyendo' | 'columnas' | 'revisar' | 'guardando' | 'listo';

export default function Importar({ datos, ir, recargar, hayCambiosSinGuardar }: Props) {
  const [inv, setInv] = useState<File | null>(null);
  const [aso, setAso] = useState<File | null>(null);
  const [paso, setPaso] = useState<Paso>('elegir');
  const [error, setError] = useState('');
  const [res, setRes] = useState<ResultadoImportacion | null>(null);
  const [guardado, setGuardado] = useState<ResultadoGuardar | null>(null);
  const [libros, setLibros] = useState<{ inv: Libro; aso: Libro | null } | null>(null);
  const [elegidas, setElegidas] = useState<Partial<Mapa<CampoInventario>>>({});
  const previos = datos.info?.total ?? 0;

  /** Vuelve a leer con las columnas elegidas a mano (es rápido: los libros ya están leídos). */
  function cambiarColumna(campo: CampoInventario, indice: number | null) {
    if (!libros) return;
    const nuevas = { ...elegidas, [campo]: indice };
    try {
      setRes(importar(libros.inv, libros.aso, { hoy: hoyLocal(), columnas: nuevas }));
      setElegidas(nuevas);
      setError('');
    } catch (err) {
      setError(err instanceof ErrorImportacion ? err.message : api.textoError(err));
    }
  }

  async function revisar() {
    if (!inv) return;
    setError('');
    setPaso('leyendo');
    // deja que la pantalla muestre «Leyendo…» antes del trabajo pesado
    await new Promise((r) => setTimeout(r, 30));
    try {
      const libroInv = leerLibro(await inv.arrayBuffer(), HOJAS_INVENTARIO);
      const libroAso = aso ? leerLibro(await aso.arrayBuffer(), HOJAS_ASOCEBU) : null;
      if (aso && libroAso && !Object.keys(libroAso).length) {
        throw new ErrorImportacion('El archivo de ASOCEBÚ no tiene las hojas GIROLANDO, NELORE ni GYR.');
      }
      setLibros({ inv: libroInv, aso: libroAso });
      setElegidas({});
      setRes(importar(libroInv, libroAso, { hoy: hoyLocal() }));
      setPaso('columnas');
    } catch (err) {
      setError(err instanceof ErrorImportacion ? err.message : 'No se pudo leer el archivo: ' + api.textoError(err));
      setPaso('elegir');
    }
  }

  async function guardar() {
    if (!res || !inv) return;
    setError('');
    setPaso('guardando');
    try {
      const filas = filasParaGuardar(
        res,
        { inventario: inv.name, asocebu: aso?.name ?? '' },
        { cabanaId: datos.info?.cabanaId ?? 'el-reino', dispositivoId: datos.info?.dispositivoId ?? '' },
        datos.animales,
      );
      setGuardado(await api.guardarImportacion(filas));
      try {
        await api.respaldoDiario(hoyLocal()); // primer respaldo con los datos recién importados
      } catch (err) {
        console.warn('respaldo diario', err);
      }
      await recargar();
      setPaso('listo');
    } catch (err) {
      setError('No se guardó nada (la base quedó como estaba): ' + api.textoError(err));
      setPaso('revisar');
    }
  }

  function reiniciar() {
    setRes(null);
    setLibros(null);
    setGuardado(null);
    setPaso('elegir');
  }

  return (
    <div className="pagina">
      <div>
        <h1>Importar la base de Excel</h1>
        <p className="muted" style={{ margin: '6px 0 0' }}>
          Se aplican todas tus reglas (chips perdidos, razas, donantes, fechas invertidas, madres, toros, bajas y ASOCEBÚ).
          Tus archivos no se modifican.
        </p>
      </div>

      {error && <div className="aviso error">{error}</div>}

      {hayCambiosSinGuardar && paso === 'elegir' && (
        <div className="aviso atencion">
          <strong>Tienes cambios sin guardar en la planilla de Animales.</strong>
          <span>Guárdalos o descártalos antes de importar: una importación nueva reemplaza la base.</span>
          <div><button className="boton chico" onClick={() => ir('animales')}>Ir a Animales</button></div>
        </div>
      )}

      {(paso === 'elegir' || paso === 'leyendo') && (
        <div className="tarjeta" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div className="fila">
            <Archivo
              titulo="Inventario general"
              detalle="Excel con la hoja INVENTARIO GENERAL (y MUERTES-VENTAS)"
              archivo={inv}
              onElegir={setInv}
            />
            <Archivo
              titulo="Registro de terneros ASOCEBÚ (opcional)"
              detalle="Excel con las hojas GIROLANDO, NELORE y GYR"
              archivo={aso}
              onElegir={setAso}
            />
          </div>
          {previos > 0 && (
            <div className="aviso atencion">
              <strong>Ya hay {num(previos)} animales de una importación anterior.</strong>
              <span>
                Si importas de nuevo, primero se crea un respaldo y los registros anteriores quedan anulados (no se borran).
                En esta versión de prueba sirve para repetir la importación inicial con un Excel más nuevo.
              </span>
            </div>
          )}
          <div>
            <button className="boton primario" disabled={!inv || paso === 'leyendo' || hayCambiosSinGuardar} onClick={revisar}>
              {paso === 'leyendo' ? 'Leyendo los archivos…' : 'Leer y revisar las columnas'}
            </button>
          </div>
        </div>
      )}

      {res && paso === 'columnas' && libros && (
        <RevisionColumnas res={res} libro={libros.inv} cambiar={cambiarColumna} seguir={() => setPaso('revisar')} cancelar={reiniciar} />
      )}

      {res && (paso === 'revisar' || paso === 'guardando') && (
        <Revision res={res} guardando={paso === 'guardando'} guardar={guardar} cancelar={() => setPaso('columnas')} />
      )}

      {paso === 'listo' && guardado && res && (
        <div className="tarjeta" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div className="aviso ok">
            <strong>Importación guardada: {num(guardado.insertados.animales ?? 0)} animales.</strong>
            <span>
              {num(guardado.insertados.registros_asocebu ?? 0)} registros de ASOCEBÚ, {num(guardado.insertados.toros ?? 0)} toros en el catálogo y{' '}
              {num(guardado.insertados.eventos_repro ?? 0)} eventos en la hoja de vida reproductiva.
              {guardado.anulados > 0 && ` Los ${num(guardado.anulados)} registros anteriores quedaron anulados.`}
              {(guardado.mangaReenlazados ?? 0) > 0 && ` Lo cargado en la manga (${num(guardado.mangaReenlazados ?? 0)} datos) siguió a sus animales.`}
              {(guardado.mangaSinAnimal ?? 0) > 0 && ` ${num(guardado.mangaSinAnimal ?? 0)} datos de la manga quedaron sin animal en este Excel y se anularon.`}
            </span>
            {guardado.respaldo && <span className="ruta">Respaldo previo: {guardado.respaldo}</span>}
          </div>
          <div className="fila">
            <button className="boton primario" onClick={() => ir('animales')}>Ver los animales</button>
            <button className="boton" onClick={() => ir('reproduccion')}>Ver la reproducción</button>
            <button className="boton" onClick={() => ir('inicio')}>Ir al inicio</button>
          </div>
        </div>
      )}

      {datos.importaciones.length > 0 && paso === 'elegir' && (
        <div className="tarjeta">
          <h2>Importaciones anteriores</h2>
          <TablaDatos<Datos['importaciones'][number]>
            filas={datos.importaciones} clave={(i) => i.id} sinCuenta alto="min(50vh, 480px)"
            columnas={[
              { titulo: 'Fecha', valor: (i) => i.creadoEn, celda: (i) => fechaHora(i.creadoEn) },
              { titulo: 'Inventario', valor: (i) => i.archivoInventario },
              { titulo: 'ASOCEBÚ', valor: (i) => i.archivoAsocebu, celda: (i) => i.archivoAsocebu || '—' },
              { titulo: 'Animales', num: true, valor: (i) => i.resumen?.total ?? 0 },
              { titulo: 'Estado', valor: (i) => (datos.info?.ultimaImportacion?.id === i.id ? 'En uso' : 'Anulada (en el respaldo)') },
            ]}
          />
        </div>
      )}
    </div>
  );
}

function Archivo({ titulo, detalle, archivo, onElegir }: {
  titulo: string; detalle: string; archivo: File | null; onElegir: (f: File | null) => void;
}) {
  return (
    <label className="archivo">
      <input
        type="file"
        accept=".xlsx,.xlsm,.xls"
        onChange={(e) => onElegir(e.currentTarget.files?.[0] ?? null)}
      />
      <svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="#1c5d7a" strokeWidth="1.6" aria-hidden="true">
        <path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" />
        <path d="M14 3v5h5M9 13l3 3 3-3M12 16v-6" />
      </svg>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 2, flex: 1, minWidth: 0 }}>
        <span className="nombre">{titulo}</span>
        {archivo ? (
          <span className="muted" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {archivo.name} · {tamano(archivo.size)}
          </span>
        ) : (
          <span className="suave">{detalle}</span>
        )}
      </div>
      <span className="boton chico">{archivo ? 'Cambiar' : 'Elegir archivo'}</span>
    </label>
  );
}

function Revision({ res, guardando, guardar, cancelar }: {
  res: ResultadoImportacion; guardando: boolean; guardar: () => void; cancelar: () => void;
}) {
  const r = res.resumen;
  const max = (l: [string, number][]) => Math.max(1, ...l.map((x) => x[1]));
  const razas = ordenarConteo(r.porRaza);
  const funciones = ordenarConteo(r.porFuncion);
  return (
    <>
      <div className="rejilla">
        <div className="tarjeta dato">
          <span className="etiqueta">Animales leídos</span>
          <span className="valor">{num(r.total)}</span>
          <span className="detalle">{ordenarConteo(r.porEstado).map(([k, n]) => `${num(n)} ${k.toLowerCase()}`).join(' · ')}</span>
        </div>
        <div className="tarjeta dato">
          <span className="etiqueta">Identificación</span>
          <span className="valor">{num(r.conChip)}</span>
          <span className="detalle">Con chip · {num(r.chipPerdido)} con chip perdido · {num(r.sinChip)} sin chip</span>
        </div>
        <div className="tarjeta dato">
          <span className="etiqueta">Madres enlazadas</span>
          <span className="valor">{num(r.madres.viva + r.madres.muerta)}</span>
          <span className="detalle">{num(r.madres.muerta)} muerta · {num(r.madres.sin)} sin enlazar</span>
        </div>
        <div className="tarjeta dato">
          <span className="etiqueta">ASOCEBÚ</span>
          <span className="valor">{num(r.asocebu.conAnimal)}</span>
          <span className="detalle">Enlazados · {num(r.asocebu.cambios)} cambios · {num(r.asocebu.sinAnimal)} sin animal</span>
        </div>
      </div>

      <div className="fila" style={{ alignItems: 'stretch' }}>
        <div className="tarjeta" style={{ flex: '1 1 380px' }}>
          <h2>Qué se hizo con tu base</h2>
          <div className="avisos-import">
            {res.avisos.map((a) => (
              <details key={a.clave}>
                <summary>
                  <span>{a.titulo}</span>
                  <span className="pill">{num(a.n)}</span>
                </summary>
                <p className="muted" style={{ margin: '8px 0 0', fontSize: 13 }}>{a.explicacion}</p>
                {a.ejemplos.length > 0 && (
                  <ul>
                    {a.ejemplos.map((x, i) => <li key={i}>{x}</li>)}
                    {a.n > a.ejemplos.length && <li>… y {num(a.n - a.ejemplos.length)} más</li>}
                  </ul>
                )}
              </details>
            ))}
          </div>
        </div>
        <div className="tarjeta" style={{ flex: '1 1 380px' }}>
          <h2>Razas</h2>
          <div className="lista-barras">
            {razas.map(([k, n]) => (
              <div className="item" key={k}>
                <span>{k}</span>
                <span className="barra"><span style={{ width: `${(100 * n) / max(razas)}%` }} /></span>
                <span className="n">{num(n)}</span>
              </div>
            ))}
          </div>
          <h2 style={{ margin: '18px 0 12px' }}>Funciones</h2>
          <div className="lista-barras">
            {funciones.map(([k, n]) => (
              <div className="item" key={k}>
                <span>{k}</span>
                <span className="barra"><span style={{ width: `${(100 * n) / max(funciones)}%` }} /></span>
                <span className="n">{num(n)}</span>
              </div>
            ))}
          </div>
          <p className="suave" style={{ marginTop: 14 }}>{num(r.toros)} toros en el catálogo · {num(r.fechasInvertidas)} fechas con día y mes corregidos</p>
        </div>
      </div>

      <div className="tarjeta fila" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
        <span className="muted">Si todo se ve bien, guarda la importación en la base de este equipo.</span>
        <div className="fila" style={{ gap: 10 }}>
          <button className="boton" onClick={cancelar} disabled={guardando}>Volver</button>
          <button className="boton primario" onClick={guardar} disabled={guardando}>
            {guardando ? 'Guardando…' : `Guardar ${num(r.total)} animales`}
          </button>
        </div>
      </div>
    </>
  );
}

// ---------------------------------------------------------------- revisión de columnas

const MUESTRA: [string, (a: ResultadoImportacion['animales'][number]) => string][] = [
  ['Chip (EID)', (a) => a.eid || (a.eid4 ? `…${a.eid4}` : '')],
  ['Lomo', (a) => a.lomo],
  ['N.º ternero', (a) => a.ternero],
  ['RGN', (a) => a.rgn],
  ['RGD', (a) => a.rgd],
  ['Registro L.A.', (a) => a.la],
  ['Arete ASOCEBÚ', (a) => a.areteA],
  ['Raza', (a) => a.raza + (a.mocho ? ' (mocho)' : '')],
  ['Sexo', (a) => a.sexo],
  ['Nacimiento', (a) => fmt(a.nacimiento)],
  ['Categoría', (a) => a.categoria],
  ['Lote', (a) => a.lote],
  ['Estado', (a) => a.estado],
];

function RevisionColumnas({ res, libro, cambiar, seguir, cancelar }: {
  res: ResultadoImportacion; libro: Libro; cambiar: (campo: CampoInventario, i: number | null) => void; seguir: () => void; cancelar: () => void;
}) {
  const hoja = Object.entries(libro).find(([n]) => n.toUpperCase().replace(/\s+/g, ' ').trim() === 'INVENTARIO GENERAL')?.[1] ?? [];
  const titulos = hoja[res.columnas.filaTitulos] ?? [];
  const opciones = titulos.map((t, i) => ({ i, txt: `${letraColumna(i)} · ${s(t).replace(/\s+/g, ' ') || '(sin título)'}` })).filter((o) => o.txt);
  const faltan = res.columnas.inventario.filter((c) => c.obligatorio && c.indice === null);
  const usadas = new Set(res.columnas.inventario.map((c) => c.indice).filter((i) => i !== null));
  const [verMas, setVerMas] = useState(false);
  const muestra = res.animales.slice(0, verMas ? 25 : 6);
  const colsRevision = [
    { titulo: 'Dato en la app', valor: (c: ColumnaDetectada) => c.nombre, celda: (c: ColumnaDetectada) => <strong>{c.nombre}</strong>, clase: (c: ColumnaDetectada) => (c.indice === null && c.obligatorio ? 'resultado falta' : '') },
    {
      titulo: 'Columna de tu Excel', valor: (c: ColumnaDetectada) => (c.indice === null ? '' : `${letraColumna(c.indice)} · ${c.tituloExcel}`),
      celda: (c: ColumnaDetectada) => (
        <select value={c.indice ?? ''} onChange={(e) => cambiar(c.campo as CampoInventario, e.currentTarget.value === '' ? null : Number(e.currentTarget.value))}>
          <option value="">— No está en mi Excel —</option>
          {opciones.map((o) => (
            <option key={o.i} value={o.i}>{o.txt}{usadas.has(o.i) && o.i !== c.indice ? ' (ya usada)' : ''}</option>
          ))}
        </select>
      ),
    },
    {
      titulo: 'Ejemplos de lo que se leerá', valor: (c: ColumnaDetectada) => (c.indice === null ? '' : c.ejemplos.join(' · ')),
      celda: (c: ColumnaDetectada) => <span className="suave">{c.indice === null ? (c.obligatorio ? 'No se encontró: elige la columna o déjala vacía' : '—') : c.ejemplos.join(' · ') || '(columna vacía)'}</span>,
    },
  ];
  return (
    <>
      <div className="tarjeta" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div>
          <h2>¿De qué columna de tu Excel sale cada dato?</h2>
          <p className="muted" style={{ margin: '6px 0 0' }}>
            La app buscó cada dato por el título de la columna (fila {res.columnas.filaTitulos + 1} de la hoja INVENTARIO GENERAL).
            Revisa los ejemplos: si alguno no corresponde, elige la columna correcta.
          </p>
        </div>
        {faltan.length > 0 && (
          <div className="aviso atencion">No se encontró: {faltan.map((c) => c.nombre).join(', ')}. Elige la columna o déjalo así si no está en tu Excel.</div>
        )}
        <TablaDatos<ColumnaDetectada> filas={res.columnas.inventario} clave={(c) => c.campo} columnas={colsRevision} sinCuenta />
        <details>
          <summary className="muted" style={{ cursor: 'pointer' }}>Columnas de MUERTES-VENTAS y del registro de ASOCEBÚ</summary>
          {[['MUERTES-VENTAS', res.columnas.bajas] as const, ...Object.entries(res.columnas.asocebu).map(([h, c]) => [`ASOCEBÚ · ${h}`, c] as const)].map(([nombre, cols]) => (
            <div key={nombre} style={{ marginTop: 10 }}>
              <h3 style={{ marginBottom: 4 }}>{nombre}</h3>
              <TablaDatos<ColumnaDetectada>
                filas={cols} clave={(c) => c.campo} sinCuenta alto="min(40vh, 360px)"
                columnas={[
                  { titulo: 'Dato en la app', valor: (c) => c.nombre },
                  { titulo: 'Columna de tu Excel', valor: (c) => (c.indice === null ? '' : `${c.letra} · ${c.tituloExcel}`), celda: (c) => (c.indice === null ? '—' : `${c.letra} · ${c.tituloExcel}`) },
                  { titulo: 'Ejemplos', valor: (c) => c.ejemplos.join(' · '), celda: (c) => <span className="suave">{c.ejemplos.join(' · ')}</span> },
                ]}
              />
            </div>
          ))}
        </details>
      </div>
      <div className="tarjeta" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <h2>Así quedan los primeros animales</h2>
        <TablaDatos<ResultadoImportacion['animales'][number]>
          filas={muestra} clave={(a) => String(a.fila)} sinCuenta
          columnas={[{ titulo: 'Fila Excel', num: true, valor: (a) => a.fila }, ...MUESTRA.map(([t, f]) => ({ titulo: t, valor: f }))]}
        />
        <div>
          <button className="boton chico" onClick={() => setVerMas(!verMas)}>{verMas ? 'Ver menos' : 'Ver 25 animales'}</button>
        </div>
      </div>
      <div className="tarjeta fila" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
        <span className="muted">Si las columnas y los ejemplos están bien, sigue para ver el resumen de la importación.</span>
        <div className="fila" style={{ gap: 10 }}>
          <button className="boton" onClick={cancelar}>Volver</button>
          <button className="boton primario" onClick={seguir}>Las columnas están bien</button>
        </div>
      </div>
    </>
  );
}
