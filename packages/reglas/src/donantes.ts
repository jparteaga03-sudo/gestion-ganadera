// Planilla de donantes (TRABAJOS_DONANTES): una fila por donante y, por cada aspiración (OPU), tres columnas:
// «OPU dd/mm/aa» (✔), «OVOCITOS ASPIRADOS» y «OVOCITOS VIABLES». Las columnas se reconocen por su título (nunca
// por su posición). Cada aspiración queda como un evento en la hoja de vida de la donante.
import type { Celda, Fecha, Hoja, Libro } from './texto.ts';
import { capitalizar, eidNorm, fechaDeTitulo, fmt, regNorm, s } from './texto.ts';
import { letraColumna, normTitulo } from './columnas.ts';
import type { EventoExcel } from './historial.ts';

export interface SesionOpu {
  /** «OPU 05/07/2026» o «OPU 21/08/2026 · FERTILIZA». */
  nombre: string;
  fecha: Fecha;
  /** Lo que dice entre paréntesis en el título: la empresa que hizo la aspiración. */
  empresa: string;
  col: number;
  colAspirados: number | null;
  colViables: number | null;
}

export interface DonanteLeida {
  fila: number;
  eid: string;
  registro: string;
  nombre: string;
  raza: string;
  lote: string;
  nota: string;
  estadoRepro: string;
  estadoRegistro: string;
  recomendados: string[];
  /** Una por sesión en la que se aspiró (✔ o con ovocitos anotados). */
  aspiraciones: { sesion: number; aspirados: number | null; viables: number | null }[];
}

export interface PlanillaDonantes {
  hoja: string;
  sesiones: SesionOpu[];
  donantes: DonanteLeida[];
  /** Columnas que no se reconocieron (con datos). */
  sinUsar: string[];
}

const N = (v: Celda) => normTitulo(v).replace(/ /g, '');
const numero = (v: Celda): number | null => {
  if (typeof v === 'number' && Number.isFinite(v)) return v;
  const t = s(v).replace(',', '.');
  return /^\d+(\.\d+)?$/.test(t) ? Number(t) : null;
};

/** Busca la hoja de aspiraciones (la que tiene columnas «OPU …» y «OVOCITOS …») y la lee. */
export function leerPlanillaDonantes(libro: Libro): PlanillaDonantes | null {
  for (const [nombre, hoja] of Object.entries(libro)) {
    const r = leerHoja(nombre, hoja);
    if (r && r.sesiones.length) return r;
  }
  return null;
}

