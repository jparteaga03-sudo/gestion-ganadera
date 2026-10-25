// «Preguntar a la app» (como en el boceto): una pregunta en castellano se convierte en un filtro de animales. La app no
// inventa cifras: entiende la pregunta, muestra qué entendió y calcula con sus propios datos. Si no entiende, lo dice.
// Reglas puras: la pantalla arma el contexto (tropas, productos, última vez en el corral…).
import { estaPrenada } from './alertas.ts';
import { CATEGORIAS, RAZAS_APP, aplicaRepro, carimboDe } from './campos.ts';
import type { Fecha } from './texto.ts';
import { fmt, partes, sumarDias } from './texto.ts';

/** Grupo reproductivo con que se filtra (el detalle IATF / FIV / TE sigue en la columna). */
export type GrupoRepro = 'Preñada' | 'Vacía' | 'Pendiente de confirmación' | 'Sin dato' | 'No aplica';
export const GRUPOS_REPRO: GrupoRepro[] = ['Preñada', 'Vacía', 'Pendiente de confirmación', 'Sin dato', 'No aplica'];

export function grupoRepro(a: { estadoRepro: string; fechaServicio: string | null; sexo?: string; categoria?: string }): GrupoRepro {
  // lactantes, destetes y machos no son vacías ni preñadas
  if (a.sexo !== undefined && a.categoria !== undefined && !aplicaRepro({ sexo: a.sexo, categoria: a.categoria })) return 'No aplica';
  if (estaPrenada(a.estadoRepro)) return 'Preñada';
  if (/pendiente/i.test(a.estadoRepro)) return 'Pendiente de confirmación';
  if (/vac/i.test(a.estadoRepro)) return 'Vacía';
  if (a.fechaServicio) return 'Pendiente de confirmación';
  return 'Sin dato';
}

export const ALERTA_DESCARTE = 'Candidata a descarte';

export interface FiltroPregunta {
  lotes: string[];
  categorias: string[];
  sexos: string[];
  razas: string[];
  repro: GrupoRepro[];
  /** Carimbo (año de nacimiento), como texto: «2022». */
  carimbos: string[];
  /** Tipo de registro: Tradicional, L.A., Holstein (ASOCRALE) o Sin registro. */
  registros: string[];
  funciones: string[];
  /** Tipos de alerta (como los cuenta INICIO) y «Candidata a descarte». */
  alertas: string[];
  /** Vacío = solo activos; si no, los estados pedidos (Muerto, Vendido, Descarte…). */
  estados: string[];
  sinCorralDesde: Fecha | null;
  partoDesde: Fecha | null;
  partoHasta: Fecha | null;
  /** Producto sanitario recibido (texto normalizado) y desde cuándo. */
  producto: string | null;
  productoTexto: string;
  productoDesde: Fecha | null;
}

export const filtroVacio = (): FiltroPregunta => ({
  lotes: [], categorias: [], sexos: [], razas: [], repro: [], carimbos: [], registros: [], funciones: [], alertas: [], estados: [],
  sinCorralDesde: null, partoDesde: null, partoHasta: null, producto: null, productoTexto: '', productoDesde: null,
});

export interface ContextoPregunta {
  hoy: Fecha;
  /** Todas las tropas (lotes) con animales. */
  lotes: string[];
  /** Nombres de los productos sanitarios (catálogo y aplicaciones). */
  productos: string[];
}

export interface Interpretacion {
  ok: boolean;
  /** «animales»: una lista filtrada; «tropas»: cuántas tropas hay. */
  tipo: 'animales' | 'tropas';
  filtro: FiltroPregunta;
  /** Lo que entendí, en palabras. */
  entendi: string;
  /** Pidió una lista («cuáles», «dame», «muéstrame»…), no solo cuántos. */
  quiereLista: boolean;
}

export const AYUDA_PREGUNTA = 'Puedo responder sobre tropas, estado reproductivo (preñadas, vacías, pendientes de diagnóstico), categoría, sexo, raza, registro, funciones, alertas, candidatas a descarte, partos próximos, productos recibidos, asistencia al corral y bajas.';

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const MESES_CORTOS: Record<string, number> = { ene: 0, feb: 1, mar: 2, abr: 3, may: 4, jun: 5, jul: 6, ago: 7, sep: 8, set: 8, setiembre: 8, oct: 9, nov: 10, dic: 11 };

