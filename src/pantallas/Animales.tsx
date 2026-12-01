// Animales: como el boceto (v0.9). Arriba el total de activos, la vista (activos de entrada, dados de baja o todos), las
// acciones y las tropas en barras (toca una para ver solo esa); los filtros por listas como en Excel, con «(Vacías)»,
// las fechas (sin venir al corral, parto probable) y el producto recibido; la franja con lo filtrado. Abajo la planilla
// tipo Excel con todos los campos: editar, pegar comparando con Excel, agregar o anular filas, deshacer, ficha y guardado
// con registro de cambios.
import { NuevoAnimal } from './animales/NuevoAnimal.tsx';
import { BotonResumenHato } from './ResumenHato.tsx';
import { useCallback, useContext, useMemo, useState } from 'react';
import type { CSSProperties } from 'react';
import { EditorAnimal } from './editorContexto.ts';
import type { ReactNode } from 'react';
import { alertasDe, contextoAlertas } from '../../packages/reglas/src/alertas.ts';
import {
  CAMPOS_ANIMAL, carimboDe, esTituloConocido, funcionesSugeridas, identificacionDe, pareceTitulo, revisarIdentificacion, textoFunciones, tipoRegistroDe,
} from '../../packages/reglas/src/campos.ts';
import { buscar, contiene } from '../../packages/reglas/src/identificar.ts';
import { fmt } from '../../packages/reglas/src/texto.ts';
import type { Datos, Pantalla } from '../App.tsx';
import * as api from '../datos/api.ts';
import { cambiosParaGuardar, nuevoId } from '../datos/convertir.ts';
import type { Animal } from '../datos/tipos.ts';
import type { ColumnaPlanilla, Escritura, Operacion, useEdicion } from '../planilla/edicion.ts';
import { aplicarTextos, anularFilas, efectiva, hayPendientes, recuperarFilas } from '../planilla/edicion.ts';
import Planilla from '../planilla/Planilla.tsx';
import type { MarcaFila } from '../planilla/Planilla.tsx';
import { indiceToros } from '../datos/toros.ts';
import { tipoAlerta } from '../../packages/reglas/src/alertas.ts';
import { GRUPOS_REPRO, grupoRepro, interpretarPregunta } from '../../packages/reglas/src/preguntas.ts';
import type { FiltroPregunta } from '../../packages/reglas/src/preguntas.ts';
import { PREFIJO_PREGUNTA, PREFIJO_TROPA, contextoPregunta, extrasDeAnimales } from '../datos/preguntar.ts';
import { excelAnimales } from '../datos/exportarAnimales.ts';
import { nombreArchivo } from '../datos/exportarSanidad.ts';
import { VACIAS } from '../planilla/Planilla.tsx';
import { Etiqueta, colorDeTropa } from '../componentes/Etiqueta.tsx';
import { BotonExcel } from './sanidad/comun.tsx';
import { num } from '../util.ts';
import Ficha from './Ficha.tsx';
import { infoAnimales, textoGestacionHoy } from '../datos/infoAnimal.ts';
import type { InfoAnimal } from '../datos/infoAnimal.ts';
import { datosTabla, textoEdad } from '../datos/tablaAnimales.ts';
import type { DatoTabla } from '../datos/tablaAnimales.ts';
import { textoProductivo } from '../../packages/reglas/src/productivo.ts';
import { casoAbierto, textoCaso } from '../../packages/reglas/src/casos.ts';
import { useAlertasManga } from './jornada/AlertasManga.tsx';
import type { AlertaManga } from '../datos/api.ts';
import PegarConIdentificacion from './PegarConIdentificacion.tsx';
import { notasPorAnimal } from '../datos/notas.ts';
import { BotonTrabajoAislado } from './aislados/AccionesAnimal.tsx';
import { competenciaDe } from '../datos/aislados.ts';

type Edicion = ReturnType<typeof useEdicion<Animal>>;

interface Props {
  datos: Datos;
  ir: (p: Pantalla, alerta?: string) => void;
  recargar: () => Promise<void>;
  edicion: Edicion;
  filtroAlertaInicial: string;
}

/** Activos de entrada; los dados de baja (muertes, descartes y ventas) se ven al elegirlo. */
type Vista = 'activos' | 'bajas' | 'todos';
type Solo = '' | 'revisar' | 'cambios';
type Grupo = 'lotes' | 'categorias' | 'sexos' | 'razas' | 'repro' | 'carimbos' | 'registros' | 'funciones' | 'productivo' | 'notas' | 'permanentes' | 'ubre' | 'casos' | 'alertas' | 'estados';
/** Lista vacía = sin filtro (todo marcado, como en Excel); NINGUNO = todo desmarcado. */
type Sel = Record<Grupo, string[]>;
const NINGUNO = '\u0000ninguno';
const SIN_ALERTAS = 'Sin alertas';
const selVacia = (): Sel => ({ lotes: [], categorias: [], sexos: [], razas: [], repro: [], carimbos: [], registros: [], funciones: [], productivo: [], notas: [], permanentes: [], ubre: [], casos: [], alertas: [], estados: [] });
const CON_NOTA = 'Con nota pendiente', SIN_NOTA = 'Sin nota';
const CON_NOTA_P = 'Con nota permanente', SIN_NOTA_P = 'Sin nota permanente', SIN_UBRE = 'Sin calificar';
const CON_CASO = 'Con caso abierto', SIN_CASO = 'Sin caso abierto';
const NO_ORDENO = 'No es de ordeño';
/** Ordena números en la planilla (el texto de la celda se compara como texto). */
const ordenNum = (n: number | null) => (n === null ? '~' : String(Math.round(n * 10) + 100000).padStart(9, '0'));
interface Fechas { sinCorralDesde: string; partoDesde: string; partoHasta: string; /** «Para secar»: meses de gestación desde (vacío = sin filtro). */ secar?: string }
interface Producto { clave: string; texto: string; desde: string | null }

/** El filtro con que se abre ANIMALES: una pregunta de INICIO, una tropa o un tipo de alerta. */
function filtroInicial(entrada: string, datos: Datos): { vista: Vista; sel: Sel; fechas: Fechas; producto: Producto | null } {
  const r = { vista: 'activos' as Vista, sel: selVacia(), fechas: { sinCorralDesde: '', partoDesde: '', partoHasta: '', secar: '' } as Fechas, producto: null as Producto | null };
  if (entrada.startsWith(PREFIJO_TROPA)) { r.sel.lotes = [entrada.slice(PREFIJO_TROPA.length)]; return r; }
  // v0.9.21: desde INICIO, las notas pendientes de la manga, los casos abiertos o las vacas para secar
  if (entrada === 'notas') { r.sel.notas = [CON_NOTA]; return r; }
  if (entrada === 'casos') { r.sel.casos = [CON_CASO]; return r; }
  if (entrada === 'secar') { r.fechas.secar = '7'; return r; }
  if (entrada.startsWith(PREFIJO_PREGUNTA)) {
    const it = interpretarPregunta(entrada.slice(PREFIJO_PREGUNTA.length), contextoPregunta(datos));
    if (!it.ok || it.tipo !== 'animales') return r;
    const f: FiltroPregunta = it.filtro;
    r.sel = { ...selVacia(), lotes: f.lotes, categorias: f.categorias, sexos: f.sexos, razas: f.razas, repro: f.repro, carimbos: f.carimbos, registros: f.registros, funciones: f.funciones, alertas: f.alertas, estados: f.estados };
    if (f.estados.length) r.vista = 'bajas';
    r.fechas = { sinCorralDesde: f.sinCorralDesde ?? '', partoDesde: f.partoDesde ?? '', partoHasta: f.partoHasta ?? '' };
    if (f.producto) r.producto = { clave: f.producto, texto: f.productoTexto, desde: f.productoDesde };
    return r;
  }
  if (entrada) r.sel.alertas = [entrada];
  return r;
}

