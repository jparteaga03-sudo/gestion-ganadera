// Edición rápida de un animal desde cualquier lista (el lápiz ✎ junto a su identificación): sus datos con las mismas
// reglas de la planilla de ANIMALES (lo que se escribe se revisa igual) y sus alertas, que se pueden desactivar con un
// motivo cuando no corresponden (y volver a activar). Cada cambio queda en la auditoría con su valor anterior.
import type { ModoEditor } from './editorContexto.ts';
import { useEffect, useMemo, useRef, useState } from 'react';
import { tipoAlerta } from '../../packages/reglas/src/alertas.ts';
import type { AnimalCampos } from '../../packages/reglas/src/campos.ts';
import { CAMPOS_ANIMAL, FUNCIONES, leerFecha } from '../../packages/reglas/src/campos.ts';
import { DESTINOS_BAJA, TIPOS_BAJA } from '../../packages/reglas/src/bajas.ts';
import { fmt } from '../../packages/reglas/src/texto.ts';
import { num } from '../util.ts';
import type { Datos } from '../App.tsx';
import * as api from '../datos/api.ts';
import { cambiosParaGuardar, datosAnotados, datosGestacionEstimada, datosSilenciar } from '../datos/convertir.ts';
import { infoAnimales } from '../datos/infoAnimal.ts';
import { rebasarTextos } from '../datos/rebasar.ts';
import { textoProductivo } from '../../packages/reglas/src/productivo.ts';
import { DIAS_GESTACION, leerGestacion, servicioEstimado, textoGestacion } from '../../packages/reglas/src/gestacion.ts';
import { sumarDias } from '../../packages/reglas/src/texto.ts';
import type { Animal } from '../datos/tipos.ts';
import { ChipAnimal } from './Identidad.tsx';
import { competenciaDe } from '../datos/aislados.ts';
import { conBaja } from '../datos/identidad.ts';
import { AisladosAnotados, DescarteAnimal, NotasAnimal, TrabajoAisladoAnimal } from './aislados/AccionesAnimal.tsx';

interface Props {
  datos: Datos;
  animalId: string;
  /** Todas las alertas del animal (también las desactivadas). */
  alertasTodas: string[];
  cerrar: () => void;
  recargar: () => Promise<void>;
  /** «baja»: abre con el formulario para dar de baja. */
  modo?: ModoEditor;
  /** 27/11/2026: la pantalla desde la que se abrió (decide qué trabajos aislados deja anotar) y su nombre. */
  pantalla?: string;
  donde?: string;
}

interface FormBaja { tipo: string; fecha: string; causa: string; destino: string; comprador: string; peso: string; precio: string }

const GRUPOS: { t: string; claves: string[] }[] = [
  { t: 'Identificación', claves: ['eid', 'eid4', 'lomo', 'ternero', 'areteA', 'rgn', 'rgd', 'la'] },
  { t: 'Datos', claves: ['raza', 'mocho', 'grado', 'sexo', 'nacimiento', 'pesoNacimiento', 'categoria', 'lote', 'estado', 'funciones'] },
  { t: 'Reproducción', claves: ['estadoRepro', 'fechaServicio', 'partoProbable', 'madreEid', 'madreLid', 'donante', 'padre'] },
  { t: 'Nota', claves: ['nota'] },
];

