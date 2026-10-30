// SANIDAD › Animales enfermos › Casos (v0.9.21, pedido del 29/10/2026): cada enfermedad o problema diagnosticado (en la
// manga o aquí) es un caso abierto con su alerta, hasta que se marca «Resuelto» o el animal sale del hato. Se puede
// anotar un problema sin pasar por la manga y sin registrar un tratamiento; los tratamientos, las hormonas y las
// curaciones unidos al caso se ven en su fila.
import { useMemo, useState } from 'react';
import type { Caso } from '../../../packages/reglas/src/casos.ts';
import { ENFERMEDADES, PARTES_CUERPO, casoAbierto } from '../../../packages/reglas/src/casos.ts';
import { leerFecha } from '../../../packages/reglas/src/campos.ts';
import { buscar } from '../../../packages/reglas/src/identificar.ts';
import { diasEntre, fmt } from '../../../packages/reglas/src/texto.ts';
import type { Datos } from '../../App.tsx';
import * as api from '../../datos/api.ts';
import { datosAnotados, nuevoId } from '../../datos/convertir.ts';
import { todosLosCasos } from '../../datos/infoAnimal.ts';
import type { Animal } from '../../datos/tipos.ts';
import { num } from '../../util.ts';
import TablaDatos from '../../componentes/TablaDatos.tsx';
import { ChipAnimal } from '../Identidad.tsx';

const ORIGEN_CASOS = 'Sanidad · Anotado en la app';

