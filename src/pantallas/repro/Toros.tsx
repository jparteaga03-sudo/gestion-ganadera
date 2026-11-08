// Catálogo de toros: raza (la de sus hijos o la anotada), nombre, RGD, servicios, preñeces concebidas e hijos vivos en el
// hato. Los toros con su RGD salen de tu Excel (las columnas de IATF y acasalamiento) o se agregan en la app (al escribirlos
// en la manga, al anotar el RGD de una sesión FIV o de la CDN, o a mano aquí).
// v0.9.27 (pedido del dueño del 08/11/2026): cada toro se puede editar (nombre, raza, tipo, RGD, nota, otros nombres),
// quitar del catálogo con su motivo (no se borra: se puede volver a poner) y se ve de dónde salió y dónde aparece.
import { useMemo, useState } from 'react';
import { esServicio } from '../../../packages/reglas/src/historial.ts';
import { toroKey } from '../../../packages/reglas/src/importador.ts';
import { PROPORCIONES_GIROLANDO, fraccion, leerProporcion, textoProporcion } from '../../../packages/reglas/src/proporcion.ts';
import { produccionPorToro, type ToroProd } from '../../../packages/reglas/src/produccion.ts';
import { indiceFamilia } from '../../../packages/reglas/src/familia.ts';
import { diasEntre, fmt } from '../../../packages/reglas/src/texto.ts';
import type { Datos } from '../../App.tsx';
import * as api from '../../datos/api.ts';
import { ahoraLocal, nuevoId } from '../../datos/convertir.ts';
import { buscarToro, nombreToroLimpio, pareceChip } from '../../datos/toros.ts';
import type { Animal, EventoRepro, Toro } from '../../datos/tipos.ts';
import TablaDatos from '../../componentes/TablaDatos.tsx';
import { ChipAnimal, textoAnimal } from '../Identidad.tsx';
import { num } from '../../util.ts';

const TIPOS_TORO = ['Semen', 'Toro del hato'];
const k = (x: string) => x.toUpperCase().replace(/[^A-Z0-9Ñ]/g, '');
/** Todas las claves con que se reconoce al toro: la suya, su nombre y sus otros nombres. */
/** Los otros nombres del toro, sin repetir por mayúsculas, espacios ni guiones, y sin el nombre de ahora. */
const otrosNombres = (t: Toro) => { const vistos = new Set([k(t.nombre)]); return (t.escritoComo ?? []).filter((o) => { const x = k(o); if (!x || vistos.has(x)) return false; vistos.add(x); return true; }); };
const clavesDe = (t: Toro) => [...new Set([t.clave, toroKey(t.nombre), ...(t.escritoComo ?? []).map(toroKey)].filter(Boolean))];

/** De dónde salió el toro, en palabras. */
export function origenToro(t: Toro, importaciones: { id: string; fecha: string }[]): string {
  if (t.importacionId) {
    const imp = importaciones.find((i) => i.id === t.importacionId);
    return `Tu Excel (columnas de IATF, FIV o acasalamiento)${imp ? ` · importado el ${fmt(imp.fecha.slice(0, 10))}` : ''}${t.origen ? ` · antes: ${t.origen}` : ''}`;
  }
  if (t.origen) return t.origen;
  return `Agregado en la app${t.creadoEn ? ` el ${fmt(t.creadoEn.slice(0, 10))}` : ''} (al escribirlo en la manga o al anotar su RGD)`;
}

interface Uso { id: string; animal?: Animal; fecha: string | null; que: string; donde: string }

