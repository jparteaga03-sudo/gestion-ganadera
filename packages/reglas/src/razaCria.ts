// Raza del ternero que va a nacer (pedido del 01/12/2026): sale de la raza genética del padre (el toro) y de la madre
// genética (en FIV, la donante; nunca la receptora). Si falta la raza de alguno, no se asume nada: queda «Por definir»
// hasta que el dueño la anote. Reglas:
// - misma raza = esa raza;
// - Gyr, Holstein y Girolando entre sí = Girolando;
// - madre Criolla (o «Criolla de …») × toro de raza X = «Criolla de X» (toro criollo = Criolla);
// - cualquier otra cruza (Nelore × Gyr…) = el nombre que el dueño le dé a esa cruza (se pregunta una vez y se guarda).
import { RAZAS_APP } from './campos.ts';

export const RAZA_POR_DEFINIR = 'Por definir';

/** Nombre que el dueño le dio a cada cruza: «padre|madre» → raza del ternero. */
export type Cruzas = Record<string, string>;

const sinTildes = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().replace(/\s+/g, ' ').trim();

/** La raza escrita, con el nombre de la app (HOLANDO = Holstein); vacío si no se sabe («Pendiente», «Por definir»). */
export function normRaza(r: string | null | undefined): string {
  const t = sinTildes(r ?? '');
  if (!t || t === 'PENDIENTE' || t === sinTildes(RAZA_POR_DEFINIR) || t === 'SIN DATO' || t === '?' || t === '-') return '';
  if (t === 'HOLANDO' || t === 'HOLANDES' || t === 'HOLSTEIN FRIESIAN') return 'Holstein';
  const conocida = RAZAS_APP.find((x) => sinTildes(x) === t);
  if (conocida) return conocida;
  // otra raza (Brahman, Angus o una cruza con nombre): tal cual, con mayúscula inicial
  return (r ?? '').trim().replace(/^./, (c) => c.toUpperCase());
}

const GIRO = new Set(['Gyr', 'Holstein', 'Girolando']);
const esCriolla = (r: string) => /^criolla/i.test(r);

export const claveCruza = (padre: string, madre: string) => `${normRaza(padre)}|${normRaza(madre)}`;

export function leerCruzas(txt: string | null | undefined): Cruzas {
  if (!txt) return {};
  try { const o = JSON.parse(txt); return o && typeof o === 'object' ? o as Cruzas : {}; } catch { return {}; }
}

export interface RazaCria {
  /** La raza del ternero; null si falta algo. */
  raza: string | null;
  falta: null | 'padre' | 'madre' | 'cruza';
  padre: string;
  madre: string;
}

export function razaDeCria(padre0: string, madre0: string, cruzas: Cruzas = {}): RazaCria {
  const padre = normRaza(padre0), madre = normRaza(madre0);
  if (!padre) return { raza: null, falta: 'padre', padre, madre };
  if (!madre) return { raza: null, falta: 'madre', padre, madre };
  if (padre === madre) return { raza: padre, falta: null, padre, madre };
  if (GIRO.has(padre) && GIRO.has(madre)) return { raza: 'Girolando', falta: null, padre, madre };
  if (esCriolla(madre)) return { raza: esCriolla(padre) ? 'Criolla' : `Criolla de ${padre}`, falta: null, padre, madre };
  const n = cruzas[claveCruza(padre, madre)]?.trim();
  return n ? { raza: n, falta: null, padre, madre } : { raza: null, falta: 'cruza', padre, madre };
}

/** «Falta la raza del toro DORITOS», «Falta el nombre de la cruza Nelore × Gyr»… */
export function textoFalta(r: RazaCria, toro: string, madre: string): string {
  if (r.falta === 'padre') return `Falta la raza del toro ${toro || '(sin toro anotado)'}`;
  if (r.falta === 'madre') return `Falta la raza de la madre ${madre}`;
  if (r.falta === 'cruza') return `Falta el nombre de la cruza ${r.padre} × ${r.madre}`;
  return '';
}