/** Une la madre escrita (chip o lomo) con un animal de la base, con las reglas del importador. */
function crearResolverMadre(animales: Animal[]) {
  const porChip = new Map<string, Animal>();
  const porUlt4 = new Map<string, Animal[]>();
  const porLomo = new Map<string, Animal[]>();
  const poner = (m: Map<string, Animal[]>, k: string, a: Animal) => m.set(k, [...(m.get(k) ?? []), a]);
  for (const a of animales) {
    if (a.eid.length === 15) { porChip.set(a.eid, a); poner(porUlt4, a.eid.slice(-4), a); }
    else if (a.eid4) poner(porUlt4, a.eid4, a);
    if (a.lomo) poner(porLomo, a.lomo, a);
  }
  const adulta = (x: Animal) => x.sexo === 'Hembra' && x.categoria !== 'Lactante' && x.categoria !== 'Destete';
  return (a: Animal): string => {
    const e = a.madreEid;
    if (e.length === 15) {
      const m = porChip.get(e);
      return m ? identificacionDe(m) + (m.lomo ? ` · Lomo ${m.lomo}` : '') : 'sin enlazar (chip no encontrado)';
    }
    if (e.length === 4) {
      const t = porUlt4.get(e) ?? [];
      const c = t.filter(adulta).length ? t.filter(adulta) : t;
      return c.length === 1 ? identificacionDe(c[0]) + (c[0].lomo ? ` · Lomo ${c[0].lomo}` : '') : `sin enlazar (${c.length} con …${e})`;
    }
    if (a.madreLid) {
      const c = porLomo.get(a.madreLid) ?? [];
      const c2 = c.filter(adulta);
      const m = c.length === 1 ? c[0] : c2.length === 1 ? c2[0] : null;
      return m ? identificacionDe(m) + ` · Lomo ${m.lomo}` : `lomo ${a.madreLid} (${c.length ? `hay ${c.length} vacas con ese lomo` : 'no encontrado'}: sin enlazar)`;
    }
    return '';
  };
}

/** Columnas que calcula la app (v0.9.22): números con su orden numérico y fechas ordenadas por fecha. */
function columnasCalculadas(extra: Map<string, DatoTabla>, info: Map<string, InfoAnimal>): ColumnaPlanilla<Animal>[] {
  const x = (a: Animal) => extra.get(a.id);
  const n = (v: number | null | undefined, dec = 0) => (v === null || v === undefined ? '' : dec ? v.toFixed(dec).replace('.', ',').replace(/,0+$/, '') : String(v));
  const numCol = (clave: string, titulo: string, ancho: number, ayuda: string, v: (d: DatoTabla) => number | null, dec = 0): ColumnaPlanilla<Animal> =>
    ({ clave, titulo, ancho, ayuda, texto: (a) => { const d = x(a); return d ? n(v(d), dec) : ''; }, orden: (a) => { const d = x(a); return ordenNum(d ? v(d) : null); } });
  const fechaCol = (clave: string, titulo: string, ancho: number, ayuda: string, v: (a: Animal) => string | null | undefined): ColumnaPlanilla<Animal> =>
    ({ clave, titulo, ancho, ayuda, texto: (a) => { const f = v(a); return f ? fmt(f) : ''; }, orden: (a) => v(a) ?? '' });
  const txtCol = (clave: string, titulo: string, ancho: number, ayuda: string, v: (d: DatoTabla) => string): ColumnaPlanilla<Animal> =>
    ({ clave, titulo, ancho, ayuda, texto: (a) => { const d = x(a); return d ? v(d) : ''; } });
  // que el título se lea entero
  const ancho = (c: ColumnaPlanilla<Animal>) => ({ ...c, ancho: Math.max(c.ancho, Math.round(c.titulo.length * 7.6) + 36) });
  return ([
    { clave: 'edad', titulo: 'Edad', ancho: 130, ayuda: 'Desde la fecha de nacimiento hasta hoy.', texto: (a) => textoEdad(x(a)?.edadDias ?? null), orden: (a) => ordenNum(x(a)?.edadDias ?? null) },
    numCol('ultPeso', 'Último peso (kg)', 100, 'El peso más nuevo (manga, PESAJES o tu Excel).', (d) => d.ultPeso, 1),
    fechaCol('fechaPeso', 'Fecha del último peso', 110, 'Cuándo se pesó por última vez.', (a) => x(a)?.fechaPeso),
    numCol('ganancia', 'Ganancia diaria (kg/día)', 120, 'Entre los dos últimos pesos (con al menos 7 días de diferencia).', (d) => d.gananciaDia, 2),
    numCol('ultCC', 'Última condición corporal', 110, 'La condición corporal más nueva (1 a 5).', (d) => d.ultCC, 1),
    fechaCol('fechaCC', 'Fecha de la última CC', 110, 'Cuándo se tomó la última condición corporal.', (a) => x(a)?.fechaCC),
    fechaCol('servFecha', 'Último servicio: fecha', 110, 'Inseminación, transferencia o monta más nueva de la hoja de vida.', (a) => x(a)?.servFecha),
    txtCol('servMetodo', 'Último servicio: método', 110, 'IATF, IA, FIV, TE o monta natural.', (d) => d.servMetodo),
    txtCol('servToro', 'Último servicio: toro', 150, 'Toro o semen del último servicio.', (d) => d.servToro),
    txtCol('servTrabajo', 'Último servicio: trabajo', 170, 'El trabajo (IATF, FIV, campaña) del último servicio.', (d) => d.servTrabajo),
    txtCol('diagResultado', 'Último diagnóstico', 150, 'Resultado del último diagnóstico o control reproductivo.', (d) => d.diagResultado),
    fechaCol('diagFecha', 'Fecha del último diagnóstico', 120, 'Cuándo fue el último diagnóstico o control.', (a) => x(a)?.diagFecha),
    fechaCol('partoEsperado', 'Parto esperado', 110, 'Del servicio que la preñó (o la estimación al palpar).', (a) => info.get(a.id)?.prenez?.parto),
    numCol('partos', 'N.º de partos', 90, 'Partos conocidos (sus crías y NACIMIENTOS).', (d) => d.partos),
    fechaCol('ultParto', 'Último parto', 110, 'El parto más nuevo conocido.', (a) => info.get(a.id)?.ultimoParto),
    txtCol('alPie', 'Ternero al pie', 200, 'Hijo vivo que todavía es lactante y no se separó de la madre.', (d) => d.alPie),
    txtCol('hijos', 'Hijos', 120, 'Hijos paridos (y genéticos si es donante): vivos y muertos.', (d) => d.hijos),
    numCol('abortos', 'Abortos', 80, 'Anotados o detectados (preñada que salió vacía sin parir).', (d) => d.abortos),
    numCol('sinTernero', 'Servicios seguidos sin ternero', 130, 'Los últimos servicios que no dieron ternero (3 = candidata a descarte).', (d) => d.sinTernero),
    txtCol('candidata', 'Candidata a descarte', 220, 'Marcada a mano (manga o tu Excel) o por la regla de 2 abortos o 3 servicios sin ternero.', (d) => d.candidata),
    txtCol('toroAsignado', 'Toro asignado', 150, 'Toro o semen elegido para su próximo servicio.', (d) => d.toroAsignado),
    txtCol('ubre', 'Potencial maternal (ubre)', 150, 'Por la observación de la ubre: Buena, Regular o Mala (el más nuevo).', (d) => d.ubre),
    fechaCol('ubreFecha', 'Fecha del potencial maternal', 120, 'Cuándo se calificó la ubre.', (a) => x(a)?.ubreFecha),
    txtCol('ultCalif', 'Última calificación (Día 0)', 170, 'Buena, Regular, Refugo o Descarte del último Día 0.', (d) => d.ultCalif),
    fechaCol('ultManga', 'Última vez en la manga', 110, 'La fecha de la última jornada en la que pasó por la manga.', (a) => x(a)?.ultMangaFecha),
    txtCol('ultMangaJornada', 'Último trabajo en la manga', 220, 'La jornada o campaña de su última pasada.', (d) => d.ultMangaJornada),
    numCol('diasSinVenir', 'Días sin venir al corral', 110, 'Desde la última vez que se lo trabajó (manga o tu Excel).', (d) => d.diasSinManga),
  ] as ColumnaPlanilla<Animal>[]).map(ancho);
}

