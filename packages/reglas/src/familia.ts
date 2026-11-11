// Familia de cada animal: madre (la que lo parió o la receptora), donante (madre genética en FIV), hijos, ternero al
// pie y método de concepción. Reglas puras; el enlace sigue las del importador: chip de 15 números, últimos 4 entre las
// hembras adultas, lomo único; la donante por su registro (RGN, RGD, L.A. o arete ASOCEBÚ).
import { regNorm } from './texto.ts';

export interface AnimalFamilia {
  id: string;
  eid: string;
  eid4: string;
  lomo: string;
  rgn: string;
  rgd: string;
  la: string;
  areteA: string;
  sexo: string;
  categoria: string;
  lote: string;
  estado: string;
  nacimiento: string | null;
  madreEid: string;
  madreLid: string;
  donante: string;
  padre: string;
  raza: string;
  /** Se separó de su madre al nacer (para llevarla a lechería): no cuenta como ternero al pie. */
  separadoMadre?: boolean;
}

export interface Familia {
  /** Madre que lo parió (o receptora en FIV / TE). */
  madreId: Map<string, string>;
  /** Donante (madre genética) en FIV. */
  donanteId: Map<string, string>;
  /** Hijos paridos por cada vaca (como madre o receptora). */
  hijosParidos: Map<string, string[]>;
  /** Hijos genéticos de cada donante (FIV). */
  hijosGeneticos: Map<string, string[]>;
  /**
   * v0.9.22: crías cuya madre se encontró aunque en el Excel está mal escrita (un número distinto en el chip, o un
   * registro en la columna del lomo). `escrito` = lo que dice el Excel; `como` = por qué se enlazó.
   */
  madreCorregida: Map<string, { escrito: string; como: string }>;
}

const ADULTAS = new Set(['Nulípara', 'Primípara', 'Multípara']);
const esAdulta = (a: AnimalFamilia) => a.sexo === 'Hembra' && (ADULTAS.has(a.categoria) || (!!a.categoria && a.categoria !== 'Lactante' && a.categoria !== 'Destete'));
const soloDigitos = (x: string) => x.replace(/\D/g, '');

/** Dos chips de 15 números que se diferencian en un solo número (el 982 escrito 984 o 985, un número cambiado…). */
export function unNumeroDistinto(a: string, b: string): boolean {
  if (a.length !== 15 || b.length !== 15 || a === b) return false;
  let d = 0;
  for (let i = 0; i < 15; i++) if (a[i] !== b[i] && ++d > 1) return false;
  return d === 1;
}

/**
 * Puede ser la madre de esta cría: hembra adulta y, si se saben las dos fechas de nacimiento, al menos 18 meses mayor.
 * Se usa solo cuando la madre está mal escrita (para no enlazar con cualquiera).
 */
export function madrePosible(m: AnimalFamilia, cria: AnimalFamilia): boolean {
  if (m.id === cria.id || !esAdulta(m)) return false;
  if (m.nacimiento && cria.nacimiento) return Date.parse(cria.nacimiento) - Date.parse(m.nacimiento) >= 540 * 864e5;
  return true;
}
/** Registro normalizado; el arete ASOCEBÚ «1234-A» queda como «1234». */
export function claveRegistro(r: string): string {
  const x = r.trim().toUpperCase().replace(/\s/g, '');
  return /^\d+-?A$/.test(x) ? x.replace(/-?A$/, '') : regNorm(x);
}
/** Registros del animal sin repetir (el RGN y el RGD suelen ser el mismo: si se repitiera, la donante quedaría «ambigua»). */
const regsDe = (a: AnimalFamilia) => [...new Set([a.rgn, a.rgd, a.la, a.areteA].filter(Boolean).map(claveRegistro))];

function agregar<V>(m: Map<string, V[]>, k: string, v: V) {
  const l = m.get(k);
  if (l) l.push(v);
  else m.set(k, [v]);
}

export function indiceFamilia<T extends AnimalFamilia>(animales: T[]): Familia {
  const porEid = new Map<string, T>();
  const porUlt4 = new Map<string, T[]>();
  const porLomo = new Map<string, T[]>();
  const porReg = new Map<string, T[]>();
  for (const a of animales) {
    const e = soloDigitos(a.eid);
    if (e.length === 15) {
      porEid.set(e, a);
      agregar(porUlt4, e.slice(-4), a);
    } else if (a.eid4) agregar(porUlt4, a.eid4, a);
    if (a.lomo) agregar(porLomo, a.lomo.trim().toUpperCase(), a);
    for (const r of regsDe(a)) agregar(porReg, r, a);
  }
  const unica = (l: T[] | undefined): T | null => {
    if (!l?.length) return null;
    if (l.length === 1) return l[0];
    const ad = l.filter(esAdulta);
    return ad.length === 1 ? ad[0] : null;
  };
  const f: Familia = { madreId: new Map(), donanteId: new Map(), hijosParidos: new Map(), hijosGeneticos: new Map(), madreCorregida: new Map() };
  let adultas15: T[] | null = null;
  for (const a of animales) {
    let madre: T | null = null;
    const e = soloDigitos(a.madreEid);
    if (e.length === 15) madre = porEid.get(e) ?? null;
    else if (e.length === 4) madre = unica(porUlt4.get(e));
    if (!madre && a.madreLid) madre = unica(porLomo.get(a.madreLid.trim().toUpperCase()));
    // v0.9.22: la madre mal escrita en el Excel (985000456586032 por 982000456586032): un solo número distinto en el
    // chip, o un registro (RGD, RGN, L.A.) en la columna del lomo. Solo si da UNA hembra adulta posible.
    if (!madre && e.length === 15) {
      adultas15 ??= animales.filter((x) => soloDigitos(x.eid).length === 15 && esAdulta(x));
      const c = adultas15.filter((x) => unNumeroDistinto(soloDigitos(x.eid), e) && madrePosible(x, a));
      if (c.length === 1) { madre = c[0]; f.madreCorregida.set(a.id, { escrito: e, como: 'chip con un número distinto' }); }
    }
    if (!madre && a.madreLid && !porLomo.has(a.madreLid.trim().toUpperCase())) {
      const c = (porReg.get(claveRegistro(a.madreLid)) ?? []).filter((x) => madrePosible(x, a));
      if (c.length === 1) { madre = c[0]; if (e.length === 15) f.madreCorregida.set(a.id, { escrito: e, como: `registro ${a.madreLid.trim()}` }); }
    }
    if (madre && madre.id !== a.id) {
      f.madreId.set(a.id, madre.id);
      agregar(f.hijosParidos, madre.id, a.id);
    }
    if (a.donante) {
      const d = unica(porReg.get(claveRegistro(a.donante)));
      if (d && d.id !== a.id) {
        f.donanteId.set(a.id, d.id);
        agregar(f.hijosGeneticos, d.id, a.id);
      }
    }
  }
  return f;
}

