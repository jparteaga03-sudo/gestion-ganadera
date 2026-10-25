// SANIDAD › Resultados de pruebas (v0.9.1): en la manga solo se toma la muestra (decisión del 25/10/2026: el resultado
// nunca se anota en la manga). Aquí se cargan después, cuando llega el laboratorio: cada prueba sin resultado, por
// trabajo y fecha, con su lista Negativo / Positivo / Sospechoso y una nota; también para todas las filas filtradas a la
// vez, o pegando el Excel del laboratorio (identificación y resultado, por título). Al guardar, los positivos ya salen
// en «Animales enfermos» (brucelosis) y en la manga.
import { useMemo, useState } from 'react';
import { buscar } from '../../../packages/reglas/src/identificar.ts';
import { RESULTADOS_PRUEBA, leerResultadosPegados, pruebaPendiente } from '../../../packages/reglas/src/sanidad.ts';
import type { Datos } from '../../App.tsx';
import * as api from '../../datos/api.ts';
import type { Animal, EventoSanidad } from '../../datos/tipos.ts';
import { num } from '../../util.ts';
import TablaDatos from '../../componentes/TablaDatos.tsx';
import { ChipAnimal, textoAnimal } from '../Identidad.tsx';
import type { IndiceSanidad } from './comun.tsx';
import { fechaTxt } from './comun.tsx';

type Fila = { e: EventoSanidad; a: Animal | undefined };
type Edicion = { resultado: string; nota: string };

const claseRes = (r: string) => (r === 'Positivo' ? 'resultado mal' : r === 'Negativo' ? 'resultado ok' : r === 'Sospechoso' ? 'resultado falta' : '');