/** Minúsculas, sin tildes (la ñ queda como n), sin puntos ni signos: «¿L.A. VACÍAS?» → «la vacias». */
export function normalizarPregunta(t: string): string {
  return t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\./g, '').replace(/[¿?¡!,;:"«»()]/g, ' ').replace(/\s+/g, ' ').trim();
}

const pad = (n: number) => String(n).padStart(2, '0');
const fechaYMD = (y: number, m: number, d: number): Fecha => `${y}-${pad(m + 1)}-${pad(d)}`;
const finDeMes = (y: number, m: number) => new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
function mesDe(w: string): number {
  const i = MESES.indexOf(w);
  if (i >= 0) return i;
  return MESES_CORTOS[w] ?? -1;
}

/** Fecha de una expresión del pasado: «septiembre», «el 15 de agosto», «15/08», «30 días», «2 meses», «un mes». */
function fechaPasada(txt: string, hoy: Fecha): Fecha | null {
  const [y0, m0] = partes(hoy);
  const t = txt.trim().replace(/^(el|la|de) /, '');
  let m = t.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  m = t.match(/^(\d{1,2})[/-](\d{1,2})(?:[/-](\d{2,4}))?/);
  if (m) {
    const y = m[3] ? (m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3])) : y0;
    return fechaYMD(y, Number(m[2]) - 1, Number(m[1]));
  }
  m = t.match(/^(\d{1,2}) de ([a-z]+)(?: (?:de |del )?(\d{4}))?/);
  if (m && mesDe(m[2]) >= 0) {
    const mi = mesDe(m[2]);
    const y = m[3] ? Number(m[3]) : mi + 1 > m0 ? y0 - 1 : y0;
    return fechaYMD(y, mi, Number(m[1]));
  }
  m = t.match(/^([a-z]+)(?: (?:de |del )?(\d{4}))?/);
  if (m && mesDe(m[1]) >= 0) {
    const mi = mesDe(m[1]);
    const y = m[2] ? Number(m[2]) : mi + 1 > m0 ? y0 - 1 : y0;
    return fechaYMD(y, mi, 1);
  }
  m = t.match(/^(\d+) dias?/);
  if (m) return sumarDias(hoy, -Number(m[1]));
  m = t.match(/^(\d+) semanas?/);
  if (m) return sumarDias(hoy, -7 * Number(m[1]));
  if (/^(un|1) mes/.test(t)) return sumarDias(hoy, -30);
  m = t.match(/^(\d+) meses/);
  if (m) return sumarDias(hoy, -30 * Number(m[1]));
  if (/^(un|1) ano/.test(t)) return sumarDias(hoy, -365);
  return null;
}

const quitarPalabras = (q: string, txt: string) => q.split(txt).join(' ').replace(/\s+/g, ' ');

/** Ejemplos para tocar (como en el boceto), con una tropa que exista. */
export function ejemplosPregunta(lotes: string[]): string[] {
  const l = lotes.find((x) => /vac/i.test(x)) ?? lotes[0] ?? 'L.A. VACIAS';
  return [
    `¿Cuántas vacas del ${l} no vienen al corral desde septiembre?`,
    `¿Cuáles son las candidatas a descarte en ${l}?`,
    '¿Cuántas preñadas van a parir en noviembre?',
    '¿Qué animales recibieron Aftosa este año?',
    '¿Cuántos destetes hay?',
  ];
}

