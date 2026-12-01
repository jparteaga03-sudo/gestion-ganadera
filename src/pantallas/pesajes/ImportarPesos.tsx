// Importar pesos de un Excel cualquiera (01/12/2026): eliges el archivo y la hoja, la app propone de qué columna sale la
// identificación, la fecha y cada peso (se puede cambiar), muestra cada fila con lo que va a pasar y solo guarda al
// confirmar. Lo dudoso (ese día ya tiene otro peso en la app) no se guarda salvo que lo pidas.
import { useMemo, useState } from 'react';
import { buscar } from '../../../packages/reglas/src/identificar.ts';
import { normRaza } from '../../../packages/reglas/src/razaCria.ts';
import type { ColumnasPeso, EstadoFilaPeso, FilaPeso } from '../../../packages/reglas/src/importarPesos.ts';
import { TEXTO_FILA, proponerColumnas, revisarFilasPeso } from '../../../packages/reglas/src/importarPesos.ts';
import { letraColumna } from '../../../packages/reglas/src/columnas.ts';
import type { Hoja, Libro } from '../../../packages/reglas/src/texto.ts';
import { fmt, s, toDate } from '../../../packages/reglas/src/texto.ts';
import type { Datos } from '../../App.tsx';
import TablaDatos from '../../componentes/TablaDatos.tsx';
import * as api from '../../datos/api.ts';
import { ahoraLocal, nuevoId } from '../../datos/convertir.ts';
import { conBaja } from '../../datos/identidad.ts';
import type { Animal } from '../../datos/tipos.ts';
import { leerLibro } from '../../importar/leerExcel.ts';
import { num } from '../../util.ts';
import { ChipAnimal } from '../Identidad.tsx';
import type { BasePesos } from './base.ts';

const equipoDe = (d: Datos) => ({ cabanaId: d.info?.cabanaId ?? 'el-reino', dispositivoId: d.info?.dispositivoId ?? '' });
const CLASE: Record<EstadoFilaPeso, string> = { ok: 'verde', yaGuardado: '', noExiste: 'rojo', varios: 'ambar', pesoInvalido: 'rojo', sinFecha: 'ambar', repetidoArchivo: 'ambar', dudoso: 'ambar' };

