// La manga: se lee el chip (bastón Bluetooth, que escribe como un teclado y termina con Enter) o se escribe cualquier
// identificación; aparece la ficha corta del animal con lo que hay que saber antes de trabajarlo (último peso, condición,
// calificación, reproducción, avisos) y se carga lo de la jornada: calificación con 1/2/3, peso y condición corporal a
// mano, nota, o «no trabajar» con el motivo. Cada pasada se guarda sola, al momento; corregirla es volver a leer el animal.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { DatosPasada, Jornada, NoTrabajar, Pasada } from '../../../packages/reglas/src/jornada.ts';
import {
  CALIF_TECLAS, MOTIVOS_NO_TRABAJAR, MOTIVOS_REFUGO, MOTIVO_ESCAPO, RANGO_CC, RANGO_PESO, califDeTecla, diasTxt, enLista, leerLectura, leerNumero, pesoRaro, resumirJornada,
  ultimoPesoAntes,
} from '../../../packages/reglas/src/jornada.ts';
import { ultimaPrueba } from '../../../packages/reglas/src/sanidad.ts';
import { fmt } from '../../../packages/reglas/src/texto.ts';
import type { Datos } from '../../App.tsx';
import * as api from '../../datos/api.ts';
import { datosPasada, nuevoId } from '../../datos/convertir.ts';
import type { Animal, EventoTrabajo } from '../../datos/tipos.ts';
import { num } from '../../util.ts';
import { ChipAnimal, conBaja } from '../Identidad.tsx';
import { gananciaTxt } from '../pesajes/comun.tsx';
import { descripcionAnimal } from '../repro/comun.tsx';
import { esLoteAislado, esPruebaBrucelosis, indiceSanidad, retirosHoy } from '../sanidad/comun.tsx';

interface Props {
  datos: Datos;
  jornada: Jornada;
  recargar: () => Promise<void>;
  irAvance: () => void;
  volver: () => void;
}

const horaAhora = () => { const d = new Date(); const p = (n: number) => String(n).padStart(2, '0'); return `${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`; };
const fmtN = (v: number | null) => (v === null ? '' : num(v, 1).replace(',0', ''));

const datosVacios = (leido: string, por: string, fueraDeLista: boolean): DatosPasada => ({ leido, por, peso: null, cc: null, calif: null, nota: '', noTrab: null, fueraDeLista });

/** Resumen de una pasada en una línea: «Buena · 412 kg · CC 3,5» o «No se trabajó: enferma». */
export function resumenPasada(d: DatosPasada): string {
  if (d.noTrab && !d.noTrab.refugo) return (d.noTrab.escapo ? 'Se escapó' : 'No se trabajó: ' + d.noTrab.motivo.toLowerCase());
  const p = [d.calif ? (d.calif === 'Refugo' || d.calif === 'Preñada' ? `${d.calif}${d.noTrab?.motivo ? ' (' + d.noTrab.motivo.toLowerCase() + ')' : ''}` : d.calif) : '', d.peso !== null ? fmtN(d.peso) + ' kg' : '', d.cc !== null ? 'CC ' + fmtN(d.cc) : ''].filter(Boolean);
  return p.join(' · ') || 'Vino';
}