export function interpretarPregunta(pregunta: string, ctx: ContextoPregunta): Interpretacion {
  const f = filtroVacio();
  const fallo = (entendi: string): Interpretacion => ({ ok: false, tipo: 'animales', filtro: f, entendi, quiereLista: false });
  const q0 = pregunta.trim();
  if (!q0) return fallo('Escribe una pregunta o toca uno de los ejemplos. ' + AYUDA_PREGUNTA);
  let q = ' ' + normalizarPregunta(q0) + ' ';
  const quita = (txt: string) => { q = quitarPalabras(q, txt); };
  const [y0, m0] = partes(ctx.hoy);
  // carimbo (año de nacimiento): «carimbo 2022», «carimbo 22», «nacidas en 2023» (se lee primero y se quita)
  for (const m of [...q.matchAll(/ (?:carimbos? (?:de )?|nacid[oa]s? (?:en|el) (?:(?:el )?ano )?)(\d{4}|\d{2})(?= )/g)]) {
    const y = m[1].length === 2 ? '20' + m[1] : m[1];
    if (!f.carimbos.includes(y)) f.carimbos.push(y);
    quita(m[0] + ' ');
  }

  // ¿cuántas tropas?
  if (/ (cuantas tropas|cuantos lotes|que tropas|cuales tropas|cuales son las tropas|lista de tropas) /.test(q)) {
    return { ok: true, tipo: 'tropas', filtro: f, entendi: 'Tropas con animales activos', quiereLista: true };
  }

  // tropas (los nombres más largos primero)
  const lotes = [...new Set(ctx.lotes.filter(Boolean))].sort((a, b) => b.length - a.length);
  const genericas = new Set(['prenadas', 'prenada', 'vacias', 'vacia', 'vacas', 'destete', 'destetes', 'toros', 'torillos', 'donantes', 'receptoras', 'brucelosis', 'lecheria', 'ordeno', 'terneros', 'terneras', 'machos', 'hembras', 'descarte', 'descartes', 'candidatas', 'bajas', 'muertos', 'vendidos']);
  for (const l of lotes) {
    const ln = normalizarPregunta(l);
    if (!ln) continue;
    const pal = ln.split(' ').filter((w) => w !== 'lote' && w !== 'tropa' && w.length > 2);
    const w = pal.length === 1 ? pal[0] : '';
    // un nombre de una sola palabra común («VACIAS», «DESTETES») solo cuenta con «tropa» o «lote» delante
    const comun = !ln.includes(' ') && genericas.has(ln);
    const conPrefijo = [' lote ' + ln + ' ', ' tropa ' + ln + ' ', ' tropa de ' + ln + ' ', ' lote de ' + ln + ' ', ...(w ? [' lote ' + w + ' ', ' tropa ' + w + ' ', ' tropa de ' + w + ' '] : [])];
    const hit = conPrefijo.some((x) => q.includes(x)) || (!comun && q.includes(' ' + ln + ' ')) || (!!w && !genericas.has(w) && w !== ln && q.includes(' ' + w + ' '));
    if (!hit) continue;
    f.lotes.push(l);
    for (const x of conPrefijo) quita(x);
    quita(' ' + ln + ' ');
    if (w && !genericas.has(w)) quita(' ' + w + ' ');
  }

  // estados de baja
  if (/ (muert[oa]s?|murieron|murio) /.test(q)) f.estados.push('Muerto');
  if (/ (vendid[oa]s?|ventas?|se vendieron) /.test(q)) f.estados.push('Vendido');
  if (/ (descartad[oa]s|dados? de baja por descarte) /.test(q)) f.estados.push('Descarte');
  if (/ (bajas|dados? de baja|dadas? de baja) /.test(q) && !f.estados.length) f.estados.push('Muerto', 'Vendido', 'Descarte');

  // sin venir al corral desde …
  const mAsis = q.match(/ (no vienen|no han venido|sin venir|no vinieron|no pasan|no pasaron|no vino|no viene|no ha venido|sin pasar|no entran?|no entraron)[a-z ]*? (desde hace|desde|hace) ((?:el |la |de )?(?:\d{1,2}[/-]\d{1,2}(?:[/-]\d{2,4})?|\d{1,2} de [a-z]+(?: (?:de |del )?\d{4})?|\d+ (?:dias?|semanas?|meses)|(?:un|1) (?:mes|ano)|[a-z]+(?: (?:de |del )?\d{4})?))/);
  if (mAsis) {
    const fx = fechaPasada(mAsis[3], ctx.hoy);
    if (fx) { f.sinCorralDesde = fx; quita(mAsis[0]); }
  }

  // alertas (antes que «pendiente» y «descarte»)
  if (/ raza pendiente /.test(q)) { f.alertas.push('Raza pendiente'); quita(' raza pendiente '); }
  if (/ (paradero|desconocid[oa]s?|no se sabe donde) /.test(q)) f.alertas.push('Paradero por confirmar');
  if (/ (ternero|chip)s? repetid/.test(q)) f.alertas.push(/ chip/.test(q) ? 'Chip repetido' : 'N.º de ternero repetido');
  const atrasado = / partos? atrasad| atrasad[oa]s? (en el|para el|al) parto| pasad[oa]s? de (la )?fecha /.test(q);
  if (atrasado) f.alertas.push('Parto atrasado');
  if (/ candidat/.test(q) || (/ descarte /.test(q) && !f.estados.includes('Descarte'))) f.alertas.push(ALERTA_DESCARTE);

  // partos próximos
  if (!atrasado && / (parir|parto|partos|paren|parira|pariran|pare) /.test(q)) {
    f.repro.push('Preñada');
    let a = ctx.hoy, b = sumarDias(ctx.hoy, 30);
    const mm = [...q.matchAll(/ (?:en|de|para|durante|hasta) ([a-z]+)(?: (?:de |del )?(\d{4}))?(?= )/g)].find((x) => mesDe(x[1]) >= 0);
    const mi = mm ? mesDe(mm[1]) : -1;
    const mp = q.match(/ (?:proxim[oa]s?|siguientes|en|dentro de) (\d+) dias /);
    if (mi >= 0) {
      const y = mm![2] ? Number(mm![2]) : mi + 1 < m0 ? y0 + 1 : y0;
      a = fechaYMD(y, mi, 1);
      b = fechaYMD(y, mi, finDeMes(y, mi));
    } else if (/ este mes /.test(q)) {
      a = fechaYMD(y0, m0 - 1, 1);
      b = fechaYMD(y0, m0 - 1, finDeMes(y0, m0 - 1));
    } else if (/ (el )?(proximo|siguiente) mes /.test(q)) {
      const y = m0 === 12 ? y0 + 1 : y0, mx = m0 % 12;
      a = fechaYMD(y, mx, 1);
      b = fechaYMD(y, mx, finDeMes(y, mx));
    } else if (mp) b = sumarDias(ctx.hoy, Number(mp[1]));
    else if (/ esta semana /.test(q)) b = sumarDias(ctx.hoy, 7);
    f.partoDesde = a;
    f.partoHasta = b;
  }

  // estado reproductivo
  if (!f.repro.length && !atrasado) {
    if (/ prenad/.test(q)) f.repro.push('Preñada');
    if (/ vacias? /.test(q)) f.repro.push('Vacía');
    if (/ pendientes? (de )?(diagnostico|diagnosticar|ecografia|tacto|confirmacion|confirmar)/.test(q) || / sin diagnostic/.test(q) || / (servidas|inseminadas) sin /.test(q)) f.repro.push('Pendiente de confirmación');
  }

  // categorías, sexo, razas, funciones
  const CAT: [RegExp, string][] = [
    [/ destetes? /, 'Destete'], [/ (ternero|ternera)s? /, 'Destete'], [/ (ternero|ternera)s? /, 'Lactante'], [/ lactantes? /, 'Lactante'],
    [/ (nulipara|vaquilla|vaquillona)s? /, 'Nulípara'], [/ primiparas? /, 'Primípara'], [/ multiparas? /, 'Multípara'], [/ torillos? /, 'Torillo'], [/ toros? /, 'Toro'],
    [/ por definir /, 'Por definir'],
  ];
  for (const [r, c] of CAT) if (r.test(q) && !f.categorias.includes(c) && CATEGORIAS.includes(c)) f.categorias.push(c);
  if (/ machos? /.test(q)) f.sexos.push('Macho');
  if (/ (hembras?|vacas?) /.test(q)) f.sexos.push('Hembra');
  for (const r of [...RAZAS_APP].filter((x) => x !== 'Pendiente').sort((a, b) => b.length - a.length)) {
    const rn = normalizarPregunta(r);
    if (q.includes(' ' + rn + ' ') || q.includes(' ' + rn + 's ') || q.includes(' ' + rn + 'es ')) { f.razas.push(r); quita(' ' + rn + ' '); quita(' ' + rn + 's '); }
  }
  const FUN: [RegExp, string][] = [[/ donantes? /, 'Donante'], [/ receptoras? /, 'Receptora'], [/ (ordeno|ordenando|en produccion|lecheras?) /, 'Ordeño'], [/ reproductor(es)? /, 'Reproductor'], [/ engorde /, 'Engorde'], [/ vientres? /, 'Vientre']];
  for (const [r, x] of FUN) if (r.test(q)) f.funciones.push(x);

  const quiereLista = / (cuales|lista|listame|dame|muestrame|muestra|mostrar|quienes|que animales|que vacas|ver) /.test(q);

  // registro
  if (/ sin registro /.test(q)) f.registros.push('Sin registro');
  else if (/ (con registro|registrad[oa]s?) /.test(q)) f.registros.push('Tradicional', 'L.A.', 'Holstein (ASOCRALE)');
  if (/ (libro abierto|registro la) /.test(q) && !f.registros.includes('L.A.')) f.registros.push('L.A.');
  if (/ (tradicional(es)?|puros?|rgn|rgd) /.test(q)) { f.registros.length = 0; f.registros.push('Tradicional'); }
  if (/ asocrale /.test(q)) { f.registros.length = 0; f.registros.push('Holstein (ASOCRALE)'); }

  // productos recibidos
  const prods = new Map<string, string>();
  for (const p of ctx.productos) { const n = normalizarPregunta(p); if (n) prods.set(n, p); }
  const GEN_PROD = new Set(['vacuna', 'contra', 'dosis', 'refuerzo', 'aplicacion', 'prueba', 'tratamiento', 'desparasitante', 'vitamina', 'mineral', 'para', 'animales', 'bovina', 'bovino']);
  for (const [pn, p] of [...prods].sort((a, b) => b[0].length - a[0].length)) {
    const entero = q.includes(' ' + pn + ' ');
    const w = entero ? '' : pn.split(' ').find((x) => x.length > 3 && !GEN_PROD.has(x) && q.includes(' ' + x + ' ') && !(x === 'brucelosis' && !/ (vacun|recibi|aplica)/.test(q)));
    if (!entero && !w) continue;
    f.producto = entero ? pn : w!;
    f.productoTexto = entero ? p : w!.charAt(0).toUpperCase() + w!.slice(1);
    quita(' ' + f.producto + ' ');
    break;
  }
  if (f.producto) {
    if (/ este ano /.test(q)) f.productoDesde = `${y0}-01-01`;
    else if (/ (el )?ano pasado /.test(q)) f.productoDesde = `${y0 - 1}-01-01`;
    else {
      const mD = q.match(/ (desde hace|desde|hace|despues de|despues del) ((?:el |la |de )?[^ ]+(?: de [a-z]+| dias?| semanas?| meses?| mes| ano)?)/);
      if (mD) f.productoDesde = fechaPasada(mD[2], ctx.hoy);
    }
  }

  const esTotal = / (cuantos animales|cuantas cabezas|total del hato|cuantos hay en total|cuantos animales hay|todos los animales|el hato) /.test(q);
  const hayAlgo = ['lotes', 'categorias', 'sexos', 'razas', 'repro', 'carimbos', 'registros', 'funciones', 'alertas', 'estados'].some((k) => (f[k as keyof FiltroPregunta] as string[]).length)
    || f.sinCorralDesde || f.partoDesde || f.producto;
  if (!hayAlgo && !esTotal) return fallo(`No entendí la pregunta «${q0}». ${AYUDA_PREGUNTA} Prueba con uno de los ejemplos.`);
  return { ok: true, tipo: 'animales', filtro: f, entendi: textoFiltro(f), quiereLista };
}

