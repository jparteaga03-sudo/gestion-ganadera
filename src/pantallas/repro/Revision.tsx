// Registros para revisar (v0.9.22): lo que la app encontró al cruzar la hoja de vida con los partos.
// - Errores de diagnóstico: anotada VACÍA y parió menos de 240 días después (estaba preñada).
// - Registros imposibles: un servicio anotado mientras estaba preñada de otro que terminó en parto.
// - Partos sin servicio registrado: un toro la sirvió sin que se anotara (monta natural).
// - Crías con la madre mal escrita en el Excel (un número distinto en el chip): se enlazaron igual; corregir el Excel.
// Nada se borra: un registro imposible se puede anular con su motivo (queda en la auditoría y se puede ver).
import { useMemo, useState } from 'react';
import { indiceFamilia } from '../../../packages/reglas/src/familia.ts';
import { TIPO_ANULADO, claveAnulacion } from '../../../packages/reglas/src/revisionRepro.ts';
import { fmt, hoyLocal } from '../../../packages/reglas/src/texto.ts';
import type { Datos } from '../../App.tsx';
import * as api from '../../datos/api.ts';
import { datosAnotados } from '../../datos/convertir.ts';
import type { Animal, EventoRepro } from '../../datos/tipos.ts';
import { num } from '../../util.ts';
import TablaDatos from '../../componentes/TablaDatos.tsx';
import { ChipAnimal, textoAnimal } from '../Identidad.tsx';