export function CasosSanitarios({ datos, recargar }: { datos: Datos; recargar: () => Promise<void> }) {
  const casos = todosLosCasos(datos);
  const porId = useMemo(() => new Map(datos.animales.map((a) => [a.id, a])), [datos.animales]);
  const abiertos = casos.filter(casoAbierto);
  const cerrados = casos.filter((c) => !casoAbierto(c));
  const [nuevo, setNuevo] = useState<{ q: string; animal: Animal | null; enf: string; otra: string; parte: string; nota: string; fecha: string } | null>(null);
  const [cerrar, setCerrar] = useState<{ caso: Caso; fecha: string; nota: string } | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null);
  const [guardando, setGuardando] = useState(false);
  const imp = datos.info?.ultimaImportacion?.id ?? datos.importaciones[0]?.id ?? null;
  const equipo = { cabanaId: datos.info?.cabanaId ?? 'el-reino', dispositivoId: datos.info?.dispositivoId ?? '' };
  const candidatos = nuevo?.q.trim() && !nuevo.animal ? buscar(nuevo.q, datos.animales.filter((a) => a.estado === 'Activo')).slice(0, 6).map((c) => c.animal) : [];

  const guardar = async (l: Parameters<typeof datosAnotados>[0], accion: string, ok: string) => {
    setGuardando(true);
    try {
      await api.guardarTrabajos(datosAnotados(l, ORIGEN_CASOS, accion, imp, equipo));
      await recargar();
      setMsg({ ok: true, t: ok });
      return true;
    } catch (err) {
      setMsg({ ok: false, t: 'No se guardó: ' + api.textoError(err) });
      return false;
    } finally {
      setGuardando(false);
    }
  };
  const anotar = async () => {
    if (!nuevo) return;
    if (!nuevo.animal) { setMsg({ ok: false, t: 'Busca y elige el animal.' }); return; }
    const enf = nuevo.enf === 'Otro' ? nuevo.otra.trim() : nuevo.enf;
    if (!enf) { setMsg({ ok: false, t: 'Elige la enfermedad o el problema.' }); return; }
    const f = leerFecha(nuevo.fecha.trim());
    if (!f) { setMsg({ ok: false, t: 'Escribe la fecha como dd/mm/aaaa.' }); return; }
    if (await guardar([{ animalId: nuevo.animal.id, fecha: f, tipo: 'caso', texto: enf, nota: nuevo.nota.trim(), resultado: 'Abierto', datos: { caso: nuevoId(), parte: nuevo.parte } }], 'caso_abierto', `Caso abierto: ${enf}. Su alerta sigue hasta que lo marques «Resuelto».`)) setNuevo(null);
  };
  const resolver = async () => {
    if (!cerrar) return;
    const f = leerFecha(cerrar.fecha.trim());
    if (!f) { setMsg({ ok: false, t: 'Escribe la fecha como dd/mm/aaaa.' }); return; }
    if (await guardar([{ animalId: cerrar.caso.animalId, fecha: f, tipo: 'casoCerrado', texto: cerrar.caso.enfermedad, nota: cerrar.nota.trim(), resultado: 'Resuelto', datos: { caso: cerrar.caso.id } }], 'caso_resuelto', `Caso de ${cerrar.caso.enfermedad.toLowerCase()} marcado como resuelto.`)) setCerrar(null);
  };
  const columnas = (abiertas: boolean) => [
    { titulo: 'Animal', valor: (c: Caso) => porId.get(c.animalId)?.eid ?? '', celda: (c: Caso) => { const a = porId.get(c.animalId); return a ? <ChipAnimal a={a} /> : '—'; } },
    { titulo: 'Tropa', valor: (c: Caso) => porId.get(c.animalId)?.lote ?? '' },
    { titulo: 'Enfermedad o problema', valor: (c: Caso) => c.enfermedad, celda: (c: Caso) => <strong>{c.enfermedad}</strong> },
    { titulo: 'Parte del cuerpo', valor: (c: Caso) => c.parte },
    { titulo: 'Desde', valor: (c: Caso) => c.fecha ?? '', celda: (c: Caso) => (c.fecha ? fmt(c.fecha) : '—') },
    ...(abiertas ? [{ titulo: 'Días', num: true, valor: (c: Caso) => (c.fecha ? diasEntre(c.fecha, datos.hoy) : null) }] : [
      { titulo: 'Cierre', valor: (c: Caso) => (c.cierre ? `${c.cierre.como}${c.cierre.fecha ? ' el ' + fmt(c.cierre.fecha) : ''}${c.cierre.nota && c.cierre.como === 'Resuelto' ? ' · ' + c.cierre.nota : ''}` : '') },
    ]),
    { titulo: 'Tratamientos y curaciones', valor: (c: Caso) => [...c.tratamientos.map((t) => `${t.hormonal ? 'Hormonal: ' : ''}${t.producto}${t.dosis ? ' ' + t.dosis : ''}${t.fecha ? ' (' + fmt(t.fecha) + ')' : ''}`), ...c.curaciones.map((x) => `Curación ${x.parte.toLowerCase()}: ${x.producto}${x.fecha ? ' (' + fmt(x.fecha) + ')' : ''}`)].join(' · ') || 'Sin tratamiento anotado' },
    { titulo: 'Nota', valor: (c: Caso) => c.nota },
    ...(abiertas ? [{ titulo: '', valor: () => '', celda: (c: Caso) => <button className="boton chico" onClick={() => { setCerrar({ caso: c, fecha: fmt(datos.hoy), nota: '' }); setMsg(null); }}>Resuelto…</button> }] : []),
  ];
  return (
    <div className="panel casos-sanitarios" style={{ gap: 10 }}>
      <div className="fila" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
        <h2 style={{ margin: 0 }}>Casos abiertos: {num(abiertos.length)}</h2>
        {!nuevo && <button className="boton chico primario" onClick={() => { setNuevo({ q: '', animal: null, enf: '', otra: '', parte: '', nota: '', fecha: fmt(datos.hoy) }); setMsg(null); }}>+ Anotar un problema</button>}
      </div>
      <span className="suave">Cada enfermedad o problema queda abierto, con su alerta en la manga, en INICIO y en ANIMALES, hasta que lo marques «Resuelto». Si el animal muere o sale del hato, se cierra solo.</span>
      {msg && <div className={'aviso ' + (msg.ok ? 'ok' : 'error')} onClick={() => setMsg(null)}><span>{msg.t}</span></div>}
      {nuevo && (
        <div className="form-notrab">
          <span className="titulo">Anotar un problema (sin pasar por la manga)</span>
          <div className="rejilla-editar">
            <label className="campo-editar ancho"><span className="k">Animal</span>
              {nuevo.animal
                ? <span className="fila" style={{ gap: 8, alignItems: 'center' }}><ChipAnimal a={nuevo.animal} sinLapiz /><button className="boton chico" onClick={() => setNuevo({ ...nuevo, animal: null })}>Cambiar</button></span>
                : <input autoFocus value={nuevo.q} placeholder="Chip, últimos 4, lomo, ternero o registro" onChange={(e) => setNuevo({ ...nuevo, q: e.currentTarget.value })} />}
            </label>
            {candidatos.length > 0 && <div className="ancho lotes-elegir">{candidatos.map((a) => <button key={a.id} type="button" onClick={() => setNuevo({ ...nuevo, animal: a })}><ChipAnimal a={a} sinLapiz /></button>)}</div>}
            <label className="campo-editar"><span className="k">Enfermedad o problema</span>
              <select value={nuevo.enf} onChange={(e) => setNuevo({ ...nuevo, enf: e.currentTarget.value })}><option value="">Elige…</option>{ENFERMEDADES.map((x) => <option key={x}>{x}</option>)}</select>
            </label>
            {nuevo.enf === 'Otro' && <label className="campo-editar"><span className="k">¿Cuál?</span><input value={nuevo.otra} onChange={(e) => setNuevo({ ...nuevo, otra: e.currentTarget.value })} /></label>}
            <label className="campo-editar"><span className="k">Parte del cuerpo</span>
              <select value={nuevo.parte} onChange={(e) => setNuevo({ ...nuevo, parte: e.currentTarget.value })}><option value="">Sin indicar</option>{PARTES_CUERPO.map((x) => <option key={x}>{x}</option>)}</select>
            </label>
            <label className="campo-editar"><span className="k">Fecha</span><input value={nuevo.fecha} placeholder="dd/mm/aaaa" onChange={(e) => setNuevo({ ...nuevo, fecha: e.currentTarget.value })} /></label>
            <label className="campo-editar ancho"><span className="k">Nota (opcional)</span><input value={nuevo.nota} onChange={(e) => setNuevo({ ...nuevo, nota: e.currentTarget.value })} /></label>
          </div>
          <div className="acciones">
            <button className="principal" disabled={guardando} onClick={() => void anotar()}>Guardar</button>
            <button className="boton" onClick={() => setNuevo(null)}>Cancelar</button>
          </div>
        </div>
      )}
      {cerrar && (
        <div className="form-notrab">
          <span className="titulo">Marcar como resuelto: {cerrar.caso.enfermedad}{cerrar.caso.parte ? ` (${cerrar.caso.parte})` : ''}</span>
          <div className="rejilla-editar">
            <label className="campo-editar"><span className="k">Fecha</span><input value={cerrar.fecha} placeholder="dd/mm/aaaa" onChange={(e) => setCerrar({ ...cerrar, fecha: e.currentTarget.value })} /></label>
            <label className="campo-editar ancho"><span className="k">Nota (opcional)</span><input autoFocus value={cerrar.nota} placeholder="Por ejemplo: sin fiebre, come bien" onChange={(e) => setCerrar({ ...cerrar, nota: e.currentTarget.value })} /></label>
          </div>
          <div className="acciones">
            <button className="principal" disabled={guardando} onClick={() => void resolver()}>Marcar resuelto</button>
            <button className="boton" onClick={() => setCerrar(null)}>Cancelar</button>
          </div>
        </div>
      )}
      {abiertos.length
        ? <TablaDatos<Caso> filas={abiertos} clave={(c) => c.id} alto="min(55vh, 520px)" animal={(c) => porId.get(c.animalId)} columnas={columnas(true)} />
        : <span className="muted">Ningún caso abierto.</span>}
      {cerrados.length > 0 && (
        <details>
          <summary>Casos cerrados ({num(cerrados.length)})</summary>
          <TablaDatos<Caso> filas={cerrados} clave={(c) => c.id} alto="min(45vh, 420px)" animal={(c) => porId.get(c.animalId)} columnas={columnas(false)} />
        </details>
      )}
    </div>
  );
}

