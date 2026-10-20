import { useMemo, useState } from 'react';
import { tipoAlerta } from '../../packages/reglas/src/alertas.ts';
import { fmt } from '../../packages/reglas/src/texto.ts';
import type { Datos, Pantalla } from '../App.tsx';
import * as api from '../datos/api.ts';
import { ahoraLocal } from '../datos/convertir.ts';
import { fechaHora, fechaHoraDeSegundos, num, ordenarConteo, tamano } from '../util.ts';
import { historialViejo } from './Reproduccion.tsx';

interface Props {
  datos: Datos;
  ir: (p: Pantalla, alerta?: string) => void;
  recargar: () => Promise<void>;
}

export default function Inicio({ datos, ir, recargar }: Props) {
  const { info, animales, alertas, hoy } = datos;
  const [respaldoMsg, setRespaldoMsg] = useState<{ ok: boolean; txt: string } | null>(null);
  const [respaldando, setRespaldando] = useState(false);

  const activos = useMemo(() => animales.filter((a) => a.estado === 'Activo'), [animales]);
  const porTipo = useMemo(() => {
    const c: Record<string, number> = {};
    for (const a of animales) for (const t of new Set((alertas.get(a.id) ?? []).map(tipoAlerta))) c[t] = (c[t] ?? 0) + 1;
    return ordenarConteo(c);
  }, [animales, alertas]);
  const conAlertas = useMemo(() => animales.filter((a) => (alertas.get(a.id) ?? []).length > 0).length, [animales, alertas]);
  const contar = (f: (a: (typeof activos)[number]) => string[]) => {
    const c: Record<string, number> = {};
    for (const a of activos) for (const k of f(a)) c[k || 'Sin dato'] = (c[k || 'Sin dato'] ?? 0) + 1;
    return ordenarConteo(c);
  };
  const porCategoria = useMemo(() => contar((a) => [a.categoria]), [activos]);
  const porFuncion = useMemo(() => contar((a) => a.funciones), [activos]);
  const porLote = useMemo(() => contar((a) => [a.lote]), [activos]);

  async function respaldar() {
    setRespaldando(true);
    try {
      const ruta = await api.crearRespaldo('manual-' + ahoraLocal().replaceAll(':', '').replace('T', '-'));
      setRespaldoMsg({ ok: true, txt: 'Respaldo creado: ' + ruta });
      await recargar();
    } catch (err) {
      setRespaldoMsg({ ok: false, txt: api.textoError(err) });
    } finally {
      setRespaldando(false);
    }
  }

  if (!animales.length) {
    return (
      <div className="pagina">
        <div className="tarjeta vacio">
          <h1>Bienvenido a la versión de prueba</h1>
          <p className="muted" style={{ maxWidth: 560, margin: 0 }}>
            Para empezar, importa tu archivo de Excel con la hoja INVENTARIO GENERAL y, si lo tienes, el registro de terneros de ASOCEBÚ.
            Tus archivos no se modifican y los datos quedan solo en este equipo.
          </p>
          <button className="boton primario" onClick={() => ir('importar')}>
            Importar mi base de Excel
          </button>
        </div>
        <Respaldos datos={datos} respaldar={respaldar} respaldando={respaldando} msg={respaldoMsg} />
      </div>
    );
  }

  const ult = info?.ultimaImportacion;
  const max = (l: [string, number][]) => Math.max(1, ...l.map((x) => x[1]));
  const impEnUso = datos.importaciones.find((i) => i.id === ult?.id);
  return (
    <div className="pagina">
      {impEnUso && !impEnUso.versionApp && (
        <div className="aviso error">
          <strong>Vuelve a importar tu Excel.</strong>
          <span>
            Estos datos se importaron con la versión 0.1, que leía cada dato por su posición y se equivocó porque tu Excel tiene una
            columna nueva (ARETE ASOCEBÚ). La versión nueva busca cada columna por su título y te la muestra antes de guardar.
          </span>
          <div><button className="boton chico" onClick={() => ir('importar')}>Importar de nuevo</button></div>
        </div>
      )}
      {impEnUso && impEnUso.versionApp && datos.eventos.length === 0 && (
        <div className="aviso info">
          <strong>Nuevo: la hoja de vida reproductiva.</strong>
          <span>
            La app puede leer las columnas de IATF, FIV, controles y diagnósticos del Excel que ya importaste y armar la historia de cada vaca.
            No hace falta volver a importar.
          </span>
          <div><button className="boton chico primario" onClick={() => ir('reproduccion')}>Pasar el historial</button></div>
        </div>
      )}
      {impEnUso && impEnUso.versionApp && datos.eventos.length > 0 && datos.sanidad.length === 0 && (
        <div className="aviso info">
          <strong>Nuevo: SANIDAD.</strong>
          <span>
            La app puede leer las vacunas, desparasitaciones, vitaminas, tratamientos y la prueba de brucelosis del Excel que ya importaste.
            Revisas cada columna y eliges cuándo volver a aplicar cada producto. No hace falta volver a importar.
          </span>
          <div><button className="boton chico primario" onClick={() => ir('sanidad')}>Pasar lo sanitario</button></div>
        </div>
      )}
      {impEnUso && impEnUso.versionApp && datos.sanidad.length > 0 && datos.trabajos.length === 0 && (
        <div className="aviso info">
          <strong>Nuevo: PESAJES.</strong>
          <span>
            La app puede leer los pesajes, el peso de ingreso de las donantes y el Día 0 de las L.A. (peso, condición corporal y calificación) del
            Excel que ya importaste, y sumar el archivo de pesajes de destetes. No hace falta volver a importar.
          </span>
          <div><button className="boton chico primario" onClick={() => ir('pesajes')}>Pasar los pesos</button></div>
        </div>
      )}
      {impEnUso && impEnUso.versionApp && datos.trabajos.length > 0 && datos.jornadas.length === 0 && (
        <div className="aviso info">
          <strong>Nuevo: JORNADA DE TRABAJO (la manga).</strong>
          <span>
            Crea una jornada (Día 0, pesaje o asistencia), elige los lotes y lee cada animal con el bastón: calificación con 1/2/3, peso y
            condición corporal. Cada pasada se guarda sola y queda en la hoja de vida.
          </span>
          <div><button className="boton chico primario" onClick={() => ir('jornada')}>Ir a JORNADA</button></div>
        </div>
      )}
      {historialViejo(datos.eventos) && (
        <div className="aviso atencion">
          <strong>Vuelve a pasar el historial reproductivo.</strong>
          <span>La versión nueva lee bien las asistencias de cada día del protocolo (✔, ASISTENCIA, FALTÓ y PENDIENTE).</span>
          <div><button className="boton chico primario" onClick={() => ir('reproduccion')}>Ir a REPRODUCCIÓN</button></div>
        </div>
      )}
      <div className="fila" style={{ justifyContent: 'space-between', alignItems: 'baseline' }}>
        <h1>Cabaña El Reino</h1>
        <span className="muted">Hoy {fmt(hoy)}</span>
      </div>
      <div className="rejilla">
        <button className="tarjeta dato tile" onClick={() => ir('bajas')}>
          <span className="etiqueta">Animales activos</span>
          <span className="valor">{num(activos.length)}</span>
          <span className="detalle">{num(animales.length - activos.length)} con baja (muertes, descartes y ventas)</span>
        </button>
        <div className="tarjeta dato">
          <span className="etiqueta">Con alertas</span>
          <span className="valor" style={{ color: conAlertas ? 'var(--rojo)' : undefined }}>{num(conAlertas)}</span>
          <span className="detalle">se resuelven corrigiendo la causa</span>
        </div>
        <div className="tarjeta dato">
          <span className="etiqueta">Última importación</span>
          <span className="valor" style={{ fontSize: 20 }}>{ult ? fechaHora(ult.creadoEn) : '—'}</span>
          <span className="detalle" title={ult?.archivoInventario}>{ult?.archivoInventario || ''}</span>
        </div>
        <div className="tarjeta dato">
          <span className="etiqueta">Último respaldo</span>
          <span className="valor" style={{ fontSize: 20 }}>{info?.ultimoRespaldo ? fechaHoraDeSegundos(info.ultimoRespaldo.modificado) : '—'}</span>
          <span className="detalle">{num(info?.respaldos ?? 0)} respaldos guardados</span>
        </div>
      </div>

      <div className="fila" style={{ alignItems: 'stretch' }}>
        <div className="tarjeta" style={{ flex: '1 1 380px' }}>
          <h2>Alertas</h2>
          {porTipo.length === 0 && <p className="muted">Sin alertas.</p>}
          <div className="lista-alertas">
            {porTipo.map(([t, n]) => (
              <button key={t} onClick={() => ir('animales', t)}>
                <span>{t}</span>
                <span className="n-alertas">{num(n)}</span>
              </button>
            ))}
          </div>
        </div>
        <div className="tarjeta" style={{ flex: '1 1 380px' }}>
          <h2>Funciones</h2>
          <div className="lista-barras">
            {porFuncion.map(([k, n]) => (
              <div className="item" key={k}>
                <span>{k}</span>
                <span className="barra"><span style={{ width: `${(100 * n) / max(porFuncion)}%` }} /></span>
                <span className="n">{num(n)}</span>
              </div>
            ))}
          </div>
          <h2 style={{ margin: '18px 0 12px' }}>Categorías</h2>
          <div className="lista-barras">
            {porCategoria.map(([k, n]) => (
              <div className="item" key={k}>
                <span>{k}</span>
                <span className="barra"><span style={{ width: `${(100 * n) / max(porCategoria)}%` }} /></span>
                <span className="n">{num(n)}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="tarjeta">
        <h2>Lotes</h2>
        <div className="lista-barras">
          {porLote.map(([k, n]) => (
            <div className="item" key={k}>
              <span>{k}</span>
              <span className="barra"><span style={{ width: `${(100 * n) / max(porLote)}%` }} /></span>
              <span className="n">{num(n)}</span>
            </div>
          ))}
        </div>
      </div>

      <Respaldos datos={datos} respaldar={respaldar} respaldando={respaldando} msg={respaldoMsg} />
    </div>
  );
}

function Respaldos({ datos, respaldar, respaldando, msg }: {
  datos: Datos; respaldar: () => void; respaldando: boolean; msg: { ok: boolean; txt: string } | null;
}) {
  const { info } = datos;
  return (
    <div className="tarjeta">
      <h2>Respaldos y base de datos</h2>
      <div className="fila" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6, flex: '1 1 480px' }}>
          <span className="muted">
            La app crea un respaldo automático cada día que se abre y otro antes de cada importación. Nada se borra.
          </span>
          {info?.ultimoRespaldo && (
            <span className="suave">
              Último: {info.ultimoRespaldo.nombre} · {tamano(info.ultimoRespaldo.bytes)}
            </span>
          )}
          <span className="suave">Carpeta de respaldos:</span>
          <span className="ruta">{info?.rutaRespaldos ?? '—'}</span>
          <span className="suave">Base de datos:</span>
          <span className="ruta">{info?.rutaBd ?? '—'}</span>
        </div>
        <button className="boton" onClick={respaldar} disabled={respaldando}>
          {respaldando ? 'Creando respaldo…' : 'Crear respaldo ahora'}
        </button>
      </div>
      {msg && <div className={'aviso ' + (msg.ok ? 'ok' : 'error')} style={{ marginTop: 12 }}>{msg.txt}</div>}
    </div>
  );
}