function leerHoja(nombreHoja: string, h: Hoja): PlanillaDonantes | null {
  // fila de títulos: la primera de las 10 primeras que tenga EID y DONANTE
  let fT = -1;
  for (let i = 0; i < Math.min(10, h.length); i++) {
    const t = (h[i] ?? []).map(N);
    if (t.includes('EID') && t.some((x) => x.startsWith('DONANTE'))) { fT = i; break; }
  }
  if (fT < 0) return null;
  const tit = (h[fT] ?? []).map((v) => s(v));
  const busca = (pred: (t: string) => boolean) => tit.findIndex((t) => pred(N(t)));
  const c = {
    eid: busca((t) => t === 'EID'), registro: busca((t) => t.startsWith('DONANTE')), nombre: busca((t) => t === 'NOMBRE'),
    raza: busca((t) => t === 'RAZA'), lote: busca((t) => t.startsWith('GRUPO') || t === 'LOTE'), nota: busca((t) => t === 'NOTA'),
    estadoRepro: busca((t) => t.startsWith('ESTADOREPRO')), estadoRegistro: busca((t) => t.startsWith('ESTADODEREGISTRO')),
    rec1: busca((t) => t.startsWith('1ERREC') || t.startsWith('1RAREC')), rec2: busca((t) => t.startsWith('2DAREC')),
  };
  const usadas = new Set(Object.values(c).filter((i) => i >= 0));
  // sesiones: «OPU fecha» sin la palabra OVOCITOS; aspirados y viables: las columnas con la misma fecha
  const sesiones: SesionOpu[] = [];
  tit.forEach((t, i) => {
    const n = N(t);
    if (!n.startsWith('OPU') || n.includes('OVOCITO')) return;
    const fecha = fechaDeTitulo(t);
    if (!fecha) return;
    const conFecha = (palabra: string) =>
      tit.findIndex((x, j) => j > i && N(x).includes('OVOCITO') && N(x).includes(palabra) && fechaDeTitulo(x) === fecha);
    const empresa = (/\(([^)]+)\)/.exec(t)?.[1] ?? '').trim();
    const a = conFecha('ASPIRAD');
    const v = conFecha('VIABLE');
    sesiones.push({
      nombre: `OPU ${fmt(fecha)}` + (empresa ? ` · ${empresa}` : ''), fecha, empresa: empresa.toUpperCase(), col: i,
      colAspirados: a >= 0 ? a : null, colViables: v >= 0 ? v : null,
    });
    usadas.add(i);
    if (a >= 0) usadas.add(a);
    if (v >= 0) usadas.add(v);
  });
  const donantes: DonanteLeida[] = [];
  const conDatos = new Set<number>();
  for (let r = fT + 1; r < h.length; r++) {
    const fila = h[r] ?? [];
    const cel = (i: number) => (i >= 0 ? fila[i] ?? null : null);
    const eid = eidNorm(cel(c.eid));
    const registro = s(cel(c.registro)).toUpperCase();
    if (N(fila[0]).startsWith('TOTAL') || (!eid && !registro)) continue;
    fila.forEach((v, i) => { if (s(v) !== '') conDatos.add(i); });
    const aspiraciones = sesiones
      .map((se, k) => {
        const marca = s(cel(se.col));
        const aspirados = se.colAspirados !== null ? numero(cel(se.colAspirados)) : null;
        const viables = se.colViables !== null ? numero(cel(se.colViables)) : null;
        return marca || aspirados !== null || viables !== null ? { sesion: k, aspirados, viables } : null;
      })
      .filter((x): x is DonanteLeida['aspiraciones'][number] => !!x);
    donantes.push({
      fila: r + 1, eid: eid === '0' ? '' : eid, registro, nombre: s(cel(c.nombre)), raza: s(cel(c.raza)), lote: s(cel(c.lote)),
      nota: s(cel(c.nota)), estadoRepro: s(cel(c.estadoRepro)), estadoRegistro: s(cel(c.estadoRegistro)),
      recomendados: [s(cel(c.rec1)), s(cel(c.rec2))].filter(Boolean), aspiraciones,
    });
  }
  const sinUsar = [...conDatos].filter((i) => !usadas.has(i) && i !== 0).map((i) => `${letraColumna(i)} · ${tit[i] || 'sin título'}`);
  return { hoja: nombreHoja, sesiones, donantes, sinUsar };
}

/** Lo mínimo de un animal de la base para enlazar una donante. */
export interface AnimalParaEnlazar {
  clave: string;
  eid: string;
  eid4: string;
  rgn: string;
  rgd: string;
  la: string;
  areteA?: string;
  sexo: string;
  esDonante: boolean;
}

export interface DonanteEnlazada {
  donante: DonanteLeida;
  animal: string | null;
  /** «chip», «registro», «últimos 4 del chip» o el motivo por el que no se enlazó. */
  como: string;
  aviso: string;
}

/**
 * Enlaza cada donante con su animal (decisión del 15/10/2026: por el chip y por el RGD o el Registro L.A.; el lomo no
 * sirve). Primero el chip de 15 números; si no, el registro; si no, los últimos 4 del chip entre las donantes.
 */