/** Para el historial sanitario de un animal: sus casos (abiertos y cerrados) con lo que se le hizo. */
export function CasosDelAnimal({ datos, animalId }: { datos: Datos; animalId: string }) {
  const l = todosLosCasos(datos).filter((c) => c.animalId === animalId);
  if (!l.length) return null;
  return (
    <div className="panel" style={{ gap: 6 }}>
      <span className="etiqueta-seccion">Enfermedades y problemas ({num(l.length)})</span>
      {l.map((c) => (
        <div key={c.id} className={'caso-linea' + (c.cierre ? '' : ' abierto')}>
          <strong>{c.enfermedad}{c.parte ? ` (${c.parte})` : ''}</strong>
          <span>{c.fecha ? `Desde el ${fmt(c.fecha)}` : ''} · {c.cierre ? `${c.cierre.como}${c.cierre.fecha ? ' el ' + fmt(c.cierre.fecha) : ''}` : 'Abierto'}</span>
          {c.nota && <span className="suave">{c.nota}</span>}
          {[...c.tratamientos.map((t) => `${t.hormonal ? 'Hormonal: ' : 'Tratamiento: '}${t.producto}${t.dosis ? ' ' + t.dosis : ''}${t.fecha ? ' (' + fmt(t.fecha) + ')' : ''}`), ...c.curaciones.map((x) => `Curación ${x.parte.toLowerCase()}: ${x.producto}${x.fecha ? ' (' + fmt(x.fecha) + ')' : ''}`)].map((t) => <span key={t} className="suave">· {t}</span>)}
        </div>
      ))}
    </div>
  );
}
