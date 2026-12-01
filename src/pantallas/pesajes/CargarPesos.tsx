// Cargar los pesos de un trabajo de pesaje en una tabla (01/12/2026): para lo anotado en papel o una balanza sin
// bastón. Es el mismo trabajo que la manga (una jornada): cada animal es una pasada con su peso, se guarda al escribirlo,
// se puede seguir otro día y corregir (un trabajo finalizado pide el motivo de la corrección).
import { useMemo, useRef, useState } from 'react';
import { PESO_MAX, PESO_MIN } from '../../../packages/reglas/src/analisisPesos.ts';
import { buscar } from '../../../packages/reglas/src/identificar.ts';
import type { Jornada, Pasada } from '../../../packages/reglas/src/jornada.ts';
import { enLista, leerNumero } from '../../../packages/reglas/src/jornada.ts';
import { fmt } from '../../../packages/reglas/src/texto.ts';
import type { Datos } from '../../App.tsx';
import * as api from '../../datos/api.ts';
import { ahoraLocal, datosJornadaCambio, datosPasada, nuevoId } from '../../datos/convertir.ts';
import { conBaja } from '../../datos/identidad.ts';
import type { Animal } from '../../datos/tipos.ts';
import { num } from '../../util.ts';
import { ChipAnimal } from '../Identidad.tsx';
import type { BasePesos } from './base.ts';
import { claseSigno, gdpTxt, kg, kgSigno } from './base.ts';
import { anteriorDe } from '../../../packages/reglas/src/analisisPesos.ts';

const equipoDe = (d: Datos) => ({ cabanaId: d.info?.cabanaId ?? 'el-reino', dispositivoId: d.info?.dispositivoId ?? '' });

interface Fila { a: Animal; p: Pasada | null; enLista: boolean }