export default function Manga({ datos, jornada: j, recargar, irAvance, volver }: Props) {
  const hoy = datos.hoy;
  const act = j.actividades;
  const scanRef = useRef<HTMLInputElement>(null);
  const pesoRef = useRef<HTMLInputElement>(null);
  const ccRef = useRef<HTMLInputElement>(null);
  const [scan, setScan] = useState('');
  const [varios, setVarios] = useState<Animal[] | null>(null);
  const [actual, setActual] = useState<Pasada | null>(null);
  const [pesoTxt, setPesoTxt] = useState('');
  const [ccTxt, setCcTxt] = useState('');
  const [pesoPend, setPesoPend] = useState<number | null>(null);
  const [notaTxt, setNotaTxt] = useState('');
  const [motivoForm, setMotivoForm] = useState<{ tipo: 'refugo' | 'noTrab'; motivo: string } | null>(null);
  const [aviso, setAviso] = useState<{ ok: boolean; t: string } | null>(null);
  const [guardando, setGuardando] = useState(false);
  const [mensaje, setMensaje] = useState('');

  const porId = useMemo(() => new Map(datos.animales.map((a) => [a.id, a])), [datos.animales]);
  const suyas = useMemo(() => datos.pasadas.filter((p) => p.jornadaId === j.id).sort((x, y) => x.orden - y.orden), [datos.pasadas, j.id]);
  const resumen = useMemo(() => resumirJornada(j, suyas, datos.animales), [j, suyas, datos.animales]);
  const ixSan = useMemo(() => indiceSanidad(datos), [datos.animales, datos.productos, datos.sanidad]);
  const positivas = useMemo(() => ultimaPrueba(ixSan.resumen.filter((r) => esPruebaBrucelosis(ixSan, r.e))), [ixSan]);
  const retiros = useMemo(() => retirosHoy(ixSan, hoy), [ixSan, hoy]);
  const trabajosPor = useMemo(() => {
    const m = new Map<string, EventoTrabajo[]>();
    for (const e of datos.trabajos) m.set(e.animalId, [...(m.get(e.animalId) ?? []), e]);
    return m;
  }, [datos.trabajos]);
  const animal = actual ? porId.get(actual.animalId) ?? null : null;

  const enfocarScan = useCallback(() => { setTimeout(() => scanRef.current?.focus(), 0); }, []);
  useEffect(() => { enfocarScan(); }, [enfocarScan]);

  const equipo = { cabanaId: datos.info?.cabanaId ?? 'el-reino', dispositivoId: datos.info?.dispositivoId ?? '' };

  /** Guarda la pasada (nueva o corregida) y lo que deja en la hoja de vida; la pantalla sigue sin esperar. */
  const guardar = useCallback(async (p: Pasada, texto: string) => {
    setGuardando(true);
    try {
      await api.guardarPasada(datosPasada(j, p, equipo));
      setMensaje(texto);
      setAviso(null);
      await recargar();
    } catch (err) {
      setAviso({ ok: false, t: 'No se guardó la pasada: ' + api.textoError(err) });
    } finally {
      setGuardando(false);
    }
  }, [j, recargar, equipo.cabanaId, equipo.dispositivoId]);

  const enfocarSiguiente = (desde: 'scan' | 'calif' | 'peso' | 'cc') => {
    const orden: ('calif' | 'peso' | 'cc')[] = [];
    if (act.calif) orden.push('calif');
    if (act.peso) orden.push('peso');
    if (act.cc) orden.push('cc');
    const i = desde === 'scan' ? 0 : orden.indexOf(desde) + 1;
    const sig = orden[i];
    if (sig === 'peso') setTimeout(() => pesoRef.current?.select(), 0);
    else if (sig === 'cc') setTimeout(() => ccRef.current?.select(), 0);
    else enfocarScan(); // la calificación se escribe con 1/2/3 en la casilla de lectura
  };

  /** Un animal leído: nueva pasada (y se guarda la asistencia) o se retoma la de hoy para corregirla. */
  const registrar = (a: Animal, leido: string, por: string) => {
    setVarios(null);
    setScan('');
    setMotivoForm(null);
    setPesoPend(null);
    const ya = suyas.filter((p) => p.animalId === a.id).pop();
    if (ya) {
      setActual(ya);
      setPesoTxt(fmtN(ya.datos.peso));
      setCcTxt(fmtN(ya.datos.cc));
      setNotaTxt(ya.datos.nota);
      setMensaje(`Ya pasó hoy a las ${ya.hora.slice(0, 5)} (${resumenPasada(ya.datos).toLowerCase()}): estás corrigiendo esa pasada.`);
      enfocarSiguiente('scan');
      return;
    }
    const p: Pasada = {
      id: nuevoId(), jornadaId: j.id, animalId: a.id, hora: horaAhora(), orden: (suyas[suyas.length - 1]?.orden ?? 0) + 1,
      datos: datosVacios(leido, por, !enLista(j, a)),
    };
    setActual(p);
    setPesoTxt('');
    setCcTxt('');
    setNotaTxt('');
    void guardar(p, `Asistencia guardada (${p.hora.slice(0, 5)})${act.calif ? '. Califica con 1, 2 o 3' : act.peso ? '. Ahora el peso' : ''}.`);
    enfocarSiguiente('scan');
  };

  const cambiar = (p: Pasada, cambios: Partial<DatosPasada>, texto: string) => {
    const q: Pasada = { ...p, datos: { ...p.datos, ...cambios } };
    setActual(q);
    void guardar(q, texto);
  };

  const marcarCalif = (tecla: string) => {
    if (!actual || !animal) return;
    if (tecla === 'Mala') {
      setMotivoForm({ tipo: 'refugo', motivo: actual.datos.noTrab?.refugo ? actual.datos.noTrab.motivo : '' });
      setMensaje('Calificación «Mala»: queda refugada. Elige o escribe el motivo y confirma.');
      return;
    }
    const calif = actual.datos.calif === tecla ? null : tecla;
    setMotivoForm(null);
    cambiar(actual, { calif, noTrab: null }, calif ? `Calificación ${calif.toLowerCase()} guardada${act.peso ? '. Ahora el peso' : ''}.` : 'Calificación quitada.');
    enfocarSiguiente('calif');
  };

  const confirmarMotivo = () => {
    if (!actual || !motivoForm) return;
    const motivo = motivoForm.motivo.trim();
    if (!motivo) { setAviso({ ok: false, t: 'Elige o escribe el motivo.' }); return; }
    if (motivoForm.tipo === 'refugo') {
      const noTrab: NoTrabajar = { motivo, refugo: true };
      cambiar(actual, { calif: califDeTecla('Mala', motivo), noTrab }, `Refugada («${motivo}»). El peso y la condición se guardan igual.`);
      setMotivoForm(null);
      enfocarSiguiente('calif');
    } else {
      const escapo = motivo === MOTIVO_ESCAPO;
      const noTrab: NoTrabajar = { motivo, escapo };
      cambiar(actual, { noTrab, calif: null }, escapo ? 'Se escapó de la manga: si vuelve a pasar hoy, se trabaja.' : `No se trabajó («${motivo}»). Queda la asistencia.`);
      setMotivoForm(null);
      enfocarScan();
    }
  };

  const escanear = (txt: string) => {
    const t = txt.trim();
    if (!t) return;
    if (varios && /^[1-9]$/.test(t)) {
      const a = varios[Number(t) - 1];
      if (a) registrar(a, scan, 'elegido de la lista');
      return;
    }
    const puedeCalif = !!actual && !!animal && act.calif && !(actual.datos.noTrab && !actual.datos.noTrab.refugo);
    const l = leerLectura(t, datos.animales, { calif: puedeCalif });
    if (l.tipo === 'calif') { setScan(''); marcarCalif(l.calif); return; }
    if (l.tipo === 'animal') { registrar(l.animal, t, l.por); return; }
    if (l.tipo === 'varios') {
      setVarios(l.animales.slice(0, 9));
      setScan('');
      setMensaje(`Hay ${l.animales.length} animales con «${t}»: elige uno con su número.`);
      enfocarScan();
      return;
    }
    if (l.tipo === 'ninguno') {
      setAviso({ ok: false, t: `«${t}» no está en la base. Revisa la lectura o da de alta el animal en ANIMALES.` });
      setScan('');
      enfocarScan();
    }
  };

  const commitPeso = (enter: boolean) => {
    if (!actual || !animal) return;
    const r = leerNumero(pesoTxt, RANGO_PESO);
    if (!r.ok) {
      if (r.chip) { const t = pesoTxt.trim(); setPesoTxt(fmtN(actual.datos.peso)); escanear(t); return; }
      setAviso({ ok: false, t: 'Peso: ' + r.error });
      return;
    }
    if (r.v === actual.datos.peso) { if (enter) enfocarSiguiente('peso'); return; }
    const ultimo = ultimoPesoAntes((trabajosPor.get(animal.id) ?? []).map((e) => ({ ...e, animal: e.animalId })), j.fecha);
    if (r.v !== null && pesoRaro(ultimo?.ultimo ?? null, r.v) && pesoPend !== r.v) {
      setPesoPend(r.v);
      setAviso({ ok: false, t: `Hay ${num(Math.abs(r.v - ultimo!.ultimo.valor))} kg de diferencia con el último peso (${fmtN(ultimo!.ultimo.valor)} kg el ${fmt(ultimo!.ultimo.fecha)}). Vuelve a dar Enter si es correcto.` });
      return;
    }
    setPesoPend(null);
    cambiar(actual, { peso: r.v }, r.v === null ? 'Peso quitado.' : `Peso ${fmtN(r.v)} kg guardado${act.cc ? '. Ahora la condición corporal' : ''}.`);
    if (enter) enfocarSiguiente('peso');
  };

  const commitCC = (enter: boolean) => {
    if (!actual) return;
    const r = leerNumero(ccTxt, RANGO_CC);
    if (!r.ok) {
      if (r.chip) { const t = ccTxt.trim(); setCcTxt(fmtN(actual.datos.cc)); escanear(t); return; }
      setAviso({ ok: false, t: 'Condición corporal: ' + r.error });
      return;
    }
    if (r.v !== actual.datos.cc) cambiar(actual, { cc: r.v }, r.v === null ? 'Condición quitada.' : `Condición corporal ${fmtN(r.v)} guardada. Lee el siguiente animal.`);
    if (enter) enfocarSiguiente('cc');
  };

  const commitNota = () => {
    if (!actual) return;
    if (notaTxt.trim() !== actual.datos.nota) cambiar(actual, { nota: notaTxt.trim() }, 'Nota guardada.');
  };

  const anular = async () => {
    if (!actual) return;
    if (!window.confirm('¿Anular esta pasada? Queda registrada como anulada y se quita de la hoja de vida.')) return;
    try {
      await api.anularPasada(actual.id, 'desde la manga');
      setActual(null);
      setMensaje('Pasada anulada.');
      await recargar();
    } catch (err) {
      setAviso({ ok: false, t: 'No se pudo anular: ' + api.textoError(err) });
    }
    enfocarScan();
  };

  // --- contexto del animal en la manga
  const contexto = (a: Animal): { k: string; v: string; n?: 'rojo' | 'ambar' | 'ok' }[] => {
    const L: { k: string; v: string; n?: 'rojo' | 'ambar' | 'ok' }[] = [];
    const evs = (trabajosPor.get(a.id) ?? []).map((e) => ({ ...e, animal: e.animalId }));
    const up = ultimoPesoAntes(evs, j.fecha);
    if (act.peso || act.cc || act.calif) {
      L.push({ k: 'Último peso', v: up ? `${fmtN(up.ultimo.valor)} kg · ${fmt(up.ultimo.fecha)} (hace ${diasTxt(up.ultimo.fecha, hoy)})${up.anterior ? ` · ${gananciaTxt(up.ganancia)} desde el ${fmt(up.anterior.fecha)}` : ''}` : 'sin pesajes' });
      const uc = [...evs].filter((e) => e.tipo === 'cc' && e.valor !== null && e.fecha && e.fecha < j.fecha).sort((x, y) => y.fecha!.localeCompare(x.fecha!))[0];
      L.push({ k: 'Última condición', v: uc ? `${fmtN(uc.valor)} · ${fmt(uc.fecha)} (hace ${diasTxt(uc.fecha!, hoy)})` : 'sin dato', n: uc && uc.valor! < 2.5 ? 'ambar' : undefined });
    }
    const ucal = [...evs].filter((e) => e.tipo === 'calificacion' && e.fecha && e.fecha < j.fecha).sort((x, y) => y.fecha!.localeCompare(x.fecha!))[0];
    if (ucal) L.push({ k: 'Última calificación', v: `${ucal.texto} · ${fmt(ucal.fecha)} (${ucal.trabajo})${ucal.nota ? ' · ' + ucal.nota : ''}`, n: ucal.resultado === 'Refugada' ? 'rojo' : undefined });
    if (a.sexo === 'Hembra' && ['Nulípara', 'Primípara', 'Multípara'].includes(a.categoria)) {
      const rep = [a.estadoRepro || 'sin estado reproductivo'];
      if (a.fechaServicio) rep.push(`servicio ${fmt(a.fechaServicio)}`);
      if (a.partoProbable) rep.push(`parto probable ${fmt(a.partoProbable)}`);
      const diag = [...datos.eventos].filter((e) => e.animalId === a.id && e.tipo === 'diagnostico' && e.fecha).sort((x, y) => y.fecha!.localeCompare(x.fecha!))[0];
      if (diag) rep.push(`último diagnóstico ${diag.resultado.toLowerCase() || diag.titulo} (${fmt(diag.fecha)})`);
      L.push({ k: 'Reproducción', v: rep.join(' · '), n: /preñada/i.test(a.estadoRepro) && act.calif ? 'ambar' : undefined });
    }
    if (a.raza === 'Girolando') L.push({ k: 'Grado de sangre', v: a.grado ? a.grado + ' Holstein' : 'sin anotar', n: a.grado ? undefined : 'ambar' });
    return L;
  };

  const avisosAnimal = (a: Animal): { t: string; n: 'rojo' | 'ambar' }[] => {
    const L: { t: string; n: 'rojo' | 'ambar' }[] = [];
    if (conBaja(a)) L.push({ t: `Este animal tiene baja (${a.estado}${a.bajaFecha ? ' · ' + fmt(a.bajaFecha) : ''}): revisa la lectura.`, n: 'rojo' });
    const pos = positivas.get(a.id);
    if (pos && pos.resultado === 'Positivo') L.push({ t: `Positiva a brucelosis (${fmt(pos.fecha)})${esLoteAislado(a.lote) ? '' : ' · ¡no está en el lote aislado!'}`, n: 'rojo' });
    for (const r of retiros.filter((x) => x.animal === a.id)) L.push({ t: `Retiro por ${ixSan.nombre(r.producto)}: ${[r.leche && `leche hasta ${fmt(r.leche)}`, r.carne && `carne hasta ${fmt(r.carne)}`].filter(Boolean).join(' · ')}`, n: 'rojo' });
    if (!enLista(j, a) && !conBaja(a)) L.push({ t: `No está en la lista de esta jornada (lote ${a.lote || 'sin lote'}). Se registra igual.`, n: 'ambar' });
    for (const t of datos.alertas.get(a.id) ?? []) L.push({ t, n: 'ambar' });
    return L;
  };

  const d = actual?.datos;
  const noTrabajada = !!d?.noTrab && !d.noTrab.refugo;
  const Cont = ({ t, n, cls }: { t: string; n: number | string; cls?: string }) => <div className={'cont ' + (cls ?? '')}><span className="n">{typeof n === 'number' ? num(n) : n}</span><span className="t">{t}</span></div>;

  return (
    <div className="pagina ancha" style={{ gap: 12 }}>
      <div className="fila" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
          <h1 style={{ margin: 0 }}>{j.nombre}</h1>
          <span className="muted">
            {fmt(j.fecha)} · {[act.calif && 'calificación', act.peso && 'peso', act.cc && 'condición corporal', 'asistencia'].filter(Boolean).join(' + ')}
            {j.alcance.lotes.length ? ` · lotes ${j.alcance.lotes.join(', ')}` : j.alcance.animales.length ? ` · ${num(j.alcance.animales.length)} animales elegidos` : ' · todos los activos'}
            {j.estado === 'cerrada' ? ' · CERRADA' : ''}
          </span>
        </div>
        <div className="fila" style={{ gap: 8 }}>
          <button className="boton chico" onClick={irAvance}>Avance</button>
          <button className="boton chico" onClick={volver}>Volver</button>
        </div>
      </div>
      <div className="manga-contadores">
        <Cont t="En lista" n={resumen.enLista} />
        <Cont t="Vinieron" n={resumen.vinieron} cls="ok" />
        <Cont t="Faltan" n={resumen.enLista - (resumen.vinieron - resumen.fueraDeLista)} cls={resumen.faltan.length ? '' : 'ok'} />
        <Cont t="Trabajadas" n={resumen.trabajadas} />
        {act.calif && <Cont t="Entran" n={(resumen.porCalif.Buena ?? 0) + (resumen.porCalif.Regular ?? 0)} cls="ok" />}
        {act.calif && <Cont t="Refugadas" n={resumen.refugadas} cls={resumen.refugadas ? 'rojo' : ''} />}
        {act.peso && <Cont t="Peso promedio" n={resumen.promedio === null ? '—' : fmtN(resumen.promedio) + ' kg'} />}
        {resumen.fueraDeLista > 0 && <Cont t="Fuera de lista" n={resumen.fueraDeLista} />}
      </div>

      <div className="manga">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div className="tarjeta lectura">
            <label className="muted" htmlFor="lectura-manga" style={{ fontSize: 13 }}>
              Lee el chip con el bastón o escribe el chip, los 4 números, el lomo, el N.º de ternero o el registro y da Enter{act.calif ? ' · 1 = Buena, 2 = Regular, 3 = Mala' : ''}
            </label>
            <input
              id="lectura-manga" ref={scanRef} value={scan} autoComplete="off" spellCheck={false} placeholder="982000…" className={aviso && !aviso.ok ? 'error' : ''}
              onChange={(e) => { setScan(e.currentTarget.value); if (aviso) setAviso(null); }}
              onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); escanear(scan); } else if (e.key === 'Escape') { setVarios(null); setScan(''); } }}
            />
            {aviso && <div className={'aviso ' + (aviso.ok ? 'ok' : 'error')} onClick={() => setAviso(null)}><span>{aviso.t}</span></div>}
            {varios && (
              <div className="lista-animales" style={{ maxHeight: 300 }}>
                {varios.map((a, i) => (
                  <button key={a.id} onClick={() => registrar(a, scan, 'elegido de la lista')}>
                    <span><strong>{i + 1}</strong> · <ChipAnimal a={a} /></span>
                    <span className="suave" style={{ textAlign: 'right' }}>{descripcionAnimal(a)}</span>
                  </button>
                ))}
              </div>
            )}
            {mensaje && !varios && <span className={'estado-pasada'}>{guardando ? 'Guardando… ' : ''}{mensaje}</span>}
          </div>

          {actual && animal && d && (
            <div className="tarjeta" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div className="fila" style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
                <div>
                  <h2 style={{ margin: 0 }}><ChipAnimal a={animal} grande /></h2>
                  <span className="muted">{descripcionAnimal(animal)} · {animal.sexo || 'sexo sin dato'}{animal.nacimiento ? ` · nació ${fmt(animal.nacimiento)}` : ''}</span>
                </div>
                <div style={{ textAlign: 'right' }}>
                  <span className={'etiqueta-estado ' + (animal.estado === 'Activo' ? 'activo' : 'baja')}>{animal.estado}</span>
                  <div className="suave">Pasada {num(actual.orden)} · {actual.hora.slice(0, 5)} · leído por {d.por}</div>
                </div>
              </div>
              {avisosAnimal(animal).map((x, i) => (
                <div key={i} className={'aviso ' + (x.n === 'rojo' ? 'error' : 'atencion')}><span>{x.t}</span></div>
              ))}
              <div className="ctx">
                {contexto(animal).map((x) => <span key={x.k} style={{ display: 'contents' }}><span className="k">{x.k}</span><span className={'v ' + (x.n ?? '')}>{x.v}</span></span>)}
              </div>

              {noTrabajada ? (
                <div className="aviso atencion">
                  <strong>{d.noTrab!.escapo ? 'Se escapó de la manga' : `No se trabajó: ${d.noTrab!.motivo}`}</strong>
                  <span>{d.noTrab!.escapo ? 'Queda la asistencia. Si vuelve a pasar hoy, léela de nuevo y se trabaja.' : 'Queda la asistencia. Para trabajarla igual, toca «Trabajar de todos modos».'}</span>
                  <div><button className="boton chico" onClick={() => { cambiar(actual, { noTrab: null }, 'Se trabaja.'); enfocarSiguiente('scan'); }}>Trabajar de todos modos</button></div>
                </div>
              ) : (
                <>
                  {act.calif && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                      <span className="muted" style={{ fontSize: 13, fontWeight: 600 }}>Calificación para el servicio</span>
                      <div className="calif-botones">
                        {CALIF_TECLAS.map((t, i) => {
                          const on = t === 'Mala' ? !!d.noTrab?.refugo : d.calif === t;
                          return <button key={t} className={t.toLowerCase() + (on ? ' on' : '')} onClick={() => marcarCalif(t)}>{t}<small>tecla {i + 1}{t === 'Mala' ? ' · refugo' : ''}</small></button>;
                        })}
                      </div>
                      {d.noTrab?.refugo && !motivoForm && <span className="suave">Refugada: «{d.noTrab.motivo}». No entra al servicio; el peso y la condición se guardan igual.</span>}
                    </div>
                  )}
                  {motivoForm && (
                    <div className="caja-formulario" style={{ borderColor: '#e0a7a2', background: 'var(--rojo-suave)' }}>
                      <strong>{motivoForm.tipo === 'refugo' ? 'Motivo del refugo' : 'Motivo para no trabajarla'}</strong>
                      <div className="chips-motivo">
                        {(motivoForm.tipo === 'refugo' ? MOTIVOS_REFUGO : MOTIVOS_NO_TRABAJAR).map((m) => (
                          <button key={m} className={motivoForm.motivo === m ? 'on' : ''} onClick={() => setMotivoForm({ ...motivoForm, motivo: m })}>{m}</button>
                        ))}
                      </div>
                      <div className="fila" style={{ gap: 8, alignItems: 'center' }}>
                        <input
                          type="text" value={motivoForm.motivo} placeholder="u otro motivo…" aria-label="Motivo" style={{ height: 36, borderRadius: 8, border: '1px solid var(--borde-fuerte)', padding: '0 10px', flex: '1 1 240px' }}
                          onChange={(e) => setMotivoForm({ ...motivoForm, motivo: e.currentTarget.value })}
                          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); confirmarMotivo(); } }}
                        />
                        <button className="boton primario chico" onClick={confirmarMotivo}>Confirmar</button>
                        <button className="boton chico" onClick={() => { setMotivoForm(null); enfocarScan(); }}>Cancelar</button>
                      </div>
                    </div>
                  )}
                  {(act.peso || act.cc) && (
                    <div className="campos-manga">
                      {act.peso && (
                        <label>Peso (kg)
                          <input
                            ref={pesoRef} value={pesoTxt} inputMode="decimal" aria-label="Peso (kg)" className={pesoPend !== null ? 'invalido' : ''}
                            onChange={(e) => setPesoTxt(e.currentTarget.value)} onBlur={() => commitPeso(false)}
                            onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); commitPeso(true); } else if (e.key === 'Escape') enfocarScan(); }}
                          />
                        </label>
                      )}
                      {act.cc && (
                        <label>Condición corporal (1 a 5)
                          <input
                            ref={ccRef} value={ccTxt} inputMode="decimal" aria-label="Condición corporal"
                            onChange={(e) => setCcTxt(e.currentTarget.value)} onBlur={() => commitCC(false)}
                            onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); commitCC(true); } else if (e.key === 'Escape') enfocarScan(); }}
                          />
                        </label>
                      )}
                      <label style={{ flex: '1 1 240px' }}>Nota
                        <input
                          value={notaTxt} aria-label="Nota" style={{ width: '100%', fontSize: 15, fontWeight: 400 }} placeholder="lo que haga falta recordar"
                          onChange={(e) => setNotaTxt(e.currentTarget.value)} onBlur={commitNota}
                          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); commitNota(); enfocarScan(); } }}
                        />
                      </label>
                    </div>
                  )}
                </>
              )}
              <div className="fila" style={{ gap: 8, alignItems: 'center', justifyContent: 'space-between' }}>
                <span className="estado-pasada">{guardando ? 'Guardando…' : `Guardado: ${resumenPasada(d)}.`}</span>
                <div className="fila" style={{ gap: 8 }}>
                  {!noTrabajada && !motivoForm && <button className="boton chico" onClick={() => setMotivoForm({ tipo: 'noTrab', motivo: '' })}>No trabajar…</button>}
                  <button className="boton chico" onClick={anular}>Anular esta pasada</button>
                </div>
              </div>
            </div>
          )}
          {!actual && (
            <div className="tarjeta vacio" style={{ minHeight: 160 }}>
              <p className="muted" style={{ margin: 0, maxWidth: 560 }}>
                Lee el primer animal. Cada pasada se guarda sola al momento: la asistencia al leer, y el resto a medida que lo cargas.
                Para corregir una pasada, vuelve a leer el animal o tócala en la lista de la derecha.
              </p>
            </div>
          )}
        </div>

        <div className="tarjeta" style={{ display: 'flex', flexDirection: 'column', gap: 8, position: 'sticky', top: 0 }}>
          <div className="fila" style={{ justifyContent: 'space-between', alignItems: 'baseline' }}>
            <h3 className="titulo-seccion" style={{ margin: 0 }}>Pasadas de hoy ({num(suyas.length)})</h3>
            <span className="suave">lo último arriba</span>
          </div>
          <div className="pasadas-hoy">
            {[...suyas].reverse().map((p) => {
              const a = porId.get(p.animalId);
              return (
                <button key={p.id} className={actual?.id === p.id ? 'sel' : ''} onClick={() => { if (a) registrar(a, p.datos.leido, p.datos.por); }}>
                  <span className="hora">{p.hora.slice(0, 5)}</span>
                  <span style={{ flex: 1 }}>{a ? <ChipAnimal a={a} /> : '—'}</span>
                  <span className={'res' + (p.datos.noTrab && !p.datos.noTrab.refugo ? '' : p.datos.calif === 'Refugo' || p.datos.calif === 'Preñada' ? ' resultado mal' : '')}>{resumenPasada(p.datos)}{p.datos.fueraDeLista ? ' · fuera de lista' : ''}</span>
                </button>
              );
            })}
            {!suyas.length && <span className="suave" style={{ padding: 8 }}>Todavía no pasó ningún animal.</span>}
          </div>
        </div>
      </div>
    </div>
  );
}