export function ResultadosPruebas({ datos, ix, recargar }: { datos: Datos; ix: IndiceSanidad; recargar: () => Promise<void> }) {
  const [ver, setVer] = useState<'pendientes' | 'todas'>('pendientes');
  const [trabajo, setTrabajo] = useState('');
  const [ed, setEd] = useState<Map<string, Edicion>>(new Map());
  const [visibles, setVisibles] = useState<Fila[]>([]);
  const [masivo, setMasivo] = useState('');
  const [pegando, setPegando] = useState(false);
  const [pegado, setPegado] = useState('');
  const [aviso, setAviso] = useState<{ ok: boolean; t: string } | null>(null);
  const [guardando, setGuardando] = useState(false);

  const pruebas = useMemo(() => datos.sanidad.filter((e) => e.tipo === 'prueba').sort((x, y) => (y.fecha ?? '').localeCompare(x.fecha ?? '') || x.trabajo.localeCompare(y.trabajo)), [datos.sanidad]);
  const pendientesTotal = pruebas.filter((e) => pruebaPendiente(e.resultado)).length;
  const trabajos = useMemo(() => {
    const m = new Map<string, { trabajo: string; fecha: string | null; total: number; pend: number }>();
    for (const e of pruebas) {
      const k = e.trabajo || 'Sin trabajo';
      const g = m.get(k) ?? { trabajo: k, fecha: e.fecha, total: 0, pend: 0 };
      g.total++;
      if (pruebaPendiente(e.resultado)) g.pend++;
      if (e.fecha && (!g.fecha || e.fecha > g.fecha)) g.fecha = e.fecha;
      m.set(k, g);
    }
    return [...m.values()].sort((a, b) => (b.fecha ?? '').localeCompare(a.fecha ?? ''));
  }, [pruebas]);
  const filas: Fila[] = useMemo(() => pruebas
    .filter((e) => (ver === 'todas' || pruebaPendiente(e.resultado)) && (!trabajo || (e.trabajo || 'Sin trabajo') === trabajo))
    .map((e) => ({ e, a: ix.porId.get(e.animalId) })), [pruebas, ver, trabajo, ix]);

  const valor = (e: EventoSanidad): Edicion => ed.get(e.id) ?? { resultado: pruebaPendiente(e.resultado) ? '' : e.resultado, nota: e.motivo };
  const poner = (id: string, c: Partial<Edicion>, e: EventoSanidad) => setEd((m) => new Map(m).set(id, { ...valor(e), ...(m.get(id) ?? {}), ...c }));
  const cambiados = [...ed.entries()].filter(([id, v]) => {
    const e = pruebas.find((x) => x.id === id);
    return e && (v.resultado !== (pruebaPendiente(e.resultado) ? '' : e.resultado) || v.nota !== e.motivo);
  });

  const aplicarMasivo = () => {
    if (!masivo) return;
    setEd((m) => { const n = new Map(m); for (const f of visibles) n.set(f.e.id, { ...(n.get(f.e.id) ?? valor(f.e)), resultado: masivo }); return n; });
    setAviso({ ok: true, t: `«${masivo}» puesto a ${num(visibles.length)} pruebas (falta «Guardar»).` });
  };

  const aplicarPegado = () => {
    const { filas: pf } = leerResultadosPegados(pegado);
    const pendPorAnimal = new Map<string, EventoSanidad[]>();
    for (const e of pruebas) if (pruebaPendiente(e.resultado) && (!trabajo || (e.trabajo || 'Sin trabajo') === trabajo)) pendPorAnimal.set(e.animalId, [...(pendPorAnimal.get(e.animalId) ?? []), e]);
    const conPendiente = datos.animales.filter((a) => pendPorAnimal.has(a.id));
    const sin: string[] = [];
    let ok = 0;
    const n = new Map(ed);
    for (const r of pf) {
      if (!r.resultado) { sin.push(`${r.ident} (resultado «${r.crudo || 'vacío'}» no se entiende)`); continue; }
      const c = buscar(r.ident, conPendiente);
      if (c.length !== 1) { sin.push(`${r.ident} (${c.length ? 'coincide con varios' : 'sin prueba pendiente'})`); continue; }
      const e = (pendPorAnimal.get(c[0].animal.id) ?? []).sort((x, y) => (y.fecha ?? '').localeCompare(x.fecha ?? ''))[0];
      n.set(e.id, { ...(n.get(e.id) ?? valor(e)), resultado: r.resultado });
      ok++;
    }
    setEd(n);
    setPegando(false);
    setPegado('');
    setAviso({ ok: sin.length === 0, t: `Del Excel pegado: ${num(ok)} resultados puestos (falta «Guardar»).${sin.length ? ` Sin poner (${num(sin.length)}): ${sin.slice(0, 12).join(' · ')}${sin.length > 12 ? '…' : ''}` : ''}` });
  };

  const guardar = async () => {
    if (!cambiados.length) return;
    setGuardando(true);
    try {
      const r = await api.guardarResultadosPruebas(cambiados.map(([id, v]) => ({ id, resultado: v.resultado, nota: v.nota.trim() })));
      setEd(new Map());
      await recargar();
      const pos = cambiados.filter(([, v]) => v.resultado === 'Positivo').length;
      setAviso({ ok: true, t: `Guardados ${num(r.cambiados)} resultados.${pos ? ` ${num(pos)} positivos: ya se ven en «Animales enfermos» y en la manga.` : ''}` });
    } catch (err) {
      setAviso({ ok: false, t: 'No se guardó nada: ' + api.textoError(err) });
    } finally {
      setGuardando(false);
    }
  };

  return (
    <div className="tarjeta" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <span className="muted">En la manga solo se toma la muestra. Aquí se anota el resultado cuando llega del laboratorio: uno por uno, a todas las filas que se ven, o pegando el Excel del laboratorio.</span>
      <div className="fila" style={{ gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
        <div className="lotes-elegir">
          <button className={ver === 'pendientes' ? 'on' : ''} onClick={() => setVer('pendientes')}>Sin resultado ({num(pendientesTotal)})</button>
          <button className={ver === 'todas' ? 'on' : ''} onClick={() => setVer('todas')}>Todas las pruebas ({num(pruebas.length)})</button>
        </div>
        <select value={trabajo} onChange={(e) => setTrabajo(e.currentTarget.value)} aria-label="Trabajo de la prueba" style={{ maxWidth: 420 }}>
          <option value="">Todos los trabajos</option>
          {trabajos.map((t) => <option key={t.trabajo} value={t.trabajo}>{t.trabajo}{t.fecha ? ` · ${fechaTxt(t.fecha, false)}` : ''} · {t.pend ? `${num(t.pend)} sin resultado` : 'completo'}</option>)}
        </select>
      </div>
      <div className="fila" style={{ gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
        <span className="etiqueta-seccion">A las {num(visibles.length)} que se ven</span>
        <select value={masivo} onChange={(e) => setMasivo(e.currentTarget.value)} aria-label="Resultado para todas">
          <option value="">Resultado…</option>
          {RESULTADOS_PRUEBA.map((r) => <option key={r} value={r}>{r}</option>)}
        </select>
        <button className="boton chico" disabled={!masivo || !visibles.length} onClick={aplicarMasivo}>Poner a todas</button>
        <button className="boton chico" onClick={() => setPegando(!pegando)}>Pegar resultados desde Excel…</button>
      </div>
      {pegando && (
        <div className="caja-formulario" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <span className="muted">Copia en el Excel del laboratorio la columna de identificación (chip, 4 números, lomo, registro o N.º de ternero) y la del RESULTADO, con sus títulos, y pégalas aquí (Ctrl+V). Se buscan entre las pruebas sin resultado{trabajo ? ` de «${trabajo}»` : ''}.</span>
          <textarea rows={6} value={pegado} onChange={(e) => setPegado(e.currentTarget.value)} aria-label="Resultados pegados" placeholder={'CHIP\tRESULTADO\n982000456570394\tNEGATIVO'} style={{ fontFamily: 'var(--mono)', fontSize: 13, padding: 8, borderRadius: 8, border: '1.5px solid #b8c3cf' }} />
          <div className="fila" style={{ gap: 8 }}>
            <button className="boton primario chico" disabled={!pegado.trim()} onClick={aplicarPegado}>Poner los resultados</button>
            <button className="boton chico" onClick={() => { setPegando(false); setPegado(''); }}>Cancelar</button>
          </div>
        </div>
      )}
      {aviso && <div className={'aviso ' + (aviso.ok ? 'ok' : 'error')} onClick={() => setAviso(null)}><span>{aviso.t}</span></div>}
      <TablaDatos filas={filas} clave={(f) => f.e.id} alFiltrar={setVisibles} alto="520px" animal={(f) => f.a} vacio={ver === 'pendientes' ? 'No hay pruebas esperando resultado.' : 'Todavía no hay pruebas.'} columnas={[
        { titulo: 'Animal', valor: (f) => (f.a ? textoAnimal(f.a) : f.e.animalId), celda: (f) => (f.a ? <ChipAnimal a={f.a} /> : '—') },
        { titulo: 'Tropa', valor: (f) => f.a?.lote ?? '' },
        { titulo: 'Prueba', valor: (f) => f.e.producto },
        { titulo: 'Trabajo', valor: (f) => f.e.trabajo },
        { titulo: 'Fecha', valor: (f) => f.e.fecha ?? '', celda: (f) => fechaTxt(f.e.fecha, f.e.fechaAprox) },
        {
          titulo: 'Resultado', valor: (f) => valor(f.e).resultado || 'Sin resultado', clase: (f) => claseRes(valor(f.e).resultado),
          celda: (f) => (
            <select value={valor(f.e).resultado} aria-label="Resultado" onChange={(ev) => poner(f.e.id, { resultado: ev.currentTarget.value }, f.e)} style={{ height: 30 }}>
              <option value="">Sin resultado</option>
              {RESULTADOS_PRUEBA.map((r) => <option key={r} value={r}>{r}</option>)}
            </select>
          ),
        },
        {
          titulo: 'Nota', valor: (f) => valor(f.e).nota,
          celda: (f) => <input type="text" value={valor(f.e).nota} aria-label="Nota del resultado" placeholder="laboratorio, título…" onChange={(ev) => poner(f.e.id, { nota: ev.currentTarget.value }, f.e)} style={{ height: 30, width: 180 }} />,
        },
      ]} />
      <div className="fila" style={{ gap: 8, alignItems: 'center' }}>
        <button className="boton primario" disabled={!cambiados.length || guardando} onClick={() => void guardar()}>{guardando ? 'Guardando…' : `Guardar ${num(cambiados.length)} ${cambiados.length === 1 ? 'resultado' : 'resultados'}`}</button>
        {cambiados.length > 0 && <button className="boton" disabled={guardando} onClick={() => setEd(new Map())}>Deshacer los cambios</button>}
        <span className="suave">Una prueba sin resultado no tapa la anterior: una vaca positiva sigue positiva hasta que llegue el resultado nuevo.</span>
      </div>
    </div>
  );
}
