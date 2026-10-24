// La manga, con la distribución del lienzo v3: la barra de la jornada (estado, avance y los contadores de hoy), la
// casilla de lectura del bastón con la banda de aviso al lado, la ficha corta del animal a la izquierda (chip grande,
// losetas de lote / estado / categoría / funciones, lo que hay que saber, avisos) y «Trabajo de hoy» a la derecha
// (las tareas de la jornada, calificación en lista desplegable, peso y condición, no trabajar, anular). Cada pasada se
// guarda sola.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import type { DatosPasada, Jornada, NoTrabajar, Pasada } from '../../../packages/reglas/src/jornada.ts';
import {
  CALIF_OPCIONES, MOTIVOS_DESCARTE, MOTIVOS_NO_TRABAJAR, MOTIVOS_REFUGO, MOTIVO_ESCAPO, RANGO_CC, RANGO_PESO, califConMotivo, diasTxt, enLista, leerLectura, leerNumero, pesoRaro, resumirJornada,
  ultimoPesoAntes,
} from '../../../packages/reglas/src/jornada.ts';
import { ultimaPrueba } from '../../../packages/reglas/src/sanidad.ts';
import { fmt } from '../../../packages/reglas/src/texto.ts';
import type { Datos } from '../../App.tsx';
import * as api from '../../datos/api.ts';
import { datosPasada, nuevoId } from '../../datos/convertir.ts';
import { partesChip, registroDe } from '../../datos/identidad.ts';
import { indiceToros } from '../../datos/toros.ts';
import type { Animal, EventoTrabajo } from '../../datos/tipos.ts';
import { num } from '../../util.ts';
import Ficha from '../Ficha.tsx';
import { conBaja } from '../Identidad.tsx';
import { gananciaTxt } from '../pesajes/comun.tsx';
import { COLOR_CATEGORIA, COLOR_ESTADO, COLOR_FUNCION, colorRepro, colorTropa } from '../../colores.ts';
import { esLoteAislado, esPruebaBrucelosis, indiceSanidad, retirosHoy } from '../sanidad/comun.tsx';

interface Props {
  datos: Datos;
  jornada: Jornada;
  recargar: () => Promise<void>;
  irAvance: () => void;
  cerrarJornada: () => Promise<void>;
  reabrirJornada: () => Promise<void>;
}

const horaAhora = () => { const d = new Date(); const p = (n: number) => String(n).padStart(2, '0'); return `${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`; };
const fmtN = (v: number | null) => (v === null ? '' : num(v, 1).replace(',0', ''));
const datosVacios = (leido: string, por: string, fueraDeLista: boolean): DatosPasada => ({ leido, por, peso: null, cc: null, calif: null, nota: '', noTrab: null, fueraDeLista });

/** Resumen de una pasada en una línea: «Buena · 412 kg · CC 3,5» o «No se trabajó: enferma». */
export function resumenPasada(d: DatosPasada): string {
  if (d.noTrab && !d.noTrab.refugo) return (d.noTrab.escapo ? 'Se escapó' : 'No se trabajó: ' + d.noTrab.motivo.toLowerCase());
  const p = [d.calif ? (califConMotivo(d.calif) || d.calif === 'Preñada' ? `${d.calif}${d.noTrab?.motivo ? ' (' + d.noTrab.motivo.toLowerCase() + ')' : ''}` : d.calif) : '', d.peso !== null ? fmtN(d.peso) + ' kg' : '', d.cc !== null ? 'CC ' + fmtN(d.cc) : ''].filter(Boolean);
  return p.join(' · ') || 'Vino';
}

type Banda = { n: 'verde' | 'ambar' | 'rojo' | 'neutra'; t: string; d: string };