export function enlazarDonantes(p: PlanillaDonantes, animales: AnimalParaEnlazar[]): DonanteEnlazada[] {
  const porChip = new Map<string, string>();
  const porReg = new Map<string, string>();
  const por4 = new Map<string, AnimalParaEnlazar[]>();
  for (const a of animales) {
    if (a.eid) porChip.set(a.eid, a.clave);
    for (const r of [a.la, a.rgd, a.rgn, a.areteA ?? '']) if (r) porReg.set(regNorm(r), a.clave);
    const u4 = a.eid ? a.eid.slice(-4) : a.eid4;
    if (u4) por4.set(u4, [...(por4.get(u4) ?? []), a]);
  }
  return p.donantes.map((d) => {
    const chip = /^\d{15}$/.test(d.eid) ? porChip.get(d.eid) ?? null : null;
    // el registro puede venir compuesto («1296-A - REIL-01»): se prueba cada parte
    const partes = d.registro ? [d.registro, ...d.registro.split(/\s+-\s+|\s*\/\s*/)] : [];
    const reg = partes.map((x) => porReg.get(regNorm(x))).find(Boolean) ?? null;
    if (chip && reg && chip !== reg) {
      return { donante: d, animal: chip, como: 'chip', aviso: `El chip y el registro ${d.registro} son de animales distintos: se usó el chip` };
    }
    if (chip) return { donante: d, animal: chip, como: 'chip', aviso: '' };
    if (reg) return { donante: d, animal: reg, como: 'registro', aviso: d.eid && d.eid.length === 15 ? 'El chip de la planilla no está en la base: se enlazó por el registro' : '' };
    if (/^\d{4}$/.test(d.eid)) {
      const c = por4.get(d.eid) ?? [];
      const don = c.filter((a) => a.esDonante);
      const uno = c.length === 1 ? c[0] : don.length === 1 ? don[0] : null;
      if (uno) return { donante: d, animal: uno.clave, como: 'últimos 4 del chip', aviso: '' };
      return { donante: d, animal: null, como: c.length ? `hay ${c.length} animales con …${d.eid}` : `ningún animal con …${d.eid}`, aviso: '' };
    }
    return { donante: d, animal: null, como: d.registro ? `ni el chip ni el registro ${d.registro} están en la base` : 'sin chip ni registro', aviso: '' };
  });
}

const SIGLAS = new Set(['FIV', 'TOL', 'TE', 'SEX', 'K', 'LA', 'II', 'III']);
const MENORES = new Set(['DE', 'DA', 'DO', 'DEL', 'LA', 'EL']);
/** «KORINGA FIV TOL» → «Koringa FIV TOL»; «ELVIS DA ESTANCIA K» → «Elvis da Estancia K». */
export const toroBonito = (t: string) =>
  /^RECOMENDACI/i.test(t)
    ? capitalizar(t)
    : t.split(/\s+/).map((w, i) => (SIGLAS.has(w.toUpperCase()) && !(i > 0 && MENORES.has(w.toUpperCase())) ? w.toUpperCase() : i > 0 && MENORES.has(w.toUpperCase()) ? w.toLowerCase() : capitalizar(w))).join(' ');

/** Eventos de la hoja de vida: una aspiración por sesión y, si los hay, los toros recomendados para el acasalamiento. */
export function eventosDeDonantes(p: PlanillaDonantes, enlazadas: DonanteEnlazada[], hoy: Fecha): EventoExcel[] {
  const ev: EventoExcel[] = [];
  const base = { fechaAprox: false, toro: '', donante: '', donanteAnimal: '', sexoFeto: '', vieneDe: null };
  for (const e of enlazadas) {
    if (!e.animal) continue;
    const d = e.donante;
    for (const a of d.aspiraciones) {
      const se = p.sesiones[a.sesion];
      const nums = a.aspirados !== null || a.viables !== null;
      ev.push({
        ...base, animal: e.animal, fecha: se.fecha, tipo: 'aspiracion',
        titulo: nums ? `Aspiración (OPU) · ${a.aspirados ?? '¿?'} ovocitos, ${a.viables ?? '¿?'} viables` : 'Aspiración (OPU) · Sin ovocitos anotados',
        resultado: nums ? `${a.viables ?? 0} viables de ${a.aspirados ?? 0}` : 'Aspirada',
        programa: se.nombre, empresa: se.empresa, detalle: se.empresa ? `Empresa: ${capitalizar(se.empresa)}` : '',
        datos: { ...(a.aspirados !== null ? { aspirados: a.aspirados } : {}), ...(a.viables !== null ? { viables: a.viables } : {}) },
        origen: `Planilla de donantes · ${p.hoja} · ${se.nombre} (columna ${letraColumna(se.col)}, fila ${d.fila})`,
      });
    }
    if (d.recomendados.length || d.nota) {
      ev.push({
        ...base, animal: e.animal, fecha: hoy, tipo: 'recomendacion', titulo: 'Toros recomendados para el acasalamiento',
        resultado: d.recomendados.map(toroBonito).join(' · '), programa: '',
        detalle: [d.recomendados.map((t, i) => `${i + 1}.º ${toroBonito(t)}`).join(' · '), d.nota && `Nota en la planilla: ${d.nota}`].filter(Boolean).join(' · '),
        origen: `Planilla de donantes · ${p.hoja} · Fila ${d.fila}`,
      });
    }
  }
  return ev;
}
