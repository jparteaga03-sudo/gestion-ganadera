// Proporción racial esperada de una cría (v0.9.28): la parte Holando del toro (catálogo de toros) y la de su madre
// genética (la donante en FIV, si no la madre). Ver packages/reglas/src/proporcion.ts.
import { claveRegistro } from '../../packages/reglas/src/familia.ts';
import { limpiarToro, toroKey } from '../../packages/reglas/src/importador.ts';
import { fraccion, proporcionEsperada } from '../../packages/reglas/src/proporcion.ts';
import { buscarToro } from './toros.ts';
import type { Animal, Toro } from './tipos.ts';

const cruce = (r: string) => /GIROLAND|HOLST|HOLAND|^GYR$|^GIR$/i.test(r.trim());

/** La donante escrita como registro (RGD, RGN, L.A., arete -A) o chip, entre los animales. */
export function donanteDe(texto: string, animales: Animal[]): Animal | undefined {
  const c = claveRegistro(texto);
  if (!c) return undefined;
  const chip = texto.replace(/\s/g, '');
  return animales.find((a) => [a.rgd, a.rgn, a.la, a.areteA].some((r) => r && claveRegistro(r) === c) || (chip.length >= 8 && a.eid === chip));
}

/** Raza de cada toro por la de sus hijos (la más común), para los toros sin raza anotada en el catálogo. */
export function razasPorToro(animales: Animal[]): Map<string, string> {
  const c = new Map<string, Map<string, number>>();
  for (const a of animales) {
    if (!a.padre.trim() || !a.raza || a.raza === 'Pendiente') continue;
    const k = toroKey(a.padre.split('/').pop() ?? '');
    const m = c.get(k) ?? new Map<string, number>();
    m.set(a.raza, (m.get(a.raza) ?? 0) + 1);
    c.set(k, m);
  }
  return new Map([...c].map(([k, m]) => [k, [...m].sort((x, y) => y[1] - x[1])[0][0]]));
}

export interface ProporcionCria {
  /** Parte Holando esperada (null = no se puede calcular). */
  valor: number | null;
  /** «9/16 Holando · 7/16 Gyr» o lo que falta («falta la proporción del toro»). */
  texto: string;
  /** Para el grado de sangre de la cría: «9/16» (vacío si no se sabe). */
  grado: string;
  /** Solo se muestra en cruces Girolando, Holstein y Gyr. */
  aplica: boolean;
}

export function proporcionDeCria(madreGenetica: Animal | undefined, toroTxt: string, toros: Toro[], razaHijos?: Map<string, string>): ProporcionCria {
  const partes = toroTxt.split('/').map((x) => limpiarToro(x)).filter(Boolean);
  const nombre = partes[partes.length - 1] ?? '';
  const t = nombre ? buscarToro(toros.filter((x) => !x.quitado), nombre) ?? buscarToro(toros, nombre) : undefined;
  const razaToro = t?.raza || (t?.proporcion ? 'Girolando' : '') || (nombre ? razaHijos?.get(toroKey(t?.nombre ?? nombre)) ?? razaHijos?.get(toroKey(nombre)) ?? '' : '');
  const aplica = (!!razaToro && cruce(razaToro)) || (!!madreGenetica && /GIROLAND/i.test(madreGenetica.raza)) || (!!madreGenetica && cruce(madreGenetica.raza) && !razaToro && !!nombre);
  const r = proporcionEsperada(nombre ? { raza: razaToro, proporcion: t?.proporcion ?? '' } : null, madreGenetica ? { raza: madreGenetica.raza, grado: madreGenetica.grado } : null);
  const falta = r.falta === 'falta la raza del toro' && nombre && !t ? `«${nombre}» no está en el catálogo de toros` : r.falta;
  // un puro con un puro de la misma raza (Gyr × Gyr, Holstein × Holstein) no es Girolando: no se muestra
  const puro = r.valor === 0 || r.valor === 1;
  return { valor: r.valor, texto: r.valor !== null ? r.texto : falta ? falta[0].toUpperCase() + falta.slice(1) : '', grado: r.valor !== null && r.valor > 0 && r.valor < 1 ? fraccion(r.valor) : '', aplica: aplica && !puro };
}
