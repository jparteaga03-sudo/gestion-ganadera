// REPRODUCCIÓN › Aspiraciones › «Ovocitos de las aspiraciones de la manga» (19/11/2026): en la manga, las donantes de la
// lista que vinieron quedan aspiradas; los ovocitos se conocen después, en el laboratorio. Aquí se elige la jornada de
// aspiración y se anotan a mano los ovocitos totales y viables de cada aspirada. Se guardan en su pasada de la manga
// (así quedan en la hoja de vida, el puntaje de las donantes y todo lo demás).
// 19/11/2026 (pedido del dueño): para evitar errores, solo se ofrecen las aspiraciones con ovocitos por anotar y la
// ventana se cierra sola cuando quedan todos anotados; «Corregir los ovocitos de una aspiración ya cargada» la reabre.
import { useMemo, useState } from 'react';
import { esAspiracion, hechoEnPasada, trabajosDe } from '../../../packages/reglas/src/tipoTrabajo.ts';
import { enLista, trabajosDePasada } from '../../../packages/reglas/src/jornada.ts';
import type { Jornada, Pasada } from '../../../packages/reglas/src/jornada.ts';
import { fmt } from '../../../packages/reglas/src/texto.ts';
import type { Datos } from '../../App.tsx';
import * as api from '../../datos/api.ts';
import { datosJornadaCambio, datosPasada } from '../../datos/convertir.ts';
import { registroDe } from '../../datos/identidad.ts';
import { num } from '../../util.ts';
import TablaDatos from '../../componentes/TablaDatos.tsx';
import { ChipAnimal } from '../Identidad.tsx';

type Txt = { a: string; v: string };
const leer = (t: string): number | null | 'error' => {
  const x = t.trim();
  if (!x) return null;
  if (!/^\d{1,3}$/.test(x)) return 'error';
  return Number(x);
};

type FilaOvo = { p: Pasada; a: Datos['animales'][number] };

/** Las donantes aspiradas de una jornada (su última pasada). */
export function aspiradasDe(j: Jornada, pasadas: Pasada[], porId: Map<string, Datos['animales'][number]>): FilaOvo[] {
  const ultima = new Map<string, Pasada>();
  for (const p of pasadas.filter((x) => x.jornadaId === j.id).sort((a, b) => a.orden - b.orden)) ultima.set(p.animalId, p);
  return [...ultima.values()].filter((p) => trabajosDePasada(j, p.datos).some((t) => esAspiracion(t) && hechoEnPasada(j, t, p.datos)))
    .map((p) => ({ p, a: porId.get(p.animalId) })).filter((x): x is FilaOvo => !!x.a);
}

/** Aspiradas (activas) a las que les faltan los ovocitos. Una con baja no deja la aspiración pendiente. */
const faltanOvocitos = (l: FilaOvo[]) => l.filter(({ p, a }) => a.estado === 'Activo' && p.datos.opu?.aspirados == null && p.datos.opu?.viables == null).length;

/** Empresa que aspiró en una jornada de aspiración. */
export const empresaDeJornada = (j: Jornada): string => trabajosDe(j).find(esAspiracion)?.empresa ?? '';

/** Guarda la empresa en el trabajo de aspiración de la jornada. */
export function cambioEmpresa(j: Jornada, empresa: string) {
  return datosJornadaCambio(j.id, { actividades: { ...j.actividades, trabajos: trabajosDe(j).map((t) => (esAspiracion(t) ? { ...t, empresa: empresa.trim() } : t)) } });
}

