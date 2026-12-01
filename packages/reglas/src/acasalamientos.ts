// Corregir los acasalamientos (donante × toro) de las transferencias de un trabajo FIV de una sola vez (pedido del
// 25/11/2026). En la manga se escribió «DONANTE x TORO» a mano: toros que no estaban en el catálogo, donantes de otras
// cabañas y el mismo toro escrito de dos maneras («DORITOS» y «DORITOS SEX»). En lugar de corregir vaca por vaca, se
// corrige cada forma escrita una vez y se aplica a todas las transferencias que la tienen.
import { claveRegistro } from './familia.ts';
import { limpiarToro } from './importador.ts';
import { partesEmbrion } from './reproManga.ts';

/** Lo que guarda una pasada de transferencia (DatosPasada.transferencia). */
export interface TransferenciaPasada {
  embrion: string;
  donante?: string;
  toro?: string;
  semen?: string;
  donanteNombre?: string;
  /** Raza del embrión anotada antes del 01/12/2026 (ahora se calcula: toro × donante). */
  raza?: string;
  /** 01/12/2026: raza de una donante de otra cabaña (la del embrión sale de ella y del toro). */
  razaDonante?: string;
}

/** La donante y el toro de una transferencia (las casillas, o lo escrito junto «DONANTE x TORO»). */
export function partesDe(t: TransferenciaPasada): { donante: string; toro: string } {
  const pe = partesEmbrion(t.embrion ?? '');
  return { donante: (t.donante ?? '').trim() || pe.donante, toro: (t.toro ?? '').trim() || pe.toro };
}

/** Clave de una donante escrita (su registro sin guiones ni espacios; «roi 697» = «ROI-697»). */
export const claveDonante = (s: string): string => claveRegistro(s.trim()) || s.trim().toUpperCase();
/** Clave de un toro escrito: sin «(RGD …)», mayúsculas, acentos ni espacios de más. «DORITOS» y «DORITOS SEX» quedan
 *  aparte (toroKey los junta), así el dueño ve cada forma escrita y decide. */
export const claveToro = (s: string): string => limpiarToro(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/\s+/g, ' ').trim();

/** «DORITOS SEX», «Doritos sexado» → semen sexado. */
export const esSexado = (s: string): boolean => /\bSEX(ADO|ADA)?\b\.?/i.test(s);
/** «DORITOS SEX» → «DORITOS» (para proponer el nombre del toro sin el tipo de semen). */
export const sinSexado = (s: string): string => s.replace(/\s*\(?\bSEX(ADO|ADA)?\b\.?\)?/gi, ' ').replace(/\s+/g, ' ').trim();

export interface Escrito { clave: string; texto: string; n: number; formas: string[] }

/** Cada toro y cada donante escritos en estas transferencias, con cuántas veces (la forma más usada como texto). */
export function escritosEnTransferencias(lista: TransferenciaPasada[]): { toros: Escrito[]; donantes: Escrito[] } {
  const junta = (pares: string[], clave: (s: string) => string): Escrito[] => {
    const m = new Map<string, Map<string, number>>();
    for (const x of pares) {
      const t = x.trim();
      const k = t ? clave(t) : '';
      const f = m.get(k) ?? new Map<string, number>();
      f.set(t, (f.get(t) ?? 0) + 1);
      m.set(k, f);
    }
    return [...m.entries()].map(([k, f]) => {
      const formas = [...f.entries()].sort((a, b) => b[1] - a[1] || Number(b[0] === b[0].toUpperCase()) - Number(a[0] === a[0].toUpperCase()));
      return { clave: k, texto: formas[0][0], n: formas.reduce((s, [, c]) => s + c, 0), formas: formas.map(([t]) => t) };
    }).sort((a, b) => b.n - a.n || a.texto.localeCompare(b.texto));
  };
  const partes = lista.map(partesDe);
  return { toros: junta(partes.map((p) => p.toro), claveToro), donantes: junta(partes.map((p) => p.donante), claveDonante) };
}

export interface CorreccionToro { nombre: string; semen: '' | 'Convencional' | 'Sexado' }
export interface CorreccionDonante { registro: string; nombre: string; raza: string }

/**
 * La transferencia corregida (o null si no cambia nada). `toros` y `donantes` van por la clave de lo escrito; lo que no
 * está en el mapa queda como está. El embrión se vuelve a escribir «DONANTE x TORO».
 */
export function corregirTransferencia(t: TransferenciaPasada, toros: Map<string, CorreccionToro>, donantes: Map<string, CorreccionDonante>): TransferenciaPasada | null {
  const { donante, toro } = partesDe(t);
  const ct = toros.get(toro ? claveToro(toro) : '');
  const cd = donantes.get(donante ? claveDonante(donante) : '');
  const nuevoToro = ct?.nombre.trim() || toro;
  const nuevaDonante = cd?.registro.trim() || donante;
  const out: TransferenciaPasada = {
    ...t,
    embrion: [nuevaDonante, nuevoToro].filter(Boolean).join(' x '),
    donante: nuevaDonante,
    toro: nuevoToro,
  };
  if (ct) { if (ct.semen) out.semen = ct.semen; else delete out.semen; }
  if (cd) {
    if (cd.nombre.trim()) out.donanteNombre = cd.nombre.trim(); else delete out.donanteNombre;
    // 01/12/2026: se anota la raza de la donante (la del embrión se calcula con la del toro)
    if (cd.raza.trim()) out.razaDonante = cd.raza.trim(); else delete out.razaDonante;
    delete out.raza;
  }
  const igual = (a: unknown, b: unknown) => (a ?? '') === (b ?? '');
  // solo separar «DONANTE x TORO» en sus casillas no cuenta como cambio
  const cambia = !igual(nuevaDonante, donante) || !igual(nuevoToro, toro) || !igual(out.semen, t.semen)
    || !igual(out.donanteNombre, t.donanteNombre) || !igual(out.raza, t.raza) || !igual(out.razaDonante, t.razaDonante);
  return cambia ? out : null;
}
