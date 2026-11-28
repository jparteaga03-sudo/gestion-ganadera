// Partos en la hoja de vida reproductiva (pedido del 27/11/2026: «en el historial reproductivo no aparecen los partos con
// fechas»). Cada parto de la vaca, con su fecha: las crías que el inventario dice que parió (en FIV, la receptora) y los
// partos registrados en NACIMIENTOS (también abortos y mortinatos), sin repetir. Solo para mostrar: no cambia ningún
// cálculo (cumplimiento, abortos, candidatas siguen con sus propias reglas).
import { createContext } from 'react';
import { indiceFamilia } from '../../packages/reglas/src/familia.ts';
import { diasEntre, fmt } from '../../packages/reglas/src/texto.ts';
import type { Parto } from '../../packages/reglas/src/nacimientos.ts';
import type { Animal, EventoRepro } from '../datos/tipos.ts';

export interface DatosPartos { animales: Animal[]; partos: Parto[] }
/** Lo que hace falta para armar los partos (lo da App). */
export const DatosPartosCtx = createContext<DatosPartos | null>(null);

let cache: { animales: Animal[]; fam: ReturnType<typeof indiceFamilia>; porId: Map<string, Animal> } | null = null;
function familiaDe(animales: Animal[]) {
  if (!cache || cache.animales !== animales) cache = { animales, fam: indiceFamilia(animales), porId: new Map(animales.map((a) => [a.id, a])) };
  return cache;
}

const ident = (c: { ternero: string; eid: string }) => (c.ternero ? `ternero ${c.ternero}` : c.eid ? `…${c.eid.slice(-4)}` : 'cría sin número');
const kg = (n: number | null | undefined) => (n == null ? '' : `${String(n).replace('.', ',')} kg al nacer`);

function textoCria(h: Animal | undefined, c: { ternero: string; eid: string; sexo: string; viva: boolean; peso: number | null; raza?: string }, fechaParto: string): string {
  const estado = !c.viva ? 'nació muerta'
    : h && h.estado !== 'Activo' ? `${h.estado.toLowerCase()}${h.bajaFecha ? ` el ${fmt(h.bajaFecha)}` : ''}${h.bajaFecha && diasEntre(fechaParto, h.bajaFecha) <= 1 ? ' (al nacer)' : ''}`
      : 'viva';
  return [ident(c), c.sexo || '', c.raza || '', estado, kg(c.peso)].filter(Boolean).join(' · ');
}

/** Los partos de una vaca como eventos de la hoja de vida (tipo «parto»). */
export function eventosDeParto(animalId: string, d: DatosPartos): EventoRepro[] {
  const { fam, porId } = familiaDe(d.animales);
  const out: EventoRepro[] = [];
  const registrados = d.partos.filter((p) => p.madreId === animalId);
  const enRegistro = new Set(registrados.flatMap((p) => p.crias.map((c) => c.animalId).filter(Boolean)));
  const base = { animalId, importacionId: '', fechaAprox: false, donante: '', donanteId: null, sexoFeto: '', razaEsperada: '', empresa: '', programa: '', vieneDe: null, datos: {} };
  for (const p of registrados) {
    const n = p.crias.length;
    const titulo = p.tipo === 'Aborto' ? 'Aborto' : p.tipo === 'Mortinato' ? 'Parto: cría muerta (mortinato)' : `Parto${n > 1 ? ` de ${n === 2 ? 'mellizos' : n + ' crías'}` : ''}${p.tipo && p.tipo !== 'Normal' && p.tipo !== 'Mellizos' ? ` (${p.tipo.toLowerCase()})` : ''}`;
    const crias = p.crias.map((c) => textoCria(c.animalId ? porId.get(c.animalId) : undefined, c, p.fecha));
    out.push({
      ...base, id: 'parto-reg|' + p.id, fecha: p.fecha, tipo: 'parto', titulo, resultado: '', toro: p.padre,
      detalle: [crias.length ? `Cría${crias.length > 1 ? 's' : ''}: ${crias.join('; ')}` : '', p.padre ? `Padre: ${p.padre}` : '', p.metodo ? `Método: ${p.metodo}` : '', p.donante ? `Donante: ${p.donante} (esta vaca es la receptora)` : '', p.separado ? 'Se separó de la madre' : '', p.nota].filter(Boolean).join(' · '),
      origen: 'NACIMIENTOS · Registrar parto',
    });
  }
  // las crías del inventario que no vinieron de un parto registrado (mellizos: el mismo parto si nacieron a 3 días o menos)
  const hijos = (fam.hijosParidos.get(animalId) ?? []).map((id) => porId.get(id)).filter((h): h is Animal => !!h && !!h.nacimiento && !enRegistro.has(h.id))
    .filter((h) => !registrados.some((p) => Math.abs(diasEntre(p.fecha, h.nacimiento!)) <= 30))
    .sort((a, b) => a.nacimiento!.localeCompare(b.nacimiento!));
  const grupos: Animal[][] = [];
  for (const h of hijos) {
    const g = grupos[grupos.length - 1];
    if (g && Math.abs(diasEntre(g[0].nacimiento!, h.nacimiento!)) <= 3) g.push(h); else grupos.push([h]);
  }
  for (const g of grupos) {
    const f = g[0].nacimiento!;
    const geneticas = g.filter((h) => h.donante?.trim());
    out.push({
      ...base, id: 'parto-inv|' + g.map((h) => h.id).join('|'), fecha: f, tipo: 'parto', titulo: `Parto${g.length > 1 ? ' de mellizos' : ''}`, resultado: '', toro: g[0].padre,
      detalle: [
        `Cría${g.length > 1 ? 's' : ''}: ${g.map((h) => textoCria(h, { ternero: h.ternero, eid: h.eid, sexo: h.sexo, viva: !(h.estado === 'Muerto' && h.bajaFecha && diasEntre(f, h.bajaFecha) <= 0), peso: h.pesoNacimiento, raza: h.raza }, f)).join('; ')}`,
        g[0].padre ? `Padre: ${g[0].padre}` : '',
        geneticas.length ? `Donante: ${geneticas[0].donante} (esta vaca es la receptora)` : '',
      ].filter(Boolean).join(' · '),
      origen: 'ANIMALES · Madre de la cría',
    });
  }
  return out;
}