const lista = (l: string[]) => (l.length <= 1 ? l.join('') : l.slice(0, -1).join(', ') + ' o ' + l[l.length - 1]);

/** El filtro en palabras: «Animales activos · tropa L.A. VACIAS · hembras · sin venir al corral desde el 01/09/2026». */
export function textoFiltro(f: FiltroPregunta): string {
  const p: string[] = [];
  if (f.lotes.length) p.push((f.lotes.length === 1 ? 'tropa ' : 'tropas ') + lista(f.lotes));
  if (f.categorias.length) p.push(lista(f.categorias.map((c) => c.toLowerCase())));
  if (f.sexos.length === 1) p.push(f.sexos[0] === 'Hembra' ? 'hembras' : 'machos');
  if (f.razas.length) p.push('raza ' + lista(f.razas));
  if (f.repro.length) p.push(lista(f.repro.map((r) => (r === 'Preñada' ? 'preñadas' : r === 'Vacía' ? 'vacías' : r.toLowerCase()))));
  if (f.carimbos.length) p.push('carimbo ' + lista(f.carimbos));
  if (f.registros.length) p.push('registro ' + lista(f.registros));
  if (f.funciones.length) p.push('función ' + lista(f.funciones.map((x) => x.toLowerCase())));
  if (f.alertas.length) p.push(lista(f.alertas.map((x) => x.toLowerCase())));
  if (f.partoDesde && f.partoHasta) p.push(`parto probable del ${fmt(f.partoDesde)} al ${fmt(f.partoHasta)}`);
  if (f.sinCorralDesde) p.push(`sin venir al corral desde el ${fmt(f.sinCorralDesde)}`);
  if (f.producto) p.push(`recibieron «${f.productoTexto}»` + (f.productoDesde ? ` desde el ${fmt(f.productoDesde)}` : ''));
  const base = !f.estados.length ? 'Animales activos' : f.estados.length === 3 ? 'Animales dados de baja' : 'Animales con estado ' + lista(f.estados.map((e) => e.toLowerCase()));
  return [base, ...p].join(' · ') || base;
}