/** Tropa de lechería: ahí ninguna vaca parida tiene ternero al pie (se separan para el ordeño). */
export const esLoteLecheria = (lote: string) => /LECHER/i.test(lote);

/**
 * Un ternero separado de su madre: marcado al registrar el parto o en su ficha («Separado de la madre», la madre entra
 * al ordeño o lo abandonó), o que está en una tropa de lechería (LACTANTES LECHERIA: se crían aparte desde que nacen).
 */
export const terneroSeparado = (h: AnimalFamilia, separados: Set<string> = new Set()) => !!h.separadoMadre || separados.has(h.id) || esLoteLecheria(h.lote);

/** Lactantes vivos paridos por esta vaca, el más nuevo primero. */
function lactantesDe<T extends AnimalFamilia>(vaca: T, f: Familia, porId: Map<string, T>): T[] {
  const hijos = (f.hijosParidos.get(vaca.id) ?? []).map((id) => porId.get(id)!).filter((h) => h && h.estado === 'Activo' && h.categoria === 'Lactante');
  return hijos.sort((x, y) => (y.nacimiento ?? '').localeCompare(x.nacimiento ?? ''));
}

/**
 * Ternero al pie: hijo vivo en categoría LACTANTE parido por esta vaca (como madre o receptora). Deja de serlo cuando
 * el ternero pasa a DESTETE. Una vaca en la tropa de lechería nunca tiene ternero al pie. Un ternero separado de la
 * madre (`terneroSeparado`: marcado, o en LACTANTES LECHERIA) no es ternero al pie.
 */
export function terneroAlPie<T extends AnimalFamilia>(vaca: T, f: Familia, porId: Map<string, T>, separados: Set<string> = new Set()): T | null {
  if (vaca.sexo !== 'Hembra' || esLoteLecheria(vaca.lote)) return null;
  return lactantesDe(vaca, f, porId).find((h) => !terneroSeparado(h, separados)) ?? null;
}

/** El lactante de esta vaca que se separó de ella (para decir «Ternero separado al nacer» en lugar de «No tiene»). */
export function terneroSeparadoDe<T extends AnimalFamilia>(vaca: T, f: Familia, porId: Map<string, T>, separados: Set<string> = new Set()): T | null {
  if (vaca.sexo !== 'Hembra') return null;
  return lactantesDe(vaca, f, porId).find((h) => terneroSeparado(h, separados)) ?? null;
}

/** Último parto conocido: el nacimiento más reciente de sus hijos paridos. */
export function ultimoParto<T extends AnimalFamilia>(vaca: T, f: Familia, porId: Map<string, T>): string | null {
  let u: string | null = null;
  for (const id of f.hijosParidos.get(vaca.id) ?? []) {
    const n = porId.get(id)?.nacimiento;
    if (n && (!u || n > u)) u = n;
  }
  return u;
}

/** Hijos vivos y muertos (paridos y, si es donante, genéticos). */
export function contarHijos<T extends AnimalFamilia>(vaca: T, f: Familia, porId: Map<string, T>): { vivos: number; muertos: number; geneticos: number } {
  const ids = new Set([...(f.hijosParidos.get(vaca.id) ?? []), ...(f.hijosGeneticos.get(vaca.id) ?? [])]);
  let vivos = 0, muertos = 0;
  for (const id of ids) {
    const h = porId.get(id);
    if (!h) continue;
    if (h.estado === 'Activo') vivos++;
    else if (h.estado === 'Muerto') muertos++;
  }
  return { vivos, muertos, geneticos: f.hijosGeneticos.get(vaca.id)?.length ?? 0 };
}

/**
 * Método de concepción: FIV cuando hay donante distinta de la madre; si no, el servicio de la madre que corresponde a
 * su nacimiento (inseminación ~ 290 días antes = IA; transferencia = TE); si no se sabe, vacío.
 */
export function metodoConcepcion(a: AnimalFamilia, donanteId: string | undefined, madreId: string | undefined, serviciosMadre: { tipo: string; fecha: string | null }[]): string {
  if (donanteId && donanteId !== madreId) return 'FIV';
  if (!a.nacimiento) return '';
  const nac = Date.parse(a.nacimiento);
  for (const s of serviciosMadre) {
    if (!s.fecha) continue;
    const dias = (nac - Date.parse(s.fecha)) / 864e5;
    if (dias >= 265 && dias <= 300) return s.tipo === 'transferencia' ? 'TE' : s.tipo === 'inseminacion' ? 'IA' : '';
  }
  return '';
}