export function CargarPesos({ datos, base, jornada: j, recargar, volver, irManga }: {
  datos: Datos; base: BasePesos; jornada: Jornada; recargar: () => Promise<void>; volver: () => void; irManga: () => void;
}) {
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null);
  const [agregados, setAgregados] = useState<string[]>([]);
  const [buscarTxt, setBuscarTxt] = useState('');
  const [varios, setVarios] = useState<Animal[]>([]);
  const [textos, setTextos] = useState<Record<string, string>>({});
  const [notas, setNotas] = useState<Record<string, string>>({});
  const [errores, setErrores] = useState<Record<string, string>>({});
  const [guardando, setGuardando] = useState<Record<string, boolean>>({});
  const [pegar, setPegar] = useState(false);
  const [pegado, setPegado] = useState('');
  const [motivo, setMotivo] = useState('');
  // peso que cambia más del 15 % contra el anterior: se pide un segundo Enter (como en la manga)
  const [confirmar, setConfirmar] = useState<Record<string, number>>({});
  const refs = useRef<Record<string, HTMLInputElement | null>>({});
  const cerrada = j.estado === 'cerrada';
  const pasadas = useMemo(() => [...datos.pasadas, ...datos.aisladas.pasadas].filter((p) => p.jornadaId === j.id), [datos.pasadas, datos.aisladas, j.id]);
  const porAnimal = useMemo(() => new Map(pasadas.map((p) => [p.animalId, p])), [pasadas]);
  const filas: Fila[] = useMemo(() => {
    const ids = new Set<string>();
    const out: Fila[] = [];
    const add = (a: Animal | undefined) => { if (!a || ids.has(a.id)) return; ids.add(a.id); out.push({ a, p: porAnimal.get(a.id) ?? null, enLista: enLista(j, a) }); };
    // sin tropas ni lista elegida: solo los que se van agregando (no todo el hato)
    if (j.alcance.lotes.length || j.alcance.animales.length) for (const a of datos.animales) if (enLista(j, a)) add(a);
    for (const p of pasadas) add(base.porId.get(p.animalId));
    for (const id of agregados) add(base.porId.get(id));
    return out;
  }, [datos.animales, pasadas, agregados, j, porAnimal, base.porId]);
  const pesados = filas.filter((f) => f.p?.datos.peso != null).length;
  // otro peso del mismo animal el mismo día, en otro trabajo
  const otroMismoDia = (id: string) => (base.hist.get(id) ?? []).find((d) => d.fecha === j.fecha)?.regs.find((r) => r.trabajo !== j.nombre);

  async function guardar(f: Fila, pesoTxt: string, nota: string) {
    const r = leerNumero(pesoTxt, [PESO_MIN, PESO_MAX]);
    if (!r.ok) { setErrores((e) => ({ ...e, [f.a.id]: r.chip ? 'Es un chip: búscalo arriba.' : `Peso entre ${PESO_MIN} y ${num(PESO_MAX)} kg.` })); return false; }
    const antes = f.p?.datos.peso ?? null;
    const notaAntes = f.p?.datos.nota ?? '';
    if (r.v === antes && nota === notaAntes) { setErrores((e) => ({ ...e, [f.a.id]: '' })); return true; }
    if (r.v === null && !f.p) return true;
    const antP = r.v !== null ? anteriorDe(base.hist, f.a.id, j.fecha).dia : null;
    if (r.v !== null && antP?.valor && Math.abs(r.v - antP.valor) / antP.valor > 0.15 && confirmar[f.a.id] !== r.v) {
      setConfirmar((c) => ({ ...c, [f.a.id]: r.v! }));
      setErrores((e) => ({ ...e, [f.a.id]: `¿Es correcto? ${num(r.v!)} kg contra ${num(antP.valor!)} kg del ${fmt(antP.fecha)} (${r.v! > antP.valor! ? '+' : ''}${num(((r.v! - antP.valor!) / antP.valor!) * 100)} %). Enter otra vez para guardarlo.` }));
      return false;
    }
    if (cerrada && f.p && !motivo.trim()) { setErrores((e) => ({ ...e, [f.a.id]: 'El trabajo está finalizado: escribe arriba el motivo de la corrección.' })); return false; }
    setErrores((e) => ({ ...e, [f.a.id]: '' }));
    setGuardando((g) => ({ ...g, [f.a.id]: true }));
    try {
      const notaFinal = cerrada && f.p ? [nota, `Corrección: ${motivo.trim()}`].filter(Boolean).join(' · ') : nota;
      const hora = ahoraLocal().slice(11, 19);
      const p: Pasada = f.p
        ? { ...f.p, datos: { ...f.p.datos, peso: r.v, nota: notaFinal } }
        : { id: nuevoId(), jornadaId: j.id, animalId: f.a.id, hora, orden: pasadas.length + 1, datos: { leido: f.a.eid || f.a.ternero || f.a.lomo, por: 'tabla de pesos', peso: r.v, cc: null, calif: null, nota: notaFinal, noTrab: null, fueraDeLista: !f.enLista, hechosAMano: true } };
      await api.guardarPasada(datosPasada(j, p, equipoDe(datos)));
      await recargar();
      return true;
    } catch (err) {
      setErrores((e) => ({ ...e, [f.a.id]: 'No se guardó: ' + api.textoError(err) }));
      return false;
    } finally {
      setGuardando((g) => ({ ...g, [f.a.id]: false }));
    }
  }

  const agregar = (a: Animal) => {
    setVarios([]); setBuscarTxt('');
    if (filas.some((f) => f.a.id === a.id)) { setMsg({ ok: false, t: 'Ese animal ya está en este trabajo: escribe su peso en su fila.' }); setTimeout(() => refs.current[a.id]?.focus(), 0); return; }
    if (conBaja(a)) { setMsg({ ok: false, t: 'Ese animal tiene baja: no se agrega.' }); return; }
    setAgregados((l) => [...l, a.id]);
    setMsg(null);
    setTimeout(() => refs.current[a.id]?.focus(), 50);
  };
  const buscarYAgregar = () => {
    const l = buscar(buscarTxt, datos.animales);
    if (!l.length) { setMsg({ ok: false, t: `No encontré «${buscarTxt}» en el inventario.` }); return; }
    const activos = l.filter((c) => !conBaja(c.animal));
    if (activos.length === 1 || l.length === 1) agregar((activos[0] ?? l[0]).animal);
    else setVarios(l.map((c) => c.animal));
  };

  // pegar «identificación ⇥ peso» (una fila por animal) desde Excel
  const lineasPegadas = useMemo(() => pegado.split(/\r?\n/).map((l) => l.trim()).filter(Boolean).map((l) => {
    const partes = l.split(/\t|;|\s{2,}/).map((x) => x.trim()).filter(Boolean);
    const pesoTxt = partes.length > 1 ? partes[partes.length - 1] : '';
    const ident = partes.length > 1 ? partes.slice(0, -1).join(' ') : partes[0];
    const c = buscar(ident, datos.animales);
    const act = c.filter((x) => !conBaja(x.animal));
    const a = act.length === 1 ? act[0].animal : c.length === 1 ? c[0].animal : null;
    const r = leerNumero(pesoTxt, [PESO_MIN, PESO_MAX]);
    return { ident, pesoTxt, a, varios: c.length > 1 && act.length !== 1, peso: r.ok ? r.v : null, error: !a ? (c.length > 1 ? 'Varios animales' : 'No está en el inventario') : !r.ok || r.v === null ? 'Peso inválido' : '' };
  }), [pegado, datos.animales]);
  const repetidosPegados = useMemo(() => { const m = new Map<string, number>(); for (const l of lineasPegadas) if (l.a) m.set(l.a.id, (m.get(l.a.id) ?? 0) + 1); return m; }, [lineasPegadas]);
  async function aplicarPegado() {
    const ok = lineasPegadas.filter((l) => !l.error && l.a && repetidosPegados.get(l.a.id) === 1);
    let n = 0;
    for (const l of ok) {
      const f = filas.find((x) => x.a.id === l.a!.id) ?? { a: l.a!, p: porAnimal.get(l.a!.id) ?? null, enLista: enLista(j, l.a!) };
      if (await guardar(f, String(l.peso).replace('.', ','), f.p?.datos.nota ?? '')) n++;
    }
    setPegar(false); setPegado('');
    setMsg({ ok: true, t: `Se guardaron ${num(n)} pesos.${lineasPegadas.length - n ? ` ${num(lineasPegadas.length - n)} filas no se pasaron (ver el porqué antes de pegar).` : ''}` });
  }

  async function finalizar(abrir: boolean) {
    try {
      await api.guardarJornada(datosJornadaCambio(j.id, abrir ? { estado: 'abierta', cerradaEn: null } : { estado: 'cerrada', cerradaEn: ahoraLocal() }));
      await recargar();
      setMsg({ ok: true, t: abrir ? 'El trabajo volvió a estar en preparación.' : 'Trabajo finalizado. Los pesos se pueden corregir con un motivo.' });
    } catch (err) { setMsg({ ok: false, t: 'No se pudo: ' + api.textoError(err) }); }
  }

  return (
    <div className="tarjeta" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div className="fila" style={{ justifyContent: 'space-between', alignItems: 'flex-start', gap: 10, flexWrap: 'wrap' }}>
        <div>
          <h2 style={{ margin: 0 }}>Cargar pesos · {j.nombre}</h2>
          <span className="muted">{fmt(j.fecha)} · {num(pesados)} de {num(filas.length)} pesados · {cerrada ? 'Finalizado' : 'En preparación (se guarda cada peso al escribirlo; puedes seguir otro día)'}</span>
        </div>
        <div className="fila" style={{ gap: 6 }}>
          <button className="boton chico" onClick={volver}>‹ Volver al trabajo</button>
          {!cerrada && <button className="boton chico" onClick={irManga}>Pesar con el bastón en la manga</button>}
          {!cerrada ? <button className="boton chico primario" onClick={() => void finalizar(false)}>Finalizar trabajo</button> : <button className="boton chico" onClick={() => void finalizar(true)}>Volver a abrir</button>}
        </div>
      </div>
      {cerrada && (
        <label className="campo-selector" style={{ maxWidth: 520 }}><span>Motivo de la corrección (trabajo finalizado)</span>
          <input type="text" value={motivo} onChange={(e) => setMotivo(e.currentTarget.value)} placeholder="Ej.: balanza mal calibrada, se anotó mal" />
        </label>
      )}
      <div className="fila" style={{ gap: 8, alignItems: 'flex-end', flexWrap: 'wrap' }}>
        <label className="campo-selector" style={{ flex: '1 1 320px' }}><span>Agregar un animal (chip, 4 últimos, N.º de ternero, lomo o registro)</span>
          <input type="text" value={buscarTxt} onChange={(e) => setBuscarTxt(e.currentTarget.value)} onKeyDown={(e) => { if (e.key === 'Enter' && buscarTxt.trim()) { e.preventDefault(); buscarYAgregar(); } }} aria-label="Buscar animal para agregar" placeholder="Escribe y Enter" />
        </label>
        <button className="boton chico" disabled={!buscarTxt.trim()} onClick={buscarYAgregar}>Agregar</button>
        <button className="boton chico" onClick={() => setPegar(!pegar)}>{pegar ? 'Cerrar' : 'Pegar desde Excel…'}</button>
      </div>
      {varios.length > 0 && (
        <div className="aviso atencion"><span>Hay varios animales con «{buscarTxt}». Elige uno:</span>
          <div className="fila" style={{ gap: 6, flexWrap: 'wrap' }}>{varios.map((a) => <button key={a.id} className="boton chico" onClick={() => agregar(a)}><ChipAnimal a={a} sinLapiz /> {a.lote}{conBaja(a) ? ' · con baja' : ''}</button>)}</div>
        </div>
      )}
      {pegar && (
        <div className="tarjeta" style={{ display: 'flex', flexDirection: 'column', gap: 6, background: 'var(--fondo-suave, #f6f8fa)' }}>
          <span className="muted">Copia de tu Excel dos columnas, la identificación y el peso (una fila por animal), y pégalas aquí. Antes de guardar se ve qué animal es cada una.</span>
          <textarea rows={5} value={pegado} onChange={(e) => setPegado(e.currentTarget.value)} aria-label="Pesos pegados" placeholder={'982000456570794\t412\n4702-A\t185'} />
          {lineasPegadas.length > 0 && (
            <table className="tabla-mini">
              <thead><tr><th>Escrito</th><th>Animal</th><th className="num">Peso</th><th>Revisión</th></tr></thead>
              <tbody>{lineasPegadas.map((l, i) => (
                <tr key={i}><td>{l.ident}</td><td>{l.a ? <ChipAnimal a={l.a} sinLapiz /> : '—'}</td><td className="num">{l.pesoTxt}</td>
                  <td>{l.error ? <span className="pill ambar">{l.error}</span> : l.a && repetidosPegados.get(l.a.id)! > 1 ? <span className="pill ambar">Repetido en lo pegado</span> : '✓'}</td></tr>
              ))}</tbody>
            </table>
          )}
          <div><button className="boton chico primario" disabled={!lineasPegadas.some((l) => !l.error)} onClick={() => void aplicarPegado()}>Guardar los pesos que están bien</button></div>
        </div>
      )}
      {msg && <div className={'aviso ' + (msg.ok ? 'ok' : 'error')} onClick={() => setMsg(null)}><span>{msg.t}</span></div>}
      <div className="tabla-scroll" style={{ maxHeight: '62vh', overflow: 'auto' }}>
        <table className="tabla cargar-pesos">
          <thead><tr><th>Animal</th><th>N.º / lomo</th><th>Tropa</th><th className="num">Peso anterior</th><th>Peso (kg)</th><th className="num">Diferencia</th><th className="num">Ganancia diaria</th><th>Observación</th><th /></tr></thead>
          <tbody>
            {filas.map((f) => {
              const id = f.a.id;
              const peso = f.p?.datos.peso ?? null;
              const ant = anteriorDe(base.hist, id, j.fecha).dia;
              const dif = peso !== null && ant?.valor != null ? Math.round((peso - ant.valor) * 10) / 10 : null;
              const dias = ant ? Math.round((Date.parse(j.fecha) - Date.parse(ant.fecha)) / 864e5) : 0;
              const otro = otroMismoDia(id);
              const txt = textos[id] ?? (peso === null ? '' : String(peso).replace('.', ','));
              return (
                <tr key={id} className={!f.enLista ? 'fuera-lista' : ''}>
                  <td><ChipAnimal a={f.a} />{!f.enLista && <span className="pill ambar" style={{ marginLeft: 4 }}>Agregado</span>}</td>
                  <td>{f.a.ternero || f.a.lomo}</td>
                  <td>{f.a.lote}</td>
                  <td className="num">{ant ? <>{kg(ant.valor)} <span className="suave">{fmt(ant.fecha)}</span></> : <span className="suave">Sin peso anterior</span>}</td>
                  <td>
                    <input ref={(el: HTMLInputElement | null) => { refs.current[id] = el; }} className="texto peso-celda" inputMode="decimal" value={txt} aria-label={`Peso de ${f.a.eid || f.a.ternero}`}
                      onChange={(e) => { const v = e.currentTarget.value; setTextos((t) => ({ ...t, [id]: v })); }}
                      onBlur={() => void guardar(f, txt, notas[id] ?? f.p?.datos.nota ?? '')}
                      onKeyDown={(e) => {
                        if (e.key !== 'Enter') return;
                        e.preventDefault();
                        void guardar(f, txt, notas[id] ?? f.p?.datos.nota ?? '').then((ok) => {
                          if (!ok) return;
                          const k = filas.findIndex((x) => x.a.id === id);
                          refs.current[filas[k + 1]?.a.id ?? '']?.focus();
                        });
                      }} />
                    {guardando[id] && <span className="suave"> guardando…</span>}
                    {!guardando[id] && peso !== null && !errores[id] && <span className="ok-mini"> ✓</span>}
                    {errores[id] && <div className="error-mini">{errores[id]}</div>}
                    {otro && <div className="aviso-mini">Ya tiene {kg(otro.valor)} ese día en «{otro.trabajo}»</div>}
                  </td>
                  <td className={'num ' + claseSigno(dif)}>{kgSigno(dif)}</td>
                  <td className={'num ' + claseSigno(dif)}>{dif !== null && dias > 0 ? gdpTxt(Math.round((dif / dias) * 1000) / 1000) : '—'}</td>
                  <td><input className="texto" value={notas[id] ?? f.p?.datos.nota ?? ''} aria-label="Observación del pesaje" placeholder="Opcional"
                    onChange={(e) => { const v = e.currentTarget.value; setNotas((n) => ({ ...n, [id]: v })); }}
                    onBlur={() => { if (f.p) void guardar(f, txt, notas[id] ?? ''); }} /></td>
                  <td>{!f.p && !f.enLista && <button className="boton chico" onClick={() => setAgregados((l) => l.filter((x) => x !== id))} title="Quitar de la tabla">×</button>}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <span className="suave">Enter guarda y pasa al siguiente. Un peso vacío no se guarda. Los animales de la lista son los de {j.alcance.lotes.length ? `las tropas ${j.alcance.lotes.join(', ')}` : j.alcance.animales.length ? 'la lista elegida' : 'los que vas agregando'}; los agregados fuera de la lista quedan marcados.</span>
    </div>
  );
}