export interface AnimalPregunta {
  estado: string;
  lote: string;
  categoria: string;
  sexo: string;
  raza: string;
  estadoRepro: string;
  fechaServicio: string | null;
  partoProbable: string | null;
  nacimiento?: string | null;
  carimbo?: number | null;
  tipoRegistro: string;
  funciones: string[];
}

/** Lo que no está en el animal: la última vez en el corral, los productos recibidos y sus alertas. */
export interface ExtraPregunta {
  ultimaVez: Fecha | null;
  productos: { producto: string; fecha: Fecha | null }[];
  /** Tipos de alerta (y «Candidata a descarte»). */
  alertas: string[];
}

export function cumplePregunta(a: AnimalPregunta, f: FiltroPregunta, x: ExtraPregunta): boolean {
  if (f.estados.length ? !f.estados.includes(a.estado) : a.estado !== 'Activo') return false;
  if (f.lotes.length && !f.lotes.includes(a.lote)) return false;
  if (f.categorias.length && !f.categorias.includes(a.categoria)) return false;
  if (f.sexos.length && !f.sexos.includes(a.sexo)) return false;
  if (f.razas.length && !f.razas.includes(a.raza)) return false;
  if (f.repro.length && !f.repro.includes(grupoRepro(a))) return false;
  if (f.carimbos.length && !f.carimbos.includes(String(carimboDe({ carimbo: a.carimbo, nacimiento: a.nacimiento ?? null }) ?? ''))) return false;
  if (f.registros.length && !f.registros.includes(a.tipoRegistro || 'Sin registro')) return false;
  if (f.funciones.length && !f.funciones.some((fn) => a.funciones.includes(fn))) return false;
  if (f.alertas.length && !f.alertas.some((t) => x.alertas.includes(t))) return false;
  if (f.partoDesde && (!a.partoProbable || a.partoProbable < f.partoDesde)) return false;
  if (f.partoHasta && (!a.partoProbable || a.partoProbable > f.partoHasta)) return false;
  if (f.sinCorralDesde && x.ultimaVez && x.ultimaVez >= f.sinCorralDesde) return false;
  if (f.producto) {
    const p = f.producto;
    if (!x.productos.some((e) => normalizarPregunta(e.producto).includes(p) && (!f.productoDesde || (e.fecha !== null && e.fecha >= f.productoDesde)))) return false;
  }
  return true;
}