export default function Manga({ datos, jornada: j, recargar, irAvance, cerrarJornada, reabrirJornada }: Props) {
  const hoy = datos.hoy;
  const act = j.actividades;
  const scanRef = useRef<HTMLInputElement>(null);
  const pesoRef = useRef<HTMLInputElement>(null);
  const ccRef = useRef<HTMLInputElement>(null);
  const califRef = useRef<HTMLSelectElement>(null);
  const [scan, setScan] = useState('');
  const [varios, setVarios] = useState<{ lista: Animal[]; leido: string } | null>(null);
  const [noEnc, setNoEnc] = useState('');
  const [actual, setActual] = useState<Pasada | null>(null);
  const [pesoTxt, setPesoTxt] = useState('');
  const [ccTxt, setCcTxt] = useState('');
  const [pesoPend, setPesoPend] = useState<{ v: number; txt: string } | null>(null);
  const [notaTxt, setNotaTxt] = useState('');
  const [motivoForm, setMotivoForm] = useState<{ tipo: 'Refugo' | 'Descarte' | 'noTrab'; motivo: string } | null>(null);
  const [campoAviso, setCampoAviso] = useState('');
  const [guardando, setGuardando] = useState(false);
  const [errorGuardar, setErrorGuardar] = useState('');
  const [banda, setBanda] = useState<Banda>({ n: 'neutra', t: 'Esperando lectura', d: '' });
  const [cajon, setCajon] = useState<{ tab: 'faltan' | 'pasaron'; lote: string } | null>(null);
  const [fichaAbierta, setFichaAbierta] = useState(false);

  const porId = useMemo(() => new Map(datos.animales.map((a) => [a.id, a])), [datos.animales]);
  const lotesTodos = useMemo(() => datos.animales.map((a) => a.lote), [datos.animales]);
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

  /** Guarda la pasada (nueva o corregida) y lo que deja en la hoja de vida. */
  const guardar = useCallback(async (p: Pasada) => {
    setGuardando(true);
    try {
      await api.guardarPasada(datosPasada(j, p, equipo));
      setErrorGuardar('');
      await recargar();
    } catch (err) {
      setErrorGuardar('No se guardó la pasada: ' + api.textoError(err));
    } finally {
      setGuardando(false);
    }
  }, [j, recargar, equipo.cabanaId, equipo.dispositivoId]);

  const enfocarSiguiente = (desde: 'scan' | 'calif' | 'peso' | 'cc') => {
    const orden: ('calif' | 'peso' | 'cc')[] = [];
    if (act.calif) orden.push('calif');
    if (act.peso) orden.push('peso');
    if (act.cc) orden.push('cc');
    const sig = orden[desde === 'scan' ? 0 : orden.indexOf(desde) + 1];
    if (sig === 'peso') setTimeout(() => pesoRef.current?.select(), 0);
    else if (sig === 'cc') setTimeout(() => ccRef.current?.select(), 0);
    else if (sig === 'calif') setTimeout(() => califRef.current?.focus(), 0);
    else enfocarScan();
  };

  /** Un animal leído: nueva pasada (se guarda la asistencia) o se retoma la de hoy para corregirla. */
  const registrar = (a: Animal, leido: string, por: string) => {
    setVarios(null);
    setNoEnc('');
    setScan('');
    setMotivoForm(null);
    setPesoPend(null);
    setCampoAviso('');
    const ya = suyas.filter((p) => p.animalId === a.id).pop();
    if (ya) {
      setActual(ya);
      setPesoTxt(fmtN(ya.datos.peso));
      setCcTxt(fmtN(ya.datos.cc));
      setNotaTxt(ya.datos.nota);
      setBanda({ n: 'ambar', t: 'Ya pasó hoy: estás corrigiendo esa pasada', d: `N.º ${num(ya.orden)} de hoy · ${ya.hora.slice(0, 5)}` });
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
    const cuando = `N.º ${num(p.orden)} de hoy · ${p.hora.slice(0, 5)}`;
    if (conBaja(a)) setBanda({ n: 'rojo', t: `No aplica: tiene baja (${a.estado.toLowerCase()})`, d: cuando });
    else if (!enLista(j, a)) setBanda({ n: 'rojo', t: `No aplica: es de otra tropa (${a.lote || 'sin tropa'})`, d: cuando });
    else setBanda({ n: 'verde', t: cuando, d: '' });
    void guardar(p);
    enfocarSiguiente('scan');
  };

  const cambiar = (p: Pasada, cambios: Partial<DatosPasada>) => {
    const q: Pasada = { ...p, datos: { ...p.datos, ...cambios } };
    setActual(q);
    void guardar(q);
  };

  const marcarCalif = (calif: string) => {
    if (!actual || !animal) return;
    if (califConMotivo(calif)) {
      const mismo = actual.datos.calif === calif && actual.datos.noTrab?.refugo;
      setMotivoForm({ tipo: calif as 'Refugo' | 'Descarte', motivo: mismo ? actual.datos.noTrab!.motivo : '' });
      setCampoAviso(calif === 'Descarte' ? 'Descarte: elige o escribe el motivo y confirma. Pasa a la lista de candidatas a descarte.' : 'Refugo: elige o escribe el motivo y confirma.');
      return;
    }
    setMotivoForm(null);
    setCampoAviso('');
    cambiar(actual, { calif: calif || null, noTrab: null });
    if (calif) enfocarSiguiente('calif');
  };

  const confirmarMotivo = () => {
    if (!actual || !motivoForm) return;
    const motivo = motivoForm.motivo.trim();
    if (!motivo) { setCampoAviso('Elige o escribe el motivo.'); return; }
    setCampoAviso('');
    if (motivoForm.tipo !== 'noTrab') {
      const noTrab: NoTrabajar = { motivo, refugo: true };
      cambiar(actual, { calif: motivoForm.tipo, noTrab });
      setMotivoForm(null);
      enfocarSiguiente('calif');
    } else {
      const escapo = motivo === MOTIVO_ESCAPO;
      cambiar(actual, { noTrab: { motivo, escapo }, calif: null });
      setMotivoForm(null);
      enfocarScan();
    }
  };

  const escanear = (txt: string) => {
    const t = txt.trim();
    if (!t) return;
    if (varios && /^[1-9]$/.test(t)) {
      const a = varios.lista[Number(t) - 1];
      if (a) registrar(a, varios.leido, 'elegido de la lista');
      return;
    }
    const puedeCalif = !!actual && !!animal && act.calif && !(actual.datos.noTrab && !actual.datos.noTrab.refugo);
    const l = leerLectura(t, datos.animales, { calif: puedeCalif });
    if (l.tipo === 'calif') { setScan(''); marcarCalif(l.calif); return; }
    if (l.tipo === 'animal') { registrar(l.animal, t, l.por); return; }
    if (l.tipo === 'varios') {
      setVarios({ lista: l.animales.slice(0, 9), leido: t });
      setActual(null);
      setNoEnc('');
      setScan('');
      setBanda({ n: 'ambar', t: `Hay ${num(l.animales.length)} animales con «${t}»`, d: 'Elige uno con su número (1 a 9) o tócalo.' });
      enfocarScan();
      return;
    }
    if (l.tipo === 'ninguno') {
      setNoEnc(t);
      setVarios(null);
      setActual(null);
      setScan('');
      setBanda({ n: 'rojo', t: 'No está en la base', d: `«${t}»: revisa la lectura o da de alta el animal en ANIMALES.` });
      enfocarScan();
    }
  };

  const commitPeso = (enter: boolean) => {
    if (!actual || !animal) return;
    const r = leerNumero(pesoTxt, RANGO_PESO);
    if (!r.ok) {
      if (r.chip) { const t = pesoTxt.trim(); setPesoTxt(fmtN(actual.datos.peso)); escanear(t); return; }
      setCampoAviso('Peso: ' + r.error);
      return;
    }
    if (r.v === actual.datos.peso) { if (enter) enfocarSiguiente('peso'); return; }
    const ultimo = ultimoPesoAntes((trabajosPor.get(animal.id) ?? []).map((e) => ({ ...e, animal: e.animalId })), j.fecha);
    if (r.v !== null && pesoRaro(ultimo?.ultimo ?? null, r.v) && pesoPend?.v !== r.v) {
      setPesoPend({ v: r.v, txt: `Hay ${num(Math.abs(r.v - ultimo!.ultimo.valor))} kg de diferencia con el último peso (${fmtN(ultimo!.ultimo.valor)} kg el ${fmt(ultimo!.ultimo.fecha)}). ¿Es correcto?` });
      setCampoAviso('');
      return;
    }
    setPesoPend(null);
    setCampoAviso('');
    cambiar(actual, { peso: r.v });
    if (enter) enfocarSiguiente('peso');
  };
  const confirmarPeso = () => {
    if (!actual || !pesoPend) return;
    cambiar(actual, { peso: pesoPend.v });
    setPesoPend(null);
    enfocarSiguiente('peso');
  };

  const commitCC = (enter: boolean) => {
    if (!actual) return;
    const r = leerNumero(ccTxt, RANGO_CC);
    if (!r.ok) {
      if (r.chip) { const t = ccTxt.trim(); setCcTxt(fmtN(actual.datos.cc)); escanear(t); return; }
      setCampoAviso('Condición corporal: ' + r.error);
      return;
    }
    setCampoAviso('');
    if (r.v !== actual.datos.cc) cambiar(actual, { cc: r.v });
    if (enter) enfocarSiguiente('cc');
  };

  const commitNota = () => {
    if (!actual) return;
    if (notaTxt.trim() !== actual.datos.nota) cambiar(actual, { nota: notaTxt.trim() });
  };

  const anular = async () => {
    if (!actual) return;
    if (!window.confirm('¿Anular esta pasada? Queda registrada como anulada y se quita de la hoja de vida.')) return;
    try {
      await api.anularPasada(actual.id, 'desde la manga');
      setActual(null);
      setBanda({ n: 'neutra', t: 'Pasada anulada', d: 'Lee el siguiente animal.' });
      await recargar();
    } catch (err) {
      setErrorGuardar('No se pudo anular: ' + api.textoError(err));
    }
    enfocarScan();
  };

  // --- lo que hay que saber del animal
  const contexto = (a: Animal): { k: string; v: string; n?: 'rojo' | 'ambar' | 'ok' }[] => {
    const L: { k: string; v: string; n?: 'rojo' | 'ambar' | 'ok' }[] = [];
    const evs = (trabajosPor.get(a.id) ?? []).map((e) => ({ ...e, animal: e.animalId }));
    const up = ultimoPesoAntes(evs, j.fecha);
    L.push({ k: 'Último peso', v: up ? `${fmtN(up.ultimo.valor)} kg · ${fmt(up.ultimo.fecha)} (hace ${diasTxt(up.ultimo.fecha, hoy)})${up.anterior ? ` · ${gananciaTxt(up.ganancia)} desde el ${fmt(up.anterior.fecha)}` : ''}` : 'sin pesajes' });
    const uc = [...evs].filter((e) => e.tipo === 'cc' && e.valor !== null && e.fecha && e.fecha < j.fecha).sort((x, y) => y.fecha!.localeCompare(x.fecha!))[0];
    L.push({ k: 'Última condición', v: uc ? `${fmtN(uc.valor)} · ${fmt(uc.fecha)} (hace ${diasTxt(uc.fecha!, hoy)})` : 'sin dato', n: uc && uc.valor! < 2.5 ? 'ambar' : undefined });
    const ucal = [...evs].filter((e) => e.tipo === 'calificacion' && e.fecha && e.fecha < j.fecha).sort((x, y) => y.fecha!.localeCompare(x.fecha!))[0];
    if (ucal) L.push({ k: 'Última calificación', v: `${ucal.texto} · ${fmt(ucal.fecha)} (${ucal.trabajo})${ucal.nota ? ' · ' + ucal.nota : ''}`, n: ucal.resultado === 'Refugada' ? 'rojo' : 'ok' });
    if (a.sexo === 'Hembra' && ['Nulípara', 'Primípara', 'Multípara'].includes(a.categoria)) {
      const rep = [a.estadoRepro || 'sin estado reproductivo'];
      if (a.fechaServicio) rep.push(`servicio ${fmt(a.fechaServicio)}`);
      if (a.partoProbable) rep.push(`parto probable ${fmt(a.partoProbable)}`);
      const diag = [...datos.eventos].filter((e) => e.animalId === a.id && e.tipo === 'diagnostico' && e.fecha).sort((x, y) => y.fecha!.localeCompare(x.fecha!))[0];
      if (diag) rep.push(`último diagnóstico ${diag.resultado.toLowerCase() || diag.titulo} (${fmt(diag.fecha)})`);
      L.push({ k: 'Reproducción', v: rep.join(' · '), n: /preñada/i.test(a.estadoRepro) && act.calif ? 'ambar' : undefined });
    }
    if (a.madre) L.push({ k: 'Madre', v: a.madre });
    if (a.raza === 'Girolando') L.push({ k: 'Grado de sangre', v: a.grado ? a.grado + ' Holstein' : 'sin anotar', n: a.grado ? undefined : 'ambar' });
    return L;
  };

  const avisosAnimal = (a: Animal): { t: string; n: 'rojo' | 'ambar' }[] => {
    const L: { t: string; n: 'rojo' | 'ambar' }[] = [];
    if (conBaja(a)) L.push({ t: `Tiene baja: ${a.estado}${a.bajaFecha ? ' el ' + fmt(a.bajaFecha) : ''}${a.bajaCausa ? ' · ' + a.bajaCausa.toLowerCase() : ''}`, n: 'rojo' });
    const pos = positivas.get(a.id);
    if (pos && pos.resultado === 'Positivo') L.push({ t: `Positiva a brucelosis (${fmt(pos.fecha)})${esLoteAislado(a.lote) ? '' : ' · no está en el lote aislado'}`, n: 'rojo' });
    for (const r of retiros.filter((x) => x.animal === a.id)) L.push({ t: `Retiro por ${ixSan.nombre(r.producto)}: ${[r.leche && `leche hasta ${fmt(r.leche)}`, r.carne && `carne hasta ${fmt(r.carne)}`].filter(Boolean).join(' · ')}`, n: 'rojo' });
    for (const t of datos.alertas.get(a.id) ?? []) L.push({ t, n: 'ambar' });
    return L;
  };

  // --- tareas de hoy (lo que se hace en la jornada) y su estado para este animal
  const d = actual?.datos;
  const noTrabajada = !!d?.noTrab && !d.noTrab.refugo;
  const tareas = d ? [
    ...(act.calif ? [{ k: 'calif', label: 'Calificación para el servicio', modulo: 'Reproducción', hecha: !!d.calif, estado: d.calif ? `Hecho: ${d.calif}${d.noTrab?.refugo ? ` (${d.noTrab.motivo.toLowerCase()})` : ''}` : 'Pendiente · 1 Buena · 2 Regular · 3 Mala' }] : []),
    ...(act.peso ? [{ k: 'peso', label: 'Pesaje', modulo: 'Pesajes', hecha: d.peso !== null, estado: d.peso !== null ? `Hecho: ${fmtN(d.peso)} kg` : 'Pendiente · escribe el peso' }] : []),
    ...(act.cc ? [{ k: 'cc', label: 'Condición corporal', modulo: 'Pesajes', hecha: d.cc !== null, estado: d.cc !== null ? `Hecho: ${fmtN(d.cc)}` : 'Pendiente · 1 a 5, con decimales' }] : []),
    { k: 'asis', label: 'Asistencia', modulo: 'Jornada', hecha: true, estado: `Hecho: ${actual!.hora.slice(0, 5)}` },
  ] : [];
  const pesoAnt = animal ? ultimoPesoAntes((trabajosPor.get(animal.id) ?? []).map((e) => ({ ...e, animal: e.animalId })), j.fecha) : null;
  const ccAnt = animal ? [...(trabajosPor.get(animal.id) ?? [])].filter((e) => e.tipo === 'cc' && e.valor !== null && e.fecha && e.fecha < j.fecha).sort((x, y) => y.fecha!.localeCompare(x.fecha!))[0] : null;

  const pct = resumen.enLista ? Math.round(((resumen.vinieron - resumen.fueraDeLista) * 100) / resumen.enLista) : 0;
  const faltanN = Math.max(0, resumen.enLista - (resumen.vinieron - resumen.fueraDeLista));

  // --- cajón: faltan / pasaron hoy
  const listaCajon = cajon ? (cajon.tab === 'faltan' ? resumen.faltan.map((id) => porId.get(id)!).filter(Boolean) : [...new Set([...suyas].reverse().map((p) => p.animalId))].map((id) => porId.get(id)!).filter(Boolean)) : [];
  const lotesCajon = ['Todos', ...new Set(listaCajon.map((a) => a.lote || 'Sin lote'))];
  const filtCajon = listaCajon.filter((a) => !cajon || cajon.lote === 'Todos' || (a.lote || 'Sin lote') === cajon.lote);

  const Ico = ({ n }: { n: Banda['n'] }) => n === 'verde'
    ? <svg width="40" height="40" viewBox="0 0 40 40" fill="none" stroke="currentColor" strokeWidth="4" aria-hidden="true"><circle cx="20" cy="20" r="17" /><path d="M12 20.5l5.5 5.5L28.5 14" /></svg>
    : n === 'ambar' ? <svg width="40" height="40" viewBox="0 0 40 40" fill="none" stroke="currentColor" strokeWidth="4" aria-hidden="true"><path d="M20 4l17 31H3z" /><path d="M20 15v10M20 30v1" /></svg>
      : n === 'rojo' ? <svg width="40" height="40" viewBox="0 0 40 40" fill="currentColor" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M20 3l18 33H2z" strokeLinejoin="round" /><path d="M20 14v11M20 29.5v1.5" stroke="#fff" strokeWidth="4" strokeLinecap="round" /></svg>
        : <svg width="40" height="40" viewBox="0 0 40 40" fill="none" stroke="currentColor" strokeWidth="3" aria-hidden="true"><rect x="6" y="12" width="28" height="16" rx="3" /><path d="M12 16v8M18 16v8M24 16v8M30 16v8" /></svg>;

  return (
    <div className="pagina ancha manga-pagina">
      <section className="barra-jornada compacta">
        <span className="nombre">{j.nombre}</span>
        <span className="estado" style={j.estado === 'abierta' ? { background: '#D1F0DF', color: '#0F5132' } : { background: '#e8edf2', color: '#4a5868' }}>{j.estado === 'abierta' ? 'En curso' : 'Cerrada'}</span>
        <span className="tropas-jornada">
          {j.alcance.lotes.length
            ? j.alcance.lotes.map((l) => <span key={l} className="tropa" style={{ '--c': colorTropa(l, lotesTodos) } as CSSProperties}>{l}</span>)
            : <span className="sub">{j.alcance.animales.length ? `${num(j.alcance.animales.length)} animales elegidos` : 'todos los activos'}</span>}
        </span>
        <span className="pildora ok"><span className="n">{num(resumen.vinieron)}</span><span className="t">vinieron</span></span>
        <span className={'pildora ' + (faltanN ? 'ambar' : 'ok')}><span className="n">{num(faltanN)}</span><span className="t">faltan</span></span>
        <span className="pildora"><span className="n">{num(resumen.trabajadas)}</span><span className="t">trab.</span></span>
        {resumen.noTrabajadas > 0 && <span className="pildora ambar"><span className="n">{num(resumen.noTrabajadas)}</span><span className="t">sin trabajar</span></span>}
        {act.calif && <span className="pildora ok"><span className="n">{num((resumen.porCalif.Buena ?? 0) + (resumen.porCalif.Regular ?? 0))}</span><span className="t">entran</span></span>}
        {act.calif && <span className={'pildora ' + (resumen.refugadas ? 'rojo' : '')}><span className="n">{num(resumen.refugadas)}</span><span className="t">refugo</span></span>}
        {act.peso && resumen.promedio !== null && <span className="pildora azul"><span className="n">{fmtN(resumen.promedio)}</span><span className="t">kg prom.</span></span>}
        {resumen.fueraDeLista > 0 && <span className="pildora rojo"><span className="n">{num(resumen.fueraDeLista)}</span><span className="t">otra tropa</span></span>}
        <span className="progreso">
          <span className="pista"><span style={{ width: `${pct}%` }} /></span>
          <span style={{ fontSize: 13, fontWeight: 700 }}>{pct} %</span>
        </span>
        <button className="boton mini" onClick={() => setCajon({ tab: 'faltan', lote: 'Todos' })}>Faltan</button>
        <button className="boton mini" onClick={() => setCajon({ tab: 'pasaron', lote: 'Todos' })}>Pasaron</button>
        <button className="boton mini" onClick={irAvance}>Avance</button>
        {j.estado === 'abierta'
          ? <button className="boton mini verde" onClick={cerrarJornada}>Terminar</button>
          : <button className="boton mini azul" onClick={reabrirJornada}>Volver a abrir</button>}
      </section>

      <section className="fila-lectura">
        <div className="caja-lectura">
          <label htmlFor="lectura-manga">Escanea o introduce el método de identificación disponible</label>
          <div className="entrada">
            <input
              id="lectura-manga" ref={scanRef} value={scan} autoComplete="off" spellCheck={false} placeholder="Pasa el bastón por el chip"
              onChange={(e) => setScan(e.currentTarget.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); escanear(scan); } else if (e.key === 'Escape') { setVarios(null); setScan(''); } }}
            />
            <button className="buscar" onClick={() => escanear(scan)}>Buscar</button>
          </div>
        </div>
        <div className={'banda-aviso ' + banda.n} aria-live="polite">
          <Ico n={banda.n} />
          <div style={{ display: 'flex', flexDirection: 'column', gap: 0, minWidth: 0 }}>
            <div className="t">{banda.t}</div>
            {banda.d && <div className="d">{banda.d}</div>}
          </div>
        </div>
      </section>
      {errorGuardar && <div className="aviso error" onClick={() => setErrorGuardar('')}><strong>{errorGuardar}</strong><span>La pantalla sigue; vuelve a leer el animal para reintentar.</span></div>}

      <div className="manga">
        <section className="ficha-manga">
          {!actual && !varios && !noEnc && <div style={{ padding: '40px 12px', textAlign: 'center', fontSize: 20, color: 'var(--texto-2)' }}>Escanea un animal para ver su ficha.</div>}
          {noEnc && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <span className="etiqueta-seccion">Número leído</span>
              <span className="chip-grande"><span className="fin">{noEnc}</span></span>
              <span style={{ fontSize: 18 }}>No hay ningún animal con este número. Revisa la lectura o da de alta el animal en ANIMALES.</span>
            </div>
          )}
          {varios && (
            <div className="lista-eleccion">
              {varios.lista.map((a, i) => (
                <button key={a.id} onClick={() => registrar(a, varios.leido, 'elegido de la lista')}>
                  <span className="num">{i + 1}</span>
                  <span style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                    <span className="chip-grande" style={{ fontSize: 22 }}><span className="pre">{partesChip(a)[0]}</span><span className="fin">{partesChip(a)[1]}</span></span>
                    <span style={{ fontSize: 17, fontWeight: 600 }}>{[registroDe(a), a.raza, a.categoria].filter(Boolean).join(' · ')}</span>
                    <span style={{ fontSize: 15, color: 'var(--texto-2)' }}>Lote {a.lote || 'sin lote'} · {a.estado}</span>
                  </span>
                </button>
              ))}
            </div>
          )}
          {actual && animal && d && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'flex-start', justifyContent: 'space-between', gap: 8 }}>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 4, minWidth: 0 }}>
                  <span className="etiqueta-seccion">{animal.eid ? 'Chip' : animal.eid4 ? 'Arete del chip perdido' : animal.ternero ? 'N.º de ternero' : animal.lomo ? 'Lomo' : 'Identificación'}</span>
                  <span className="chip-grande"><span className="pre">{partesChip(animal)[0]}</span><span className="fin">{partesChip(animal)[1]}</span></span>
                  <div className="ids-chips">
                    {animal.lomo && <span><b>Lomo</b><i>{animal.lomo}</i></span>}
                    {animal.ternero && animal.eid && <span><b>Ternero</b><i>{animal.ternero}</i></span>}
                    {registroDe(animal) && <span><b>Registro</b><i>{registroDe(animal)}</i></span>}
                    {animal.areteA && <span><b>Arete ASOCEBÚ</b><i>{animal.areteA}</i></span>}
                  </div>
                  <span style={{ fontSize: 15, color: 'var(--texto-2)' }}>
                    {[animal.raza + (animal.grado ? ` ${animal.grado}` : ''), animal.sexo || 'sexo sin dato', animal.nacimiento ? `nació el ${fmt(animal.nacimiento)}` : 'sin fecha de nacimiento'].join(' · ')}
                  </span>
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
                  <button className="boton chico verde" onClick={() => setFichaAbierta(true)}>Ver ficha completa</button>
                </div>
              </div>
              <div className="losetas">
                <span className={'loseta' + (!enLista(j, animal) ? ' alerta' : '')} style={{ '--c': colorTropa(animal.lote, lotesTodos) } as CSSProperties}>
                  <span className="k">Tropa{!enLista(j, animal) ? ' · ¡no es de esta jornada!' : ''}</span><span className="v">{animal.lote || 'sin tropa'}</span>
                </span>
                <span className="loseta" style={{ '--c': COLOR_ESTADO[animal.estado] ?? '#64748B' } as CSSProperties}><span className="k">Estado</span><span className="v">{animal.estado}</span></span>
                <span className="loseta" style={{ '--c': COLOR_CATEGORIA[animal.categoria] ?? '#64748B' } as CSSProperties}><span className="k">Categoría</span><span className="v">{animal.categoria}</span></span>
                <span className="loseta" style={{ '--c': COLOR_FUNCION[animal.funciones[0]] ?? '#64748B' } as CSSProperties}>
                  <span className="k">Funciones</span>
                  <span className="v">{animal.funciones.length ? animal.funciones.map((f) => <span key={f} className="fun" style={{ '--c': COLOR_FUNCION[f] ?? '#64748B' } as CSSProperties}>{f}</span>) : 'sin función'}</span>
                </span>
                {animal.estadoRepro && <span className="loseta" style={{ '--c': colorRepro(animal.estadoRepro) } as CSSProperties}><span className="k">Reproductivo</span><span className="v">{animal.estadoRepro}</span></span>}
              </div>
              <div className="ctx">
                <span className="titulo">Lo que hay que saber</span>
                {contexto(animal).map((x) => <div key={x.k} className="linea"><span className="k">{x.k}</span><span className={'v ' + (x.n ?? '')}>{x.v}</span></div>)}
              </div>
              {avisosAnimal(animal).length > 0 && (
                <div className="atencion">
                  {avisosAnimal(animal).map((x, i) => (
                    <span key={i} className={x.n}>
                      <svg width="16" height="16" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M9 2l7.5 13h-15z" /><path d="M9 7v4M9 13v.5" /></svg>
                      {x.t}
                    </span>
                  ))}
                </div>
              )}
              <div className={'caja-pasada ' + (noTrabajada ? 'ambar' : 'verde')}>
                <span className="t">Pasada {num(actual.orden)} · {actual.hora.slice(0, 5)} · leído por {d.por}</span>
                <span className="l">{resumenPasada(d)}{d.fueraDeLista ? ' · fuera de lista' : ''}{d.nota ? ` · nota: ${d.nota}` : ''}</span>
                <span className="l">{guardando ? 'Guardando…' : 'Guardado. Para corregir, cambia lo que haga falta a la derecha; para deshacer, «Anular esta pasada».'}</span>
              </div>
            </div>
          )}
        </section>

        <section className="trabajo-hoy">
          <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
            <h2 style={{ fontSize: 16 }}>Trabajo de hoy</h2>
            <span style={{ fontSize: 13, color: 'var(--texto-2)' }}>
              {!actual ? 'Lee un animal para empezar.' : noTrabajada ? (d!.noTrab!.escapo ? 'Se escapó de la manga: si vuelve a pasar hoy, léela de nuevo y se trabaja.' : `No se trabajó («${d!.noTrab!.motivo}»). Queda la asistencia.`) : `${num(tareas.filter((t) => t.hecha).length)} de ${num(tareas.length)} tareas hechas.`}
            </span>
          </div>
          {actual && d && !noTrabajada && (
            <>
              <div className="tareas compactas">
                {tareas.map((t, i) => (
                  <div key={t.k} className={'tarea' + (t.hecha ? ' hecha' : '')} title={t.modulo}>
                    <span className="ico">{t.hecha ? '✓' : i + 1}</span>
                    <span className="label">{t.label}</span>
                    <span className="estado">{t.estado.replace(/^Hecho: /, '').replace(/^Pendiente · /, '')}</span>
                  </div>
                ))}
              </div>
              {act.calif && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                  <span className="etiqueta-seccion">Calificación para el servicio</span>
                  <select
                    ref={califRef} aria-label="Calificación" className={'select-calif ' + (d.calif ? 'c-' + d.calif.toLowerCase() : 'vacia')}
                    value={motivoForm && motivoForm.tipo !== 'noTrab' ? motivoForm.tipo : d.calif === 'Preñada' ? 'Refugo' : d.calif ?? ''}
                    onChange={(e) => marcarCalif(e.currentTarget.value)}
                    title="También con las teclas 1 a 4 en la casilla de lectura"
                  >
                    <option value="">Elige la calificación…</option>
                    {CALIF_OPCIONES.map((c) => <option key={c} value={c}>{c.toUpperCase()}{califConMotivo(c) ? ' (con motivo)' : ''}</option>)}
                  </select>
                  {d.noTrab?.refugo && !motivoForm && <span className="suave">Motivo: {d.noTrab.motivo}</span>}
                </div>
              )}
              {motivoForm && (
                <div className="form-notrab">
                  <span className="titulo">{motivoForm.tipo === 'Refugo' ? 'Motivo del refugo' : motivoForm.tipo === 'Descarte' ? 'Motivo del descarte' : 'Motivo para no trabajarla'}</span>
                  <div className="chips-motivo">
                    {(motivoForm.tipo === 'Refugo' ? MOTIVOS_REFUGO : motivoForm.tipo === 'Descarte' ? MOTIVOS_DESCARTE : MOTIVOS_NO_TRABAJAR).map((m) => (
                      <button key={m} className={motivoForm.motivo === m ? 'on' : ''} onClick={() => setMotivoForm({ ...motivoForm, motivo: m })}>{m}</button>
                    ))}
                  </div>
                  <input
                    type="text" value={motivoForm.motivo} placeholder="Escribe el motivo o toca uno de arriba" aria-label="Motivo"
                    onChange={(e) => setMotivoForm({ ...motivoForm, motivo: e.currentTarget.value })}
                    onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); confirmarMotivo(); } }}
                  />
                  <div className="acciones">
                    <button className="principal" onClick={confirmarMotivo}>{motivoForm.tipo === 'Refugo' ? 'Refugar' : motivoForm.tipo === 'Descarte' ? 'Descartar' : 'No trabajar'}</button>
                    <button className="boton" onClick={() => { setMotivoForm(null); setCampoAviso(''); enfocarScan(); }}>Cancelar</button>
                  </div>
                </div>
              )}
              {(act.peso || act.cc) && (
                <div className="campos-manga">
                  {act.peso && (
                    <label>Peso (kg)
                      <input
                        ref={pesoRef} value={pesoTxt} inputMode="decimal" aria-label="Peso (kg)" placeholder="Escribe el peso" className={pesoPend ? 'invalido' : ''}
                        onChange={(e) => setPesoTxt(e.currentTarget.value)} onBlur={() => commitPeso(false)}
                        onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); if (pesoPend && leerNumero(pesoTxt, RANGO_PESO).ok) confirmarPeso(); else commitPeso(true); } else if (e.key === 'Escape') enfocarScan(); }}
                      />
                      <span className="ant">{pesoAnt ? `Anterior: ${fmtN(pesoAnt.ultimo.valor)} kg el ${fmt(pesoAnt.ultimo.fecha)}${pesoAnt.anterior ? ` · ${gananciaTxt(pesoAnt.ganancia)}` : ''}` : 'Sin peso anterior'}</span>
                    </label>
                  )}
                  {act.cc && (
                    <label>Condición corporal (1 a 5)
                      <input
                        ref={ccRef} value={ccTxt} inputMode="decimal" aria-label="Condición corporal" placeholder="Por ejemplo 3,2"
                        onChange={(e) => setCcTxt(e.currentTarget.value)} onBlur={() => commitCC(false)}
                        onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); commitCC(true); } else if (e.key === 'Escape') enfocarScan(); }}
                      />
                      <span className="ant">{ccAnt ? `Anterior: ${fmtN(ccAnt.valor)} el ${fmt(ccAnt.fecha)}` : 'Sin condición anterior'}</span>
                    </label>
                  )}
                  <label className="ancho">Nota
                    <input
                      className="texto" value={notaTxt} aria-label="Nota" placeholder="lo que haga falta recordar de esta pasada"
                      onChange={(e) => setNotaTxt(e.currentTarget.value)} onBlur={commitNota}
                      onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); commitNota(); enfocarScan(); } }}
                    />
                  </label>
                </div>
              )}
              {pesoPend && (
                <div className="campo-aviso" role="alert">
                  <span style={{ flex: '1 1 220px' }}>{pesoPend.txt}</span>
                  <button onClick={confirmarPeso}>Sí, el peso es correcto</button>
                </div>
              )}
              {campoAviso && !pesoPend && <div className="campo-aviso" role="alert"><span>{campoAviso}</span></div>}
            </>
          )}
          {actual && d && noTrabajada && (
            <div className="caja-pasada ambar">
              <span className="t">{d.noTrab!.escapo ? 'Se escapó de la manga' : `No se trabajó: ${d.noTrab!.motivo}`}</span>
              <span className="l">{d.noTrab!.escapo ? 'Queda la asistencia. Si vuelve a pasar hoy, léela de nuevo y se trabaja.' : 'Queda la asistencia. Para trabajarla igual, toca «Trabajar de todos modos».'}</span>
              <div><button className="boton chico" onClick={() => { cambiar(actual, { noTrab: null }); enfocarSiguiente('scan'); }}>Trabajar de todos modos</button></div>
            </div>
          )}
          {actual && d && (
            <div className="pie-trabajo">
              <button className="anular" onClick={anular}>Anular esta pasada</button>
              {!noTrabajada && !motivoForm && <button className="notrab" onClick={() => setMotivoForm({ tipo: 'noTrab', motivo: '' })}>No trabajar</button>}
              <span className={'guardado' + (guardando ? ' pendiente' : '')}>
                {guardando ? 'Guardando…' : <><svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden="true"><path d="M4 10.5l4 4L16 6" /></svg> Guardado · {resumenPasada(d)}</>}
              </span>
            </div>
          )}
        </section>
      </div>

      <section className="ultimas-pasadas" aria-label="Últimos animales leídos">
        <span className="etiqueta-seccion">Últimos leídos</span>
        {[...suyas].reverse().slice(0, 10).map((p) => {
          const a = porId.get(p.animalId);
          const otra = a ? !enLista(j, a) : false;
          const mal = p.datos.calif === 'Refugo' || p.datos.calif === 'Preñada';
          const notr = !!p.datos.noTrab && !p.datos.noTrab.refugo;
          return (
            <button key={p.id} className={'ult' + (actual?.id === p.id ? ' sel' : '') + (mal ? ' mal' : notr ? ' ambar' : '')} style={{ '--c': a ? colorTropa(a.lote, lotesTodos) : '#64748B' } as CSSProperties}
              title={`${a?.lote ?? ''}${otra ? ' · otra tropa' : ''} · ${resumenPasada(p.datos)} · toca para ver o corregir`}
              onClick={() => { if (a) registrar(a, p.datos.leido, p.datos.por); }}>
              <span className="h">{p.hora.slice(0, 5)}</span>
              <span className="id">…{a ? partesChip(a)[1] : '?'}</span>
              <span className="r">{resumenPasada(p.datos)}</span>
              {otra && <span className="otra">otra tropa</span>}
            </button>
          );
        })}
        {!suyas.length && <span className="suave">Todavía nadie.</span>}
      </section>

      {cajon && (
        <div className="cajon-fondo" onClick={() => setCajon(null)}>
          <div className="cajon" onClick={(e) => e.stopPropagation()}>
            <div className="tabs">
              <button className={cajon.tab === 'faltan' ? 'on' : ''} onClick={() => setCajon({ ...cajon, tab: 'faltan' })}>Faltan ({num(resumen.faltan.length)})</button>
              <button className={cajon.tab === 'pasaron' ? 'on' : ''} onClick={() => setCajon({ ...cajon, tab: 'pasaron' })}>Pasaron hoy ({num(resumen.vinieron)})</button>
              <button className="cerrar" onClick={() => setCajon(null)} aria-label="Cerrar">×</button>
            </div>
            <div className="chips-motivo" style={{ gap: 6 }}>
              {lotesCajon.map((l) => <button key={l} className={cajon.lote === l ? 'on' : ''} style={{ borderColor: cajon.lote === l ? 'var(--primario)' : 'var(--borde-fuerte)', background: cajon.lote === l ? 'var(--primario)' : '#fff', color: cajon.lote === l ? '#fff' : 'var(--texto)' }} onClick={() => setCajon({ ...cajon, lote: l })}>{l}</button>)}
            </div>
            <div className="lista">
              {filtCajon.slice(0, 400).map((a) => {
                const p = cajon.tab === 'pasaron' ? suyas.filter((x) => x.animalId === a.id).pop() : undefined;
                const txt = [registroDe(a), a.categoria, a.lote].filter(Boolean).join(' · ');
                return p
                  ? <button key={a.id} onClick={() => { setCajon(null); registrar(a, p.datos.leido, p.datos.por); }}><span className="a">{partesChip(a).join('')}</span><span className="b">{txt} · {p.hora.slice(0, 5)} · {resumenPasada(p.datos)} · toca para ver o corregir</span></button>
                  : <div key={a.id} className="item"><span className="a">{partesChip(a).join('')}</span><span className="b">{txt}</span></div>;
              })}
              {!filtCajon.length && <div style={{ padding: '14px 2px', fontSize: 16, color: 'var(--texto-2)' }}>Nadie en esta lista.</div>}
              {filtCajon.length > 400 && <div className="suave" style={{ padding: 8 }}>Se muestran los primeros 400.</div>}
            </div>
          </div>
        </div>
      )}

      {fichaAbierta && animal && (
        <div className="ficha-flotante" onClick={() => { setFichaAbierta(false); enfocarScan(); }}>
          <div onClick={(e) => e.stopPropagation()} style={{ height: '100%' }}>
            <Ficha
              animal={animal} alertas={datos.alertas.get(animal.id) ?? []} asocebu={datos.asocebu} importaciones={datos.importaciones}
              madre={animal.madre} pendiente={false} cerrar={() => { setFichaAbierta(false); enfocarScan(); }}
              eventos={datos.eventos.filter((e) => e.animalId === animal.id)} toros={indiceToros(datos.toros)}
              sanidad={datos.sanidad.filter((e) => e.animalId === animal.id)} productos={datos.productos}
              trabajos={trabajosPor.get(animal.id) ?? []}
            />
          </div>
        </div>
      )}
    </div>
  );
}
