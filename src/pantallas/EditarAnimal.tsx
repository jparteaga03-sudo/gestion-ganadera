// Edición rápida de un animal desde cualquier lista (el lápiz ✎ junto a su identificación): sus datos con las mismas
// reglas de la planilla de ANIMALES (lo que se escribe se revisa igual) y sus alertas, que se pueden desactivar con un
// motivo cuando no corresponden (y volver a activar). Cada cambio queda en la auditoría con su valor anterior.
import { useMemo, useState } from 'react';
import { tipoAlerta } from '../../packages/reglas/src/alertas.ts';
import type { AnimalCampos } from '../../packages/reglas/src/campos.ts';
import { CAMPOS_ANIMAL, FUNCIONES } from '../../packages/reglas/src/campos.ts';
import { fmt } from '../../packages/reglas/src/texto.ts';
import type { Datos } from '../App.tsx';
import * as api from '../datos/api.ts';
import { cambiosParaGuardar, datosSilenciar } from '../datos/convertir.ts';
import type { Animal } from '../datos/tipos.ts';
import { ChipAnimal } from './Identidad.tsx';

interface Props {
  datos: Datos;
  animalId: string;
  /** Todas las alertas del animal (también las desactivadas). */
  alertasTodas: string[];
  cerrar: () => void;
  recargar: () => Promise<void>;
}

const GRUPOS: { t: string; claves: string[] }[] = [
  { t: 'Identificación', claves: ['eid', 'eid4', 'lomo', 'ternero', 'areteA', 'rgn', 'rgd', 'la'] },
  { t: 'Datos', claves: ['raza', 'mocho', 'grado', 'sexo', 'nacimiento', 'categoria', 'lote', 'estado', 'funciones'] },
  { t: 'Reproducción', claves: ['estadoRepro', 'fechaServicio', 'partoProbable', 'madreEid', 'madreLid', 'donante', 'padre'] },
  { t: 'Nota', claves: ['nota'] },
];

