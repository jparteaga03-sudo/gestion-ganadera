import { useState } from 'react';
import type { ResultadoImportacion } from '../../packages/reglas/src/importador.ts';
import { importar, ErrorImportacion } from '../../packages/reglas/src/importador.ts';
import { hoyLocal } from '../../packages/reglas/src/texto.ts';
import type { Datos, Pantalla } from '../App.tsx';
import * as api from '../datos/api.ts';
import { filasParaGuardar } from '../datos/convertir.ts';
import type { ResultadoGuardar } from '../datos/tipos.ts';
import { HOJAS_ASOCEBU, HOJAS_INVENTARIO, leerLibro } from '../importar/leerExcel.ts';
import { fechaHora, num, ordenarConteo, tamano } from '../util.ts';

interface Props {
  datos: Datos;
  ir: (p: Pantalla, alerta?: string) => void;
  recargar: () => Promise<void>;
}

type Paso = 'elegir' | 'leyendo' | 'revisar' | 'guardando' | 'listo';

export default function Importar({ datos, ir, recargar }: Props) {
  const [inv, setInv] = useState<File | null>(null);
  const [aso, setAso] = useState<File | null>(null);
  const [paso, setPaso] = useState<Paso>('elegir');
  const [error, setError] = useState('');
  const [res, setRes] = useState<ResultadoImportacion | null>(null);
  const [guardado, setGuardado] = useState<ResultadoGuardar | null>(null);
  const previos = datos.info?.total ?? 0;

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
      setRes(importar(libroInv, libroAso, { hoy: hoyLocal() }));
      setPaso('revisar');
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
            <button className="boton primario" disabled={!inv || paso === 'leyendo'} onClick={revisar}>
              {paso === 'leyendo' ? 'Leyendo los archivos…' : 'Revisar antes de importar'}
            </button>
          </div>
        </div>
      )}

      {res && (paso === 'revisar' || paso === 'guardando') && (
        <Revision res={res} guardando={paso === 'guardando'} guardar={guardar} cancelar={reiniciar} />
      )}

      {paso === 'listo' && guardado && res && (
        <div className="tarjeta" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div className="aviso ok">
            <strong>Importación guardada: {num(guardado.insertados.animales ?? 0)} animales.</strong>
            <span>
              {num(guardado.insertados.registros_asocebu ?? 0)} registros de ASOCEBÚ y {num(guardado.insertados.toros ?? 0)} toros en el catálogo.
              {guardado.anulados > 0 && ` Los ${num(guardado.anulados)} registros anteriores quedaron anulados.`}
            </span>
            {guardado.respaldo && <span className="ruta">Respaldo previo: {guardado.respaldo}</span>}
          </div>
          <div className="fila">
            <button className="boton primario" onClick={() => ir('animales')}>Ver los animales</button>
            <button className="boton" onClick={() => ir('inicio')}>Ir al inicio</button>
          </div>
        </div>
      )}

      {datos.importaciones.length > 0 && paso === 'elegir' && (
        <div className="tarjeta">
          <h2>Importaciones anteriores</h2>
          <table className="tabla">
            <thead>
              <tr><th>Fecha</th><th>Inventario</th><th>ASOCEBÚ</th><th>Animales</th><th>Estado</th></tr>
            </thead>
            <tbody>
              {datos.importaciones.map((i) => (
                <tr key={i.id} style={{ cursor: 'default' }}>
                  <td>{fechaHora(i.creadoEn)}</td>
                  <td>{i.archivoInventario}</td>
                  <td>{i.archivoAsocebu || '—'}</td>
                  <td className="num">{num(i.resumen?.total ?? 0)}</td>
                  <td>{datos.info?.ultimaImportacion?.id === i.id ? 'En uso' : 'Anulada (en el respaldo)'}</td>
                </tr>
              ))}
            </tbody>
          </table>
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
      <svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="#1F6B4A" strokeWidth="1.6" aria-hidden="true">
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
          <span className="detalle">con chip · {num(r.chipPerdido)} con chip perdido · {num(r.sinChip)} sin chip</span>
        </div>
        <div className="tarjeta dato">
          <span className="etiqueta">Madres enlazadas</span>
          <span className="valor">{num(r.madres.viva + r.madres.muerta)}</span>
          <span className="detalle">{num(r.madres.muerta)} muerta · {num(r.madres.sin)} sin enlazar</span>
        </div>
        <div className="tarjeta dato">
          <span className="etiqueta">ASOCEBÚ</span>
          <span className="valor">{num(r.asocebu.conAnimal)}</span>
          <span className="detalle">enlazados · {num(r.asocebu.cambios)} cambios · {num(r.asocebu.sinAnimal)} sin animal</span>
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