export default function OvocitosManga({ datos, recargar }: { datos: Datos; recargar: () => Promise<void> }) {
  const porId = useMemo(() => new Map(datos.animales.map((a) => [a.id, a])), [datos.animales]);
  const todas = useMemo(() => datos.jornadas.filter((j) => trabajosDePasada(j, null).some(esAspiracion)).sort((a, b) => b.fecha.localeCompare(a.fecha) || b.nombre.localeCompare(a.nombre)), [datos.jornadas]);
  const pendientes = useMemo(() => todas.filter((j) => faltanOvocitos(aspiradasDe(j, datos.pasadas, porId)) > 0), [todas, datos.pasadas, porId]);
  const [corregir, setCorregir] = useState(false);
  const jornadas = corregir ? todas : pendientes;
  const [jId, setJId] = useState('');
  const j = jornadas.find((x) => x.id === jId) ?? jornadas[0] ?? null;
  const [empresaTxt, setEmpresaTxt] = useState<string | null>(null);
  const empresa = empresaTxt ?? (j ? empresaDeJornada(j) : '');
  const filas = useMemo(() => (j ? aspiradasDe(j, datos.pasadas, porId) : []), [j, datos.pasadas, porId]);
  const faltaron = useMemo(() => (j ? datos.animales.filter((a) => enLista(j, a) && !datos.pasadas.some((p) => p.jornadaId === j.id && p.animalId === a.id)).length : 0), [j, datos.animales, datos.pasadas]);
  const [txt, setTxt] = useState<Record<string, Txt>>({});
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null);
  const [guardando, setGuardando] = useState(false);
  const de = (p: Pasada): Txt => txt[p.id] ?? { a: p.datos.opu?.aspirados != null ? String(p.datos.opu.aspirados) : '', v: p.datos.opu?.viables != null ? String(p.datos.opu.viables) : '' };
  const cambiados = filas.filter(({ p }) => {
    const t = txt[p.id];
    if (!t) return false;
    return leer(t.a) !== (p.datos.opu?.aspirados ?? null) || leer(t.v) !== (p.datos.opu?.viables ?? null);
  });
  const errorDe = (p: Pasada): string => {
    const t = de(p);
    const a = leer(t.a), v = leer(t.v);
    if (a === 'error' || v === 'error') return 'Escribe solo números enteros (0 a 999).';
    if (a !== null && v !== null && v > a) return 'Los viables no pueden ser más que los totales.';
    return '';
  };
  const conDatos = filas.filter(({ p }) => { const t = de(p); return leer(t.a) !== null || leer(t.v) !== null; }).length;

  const cambiaEmpresa = !!j && empresa.trim() !== empresaDeJornada(j).trim();
  // 23/11/2026 (punto 2): una donante anotada que no se aspiró sale de la aspiración (queda solo su asistencia)
  const [quitar, setQuitar] = useState<{ id: string; motivo: string } | null>(null);
  const noSeAspiro = async (p: Pasada, motivo: string) => {
    if (!j) return;
    try {
      await api.guardarPasada(datosPasada(j, { ...p, datos: { ...p.datos, opu: null, noTrab: { motivo: `No se aspiró${motivo.trim() ? `: ${motivo.trim()}` : ''}` } } }, { cabanaId: datos.info?.cabanaId ?? 'el-reino', dispositivoId: datos.info?.dispositivoId ?? '' }));
      setQuitar(null);
      await recargar();
      setMsg({ ok: true, t: 'Listo: la donante salió de la aspiración (queda su asistencia).' });
    } catch (e) {
      setMsg({ ok: false, t: 'No se pudo quitar: ' + api.textoError(e) });
    }
  };
  const guardar = async () => {
    if (!j) return;
    const malos = cambiados.filter(({ p }) => errorDe(p));
    if (malos.length) { setMsg({ ok: false, t: `Revisa ${num(malos.length)} ${malos.length === 1 ? 'fila' : 'filas'} en rojo antes de guardar.` }); return; }
    setGuardando(true);
    let n = 0;
    try {
      if (cambiaEmpresa) await api.guardarJornada(cambioEmpresa(j, empresa));
      for (const { p } of cambiados) {
        const t = de(p);
        const a = leer(t.a) as number | null, v = leer(t.v) as number | null;
        await api.guardarPasada(datosPasada(j, { ...p, datos: { ...p.datos, opu: a === null && v === null ? null : { aspirados: a, viables: v } } }, { cabanaId: datos.info?.cabanaId ?? 'el-reino', dispositivoId: datos.info?.dispositivoId ?? '' }));
        n++;
      }
      await recargar();
      setTxt({});
      setEmpresaTxt(null);
      // la ventana se cierra: queda solo el aviso (y, si hay, la próxima aspiración con ovocitos por anotar)
      setCorregir(false);
      setMsg({ ok: true, t: `Ovocitos guardados: ${num(n)} ${n === 1 ? 'donante' : 'donantes'} de «${j.nombre}»${cambiaEmpresa ? ` · Empresa: ${empresa.trim() || '(sin empresa)'}` : ''}. Los ves en «Aspiraciones por fecha».` });
    } catch (e) {
      setMsg({ ok: false, t: `Se guardaron ${num(n)}; el resto no: ${api.textoError(e)}` });
    } finally {
      setGuardando(false);
    }
  };

  const aviso = msg && <div className={'aviso ' + (msg.ok ? 'ok' : 'error')} onClick={() => setMsg(null)} style={{ marginBottom: 10 }}><span>{msg.t}</span></div>;
  if (!todas.length) return null;
  if (!jornadas.length) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginBottom: 12 }}>
        {aviso}
        <div className="fila" style={{ gap: 8, alignItems: 'center' }}>
          <span className="suave">Todos los ovocitos de las aspiraciones de la manga están anotados.</span>
          <button className="boton chico" onClick={() => { setCorregir(true); setJId(''); setMsg(null); }}>Corregir los ovocitos de una aspiración ya cargada</button>
        </div>
      </div>
    );
  }
  const tot = filas.reduce((s, { p }) => { const t = de(p); const a = leer(t.a), v = leer(t.v); return { a: s.a + (typeof a === 'number' ? a : 0), v: s.v + (typeof v === 'number' ? v : 0) }; }, { a: 0, v: 0 });
  return (
    <div className="tarjeta" style={{ display: 'flex', flexDirection: 'column', gap: 10, marginBottom: 14 }}>
      <div className="fila" style={{ justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
        <h2 style={{ margin: 0 }}>{corregir ? 'Corregir los ovocitos de una aspiración' : `Ovocitos por anotar${pendientes.length > 1 ? ` (${num(pendientes.length)} aspiraciones)` : ''}`}</h2>
        {corregir && <button className="boton chico" onClick={() => { setCorregir(false); setJId(''); setTxt({}); setMsg(null); }}>Cerrar</button>}
      </div>
      <span className="muted">En la manga, las donantes de la lista que vinieron quedan aspiradas. Cuando lleguen los resultados del laboratorio, anota aquí los ovocitos totales y viables de cada una y toca «Guardar los ovocitos». Al guardarlos todos, esta ventana se cierra.</span>
      <div className="fila" style={{ gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
        <label className="campo" style={{ minWidth: 320 }}>Aspiración
          <select value={j?.id ?? ''} onChange={(e) => { setJId(e.currentTarget.value); setTxt({}); setEmpresaTxt(null); setMsg(null); }} aria-label="Aspiración">
            {jornadas.map((x) => <option key={x.id} value={x.id}>{fmt(x.fecha)} · {x.nombre}</option>)}
          </select>
        </label>
        <label className="campo" style={{ minWidth: 180 }}>Empresa que aspiró
          <input type="text" value={empresa} onChange={(e) => setEmpresaTxt(e.currentTarget.value)} placeholder="Ej. Fertiliza (opcional)" aria-label="Empresa que aspiró" list="empresas-opu" />
        </label>
        <datalist id="empresas-opu">{[...new Set(datos.eventos.filter((e) => e.tipo === 'aspiracion' && e.empresa).map((e) => e.empresa))].map((x) => <option key={x} value={x} />)}</datalist>
        <span><strong>{num(filas.length)}</strong> aspiradas · {num(conDatos)} con ovocitos · faltaron {num(faltaron)} de la lista</span>
        {conDatos > 0 && <span className="muted">Total: {num(tot.a)} ovocitos, {num(tot.v)} viables</span>}
        <span style={{ flex: 1 }} />
        <button className="boton primario" disabled={guardando || (!cambiados.length && !cambiaEmpresa)} onClick={() => void guardar()}>{guardando ? 'Guardando…' : `Guardar los ovocitos${cambiados.length ? ` (${num(cambiados.length)})` : ''}`}</button>
      </div>
      {aviso}
      <TablaDatos filas={filas} clave={(f) => f.p.id} animal={(f) => f.a} vacio="En esta aspiración todavía no hay donantes aspiradas." filaClase={(f) => (errorDe(f.p) ? 'fila-error' : '')} columnas={[
        { titulo: 'Donante', valor: (f) => f.a.eid || registroDe(f.a), celda: (f) => <ChipAnimal a={f.a} /> },
        { titulo: 'Registro', valor: (f) => registroDe(f.a) },
        { titulo: 'Raza', valor: (f) => f.a.raza },
        { titulo: 'Tropa', valor: (f) => f.a.lote },
        { titulo: 'Hora', valor: (f) => f.p.hora.slice(0, 5) },
        {
          titulo: 'Ovocitos totales', sinFiltro: true, valor: (f) => de(f.p).a, celda: (f) => (
            <input value={de(f.p).a} inputMode="numeric" aria-label="Ovocitos totales" style={{ width: 80 }} onChange={(e) => { const v = e.currentTarget.value; setTxt((m) => ({ ...m, [f.p.id]: { ...de(f.p), a: v } })); }} />
          ),
        },
        {
          titulo: 'Viables', sinFiltro: true, valor: (f) => de(f.p).v, celda: (f) => (
            <input value={de(f.p).v} inputMode="numeric" aria-label="Ovocitos viables" style={{ width: 80 }} onChange={(e) => { const v = e.currentTarget.value; setTxt((m) => ({ ...m, [f.p.id]: { ...de(f.p), v } })); }} />
          ),
        },
        { titulo: '', sinFiltro: true, valor: (f) => errorDe(f.p), celda: (f) => (errorDe(f.p) ? <span className="error-txt">{errorDe(f.p)}</span> : txt[f.p.id] && cambiados.some((c) => c.p.id === f.p.id) ? <span className="suave">Sin guardar</span> : '') },
        {
          titulo: '', sinFiltro: true, valor: () => '', celda: (f) => (quitar?.id === f.p.id ? (
            <span className="fila" style={{ gap: 6, flexWrap: 'nowrap' }}>
              <input type="text" autoFocus value={quitar.motivo} onChange={(e) => setQuitar({ id: f.p.id, motivo: e.currentTarget.value })} placeholder="Motivo (opcional)" aria-label="Motivo" style={{ width: 150 }}
                onKeyDown={(e) => { if (e.key === 'Enter') void noSeAspiro(f.p, quitar.motivo); }} />
              <button className="boton chico rojo" onClick={() => void noSeAspiro(f.p, quitar.motivo)}>Quitar</button>
              <button className="boton chico" onClick={() => setQuitar(null)}>Cancelar</button>
            </span>
          ) : <button className="boton chico" title="Se anotó, pero no se aspiró: sale de la aspiración" onClick={() => setQuitar({ id: f.p.id, motivo: '' })}>No se aspiró</button>),
        },
      ]} />
    </div>
  );
}
