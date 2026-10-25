// Árbol genealógico (ASOCEBÚ › Donantes y genealogía): ancestros de un animal (padre, madre, abuelos, bisabuelos) y sus
// descendientes (hijos, nietos). La madre genética es la donante en FIV (la receptora se muestra aparte, porque solo lo
// gestó); el padre es el toro del Excel, con su RGD del catálogo, y si ese toro está en el hato (mismo registro) se siguen
// sus padres. Reglas puras.
import type { AnimalFamilia, Familia } from './familia.ts';
import { claveRegistro } from './familia.ts';

export interface AnimalArbol extends AnimalFamilia {
  tipoRegistro?: string;
}

export interface NodoArbol {
  /** Animal del hato (null si solo se sabe el nombre, como un toro de inseminación). */
  id: string | null;
  rol: 'animal' | 'padre' | 'madre';
  /** Texto principal: registro, o chip (últimos 4), o el nombre del toro. */
  texto: string;
  registro: string;
  raza: string;
  sexo: string;
  registrado: boolean;
  /** FIV: la receptora que lo gestó (solo para mostrar). */
  receptora: string;
  /** [padre, madre] (null = no se sabe). */
  padres: [NodoArbol | null, NodoArbol | null];
}

export interface Descendiente {
  id: string;
  generacion: 1 | 2;
  /** Hijo de quién (para los nietos). */
  deId: string;
}

export interface Toros {
  rgd: (nombre: string) => string;
}

export const registroDe = (a: Pick<AnimalArbol, 'rgd' | 'la' | 'rgn' | 'areteA'>): string =>
  a.rgd ? `RGD ${a.rgd}` : a.la ? `L.A. ${a.la}` : a.rgn ? `RGN ${a.rgn}` : a.areteA ? `Arete ${a.areteA}` : '';
const conRegistro = (a: AnimalArbol) => !!(a.rgd || a.la || a.rgn || a.areteA) || a.tipoRegistro === 'Holstein (ASOCRALE)';
const ident = (a: AnimalArbol) => registroDe(a) || (a.eid ? `…${a.eid.slice(-4)}` : a.eid4 ? `…${a.eid4}` : a.lomo ? `lomo ${a.lomo}` : 'sin identificación');

/** Ancestros hasta `generaciones` (3 = padres, abuelos y bisabuelos). */
export function arbolDe<T extends AnimalArbol>(id: string, porId: Map<string, T>, familia: Familia, toros: Toros, generaciones = 3): NodoArbol | null {
  const a = porId.get(id);
  if (!a) return null;
  const porReg = new Map<string, T>();
  for (const x of porId.values()) for (const r of [x.rgd, x.la, x.rgn]) if (r) porReg.set(claveRegistro(r), x);
  const visto = new Set<string>();
  const nodo = (x: T, rol: NodoArbol['rol'], gen: number): NodoArbol => {
    visto.add(x.id);
    const madreId = familia.madreId.get(x.id);
    const donanteId = familia.donanteId.get(x.id);
    const fiv = !!donanteId && donanteId !== madreId;
    const madreGen = fiv ? donanteId : madreId;
    const receptora = fiv && madreId ? porId.get(madreId) : undefined;
    let padre: NodoArbol | null = null;
    let madre: NodoArbol | null = null;
    if (gen < generaciones) {
      const m = madreGen ? porId.get(madreGen) : undefined;
      if (m && !visto.has(m.id)) madre = nodo(m, 'madre', gen + 1);
      else if (fiv && x.donante.trim()) madre = hoja(x.donante.trim(), 'madre', '', 'Hembra');
      const nombre = x.padre.trim();
      if (nombre) {
        const rgd = toros.rgd(nombre);
        const enHato = rgd ? porReg.get(claveRegistro(rgd)) : undefined;
        if (enHato && !visto.has(enHato.id)) { padre = nodo(enHato, 'padre', gen + 1); padre.texto = `${nombre} · ${padre.texto}`; }
        else padre = hoja(nombre, 'padre', rgd ? `RGD ${rgd}` : '', 'Macho');
      }
    }
    return {
      id: x.id, rol, texto: ident(x), registro: registroDe(x), raza: x.raza, sexo: x.sexo, registrado: conRegistro(x),
      receptora: receptora ? ident(receptora) : '', padres: [padre, madre],
    };
  };
  const hoja = (texto: string, rol: NodoArbol['rol'], registro: string, sexo: string): NodoArbol => ({
    id: null, rol, texto, registro, raza: '', sexo, registrado: !!registro, receptora: '', padres: [null, null],
  });
  return nodo(a, 'animal', 0);
}

/** Hijos genéticos (como donante, o paridos si no vienen de otra donante) y nietos. Un toro del hato: por su registro
 *  en la columna PADRE de sus hijos (vía `toros`). */
export function descendientes<T extends AnimalArbol>(id: string, porId: Map<string, T>, familia: Familia, toros: Toros): Descendiente[] {
  const hijosDe = (x: T): string[] => {
    const geneticos = familia.hijosGeneticos.get(x.id) ?? [];
    const paridos = (familia.hijosParidos.get(x.id) ?? []).filter((h) => { const d = familia.donanteId.get(h); return !d || d === x.id; });
    let deToro: string[] = [];
    if (x.sexo === 'Macho') {
      const regs = new Set([x.rgd, x.la, x.rgn].filter(Boolean).map(claveRegistro));
      if (regs.size) deToro = [...porId.values()].filter((h) => h.padre.trim() && regs.has(claveRegistro(toros.rgd(h.padre)))).map((h) => h.id);
    }
    return [...new Set([...geneticos, ...paridos, ...deToro])].filter((h) => h !== x.id);
  };
  const a = porId.get(id);
  if (!a) return [];
  const out: Descendiente[] = [];
  for (const h of hijosDe(a)) {
    out.push({ id: h, generacion: 1, deId: id });
    const hh = porId.get(h);
    if (hh) for (const n of hijosDe(hh)) if (n !== id) out.push({ id: n, generacion: 2, deId: h });
  }
  return out;
}

/** Cuántos ancestros se conocen por generación (para decir qué tan completo está el árbol). */
export function completitud(n: NodoArbol | null): number[] {
  const r: number[] = [];
  const ir = (x: NodoArbol | null, g: number) => {
    if (!x) return;
    if (g > 0) r[g - 1] = (r[g - 1] ?? 0) + 1;
    ir(x.padres[0], g + 1);
    ir(x.padres[1], g + 1);
  };
  ir(n, 0);
  return r;
}
