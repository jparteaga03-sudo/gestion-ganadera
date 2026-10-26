// Donantes y genealogía: cuántos animales con registro hay por raza, el puntaje automático de cada donante (ovocitos
// viables por aspiración, preñez por embrión y la leche de sus hijas o la ganancia de peso de sus hijos), las lecheras
// registradas de la más a la menos productiva, las Nelore registradas de la que más a la que menos gana peso y el árbol
// genealógico de cualquier animal (ancestros y descendientes).
import { useMemo } from 'react';
import type { DatosDonante } from '../../../packages/reglas/src/asocebu.ts';
import { calificarDonantes, razaAsocebu, tieneRegistro } from '../../../packages/reglas/src/asocebu.ts';
import { claveRegistro } from '../../../packages/reglas/src/familia.ts';
import { estadisticaVaca } from '../../../packages/reglas/src/leche.ts';
import { ultimoPeso } from '../../../packages/reglas/src/pesajes.ts';
import { conBaja } from '../../datos/identidad.ts';
import type { Animal, EventoTrabajo } from '../../datos/tipos.ts';
import { num } from '../../util.ts';
import TablaDatos from '../../componentes/TablaDatos.tsx';
import { ChipAnimal, textoAnimal } from '../Identidad.tsx';
import type { Ctx } from './comun.tsx';
import { ArbolGenealogico } from './Arbol.tsx';

const tipoReg = (a: Animal) => (a.rgd ? 'RGD' : a.la ? 'L.A.' : a.rgn ? 'RGN' : a.areteA ? 'Arete ASOCEBÚ' : a.tipoRegistro === 'Holstein (ASOCRALE)' ? 'ASOCRALE' : '');