export default function Animales({ datos, ir, recargar, edicion, filtroAlertaInicial }: Props) {
  const { ed } = edicion;
  const [q, setQ] = useState('');
  const [inicial] = useState(() => filtroInicial(filtroAlertaInicial, datos));
  const [vista, setVista] = useState<Vista>(inicial.vista);
  const [solo, setSolo] = useState<Solo>('');
  const [sel, setSel] = useState<Sel>(inicial.sel);
  const [fechas, setFechas] = useState<Fechas>(inicial.fechas);
  const [producto, setProducto] = useState<Producto | null>(inicial.producto);
  const [verFiltros, setVerFiltros] = useState(false);
  const [destino, setDestino] = useState('');
  const [fichaId, setFichaId] = useState<string | null>(null);
  // 01/12/2026: «+ Nuevo animal» abre un formulario; al guardar se muestra ese animal (búsqueda) y se avisa
  const [nuevo, setNuevo] = useState(false);
  const [activa, setActiva] = useState<Animal | null>(null);
  const [seleccion, setSeleccion] = useState<string[]>([]);
  const [dialogo, setDialogo] = useState<'guardar' | 'descartar' | 'anular' | 'pegar' | 'mover' | null>(null);
  const [guardando, setGuardando] = useState(false);
  const [aviso, setAviso] = useState<{ ok: boolean; texto: string } | null>(null);
  const [version, setVersion] = useState(0);
  const [ayuda, setAyuda] = useState(() => {
    try { return localStorage.getItem('ayuda-planilla') !== 'no'; } catch { return true; }
  });

  const base = useMemo(() => new Map(datos.animales.map((a) => [a.id, a])), [datos.animales]);

  // filas como quedan con los cambios pendientes (y los campos que se calculan)
  const filas = useMemo(() => {
    const derivar = (a: Animal): Animal => {
      const t = tipoRegistroDe(a);
      return { ...a, identificacion: identificacionDe(a), tipoRegistro: t.tipo, numRegistro: t.num };
    };
    const ex = datos.animales.map((a) => (ed.cambios.has(a.id) ? derivar(efectiva(a, ed)) : a));
    return [...ex, ...ed.nuevos.map(derivar)];
  }, [datos.animales, ed]);

  const resolverMadre = useMemo(() => crearResolverMadre(filas.filter((a) => !ed.anulados.has(a.id))), [filas, ed.anulados]);
  const madreDe = useCallback((a: Animal): string => {
    const b = base.get(a.id);
    if (b && b.madreEid === a.madreEid && b.madreLid === a.madreLid) return b.madre;
    return resolverMadre(a);
  }, [base, resolverMadre]);

  const alertas = useMemo(() => {
    const vivos = filas.filter((a) => !ed.anulados.has(a.id));
    const ctx = contextoAlertas(vivos, datos.hoy);
    return new Map(filas.map((a) => [a.id, alertasDe(a, ctx, { incluirBaja: false })]));
  }, [filas, ed.anulados, datos.hoy]);

  const lotes = useMemo(() => [...new Set(datos.animales.map((a) => a.lote).filter(Boolean))].sort(), [datos.animales]);

  // v0.9.21: lo calculado de cada animal (estado productivo, parto, gestación, casos) y las notas de la manga sin ver
  const info = useMemo(() => infoAnimales(datos), [datos.animales, datos.eventos, datos.trabajos, datos.sanidad, datos.partos, datos.hoy]);
  const extra = useMemo(() => datosTabla(datos), [datos.animales, datos.eventos, datos.trabajos, datos.partos, datos.jornadas, datos.pasadas, datos.hoy]);
  const notasManga = useAlertasManga();
  const permanentes = notasPorAnimal(datos.trabajos);
  const notasPor = useMemo(() => { const m = new Map<string, AlertaManga[]>(); for (const n of notasManga) if (!n.vista) m.set(n.animalId, [...(m.get(n.animalId) ?? []), n]); return m; }, [notasManga]);
  const columnas: ColumnaPlanilla<Animal>[] = useMemo(() => [
    ...CAMPOS_ANIMAL.map((def): ColumnaPlanilla<Animal> => ({
      clave: def.clave,
      titulo: def.titulo,
      ancho: def.ancho,
      ayuda: def.ayuda,
      opciones: def.clave === 'lote' ? lotes : def.opciones,
      texto: (a) => def.texto(a),
      escribir: (t, a) => def.escribir(t, a) as Escritura<Animal>,
      revisar: (a) => (def.clave === 'eid' ? revisarIdentificacion(a) : null) ?? def.revisar?.(a, datos.hoy) ?? null,
      orden: def.orden,
      esTitulo: (t) => pareceTitulo(t, def),
      sugerencia: def.clave === 'funciones' ? (a) => textoFunciones(funcionesSugeridas(a)) : undefined,
      resaltarFinal: def.clave === 'eid' ? 4 : undefined,
    })),
    { clave: 'madre', titulo: 'Madre enlazada', ancho: 230, ayuda: 'Se calcula con la madre escrita (chip o lomo).', texto: (a) => madreDe(a) },
    { clave: 'baja', titulo: 'Baja (fecha · causa)', ancho: 230, ayuda: 'De la hoja MUERTES-VENTAS. En la 0.5 se da de baja desde la app.', texto: (a) => (a.estado === 'Activo' ? '' : [a.bajaFecha ? fmt(a.bajaFecha) + (a.bajaFechaAprox ? ' aprox.' : '') : '', a.bajaCausa].filter(Boolean).join(' · ') || a.baja) },
    { clave: 'alertas', titulo: 'Alertas', ancho: 280, ayuda: 'Se calculan solas y siguen hasta corregir la causa.', texto: (a) => (alertas.get(a.id) ?? []).join(' · ') },
    // v0.9.21: lo que la app calcula (no se escribe): estado productivo, días desde el parto, días abierta, gestación, notas y casos
    { clave: 'productivo', titulo: 'Estado productivo', ancho: 200, ayuda: 'Solo vacas de ordeño: En producción o Seca, desde cuándo. Cambia solo con los controles, el secado y los partos; se corrige con el lápiz.', texto: (a) => { const p = info.get(a.id)?.productivo; return p ? textoProductivo(p, fmt) : ''; } },
    { clave: 'diasParto', titulo: 'Días desde el parto', ancho: 120, ayuda: 'Desde el último parto conocido (sus crías y NACIMIENTOS).', texto: (a) => { const x = info.get(a.id)?.diasParto; return x === null || x === undefined ? '' : String(x); }, orden: (a) => ordenNum(info.get(a.id)?.diasParto ?? null) },
    { clave: 'diasAbierta', titulo: 'Días abierta', ancho: 110, ayuda: 'Del último parto al servicio que la preñó; si no está preñada, del parto a hoy.', texto: (a) => { const x = info.get(a.id)?.diasAbierta; return x === null || x === undefined ? '' : String(x); }, orden: (a) => ordenNum(info.get(a.id)?.diasAbierta ?? null) },
    { clave: 'gestacion', titulo: 'Gestación hoy', ancho: 170, ayuda: 'Meses y días de gestación a hoy (del servicio que la preñó o la estimación del veterinario).', texto: (a) => { const p = info.get(a.id)?.prenez; return p ? textoGestacionHoy(p.dias) : ''; }, orden: (a) => ordenNum(info.get(a.id)?.prenez?.dias ?? null) },
    { clave: 'diasAlParto', titulo: 'Días al parto', ancho: 110, ayuda: 'Días que faltan para el parto esperado (negativo = ya pasó la fecha).', texto: (a) => { const p = info.get(a.id)?.prenez; return p ? String(p.faltan) : ''; }, orden: (a) => ordenNum(info.get(a.id)?.prenez?.faltan ?? null) },
    { clave: 'notaPermanente', titulo: 'Nota permanente', ancho: 260, ayuda: 'Notas que se ven siempre (en la manga y aquí) hasta que se quitan. Se escriben y se quitan con el lápiz ✎ o en la manga.', texto: (a) => (permanentes.get(a.id) ?? []).map((n) => n.texto).join(' · ') },
    { clave: 'notaManga', titulo: 'Nota para la próxima pasada', ancho: 240, ayuda: 'Notas dejadas en la manga que todavía no se vieron.', texto: (a) => (notasPor.get(a.id) ?? []).map((n) => n.texto).join(' · ') },
    { clave: 'caso', titulo: 'Caso sanitario abierto', ancho: 240, ayuda: 'Enfermedades o problemas abiertos hasta que se marquen «Resuelto».', texto: (a) => (info.get(a.id)?.casos ?? []).filter(casoAbierto).map((c) => textoCaso(c, fmt)).join(' · ') },
    // v0.9.22 (pedido del 01/11/2026): la mayor cantidad de datos relevantes; todo lo calcula la app (solo lectura)
    ...columnasCalculadas(extra, info),
  ], [lotes, datos.hoy, madreDe, alertas, info, notasPor, extra, permanentes]);

  const marca = useCallback((a: Animal): MarcaFila => ({
    nuevo: !base.has(a.id),
    anulado: ed.anulados.has(a.id),
    pendientes: ed.cambios.has(a.id) ? new Set(Object.keys(ed.cambios.get(a.id)!)) : undefined,
    invalidos: ed.invalidos.get(a.id),
  }), [base, ed]);

  // ---------------------------------------------------------------- filtro de afuera
  const conProblemas = useCallback((a: Animal) => {
    if (ed.invalidos.has(a.id)) return true;
    if ((alertas.get(a.id) ?? []).length) return true;
    return columnas.some((c) => c.revisar?.(a));
  }, [ed.invalidos, alertas, columnas]);

  // lo que no está en la fila: última vez en el corral, productos recibidos, tipos de alerta y candidatas a descarte
  const extras = useMemo(() => extrasDeAnimales({ ...datos, animales: filas }, alertas), [filas, alertas, datos.trabajos, datos.sanidad, datos.productos, datos.eventos, datos.pasadas, datos.jornadas]);
  const GRUPOS = useMemo((): { k: Grupo; t: string; v: (a: Animal) => string[] }[] => [
    { k: 'lotes', t: 'Tropa (lote)', v: (a) => [a.lote || VACIAS] },
    { k: 'categorias', t: 'Categoría', v: (a) => [a.categoria || VACIAS] },
    { k: 'sexos', t: 'Sexo', v: (a) => [a.sexo || VACIAS] },
    { k: 'razas', t: 'Raza', v: (a) => [a.raza || VACIAS] },
    { k: 'repro', t: 'Estado reproductivo', v: (a) => [grupoRepro(a)] },
    { k: 'carimbos', t: 'Carimbo (año de nacimiento)', v: (a) => [String(carimboDe(a) ?? VACIAS)] },
    { k: 'registros', t: 'Registro', v: (a) => [a.tipoRegistro || 'Sin registro'] },
    { k: 'funciones', t: 'Funciones', v: (a) => (a.funciones.length ? a.funciones : [VACIAS]) },
    { k: 'productivo', t: 'Estado productivo (ordeño)', v: (a) => [info.get(a.id)?.productivo?.estado ?? NO_ORDENO] },
    { k: 'notas', t: 'Nota para la próxima pasada', v: (a) => [notasPor.has(a.id) ? CON_NOTA : SIN_NOTA] },
    { k: 'permanentes', t: 'Nota permanente', v: (a) => [permanentes.has(a.id) ? CON_NOTA_P : SIN_NOTA_P] },
    { k: 'ubre', t: 'Potencial maternal (ubre)', v: (a) => [extra.get(a.id)?.ubre || SIN_UBRE] },
    { k: 'casos', t: 'Caso sanitario', v: (a) => [(info.get(a.id)?.casos ?? []).some(casoAbierto) ? CON_CASO : SIN_CASO] },
    { k: 'alertas', t: 'Alertas', v: (a) => { const l = extras.get(a.id)?.alertas ?? []; return l.length ? [...new Set(l.map(tipoAlerta))] : [SIN_ALERTAS]; } },
    { k: 'estados', t: 'Estado', v: (a) => [a.estado || VACIAS] },
  ], [extras, info, notasPor, permanentes, extra]);

  const enVista = useCallback((a: Animal) => {
    const nuevo = !base.has(a.id);
    if (vista === 'activos') return nuevo || a.estado === 'Activo';
    if (vista === 'bajas') return !nuevo && a.estado !== 'Activo';
    return true;
  }, [vista, base]);
  const encontrados = useMemo(() => {
    if (!q.trim()) return null;
    const e = new Set(buscar(q, filas).map((c) => c.animal.id));
    return e.size ? e : 'contiene';
  }, [q, filas]);
  /** Todos los filtros menos el de un grupo (para contar las opciones de ese grupo y las barras por tropa). */
  const cumple = useCallback((a: Animal, salvo?: Grupo) => {
    if (encontrados && !(encontrados === 'contiene' ? contiene(q, a) : encontrados.has(a.id))) return false;
    if (!enVista(a)) return false;
    if (solo === 'revisar' && !conProblemas(a)) return false;
    if (solo === 'cambios' && !(ed.cambios.has(a.id) || !base.has(a.id) || ed.anulados.has(a.id) || ed.invalidos.has(a.id))) return false;
    for (const g of GRUPOS) {
      if (g.k === salvo || !sel[g.k].length) continue;
      if (!g.v(a).some((x) => sel[g.k].includes(x))) return false;
    }
    if (fechas.partoDesde && (!a.partoProbable || a.partoProbable < fechas.partoDesde)) return false;
    if (fechas.partoHasta && (!a.partoProbable || a.partoProbable > fechas.partoHasta)) return false;
    // «Para secar»: vacas de ordeño o de LECHERIA que no están secas (en producción o sin dato), preñadas y con N meses o más de gestación
    if (fechas.secar) {
      const i = info.get(a.id);
      const meses = Number(fechas.secar.replace(',', '.')) || 7;
      const lecheria = /LECHER/i.test(a.lote) || !!i?.productivo;
      if (!lecheria || i?.productivo?.estado === 'Seca' || !i?.prenez || i.prenez.dias < meses * 30.4) return false;
    }
    const x = extras.get(a.id);
    if (fechas.sinCorralDesde && x?.ultimaVez && x.ultimaVez >= fechas.sinCorralDesde) return false;
    if (producto) {
      const n = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
      if (!(x?.productos ?? []).some((p) => n(p.producto).includes(producto.clave) && (!producto.desde || (!!p.fecha && p.fecha >= producto.desde)))) return false;
    }
    return true;
  }, [encontrados, q, enVista, solo, conProblemas, ed, base, GRUPOS, sel, fechas, extras, producto, info]);
  const filtro = useCallback((a: Animal) => cumple(a), [cumple]);
  const hayFiltrosPanel = Object.values(sel).some((l) => l.length) || !!fechas.sinCorralDesde || !!fechas.partoDesde || !!fechas.partoHasta || !!fechas.secar || !!producto;
  // clave vacía = sin filtros: la planilla muestra todas las filas en el orden de tu Excel
  const claveFiltro = q.trim() + '|' + vista + '|' + solo + (hayFiltrosPanel ? '|' + JSON.stringify([sel, fechas, producto]) : '');
  const filtradas = useMemo(() => filas.filter((a) => !ed.anulados.has(a.id) && cumple(a)), [filas, ed.anulados, cumple]);
  const cuenta = useMemo(() => {
    const vivos = filas.filter((a) => !ed.anulados.has(a.id) && base.has(a.id));
    const act = vivos.filter((a) => a.estado === 'Activo');
    return {
      activos: act.length + ed.nuevos.length, bajas: vivos.length - act.length, todos: vivos.length + ed.nuevos.length,
      hembras: act.filter((a) => a.sexo === 'Hembra').length, machos: act.filter((a) => a.sexo === 'Macho').length,
      tropas: new Set(act.map((a) => a.lote).filter(Boolean)).size,
    };
  }, [filas, ed.anulados, ed.nuevos, base]);
  // opciones de cada lista con cuántos animales tiene (con los demás filtros puestos)
  const opciones = useMemo(() => {
    const m = new Map<Grupo, [string, number][]>();
    for (const g of GRUPOS) {
      const c = new Map<string, number>();
      for (const a of filas) {
        if (ed.anulados.has(a.id) || !cumple(a, g.k)) continue;
        for (const v of g.v(a)) c.set(v, (c.get(v) ?? 0) + 1);
      }
      for (const v of sel[g.k]) if (v !== NINGUNO && !c.has(v)) c.set(v, 0);
      let l = [...c];
      if (g.k === 'repro') l = GRUPOS_REPRO.filter((x) => c.has(x)).map((x) => [x, c.get(x)!]);
      else if (g.k === 'lotes') l.sort((x, y) => (x[0] === VACIAS ? 1 : y[0] === VACIAS ? -1 : x[0].localeCompare(y[0], 'es')));
      else l.sort((x, y) => (x[0] === VACIAS || x[0] === SIN_ALERTAS ? 1 : y[0] === VACIAS || y[0] === SIN_ALERTAS ? -1 : y[1] - x[1]));
      m.set(g.k, l);
    }
    return m;
  }, [GRUPOS, filas, ed.anulados, cumple, sel]);
  const porTropa = useMemo(() => [...(opciones.get('lotes') ?? [])].filter(([, n]) => n > 0).sort((x, y) => y[1] - x[1]), [opciones]);
  const marcar = (g: Grupo, v: string) => {
    const todas = (opciones.get(g) ?? []).map(([x]) => x);
    const cur = !sel[g].length ? todas : sel[g].filter((x) => x !== NINGUNO);
    const sig = cur.includes(v) ? cur.filter((x) => x !== v) : [...cur, v];
    setSel({ ...sel, [g]: sig.length === 0 ? [NINGUNO] : todas.every((x) => sig.includes(x)) ? [] : sig });
  };
  const soloEsta = (g: Grupo, v: string) => setSel({ ...sel, [g]: sel[g].length === 1 && sel[g][0] === v ? [] : [v] });
  const quitarFiltros = () => { setSel(selVacia()); setFechas({ sinCorralDesde: '', partoDesde: '', partoHasta: '', secar: '' }); setProducto(null); };
  const textoFiltros = (() => {
    const p: string[] = [];
    for (const g of GRUPOS) {
      const l = sel[g.k];
      if (!l.length) continue;
      p.push(l[0] === NINGUNO ? `${g.t}: ninguna` : `${g.t}: ${l.slice(0, 3).join(', ')}${l.length > 3 ? ` y ${num(l.length - 3)} más` : ''}`);
    }
    if (fechas.partoDesde || fechas.partoHasta) p.push(`parto probable ${fechas.partoDesde ? 'desde el ' + fmt(fechas.partoDesde) : ''}${fechas.partoHasta ? ' hasta el ' + fmt(fechas.partoHasta) : ''}`.replace('  ', ' '));
    if (fechas.sinCorralDesde) p.push('sin venir al corral desde el ' + fmt(fechas.sinCorralDesde));
    if (fechas.secar) p.push(`para secar: no secas, con ${fechas.secar} meses o más de gestación`);
    if (producto) p.push(`recibieron «${producto.texto}»${producto.desde ? ' desde el ' + fmt(producto.desde) : ''}`);
    return p.join(' · ');
  })();

  // ---------------------------------------------------------------- escribir (desde la planilla)
  const escribir = useCallback((ops: Operacion[], nuevas: Animal[]) => {
    const r = aplicarTextos(ed, base, columnas, ops, nuevas);
    edicion.empujar(() => r.ed);
    return r.resumen;
  }, [ed, base, columnas, edicion]);

  const editar = useContext(EditorAnimal);
  const maxFila = useMemo(() => Math.max(0, ...datos.animales.map((a) => a.fila)), [datos.animales]);
  const crearFila = useCallback((): Animal => ({
    id: nuevoId(), importacionId: '', fila: 0, identificacion: '', eid: '', eid4: '', lomo: '', ternero: '', raza: 'Pendiente', mocho: false,
    grado: '', sexo: '', categoria: 'Por definir', funciones: [], lote: '', estado: 'Activo', rgn: '', rgd: '', la: '', tipoRegistro: '',
    numRegistro: '', resultadoAsocebu: '', areteA: '', madreEid: '', madreLid: '', madre: '', donante: '', padre: '', estadoRepro: '',
    fechaServicio: null, partoProbable: null, ultimoTrabajo: null, nacimiento: null, nota: '', baja: '', bajaFecha: null, bajaFechaAprox: false, bajaCausa: '', bajaDestino: '', bajaComprador: '', bajaPeso: null, bajaPrecio: null, pesoNacimiento: null, separadoMadre: false,
    alertasImportacion: [], origen: [],
  }), []);

  // ---------------------------------------------------------------- resumen de pendientes
  const pend = useMemo(() => {
    let celdas = 0;
    for (const c of ed.cambios.values()) celdas += Object.keys(c).length;
    let invalidas = 0;
    for (const m of ed.invalidos.values()) invalidas += m.size;
    const conError = filas.filter((a) => (ed.cambios.has(a.id) || !base.has(a.id)) && !ed.anulados.has(a.id) && columnas.some((c) => c.revisar?.(a)?.error)).length;
    return { celdas, animales: ed.cambios.size, nuevos: ed.nuevos.length, anulados: ed.anulados.size, invalidas, conError };
  }, [ed, filas, base, columnas]);
  const hay = hayPendientes(ed);

  async function guardar() {
    setGuardando(true);
    try {
      // las filas nuevas sin funciones toman las que corresponden por categoría y lote
      let fila = maxFila;
      const nuevos = ed.nuevos.map((a) => {
        fila += 1;
        const t = tipoRegistroDe(a);
        return {
          ...a, fila, identificacion: identificacionDe(a), tipoRegistro: t.tipo, numRegistro: t.num, madre: resolverMadre(a),
          funciones: a.funciones.length ? a.funciones : funcionesSugeridas(a),
        };
      });
      // la madre enlazada se recalcula cuando cambió la madre escrita; identificación y registro, siempre
      const cambios = new Map<string, Partial<Animal>>();
      for (const [id, c] of ed.cambios) {
        const b = base.get(id)!;
        const e = { ...b, ...c };
        const extra: Partial<Animal> = {};
        const ident = identificacionDe(e);
        if (ident !== b.identificacion) extra.identificacion = ident;
        const t = tipoRegistroDe(e);
        if (t.tipo !== b.tipoRegistro) extra.tipoRegistro = t.tipo;
        if (t.num !== b.numRegistro) extra.numRegistro = t.num;
        if ('madreEid' in c || 'madreLid' in c) extra.madre = resolverMadre(e);
        cambios.set(id, { ...c, ...extra });
      }
      const datosGuardar = cambiosParaGuardar(base, cambios, nuevos, ed.anulados, datos.hoy, {
        cabanaId: datos.info?.cabanaId ?? 'el-reino', dispositivoId: datos.info?.dispositivoId ?? '',
      });
      const r = await api.guardarCambios(datosGuardar);
      // lo que no se pudo interpretar queda pendiente para corregirlo
      const quedan = ed.invalidos;
      await recargar();
      edicion.reiniciar();
      if (quedan.size) {
        edicion.empujar((x) => ({ ...x, invalidos: new Map([...quedan].filter(([id]) => base.has(id))) }));
      }
      setVersion((v) => v + 1);
      setAviso({
        ok: true,
        texto: `Guardado: ${num(r.cambiados)} animales con cambios, ${num(r.nuevos)} nuevos y ${num(r.anulados)} anulados. Cada cambio quedó registrado con su valor anterior.`,
      });
    } catch (err) {
      setAviso({ ok: false, texto: 'No se guardó nada (la base quedó como estaba): ' + api.textoError(err) });
    } finally {
      setGuardando(false);
      setDialogo(null);
    }
  }

  if (!datos.animales.length && !ed.nuevos.length) {
    return (
      <div className="pagina">
        <div className="tarjeta vacio">
          <h2>Todavía no hay animales</h2>
          <p className="muted" style={{ maxWidth: 560, margin: 0 }}>
            Puedes importar tu Excel (la app te muestra de qué columna toma cada dato antes de guardar) o empezar con la planilla vacía
            y pegar tus columnas copiadas de Excel.
          </p>
          <div className="fila">
            <button className="boton primario" onClick={() => ir('importar')}>Importar mi base de Excel</button>
            <button className="boton" onClick={() => edicion.empujar((x) => ({ ...x, nuevos: [...x.nuevos, crearFila()] }))}>Empezar con la planilla vacía</button>
          </div>
        </div>
      </div>
    );
  }

  const fichaAnimal = fichaId ? filas.find((a) => a.id === fichaId) ?? null : null;
  const eventosFicha = fichaAnimal ? datos.eventos.filter((e) => e.animalId === fichaAnimal.id) : [];
  const sanidadFicha = fichaAnimal ? datos.sanidad.filter((e) => e.animalId === fichaAnimal.id) : [];
  const trabajosFicha = fichaAnimal ? datos.trabajos.filter((e) => e.animalId === fichaAnimal.id) : [];
  const indiceTorosFicha = indiceToros(datos.toros);
  const selAnular = seleccion.filter((id) => !ed.anulados.has(id));
  const selRecuperar = seleccion.filter((id) => ed.anulados.has(id));

  const barra = (
    <>
      <div className="barra-planilla">
        <div className="buscador" style={{ maxWidth: 300, minWidth: 220 }}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
            <circle cx="11" cy="11" r="7" />
            <path d="m20 20-3.5-3.5" />
          </svg>
          <input
            value={q}
            onChange={(e) => setQ(e.currentTarget.value)}
            onKeyDown={(e) => { if (e.key === 'Escape') setQ(''); }}
            placeholder="Buscar: chip, últimos 4, lomo, N.º de ternero o registro"
            aria-label="Buscar animal"
          />
        </div>
        <select value={solo} onChange={(e) => setSolo(e.currentTarget.value as Solo)} aria-label="Mostrar solo">
          <option value="">Todas las filas</option>
          <option value="revisar">Solo con algo por revisar</option>
          <option value="cambios">Solo con cambios sin guardar</option>
        </select>
        <div className="separador" />
        <div className="grupo">
          <button className="boton chico" onClick={edicion.deshacer} disabled={!edicion.puedeDeshacer} title="Ctrl+Z">Deshacer</button>
          <button className="boton chico" onClick={edicion.rehacer} disabled={!edicion.puedeRehacer} title="Ctrl+Y">Rehacer</button>
          <button className="boton chico" onClick={() => edicion.empujar((x) => ({ ...x, nuevos: [...x.nuevos, crearFila()] }))} title="Una fila vacía al final, para pegar varios animales desde Excel. Para uno solo usa «+ Nuevo animal».">Agregar fila vacía</button>
          <button className="boton chico" onClick={() => setDialogo('pegar')} title="Pega columnas de Excel con sus títulos: cada fila se une con su animal por el chip, el N.º de ternero o el lomo">
            Pegar comparando con Excel…
          </button>
          {selRecuperar.length > 0 && (
            <button className="boton chico" onClick={() => edicion.empujar((x) => recuperarFilas(x, selRecuperar))}>No anular ({num(selRecuperar.length)})</button>
          )}
          <button className="boton chico" disabled={!selAnular.length} onClick={() => setDialogo('anular')}>
            Anular {selAnular.length > 1 ? `${num(selAnular.length)} filas` : 'fila'}
          </button>
          <button className="boton chico" disabled={!activa} onClick={() => setFichaId(fichaId === activa?.id ? null : activa?.id ?? null)}>
            {fichaId ? 'Cerrar ficha' : 'Ver ficha'}
          </button>
        </div>
        <span className="espacio" style={{ flex: 1 }} />
        {hay && (
          <span className="resumen-pend">
            <strong>Sin guardar:</strong>{' '}
            {[
              pend.celdas && `${num(pend.celdas)} ${pend.celdas === 1 ? 'dato' : 'datos'} en ${num(pend.animales)} ${pend.animales === 1 ? 'animal' : 'animales'}`,
              pend.nuevos && `${num(pend.nuevos)} ${pend.nuevos === 1 ? 'nuevo' : 'nuevos'}`,
              pend.anulados && `${num(pend.anulados)} para anular`,
              pend.invalidas && <span key="i" style={{ color: 'var(--rojo)' }}>{num(pend.invalidas)} en rojo</span>,
            ].filter(Boolean).reduce<ReactNode[]>((l, x, i) => (i ? [...l, ' · ', x] : [x]), [])}
          </span>
        )}
        <button className="boton chico" disabled={!hay || guardando} onClick={() => setDialogo('descartar')}>Descartar</button>
        <button className="boton primario chico" disabled={!hay || guardando} onClick={() => setDialogo('guardar')}>
          {guardando ? 'Guardando…' : 'Guardar cambios'}
        </button>
      </div>
      {ayuda && (
        <div className="ayuda-pegar fila" style={{ justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
          <span>
            Las columnas van en el mismo orden que tu INVENTARIO GENERAL: puedes copiar en Excel de <strong>EID a RAZA</strong> o
            de <strong>CATEGORIA a ESTADO REPRODUCTIVO</strong>, hacer clic en la primera celda de la columna aquí y pegar con Ctrl+V.
            Si copias también los títulos, la app revisa que cada columna caiga en su lugar. Nada se guarda hasta «Guardar cambios».
          </span>
          <button className="boton chico" onClick={() => { setAyuda(false); try { localStorage.setItem('ayuda-planilla', 'no'); } catch { /* sin almacenamiento */ } }}>Entendido</button>
        </div>
      )}
      {aviso && <div className={'aviso ' + (aviso.ok ? 'ok' : 'error')} onClick={() => setAviso(null)}>{aviso.texto}</div>}
    </>
  );

  const maxTropa = Math.max(1, ...porTropa.map(([, n]) => n));
  const selMover = seleccion.filter((id) => !ed.anulados.has(id));
  const nFiltros = Object.values(sel).filter((l) => l.length).length + (fechas.sinCorralDesde ? 1 : 0) + (fechas.partoDesde || fechas.partoHasta ? 1 : 0) + (fechas.secar ? 1 : 0) + (producto ? 1 : 0);
  const cabeza = (
    <section className="anim-cabeza">
      <div className="anim-total">
        <div className="fila" style={{ alignItems: 'baseline', gap: 10 }}>
          <h1>Animales</h1>
          <span className="suave">{vista === 'activos' ? 'De entrada se ven solo los activos' : vista === 'bajas' ? 'Muertes, descartes y ventas' : 'Activos y dados de baja'}</span>
        </div>
        <div className="anim-numero">
          <span className="numero-grande">{num(vista === 'activos' ? cuenta.activos : vista === 'bajas' ? cuenta.bajas : cuenta.todos)}</span>
          <span className="t">{vista === 'activos' ? 'animales activos' : vista === 'bajas' ? 'dados de baja' : 'animales en total'}</span>
        </div>
        <span className="anim-sub">{num(cuenta.hembras)} hembras · {num(cuenta.machos)} machos · {num(cuenta.tropas)} tropas · {num(cuenta.bajas)} dados de baja</span>
        <div className="vista-seg" role="group" aria-label="Qué animales ver">
          {([['activos', 'Activos', cuenta.activos], ['bajas', 'Dados de baja', cuenta.bajas], ['todos', 'Todos', cuenta.todos]] as [Vista, string, number][]).map(([v, t, n]) => (
            <button key={v} type="button" className={vista === v ? 'activo' : ''} aria-pressed={vista === v} onClick={() => { setVista(v); if (v === 'activos') setSel({ ...sel, estados: [] }); }}>
              {t} <span className="n">{num(n)}</span>
            </button>
          ))}
        </div>
        <div className="anim-acciones">
          <button className={'boton chico' + (verFiltros ? ' activo' : '')} onClick={() => setVerFiltros(!verFiltros)} aria-expanded={verFiltros}>
            Filtros{nFiltros ? ` (${num(nFiltros)})` : ''} {verFiltros ? '▴' : '▾'}
          </button>
          <BotonExcel texto={`Exportar Excel (${num(filtradas.length)})`} armar={() => ({
            nombre: nombreArchivo('Animales' + (vista === 'bajas' ? ' dados de baja' : vista === 'activos' ? ' activos' : ''), datos.hoy),
            datos: excelAnimales({
              hoy: datos.hoy,
              vista: vista === 'bajas' ? 'Dados de baja' : vista === 'activos' ? 'Activos' : 'Todos',
              filtros: [textoFiltros, q.trim() ? `Búsqueda «${q.trim()}»` : '', solo === 'revisar' ? 'Solo para revisar' : solo === 'cambios' ? 'Solo con cambios sin guardar' : ''].filter(Boolean).join(' · '),
              columnas: columnas.map((c) => ({ clave: c.clave, titulo: c.titulo, ancho: c.ancho })),
              filas: filtradas.map((a) => columnas.map((c) => c.texto(a))),
              animales: filtradas,
            }),
          })} />
          <button className="boton chico" disabled={!selMover.length} onClick={() => { setDestino(''); setDialogo('mover'); }} title="Selecciona filas en la planilla (clic en el N.º, Mayús+clic para varias)">
            Mover {selMover.length > 1 ? `${num(selMover.length)} seleccionados` : 'a otra tropa'}…
          </button>
          <button className="boton chico primario" onClick={() => setNuevo(true)}>+ Nuevo animal</button>
          <BotonTrabajoAislado datos={datos} recargar={recargar} competencia={competenciaDe('animales')!} />
          <BotonResumenHato datos={datos} texto="Resumen en imagen" />
        </div>
      </div>
      <div className="anim-tropas">
        <div className="cabeza"><span className="etiqueta-seccion">Por tropa (lote)</span><span className="sub">Toca una barra para ver solo esa tropa.</span></div>
        <div className="barras-tropa">
          {porTropa.map(([l, n]) => {
            const solo1 = sel.lotes.length === 1 && sel.lotes[0] === l;
            return (
              <button key={l} className={solo1 ? 'sel' : sel.lotes.length && !sel.lotes.includes(l) ? 'apagada' : ''} onClick={() => soloEsta('lotes', l)} title={solo1 ? 'Ver todas las tropas' : 'Ver solo esta tropa'}>
                <span className="t">{l === VACIAS ? 'Sin tropa' : l}</span>
                <span className="barra"><span style={{ width: `${Math.round((n * 100) / maxTropa)}%`, background: colorDeTropa(l) }} /></span>
                <span className="n">{num(n)}</span>
              </button>
            );
          })}
          {!porTropa.length && <span className="suave">Ningún animal con estos filtros.</span>}
        </div>
      </div>
    </section>
  );
  const panelFiltros = verFiltros && (
    <section className="anim-filtros">
      <div className="fechas">
        <label>Sin venir al corral desde<input type="date" value={fechas.sinCorralDesde} onChange={(e) => setFechas({ ...fechas, sinCorralDesde: e.currentTarget.value })} /></label>
        <label>Parto probable desde<input type="date" value={fechas.partoDesde} onChange={(e) => setFechas({ ...fechas, partoDesde: e.currentTarget.value })} /></label>
        <label>hasta<input type="date" value={fechas.partoHasta} onChange={(e) => setFechas({ ...fechas, partoHasta: e.currentTarget.value })} /></label>
        <span className="para-secar">
          <button type="button" className={'boton chico' + (fechas.secar ? ' activo' : '')} onClick={() => setFechas({ ...fechas, secar: fechas.secar ? '' : '7' })} title="Vacas de ordeño o de LECHERIA que todavía no están secas, preñadas y con esos meses o más de gestación">Para secar</button>
          {fechas.secar && <label>desde<input value={fechas.secar} inputMode="decimal" aria-label="Meses de gestación para secar" style={{ width: 52 }} onChange={(e) => setFechas({ ...fechas, secar: e.currentTarget.value })} />meses</label>}
        </span>
        {producto && (
          <span className="pill por">Recibieron «{producto.texto}»{producto.desde ? ` desde el ${fmt(producto.desde)}` : ''} <button className="quitar" onClick={() => setProducto(null)} aria-label="Quitar el filtro del producto">×</button></span>
        )}
        <span style={{ flex: 1 }} />
        <button className="boton chico" onClick={quitarFiltros} disabled={!hayFiltrosPanel}>Limpiar filtros</button>
      </div>
      <div className="grupos-filtro">
        {GRUPOS.filter((g) => g.k !== 'estados' || vista !== 'activos').map((g) => {
          const ops = opciones.get(g.k) ?? [];
          const todo = !sel[g.k].length;
          const marcadas = todo ? ops.length : sel[g.k].filter((x) => x !== NINGUNO).length;
          return (
            <div key={g.k} className={'grupo-filtro' + (todo ? '' : ' activo')}>
              <div className="cab"><strong>{g.t}</strong><span>{todo ? 'todas' : `${num(marcadas)} de ${num(ops.length)}`}</span></div>
              <label className="opcion-filtro todo"><input type="checkbox" checked={todo} onChange={() => setSel({ ...sel, [g.k]: todo ? [NINGUNO] : [] })} />Seleccionar todo</label>
              <div className="opciones">
                {ops.map(([v, n]) => (
                  <div key={v} className="opcion">
                    <label className="opcion-filtro"><input type="checkbox" checked={todo || sel[g.k].includes(v)} onChange={() => marcar(g.k, v)} /><span className="v">{v}</span><span className="n">{num(n)}</span></label>
                    <button type="button" className="solo" onClick={() => soloEsta(g.k, v)} title="Solo esta">Solo</button>
                  </div>
                ))}
                {!ops.length && <span className="suave">—</span>}
              </div>
            </div>
          );
        })}
      </div>
      <span className="suave">Como en Excel: todo marcado = sin filtro; desmarca lo que no quieras ver o toca «solo». «{VACIAS}» son las celdas en blanco. Los filtros de cada columna de la planilla (▾) siguen funcionando encima de estos.</span>
    </section>
  );
  const banda = (hayFiltrosPanel || q.trim() || solo) && (
    <div className="banda-filtro">
      <strong>{num(filtradas.length)}</strong> {filtradas.length === 1 ? 'animal' : 'animales'} en el rango
      {textoFiltros && <span className="txt"> · {textoFiltros}</span>}
      {q.trim() && <span className="txt"> · Búsqueda «{q.trim()}»</span>}
      {hayFiltrosPanel && <button className="boton chico" onClick={quitarFiltros}>Quitar filtros</button>}
    </div>
  );

  const dialogoNuevo = nuevo && (
    <NuevoAnimal datos={datos} cerrar={() => setNuevo(false)} creado={async (a) => {
      await recargar();
      setNuevo(false);
      // se ve de inmediato: vista de activos, sin otros filtros y buscando su identificación
      quitarFiltros(); setVista('activos'); setSolo('');
      setQ(a.eid || a.ternero || a.lomo);
      setAviso({ ok: true, texto: `Animal guardado: ${a.eid || a.ternero || a.lomo} · ${a.raza} · ${a.categoria} · tropa ${a.lote}. Se muestra abajo; borra la búsqueda para ver a todos.` });
    }} />
  );
  return (
    <div className="animales">
      {dialogoNuevo}
      <div className="izquierda">
        {cabeza}
        {panelFiltros}
        {banda}
        <Planilla<Animal>
          filas={filas}
          columnas={columnas}
          marca={marca}
          filtroExterno={filtro}
          claveFiltroExterno={claveFiltro}
          version={version}
          crearFila={crearFila}
          escribir={escribir}
          deshacer={edicion.deshacer}
          rehacer={edicion.rehacer}
          alCambiarFilaActiva={(a) => { setActiva(a); if (fichaId && a) setFichaId(a.id); }}
          alAbrirFicha={(a) => setFichaId(a.id)}
          alEditar={editar ? (a) => editar(a.id) : undefined}
          alCambiarSeleccion={setSeleccion}
          esTituloConocido={esTituloConocido}
          barra={barra}
        />
      </div>
      {fichaAnimal && (
        <Ficha
          animal={fichaAnimal}
          alertas={alertas.get(fichaAnimal.id) ?? []}
          asocebu={datos.asocebu}
          importaciones={datos.importaciones}
          madre={madreDe(fichaAnimal)}
          pendiente={ed.cambios.has(fichaAnimal.id) || !base.has(fichaAnimal.id)}
          cerrar={() => setFichaId(null)}
          eventos={eventosFicha}
          toros={indiceTorosFicha}
          sanidad={sanidadFicha}
          productos={datos.productos}
          trabajos={trabajosFicha}
        />
      )}
      {dialogo === 'guardar' && (
        <div className="dialogo-fondo">
          <div className="dialogo">
            <h2>Guardar los cambios</h2>
            <ul>
              {pend.celdas > 0 && <li>{num(pend.celdas)} datos cambiados en {num(pend.animales)} animales.</li>}
              {pend.nuevos > 0 && <li>{num(pend.nuevos)} animales nuevos (los que no tengan funciones toman las que corresponden por categoría y lote).</li>}
              {pend.anulados > 0 && <li>{num(pend.anulados)} animales anulados: no se borran, dejan de verse y quedan en la base.</li>}
            </ul>
            {pend.invalidas > 0 && (
              <div className="aviso error">{num(pend.invalidas)} celdas en rojo no se entendieron: esas no se guardan y siguen marcadas para que las corrijas.</div>
            )}
            {pend.conError > 0 && (
              <div className="aviso atencion">{num(pend.conError)} animales tienen datos que no cuadran (por ejemplo, arete ASOCEBÚ en una raza que no es Girolando). Se guardan igual; puedes verlos con «Con algo por revisar».</div>
            )}
            <span className="suave">Antes de guardar no hace falta respaldo: cada cambio queda registrado con su valor anterior y el respaldo diario sigue.</span>
            <div className="fila" style={{ justifyContent: 'flex-end', gap: 8 }}>
              <button className="boton" onClick={() => setDialogo(null)} disabled={guardando}>Volver</button>
              <button className="boton primario" onClick={guardar} disabled={guardando}>{guardando ? 'Guardando…' : 'Guardar'}</button>
            </div>
          </div>
        </div>
      )}
      {dialogo === 'pegar' && (
        <PegarConIdentificacion
          filas={filas.filter((a) => !ed.anulados.has(a.id))}
          columnas={columnas}
          crearFila={crearFila}
          cerrar={() => setDialogo(null)}
          aplicar={(ops, nuevas) => {
            const r = escribir(ops, nuevas);
            setSolo('cambios');
            setQ('');
            setAviso({
              ok: r.errores === 0,
              texto: `Listo: ${num(r.cambiaron)} datos distintos a los de la app quedaron en amarillo` +
                (nuevas.length ? `, ${num(nuevas.length)} animales nuevos` : '') +
                (r.errores ? `, ${num(r.errores)} celdas en rojo por revisar` : '') +
                '. Ahora ves solo las filas con cambios. Revisa y toca «Guardar cambios», o «Descartar».',
            });
            setDialogo(null);
          }}
        />
      )}
      {dialogo === 'mover' && (
        <div className="dialogo-fondo">
          <div className="dialogo">
            <h2>Mover {num(selMover.length)} {selMover.length === 1 ? 'animal' : 'animales'} a otra tropa</h2>
            <span className="muted">Pasan al lote:</span>
            <div className="fila" style={{ gap: 6, flexWrap: 'wrap' }}>
              {lotes.map((l) => (
                <button key={l} type="button" className={'boton-tropa' + (destino === l ? ' sel' : '')} style={{ '--c': colorDeTropa(l) } as CSSProperties} onClick={() => setDestino(l)}>{l}</button>
              ))}
            </div>
            <label className="campo-texto">O escribe una tropa nueva
              <input value={destino} onChange={(e) => setDestino(e.currentTarget.value.toUpperCase())} list="opciones-lote" placeholder="Nombre de la tropa" />
            </label>
            {destino.trim() && (
              <div className="lista-mover">
                {selMover.slice(0, 6).map((id) => { const a = filas.find((x) => x.id === id); return a ? <div key={id}><strong>{identificacionDe(a)}</strong> <Etiqueta color={colorDeTropa(a.lote)}>{a.lote || 'sin tropa'}</Etiqueta> → <Etiqueta color={colorDeTropa(destino.trim())}>{destino.trim()}</Etiqueta></div> : null; })}
                {selMover.length > 6 && <span className="suave">Y {num(selMover.length - 6)} más</span>}
              </div>
            )}
            <span className="suave">El cambio queda en amarillo en la planilla: se guarda con «Guardar cambios», con el lote anterior registrado.</span>
            <div className="fila" style={{ justifyContent: 'flex-end', gap: 8 }}>
              <button className="boton" onClick={() => setDialogo(null)}>Cancelar</button>
              <button className="boton primario" disabled={!destino.trim()} onClick={() => {
                const r = escribir(selMover.map((id) => ({ id, clave: 'lote', texto: destino.trim() })), []);
                setAviso({ ok: true, texto: `${num(r.cambiaron)} ${r.cambiaron === 1 ? 'animal pasa' : 'animales pasan'} a ${destino.trim()} (en amarillo, sin guardar). Revisa y toca «Guardar cambios».` });
                setDialogo(null);
              }}>Confirmar el movimiento</button>
            </div>
          </div>
        </div>
      )}
      {dialogo === 'descartar' && (
        <div className="dialogo-fondo">
          <div className="dialogo">
            <h2>¿Descartar los cambios sin guardar?</h2>
            <p className="muted" style={{ margin: 0 }}>La planilla vuelve a como está en la base. Esto no se puede deshacer.</p>
            <div className="fila" style={{ justifyContent: 'flex-end', gap: 8 }}>
              <button className="boton" onClick={() => setDialogo(null)}>Volver</button>
              <button className="boton primario" onClick={() => { edicion.reiniciar(); setVersion((v) => v + 1); setDialogo(null); }}>Descartar</button>
            </div>
          </div>
        </div>
      )}
      {dialogo === 'anular' && (
        <div className="dialogo-fondo">
          <div className="dialogo">
            <h2>Anular {num(selAnular.length)} {selAnular.length === 1 ? 'animal' : 'animales'}</h2>
            <p className="muted" style={{ margin: 0 }}>
              Úsalo para filas creadas por error. Al guardar dejan de verse, pero no se borran: quedan en la base con el registro de quién y cuándo.
              Para un animal muerto o vendido, cambia su Estado.
            </p>
            <div className="fila" style={{ justifyContent: 'flex-end', gap: 8 }}>
              <button className="boton" onClick={() => setDialogo(null)}>Volver</button>
              <button className="boton primario" onClick={() => { edicion.empujar((x) => anularFilas(x, selAnular)); setDialogo(null); }}>Marcar para anular</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