export default function EditarAnimal({ datos, animalId, alertasTodas, cerrar, recargar }: Props) {
  const a = datos.animales.find((x) => x.id === animalId);
  const defs = useMemo(() => new Map(CAMPOS_ANIMAL.map((d) => [d.clave as string, d])), []);
  const inicial = useMemo(() => (a ? Object.fromEntries(CAMPOS_ANIMAL.map((d) => [d.clave, d.clave === 'funciones' ? '' : d.texto(a as unknown as AnimalCampos)])) : {}), [a]);
  const [txt, setTxt] = useState<Record<string, string>>(inicial);
  const [funciones, setFunciones] = useState<string[]>(a?.funciones ?? []);
  const [errores, setErrores] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null);
  const [guardando, setGuardando] = useState(false);
  const [motivo, setMotivo] = useState<{ tipo: string; texto: string; m: string } | null>(null);
  const silenciadas = datos.silenciadas.filter((s) => s.animalId === animalId);
  if (!a) return null;
  const equipo = { cabanaId: datos.info?.cabanaId ?? 'el-reino', dispositivoId: datos.info?.dispositivoId ?? '' };

  const calcular = (): { cambio: Partial<Animal>; errores: Record<string, string>; avisos: string[] } => {
    let actual = { ...a } as unknown as AnimalCampos & Record<string, unknown>;
    const cambio: Record<string, unknown> = {};
    const errs: Record<string, string> = {};
    const avisos: string[] = [];
    for (const d of CAMPOS_ANIMAL) {
      if (d.clave === 'funciones') continue;
      const t = txt[d.clave] ?? '';
      if (t === inicial[d.clave]) continue;
      const r = d.escribir(t, actual);
      if (r.error) { errs[d.clave] = r.error; continue; }
      if (r.cambio) { Object.assign(cambio, r.cambio); actual = { ...actual, ...r.cambio }; }
      if (r.aviso) avisos.push(`${d.titulo}: ${r.aviso}`);
    }
    const f0 = [...a.funciones].sort().join('|');
    if ([...funciones].sort().join('|') !== f0) cambio.funciones = funciones;
    return { cambio: cambio as Partial<Animal>, errores: errs, avisos };
  };

  const guardar = async () => {
    const r = calcular();
    setErrores(r.errores);
    if (Object.keys(r.errores).length) { setMsg({ ok: false, t: 'Hay datos que revisar (en rojo). No se guardó nada.' }); return; }
    if (!Object.keys(r.cambio).length) { setMsg({ ok: true, t: 'No hay cambios.' }); return; }
    setGuardando(true);
    try {
      await api.guardarCambios(cambiosParaGuardar(new Map([[a.id, a]]), new Map([[a.id, r.cambio]]), [], new Set(), datos.hoy, equipo));
      await recargar();
      setMsg({ ok: true, t: 'Guardado.' + (r.avisos.length ? ' ' + r.avisos.join(' · ') : '') });
    } catch (err) {
      setMsg({ ok: false, t: 'No se guardó: ' + api.textoError(err) });
    } finally {
      setGuardando(false);
    }
  };

  const desactivar = async () => {
    if (!motivo) return;
    if (!motivo.m.trim()) { setMsg({ ok: false, t: 'Escribe por qué no corresponde la alerta.' }); return; }
    try {
      await api.silenciarAlerta(datosSilenciar(a.id, motivo.tipo, motivo.texto, motivo.m.trim(), equipo));
      setMotivo(null);
      await recargar();
      setMsg({ ok: true, t: `Alerta «${motivo.tipo}» desactivada para este animal.` });
    } catch (err) {
      setMsg({ ok: false, t: 'No se pudo desactivar: ' + api.textoError(err) });
    }
  };
  const reactivar = async (id: string) => {
    try {
      await api.reactivarAlerta(id);
      await recargar();
      setMsg({ ok: true, t: 'Alerta activada otra vez.' });
    } catch (err) {
      setMsg({ ok: false, t: 'No se pudo activar: ' + api.textoError(err) });
    }
  };

  const campo = (clave: string) => {
    const d = defs.get(clave);
    if (!d) return null;
    if (clave === 'funciones') {
      return (
        <div key={clave} className="campo-editar ancho">
          <span className="k">{d.titulo}</span>
          <div className="lotes-elegir">
            {FUNCIONES.map((f) => (
              <button key={f} type="button" className={funciones.includes(f) ? 'on' : ''} onClick={() => setFunciones((x) => (x.includes(f) ? x.filter((y) => y !== f) : [...x, f]))}>{f}</button>
            ))}
          </div>
          <span className="suave">Por ejemplo, quita «Ordeño» si la vaca no está en ordeño: deja de figurar «en ordeño» en SANIDAD y en la manga.</span>
        </div>
      );
    }
    const cambiado = (txt[clave] ?? '') !== inicial[clave];
    return (
      <label key={clave} className={'campo-editar' + (errores[clave] ? ' error' : cambiado ? ' cambiado' : '')} title={d.ayuda}>
        <span className="k">{d.titulo}</span>
        {d.opciones ? (
          <select value={txt[clave] ?? ''} onChange={(e) => setTxt({ ...txt, [clave]: e.currentTarget.value })}>
            {!d.opciones.includes(txt[clave] ?? '') && <option value={txt[clave] ?? ''}>{txt[clave] || '—'}</option>}
            {d.opciones.map((o) => <option key={o} value={o}>{o}</option>)}
          </select>
        ) : (
          <input type="text" value={txt[clave] ?? ''} onChange={(e) => setTxt({ ...txt, [clave]: e.currentTarget.value })} />
        )}
        {errores[clave] && <span className="err">{errores[clave]}</span>}
      </label>
    );
  };

  const tiposSil = new Set(silenciadas.map((s) => s.tipo));
  return (
    <div className="dialogo-fondo" onMouseDown={cerrar}>
      <div className="dialogo editar-animal" onMouseDown={(e) => e.stopPropagation()} role="dialog" aria-label="Editar animal">
        <div className="fila" style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
          <div>
            <span className="etiqueta-seccion">Editar animal</span>
            <h2 style={{ margin: '2px 0 0' }}><ChipAnimal a={a} grande sinLapiz /></h2>
            <span className="muted">{[a.raza, a.categoria, a.lote && `lote ${a.lote}`].filter(Boolean).join(' · ')}</span>
          </div>
          <button className="boton chico" onClick={cerrar} aria-label="Cerrar">✕</button>
        </div>
        {msg && <div className={'aviso ' + (msg.ok ? 'ok' : 'error')}><span>{msg.t}</span></div>}

        <section className="panel" style={{ gap: 8 }}>
          <span className="etiqueta-seccion">Alertas</span>
          {!alertasTodas.length && <span className="muted">Sin alertas.</span>}
          {alertasTodas.map((t) => {
            const tipo = tipoAlerta(t);
            const s = silenciadas.find((x) => x.tipo === tipo);
            return (
              <div key={t} className="fila" style={{ alignItems: 'center', justifyContent: 'space-between', gap: 8, borderTop: '1px solid var(--borde)', paddingTop: 6 }}>
                <span style={{ flex: '1 1 260px', textDecoration: s ? 'line-through' : undefined, color: s ? 'var(--texto-2)' : undefined }}>{t}{s && <span className="suave"> · desactivada el {fmt(s.creadoEn.slice(0, 10))}: «{s.motivo}»</span>}</span>
                {s ? <button className="boton chico" onClick={() => reactivar(s.id)}>Activar otra vez</button>
                  : <button className="boton chico rojo" onClick={() => setMotivo({ tipo, texto: t, m: '' })}>No corresponde…</button>}
              </div>
            );
          })}
          {silenciadas.filter((s) => !alertasTodas.some((t) => tipoAlerta(t) === s.tipo)).map((s) => (
            <div key={s.id} className="fila" style={{ alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
              <span className="suave">«{s.tipo}» desactivada («{s.motivo}»); hoy ya no aparece.</span>
              <button className="boton chico" onClick={() => reactivar(s.id)}>Activar otra vez</button>
            </div>
          ))}
          {motivo && !tiposSil.has(motivo.tipo) && (
            <div className="form-notrab">
              <span className="titulo">¿Por qué no corresponde «{motivo.tipo}»?</span>
              <input autoFocus type="text" value={motivo.m} placeholder="Por ejemplo: ya parió el 12/10, lo anoto en NACIMIENTOS" onChange={(e) => setMotivo({ ...motivo, m: e.currentTarget.value })} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); void desactivar(); } }} />
              <div className="acciones">
                <button className="principal" onClick={() => void desactivar()}>Desactivar la alerta</button>
                <button className="boton" onClick={() => setMotivo(null)}>Cancelar</button>
              </div>
              <span className="suave">Solo para este animal. Si la causa cambia (por ejemplo, otro parto atrasado), la puedes volver a activar.</span>
            </div>
          )}
        </section>

        <div className="editar-cuerpo">
          {GRUPOS.map((g) => (
            <section key={g.t} className="panel" style={{ gap: 8 }}>
              <span className="etiqueta-seccion">{g.t}</span>
              <div className="rejilla-editar">{g.claves.map(campo)}</div>
            </section>
          ))}
        </div>
        <div className="fila" style={{ gap: 8, justifyContent: 'flex-end', position: 'sticky', bottom: 0, background: 'var(--superficie)', paddingTop: 8 }}>
          <span className="suave" style={{ marginRight: 'auto', alignSelf: 'center' }}>Lo que escribas se revisa con las mismas reglas de ANIMALES. Cada cambio queda registrado con su valor anterior.</span>
          <button className="boton" onClick={cerrar}>Cerrar</button>
          <button className="boton primario" onClick={() => void guardar()} disabled={guardando}>{guardando ? 'Guardando…' : 'Guardar cambios'}</button>
        </div>
      </div>
    </div>
  );
}