export function PestanaDonantes({ ctx }: { ctx: Ctx }) {
  const { datos } = ctx;
  const c = useMemo(() => {
    const activos = datos.animales.filter((a) => !conBaja(a));
    const reg = activos.filter(tieneRegistro);
    const porRaza = new Map<string, Record<string, number>>();
    for (const a of reg) {
      const r = razaAsocebu(a.raza) || a.raza;
      const x = porRaza.get(r) ?? {};
      const t = tipoReg(a);
      x[t] = (x[t] ?? 0) + 1;
      x.total = (x.total ?? 0) + 1;
      porRaza.set(r, x);
    }
    const trab = new Map<string, EventoTrabajo[]>();
    for (const e of datos.trabajos) trab.set(e.animalId, [...(trab.get(e.animalId) ?? []), e]);
    const leche = (id: string) => estadisticaVaca((trab.get(id) ?? []).filter((e) => e.tipo === 'leche').map((e) => ({ animalId: e.animalId, fecha: e.fecha, valor: e.valor, texto: e.texto }))).promedio;
    const ganancia = (id: string) => ultimoPeso((trab.get(id) ?? []).map((e) => ({ ...e, animal: e.animalId })))?.ganancia ?? null;
    const prom = (l: (number | null)[]) => { const v = l.filter((x): x is number => x !== null); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null; };
    // donantes: con la función Donante o con aspiraciones
    const asp = new Map<string, number[]>();
    for (const e of datos.eventos) if (e.tipo === 'aspiracion') asp.set(e.animalId, [...(asp.get(e.animalId) ?? []), Number(e.datos?.viables ?? 0)]);
    const diag = new Map<string, string>();
    for (const e of datos.eventos) if (e.vieneDe && (e.tipo === 'diagnostico' || e.tipo === 'control')) diag.set(e.vieneDe, e.resultado);
    const transf = new Map<string, { t: number; p: number }>();
    for (const e of datos.eventos) {
      if (e.tipo !== 'transferencia' || !e.donante.trim()) continue;
      const k = claveRegistro(e.donante);
      const x = transf.get(k) ?? { t: 0, p: 0 };
      if (diag.has(e.id)) { x.t++; if (diag.get(e.id)!.startsWith('Preñada')) x.p++; }
      transf.set(k, x);
    }
    const donantes = activos.filter((a) => a.funciones.includes('Donante') || asp.has(a.id));
    const dd: DatosDonante[] = donantes.map((a) => {
      const hijos = [...new Set([...(ctx.familia.hijosGeneticos.get(a.id) ?? []), ...(ctx.familia.hijosParidos.get(a.id) ?? [])])];
      const tr = [a.rgn, a.rgd, a.la, a.areteA].filter(Boolean).map(claveRegistro).map((k) => transf.get(k)).find(Boolean) ?? { t: 0, p: 0 };
      return {
        id: a.id, raza: a.raza, viables: asp.get(a.id) ?? [], transferidos: tr.t, prenadas: tr.p,
        lecheHijas: prom(hijos.filter((h) => ctx.porId.get(h)?.sexo === 'Hembra').map(leche)), gananciaHijos: prom(hijos.map(ganancia)),
      };
    });
    const cal = new Map(calificarDonantes(dd).map((x) => [x.id, x]));
    const lecheras = reg.filter((a) => ['Gyr', 'Girolando'].includes(razaAsocebu(a.raza)) && a.sexo === 'Hembra').map((a) => ({ a, v: leche(a.id) })).filter((x) => x.v !== null).sort((x, y) => y.v! - x.v!);
    const nelore = reg.filter((a) => razaAsocebu(a.raza) === 'Nelore').map((a) => ({ a, v: ganancia(a.id) })).filter((x) => x.v !== null).sort((x, y) => y.v! - x.v!);
    dd.sort((x, y) => (cal.get(y.id)?.puntaje ?? -1) - (cal.get(x.id)?.puntaje ?? -1));
    return { reg, porRaza, dd, cal, lecheras, nelore };
  }, [datos.animales, datos.eventos, datos.trabajos, ctx.familia, ctx.porId]);
  const tipos = ['RGD', 'L.A.', 'RGN', 'Arete ASOCEBÚ', 'ASOCRALE'];
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div className="rejilla">
        {[...c.porRaza.entries()].sort((a, b) => (b[1].total ?? 0) - (a[1].total ?? 0)).map(([r, x]) => (
          <div key={r} className="tarjeta dato"><span className="etiqueta">{r}</span><span className="valor">{num(x.total ?? 0)}</span><span className="detalle">{tipos.filter((t) => x[t]).map((t) => `${t} ${num(x[t])}`).join(' · ')}</span></div>
        ))}
      </div>
      <div className="tarjeta" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <h2>Donantes ({num(c.dd.length)}) · Puntaje automático</h2>
        <TablaDatos filas={c.dd} clave={(d) => d.id} columnas={[
          { titulo: 'Donante', valor: (d) => textoAnimal(ctx.porId.get(d.id)!), celda: (d) => <ChipAnimal a={ctx.porId.get(d.id)!} /> },
          { titulo: 'Raza', valor: (d) => d.raza },
          { titulo: 'Puntaje', num: true, valor: (d) => c.cal.get(d.id)?.puntaje ?? null, celda: (d) => { const p = c.cal.get(d.id)?.puntaje; return p === null || p === undefined ? '—' : <strong>{p}</strong>; } },
          { titulo: 'Aspiraciones', num: true, valor: (d) => d.viables.length },
          { titulo: 'Viables por aspiración', num: true, valor: (d) => (d.viables.length ? d.viables.reduce((a, b) => a + b, 0) / d.viables.length : null), celda: (d) => (d.viables.length ? num(d.viables.reduce((a, b) => a + b, 0) / d.viables.length, 1) : '—') },
          { titulo: 'Preñez por embrión', num: true, valor: (d) => (d.transferidos ? d.prenadas / d.transferidos : null), celda: (d) => (d.transferidos ? `${num((100 * d.prenadas) / d.transferidos)} % (${num(d.prenadas)} de ${num(d.transferidos)})` : '—') },
          { titulo: 'Leche de sus hijas', num: true, valor: (d) => d.lecheHijas, celda: (d) => (d.lecheHijas === null ? '—' : `${num(d.lecheHijas, 1)} L`) },
          { titulo: 'Ganancia de sus hijos', num: true, valor: (d) => d.gananciaHijos, celda: (d) => (d.gananciaHijos === null ? '—' : `${num(d.gananciaHijos, 2)} kg/día`) },
        ]} />
        <span className="suave"><strong>Cómo se calcula el puntaje:</strong> el puntaje (0 a 100) compara a cada donante con las de su raza: ovocitos viables por aspiración, preñez de sus embriones transferidos y, según la raza, la leche de sus hijas (Gyr y Girolando) o la ganancia de peso de sus hijos (Nelore). Es el promedio de lo que tiene dato; mejora a medida que anotas embriones y controles.</span>
      </div>
      <div className="fila" style={{ alignItems: 'stretch' }}>
        <div className="tarjeta" style={{ flex: '1 1 420px', display: 'flex', flexDirection: 'column', gap: 8 }}>
          <h2>Lecheras registradas: de la más a la menos productiva</h2>
          <TablaDatos alto="360px" filas={c.lecheras} clave={(x) => x.a.id} columnas={[
            { titulo: 'Vaca', valor: (x) => textoAnimal(x.a), celda: (x) => <ChipAnimal a={x.a} /> },
            { titulo: 'Raza', valor: (x) => x.a.raza },
            { titulo: 'Litros por día (promedio)', num: true, valor: (x) => x.v, celda: (x) => `${num(x.v!, 1)} L` },
          ]} />
        </div>
        <div className="tarjeta" style={{ flex: '1 1 420px', display: 'flex', flexDirection: 'column', gap: 8 }}>
          <h2>Nelore registradas: de la que más a la que menos gana peso</h2>
          <TablaDatos alto="360px" filas={c.nelore} clave={(x) => x.a.id} columnas={[
            { titulo: 'Animal', valor: (x) => textoAnimal(x.a), celda: (x) => <ChipAnimal a={x.a} /> },
            { titulo: 'Categoría', valor: (x) => x.a.categoria },
            { titulo: 'Ganancia diaria', num: true, valor: (x) => x.v, celda: (x) => `${num(x.v!, 2)} kg/día` },
          ]} />
        </div>
      </div>
      <ArbolGenealogico ctx={ctx} />
    </div>
  );
}
