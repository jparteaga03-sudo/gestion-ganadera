// REPRODUCCIÓN › Aspiraciones › «Ovocitos de las aspiraciones de la manga» (19/11/2026): en la manga, las donantes de la
// lista que vinieron quedan aspiradas; los ovocitos se conocen después, en el laboratorio. Aquí se elige la jornada de
// aspiración y se anotan a mano los ovocitos totales y viables de cada aspirada. Se guardan en su pasada de la manga
// (así quedan en la hoja de vida, el puntaje de las donantes y todo lo demás).
import { useMemo, useState } from 'react';
import { esAspiracion, hechoEnPasada } from '../../../packages/reglas/src/tipoTrabajo.ts';
import { enLista, trabajosDePasada } from '../../../packages/reglas/src/jornada.ts';
import type { Pasada } from '../../../packages/reglas/src/jornada.ts';
import { fmt } from '../../../packages/reglas/src/texto.ts';
import type { Datos } from '../../App.tsx';
import * as api from '../../datos/api.ts';
import { datosPasada } from '../../datos/convertir.ts';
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

export default function OvocitosManga({ datos, recargar }: { datos: Datos; recargar: () => Promise<void> }) {
  const jornadas = useMemo(() => datos.jornadas.filter((j) => trabajosDePasada(j, null).some(esAspiracion)).sort((a, b) => b.fecha.localeCompare(a.fecha) || b.nombre.localeCompare(a.nombre)), [datos.jornadas]);
  const [jId, setJId] = useState('');
  const j = jornadas.find((x) => x.id === jId) ?? jornadas[0] ?? null;
  const porId = useMemo(() => new Map(datos.animales.map((a) => [a.id, a])), [datos.animales]);
  const filas = useMemo(() => {
    if (!j) return [];
    const ultima = new Map<string, Pasada>();
    for (const p of datos.pasadas.filter((x) => x.jornadaId === j.id).sort((a, b) => a.orden - b.orden)) ultima.set(p.animalId, p);
    return [...ultima.values()].filter((p) => trabajosDePasada(j, p.datos).some((t) => esAspiracion(t) && hechoEnPasada(j, t, p.datos)))
      .map((p) => ({ p, a: porId.get(p.animalId) })).filter((x): x is { p: Pasada; a: NonNullable<typeof x.a> } => !!x.a);
  }, [j, datos.pasadas, porId]);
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

  const guardar = async () => {
    if (!j) return;
    const malos = cambiados.filter(({ p }) => errorDe(p));
    if (malos.length) { setMsg({ ok: false, t: `Revisa ${num(malos.length)} ${malos.length === 1 ? 'fila' : 'filas'} en rojo antes de guardar.` }); return; }
    setGuardando(true);
    let n = 0;
    try {
      for (const { p } of cambiados) {
        const t = de(p);
        const a = leer(t.a) as number | null, v = leer(t.v) as number | null;
        await api.guardarPasada(datosPasada(j, { ...p, datos: { ...p.datos, opu: a === null && v === null ? null : { aspirados: a, viables: v } } }, { cabanaId: datos.info?.cabanaId ?? 'el-reino', dispositivoId: datos.info?.dispositivoId ?? '' }));
        n++;
      }
      await recargar();
      setTxt({});
      setMsg({ ok: true, t: `Ovocitos guardados de ${num(n)} ${n === 1 ? 'donante' : 'donantes'}.` });
    } catch (e) {
      setMsg({ ok: false, t: `Se guardaron ${num(n)}; el resto no: ${api.textoError(e)}` });
    } finally {
      setGuardando(false);
    }
  };

  if (!jornadas.length) return null;
  const tot = filas.reduce((s, { p }) => { const t = de(p); const a = leer(t.a), v = leer(t.v); return { a: s.a + (typeof a === 'number' ? a : 0), v: s.v + (typeof v === 'number' ? v : 0) }; }, { a: 0, v: 0 });
  return (
    <div className="tarjeta" style={{ display: 'flex', flexDirection: 'column', gap: 10, marginBottom: 14 }}>
      <h2 style={{ margin: 0 }}>Ovocitos de las aspiraciones de la manga</h2>
      <span className="muted">En la manga, las donantes de la lista que vinieron quedan aspiradas. Cuando lleguen los resultados del laboratorio, anota aquí los ovocitos totales y viables de cada una y toca «Guardar los ovocitos».</span>
      <div className="fila" style={{ gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
        <label className="campo" style={{ minWidth: 320 }}>Aspiración
          <select value={j?.id ?? ''} onChange={(e) => { setJId(e.currentTarget.value); setTxt({}); setMsg(null); }} aria-label="Aspiración">
            {jornadas.map((x) => <option key={x.id} value={x.id}>{fmt(x.fecha)} · {x.nombre}</option>)}
          </select>
        </label>
        <span><strong>{num(filas.length)}</strong> aspiradas · {num(conDatos)} con ovocitos · faltaron {num(faltaron)} de la lista</span>
        {conDatos > 0 && <span className="muted">Total: {num(tot.a)} ovocitos, {num(tot.v)} viables</span>}
        <span style={{ flex: 1 }} />
        <button className="boton primario" disabled={guardando || !cambiados.length} onClick={() => void guardar()}>{guardando ? 'Guardando…' : `Guardar los ovocitos${cambiados.length ? ` (${num(cambiados.length)})` : ''}`}</button>
      </div>
      {msg && <div className={'aviso ' + (msg.ok ? 'ok' : 'error')} onClick={() => setMsg(null)}><span>{msg.t}</span></div>}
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
      ]} />
    </div>
  );
}
