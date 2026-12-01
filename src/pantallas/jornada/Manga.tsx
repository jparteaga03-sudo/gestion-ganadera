// La manga, con la distribución del lienzo v3: la barra de la jornada (estado, avance y los contadores de hoy), la
// casilla de lectura del bastón con la banda de aviso al lado, la ficha corta del animal a la izquierda (chip grande,
// registro y estado en ASOCEBÚ, losetas de tropa / estado / categoría / funciones, botones de sus historiales, ternero al
// pie o madre, último servicio, genealogía, asistencias al último protocolo y alertas) y «Trabajo de hoy» a la derecha
// (tareas, calificación con su toro asignado, peso, condición, leche, nota y «Guardado» con las otras acciones). Abajo,
// los últimos leídos hasta el final de la pantalla. Cada pasada se guarda sola.
import { RazaEsperadaManga } from '../repro/CompletarRazas.tsx';
import { useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { nombreToroLimpio, pareceChip } from '../../datos/toros.ts';
import type { CSSProperties } from 'react';
import type { DatosPasada, Jornada, NoTrabajar, Pasada } from '../../../packages/reglas/src/jornada.ts';
import {
  CALIF_OPCIONES, MOTIVOS_DESCARTE, quitarAislado as quitarAisladoDe, MOTIVOS_NO_TRABAJAR, MOTIVOS_REFUGO, MOTIVO_ESCAPO, RANGO_CC, RANGO_PESO, califConMotivo, enLista, leerLectura, leerNumero, pesoRaro, resumirJornada,
  detalleAislado, tecnicoAnterior, trabajosDePasada, transferenciaAnterior, ultimoPesoAntes,
} from '../../../packages/reglas/src/jornada.ts';
import { prenezDe } from '../../datos/gestacionAnimal.ts';
import { TIPOS_SEMEN, toroAsignado } from '../../../packages/reglas/src/toroAsignado.ts';
import { candidatasDe, infertilidadDe } from '../../datos/candidatas.ts';
import type { FilaCumplimiento } from '../../datos/cumplimiento.ts';
import { atrasadasDe } from '../../datos/cumplimiento.ts';
import { TEXTO_ESTADO } from '../../../packages/reglas/src/venta.ts';
import { terneroAlPie } from '../../../packages/reglas/src/familia.ts';
import type { ClaseTrabajo } from '../../../packages/reglas/src/tipoTrabajo.ts';
import { nuevoTrabajo } from '../../../packages/reglas/src/tipoTrabajo.ts';
import { ultimaPrueba } from '../../../packages/reglas/src/sanidad.ts';
import { fmt, mayusculaInicial, sumarDias } from '../../../packages/reglas/src/texto.ts';
import type { Datos } from '../../App.tsx';
import * as api from '../../datos/api.ts';
import { datosCampanaCambio, datosJornadaCambio, datosPasada, nuevoId } from '../../datos/convertir.ts';
import { partesChip, registroDe } from '../../datos/identidad.ts';
import { indiceToros } from '../../datos/toros.ts';
import { torosAlCatalogo } from '../../datos/torosCatalogo.ts';
import { productoAlCatalogo } from '../../datos/aislados.ts';
import { BotonNotaPermanente, NotasAnimal } from '../aislados/AccionesAnimal.tsx';
import { indiceFamilia } from '../../../packages/reglas/src/familia.ts';
import { estadosActuales } from '../../../packages/reglas/src/asocebu.ts';
import { leerAsocebu } from '../../datos/asocebu.ts';
import { AnteriorLeche, AvisoSecar, DiasEnLeche, textoAnterior, useLecheAnterior } from '../leche/MangaLeche.tsx'; // v0.9 días en leche; v0.9.4 control anterior y secar
import { preguntarSecar } from '../../../packages/reglas/src/leche.ts';
import { carimboDe } from '../../../packages/reglas/src/campos.ts';
import { ESTADO_PENDIENTE, detallePendiente, partesEmbrion } from '../../../packages/reglas/src/reproManga.ts';
import MangaAsocebu from '../asocebu/MangaAsocebu.tsx';
import { AvisosAlertaManga, BotonAlertaManga } from './AlertasManga.tsx';
import type { TabHistorial } from './Historiales.tsx';
import { PasoProtocolo, SelectorDiaManga, fueraDelPrograma, situacionDelPrograma } from './Protocolo.tsx';
import { porQueNoEsDelDia, textoEtapa, textoProtocoloActivo } from '../../../packages/reglas/src/protocolo.ts';
import { activosDe, otrosProtocolos, textoPertenece } from '../../datos/protocolosActivos.ts';
import { AvisoMadreDelTernero, AvisoTerneroAlPie, LineaToroAsignado, BloqueCria, BloqueGestacion, LineaAspiracion, LineaGenealogia, LineaProtocolo, PanelHistorial, TABS_HISTORIAL, estadoAsocebu } from './Historiales.tsx';
import type { Animal, EventoTrabajo } from '../../datos/tipos.ts';
import { num } from '../../util.ts';
import Ficha from '../Ficha.tsx';
import { historialSinGrupos } from '../Reproduccion.tsx';
import { conBaja } from '../Identidad.tsx';
import { gananciaTxt } from '../pesajes/comun.tsx';
import { COLOR_CATEGORIA, COLOR_FUNCION, colorRepro, colorTropa } from '../../colores.ts';
import { cargasDe, esAspiracion, hechoEnPasada, hechosAlPasar, listaElegida, nombreCorto, nombreTrabajo, soloCheck, trabajadaEn, trabajosDe, tropaPorPeso, txtRango } from '../../../packages/reglas/src/tipoTrabajo.ts';
import type { TrabajoJornada } from '../../../packages/reglas/src/tipoTrabajo.ts';
import { cambiosParaGuardar } from '../../datos/convertir.ts';
import { EditorAnimal } from '../editorContexto.ts';
import { useTrabajos } from './Campanas.tsx';
import { AgregarAislado, AltaManga, CampoTecnico, MOTIVOS_SECADO, TrabajosManga, VerExtras } from './MangaTrabajos.tsx';
import type { AvisoGuardado } from './MangaTrabajos.tsx';
import { infoAnimales } from '../../datos/infoAnimal.ts';
import { casoAbierto, textoCaso } from '../../../packages/reglas/src/casos.ts';
import { esLoteAislado, esPruebaBrucelosis, indiceSanidad, retirosHoy } from '../sanidad/comun.tsx';

interface Props {
  datos: Datos;
  jornada: Jornada;
  recargar: () => Promise<void>;
  irAvance: () => void;
  cerrarJornada: () => Promise<void>;
  reabrirJornada: () => Promise<void>;
  /** Cambiar el día del protocolo puede abrir otra jornada (la de ese día). */
  irAJornada?: (id: string) => void;
  /** Lectura liviana después de guardar una pasada (solo pasadas y lo que dejan en la hoja de vida). */
  recargarRapido?: (op?: { sanidad?: boolean }) => Promise<void>;
}

const horaAhora = () => { const d = new Date(); const p = (n: number) => String(n).padStart(2, '0'); return `${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`; };
const fmtN = (v: number | null) => (v === null ? '' : num(v, 1).replace(',0', ''));
/** Por qué no se inseminó o no se transfirió una vaca que vino el día del servicio. */
const MOTIVOS_NO_SERVIR = ['Sin celo / no respondió', 'Perdió el implante', 'Preñada', 'Enferma o en tratamiento', 'Moco o útero sucio', 'Cérvix torcido', 'Condición corporal baja', 'Se acabó el semen'];
const datosVacios = (leido: string, por: string, fueraDeLista: boolean): DatosPasada => ({ leido, por, peso: null, cc: null, calif: null, nota: '', noTrab: null, fueraDeLista });

/** Resumen de una pasada en una línea: «Buena · 412 kg · CC 3,5» o «No se trabajó: enferma». */
export function resumenPasada(d: DatosPasada): string {
  if (d.noTrab?.refugo && !d.calif && /^Refugo en la transferencia/i.test(d.noTrab.motivo)) {
    const m = d.noTrab.motivo.replace(/^Refugo en la transferencia:?\s*/i, '').trim();
    return `Refugo${m ? ' (' + m.toLowerCase() + ')' : ''}`;
  }
  if (d.noTrab && !d.noTrab.refugo) return (d.noTrab.escapo ? 'Se escapó' : 'No se trabajó: ' + d.noTrab.motivo.toLowerCase());
  const p = [d.calif ? (califConMotivo(d.calif) || d.calif === 'Preñada' ? `${d.calif}${d.noTrab?.motivo ? ' (' + d.noTrab.motivo.toLowerCase() + ')' : ''}` : d.calif) : '', d.peso !== null ? fmtN(d.peso) + ' kg' : '', d.cc !== null ? 'CC ' + fmtN(d.cc) : '', d.leche?.seca ? 'Seca' : d.leche && (d.leche.am !== null || d.leche.pm !== null) ? `${fmtN(Math.round(((d.leche.am ?? 0) + (d.leche.pm ?? 0)) * 10) / 10)} L` : '', d.toro ? `Toro ${d.toro}` : '', d.opu && d.opu.aspirados !== null ? `${fmtN(d.opu.aspirados)} ovocitos (${fmtN(d.opu.viables)} viables)` : '',
    d.servicio?.toro ? `IA ${d.servicio.toro}` : '', d.transferencia?.embrion ? `TE ${d.transferencia.embrion}` : '', d.diag?.resultado ?? '', d.tropa ? `→ ${d.tropa}` : '',
    d.baja ? `Baja: ${d.baja.toLowerCase()}` : '', d.alta ? 'Alta' : '',
    // v0.9.21: trabajos aislados nuevos
    d.secado ? `Secada el ${fmt(d.secado.fecha)}` : '', d.celo ? 'Celo observado' : '', d.gineco ? `Revisión: ${d.gineco.hallazgo.toLowerCase()}` : '', d.aborto ? 'Aborto' : '',
    ...(d.casos ?? []).map((c) => `Caso: ${c.enfermedad.toLowerCase()}`), ...(d.curaciones ?? []).map((c) => `Curación (${c.parte.toLowerCase()})`),
    ...(d.extras ?? []).filter((t) => t.hormonal).map((t) => `Hormonal: ${t.producto?.nombre ?? ''}`),
    d.hechos?.length ? `${d.hechos.length} ✓` : ''].filter(Boolean);
  return p.join(' · ') || 'Vino';
}

type Banda = { n: 'verde' | 'ambar' | 'rojo' | 'neutra'; t: string; d: string };

export default function Manga({ datos, jornada: j, recargar, irAvance, cerrarJornada, reabrirJornada, irAJornada, recargarRapido }: Props) {
  const hoy = datos.hoy;
  // TIPO DE TRABAJO (v0.9): la manga carga la unión de los trabajos de la jornada (las jornadas viejas se leen igual)
  const ts = useMemo(() => trabajosDe(j), [j]);
  const act = useMemo(() => cargasDe(ts), [ts]);
  const editarAnimal = useContext(EditorAnimal);
  const elegibles = useTrabajos(datos);
  const dividir = ts.find((t) => t.clase === 'dividir') ?? null;
  const altaT = ts.find((t) => t.clase === 'alta') ?? null;
  const scanRef = useRef<HTMLInputElement>(null);
  const pesoRef = useRef<HTMLInputElement>(null);
  const ccRef = useRef<HTMLInputElement>(null);
  const califRef = useRef<HTMLSelectElement>(null);
  const [scan, setScan] = useState('');
  const [varios, setVarios] = useState<{ lista: Animal[]; leido: string } | null>(null);
  const [noEnc, setNoEnc] = useState('');
  const [actual, setActual] = useState<Pasada | null>(null);
  // los trabajos de la pasada: los de la jornada y los aislados que se agregaron para este animal
  const tsA = useMemo(() => (actual ? trabajosDePasada(j, actual.datos) : ts), [j, actual, ts]);
  const actA = useMemo(() => cargasDe(tsA), [tsA]);
  /** El gráfico de asistencia solo va cuando lo de hoy es un protocolo reproductivo (IATF o FIV). */
  const esProtocolo = !!j.actividades.protocolo || tsA.some((t) => t.clase === 'reproductivo' && ['dia0', 'preservicio', 'inseminacion', 'transferencia'].includes(t.sub));
  const [descForm, setDescForm] = useState<string | null>(null);
  const [aislado, setAislado] = useState<{ clase: ClaseTrabajo; sub?: string } | 'nuevo' | null>(null);
  // v0.9.21: aviso animado de a qué módulo fue el trabajo aislado
  const [avisoGuardado, setAvisoGuardado] = useState<AvisoGuardado | null>(null);
  // v0.9.8: sonido y animación al leer un animal (se pueden apagar)
  const [sonido, setSonido] = useState(() => { try { return localStorage.getItem('manga-sonido') !== 'no'; } catch { return true; } });
  const [llegada, setLlegada] = useState(0);
  const audio = useRef<AudioContext | null>(null);
  const [pesoTxt, setPesoTxt] = useState('');
  const [ccTxt, setCcTxt] = useState('');
  const [pesoPend, setPesoPend] = useState<{ v: number; txt: string } | null>(null);
  const [notaTxt, setNotaTxt] = useState('');
  // v0.9.14: observación de este día del protocolo (texto libre: «Perdió implante»…)
  const [obsTxt, setObsTxt] = useState('');
  const [motivoForm, setMotivoForm] = useState<{ tipo: 'Refugo' | 'Descarte' | 'noTrab' | 'noServir'; motivo: string; que?: string } | null>(null);
  const [campoAviso, setCampoAviso] = useState('');
  const [guardando, setGuardando] = useState(false);
  const [errorGuardar, setErrorGuardar] = useState('');
  const [banda, setBanda] = useState<Banda>({ n: 'neutra', t: 'Esperando lectura', d: '' });
  const [cajon, setCajon] = useState<{ tab: 'faltan' | 'pasaron'; lote: string } | null>(null);
  const [fichaAbierta, setFichaAbierta] = useState(false);
  const [historial, setHistorial] = useState<TabHistorial | null>(null);
  const [toroTxt, setToroTxt] = useState('');
  const [amTxt, setAmTxt] = useState('');
  const [pmTxt, setPmTxt] = useState('');
  // v0.9.5 total del día (se suma solo mientras se escribe) y lo del control anterior debajo de cada casilla
  const sumaLeche = (() => {
    const a = leerNumero(amTxt, [0, 60]), b = leerNumero(pmTxt, [0, 60]);
    const va = a.ok ? a.v : null, vb = b.ok ? b.v : null;
    return va === null && vb === null ? null : { total: Math.round(((va ?? 0) + (vb ?? 0)) * 10) / 10, falta: va === null ? 'mañana' : vb === null ? 'tarde' : '' };
  })();
  // v0.9.4: pregunta de secar (menos de 6 L/día) abierta para esta pasada; las que respondieron «No»
  const [preguntaSecar, setPreguntaSecar] = useState<string | null>(null);
  // «SECAR A ESTA VACA» con su motivo (01/11/2026): la pasada en la que se abrió y el motivo escrito
  const [secarEn, setSecarEn] = useState<string | null>(null);
  const [secarMotivo, setSecarMotivo] = useState('');
  const [noSecar, setNoSecar] = useState<Set<string>>(new Set());
  const [opuTxt, setOpuTxt] = useState({ a: '', v: '' });
  const amRef = useRef<HTMLInputElement>(null);
  const pmRef = useRef<HTMLInputElement>(null);

  const porId = useMemo(() => new Map(datos.animales.map((a) => [a.id, a])), [datos.animales]);
  const lotesTodos = useMemo(() => datos.animales.map((a) => a.lote), [datos.animales]);
  const suyas = useMemo(() => datos.pasadas.filter((p) => p.jornadaId === j.id).sort((x, y) => x.orden - y.orden), [datos.pasadas, j.id]);
  // inseminadores y técnicos ya usados (para elegir de la lista)
  const tecnicos = useMemo(() => [...new Set(datos.pasadas.map((p) => p.datos.tecnico?.trim() ?? '').filter(Boolean))].sort(), [datos.pasadas]);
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
  const infoA = animal ? infoAnimales(datos).get(animal.id) ?? null : null;
  const lecheAnt = useLecheAnterior(animal, datos, j.fecha); // v0.9.5 control anterior bajo cada casilla de leche
  const familia = useMemo(() => indiceFamilia(datos.animales), [datos.animales]);
  const reproPor = useMemo(() => {
    const m = new Map<string, typeof datos.eventos>();
    for (const e of datos.eventos) m.set(e.animalId, [...(m.get(e.animalId) ?? []), e]);
    return m;
  }, [datos.eventos]);
  /** Toro asignado antes de la inseminación (campaña, Día 0 en la manga, Excel o REPRODUCCIÓN › Toros asignados). */
  const toroDe = useCallback((id: string) => toroAsignado(
    datos.trabajos.filter((e) => e.animalId === id && !(actual && e.pasadaId === actual.id && actual.animalId === id)),
    reproPor.get(id) ?? [],
    (() => { const m = j.campanaId ? datos.miembros.find((x) => x.campanaId === j.campanaId && x.animalId === id) : undefined; return { antesDe: j.fecha, campana: m?.toro ?? '', campanaSemen: m?.semen ?? '' }; })(),
  ), [datos.trabajos, datos.miembros, reproPor, j.fecha, j.campanaId, actual?.id]);
  /** Candidatas a descarte (manuales, de la manga o del Excel): el motivo se ve cada vez que pasan. */
  const candidatas = useMemo(() => new Map(candidatasDe(datos, () => true).map((c) => [c.animalId, c])), [datos.trabajos, datos.eventos, datos.partos, datos.animales]);
  const atrasadas = useMemo(() => {
    const m = new Map<string, FilaCumplimiento[]>();
    for (const p of atrasadasDe(datos)) m.set(p.animalId, [...(m.get(p.animalId) ?? []), p]);
    return m;
  }, [datos.trabajos, datos.eventos, datos.partos, datos.animales, datos.hoy]);
  const pasaronHoy = useMemo(() => new Map(suyas.map((p) => [p.animalId, p.hora.slice(0, 5)])), [suyas]);
  const pasadaHoyDe = useMemo(() => new Map(suyas.map((p) => [p.animalId, p])), [suyas]);
  const [asoRevisado, setAsoRevisado] = useState<Map<string, Partial<Record<string, { estado: string }>>>>(new Map());
  useEffect(() => { leerAsocebu().then((d) => setAsoRevisado(estadosActuales(d.estados))).catch(() => undefined); }, [datos.animales]);
  const campana = j.campanaId ? datos.campanas.find((c) => c.id === j.campanaId) ?? null : null;
  const miembrosCampana = useMemo(() => (j.campanaId ? datos.miembros.filter((m) => m.campanaId === j.campanaId) : []), [datos.miembros, j.campanaId]);
  const destinos = useMemo(() => new Map(miembrosCampana.filter((m) => m.tropaDestino).map((m) => [m.animalId, m.tropaDestino])), [miembrosCampana]);
  /**
   * 01/12/2026 (pedido del dueño: los terneros pasan con sus madres y hay que saber a qué grupo se mandó la madre): el
   * ternero al pie y su madre en esta jornada — si ella ya pasó, a qué tropa va; si no, que el ternero dé la vuelta.
   */
  const madreDelTernero = (cria: Animal) => {
    const mid = familia.madreId.get(cria.id);
    const m = mid ? porId.get(mid) : undefined;
    if (!m || terneroAlPie(m, familia, porId)?.id !== cria.id) return null;
    const p = pasadaHoyDe.get(m.id);
    return { madre: m, hora: p?.hora.slice(0, 5) ?? '', destino: p?.datos.tropa || destinos.get(m.id) || '' };
  };
  // v0.9.13: el día del protocolo de esta jornada (etapa y grupo) y cómo le fue a cada vaca en su Día 0
  const protJ = campana?.plan?.protocolo ? j.actividades.protocolo ?? null : null;
  const sitProt = useMemo(() => (protJ && campana ? situacionDelPrograma(datos, campana.plan!.protocolo!.programa) : null), [protJ, campana, datos.eventos]);
  const deLaCampana = useMemo(() => new Set(miembrosCampana.map((m) => m.animalId)), [miembrosCampana]);
  const [avisoDia, setAvisoDia] = useState('');
  useEffect(() => { if (!avisoDia) return; const t = setTimeout(() => setAvisoDia(''), 6000); return () => clearTimeout(t); }, [avisoDia]);
  // 17/11/2026: las que faltaron a un día anterior o se pasaron a otro protocolo ya no son de este
  const fueraProt = useMemo(() => (protJ && campana && sitProt ? fueraDelPrograma(datos, campana.plan!.protocolo!.programa, sitProt) : undefined), [protJ, campana, sitProt, datos.eventos]);
  // 25/11/2026: la que no es de este día pero sigue en otro protocolo activo dice a cuál pertenece (dos FIV mezcladas)
  const perteneceA = (id: string) => textoPertenece(otrosProtocolos(datos, id, j.campanaId), datos.hoy, true);
  // lo que se cargó, en una línea; la que no se trabajó por no ser de hoy dice a qué protocolo pertenece (25/11/2026)
  const resumenDe = (p: Pasada) => {
    const nt = p.datos.noTrab;
    if (nt && !nt.escapo && !nt.refugo && /^No (es|aplica)/i.test(nt.motivo)) {
      const t = textoPertenece(otrosProtocolos(datos, p.animalId, j.campanaId), datos.hoy);
      if (t) return 'No se trabajó: ' + t.replace(/^p/, 'P');
    }
    return resumenPasada(p.datos);
  };
  const noEsDelDia = (id: string) => (protJ && sitProt && campana ? perteneceA(id) || porQueNoEsDelDia(id, protJ, deLaCampana, sitProt, campana.plan!.dias, fueraProt, j.fecha) : '');
  const toros = useMemo(() => indiceToros(datos.toros), [datos.toros]);
  /** Tropas para dividir: las del trabajo y las de la campaña. */
  const tropasManga = useMemo(() => [...new Set([...(dividir?.tropas ?? []), ...(campana?.tropas ?? [])])], [dividir, campana]);
  /** Tropa elegida antes de empezar (filtros del trabajo o asignación de la campaña). */
  const preasignada = (id: string) => dividir?.asignados?.[id] || destinos.get(id) || '';
  const opcionesToro = useMemo(() => datos.toros.filter((t) => !t.quitado && !pareceChip(t.nombre)).map((t) => `${t.nombre} (${t.rgd ? 'RGD ' + t.rgd : 'sin RGD'})`).sort((a, b) => a.localeCompare(b)), [datos.toros]);
  // 23/11/2026: las donantes para elegir en la transferencia (por su registro)
  const donantesTe = useMemo(() => [...new Set(datos.animales.filter((a) => (a.funciones ?? []).includes('Donante') || a.categoria === 'Donante').map((a) => a.rgd || a.la || a.rgn || a.numRegistro).filter(Boolean))].sort(), [datos.animales]);

  const enfocarScan = useCallback(() => { setTimeout(() => scanRef.current?.focus(), 0); }, []);
  /** El animal recién dado de alta en la manga: su primera pasada lleva la marca de alta. */
  const extraPasada = useRef<{ id: string } | null>(null);
  useEffect(() => { enfocarScan(); }, [enfocarScan]);

  /**
   * Sonido al leer (pedido del 01/11/2026: más estridente y fuerte, que se oiga en la manga): cuatro notas que suben =
   * animal nuevo de la jornada; dos pitidos iguales = ya pasó hoy; alarma grave que baja (tres golpes) = no es de la
   * jornada, tiene baja o no está. Ondas cuadradas y de sierra mezcladas, con un compresor para que suene fuerte sin
   * romperse, y cada nota termina con su caída (no se corta).
   * 19/11/2026: segunda lectura de un animal que sí es de la jornada (se separa leyendo a todos y después se vuelve a leer
   * a los separados) = «segunda»: dos pares de notas que suben («ti-ta, ti-taa»); la de uno que no es, repite la alarma.
   */
  const sonar = useCallback((tipo: 'nuevo' | 'repetido' | 'segunda' | 'error') => {
    if (!sonido) return;
    try {
      const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = audio.current ?? (audio.current = new Ctx());
      if (ctx.state === 'suspended') void ctx.resume();
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -18; comp.knee.value = 6; comp.ratio.value = 8; comp.attack.value = 0.002; comp.release.value = 0.12;
      const maestro = ctx.createGain();
      maestro.gain.value = 1.6;
      comp.connect(maestro);
      maestro.connect(ctx.destination);
      // [frecuencia inicial, frecuencia final, inicio, duración]
      const notas: [number, number, number, number][] = tipo === 'nuevo'
        ? [[1046, 1046, 0, 0.11], [1318, 1318, 0.11, 0.11], [1568, 1568, 0.22, 0.11], [2093, 2093, 0.33, 0.3]]
        : tipo === 'repetido'
          ? [[988, 988, 0, 0.2], [988, 988, 0.3, 0.2]]
          : tipo === 'segunda'
            ? [[1318, 1318, 0, 0.09], [1760, 1760, 0.09, 0.11], [1318, 1318, 0.3, 0.09], [1760, 1760, 0.39, 0.24]]
          : [[260, 150, 0, 0.26], [260, 150, 0.32, 0.26], [240, 110, 0.64, 0.5]];
      const ondas: OscillatorType[] = tipo === 'error' ? ['sawtooth', 'square'] : ['square', 'sawtooth'];
      for (const [f0, f1, t0, dur] of notas) {
        const t = ctx.currentTime + 0.02 + t0;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, t);
        g.gain.linearRampToValueAtTime(0.5, t + 0.008);
        g.gain.setValueAtTime(0.5, t + dur - 0.04);
        g.gain.linearRampToValueAtTime(0.0001, t + dur);
        g.connect(comp);
        ondas.forEach((w, k) => {
          const o = ctx.createOscillator();
          o.type = w;
          o.frequency.setValueAtTime(f0 * (k ? 1.006 : 1), t);
          if (f1 !== f0) o.frequency.linearRampToValueAtTime(f1 * (k ? 1.006 : 1), t + dur);
          o.connect(g);
          o.start(t);
          o.stop(t + dur + 0.05);
        });
      }
    } catch { /* sin audio en este equipo */ }
  }, [sonido]);
  const cambiarSonido = () => { const v = !sonido; setSonido(v); try { localStorage.setItem('manga-sonido', v ? 'si' : 'no'); } catch { /* sin almacenamiento */ } enfocarScan(); };

  // v0.9.8: el cursor vuelve solo a la casilla de lectura. Después de tocar un botón o elegir en una lista, vuelve a la
  // casilla; y si el bastón escribe mientras el cursor está en otro lado (un botón, una lista), la lectura va igual a la
  // casilla. No se toca si se está escribiendo en otra casilla o hay una ventana abierta (historial, ficha, lápiz).
  const escanearRef = useRef<(t: string) => void>(() => undefined);
  useEffect(() => {
    const abierta = () => !!document.querySelector('.cajon-fondo, .ficha-flotante, .dialogo-fondo, .aislado-manga, .form-notrab input:focus');
    const esTexto = (el: Element | null) => !!el && ((el.tagName === 'INPUT' && !['checkbox', 'radio', 'button', 'submit'].includes((el as HTMLInputElement).type)) || el.tagName === 'TEXTAREA');
    const tecla = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || abierta()) return;
      const el = document.activeElement;
      if (esTexto(el)) return;
      if (e.key.length === 1 && e.key !== ' ') {
        e.preventDefault();
        scanRef.current?.focus();
        setScan((s) => s + e.key);
      } else if (e.key === 'Enter' && scanRef.current && scanRef.current.value.trim() && el?.tagName !== 'BUTTON') {
        e.preventDefault();
        scanRef.current.focus();
        escanearRef.current(scanRef.current.value);
      }
    };
    const volver = () => setTimeout(() => {
      const el = document.activeElement;
      if (abierta() || esTexto(el) || el?.tagName === 'SELECT') return;
      scanRef.current?.focus();
    }, 80);
    const clic = (e: MouseEvent) => {
      const t = e.target as HTMLElement;
      if (t.closest('select, input, textarea, label, .cajon-fondo, .ficha-flotante, .dialogo-fondo, .aislado-manga')) return;
      volver();
    };
    const cambio = (e: Event) => { if ((e.target as HTMLElement).tagName === 'SELECT') setTimeout(() => { if (!abierta() && !esTexto(document.activeElement)) scanRef.current?.focus(); }, 80); };
    document.addEventListener('keydown', tecla, true);
    document.addEventListener('click', clic);
    document.addEventListener('change', cambio);
    return () => {
      document.removeEventListener('keydown', tecla, true);
      document.removeEventListener('click', clic);
      document.removeEventListener('change', cambio);
    };
  }, []);

  const equipo = { cabanaId: datos.info?.cabanaId ?? 'el-reino', dispositivoId: datos.info?.dispositivoId ?? '' };

  /** Guarda la pasada (nueva o corregida) y lo que deja en la hoja de vida. */
  const guardar = useCallback(async (p: Pasada) => {
    setGuardando(true);
    try {
      await api.guardarPasada(datosPasada(j, p, equipo));
      setErrorGuardar('');
      // solo lo que cambia (lo sanitario solo si esta pasada lleva algo sanitario)
      if (recargarRapido) await recargarRapido({ sanidad: trabajosDePasada(j, p.datos).some((t) => t.clase === 'sanitario') });
      else await recargar();
    } catch (err) {
      setErrorGuardar('No se guardó la pasada: ' + api.textoError(err));
    } finally {
      setGuardando(false);
    }
  }, [j, recargar, recargarRapido, equipo.cabanaId, equipo.dispositivoId]);

  const enfocarSiguiente = (desde: 'scan' | 'calif' | 'peso' | 'cc' | 'leche', cargas = actA) => {
    const orden: ('calif' | 'peso' | 'cc' | 'leche')[] = [];
    if (cargas.calif) orden.push('calif');
    if (cargas.peso) orden.push('peso');
    if (cargas.cc) orden.push('cc');
    if (cargas.leche) orden.push('leche');
    const sig = orden[desde === 'scan' ? 0 : orden.indexOf(desde) + 1];
    if (sig === 'leche') setTimeout(() => amRef.current?.select(), 0);
    else if (sig === 'peso') setTimeout(() => pesoRef.current?.select(), 0);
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
    setHistorial(null);
    setAislado(null);
    setDescForm(null);
    setLlegada((n) => n + 1);
    if (ya) {
      // 19/11/2026: segunda lectura. Si es de la jornada, el sonido de «correcta, segunda vez»; si no, la misma alarma
      const deLaJornada = !conBaja(a) && enLista(j, a);
      sonar(deLaJornada ? 'segunda' : 'error');
      setPesoTxt(fmtN(ya.datos.peso));
      setCcTxt(fmtN(ya.datos.cc));
      setToroTxt(ya.datos.toro || (j.campanaId ? datos.miembros.find((m) => m.campanaId === j.campanaId && m.animalId === a.id)?.toro ?? '' : ''));
      setAmTxt(fmtN(ya.datos.leche?.am ?? null));
      setPmTxt(fmtN(ya.datos.leche?.pm ?? null));
      setOpuTxt({ a: fmtN(ya.datos.opu?.aspirados ?? null), v: fmtN(ya.datos.opu?.viables ?? null) });
      if (ya.datos.noTrab?.escapo) {
        // volvió después de escaparse: se avisa y queda lista para trabajarla (la nota lo recuerda)
        const nota = [ya.datos.nota, `Se escapó a las ${ya.hora.slice(0, 5)} y volvió`].filter(Boolean).join(' · ');
        setNotaTxt(nota);
        setObsTxt(ya.datos.obs ?? '');
        setActual(ya);
        cambiar(ya, { noTrab: null, nota });
        setBanda({ n: 'rojo', t: `¡Cuidado! Se escapó hoy a las ${ya.hora.slice(0, 5)} y volvió`, d: `N.º ${num(ya.orden)} de hoy · Ahora sí se puede trabajar` });
      } else if (/^No es de este día/.test(ya.datos.noTrab?.motivo ?? '') && enLista(j, a)) {
        // se marcó «no es de este día» y ahora sí está en la lista (p. ej. entró al protocolo fuera de lista en su Día 0):
        // queda lista para trabajarla, sin tener que tocar «Trabajar de todos modos» (06/11/2026)
        setNotaTxt(ya.datos.nota);
        setObsTxt(ya.datos.obs ?? '');
        setActual(ya);
        const asg = act.servicio ? toroDe(a.id) : null;
        cambiar(ya, { noTrab: null, fueraDeLista: false, ...(ya.datos.hechos?.length ? {} : { hechos: hechosAlPasar(ts) }), ...(asg?.toro ? { servicio: { toro: asg.toro, semen: asg.semen } } : {}) });
        setBanda({ n: 'verde', t: 'Ahora sí es de este día: ya se puede trabajar', d: `N.º ${num(ya.orden)} de hoy · ${ya.hora.slice(0, 5)}` });
      } else {
        setNotaTxt(ya.datos.nota);
        setObsTxt(ya.datos.obs ?? '');
        setActual(ya);
        // 01/12/2026: el ternero que dio la vuelta vuelve a pasar; si su madre ya pasó, va a la tropa de ella
        const cm = tropasManga.length ? madreDelTernero(a) : null;
        if (cm?.destino && (!ya.datos.tropa || ya.datos.tropaPor === 'madre') && ya.datos.tropa !== cm.destino) {
          cambiar(ya, { tropa: cm.destino, tropaPor: 'madre' });
          setBanda({ n: 'verde', t: `Va con su madre …${partesChip(cm.madre)[1]} a ${cm.destino}`, d: `Su madre pasó a las ${cm.hora} · N.º ${num(ya.orden)} de hoy` });
          sonar('segunda');
          enfocarSiguiente('scan', cargasDe(trabajosDePasada(j, ya.datos)));
          return;
        }
        if (cm && !cm.hora) {
          setBanda({ n: 'ambar', t: `Su madre …${partesChip(cm.madre)[1]} todavía no pasó: que dé la vuelta`, d: `N.º ${num(ya.orden)} de hoy · pasó a las ${ya.hora.slice(0, 5)}` });
          sonar('segunda');
          enfocarSiguiente('scan', cargasDe(trabajosDePasada(j, ya.datos)));
          return;
        }
        // control lechero, segundo turno: ya tiene la mañana y le falta la tarde → va directo a la tarde
        const turnoTarde = act.leche && !ya.datos.leche?.seca && ya.datos.leche?.am != null && ya.datos.leche?.pm == null;
        const reg = registroDe(a);
        setBanda(turnoTarde
          ? { n: 'verde' as const, t: 'Turno de la tarde: anota la leche de la tarde', d: `Mañana ${fmtN(ya.datos.leche!.am)} L · Pasó a las ${ya.hora.slice(0, 5)}` }
          : deLaJornada
            ? { n: 'verde' as const, t: `Segunda lectura: es de esta jornada${reg ? ` · ${reg}` : ''}`, d: `N.º ${num(ya.orden)} de hoy · pasó a las ${ya.hora.slice(0, 5)} · estás viendo esa pasada` }
            : { n: 'rojo' as const, t: `Segunda lectura: ${conBaja(a) ? `tiene baja (${a.estado.toLowerCase()})` : protJ ? noEsDelDia(a.id) || 'no está en la lista del día' : j.campanaId ? 'no es de la campaña' : `no es de esta jornada (tropa ${a.lote || 'sin tropa'})`}${!protJ && perteneceA(a.id) ? ` · ${perteneceA(a.id)}` : ''}`, d: `N.º ${num(ya.orden)} de hoy · pasó a las ${ya.hora.slice(0, 5)}` });
        if (turnoTarde) { setTimeout(() => pmRef.current?.select(), 0); return; }
      }
      enfocarSiguiente('scan', cargasDe(trabajosDePasada(j, ya.datos)));
      return;
    }
    const asignadoA = toroDe(a.id);
    const toroCampana = asignadoA?.toro ?? '';
    const pre = preasignada(a.id);
    const conMadre = tropasManga.length ? madreDelTernero(a) : null;
    const ajena = !!protJ && !conBaja(a) && !enLista(j, a);
    // 17/11/2026: fuera de la lista elegida (filtros, lista o campaña) viene a tomar asistencia: no se le marca nada solo
    const soloAsiste = !protJ && !enLista(j, a) && listaElegida(j);
    // 23/11/2026: la jornada abierta otro día (p. ej. el día anterior) pasa a la fecha en que de verdad se trabaja
    if (!suyas.length && j.estado === 'abierta' && j.fecha !== hoy) {
      const nombre = /\d{2}\/\d{2}\/\d{4}$/.test(j.nombre) ? j.nombre.replace(/\d{2}\/\d{2}\/\d{4}$/, fmt(hoy)) : j.nombre;
      void api.guardarJornada(datosJornadaCambio(j.id, { fecha: hoy, nombre })).then(() => recargar()).catch(() => undefined);
    }
    const p: Pasada = {
      id: nuevoId(), jornadaId: j.id, animalId: a.id, hora: horaAhora(), orden: (suyas[suyas.length - 1]?.orden ?? 0) + 1,
      datos: {
        ...datosVacios(leido, por, !enLista(j, a)), hechos: ajena || soloAsiste ? [] : hechosAlPasar(ts), ...(soloAsiste ? { hechosAMano: true } : {}),
        // día de un protocolo: la que no es de la lista del día (otro grupo, refugada…) queda «vino sin aplicar» (se puede trabajar igual)
        ...(ajena ? { noTrab: { motivo: `No es de este día: ${noEsDelDia(a.id) || 'no está en la lista'}` } } : {}),
        ...(act.servicio && toroCampana && !ajena ? { servicio: { toro: toroCampana, semen: asignadoA?.semen ?? '' } } : {}),
        // quien insemina, transfiere o aspira suele ser el mismo todo el día: se repite el de la pasada anterior
        ...((act.servicio || act.transferencia || act.opu) && tecnicoAnterior(suyas) ? { tecnico: tecnicoAnterior(suyas) } : {}),
        // 23/11/2026: el mismo acasalamiento (donante × toro) de la vaca anterior, hasta que se cambie
        ...(act.transferencia && !ajena && !conBaja(a) && transferenciaAnterior(suyas) ? { transferencia: transferenciaAnterior(suyas)! } : {}),
        ...(tropasManga.length && pre ? { tropa: pre, tropaPor: 'antes' as const } : {}),
        ...(conMadre?.destino && !pre ? { tropa: conMadre.destino, tropaPor: 'madre' as const } : {}),
        ...(extraPasada.current?.id === a.id ? { alta: true } : {}),
      },
    };
    extraPasada.current = null;
    setActual(p);
    setPesoTxt('');
    setCcTxt('');
    setNotaTxt('');
    setObsTxt('');
    setToroTxt(toroCampana);
    setAmTxt('');
    setPmTxt('');
    setOpuTxt({ a: '', v: '' });
    const cuando = `N.º ${num(p.orden)} de hoy · ${p.hora.slice(0, 5)}`;
    if (conBaja(a)) setBanda({ n: 'rojo', t: `No aplica: tiene baja (${a.estado.toLowerCase()})`, d: cuando });
    else if (!enLista(j, a)) setBanda({ n: 'rojo', t: protJ ? `No aplica hoy: ${noEsDelDia(a.id) || 'no está en la lista del día'}` : (j.campanaId ? `No aplica: no es de la campaña (tropa ${a.lote || 'sin tropa'})` : `No aplica: es de otra tropa (${a.lote || 'sin tropa'})`) + (perteneceA(a.id) ? ` · ${perteneceA(a.id)}` : ''), d: cuando });
    else if (conMadre && !conMadre.hora) setBanda({ n: 'ambar', t: `Su madre …${partesChip(conMadre.madre)[1]} todavía no pasó: que dé la vuelta`, d: cuando });
    else if (conMadre?.destino) setBanda({ n: 'verde', t: `Va con su madre …${partesChip(conMadre.madre)[1]} a ${conMadre.destino}`, d: cuando });
    else setBanda({ n: 'verde', t: cuando, d: `Nuevo animal: …${partesChip(a)[1]}` });
    sonar(conBaja(a) || !enLista(j, a) ? 'error' : 'nuevo');
    void guardar(p);
    enfocarSiguiente('scan', act);
  };

  const cambiar = (p: Pasada, cambios: Partial<DatosPasada>) => {
    const q: Pasada = { ...p, datos: { ...p.datos, ...cambios } };
    setActual(q);
    void guardar(q);
    // 01/11/2026: el toro escrito que no está en el catálogo se agrega solo a REPRODUCCIÓN › Toros
    // 27/11/2026: también el toro (padre del embrión) de una transferencia
    const toroTe = cambios.transferencia ? (cambios.transferencia.toro?.trim() || partesEmbrion(cambios.transferencia.embrion ?? '').toro) : '';
    const torosTxt = [cambios.toro ?? '', cambios.servicio?.toro ?? '', toroTe].filter((x) => x.trim());
    const an = datos.animales.find((x) => x.id === p.animalId);
    const deDonde = `Manga · ${j.nombre} · ${fmt(j.fecha)} · ${cambios.servicio?.toro ? 'inseminación de' : toroTe ? 'transferencia a' : 'toro asignado a'} ${an ? '…' + partesChip(an)[1] : 'un animal'}`;
    if (torosTxt.length) void torosAlCatalogo(datos.toros, torosTxt, equipo, deDonde).then((n) => { if (n) void recargar(); }).catch((err) => setErrorGuardar('No se agregó el toro al catálogo: ' + api.textoError(err)));
  };

  /** Un trabajo aislado para este animal: queda en su pasada (lo sanitario y el solo check, ya marcados como hechos). */
  const agregarAislado = (t: TrabajoJornada, valores: Partial<DatosPasada> = {}, aviso?: AvisoGuardado) => {
    if (!actual) return;
    const marcar = t.clase === 'sanitario' || soloCheck(t) || !!t.producto;
    // v0.9.16: lo que se escribió en el trabajo aislado (peso y CC, palpación o ecografía, aborto) queda en la pasada;
    // v0.9.21: los casos y las curaciones se suman a los que ya tenía la pasada
    const v: Partial<DatosPasada> = { ...valores };
    if (valores.casos) v.casos = [...(actual.datos.casos ?? []), ...valores.casos];
    if (valores.curaciones) v.curaciones = [...(actual.datos.curaciones ?? []), ...valores.curaciones];
    // 19/11/2026: el trabajo aislado ya no quita el «No trabajar» / «No es de este día»: se hace aparte y no la vuelve trabajada
    cambiar(actual, { extras: [...(actual.datos.extras ?? []), t], hechos: marcar ? [...(actual.datos.hechos ?? []), t.id] : actual.datos.hechos, ...v });
    if (aviso) { setAvisoGuardado(aviso); setTimeout(() => setAvisoGuardado((x) => (x === aviso ? null : x)), 3200); }
    if (valores.peso !== undefined) setPesoTxt(fmtN(valores.peso));
    if (valores.cc !== undefined) setCcTxt(fmtN(valores.cc));
    setAislado(null);
    const c = cargasDe([t]);
    const conValores = Object.keys(valores).length > 0;
    setTimeout(() => {
      if (conValores) scanRef.current?.focus();
      else if (c.peso) pesoRef.current?.select();
      else if (c.leche) amRef.current?.select();
      else if (c.calif) califRef.current?.focus();
      else scanRef.current?.focus();
    }, 60);
  };
  /** Pedido del 01/11/2026: el producto escrito que no estaba va al catálogo de SANIDAD (y el retiro que le faltaba). */
  const nuevoProductoManga = async (p: { id: string | null; nombre: string; tipo: string; retiroLeche: number | null; retiroCarne: number | null }): Promise<string | null> => {
    const r = await productoAlCatalogo(datos, p);
    if (r.cambio) await recargar();
    return r.id;
  };
  const quitarAislado = (id: string) => {
    if (!actual) return;
    // v0.9.21: quitar el trabajo aislado quita también lo que dejó (secado, celo, revisión, caso, curación)
    cambiar(actual, quitarAisladoDe(actual.datos, id));
    enfocarScan();
  };
  /** Desde un historial: anotar algo en la pasada de hoy (lo sanitario pide el producto). */
  const anotarDesdeHistorial = (clase: ClaseTrabajo, sub?: string) => {
    if (clase === 'sanitario') { setAislado({ clase, sub }); return; }
    agregarAislado(nuevoTrabajo(clase, sub));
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
    const esRefugoTe = motivoForm.tipo === 'noServir' && motivoForm.que === 'transferida';
    if (!motivo && !esRefugoTe) { setCampoAviso('Elige o escribe el motivo.'); return; }
    setCampoAviso('');
    if (esRefugoTe) {
      // 23/11/2026 (punto 5): REFUGO el día de la transferencia (el motivo no es obligatorio)
      cambiar(actual, { noTrab: { motivo: `Refugo en la transferencia${motivo ? `: ${motivo}` : ''}`, refugo: true }, transferencia: null, calif: null });
      setMotivoForm(null);
      enfocarScan();
    } else if (motivoForm.tipo === 'noServir') {
      // no se inseminó (o no se transfirió): queda solo la asistencia con el motivo
      cambiar(actual, { noTrab: { motivo: `No ${motivoForm.que ?? 'inseminada'}: ${motivo}` }, servicio: null, transferencia: null, calif: null });
      setMotivoForm(null);
      enfocarScan();
    } else if (motivoForm.tipo !== 'noTrab') {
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

  escanearRef.current = (txt: string) => escanear(txt);
  const escanear = (txt: string) => {
    const t = txt.trim();
    if (!t) return;
    if (varios && /^[1-9]$/.test(t)) {
      const a = varios.lista[Number(t) - 1];
      if (a) registrar(a, varios.leido, 'elegido de la lista');
      return;
    }
    const puedeCalif = !!actual && !!animal && actA.calif && !(actual.datos.noTrab && !actual.datos.noTrab.refugo);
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
      setBanda({ n: 'rojo', t: 'No está en la base', d: altaT ? `«${t}»: complétalo para darlo de alta aquí.` : `«${t}»: revisa la lectura o da de alta el animal en ANIMALES.` });
      sonar('error');
      setLlegada((n) => n + 1);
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
    cambiar(actual, { peso: r.v, ...tropaDelPeso(actual, r.v) });
    if (enter) enfocarSiguiente('peso');
  };
  /** DIVIDIR TROPAS por rangos: con el peso se recomienda (y se pone) la tropa, salvo que se haya elegido a mano. */
  const tropaDelPeso = (p: Pasada, v: number | null): Partial<DatosPasada> => {
    const rec = dividir?.rangos?.length ? tropaPorPeso(dividir.rangos, v) : null;
    if (!rec || p.datos.tropaPor === 'mano' || p.datos.tropaPor === 'madre') return {};
    return { tropa: rec, tropaPor: 'peso' };
  };
  const confirmarPeso = () => {
    if (!actual || !pesoPend) return;
    cambiar(actual, { peso: pesoPend.v, ...tropaDelPeso(actual, pesoPend.v) });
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

  const commitLeche = (cual: 'am' | 'pm', enter: boolean) => {
    if (!actual) return;
    const txt = cual === 'am' ? amTxt : pmTxt;
    const r = leerNumero(txt, [0, 60]);
    if (!r.ok) {
      if (r.chip) { const t = txt.trim(); (cual === 'am' ? setAmTxt : setPmTxt)(''); escanear(t); return; }
      setCampoAviso(`Leche de la ${cual === 'am' ? 'mañana' : 'tarde'}: ${r.error}`);
      return;
    }
    setCampoAviso('');
    const ant = actual.datos.leche ?? { am: null, pm: null };
    const nueva = { am: cual === 'am' ? r.v : ant.am ?? null, pm: cual === 'pm' ? r.v : ant.pm ?? null };
    if (nueva.am !== (ant.am ?? null) || nueva.pm !== (ant.pm ?? null) || ant.seca) cambiar(actual, { leche: nueva });
    // con la mañana y la tarde anotadas y menos de 6 L por día: se pregunta si se seca
    if (preguntarSecar(nueva.am, nueva.pm) && !noSecar.has(actual.id)) setPreguntaSecar(actual.id);
    else if (preguntaSecar === actual.id) setPreguntaSecar(null);
    if (enter) {
      if (cual === 'am') setTimeout(() => pmRef.current?.select(), 0);
      else enfocarSiguiente('leche');
    }
  };
  const commitOpu = (cual: 'a' | 'v') => {
    if (!actual) return;
    const r = leerNumero(cual === 'a' ? opuTxt.a : opuTxt.v, [0, 300]);
    if (!r.ok) { setCampoAviso('Ovocitos: ' + r.error); return; }
    setCampoAviso('');
    const ant = actual.datos.opu ?? { aspirados: null, viables: null };
    const n = { aspirados: cual === 'a' ? r.v : ant.aspirados, viables: cual === 'v' ? r.v : ant.viables };
    if (n.aspirados !== null && n.viables !== null && n.viables > n.aspirados) { setCampoAviso('Los viables no pueden ser más que los ovocitos totales.'); return; }
    if (n.aspirados !== ant.aspirados || n.viables !== ant.viables) cambiar(actual, { opu: n });
  };
  /** Secar hoy después de ordeñarla: queda «Seca» y guarda con cuántos litros se secó. */
  const secarHoy = () => {
    if (!actual) return;
    const l = actual.datos.leche ?? { am: null, pm: null };
    cambiar(actual, { leche: { am: l.am ?? null, pm: l.pm ?? null, seca: true } });
    setPreguntaSecar(null);
    enfocarScan();
  };
  /** Secar a esta vaca hoy, con su motivo: queda Seca desde hoy (la función Ordeño no cambia). */
  const confirmarSecar = () => {
    if (!actual) return;
    const l = actual.datos.leche ?? { am: null, pm: null };
    const m = secarMotivo.trim();
    cambiar(actual, { secado: { fecha: j.fecha, nota: m ? `Motivo: ${m}` : '' }, leche: { am: l.am ?? null, pm: l.pm ?? null, seca: true } });
    setSecarEn(null);
    setSecarMotivo('');
    enfocarScan();
  };
  const deshacerSecar = () => {
    if (!actual) return;
    const l = actual.datos.leche;
    cambiar(actual, { secado: null, leche: l && (l.am !== null || l.pm !== null) ? { am: l.am, pm: l.pm, seca: false } : null });
  };
  const marcarSeca = () => {
    if (!actual) return;
    setAmTxt('');
    setPmTxt('');
    cambiar(actual, { leche: actual.datos.leche?.seca ? null : { am: null, pm: null, seca: true } });
    enfocarScan();
  };
  const commitToro = () => {
    if (!actual) return;
    // el bastón leyó un chip con el cursor en la casilla del toro: es una lectura nueva, no un toro (08/11/2026)
    if (pareceChip(toroTxt)) { const t = toroTxt; setToroTxt(actual.datos.toro ?? ''); escanear(t); return; }
    const sem = actual.datos.semen ?? (toroTxt.trim() ? toroDe(actual.animalId)?.semen ?? '' : '');
    if (toroTxt.trim() !== (actual.datos.toro ?? '') || sem !== (actual.datos.semen ?? '')) cambiar(actual, { toro: toroTxt.trim(), semen: sem });
    const m = miembrosCampana.find((x) => x.animalId === actual.animalId);
    if (m && m.toro !== toroTxt.trim()) void api.guardarCampana(datosCampanaCambio(j.campanaId!, {}, [{ id: m.id, toro: toroTxt.trim(), semen: sem }])).then(recargar);
  };
  /** Tipo de semen del toro asignado en el Día 0 (convencional o sexado; 06/11/2026). */
  const cambiarSemen = (s: '' | 'Convencional' | 'Sexado') => {
    if (!actual) return;
    cambiar(actual, { semen: s, ...(toroTxt.trim() !== (actual.datos.toro ?? '') ? { toro: toroTxt.trim() } : {}) });
    const m = miembrosCampana.find((x) => x.animalId === actual.animalId);
    if (m && (m.semen ?? '') !== s) void api.guardarCampana(datosCampanaCambio(j.campanaId!, {}, [{ id: m.id, semen: s, ...(m.toro !== toroTxt.trim() ? { toro: toroTxt.trim() } : {}) }])).then(recargar);
  };
  const cambiarDestino = (t: string) => {
    if (!actual) return;
    const m = miembrosCampana.find((x) => x.animalId === actual.animalId);
    if (!m) { setCampoAviso('Este animal no es de la campaña: no tiene tropa de destino.'); return; }
    void api.guardarCampana(datosCampanaCambio(j.campanaId!, {}, [{ id: m.id, tropaDestino: t }])).then(recargar).catch((err) => setErrorGuardar('No se guardó la tropa: ' + api.textoError(err)));
  };
  const otraAccion = (v: string) => {
    if (!actual) return;
    if (v === 'notrab') setMotivoForm({ tipo: 'noTrab', motivo: '' });
    else if (v === 'anular') void anular();
    else if (v === 'descarte') { setDescForm(actual.datos.descarte?.motivo ?? ''); }
    else if (v === 'nodescarte') { cambiar(actual, { descarte: null }); enfocarScan(); }
    else if (v === 'escapo') {
      cambiar(actual, { noTrab: { motivo: MOTIVO_ESCAPO, escapo: true }, calif: null });
      setBanda({ n: 'ambar', t: 'Se escapó: si vuelve a pasar hoy, te aviso', d: `N.º ${num(actual.orden)} de hoy · ${actual.hora.slice(0, 5)}` });
      enfocarScan();
    }
  };

  const commitObs = () => {
    if (!actual || (actual.datos.obs ?? '') === obsTxt.trim()) return;
    cambiar(actual, { obs: obsTxt.trim() });
  };
  /** El día del protocolo de hoy, para el rótulo de la observación («Día 8», «Pre-servicio 2»…). */
  const diaObs = protJ ? textoEtapa(protJ) : (() => { const t = tsA.find((x) => x.clase === 'reproductivo' && ['dia0', 'preservicio', 'inseminacion', 'transferencia'].includes(x.sub)); return t ? nombreCorto(t) : ''; })();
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
      if (recargarRapido) await recargarRapido({ sanidad: true }); else await recargar();
    } catch (err) {
      setErrorGuardar('No se pudo anular: ' + api.textoError(err));
    }
    enfocarScan();
  };

  const avisosAnimal = (a: Animal): { t: string; n: 'rojo' | 'ambar' }[] => {
    const L: { t: string; n: 'rojo' | 'ambar' }[] = [];
    if (conBaja(a)) L.push({ t: `Tiene baja: ${a.estado}${a.bajaFecha ? ' el ' + fmt(a.bajaFecha) : ''}${a.bajaCausa ? ' · ' + mayusculaInicial(a.bajaCausa.toLowerCase()) : ''}`, n: 'rojo' });
    const pos = positivas.get(a.id);
    if (pos && pos.resultado === 'Positivo') L.push({ t: `Positiva a brucelosis (${fmt(pos.fecha)})${esLoteAislado(a.lote) ? '' : ' · No está en el lote aislado'}`, n: 'rojo' });
    for (const r of retiros.filter((x) => x.animal === a.id)) L.push({ t: `Retiro por ${ixSan.nombre(r.producto)}: ${[r.leche && `leche hasta ${fmt(r.leche)}`, r.carne && `carne hasta ${fmt(r.carne)}`].filter(Boolean).join(' · ')}`, n: 'rojo' });
    const c = candidatas.get(a.id);
    // v0.9.31: una candidata en protocolo (última oportunidad) o preñada se avisa en ámbar, con su situación
    if (c && !conBaja(a)) L.unshift({ t: `Candidata a descarte desde el ${fmt(c.fecha)} (${c.trabajo}): ${c.motivo}${c.estado !== 'venta' ? ` · ${TEXTO_ESTADO[c.estado]}${c.detalle ? ` (${c.detalle})` : ''}` : ''}${c.aviso ? ` · ${c.aviso}` : ''}`, n: c.estado === 'venta' ? 'rojo' : 'ambar' });
    // v0.9.21: casos sanitarios abiertos (hasta que se marquen resueltos)
    for (const c of (infoAnimales(datos).get(a.id)?.casos ?? []).filter(casoAbierto)) L.push({ t: `Caso abierto: ${textoCaso(c, fmt)}${c.nota ? ` · ${c.nota}` : ''}`, n: 'rojo' });
    // v0.9.33: debía parir hace más de 30 días y no tiene parto anotado (hasta que se registre el parto o el aborto)
    for (const p of atrasadas.get(a.id) ?? []) L.push({ t: `Parto atrasado: debía parir el ${fmt(p.esperado)} (${p.atraso} días) y no tiene parto anotado. ¿Parió, abortó o la cría murió? Anótalo en NACIMIENTOS`, n: 'ambar' });
    for (const t of datos.alertas.get(a.id) ?? []) L.push({ t, n: 'ambar' });
    return L;
  };

  // la baja hecha en la manga (venta o descarte) queda en la pasada
  useEffect(() => {
    if (!actual || !animal || !actA.baja || actual.datos.baja || !conBaja(animal) || actual.animalId !== animal.id) return;
    cambiar(actual, { baja: animal.estado });
  }, [animal?.estado, actual?.id]);

  /** Alta en la manga: se guarda el animal nuevo y se trabaja ahí mismo. */
  const darDeAlta = async (a: Animal) => {
    await api.guardarCambios(cambiosParaGuardar(new Map(), new Map(), [{ ...a, fila: Math.max(0, ...datos.animales.map((x) => x.fila)) + 1 }], new Set(), hoy, equipo));
    extraPasada.current = { id: a.id };
    await recargar();
    setNoEnc('');
    registrar(a, noEnc, 'alta en la manga');
  };

  // --- tareas de hoy (cada trabajo de la jornada) y su estado para este animal
  const d = actual?.datos;
  const noTrabajada = !!d?.noTrab && !d.noTrab.refugo;
  const estadoTrabajo = (t: TrabajoJornada, x: DatosPasada): string => {
    // 19/11/2026: la aspiración se da por hecha con venir (de la lista); los ovocitos se anotan después
    if (esAspiracion(t)) {
      const o = x.opu && x.opu.aspirados !== null ? `${fmtN(x.opu.aspirados)} ovocitos${x.opu.viables !== null ? ` (${fmtN(x.opu.viables)} viables)` : ''}` : '';
      if (hechoEnPasada(j, t, x)) return `Aspirada${o ? `: ${o}` : ' · ovocitos después, en REPRODUCCIÓN › Aspiraciones'}`;
      return x.fueraDeLista ? 'No es de la lista · Toca si se aspiró igual' : 'Pendiente';
    }
    if (t.clase === 'sanitario' && !t.datos.includes('enfermedad') && !t.datos.includes('curacion')) return (x.hechos ?? []).includes(t.id) ? `Hecho: ${t.producto?.dosis || 'aplicado'}` : 'Pendiente · No se aplicó';
    if (soloCheck(t)) return (x.hechos ?? []).includes(t.id) ? 'Hecho' : 'Pendiente · Toca si se trabajó';
    const v = t.datos.map((k) => k === 'calif' ? x.calif ?? '' : k === 'peso' ? (x.peso !== null ? `${fmtN(x.peso)} kg` : '') : k === 'cc' ? (x.cc !== null ? `CC ${fmtN(x.cc)}` : '')
      : k === 'toro' ? (x.toro ?? '') : k === 'leche' ? (x.leche?.seca ? 'seca' : x.leche && (x.leche.am !== null || x.leche.pm !== null) ? `${fmtN(Math.round(((x.leche.am ?? 0) + (x.leche.pm ?? 0)) * 10) / 10)} L` : '')
        : k === 'opu' ? (x.opu && x.opu.aspirados !== null ? `${fmtN(x.opu.aspirados)} ovocitos` : '') : k === 'servicio' ? (x.servicio?.toro ?? '') : k === 'transferencia' ? (x.transferencia?.embrion ?? '')
          : k === 'diagnostico' ? (x.diag?.resultado ? `${x.diag.resultado}${x.diag.metodo ? ` (${x.diag.metodo.toLowerCase()})` : ''}${x.diag.fecha && x.diag.fecha !== j.fecha ? ` el ${fmt(x.diag.fecha)}` : ''}` : '')
            : k === 'aborto' ? (x.aborto?.fecha ? `el ${fmt(x.aborto.fecha)}` : '') : k === 'secado' ? (x.secado?.fecha ? `seca desde el ${fmt(x.secado.fecha)}` : '')
              : k === 'celo' ? (x.celo?.fecha ? `el ${fmt(x.celo.fecha)}` : '') : k === 'gineco' ? (x.gineco ? `${x.gineco.hallazgo}${x.gineco.caso ? ' · caso abierto' : ''}` : '')
                : k === 'enfermedad' ? (x.casos ?? []).filter((c) => c.trabajo === t.id).map((c) => `${c.enfermedad}${c.parte ? ` (${c.parte})` : ''}`).join(', ')
                  : k === 'curacion' ? (x.curaciones ?? []).filter((c) => c.trabajo === t.id).map((c) => `${c.parte}: ${c.producto}`).join(', ') : k === 'tropa' ? (x.tropa ?? '') : k === 'baja' ? (x.baja ?? '') : k === 'alta' ? (x.alta ? 'nuevo' : '') : k === 'asocebu' ? (x.asocebu ? 'revisado' : '') : '').filter(Boolean);
    // Día 0 (01/11/2026): sin calificación no está hecho (aunque tenga peso o CC); el refugo dice su motivo al lado
    if (t.datos.includes('calif') && x.calif && x.calif !== 'Buena' && x.calif !== 'Regular') {
      const m = (x.noTrab?.motivo || x.descarte?.motivo || '').trim();
      const r = x.calif === 'Preñada' ? 'Refugo: Preñada' : `${x.calif}${m ? ': ' + m : ''}`;
      return `Refugo: ${[r, ...v.filter((y) => y !== x.calif)].join(' · ')}`;
    }
    // 23/11/2026: REFUGO el día de la transferencia
    if (t.datos.includes('transferencia') && x.noTrab?.refugo && !x.calif) {
      const m = x.noTrab.motivo.replace(/^Refugo en la transferencia:?\s*/i, '').trim();
      return `Refugo${m ? ': ' + m : ''}`;
    }
    if (t.datos.includes('calif') && !x.calif) return `Pendiente${v.length ? ' · ' + v.join(' · ') + ' · Falta la calificación' : ''}`;
    return trabajadaEn(t, x) ? `Hecho: ${v.join(' · ') || '✓'}` : 'Pendiente';
  };
  /** Día 0 calificado Refugo, Preñada o Descarte: no es un ✓ de trabajada. */
  const refugadaEn = (t: TrabajoJornada, x: DatosPasada) => (t.datos.includes('calif') && !!x.calif && x.calif !== 'Buena' && x.calif !== 'Regular') || (t.datos.includes('transferencia') && !!x.noTrab?.refugo && !x.calif);
  const tareas = d ? [
    ...tsA.filter((t) => t.clase !== 'asistencia').map((t) => ({ k: t.id, label: nombreTrabajo(t), modulo: t.clase, hecha: hechoEnPasada(j, t, d) && !refugadaEn(t, d), refugada: refugadaEn(t, d), estado: estadoTrabajo(t, d), aislado: (d.extras ?? []).some((x) => x.id === t.id), check: soloCheck(t) || (t.clase === 'sanitario' && !t.datos.includes('enfermedad') && !t.datos.includes('curacion')) || (esAspiracion(t) && !!d.fueraDeLista) })),
    { k: 'asis', label: 'Asistencia', modulo: 'Jornada', hecha: true, refugada: false, estado: `Hecho: ${actual!.hora.slice(0, 5)}`, aislado: false, check: false },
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
        <span className={'nombre' + (protJ ? ' corto' : '')} title={j.nombre}>{protJ && campana ? campana.nombre : j.nombre}</span>
        {(protJ || esProtocolo) && j.estado === 'abierta' && <SelectorDiaManga datos={datos} jornada={j} recargar={recargar} irA={(id, t) => { setAvisoDia(t); if (id !== j.id) irAJornada?.(id); }} />}
        {(!protJ || j.estado !== 'abierta') && <span className="estado" style={j.estado === 'abierta' ? { background: '#D1F0DF', color: '#0F5132' } : { background: '#e8edf2', color: '#4a5868' }}>{j.estado === 'abierta' ? 'En curso' : 'Cerrada'}</span>}
        {!protJ && <span className="tropas-jornada">
          {j.alcance.lotes.length
            ? j.alcance.lotes.map((l) => <span key={l} className="tropa" style={{ '--c': colorTropa(l, lotesTodos) } as CSSProperties}>{l}</span>)
            : <span className="sub">{j.alcance.animales.length ? `${num(j.alcance.animales.length)} animales elegidos` : 'todos los activos'}</span>}
        </span>}
        <span className="pildora ok"><span className="n">{num(resumen.vinieron)}</span><span className="t">Vinieron</span></span>
        {/* 25/11/2026: vinieron y son de la lista de hoy (del protocolo), aunque todavía no se les cargó nada */}
        {resumen.enLista > 0 && (protJ || resumen.fueraDeLista > 0 || listaElegida(j) || j.alcance.lotes.length > 0) && (
          <span className="pildora ok de-lista" title={`Vinieron y son de ${protJ ? 'este día del protocolo' : 'la lista de esta jornada'}, aunque todavía no se les haya cargado nada: ${num(resumen.vinieronDeLista)} de ${num(resumen.enLista)}`}>
            <span className="n">{num(resumen.vinieronDeLista)}</span><span className="t">{protJ ? 'Del protocolo' : 'De la lista'}</span>
          </span>
        )}
        <span className={'pildora ' + (faltanN ? 'ambar' : 'ok')}><span className="n">{num(faltanN)}</span><span className="t">Faltan</span></span>
        <span className="pildora"><span className="n">{num(resumen.trabajadas)}</span><span className="t">Trab.</span></span>
        {/* 19/11/2026: despacho (venta o descarte): cuántos se dieron de baja en esta jornada (los que subieron al camión) */}
        {(act.baja || resumen.bajas.length > 0) && (() => {
          const kg = resumen.bajas.reduce((t, b) => t + (b.peso ?? 0), 0);
          const conPeso = resumen.bajas.filter((b) => b.peso !== null).length;
          const porTipo = [...resumen.bajas.reduce((m, b) => m.set(b.tipo, (m.get(b.tipo) ?? 0) + 1), new Map<string, number>())].map(([t, n]) => `${t}: ${num(n)}`).join(' · ');
          return (
            <span className="pildora rojo" title={`Dados de baja en esta jornada${porTipo ? ` · ${porTipo}` : ''}${conPeso ? ` · ${fmtN(kg)} kg (${num(conPeso)} pesados)` : ''}`}>
              <span className="n">{num(resumen.bajas.length)}</span><span className="t">{resumen.bajas.length === 1 ? 'Baja' : 'Bajas'}{conPeso ? ` · ${fmtN(kg)} kg` : ''}</span>
            </span>
          );
        })()}
        {resumen.noTrabajadas > 0 && <span className="pildora ambar"><span className="n">{num(resumen.noTrabajadas)}</span><span className="t">Sin trab.</span></span>}
        {act.calif && <span className="pildora ok"><span className="n">{num((resumen.porCalif.Buena ?? 0) + (resumen.porCalif.Regular ?? 0))}</span><span className="t">Entran</span></span>}
        {act.calif && <span className={'pildora ' + (resumen.refugadas ? 'rojo' : '')}><span className="n">{num(resumen.refugadas)}</span><span className="t">Refugo</span></span>}
        {act.calif && resumen.sinEntrarLista.length > 0 && <span className="pildora" title="Vinieron sin calificación (solo otros trabajos): no entran al protocolo y no son refugo"><span className="n">{num(resumen.sinEntrarLista.length)}</span><span className="t">Sin calif.</span></span>}
        {act.peso && resumen.promedio !== null && <span className="pildora azul"><span className="n">{fmtN(resumen.promedio)}</span><span className="t">kg prom.</span></span>}
        {act.leche && <span className="pildora azul"><span className="n">{fmtN(resumen.leche.litros)}</span><span className="t">L · {num(resumen.leche.enProduccion)} vacas</span></span>}
        {resumen.fueraDeLista > 0 && <span className="pildora rojo"><span className="n">{num(resumen.fueraDeLista)}</span><span className="t">{protJ ? "No son de hoy" : "Otra tropa"}</span></span>}
        <span className="progreso">
          <span className="pista"><span style={{ width: `${pct}%` }} /></span>
          <span style={{ fontSize: 13, fontWeight: 700 }}>{pct} %</span>
        </span>
        <button className="boton mini" onClick={() => setCajon({ tab: 'faltan', lote: 'Todos' })}>Faltan</button>
        <button className="boton mini" onClick={() => setCajon({ tab: 'pasaron', lote: 'Todos' })}>Pasaron</button>
        <button className="boton mini" onClick={irAvance}>Avance</button>
        <button className={'boton mini sonido' + (sonido ? ' on' : '')} onClick={cambiarSonido} title={sonido ? 'Sonido al leer: prendido (toca para apagarlo)' : 'Sonido al leer: apagado (toca para prenderlo)'} aria-pressed={sonido}>{sonido ? '🔊' : '🔇'}</button>
        {j.estado === 'abierta'
          ? <button className="boton mini verde" onClick={cerrarJornada}>Terminar</button>
          : <button className="boton mini azul" onClick={reabrirJornada}>Volver a abrir</button>}
      </section>

      <section className="fila-lectura">
        <div className="caja-lectura">
          <label htmlFor="lectura-manga">Escanea o introduce el método de identificación disponible</label>
          <div className="entrada">
            <input
              id="lectura-manga" ref={scanRef} value={scan} autoComplete="off" spellCheck={false}
              onChange={(e) => setScan(e.currentTarget.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); escanear(scan); } else if (e.key === 'Escape') { setVarios(null); setScan(''); } }}
            />
            <button className="buscar" onClick={() => escanear(scan)}>Buscar</button>
          </div>
        </div>
        <div className={'banda-aviso ' + banda.n + (llegada ? ` llega-${llegada % 2}` : '')} aria-live="polite">
          <Ico n={banda.n} />
          <div style={{ display: 'flex', flexDirection: 'column', gap: 0, minWidth: 0 }}>
            <div className="t">{banda.t}</div>
            {banda.d && <div className="d">{banda.d}</div>}
          </div>
        </div>
      </section>
      {avisoDia && <div className="aviso ok" onClick={() => setAvisoDia('')}><span>{avisoDia} Lo que se registre va a ese día del protocolo.</span></div>}
      {esProtocolo && historialSinGrupos(datos.eventos) && (
        <div className="aviso atencion"><strong>Los toros asignados del Excel todavía no están leídos.</strong><span>Ve a REPRODUCCIÓN y toca «Volver a pasar el historial» (tu historial se pasó con una versión anterior). Lo de la manga no se toca.</span></div>
      )}
      {errorGuardar && <div className="aviso error" onClick={() => setErrorGuardar('')}><strong>{errorGuardar}</strong><span>La pantalla sigue; vuelve a leer el animal para reintentar.</span></div>}

      <div className="manga">
        <section className={'ficha-manga' + (llegada ? ` llega-${llegada % 2}` : '')}>
          {!actual && !varios && !noEnc && <div style={{ padding: '40px 12px', textAlign: 'center', fontSize: 20, color: 'var(--texto-2)' }}>Escanea un animal para ver su ficha.</div>}
          {noEnc && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <span className="etiqueta-seccion">Número leído</span>
              <span className="chip-grande"><span className="fin">{noEnc}</span></span>
              <span style={{ fontSize: 18 }}>No hay ningún animal con este número. {altaT ? 'Esta jornada da de alta animales: completa sus datos.' : 'Revisa la lectura o da de alta el animal en ANIMALES.'}</span>
              {altaT && <AltaManga key={noEnc} leido={noEnc} trabajo={altaT} fecha={j.fecha} lotes={[...(j.alcance.lotes ?? []), ...tropasManga, ...lotesTodos]} crear={darDeAlta} cancelar={() => { setNoEnc(''); enfocarScan(); }} />}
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
          {actual && animal && d && (() => {
            const aso = estadoAsocebu(animal, datos.asocebu, asoRevisado.get(animal.id));
            const repro = reproPor.get(animal.id) ?? [];
            const madreId = familia.madreId.get(animal.id);
            return (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'flex-start', justifyContent: 'space-between', gap: 8 }}>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6, minWidth: 0 }}>
                    <span className="etiqueta-seccion">{animal.eid ? 'Chip' : animal.eid4 ? 'Arete del chip perdido' : animal.ternero ? 'N.º de ternero' : animal.lomo ? 'Lomo' : 'Identificación'}</span>
                    <span className="chip-grande"><span className="pre">{partesChip(animal)[0]}</span><span className="fin">{partesChip(animal)[1]}</span></span>
                    <div className="ids-chips separados">
                      {animal.lomo && <span><b>Lomo</b><i>{animal.lomo}</i></span>}
                      {animal.ternero && animal.eid && <span><b>Ternero</b><i>{animal.ternero}</i></span>}
                      {animal.la && <span className="reg reg-la"><b>L.A.</b><i>{animal.la}</i></span>}
                      {animal.rgd && <span className="reg reg-rgd"><b>RGD</b><i>{animal.rgd}</i></span>}
                      {animal.rgn && animal.rgn !== animal.rgd && <span className="reg reg-rgn"><b>RGN</b><i>{animal.rgn}</i></span>}
                      {animal.areteA && <span className="reg reg-arete"><b>Arete ASOCEBÚ</b><i>{animal.areteA}</i></span>}
                    </div>
                    {(aso.rgn || aso.rgd || aso.la) && (
                      <div className="estado-asocebu" title="Estado en ASOCEBÚ por etapa">
                        <span className="k">ASOCEBÚ</span>
                        {aso.rgn && <span className={'e ' + aso.rgn.toLowerCase().replace(/\s/g, '-')}>RGN: {aso.rgn}</span>}
                        {aso.rgd && <span className={'e ' + aso.rgd.toLowerCase().replace(/\s/g, '-')}>RGD: {aso.rgd}</span>}
                        {aso.la && <span className={'e ' + aso.la.toLowerCase().replace(/\s/g, '-')}>L.A.: {aso.la}</span>}
                      </div>
                    )}
                    <span style={{ fontSize: 14, color: 'var(--texto-2)' }}>
                      {[animal.raza + (animal.grado ? ` ${animal.grado}` : ''), animal.sexo || 'Sexo sin dato', carimboDe(animal) ? `Carimbo ${carimboDe(animal)}` : 'Sin carimbo', animal.nacimiento ? `Nació el ${fmt(animal.nacimiento)}` : 'Sin fecha de nacimiento'].join(' · ')}
                    </span>
                  </div>
                  <div className="acciones-ficha">
                    <button className="boton chico verde" onClick={() => setFichaAbierta(true)}>Ver ficha completa</button>
                    <button type="button" className={'boton chico descarte-btn' + (d.descarte ? ' on' : '')} title="Marcar como candidata a descarte (con el motivo)" onClick={() => setDescForm(d.descarte?.motivo ?? '')}>{d.descarte ? '✓ Candidata a descarte' : 'Marcar candidata a descarte'}</button>
                    <BotonAlertaManga animalId={animal.id} pasadaId={actual.id} jornada={j.nombre} fecha={j.fecha} equipo={equipo} />
                    <BotonNotaPermanente datos={datos} animalId={animal.id} recargar={() => (recargarRapido ? recargarRapido() : recargar())} donde={`Manga · ${j.nombre}`} />
                  </div>
                </div>
                <AvisosAlertaManga animalId={animal.id} pasadaId={actual.id} jornada={j.nombre} />
                {/* 27/11/2026: notas permanentes del animal (se ven cada vez que se lee, hasta que se quitan) */}
                <NotasAnimal datos={datos} animalId={animal.id} recargar={() => (recargarRapido ? recargarRapido() : recargar())} donde={`Manga · ${j.nombre}`} grande soloLista />
                <div className="losetas">
                  <span className={'loseta' + (d.fueraDeLista ? ' alerta' : '')} style={{ '--c': colorTropa(animal.lote, lotesTodos) } as CSSProperties}>
                    <span className="k">Tropa{d.fueraDeLista ? ' · ¡no es de esta jornada!' : ''}</span><span className="v">{animal.lote || 'sin tropa'}</span>
                  </span>
                  <span className="loseta" style={{ '--c': COLOR_CATEGORIA[animal.categoria] ?? '#64748B' } as CSSProperties}><span className="k">Categoría</span><span className="v">{animal.categoria}</span></span>
                  <span className="loseta" style={{ '--c': COLOR_FUNCION[animal.funciones[0]] ?? '#64748B' } as CSSProperties}>
                    <span className="k">Funciones</span>
                    <span className="v">{animal.funciones.length ? animal.funciones.map((f) => <span key={f} className="fun" style={{ '--c': COLOR_FUNCION[f] ?? '#64748B' } as CSSProperties}>{f}</span>) : 'sin función'}</span>
                  </span>
                  {/* 27/11/2026: potencial maternal (ubre), el más nuevo (el de hoy si se calificó en esta pasada) */}
                  {(() => {
                    const u = d.ubre?.calif ? { texto: d.ubre.calif, fecha: j.fecha } : (trabajosPor.get(animal.id) ?? []).filter((e) => e.tipo === 'potencialMaternal' && e.texto).sort((x, y) => (x.fecha ?? '').localeCompare(y.fecha ?? '')).pop();
                    return u ? <span className="loseta" style={{ '--c': u.texto === 'Buena' ? '#1E7A4C' : u.texto === 'Mala' ? '#B3261E' : '#1C5D7A' } as CSSProperties}><span className="k">Potencial maternal{u.fecha ? ` · ${fmt(u.fecha)}` : ''}</span><span className="v">{u.texto}</span></span> : null;
                  })()}
                  {/* v0.9.21: estado productivo de las vacas de ordeño (la función no cambia aunque esté seca) */}
                  {infoA?.productivo && (
                    <span className={'loseta productivo ' + (infoA.productivo.estado === 'Seca' ? 'seca' : infoA.productivo.estado === 'En producción' ? 'prod' : 'sin')}>
                      <span className="k">Estado productivo{infoA.productivo.desde ? ` · Desde el ${fmt(infoA.productivo.desde)}` : ''}</span>
                      <span className="v">{infoA.productivo.estado}</span>
                    </span>
                  )}
                  {animal.estadoRepro && <span className="loseta" style={{ '--c': colorRepro(animal.estadoRepro) } as CSSProperties}><span className="k">Reproductivo{detallePendiente(animal, hoy) ? ` · ${detallePendiente(animal, hoy)}` : ''}</span><span className="v">{animal.estadoRepro === ESTADO_PENDIENTE ? 'PENDIENTE DE CONFIRMACIÓN' : animal.estadoRepro}</span></span>}
                  {/* 25/11/2026: el protocolo activo en que sigue (en rojo si no es el de esta jornada) */}
                  {(activosDe(datos).get(animal.id) ?? []).map((x) => {
                    const otro = x.campanaId !== j.campanaId;
                    const cuando = x.proximo ? `${x.proximo.etapa.replace(x.grupo ? ` · ${x.grupo}` : '', '').replace(/\s*\(D[ií]a \d+\)$/, '')} ${x.proximo.fecha === hoy ? 'hoy' : x.proximo.fecha === sumarDias(hoy, 1) ? `mañana (${fmt(x.proximo.fecha)})` : `el ${fmt(x.proximo.fecha)}`}` : '';
                    return (
                      <span key={x.campanaId} className={'loseta protocolo-activo' + (otro && (protJ || d.fueraDeLista) ? ' alerta' : '')} style={{ '--c': x.tipo === 'FIV' ? '#7C3AED' : '#0E7490' } as CSSProperties} title={textoProtocoloActivo(x, hoy)}>
                        <span className="k">{otro && (protJ || d.fueraDeLista) ? '¡Es de otro protocolo!' : 'Protocolo activo'}{x.grupo ? ` · ${x.grupo}` : ''}{cuando ? ` · ${cuando}` : ''}</span>
                        <span className="v">{x.nombre}</span>
                      </span>
                    );
                  })}
                  {campana && destinos.get(animal.id) && <span className="loseta destino" style={{ '--c': colorTropa(destinos.get(animal.id)!, [...lotesTodos, ...campana.tropas]) } as CSSProperties}><span className="k">Va a la tropa</span><span className="v">{destinos.get(animal.id)}</span></span>}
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
                {(() => { const t = terneroAlPie(animal, familia, porId); return t ? <AvisoTerneroAlPie t={t} pasoHoy={pasaronHoy.get(t.id)} destino={pasadaHoyDe.get(t.id)?.datos.tropa || (campana ? destinos.get(t.id) : undefined)} /> : null; })()}
                {(() => { const m = madreDelTernero(animal); return m ? <AvisoMadreDelTernero madre={m.madre} hora={m.hora} destino={m.destino} divide={tropasManga.length > 0} /> : null; })()}
                <VerExtras animal={animal} ver={j.actividades.ver} trabajos={elegibles} />
                <BloqueGestacion a={animal} eventos={repro} trabajos={trabajosPor.get(animal.id) ?? []} hoy={j.fecha} diagHoy={d.diag ?? null} />
                {esProtocolo && (() => {
                  // 25/11/2026: la vaca de otro protocolo activo ve la línea de ese protocolo (no la de esta jornada)
                  const otro = otrosProtocolos(datos, animal.id, j.campanaId)[0];
                  const c2 = otro && !(activosDe(datos).get(animal.id) ?? []).some((x) => x.campanaId === j.campanaId) ? datos.campanas.find((c) => c.id === otro.campanaId) : null;
                  const pc = c2 ?? campana;
                  return <LineaProtocolo eventos={repro} hoy={j.fecha} prefiere={c2?.plan?.protocolo?.programa} plan={pc?.plan?.protocolo ? { programa: pc.plan.protocolo.programa, dias: pc.plan.dias } : null} />;
                })()}
                <div className="botones-historial">
                  {TABS_HISTORIAL.map((t) => <button key={t.k} onClick={() => setHistorial(t.k)}>{t.t} <span className="ed">ver y editar</span></button>)}
                </div>
                <BloqueCria a={animal} familia={familia} porId={porId} pasaronHoy={pasaronHoy} lotesDestino={campana ? destinos : undefined} partos={datos.partos} infertil={infertilidadDe(datos).get(animal.id) ?? null} />
                <LineaAspiracion eventos={repro} manga={(trabajosPor.get(animal.id) ?? []).filter((e) => e.fecha && e.fecha < j.fecha)} />
                <LineaGenealogia a={animal} familia={familia} porId={porId} eventosMadre={madreId ? reproPor.get(madreId) ?? [] : []} />
              </div>
            );
          })()}
        </section>

        <section className="trabajo-hoy">
          <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
            <div className="fila" style={{ justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
              <h2 style={{ fontSize: 16 }}>Trabajo de hoy</h2>
              {actual && animal && (
                <span className="fila" style={{ gap: 6 }}>
                  {<button type="button" className="boton chico aislado-btn" title="Para este animal, aunque no sea de la jornada. No suma en «trabajadas»: se detalla aparte en el Avance." onClick={() => setAislado(aislado ? null : 'nuevo')}>+ Trabajo aislado</button>}
                </span>
              )}
            </div>
            <span style={{ fontSize: 13, color: 'var(--texto-2)' }}>
              {!actual ? 'Lee un animal para empezar.' : noTrabajada ? (d!.noTrab!.escapo ? 'Se escapó de la manga: si vuelve a pasar hoy, léela de nuevo y se trabaja.' : `No se trabajó («${d!.noTrab!.motivo}»). Queda la asistencia. Si hace falta, «+ Trabajo aislado» (no suma en trabajadas).`) : `${num(tareas.filter((t) => t.hecha).length)} de ${num(tareas.length)} tareas hechas.`}
            </span>
          </div>
          {/* v0.9.15: el día del protocolo, lo que se hace (fijo) y los trabajos extra de ese día */}
          {protJ && <PasoProtocolo datos={datos} jornada={j} recargar={recargar} />}
          {avisoGuardado && (
            <div className="aviso-guardado" role="status" key={avisoGuardado.texto}>
              <svg width="22" height="22" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden="true"><path d="M4 10.5l4 4L16 6" /></svg>
              <span><b>Guardado en {avisoGuardado.modulo}</b><i>{avisoGuardado.texto}</i></span>
            </div>
          )}
          {actual && d && aislado && (
            <AgregarAislado productos={datos.productos} inicial={aislado === 'nuevo' ? null : aislado} agregar={agregarAislado} porAnimal fecha={j.fecha} nuevoProducto={nuevoProductoManga} cerrar={() => { setAislado(null); enfocarScan(); }}
              casosAbiertos={[...(infoA?.casos ?? []).filter(casoAbierto).map((c) => ({ id: c.id, texto: textoCaso(c, fmt) })), ...(d.casos ?? []).map((c) => ({ id: c.id, texto: `${c.enfermedad}${c.parte ? ` (${c.parte})` : ''} · Hoy` })), ...(d.gineco?.caso ? [{ id: d.gineco.caso, texto: `${d.gineco.hallazgo} · Hoy` }] : [])].filter((x, i, l) => l.findIndex((y) => y.id === x.id) === i)} />
          )}
          {/* 19/11/2026: el animal no se trabajó en la jornada, pero se le hizo un trabajo aislado (no suma en trabajadas) */}
          {actual && d && noTrabajada && !!d.extras?.length && (
            <div className="tareas compactas">
              {d.extras.map((t) => (
                <div key={t.id} className="tarea hecha aislada">
                  <span className="ico">✓</span>
                  <span className="label">{nombreTrabajo(t)}<span className="marca-aislado">aislado</span></span>
                  <span className="estado">{detalleAislado(t, d)}</span>
                  <button type="button" className="quitar-aislado" aria-label={`Quitar ${nombreTrabajo(t)}`} title="Quitar este trabajo aislado" onClick={() => quitarAislado(t.id)}>×</button>
                </div>
              ))}
            </div>
          )}
          {actual && d && !noTrabajada && (
            <>
              <div className="tareas compactas">
                {tareas.map((t, i) => (
                  <div key={t.k} className={'tarea' + (t.hecha ? ' hecha' : '') + (t.refugada ? ' refugada' : '') + (t.aislado ? ' aislada' : '') + (t.check ? ' toca' : '')}
                    title={t.check ? (t.hecha ? 'Toca si no se trabajó' : 'Toca si se trabajó') : mayusculaInicial(t.modulo)}
                    role={t.check ? 'button' : undefined} tabIndex={t.check ? 0 : undefined} aria-pressed={t.check ? t.hecha : undefined}
                    onClick={t.check ? () => { const h = new Set(d.hechos ?? []); if (h.has(t.k)) h.delete(t.k); else h.add(t.k); cambiar(actual, { hechos: [...h], hechosAMano: true }); } : undefined}>
                    <span className="ico">{t.refugada ? '✕' : t.hecha ? '✓' : i + 1}</span>
                    <span className="label">{t.label}{t.aislado ? <span className="marca-aislado">aislado</span> : null}</span>
                    <span className="estado">{t.estado.replace(/^Hecho: /, '').replace(/^Pendiente · /, '').replace(/^Refugo: /, '')}</span>
                    {t.aislado && <button type="button" className="quitar-aislado" aria-label={`Quitar ${t.label}`} title="Quitar este trabajo aislado" onClick={() => quitarAislado(t.k)}>×</button>}
                  </div>
                ))}
              </div>
              {/* v0.9.14: el toro asignado va a la derecha, con lo que se carga (pedido del 27/10/2026) */}
              {animal && <LineaToroAsignado animal={animal} asignado={toroDe(animal.id)} opciones={opcionesToro} fecha={j.fecha} jornada={j.nombre} datos={datos} recargar={recargarRapido ? () => recargarRapido() : recargar}
                mostrar={!actA.servicio && !actA.calif && !actA.transferencia && (esProtocolo || !!toroDe(animal.id))} enUso={d.servicio?.toro || d.toro || ''} />}
              {actA.calif && (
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
                  <label className="toro-asignado">Toro o semen asignado
                    <input
                      list="toros-manga" value={toroTxt} aria-label="Toro asignado" placeholder="Escribe o elige del catálogo"
                      onChange={(e) => setToroTxt(e.currentTarget.value)} onBlur={commitToro}
                      onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); commitToro(); enfocarSiguiente('calif'); } }}
                    />
                    <datalist id="toros-manga">{opcionesToro.map((t) => <option key={t} value={nombreToroLimpio(t)} label={t} />)}</datalist>
                  </label>
                  <label className="toro-asignado semen">Tipo de semen
                    <select value={d.semen ?? (toroTxt.trim() ? toroDe(actual!.animalId)?.semen ?? '' : '')} aria-label="Tipo de semen" onChange={(e) => cambiarSemen(e.currentTarget.value as '' | 'Convencional' | 'Sexado')}>
                      <option value="">Sin anotar</option>
                      {TIPOS_SEMEN.map((s) => <option key={s} value={s}>{s}</option>)}
                    </select>
                  </label>
                </div>
              )}
              {motivoForm && (
                <div className="form-notrab">
                  <span className="titulo">{motivoForm.tipo === 'noServir' && motivoForm.que === 'transferida' ? 'Motivo del refugo (no es obligatorio)' : motivoForm.tipo === 'noServir' ? `¿Por qué no fue ${motivoForm.que ?? 'inseminada'}?` : motivoForm.tipo === 'Refugo' ? 'Motivo del refugo' : motivoForm.tipo === 'Descarte' ? 'Motivo del descarte' : 'Motivo para no trabajarla'}</span>
                  {/* el motivo del descarte se escribe a mano (decisión del 25/10/2026); refugo y no trabajar traen atajos */}
                  {motivoForm.tipo !== 'Descarte' && (
                    <div className="chips-motivo">
                      {(motivoForm.tipo === 'Refugo' ? MOTIVOS_REFUGO : motivoForm.tipo === 'noServir' ? MOTIVOS_NO_SERVIR : MOTIVOS_NO_TRABAJAR).map((m) => (
                        <button key={m} className={motivoForm.motivo === m ? 'on' : ''} onClick={() => setMotivoForm({ ...motivoForm, motivo: m })}>{m}</button>
                      ))}
                    </div>
                  )}
                  <input
                    type="text" value={motivoForm.motivo} autoFocus={motivoForm.tipo === 'Descarte'} placeholder={motivoForm.tipo === 'Descarte' ? 'Escribe por qué se descarta' : 'Escribe el motivo o toca uno de arriba'} aria-label="Motivo"
                    onChange={(e) => setMotivoForm({ ...motivoForm, motivo: e.currentTarget.value })}
                    onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); confirmarMotivo(); } }}
                  />
                  <div className="acciones">
                    <button className="principal" onClick={confirmarMotivo}>{motivoForm.tipo === 'noServir' && motivoForm.que === 'transferida' ? 'Refugar' : motivoForm.tipo === 'noServir' ? `No ${motivoForm.que ?? 'inseminada'}` : motivoForm.tipo === 'Refugo' ? 'Refugar' : motivoForm.tipo === 'Descarte' ? 'Descartar' : 'No trabajar'}</button>
                    <button className="boton" onClick={() => { setMotivoForm(null); setCampoAviso(''); enfocarScan(); }}>Cancelar</button>
                  </div>
                </div>
              )}
              {animal && (
                <TrabajosManga
                  key={actual.id} ts={tsA} d={d} animal={animal} fechaJornada={j.fecha} asignado={toroDe(animal.id)} donantes={donantesTe}
                  noServir={(que) => { setMotivoForm({ tipo: 'noServir', motivo: '', que }); setCampoAviso(''); }}
                  sinFechaServicio={!prenezDe(animal, (reproPor.get(animal.id) ?? []).filter((e) => !(trabajosPor.get(animal.id) ?? []).some((x) => x.pasadaId === actual.id && e.id === 'manga-' + x.id)), (trabajosPor.get(animal.id) ?? []).filter((e) => e.pasadaId !== actual.id), j.fecha)} tropas={tropasManga} lotesTodos={lotesTodos} opcionesToro={opcionesToro} enfocarScan={enfocarScan} tecnicos={tecnicos}
                  recomendada={(() => { const rec = dividir?.rangos?.length && d.peso !== null ? tropaPorPeso(dividir.rangos, d.peso) : null; const r = rec ? dividir!.rangos!.find((x) => x.tropa === rec) : null; return rec && r ? { tropa: rec, por: `${fmtN(d.peso)} kg: ${txtRango(r)}` } : null; })()}
                  darDeBaja={() => editarAnimal?.(animal.id, ts.find((t) => t.clase === 'baja')?.sub === 'venta' ? 'venta' : 'baja')}
                  cambiar={(c) => {
                    cambiar(actual, c);
                    if (c.tropa !== undefined && campana && miembrosCampana.some((m) => m.animalId === actual.animalId)) cambiarDestino(c.tropa);
                  }}
                />
              )}
              {/* 01/12/2026: raza esperada del ternero del servicio o el embrión de hoy (y lo que falta para saberla) */}
              {animal && actual && (tsA.some((t) => t.datos.includes('servicio' as never)) || tsA.some((t) => t.datos.includes('transferencia' as never))) && (() => {
                const te = d.transferencia ? { donante: (d.transferencia.donante ?? partesEmbrion(d.transferencia.embrion).donante) || '', toro: (d.transferencia.toro ?? partesEmbrion(d.transferencia.embrion).toro) || '' } : null;
                const toro = te ? te.toro : (d.servicio?.toro || (d.noTrab ? '' : toroDe(animal.id)?.toro) || '');
                return <RazaEsperadaManga key={actual.id} datos={datos} animal={animal} toro={toro} transferencia={te ? { donante: te.donante, razaDonante: d.transferencia?.razaDonante } : null}
                  cambiarRazaDonante={(r) => d.transferencia && cambiar(actual, { transferencia: { ...d.transferencia, razaDonante: r } })} recargar={recargar} />;
              })()}
              {actA.asocebu && animal && actual && <MangaAsocebu animal={animal} datos={datos} origen={`Manga · ${j.nombre}`} alRevisar={() => cambiar(actual, { asocebu: { revisado: true } })} />}
              {actA.opu && (
                <div className="campos-manga">
                  <label>Ovocitos totales
                    <input value={opuTxt.a} inputMode="numeric" aria-label="Ovocitos totales" placeholder="aspirados" onChange={(e) => setOpuTxt({ ...opuTxt, a: e.currentTarget.value })} onBlur={() => commitOpu('a')} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); commitOpu('a'); (e.currentTarget.parentElement?.nextElementSibling?.querySelector('input') as HTMLInputElement | null)?.select(); } }} />
                  </label>
                  <label>Ovocitos viables
                    <input value={opuTxt.v} inputMode="numeric" aria-label="Ovocitos viables" placeholder="viables" onChange={(e) => setOpuTxt({ ...opuTxt, v: e.currentTarget.value })} onBlur={() => commitOpu('v')} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); commitOpu('v'); enfocarScan(); } }} />
                  </label>
                  {actual && <CampoTecnico key={actual.id} rotulo="Quién aspiró" valor={actual.datos.tecnico ?? ''} opciones={tecnicos} cambiar={(t) => cambiar(actual, { tecnico: t })} enfocarScan={enfocarScan} />}
                  <span className="suave" style={{ flexBasis: '100%', fontSize: 12 }}>Opcional: los ovocitos se pueden anotar después, con los resultados del laboratorio, en REPRODUCCIÓN › Aspiraciones.</span>
                </div>
              )}
              {actA.leche && (
                <div className="campos-manga">
                  {/* v0.9 PRODUCCIÓN LECHERA: días en leche de la vaca (componente de leche/MangaLeche.tsx) */}
                  {animal && <DiasEnLeche animal={animal} datos={datos} fecha={j.fecha} />}
                  <div className="ancho leche-tres">
                  <label>Mañana (L)
                    <input ref={amRef} value={amTxt} inputMode="decimal" aria-label="Leche mañana" placeholder="Litros" disabled={!!d.leche?.seca}
                      onChange={(e) => setAmTxt(e.currentTarget.value)} onBlur={() => commitLeche('am', false)}
                      onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); commitLeche('am', true); } else if (e.key === 'Escape') enfocarScan(); }} />
                    <span className="ant">{textoAnterior(lecheAnt, 'am')}</span>
                  </label>
                  <label>Tarde (L)
                    <input ref={pmRef} value={pmTxt} inputMode="decimal" aria-label="Leche tarde" placeholder="Litros" disabled={!!d.leche?.seca}
                      onChange={(e) => setPmTxt(e.currentTarget.value)} onBlur={() => commitLeche('pm', false)}
                      onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); commitLeche('pm', true); } else if (e.key === 'Escape') enfocarScan(); }} />
                    <span className="ant">{textoAnterior(lecheAnt, 'pm')}</span>
                  </label>
                  <div className="total-dia" aria-label="Total del día">
                    <span className="k">Total del día</span>
                    <span className="v">{d.leche?.seca && !sumaLeche ? 'Seca' : sumaLeche ? `${fmtN(sumaLeche.total)} L` : '—'}</span>
                    <span className="ant">{sumaLeche?.falta ? `falta la ${sumaLeche.falta} · ` : ''}{textoAnterior(lecheAnt, 'total')}</span>
                  </div>
                  </div>
                  <div className="ancho fila" style={{ gap: 8, alignItems: 'center' }}>
                    <button type="button" className={'boton chico' + (d.leche?.seca ? ' primario' : '')} onClick={marcarSeca}>{d.leche?.seca ? 'Seca ✓ (toca para quitar)' : 'Está seca'}</button>
                    {d.leche?.seca && (d.leche.am !== null || d.leche.pm !== null) && <span className="suave">Secada hoy con {fmtN(Math.round(((d.leche.am ?? 0) + (d.leche.pm ?? 0)) * 10) / 10)} L</span>}
                  </div>
                  {/* pedido del 01/11/2026: «SECAR A ESTA VACA» con su motivo; la fecha es la de hoy */}
                  <div className="ancho secar-vaca">
                    {d.secado ? (
                      <span className="secada">Secada el {fmt(d.secado.fecha)}{d.secado.nota ? ` · ${d.secado.nota}` : ''} <button type="button" className="boton chico" onClick={deshacerSecar}>Deshacer</button></span>
                    ) : secarEn === actual.id ? (
                      <span className="fila" style={{ gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
                        <input autoFocus list="motivos-secado-manga" value={secarMotivo} placeholder="Motivo (ej. 60 días antes del parto)" aria-label="Motivo del secado"
                          onChange={(e) => setSecarMotivo(e.currentTarget.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); confirmarSecar(); } else if (e.key === 'Escape') { setSecarEn(null); enfocarScan(); } }} />
                        <datalist id="motivos-secado-manga">{MOTIVOS_SECADO.map((x) => <option key={x} value={x} />)}</datalist>
                        <button type="button" className="boton chico primario" onClick={confirmarSecar}>Secar hoy ({fmt(j.fecha)})</button>
                        <button type="button" className="boton chico" onClick={() => { setSecarEn(null); enfocarScan(); }}>Cancelar</button>
                      </span>
                    ) : (
                      <button type="button" className="boton chico boton-secar" onClick={() => { setSecarEn(actual.id); setSecarMotivo(''); }}>SECAR A ESTA VACA</button>
                    )}
                  </div>
                  {/* v0.9.4: control anterior (o nuevo ingreso) y avisos para secar */}
                  {animal && !lecheAnt.ant && <AnteriorLeche animal={animal} datos={datos} fecha={j.fecha} am={d.leche?.am ?? null} pm={d.leche?.pm ?? null} />}
                  {animal && <AvisoSecar animal={animal} datos={datos} fecha={j.fecha} am={d.leche?.am ?? null} pm={d.leche?.pm ?? null} seca={!!d.leche?.seca} preguntar={preguntaSecar === actual.id} secar={secarHoy} seguir={() => { setNoSecar(new Set(noSecar).add(actual.id)); setPreguntaSecar(null); enfocarScan(); }} />}
                </div>
              )}
              {(actA.peso || actA.cc) && (
                <div className="campos-manga">
                  {actA.peso && (
                    <label>Peso (kg)
                      <input
                        ref={pesoRef} value={pesoTxt} inputMode="decimal" aria-label="Peso (kg)" placeholder="Escribe el peso" className={pesoPend ? 'invalido' : ''}
                        onChange={(e) => setPesoTxt(e.currentTarget.value)} onBlur={() => commitPeso(false)}
                        onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); if (pesoPend && leerNumero(pesoTxt, RANGO_PESO).ok) confirmarPeso(); else commitPeso(true); } else if (e.key === 'Escape') enfocarScan(); }}
                      />
                      <span className="ant">{pesoAnt ? `Anterior: ${fmtN(pesoAnt.ultimo.valor)} kg el ${fmt(pesoAnt.ultimo.fecha)}${pesoAnt.anterior ? ` · ${gananciaTxt(pesoAnt.ganancia)}` : ''}` : 'Sin peso anterior'}</span>
                    </label>
                  )}
                  {actA.cc && (
                    <label>Condición corporal (1 a 5)
                      <input
                        ref={ccRef} value={ccTxt} inputMode="decimal" aria-label="Condición corporal" placeholder="Por ejemplo 3,2"
                        onChange={(e) => setCcTxt(e.currentTarget.value)} onBlur={() => commitCC(false)}
                        onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); commitCC(true); } else if (e.key === 'Escape') enfocarScan(); }}
                      />
                      <span className="ant">{ccAnt ? `Anterior: ${fmtN(ccAnt.valor)} el ${fmt(ccAnt.fecha)}` : 'Sin condición anterior'}</span>
                    </label>
                  )}
                  <label className="ancho">{actA.calif ? 'Nota de la calificación (se verá el día de la inseminación)' : 'Nota'}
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
          {actual && d && esProtocolo && (
            <label className="obs-protocolo">Observaciones · {diaObs || 'Día del protocolo'}
              <input
                className="texto" value={obsTxt} aria-label="Observaciones de este día del protocolo" placeholder="Por ejemplo: PERDIÓ IMPLANTE"
                onChange={(e) => setObsTxt(e.currentTarget.value)} onBlur={commitObs}
                onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); commitObs(); enfocarScan(); } else if (e.key === 'Escape') enfocarScan(); }}
              />
            </label>
          )}
          {actual && d && noTrabajada && (
            <div className="caja-pasada ambar">
              <span className="t">{d.noTrab!.escapo ? 'Se escapó de la manga' : `No se trabajó: ${d.noTrab!.motivo}`}</span>
              <span className="l">{d.noTrab!.escapo ? 'Queda la asistencia. Si vuelve a pasar hoy, léela de nuevo y se trabaja.' : /^No (inseminada|transferida)/.test(d.noTrab!.motivo) ? 'Queda solo la asistencia. Si fue un error, toca «Sí se trabajó: deshacer».' : 'Queda la asistencia. Para trabajarla igual, toca «Trabajar de todos modos».'}</span>
              <div><button className="boton chico" onClick={() => { const t = actA.servicio ? toroDe(actual.animalId)?.toro : ''; cambiar(actual, { noTrab: null, hechosAMano: true, ...(actual.datos.hechos?.length ? {} : { hechos: hechosAlPasar(tsA) }), ...(t ? { servicio: { toro: t } } : {}) }); enfocarSiguiente('scan'); }}>{/^No (inseminada|transferida)/.test(d!.noTrab!.motivo) ? 'Sí se trabajó: deshacer' : 'Trabajar de todos modos'}</button></div>
            </div>
          )}
          {actual && d && descForm !== null && (
            <div className="form-notrab descarte-manual">
              <span className="titulo">Candidata a descarte: ¿por qué?</span>
              <div className="chips-motivo">
                {MOTIVOS_DESCARTE.map((m) => <button key={m} type="button" className={descForm === m ? 'on' : ''} onClick={() => setDescForm(m)}>{m}</button>)}
              </div>
              <input type="text" value={descForm} autoFocus placeholder="Escribe el motivo o toca uno de arriba" aria-label="Motivo del descarte"
                onChange={(e) => setDescForm(e.currentTarget.value)}
                onKeyDown={(e) => { if (e.key === 'Enter' && descForm.trim()) { e.preventDefault(); cambiar(actual, { descarte: { motivo: descForm.trim() } }); setDescForm(null); enfocarScan(); } }} />
              <div className="acciones">
                <button className="principal" disabled={!descForm.trim()} onClick={() => { cambiar(actual, { descarte: { motivo: descForm.trim() } }); setDescForm(null); enfocarScan(); }}>Marcar como candidata a descarte</button>
                <button className="boton" onClick={() => { setDescForm(null); enfocarScan(); }}>Cancelar</button>
              </div>
              <span className="suave">Pasa a CANDIDATAS A DESCARTE con este motivo y se avisa cada vez que vuelva a la manga.</span>
            </div>
          )}
          {actual && d?.descarte && descForm === null && (
            <div className="caja-pasada rojo"><span className="t">Marcada hoy como candidata a descarte</span><span className="l">Motivo: {d.descarte.motivo}</span></div>
          )}
          {actual && d && (
            <div className="pie-trabajo">
              <span className={'guardado' + (guardando ? ' pendiente' : '')}>
                {guardando ? 'Guardando…' : <><svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden="true"><path d="M4 10.5l4 4L16 6" /></svg> GUARDADO</>}
              </span>
              <select className="otras-acciones" aria-label="Otras acciones" value="" onChange={(e) => otraAccion(e.currentTarget.value)}>
                <option value="">Otras acciones…</option>
                {!noTrabajada && <option value="notrab">No trabajar (con motivo)</option>}
                <option value="descarte">{d.descarte ? 'Cambiar el motivo de descarte…' : 'Marcar como candidata a descarte…'}</option>
                {d.descarte && <option value="nodescarte">Quitar la marca de descarte de hoy</option>}
                <option value="anular">Anular esta pasada</option>
                {!d.noTrab?.escapo && <option value="escapo">Se escapó (te aviso si vuelve hoy)</option>}
              </select>
            </div>
          )}
        </section>
      </div>

      <section className="ultimas-pasadas" aria-label="Últimos animales leídos"
        onWheel={(e) => { if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) e.currentTarget.scrollLeft += e.deltaY; }}>
        <button type="button" className="ult-titulo" onClick={irAvance} title="Ver todos en AVANCE">Últimos leídos ({num(suyas.length)}) ›</button>
        {[...suyas].reverse().slice(0, 150).map((p) => {
          const a = porId.get(p.animalId);
          const otra = p.datos.fueraDeLista;
          const mal = p.datos.calif === 'Refugo' || p.datos.calif === 'Preñada';
          const notr = !!p.datos.noTrab && !p.datos.noTrab.refugo;
          return (
            <button key={p.id} className={'ult' + (actual?.id === p.id ? ' sel' : '') + (mal ? ' mal' : notr ? ' ambar' : '')} style={{ '--c': a ? colorTropa(a.lote, lotesTodos) : '#64748B' } as CSSProperties}
              title={`${a?.lote ?? ''}${otra ? ' · Otra tropa' : ''} · ${resumenDe(p)} · Toca para ver o corregir`}
              onClick={() => { if (a) registrar(a, p.datos.leido, p.datos.por); }}>
              <span className="h">{p.hora.slice(0, 5)}</span>
              <span className="id">…{a ? partesChip(a)[1] : '?'}</span>
              <span className="r">{resumenDe(p)}</span>
              {otra && <span className="otra">{protJ ? "No es de hoy" : "Otra tropa"}</span>}
              {p.datos.noTrab?.escapo && <span className="otra">Se escapó</span>}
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
                  ? <button key={a.id} onClick={() => { setCajon(null); registrar(a, p.datos.leido, p.datos.por); }}><span className="a">{partesChip(a).join('')}</span><span className="b">{txt} · {p.hora.slice(0, 5)} · {resumenDe(p)} · Toca para ver o corregir</span></button>
                  : <div key={a.id} className="item"><span className="a">{partesChip(a).join('')}</span><span className="b">{txt}</span></div>;
              })}
              {!filtCajon.length && <div style={{ padding: '14px 2px', fontSize: 16, color: 'var(--texto-2)' }}>Nadie en esta lista.</div>}
              {filtCajon.length > 400 && <div className="suave" style={{ padding: 8 }}>Se muestran los primeros 400.</div>}
            </div>
          </div>
        </div>
      )}

      {historial && animal && (
        <PanelHistorial
          animal={animal} tab={historial} setTab={setHistorial} cerrar={() => { setHistorial(null); enfocarScan(); }} datos={datos}
          eventos={reproPor.get(animal.id) ?? []} trabajos={trabajosPor.get(animal.id) ?? []} familia={familia} porId={porId} toros={toros}
          anotar={actual && actual.animalId === animal.id ? anotarDesdeHistorial : undefined} recargar={recargar} pasadaId={actual?.id}
        />
      )}
      {fichaAbierta && animal && (
        <div className="ficha-flotante" onClick={() => { setFichaAbierta(false); enfocarScan(); }}>
          <div onClick={(e) => e.stopPropagation()} style={{ height: '100%' }}>
            <Ficha
              animal={animal} alertas={datos.alertas.get(animal.id) ?? []} asocebu={datos.asocebu} importaciones={datos.importaciones}
              madre={animal.madre} pendiente={false} cerrar={() => { setFichaAbierta(false); enfocarScan(); }}
              eventos={reproPor.get(animal.id) ?? []} toros={toros}
              sanidad={datos.sanidad.filter((e) => e.animalId === animal.id)} productos={datos.productos}
              trabajos={trabajosPor.get(animal.id) ?? []}
            />
          </div>
        </div>
      )}
    </div>
  );
}