/** Dónde aparece un toro: servicios, toros asignados (manga, Excel) y campañas. */
function usosDe(t: Toro, datos: Datos, porId: Map<string, Animal>): Uso[] {
  const claves = new Set(clavesDe(t));
  const es = (txt: string) => txt.split(' / ').some((n) => { const l = nombreToroLimpio(n); return claves.has(toroKey(l)) || claves.has(k(l)); });
  const out: Uso[] = [];
  for (const e of datos.eventos) {
    if (!e.toro || !es(e.toro)) continue;
    out.push({ id: e.id, animal: porId.get(e.animalId), fecha: e.fecha, que: esServicio(e) ? (e.tipo === 'transferencia' ? 'Transferencia' : e.tipo === 'monta' ? 'Monta' : 'Inseminación') : e.tipo === 'protocolo' ? 'Toro asignado (Día 0)' : e.titulo, donde: e.programa || e.origen });
  }
  for (const e of datos.trabajos) {
    if ((e.tipo !== 'toro' && e.tipo !== 'servicio') || !e.texto || !es(e.texto)) continue;
    out.push({ id: e.id, animal: porId.get(e.animalId), fecha: e.fecha, que: e.tipo === 'toro' ? 'Toro asignado' : 'Inseminación en la manga', donde: e.origen || e.trabajo });
  }
  for (const m of datos.miembros) {
    if (!m.toro || !es(m.toro)) continue;
    const c = datos.campanas.find((x) => x.id === m.campanaId);
    out.push({ id: 'c' + m.id, animal: porId.get(m.animalId), fecha: c?.desde ?? null, que: 'Toro asignado en la campaña', donde: c?.nombre ?? 'Campaña' });
  }
  return out.sort((a, b) => (b.fecha ?? '').localeCompare(a.fecha ?? ''));
}

interface Form { nombre: string; raza: string; tipo: string; rgd: string; nota: string; otros: string; proporcion: string }
const esGirolando = (r: string) => /GIROLAND/i.test(r);