export default function EditarAnimal({ datos, animalId, alertasTodas, cerrar, recargar, modo, pantalla = '', donde = '' }: Props) {
  const comp = competenciaDe(pantalla);
  const [aislado, setAislado] = useState(false);
  const a = datos.animales.find((x) => x.id === animalId);
  const defs = useMemo(() => new Map(CAMPOS_ANIMAL.map((d) => [d.clave as string, d])), []);
  const inicial = useMemo(() => (a ? Object.fromEntries(CAMPOS_ANIMAL.map((d) => [d.clave, d.clave === 'funciones' ? '' : d.texto(a as unknown as AnimalCampos)])) : {}), [a]);
  const [txt, setTxt] = useState<Record<string, string>>(inicial);
  const [funciones, setFunciones] = useState<string[]>(a?.funciones ?? []);
  // Cuando el animal cambia por otra acción con el editor abierto (registrar la baja, volver a activo, cerrar una
  // jornada que lo cambió de tropa…), los campos que no se tocaron toman el valor nuevo. Antes quedaban con el valor
  // viejo y «Guardar cambios» lo volvía a escribir encima: la baja recién registrada se borraba (IMG_84, v0.9.22).
  const previo = useRef({ inicial, funciones: a?.funciones ?? [] });
  useEffect(() => {
    const viejo = previo.current;
    const funcionesNuevas = a?.funciones ?? [];
    if (viejo.inicial !== inicial) {
      setTxt((t) => rebasarTextos(t, viejo.inicial, inicial));
      const iguales = (x: string[], y: string[]) => [...x].sort().join('|') === [...y].sort().join('|');
      setFunciones((f) => (iguales(f, viejo.funciones) ? funcionesNuevas : f));
    }
    previo.current = { inicial, funciones: funcionesNuevas };
  }, [inicial, a]);
  // pedido del 01/11/2026: el lote se elige de TODAS las tropas que existen (o se escribe una nueva)
  const lotesTodos = useMemo(() => {
    const n = new Map<string, number>();
    for (const x of datos.animales) if (x.lote?.trim()) n.set(x.lote.trim(), (n.get(x.lote.trim()) ?? 0) + (x.estado === 'Activo' ? 1 : 0));
    return [...n.entries()].sort((p, q) => q[1] - p[1] || p[0].localeCompare(q[0])).map(([l, k]) => ({ lote: l, n: k }));
  }, [datos.animales]);
  const [loteNuevo, setLoteNuevo] = useState(false);
  const [errores, setErrores] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null);
  const [guardando, setGuardando] = useState(false);
  const [motivo, setMotivo] = useState<{ tipo: string; texto: string; m: string } | null>(null);
  // gestación estimada al palpar (sin fecha de servicio): calcula la fecha de servicio y el parto
  const [gest, setGest] = useState({ txt: '', palp: fmt(datos.hoy) });
  const [estimada, setEstimada] = useState<{ palpacion: string; dias: number; servicio: string } | null>(null);
  const silenciadas = datos.silenciadas.filter((s) => s.animalId === animalId);
  const [baja, setBaja] = useState<FormBaja | null>(modo && a && a.estado === 'Activo'
    ? { tipo: modo === 'venta' ? 'Vendido' : modo === 'muerte' ? 'Muerto' : 'Descarte', fecha: fmt(datos.hoy), causa: '', destino: '', comprador: '', peso: '', precio: '' } : null);
  // v0.9.21: corregir a mano el estado productivo (solo vacas de ordeño), con motivo
  const [prod, setProd] = useState<{ estado: 'En producción' | 'Seca'; fecha: string; motivo: string } | null>(null);
  if (!a) return null;
  const infoProd = infoAnimales(datos).get(a.id)?.productivo ?? null;
  const guardarProductivo = async () => {
    if (!prod) return;
    const f = leerFecha(prod.fecha.trim());
    if (!f) { setMsg({ ok: false, t: 'Escribe la fecha como dd/mm/aaaa.' }); return; }
    if (!prod.motivo.trim()) { setMsg({ ok: false, t: 'Escribe el motivo de la corrección.' }); return; }
    setGuardando(true);
    try {
      await api.guardarTrabajos(datosAnotados([{ animalId: a.id, fecha: f, tipo: 'estadoProductivo', texto: prod.estado, nota: prod.motivo.trim(), resultado: prod.estado }], 'Corrección del estado productivo', 'estado_productivo', datos.info?.ultimaImportacion?.id ?? datos.importaciones[0]?.id ?? null, { cabanaId: datos.info?.cabanaId ?? 'el-reino', dispositivoId: datos.info?.dispositivoId ?? '' }));
      await recargar();
      setProd(null);
      setMsg({ ok: true, t: `Estado productivo: ${prod.estado} desde el ${fmt(f)}.` });
    } catch (err) {
      setMsg({ ok: false, t: 'No se guardó: ' + api.textoError(err) });
    } finally {
      setGuardando(false);
    }
  };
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
    if (baja) { setMsg({ ok: false, t: 'Tienes una baja sin registrar: toca «Registrar la baja» o «Cancelar» antes de guardar otros cambios.' }); return; }
    const r = calcular();
    setErrores(r.errores);
    if (Object.keys(r.errores).length) { setMsg({ ok: false, t: 'Hay datos que revisar (en rojo). No se guardó nada.' }); return; }
    if (!Object.keys(r.cambio).length) { setMsg({ ok: true, t: 'No hay cambios.' }); return; }
    setGuardando(true);
    try {
      await api.guardarCambios(cambiosParaGuardar(new Map([[a.id, a]]), new Map([[a.id, r.cambio]]), [], new Set(), datos.hoy, equipo));
      if (estimada && r.cambio.fechaServicio === estimada.servicio) {
        await api.guardarTrabajos(datosGestacionEstimada(a.id, estimada.palpacion, estimada.dias, estimada.servicio, datos.info?.ultimaImportacion?.id ?? datos.importaciones[0]?.id ?? null, equipo));
      }
      await recargar();
      // guardado: se cierra (el «✓ Guardado» lo confirma); si hay avisos, queda abierta para leerlos
      if (!r.avisos.length) { cerrar(); return; }
      setMsg({ ok: true, t: 'Guardado. ' + r.avisos.join(' · ') });
    } catch (err) {
      setMsg({ ok: false, t: 'No se guardó: ' + api.textoError(err) });
    } finally {
      setGuardando(false);
    }
  };

  const numero = (t: string): number | null | 'error' => {
    const x = t.trim().replace(/\./g, '').replace(',', '.');
    if (!x) return null;
    const n = Number(x);
    return Number.isFinite(n) && n >= 0 ? n : 'error';
  };
  const darDeBaja = async () => {
    if (!baja) return;
    const f = leerFecha(baja.fecha);
    const peso = numero(baja.peso), precio = numero(baja.precio);
    if (!f || f === 'error') { setMsg({ ok: false, t: 'Escribe la fecha de la baja como dd/mm/aaaa.' }); return; }
    if (peso === 'error' || precio === 'error') { setMsg({ ok: false, t: 'El peso y el precio van solo con números.' }); return; }
    if (baja.tipo !== 'Muerto' && !baja.destino) { setMsg({ ok: false, t: 'Elige el destino: matadero, consumo interno o venta en pie.' }); return; }
    const cambio: Partial<Animal> = {
      estado: baja.tipo, bajaFecha: f, bajaFechaAprox: false, bajaCausa: baja.causa.trim().toUpperCase(),
      bajaDestino: baja.tipo === 'Muerto' ? '' : baja.destino, bajaComprador: baja.comprador.trim(), bajaPeso: peso, bajaPrecio: precio,
    };
    setGuardando(true);
    try {
      await api.guardarCambios(cambiosParaGuardar(new Map([[a.id, a]]), new Map([[a.id, cambio]]), [], new Set(), datos.hoy, equipo));
      await recargar();
      setBaja(null);
      // registrada la baja, el editor se cierra (el «✓ Guardado» lo confirma), como al guardar cualquier cambio
      cerrar();
      return;
    } catch (err) {
      setMsg({ ok: false, t: 'No se guardó: ' + api.textoError(err) });
    } finally {
      setGuardando(false);
    }
  };
  const volverActivo = async () => {
    if (!window.confirm('¿Volver a poner este animal como activo? Se borran la fecha, la causa y el destino de la baja (queda registrado el cambio).')) return;
    try {
      await api.guardarCambios(cambiosParaGuardar(new Map([[a.id, a]]), new Map([[a.id, { estado: 'Activo', bajaFecha: null, bajaFechaAprox: false, bajaCausa: '', bajaDestino: '', bajaComprador: '', bajaPeso: null, bajaPrecio: null }]]), [], new Set(), datos.hoy, equipo));
      await recargar();
      setMsg({ ok: true, t: 'Vuelve a estar activo.' });
    } catch (err) {
      setMsg({ ok: false, t: 'No se guardó: ' + api.textoError(err) });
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
    if (clave === 'lote') {
      const v = txt.lote ?? '';
      const existe = lotesTodos.some((x) => x.lote === v);
      return (
        <label key={clave} className={'campo-editar' + (errores[clave] ? ' error' : cambiado ? ' cambiado' : '')} title={d.ayuda}>
          <span className="k">{d.titulo}</span>
          {loteNuevo || (v && !existe) ? (
            <span className="fila" style={{ gap: 6 }}>
              <input type="text" autoFocus={loteNuevo} value={v} placeholder="Nombre de la tropa nueva" aria-label="Tropa nueva" onChange={(e) => setTxt({ ...txt, lote: e.currentTarget.value.toUpperCase() })} style={{ flex: 1, minWidth: 0 }} />
              <button type="button" className="boton chico" onClick={() => { setLoteNuevo(false); setTxt({ ...txt, lote: inicial.lote ?? '' }); }}>Elegir de la lista</button>
            </span>
          ) : (
            <select value={v} aria-label="Lote" onChange={(e) => { const x = e.currentTarget.value; if (x === '__nueva') { setLoteNuevo(true); setTxt({ ...txt, lote: '' }); } else setTxt({ ...txt, lote: x }); }}>
              {!v && <option value="">—</option>}
              {lotesTodos.map((x) => <option key={x.lote} value={x.lote}>{x.lote}{x.n ? ` (${x.n})` : ''}</option>)}
              <option value="__nueva">+ Otra tropa (escribirla)…</option>
            </select>
          )}
          {cambiado && <span className="suave">Antes: {inicial.lote || '—'}</span>}
          {errores[clave] && <span className="err">{errores[clave]}</span>}
        </label>
      );
    }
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

  const calcularGestacion = () => {
    const g = leerGestacion(gest.txt);
    const p = leerFecha(gest.palp);
    if (!g.ok) { setMsg({ ok: false, t: g.error }); return; }
    if (!p || p === 'error') { setMsg({ ok: false, t: 'Escribe la fecha de la palpación como dd/mm/aaaa.' }); return; }
    const s = servicioEstimado(p, g.dias);
    setEstimada({ palpacion: p, dias: g.dias, servicio: s });
    setTxt({ ...txt, fechaServicio: fmt(s), partoProbable: fmt(sumarDias(s, DIAS_GESTACION)), estadoRepro: /preñ/i.test(txt.estadoRepro ?? '') ? txt.estadoRepro : 'Preñada' });
    setMsg({ ok: true, t: `${textoGestacion(g.dias)} al ${fmt(p)}: servicio estimado el ${fmt(s)} y parto esperado el ${fmt(sumarDias(s, DIAS_GESTACION))}. Toca «Guardar cambios».` });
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

        {/* 27/11/2026: nota permanente (siempre), trabajo aislado (lo que le compete al módulo; en ANIMALES, todo) y descarte */}
        <section className="panel acciones-animal">
          <NotasAnimal datos={datos} animalId={a.id} recargar={recargar} donde={donde || 'Lápiz ✎'} />
          {comp && comp.clases.length > 0 && !conBaja(a) && (
            aislado
              ? <TrabajoAisladoAnimal datos={datos} animal={a} recargar={recargar} competencia={comp} cerrar={() => setAislado(false)} />
              : <div className="fila" style={{ gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                  <button type="button" className="boton chico primario" onClick={() => setAislado(true)}>+ Trabajo aislado</button>
                  <span className="suave">{pantalla === 'animales' ? 'Todo lo que se hace en la manga: reproductivo, sanitario, pesaje y leche.' : `Lo de ${comp.titulo}. En ANIMALES está todo.`}</span>
                </div>
          )}
          {comp && comp.clases.length > 0 && <AisladosAnotados datos={datos} animalId={a.id} recargar={recargar} />}
          {comp?.descarte && <DescarteAnimal datos={datos} animal={a} recargar={recargar} />}
        </section>

        <section className="panel" style={{ gap: 8 }}>
          <div className="fila" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
            <span className="etiqueta-seccion">Baja (muerte, venta o descarte)</span>
            {a.estado === 'Activo' && !baja && <button className="boton chico rojo" onClick={() => setBaja({ tipo: 'Descarte', fecha: fmt(datos.hoy), causa: '', destino: '', comprador: '', peso: '', precio: '' })}>Dar de baja…</button>}
            {a.estado !== 'Activo' && <button className="boton chico" onClick={() => void volverActivo()}>Volver a activo</button>}
          </div>
          {a.estado !== 'Activo' && (
            <span>{TIPOS_BAJA.find((x) => x.estado === a.estado)?.t ?? a.estado}{a.bajaFecha ? ` el ${fmt(a.bajaFecha)}` : ''}{a.bajaCausa ? ` · ${a.bajaCausa.toLowerCase()}` : ''}{a.bajaDestino ? ` · Destino: ${a.bajaDestino.toLowerCase()}` : a.estado !== 'Muerto' ? ' · Destino sin especificar' : ''}
              {a.bajaComprador ? ` · Comprador: ${a.bajaComprador}` : ''}{a.bajaPeso !== null ? ` · ${num(a.bajaPeso)} kg` : ''}{a.bajaPrecio !== null ? ` · Bs ${num(a.bajaPrecio)}` : ''}</span>
          )}
          {a.estado === 'Activo' && !baja && <span className="suave">Activo.</span>}
          {baja && (
            <div className="form-baja">
              <div className="lotes-elegir">
                {TIPOS_BAJA.map((x) => <button key={x.estado} type="button" className={baja.tipo === x.estado ? 'on' : ''} onClick={() => setBaja({ ...baja, tipo: x.estado, destino: x.estado === 'Muerto' ? '' : baja.destino })}>{x.t}</button>)}
              </div>
              <div className="rejilla-editar">
                <label className="campo-editar"><span className="k">Fecha</span><input type="text" value={baja.fecha} placeholder="dd/mm/aaaa" onChange={(e) => setBaja({ ...baja, fecha: e.currentTarget.value })} /></label>
                <label className="campo-editar ancho"><span className="k">{baja.tipo === 'Muerto' ? 'Causa de la muerte' : baja.tipo === 'Descarte' ? 'Causa del descarte' : 'Motivo de la venta'}</span><input type="text" value={baja.causa} onChange={(e) => setBaja({ ...baja, causa: e.currentTarget.value })} /></label>
              </div>
              {baja.tipo !== 'Muerto' && (
                <>
                  <span className="k" style={{ fontSize: 12, fontWeight: 700 }}>Destino</span>
                  <div className="lotes-elegir">
                    {DESTINOS_BAJA.map((d) => <button key={d} type="button" className={baja.destino === d ? 'on' : ''} onClick={() => setBaja({ ...baja, destino: d })}>{d}</button>)}
                  </div>
                </>
              )}
              {(baja.tipo === 'Vendido' || baja.destino === 'Venta en pie' || baja.destino === 'Matadero') && (
                <div className="rejilla-editar">
                  <label className="campo-editar"><span className="k">Comprador</span><input type="text" value={baja.comprador} onChange={(e) => setBaja({ ...baja, comprador: e.currentTarget.value })} /></label>
                  <label className="campo-editar"><span className="k">Peso (kg)</span><input type="text" inputMode="decimal" value={baja.peso} onChange={(e) => setBaja({ ...baja, peso: e.currentTarget.value })} /></label>
                  <label className="campo-editar"><span className="k">Precio total (Bs)</span><input type="text" inputMode="decimal" value={baja.precio} onChange={(e) => setBaja({ ...baja, precio: e.currentTarget.value })} /></label>
                </div>
              )}
              <div className="acciones fila" style={{ gap: 8 }}>
                <button className="boton primario rojo" disabled={guardando} onClick={() => void darDeBaja()}>{guardando ? 'Guardando…' : 'Registrar la baja'}</button>
                <button className="boton" onClick={() => setBaja(null)}>Cancelar</button>
              </div>
              <span className="suave">El animal sigue en las listas como historia, con su marca, y deja de contar como animal actual. Comprador, peso y precio son opcionales.</span>
            </div>
          )}
        </section>

        {infoProd && (
          <section className="panel" style={{ gap: 8 }}>
            <div className="fila" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
              <span className="etiqueta-seccion">Estado productivo (vaca de ordeño)</span>
              {!prod && <button className="boton chico" onClick={() => setProd({ estado: infoProd.estado === 'Seca' ? 'En producción' : 'Seca', fecha: fmt(datos.hoy), motivo: '' })}>Corregir…</button>}
            </div>
            <span><strong>{textoProductivo(infoProd, fmt)}</strong>{infoProd.fuente ? <span className="suave"> · Según: {infoProd.fuente.toLowerCase()}</span> : null}</span>
            {prod && (
              <div className="form-notrab">
                <div className="lotes-elegir">
                  {(['En producción', 'Seca'] as const).map((e) => <button key={e} type="button" className={prod.estado === e ? 'on' : ''} onClick={() => setProd({ ...prod, estado: e })}>{e}</button>)}
                </div>
                <div className="rejilla-editar">
                  <label className="campo-editar"><span className="k">Desde</span><input type="text" value={prod.fecha} placeholder="dd/mm/aaaa" onChange={(e) => setProd({ ...prod, fecha: e.currentTarget.value })} /></label>
                  <label className="campo-editar ancho"><span className="k">Motivo</span><input type="text" value={prod.motivo} placeholder="Por ejemplo: se secó en el campo, no pasó por la manga" onChange={(e) => setProd({ ...prod, motivo: e.currentTarget.value })} /></label>
                </div>
                <div className="acciones">
                  <button className="principal" disabled={guardando} onClick={() => void guardarProductivo()}>Guardar el estado</button>
                  <button className="boton" onClick={() => setProd(null)}>Cancelar</button>
                </div>
                <span className="suave">La función Ordeño no cambia. Queda registrado con su motivo.</span>
              </div>
            )}
          </section>
        )}

        <section className="panel" style={{ gap: 8 }}>
          <span className="etiqueta-seccion">Alertas</span>
          {!alertasTodas.length && <span className="muted">Sin alertas.</span>}
          {alertasTodas.map((t) => {
            const tipo = tipoAlerta(t);
            const s = silenciadas.find((x) => x.tipo === tipo);
            return (
              <div key={t} className="fila" style={{ alignItems: 'center', justifyContent: 'space-between', gap: 8, borderTop: '1px solid var(--borde)', paddingTop: 6 }}>
                <span style={{ flex: '1 1 260px', textDecoration: s ? 'line-through' : undefined, color: s ? 'var(--texto-2)' : undefined }}>{t}{s && <span className="suave"> · Desactivada el {fmt(s.creadoEn.slice(0, 10))}: «{s.motivo}»</span>}</span>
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
              {g.t === 'Reproducción' && (
                <div className="gestacion-estimada">
                  <span className="k">¿Preñada sin fecha de servicio? Gestación estimada al palpar</span>
                  <div className="fila" style={{ gap: 8, alignItems: 'center' }}>
                    <input type="text" value={gest.txt} placeholder="meses (5 o 5,5) o días (150 d)" aria-label="Gestación estimada" style={{ maxWidth: 220 }}
                      onChange={(e) => setGest({ ...gest, txt: e.currentTarget.value })} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); calcularGestacion(); } }} />
                    <span>al</span>
                    <input type="text" value={gest.palp} placeholder="dd/mm/aaaa" aria-label="Fecha de la palpación" style={{ maxWidth: 130, fontFamily: 'var(--mono)' }} onChange={(e) => setGest({ ...gest, palp: e.currentTarget.value })} />
                    <button type="button" className="boton chico" onClick={calcularGestacion}>Calcular servicio y parto</button>
                  </div>
                </div>
              )}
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