/** Botón «Anular este registro…» de un registro imposible: pide el motivo y lo anula (no se borra). */
export function BotonAnularRegistro({ e, datos, recargar, alListo }: { e: EventoRepro; datos: Datos; recargar: () => Promise<void>; alListo?: (t: string) => void }) {
  const [abierto, setAbierto] = useState(false);
  const [motivo, setMotivo] = useState('');
  const [error, setError] = useState('');
  const [guardando, setGuardando] = useState(false);
  const tipo = typeof e.datos?.imposible === 'string' ? e.datos.imposible : e.tipo;
  const guardar = async () => {
    if (!motivo.trim()) { setError('Escribe el motivo (ej.: mal anotado en el Excel; no se inseminó).'); return; }
    setGuardando(true);
    try {
      const clave = claveAnulacion({ animal: e.animalId, tipo, fecha: e.fecha });
      await api.guardarTrabajos(datosAnotados(
        [{ animalId: e.animalId, fecha: hoyLocal(), tipo: TIPO_ANULADO, texto: motivo.trim(), nota: e.titulo, resultado: 'Anulado', datos: { clave, fecha: e.fecha ?? '', tipo, origen: e.origen } }],
        'Corrección de la hoja de vida', 'anular_registro_repro', datos.info?.ultimaImportacion?.id ?? datos.importaciones[0]?.id ?? null,
        { cabanaId: datos.info?.cabanaId ?? 'el-reino', dispositivoId: datos.info?.dispositivoId ?? '' },
      ));
      await recargar();
      setAbierto(false);
      alListo?.('Registro anulado: ya no cuenta en ningún lado. Queda en la auditoría con tu motivo.');
    } catch (err) {
      setError('No se guardó: ' + api.textoError(err));
    } finally {
      setGuardando(false);
    }
  };
  return (
    <>
      <button type="button" className="boton chico rojo" onClick={() => setAbierto(true)}>Anular este registro…</button>
      {abierto && (
        <div className="dialogo-fondo" onMouseDown={() => setAbierto(false)}>
          <div className="dialogo" onMouseDown={(x) => x.stopPropagation()} role="dialog" aria-label="Anular registro">
            <h2 style={{ margin: 0 }}>Anular este registro</h2>
            <span className="muted">{e.titulo}{e.fecha ? ` · ${fmt(e.fecha)}` : ''}. No se borra: deja de contar en estadísticas, candidatas y análisis, y queda en la auditoría con el motivo. Si vuelves a pasar el Excel, sigue anulado.</span>
            <input autoFocus value={motivo} onChange={(x) => setMotivo(x.currentTarget.value)} placeholder="Motivo (ej.: mal anotado en el Excel)" aria-label="Motivo"
              onKeyDown={(x) => { if (x.key === 'Enter') void guardar(); if (x.key === 'Escape') setAbierto(false); }}
              style={{ fontSize: 16, padding: 10, borderRadius: 8, border: '1.5px solid #b8c3cf' }} />
            {error && <span className="campo-aviso" role="alert">{error}</span>}
            <div className="fila" style={{ gap: 8 }}>
              <button className="boton primario" disabled={guardando} onClick={() => void guardar()}>{guardando ? 'Guardando…' : 'Anular'}</button>
              <button className="boton" onClick={() => setAbierto(false)}>Cancelar</button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

type Tipo = 'Error de diagnóstico' | 'Registro imposible' | 'Parto sin servicio registrado' | 'Madre mal escrita' | 'Anulado por ti';
interface Fila { id: string; tipo: Tipo; a: Animal | undefined; fecha: string | null; que: string; e?: EventoRepro }

/** REPRODUCCIÓN › Registros para revisar. */
export function RevisarRegistros({ datos, porId, recargar }: { datos: Datos; porId: Map<string, Animal>; recargar: () => Promise<void> }) {
  const [aviso, setAviso] = useState('');
  const [ver, setVer] = useState<Tipo | ''>('');
  const filas = useMemo(() => filasRevision(datos, porId), [datos, porId]);
  const conteo = (t: Tipo) => filas.filter((f) => f.tipo === t).length;
  const TIPOS: Tipo[] = ['Error de diagnóstico', 'Registro imposible', 'Parto sin servicio registrado', 'Madre mal escrita', 'Anulado por ti'];
  const lista = ver ? filas.filter((f) => f.tipo === ver) : filas;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <span className="muted">
        Lo que la app encontró al comparar los diagnósticos y servicios con los partos. Nada se cambió en tu base: la app muestra cada caso corregido
        con su explicación (una vacía que parió cuenta como preñada y no como aborto; un servicio imposible no cuenta en ningún lado).
      </span>
      {aviso && <div className="aviso ok" onClick={() => setAviso('')}><span>{aviso}</span></div>}
      <div className="rejilla">
        {TIPOS.map((t) => (
          <button key={t} type="button" className={'tarjeta dato' + (ver === t ? ' activa' : '')} style={{ textAlign: 'left', cursor: 'pointer' }} onClick={() => setVer(ver === t ? '' : t)}>
            <span className="etiqueta">{t}</span>
            <span className="valor">{num(conteo(t))}</span>
            <span className="detalle">{DETALLE[t]}</span>
          </button>
        ))}
      </div>
      <div className="panel">
        <TablaDatos filas={lista} clave={(f) => f.id} vacio="Nada para revisar." animal={(f) => f.a} columnas={[
          { titulo: 'Animal', valor: (f) => (f.a ? textoAnimal(f.a) : ''), celda: (f) => (f.a ? <ChipAnimal a={f.a} /> : '—') },
          { titulo: 'Qué es', valor: (f) => f.tipo, clase: (f) => (f.tipo === 'Registro imposible' ? 'resultado mal' : f.tipo === 'Anulado por ti' ? 'resultado gris' : 'resultado falta') },
          { titulo: 'Fecha', valor: (f) => f.fecha ?? '', celda: (f) => fmt(f.fecha) },
          { titulo: 'Explicación', valor: (f) => f.que },
          { titulo: '', sinFiltro: true, valor: () => '', celda: (f) => (f.tipo === 'Registro imposible' && f.e ? <BotonAnularRegistro e={f.e} datos={datos} recargar={recargar} alListo={setAviso} /> : null) },
        ]} />
      </div>
    </div>
  );
}

const DETALLE: Record<Tipo, string> = {
  'Error de diagnóstico': 'Anotada vacía y parió antes de 240 días, o la gestación palpada no cuadra con lo anotado',
  'Registro imposible': 'Servicio anotado cuando ya estaba preñada',
  'Parto sin servicio registrado': 'Parió (o se palpó preñada) sin un servicio que cuadre: monta natural',
  'Madre mal escrita': 'Un número distinto en el chip: se enlazó igual',
  'Anulado por ti': 'Registros que anulaste, con tu motivo',
};

export function filasRevision(datos: Datos, porId: Map<string, Animal>): Fila[] {
  const out: Fila[] = [];
  for (const e of datos.eventos) {
    if (e.datos?.errorGestacion) out.push({ id: e.id, tipo: 'Error de diagnóstico', a: porId.get(e.animalId), fecha: e.fecha, que: e.detalle.split(' · ')[0], e });
    else if (e.datos?.desdePalpacion) out.push({ id: e.id, tipo: 'Parto sin servicio registrado', a: porId.get(e.animalId), fecha: e.fecha, que: e.detalle, e });
    else if (e.datos?.errorDiagnostico) out.push({ id: e.id, tipo: 'Error de diagnóstico', a: porId.get(e.animalId), fecha: e.fecha, que: e.detalle.split(' · ')[0], e });
    else if (e.datos?.imposible) out.push({ id: e.id, tipo: 'Registro imposible', a: porId.get(e.animalId), fecha: e.fecha, que: `${e.titulo.replace(/^Registro imposible: /, '')}: ${e.detalle.split(' · ')[0]}`, e });
    else if (e.datos?.sinServicio) out.push({ id: e.id, tipo: 'Parto sin servicio registrado', a: porId.get(e.animalId), fecha: String(e.datos.sinServicio), que: `Parió el ${fmt(String(e.datos.sinServicio))}; servicio estimado el ${fmt(e.fecha)} (aprox.)`, e });
  }
  const fam = indiceFamilia(datos.animales);
  for (const [id, c] of fam.madreCorregida) {
    const cria = porId.get(id);
    const m = porId.get(fam.madreId.get(id) ?? '');
    out.push({ id: 'madre|' + id, tipo: 'Madre mal escrita', a: m, fecha: cria?.nacimiento ?? null, que: `Su cría ${cria ? textoAnimal(cria) : ''} tiene la madre escrita ${c.escrito} (${c.como}): se enlazó igual; corrígelo con el lápiz ✎ de la cría (Madre)` });
  }
  for (const t of datos.trabajos) {
    if (t.tipo !== TIPO_ANULADO) continue;
    const d = (t.datos ?? {}) as { fecha?: string };
    out.push({ id: t.id, tipo: 'Anulado por ti', a: porId.get(t.animalId), fecha: d.fecha || t.fecha, que: `${t.nota} · Motivo: ${t.texto} · Anulado el ${fmt(t.fecha)}` });
  }
  return out;
}