export function PestanaToros({ datos, recargar }: { datos: Datos; recargar: () => Promise<void> }) {
  const { toros: todos, eventos, animales } = datos;
  const toros = useMemo(() => todos.filter((t) => !t.quitado), [todos]);
  const quitados = useMemo(() => todos.filter((t) => t.quitado), [todos]);
  const [rgd, setRgd] = useState<Record<string, string>>({});
  const [guardando, setGuardando] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null);
  const [editando, setEditando] = useState<{ id: string | null; f: Form } | null>(null);
  const [quitando, setQuitando] = useState<{ t: Toro; motivo: string } | null>(null);
  const [viendo, setViendo] = useState<string | null>(null);
  const porId = useMemo(() => new Map(animales.map((a) => [a.id, a])), [animales]);
  const usos = useMemo(() => {
    const m = new Map<string, number>();
    const porClave = new Map<string, string>();
    for (const t of todos) for (const c of clavesDe(t)) if (!porClave.has(c)) porClave.set(c, t.id);
    for (const e of eventos) {
      if (!esServicio(e) || !e.toro) continue;
      for (const n of e.toro.split(' / ')) {
        const id = porClave.get(toroKey(n)) ?? porClave.get(k(n));
        if (id) m.set(id, (m.get(id) ?? 0) + 1);
      }
    }
    return m;
  }, [todos, eventos]);
  const prod = useMemo(() => {
    // el padre de cada cría: el anotado o, si falta, el toro del servicio de su madre 265 a 300 días antes del nacimiento
    const familia = indiceFamilia(animales);
    const servicios = new Map<string, EventoRepro[]>();
    for (const e of eventos) if (esServicio(e) && e.tipo !== 'aspiracion' && e.toro && e.fecha) servicios.set(e.animalId, [...(servicios.get(e.animalId) ?? []), e]);
    const hijos = animales.map((h) => {
      if (h.padre || !h.nacimiento) return h;
      const madre = familia.madreId.get(h.id);
      const sv = madre ? (servicios.get(madre) ?? []).find((e) => { const d = diasEntre(e.fecha!, h.nacimiento!); return d >= 265 && d <= 300; }) : undefined;
      return sv ? { ...h, padre: sv.toro } : h;
    });
    return produccionPorToro(eventos, hijos, toroKey);
  }, [eventos, animales]);
  /** La producción del toro con todos sus nombres (un toro renombrado sigue sumando lo del nombre viejo). */
  const de = (t: Toro): ToroProd | undefined => {
    const l = clavesDe(t).map((c) => prod.get(c)).filter(Boolean) as ToroProd[];
    if (!l.length) return undefined;
    return l.reduce((a, b) => ({ servicios: a.servicios + b.servicios, prenadas: a.prenadas + b.prenadas, hijosVivos: a.hijosVivos + b.hijosVivos, hijosTotal: a.hijosTotal + b.hijosTotal, raza: a.raza || b.raza }));
  };
  const valor = (t: Toro) => rgd[t.id] ?? t.rgd;
  const cambios = toros.filter((t) => (rgd[t.id] ?? t.rgd).trim() !== t.rgd).map((t) => ({ id: t.id, rgd: (rgd[t.id] ?? '').trim() }));
  const lista = [...toros].sort((a, b) => Number(!!a.rgd) - Number(!!b.rgd) || (usos.get(b.id) ?? b.veces) - (usos.get(a.id) ?? a.veces) || a.nombre.localeCompare(b.nombre));
  const sinRgd = toros.filter((t) => !t.rgd).length;
  const sospechosos = toros.filter((t) => pareceChip(t.nombre));

  const guardarCambios = async (l: Record<string, unknown>[], nuevos: Record<string, unknown>[], ok: string) => {
    setGuardando(true);
    setMsg(null);
    try {
      await api.guardarToros({ cuando: ahoraLocal(), usuario: '', cambios: l as never, nuevos: nuevos as never });
      await recargar();
      setMsg({ ok: true, t: ok });
      return true;
    } catch (err) {
      setMsg({ ok: false, t: 'No se guardó nada: ' + api.textoError(err) });
      return false;
    } finally {
      setGuardando(false);
    }
  };
  const guardarRgd = () => guardarCambios(cambios, [], `Guardado: ${num(cambios.length)} ${cambios.length === 1 ? 'toro' : 'toros'} con su RGD. Cada cambio quedó registrado con su valor anterior.`).then((ok) => { if (ok) setRgd({}); });

  const abrirEditar = (t: Toro | null) => {
    setQuitando(null);
    setEditando(t
      ? { id: t.id, f: { nombre: t.nombre, raza: t.raza || de(t)?.raza || '', tipo: t.tipo === 'toro' || t.tipo === 'Toro del hato' ? 'Toro del hato' : t.tipo ? 'Semen' : '', rgd: t.rgd, nota: t.nota ?? '', otros: otrosNombres(t).join(', '), proporcion: t.proporcion ?? '' } }
      : { id: null, f: { nombre: '', raza: '', tipo: 'Semen', rgd: '', nota: '', otros: '', proporcion: '' } });
  };
  const guardarEditar = async () => {
    if (!editando) return;
    const f = editando.f;
    const nombre = f.nombre.trim().replace(/\s+/g, ' ');
    if (!nombre) { setMsg({ ok: false, t: 'Escribe el nombre del toro.' }); return; }
    if (pareceChip(nombre)) { setMsg({ ok: false, t: 'Eso parece un chip, no el nombre de un toro.' }); return; }
    const otro = buscarToro(todos.filter((t) => t.id !== editando.id), nombre);
    if (otro) { setMsg({ ok: false, t: `Ya hay un toro «${otro.nombre}» en el catálogo${otro.quitado ? ' (quitado: vuelve a ponerlo abajo)' : ''}.` }); return; }
    const otros = f.otros.split(',').map((x) => x.trim()).filter(Boolean);
    // v0.9.28: la proporción racial de un Girolando (parte Holando), para calcular la de sus hijos
    const pv = f.proporcion.trim() ? leerProporcion(f.proporcion) : null;
    if (f.proporcion.trim() && (pv === null || pv <= 0 || pv >= 1)) { setMsg({ ok: false, t: 'Escribe la proporción como fracción de Holando, por ejemplo 5/8 (5/8 Holando · 3/8 Gyr).' }); return; }
    const proporcion = pv === null ? '' : fraccion(pv);
    if (editando.id) {
      const t = todos.find((x) => x.id === editando.id)!;
      // el nombre de antes queda como «otro nombre»: así los servicios y los hijos anotados con ese nombre siguen siendo suyos
      // se conservan todas las formas en que venía escrito (del Excel) y las que el dueño agregue
      const escrito = [...new Set([...(t.escritoComo ?? []).filter((o) => otros.some((x) => k(x) === k(o)) || k(o) === k(t.nombre)), ...otros, ...(k(t.nombre) !== k(nombre) ? [t.nombre] : [])])].filter((o) => k(o) !== k(nombre) || o !== nombre);
      const ok = await guardarCambios([{ id: t.id, nombre, raza: f.raza, tipo: f.tipo, rgd: f.rgd.trim().toUpperCase(), nota: f.nota, escrito_como: JSON.stringify(escrito), proporcion }], [], `«${nombre}» guardado.${k(t.nombre) !== k(nombre) ? ` Lo anotado como «${t.nombre}» sigue contando para este toro.` : ''}`);
      if (ok) setEditando(null);
    } else {
      const ok = await guardarCambios([], [{
        id: nuevoId(), cabana_id: datos.info?.cabanaId ?? 'el-reino', clave: toroKey(nombre), nombre, escrito_como: JSON.stringify([nombre, ...otros]), veces: 0,
        rgd: f.rgd.trim().toUpperCase() || null, raza: f.raza || null, tipo: f.tipo || 'Semen', nota: f.nota || null, proporcion: proporcion || null, origen: `Agregado a mano en el catálogo el ${fmt(datos.hoy)}`,
        creado_en: ahoraLocal(), creado_por: '', dispositivo_id: datos.info?.dispositivoId ?? '', anulado: 0,
      }], `«${nombre}» agregado al catálogo.`);
      if (ok) setEditando(null);
    }
  };
  const quitar = async () => {
    if (!quitando) return;
    if (!quitando.motivo.trim()) { setMsg({ ok: false, t: 'Escribe por qué lo quitas (ej.: era el chip de una vaca; está repetido).' }); return; }
    const ok = await guardarCambios([{ id: quitando.t.id, quitado: 1, motivo: quitando.motivo.trim() }], [], `«${quitando.t.nombre}» quitado del catálogo. Lo que ya estaba anotado con ese nombre no cambia; puedes volver a ponerlo abajo, en «Toros quitados».`);
    if (ok) setQuitando(null);
  };

  const tViendo = viendo ? todos.find((t) => t.id === viendo) : undefined;
  const usosViendo = useMemo(() => (tViendo ? usosDe(tViendo, datos, porId) : []), [tViendo, datos, porId]);

  return (
    <div className="tarjeta" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div className="fila" style={{ alignItems: 'center', justifyContent: 'space-between' }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
          <h2>Catálogo de toros</h2>
          <span className="muted">
            Preñeces concebidas = servicios con diagnóstico de preñada; en los servicios con dos toros cuenta el último (ej. «El Criador / Carcaza» → Carcaza). Hijos = animales con ese padre (anotado, o el toro del servicio de su madre 265 a 300 días antes de nacer). El RGD que anotes aquí aparece junto al toro en todos lados (tu Excel no lo trae). Toca ✎ para cambiar el nombre, la raza o la nota de un toro; «De dónde sale» muestra cómo llegó al catálogo y dónde aparece.
            {sinRgd > 0 && ` Faltan ${num(sinRgd)} RGD.`}
          </span>
        </div>
        <div className="fila" style={{ gap: 8 }}>
          <button className="boton chico" onClick={() => abrirEditar(null)}>+ Agregar un toro</button>
          <button className="boton primario chico" onClick={() => void guardarRgd()} disabled={!cambios.length || guardando}>
            {guardando ? 'Guardando…' : cambios.length ? `Guardar ${num(cambios.length)} ${cambios.length === 1 ? 'RGD' : 'RGD'}` : 'Guardar RGD'}
          </button>
        </div>
      </div>
      {msg && <div className={'aviso ' + (msg.ok ? 'ok' : 'error')} onClick={() => setMsg(null)}><span>{msg.t}</span></div>}
      {sospechosos.length > 0 && (
        <div className="aviso error">
          <span>
            {sospechosos.length === 1 ? 'Un «toro» del catálogo es' : `${num(sospechosos.length)} «toros» del catálogo son`} un número de chip ({sospechosos.map((t) => t.nombre).join(', ')}): seguramente el bastón leyó un chip con el cursor en la casilla del toro. Toca «De dónde sale» para ver en qué jornada y animal pasó, y «Quitar» para sacarlo. Desde esta versión la manga ya no lo acepta como toro.
          </span>
        </div>
      )}

      {editando && (
        <div className="panel" style={{ gap: 8 }}>
          <h3 className="titulo-seccion" style={{ margin: 0 }}>{editando.id ? `Editar «${todos.find((t) => t.id === editando.id)?.nombre}»` : 'Agregar un toro al catálogo'}</h3>
          <div className="fila" style={{ gap: 10, flexWrap: 'wrap', alignItems: 'flex-end' }}>
            <label className="campo-chico">Nombre<input value={editando.f.nombre} onChange={(e) => setEditando({ ...editando, f: { ...editando.f, nombre: e.currentTarget.value } })} style={{ width: 220 }} /></label>
            <label className="campo-chico">RGD<input value={editando.f.rgd} onChange={(e) => setEditando({ ...editando, f: { ...editando.f, rgd: e.currentTarget.value } })} placeholder="Sin RGD" style={{ width: 140 }} /></label>
            <label className="campo-chico">Raza<input list="razas-toro" value={editando.f.raza} onChange={(e) => setEditando({ ...editando, f: { ...editando.f, raza: e.currentTarget.value } })} placeholder="La de sus hijos" style={{ width: 140 }} />
              <datalist id="razas-toro">{['Nelore', 'Gyr', 'Girolando', 'Holstein', 'Brahman', 'Angus'].map((r) => <option key={r} value={r} />)}</datalist>
            </label>
            <label className="campo-chico">Tipo
              <select value={editando.f.tipo} onChange={(e) => setEditando({ ...editando, f: { ...editando.f, tipo: e.currentTarget.value } })}>
                <option value="">Sin anotar</option>
                {TIPOS_TORO.map((x) => <option key={x} value={x}>{x}</option>)}
              </select>
            </label>
            {(esGirolando(editando.f.raza) || editando.f.proporcion) && (
              <label className="campo-chico">Proporción racial (parte Holando)
                <input list="proporciones-toro" value={editando.f.proporcion} onChange={(e) => setEditando({ ...editando, f: { ...editando.f, proporcion: e.currentTarget.value } })} placeholder="ej. 5/8" style={{ width: 120, borderColor: editando.f.proporcion.trim() ? undefined : 'var(--ambar)' }} />
                <datalist id="proporciones-toro">{PROPORCIONES_GIROLANDO.map((x) => <option key={x} value={x} label={textoProporcion(leerProporcion(x))} />)}</datalist>
                <span className="suave">{editando.f.proporcion.trim() ? textoProporcion(leerProporcion(editando.f.proporcion)) || 'No se entiende: escribe 5/8, 3/4…' : 'Con ella se calcula la de sus hijos'}</span>
              </label>
            )}
            <label className="campo-chico" style={{ flex: '1 1 260px' }}>Otros nombres con que aparece (separados por coma)<input value={editando.f.otros} onChange={(e) => setEditando({ ...editando, f: { ...editando.f, otros: e.currentTarget.value } })} placeholder="ej. Magnus Maxima" /></label>
            <label className="campo-chico" style={{ flex: '1 1 260px' }}>Nota<input value={editando.f.nota} onChange={(e) => setEditando({ ...editando, f: { ...editando.f, nota: e.currentTarget.value } })} placeholder="ej. pajuelas en el termo 2" /></label>
          </div>
          {editando.id && <span className="suave">Si cambias el nombre, lo anotado con el nombre de antes (servicios, hijos, asignaciones) sigue contando para este toro. Cada cambio queda en la auditoría.</span>}
          <div className="fila" style={{ gap: 8 }}>
            <button className="boton primario chico" disabled={guardando} onClick={() => void guardarEditar()}>{guardando ? 'Guardando…' : editando.id ? 'Guardar' : 'Agregar'}</button>
            <button className="boton chico" onClick={() => setEditando(null)}>Cancelar</button>
          </div>
        </div>
      )}

      {quitando && (
        <div className="panel" style={{ gap: 8, borderColor: '#B42318' }}>
          <h3 className="titulo-seccion" style={{ margin: 0 }}>Quitar «{quitando.t.nombre}» del catálogo</h3>
          <span className="suave">No se borra nada: lo que ya está anotado con este toro (servicios, hijos, asignaciones) queda igual. Deja de aparecer en el catálogo y en las listas para elegir toro. Puedes volver a ponerlo.</span>
          <label className="campo-chico">¿Por qué lo quitas?
            <input value={quitando.motivo} autoFocus onChange={(e) => setQuitando({ ...quitando, motivo: e.currentTarget.value })} placeholder="ej. Era el chip de una vaca; está repetido" style={{ width: 420 }} />
          </label>
          <div className="fila" style={{ gap: 6, flexWrap: 'wrap' }}>
            {['Era el chip de una vaca', 'Está repetido', 'Mal escrito', 'Ya no se usa'].map((m) => <button key={m} type="button" className="boton chico" onClick={() => setQuitando({ ...quitando, motivo: m })}>{m}</button>)}
          </div>
          <div className="fila" style={{ gap: 8 }}>
            <button className="boton rojo chico" disabled={guardando} onClick={() => void quitar()}>Quitar del catálogo</button>
            <button className="boton chico" onClick={() => setQuitando(null)}>Cancelar</button>
          </div>
        </div>
      )}

      {tViendo && (
        <div className="panel" style={{ gap: 8 }}>
          <div className="fila" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
            <h3 className="titulo-seccion" style={{ margin: 0 }}>De dónde sale «{tViendo.nombre}»</h3>
            <button className="boton chico" onClick={() => setViendo(null)}>Cerrar</button>
          </div>
          <div><strong>Cómo llegó al catálogo:</strong> {origenToro(tViendo, datos.importaciones)}</div>
          {otrosNombres(tViendo).length > 0 && <div><strong>Otros nombres:</strong> {otrosNombres(tViendo).join(', ')}</div>}
          {tViendo.nota && <div><strong>Nota:</strong> {tViendo.nota}</div>}
          <div><strong>Dónde aparece:</strong> {usosViendo.length ? `${num(usosViendo.length)} ${usosViendo.length === 1 ? 'vez' : 'veces'}` : 'En ningún servicio, asignación ni campaña.'}</div>
          {usosViendo.length > 0 && (
            <TablaDatos<Uso> filas={usosViendo} clave={(u) => u.id} alto="320px" columnas={[
              { titulo: 'Fecha', valor: (u) => u.fecha ?? '', celda: (u) => (u.fecha ? fmt(u.fecha) : 'Sin fecha') },
              { titulo: 'Qué', valor: (u) => u.que },
              { titulo: 'Animal', valor: (u) => (u.animal ? textoAnimal(u.animal) : ''), celda: (u) => (u.animal ? <ChipAnimal a={u.animal} /> : '—') },
              { titulo: 'Dónde', valor: (u) => u.donde },
            ]} />
          )}
        </div>
      )}

      <TablaDatos<Toro>
        filas={lista} clave={(t) => t.id} vacio="Todavía no hay toros: salen de tu Excel al importarlo, o agrégalos con «+ Agregar un toro»."
        filaClase={(t) => (pareceChip(t.nombre) ? 'fila-baja' : '')}
        columnas={[
          { titulo: 'Toro', valor: (t) => t.nombre, celda: (t) => <span><strong>{t.nombre}</strong>{t.nota ? <div className="suave">{t.nota}</div> : null}</span> },
          { titulo: 'De dónde sale', valor: (t) => (t.importacionId ? 'Tu Excel' : t.origen?.startsWith('Manga') ? 'Manga' : 'Agregado en la app'), celda: (t) => <button type="button" className="boton chico" title={origenToro(t, datos.importaciones)} onClick={() => setViendo(t.id)}>{t.importacionId ? 'Tu Excel' : t.origen?.startsWith('Manga') ? 'Manga' : 'En la app'} · ver</button> },
          { titulo: 'Raza', valor: (t) => t.raza || de(t)?.raza || '', celda: (t) => (t.raza ? t.raza : de(t)?.raza ? <span className="suave">{de(t)!.raza} (de sus hijos)</span> : '') },
          { titulo: 'Proporción racial', valor: (t) => (t.proporcion ? textoProporcion(leerProporcion(t.proporcion)) : esGirolando(t.raza || de(t)?.raza || '') ? 'Falta' : ''),
            celda: (t) => (t.proporcion ? textoProporcion(leerProporcion(t.proporcion)) : esGirolando(t.raza || de(t)?.raza || '') ? <button type="button" className="pill ambar" style={{ border: 0, cursor: 'pointer' }} title="Anótala para calcular la proporción de sus hijos" onClick={() => abrirEditar(t)}>Falta: anótala</button> : '') },
          { titulo: 'Tipo', valor: (t) => (t.tipo === 'Toro del hato' || t.tipo === 'toro' ? 'Toro del hato' : t.tipo ? 'Semen' : '') },
          { titulo: 'Servicios', num: true, valor: (t) => de(t)?.servicios ?? usos.get(t.id) ?? t.veces },
          { titulo: 'Preñeces concebidas', num: true, valor: (t) => de(t)?.prenadas ?? 0, celda: (t) => <>{num(de(t)?.prenadas ?? 0)}{(de(t)?.servicios ?? 0) > 0 && <span className="suave"> {num((100 * (de(t)?.prenadas ?? 0)) / de(t)!.servicios)} %</span>}</> },
          { titulo: 'Hijos vivos en el hato', num: true, valor: (t) => de(t)?.hijosVivos ?? 0, clase: () => 'resultado ok' },
          { titulo: 'Hijos en total', num: true, valor: (t) => de(t)?.hijosTotal ?? 0 },
          {
            titulo: 'RGD', valor: (t) => valor(t).trim(),
            celda: (t) => (
              <input
                className={'entrada-rgd' + (valor(t).trim() ? '' : ' falta')}
                value={valor(t)}
                onChange={(e) => { const v = e.currentTarget.value; setRgd((x) => ({ ...x, [t.id]: v })); }}
                placeholder="Falta el RGD"
                aria-label={'RGD de ' + t.nombre}
              />
            ),
          },
          {
            titulo: '', sinFiltro: true, valor: () => '',
            celda: (t) => (
              <span className="fila" style={{ gap: 4, flexWrap: 'nowrap' }}>
                <button type="button" className="boton chico" title="Editar nombre, raza, tipo, RGD y nota" onClick={() => abrirEditar(t)}>✎ Editar</button>
                <button type="button" className="boton chico" title="Quitar del catálogo" onClick={() => { setEditando(null); setQuitando({ t, motivo: pareceChip(t.nombre) ? 'Era el chip de una vaca' : '' }); }}>Quitar</button>
              </span>
            ),
          },
        ]}
      />

      {quitados.length > 0 && (
        <details>
          <summary>Toros quitados ({num(quitados.length)})</summary>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginTop: 8 }}>
            {quitados.map((t) => (
              <div key={t.id} className="fila" style={{ gap: 8, alignItems: 'center' }}>
                <strong>{t.nombre}</strong>
                <span className="suave">{origenToro(t, datos.importaciones)}</span>
                <button type="button" className="boton chico" onClick={() => setViendo(t.id)}>De dónde sale</button>
                <button type="button" className="boton chico" disabled={guardando} onClick={() => void guardarCambios([{ id: t.id, quitado: 0 }], [], `«${t.nombre}» volvió al catálogo.`)}>Volver a poner</button>
              </div>
            ))}
          </div>
        </details>
      )}
    </div>
  );
}