export function ImportarPesos({ datos, base, recargar, volver, listo }: { datos: Datos; base: BasePesos; recargar: () => Promise<void>; volver: () => void; listo: (trabajo: string) => void }) {
  const [archivo, setArchivo] = useState('');
  const [libro, setLibro] = useState<Libro | null>(null);
  const [hojaN, setHojaN] = useState('');
  const [cols, setCols] = useState<ColumnasPeso | null>(null);
  const [fechaUnicaTxt, setFechaUnicaTxt] = useState('');
  const [nombreBase, setNombreBase] = useState('');
  const [conDudosos, setConDudosos] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null);
  const [guardando, setGuardando] = useState(false);
  const hoja: Hoja = (libro && hojaN && libro[hojaN]) || [];

  async function abrir(f: File) {
    try {
      const lb = leerLibro(await f.arrayBuffer());
      const nombres = Object.keys(lb);
      const primera = nombres.find((n) => proponerColumnas(lb[n], datos.hoy)) ?? nombres[0] ?? '';
      setLibro(lb); setArchivo(f.name); setHojaN(primera);
      setCols(primera ? proponerColumnas(lb[primera], datos.hoy) : null);
      setNombreBase(`Pesaje · ${f.name.replace(/\.(xlsx|xls|xlsm|csv)$/i, '')}`);
      setMsg(null);
    } catch (err) { setMsg({ ok: false, t: 'No se pudo leer el archivo: ' + api.textoError(err) }); }
  }
  const cambiarHoja = (n: string) => { setHojaN(n); setCols(libro ? proponerColumnas(libro[n], datos.hoy) : null); };
  const titulos = cols ? (hoja[cols.fila] ?? []) : [];
  const opcionesCol = titulos.map((t, i) => ({ i, t: `${letraColumna(i)} · ${s(t) || '(sin título)'}` }));
  const fechaUnica = fechaUnicaTxt.trim() ? toDate(fechaUnicaTxt.trim()) : null;
  // con varios animales con lo mismo (el N.º de ternero se repite entre razas), decide la raza de la fila
  const identificar = (t: string, raza: string) => {
    let l = buscar(t, datos.animales);
    const rz = normRaza(raza);
    if (l.length > 1 && rz) { const m = l.filter((c) => normRaza(c.animal.raza) === rz); if (m.length) l = m; }
    const act = l.filter((c) => !conBaja(c.animal));
    if (act.length === 1) return { animal: act[0].animal, varios: false };
    if (l.length === 1) return { animal: l[0].animal, varios: false };
    return { animal: null, varios: l.length > 1 };
  };
  const filas: FilaPeso<Animal>[] = useMemo(() => (cols && cols.ident >= 0 && cols.pesos.length
    ? revisarFilasPeso(hoja, cols, identificar, (a, f) => (base.hist.get(a) ?? []).find((d) => d.fecha === f)?.regs.map((r) => r.valor) ?? [], fechaUnica)
    : []), [hoja, cols, fechaUnica, base.hist, datos.animales]);
  const cuenta = (e: EstadoFilaPeso) => filas.filter((f) => f.estado === e).length;
  const aGuardar = filas.filter((f) => f.estado === 'ok' || (conDudosos && f.estado === 'dudoso'));
  const fechas = [...new Set(aGuardar.map((f) => f.fecha!))].sort();
  const nombreDe = (f: string) => (fechas.length > 1 ? `${nombreBase.trim()} · ${fmt(f)}` : nombreBase.trim() || `Pesaje · ${fmt(f)}`);

  async function guardar() {
    if (!aGuardar.length) return;
    if (!nombreBase.trim()) { setMsg({ ok: false, t: 'Escribe el nombre del trabajo.' }); return; }
    const choca = fechas.map(nombreDe).find((n) => datos.trabajos.some((e) => e.trabajo === n) || datos.jornadas.some((j) => j.nombre === n));
    if (choca) { setMsg({ ok: false, t: `Ya hay un trabajo «${choca}»: cambia el nombre.` }); return; }
    setGuardando(true);
    try {
      const cuando = ahoraLocal();
      const eq = equipoDe(datos);
      const imp = datos.info?.ultimaImportacion?.id ?? datos.importaciones[0]?.id ?? null;
      const comun = { cabana_id: eq.cabanaId, creado_en: cuando, creado_por: '', dispositivo_id: eq.dispositivoId, anulado: 0 };
      // origen «Manga …»: lo cargado en la app sobrevive a una importación nueva del inventario y sigue al animal
      const eventos = aGuardar.map((f) => ({
        ...comun, id: nuevoId(), animal_id: f.animal!.id, importacion_id: imp, fecha: f.fecha, fecha_aprox: 0, tipo: 'peso', trabajo: nombreDe(f.fecha!), valor: f.valor,
        texto: '', nota: f.estado === 'dudoso' ? `Ese día también tenía ${num(f.guardado ?? 0)} kg` : '', resultado: '', origen: `Manga · Excel de pesos «${archivo}» · fila ${f.fila}`,
      }));
      await api.guardarTrabajos({ cuando, usuario: '', importacion_id: imp ?? '', eventos, anular_origen: '', accion: 'importar_pesos' });
      await recargar();
      listo(nombreDe(fechas[fechas.length - 1]));
    } catch (err) {
      setMsg({ ok: false, t: 'No se guardó nada: ' + api.textoError(err) });
    } finally { setGuardando(false); }
  }

  return (
    <div className="tarjeta" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div className="fila" style={{ justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 }}>
        <div>
          <h2 style={{ margin: 0 }}>Importar pesos de Excel</h2>
          <span className="muted">Una columna con la identificación (chip, N.º de ternero, lomo o registro) y una o más columnas de peso. Nada se guarda hasta que confirmes.</span>
        </div>
        <button className="boton chico" onClick={volver}>‹ Volver</button>
      </div>
      <label className="campo-selector"><span>Archivo</span><input type="file" accept=".xlsx,.xls,.xlsm,.csv" onChange={(e) => { const f = e.currentTarget.files?.[0]; if (f) void abrir(f); }} /></label>
      {libro && (
        <div className="fila" style={{ gap: 12, flexWrap: 'wrap', alignItems: 'flex-end' }}>
          <label className="campo-selector"><span>Hoja</span>
            <select value={hojaN} onChange={(e) => cambiarHoja(e.currentTarget.value)}>{Object.keys(libro).map((n) => <option key={n}>{n}</option>)}</select>
          </label>
          {!cols && <span className="aviso error"><span>En esta hoja no encontré una columna de peso (un título con «PESO» o «KG»).</span></span>}
        </div>
      )}
      {cols && (
        <div className="tarjeta" style={{ display: 'flex', flexDirection: 'column', gap: 8, background: 'var(--fondo-suave, #f6f8fa)' }}>
          <span className="etiqueta-seccion">De qué columna sale cada dato (títulos en la fila {cols.fila + 1})</span>
          <div className="fila" style={{ gap: 12, flexWrap: 'wrap' }}>
            <label className="campo-selector"><span>Identificación del animal</span>
              <select value={cols.ident} onChange={(e) => setCols({ ...cols, ident: Number(e.currentTarget.value) })}>
                <option value={-1}>Elige la columna…</option>{opcionesCol.map((o) => <option key={o.i} value={o.i}>{o.t}</option>)}
              </select>
            </label>
            <label className="campo-selector"><span>Raza (para distinguir N.º de ternero repetidos)</span>
              <select value={cols.raza} onChange={(e) => setCols({ ...cols, raza: Number(e.currentTarget.value) })}>
                <option value={-1}>No hay columna de raza</option>{opcionesCol.map((o) => <option key={o.i} value={o.i}>{o.t}</option>)}
              </select>
            </label>
            <label className="campo-selector"><span>Fecha (si cada fila trae la suya)</span>
              <select value={cols.fecha} onChange={(e) => setCols({ ...cols, fecha: Number(e.currentTarget.value) })}>
                <option value={-1}>No hay columna de fecha</option>{opcionesCol.map((o) => <option key={o.i} value={o.i}>{o.t}</option>)}
              </select>
            </label>
            {cols.pesos.some((p) => !p.fecha) && cols.fecha < 0 && (
              <label className="campo-selector"><span>Fecha del pesaje para todo</span><input type="text" value={fechaUnicaTxt} placeholder="dd/mm/aaaa" onChange={(e) => setFechaUnicaTxt(e.currentTarget.value)} style={{ width: 140, fontFamily: 'var(--mono)' }} /></label>
            )}
          </div>
          <span className="etiqueta-seccion">Columnas de peso</span>
          <div className="fila" style={{ gap: 8, flexWrap: 'wrap' }}>
            {opcionesCol.map((o) => {
              const p = cols.pesos.find((x) => x.col === o.i);
              return (
                <label key={o.i} className={'chip-col' + (p ? ' on' : '')}>
                  <input type="checkbox" checked={!!p} onChange={() => setCols({ ...cols, pesos: p ? cols.pesos.filter((x) => x.col !== o.i) : [...cols.pesos, { col: o.i, fecha: null }].sort((a, b) => a.col - b.col) })} />
                  {o.t}{p?.fecha ? ` (${fmt(p.fecha)})` : ''}
                </label>
              );
            })}
          </div>
        </div>
      )}
      {filas.length > 0 && (
        <>
          <div className="cuadros-pesos">
            <div className="cuadro destacado"><span className="k">Se guardan</span><span className="v">{num(aGuardar.length)}</span><span className="d">{fechas.map(fmt).join(' · ')}</span></div>
            <div className="cuadro"><span className="k">Ya guardados igual</span><span className="v">{num(cuenta('yaGuardado'))}</span><span className="d">Se saltan</span></div>
            <div className="cuadro"><span className="k">Con problemas</span><span className="v">{num(cuenta('noExiste') + cuenta('varios') + cuenta('pesoInvalido') + cuenta('sinFecha') + cuenta('repetidoArchivo'))}</span><span className="d">No se guardan (mira la lista)</span></div>
            <div className="cuadro"><span className="k">Dudosos</span><span className="v">{num(cuenta('dudoso'))}</span><span className="d">Ese día ya tienen otro peso</span></div>
          </div>
          <div className="fila" style={{ gap: 12, flexWrap: 'wrap', alignItems: 'flex-end' }}>
            <label className="campo-selector" style={{ flex: '1 1 320px' }}><span>Nombre del trabajo{fechas.length > 1 ? ' (se le agrega la fecha de cada columna)' : ''}</span><input type="text" value={nombreBase} onChange={(e) => setNombreBase(e.currentTarget.value)} /></label>
            {cuenta('dudoso') > 0 && <label className="fila" style={{ gap: 6, alignItems: 'center' }}><input type="checkbox" checked={conDudosos} onChange={(e) => setConDudosos(e.currentTarget.checked)} /> Guardar también los {num(cuenta('dudoso'))} dudosos</label>}
            <button className="boton primario" disabled={!aGuardar.length || guardando} onClick={() => void guardar()}>{guardando ? 'Guardando…' : `Confirmar e importar ${num(aGuardar.length)} pesos`}</button>
          </div>
          <TablaDatos filas={filas} clave={(f, i) => `${f.fila}|${i}`} alto="460px" columnas={[
            { titulo: 'Fila', num: true, valor: (f) => f.fila },
            { titulo: 'Escrito', valor: (f) => f.ident },
            { titulo: 'Animal', valor: (f) => f.animal?.eid ?? '', celda: (f) => (f.animal ? <ChipAnimal a={f.animal} sinLapiz /> : '—') },
            { titulo: 'Fecha', valor: (f) => f.fecha ?? '' },
            { titulo: 'Peso', valor: (f) => f.pesoTxt },
            { titulo: 'Qué pasa', valor: (f) => TEXTO_FILA[f.estado], celda: (f) => <span className={'pill ' + CLASE[f.estado]}>{TEXTO_FILA[f.estado]}{f.guardado !== undefined && f.estado === 'dudoso' ? `: ${num(f.guardado)} kg` : ''}</span> },
          ]} />
        </>
      )}
      {cols && cols.ident < 0 && <div className="aviso atencion"><span>Elige la columna de identificación para ver la revisión.</span></div>}
      {msg && <div className={'aviso ' + (msg.ok ? 'ok' : 'error')}><span>{msg.t}</span></div>}
    </div>
  );
}
