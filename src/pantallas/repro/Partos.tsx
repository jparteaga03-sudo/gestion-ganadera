// Historial de partos: cada parto con su madre (o receptora), la cría, el padre, el trabajo del que vino y cómo terminó
// la cría (al pie, destetada, muerta antes del destete o al nacer). Más los abortos anotados en los controles.
// `partosDeDatos` junta todo en un solo lugar (aquí se suma la tabla de partos de NACIMIENTOS cuando exista).
import { useMemo, useState } from 'react';
import type { Familia } from '../../../packages/reglas/src/familia.ts';
import { finDeCria } from '../../../packages/reglas/src/produccion.ts';
import { diasEntre, fmt, mayusculaInicial, toDate } from '../../../packages/reglas/src/texto.ts';
import type { Datos } from '../../App.tsx';
import type { Animal, EventoRepro } from '../../datos/tipos.ts';
import { num, ordenarConteo } from '../../util.ts';
import TablaDatos from '../../componentes/TablaDatos.tsx';
import { ChipAnimal, textoAnimal } from '../Identidad.tsx';
import { pct } from './comun.tsx';

export interface Parto {
  clave: string;
  madreId: string;
  fecha: string;
  /** Normal, Aborto (sin cría). */
  tipo: string;
  criaId: string | null;
  sexo: string;
  padre: string;
  /** Trabajo reproductivo del que vino (servicio 265 a 300 días antes). */
  trabajo: string;
  metodo: string;
  /** Al pie, Destetado, Muerto antes del destete, Muerto al nacer, Aborto. */
  fin: string;
  nota: string;
}

const FIN: Record<string, string> = { lactando: 'Al pie', desteto: 'Destetado', noDesteto: 'Muerto antes del destete', mortinato: 'Muerto al nacer' };

/** Todos los partos que la app conoce: las crías con fecha de nacimiento y madre enlazada, y los abortos anotados. */
export function partosDeDatos(datos: Datos, familia: Familia, porId: Map<string, Animal>): Parto[] {
  const servicios = new Map<string, EventoRepro[]>();
  for (const e of datos.eventos) if (e.tipo === 'inseminacion' || e.tipo === 'transferencia' || e.tipo === 'monta') servicios.set(e.animalId, [...(servicios.get(e.animalId) ?? []), e]);
  const L: Parto[] = [];
  for (const [madreId, hijos] of familia.hijosParidos) {
    for (const id of hijos) {
      const h = porId.get(id);
      if (!h?.nacimiento) continue;
      const sv = (servicios.get(madreId) ?? []).find((e) => e.fecha && (() => { const d = diasEntre(e.fecha!, h.nacimiento!); return d >= 265 && d <= 300; })());
      const don = familia.donanteId.get(id);
      L.push({
        clave: 'c:' + id, madreId, fecha: h.nacimiento, tipo: 'Normal', criaId: id, sexo: h.sexo, padre: h.padre || sv?.toro || '',
        trabajo: sv?.programa ?? '', metodo: don && don !== madreId ? 'FIV' : sv?.tipo === 'transferencia' ? 'TE' : sv ? 'IA' : '',
        fin: FIN[finDeCria({ id, nacimiento: h.nacimiento, estado: h.estado, categoria: h.categoria, bajaFecha: h.bajaFecha }, datos.hoy)], nota: '',
      });
    }
  }
  // partos registrados en NACIMIENTOS: el tipo (distócico, cesárea…), las crías muertas al nacer y los abortos
  const ya = new Map(L.map((x, i) => [x.criaId ?? '', i]));
  for (const pr of datos.partos ?? []) {
    if (pr.tipo === 'Aborto' || !pr.crias.length) {
      L.push({ clave: 'pa:' + pr.id, madreId: pr.madreId, fecha: pr.fecha, tipo: 'Aborto', criaId: null, sexo: '', padre: pr.padre, trabajo: '', metodo: pr.metodo, fin: 'Aborto', nota: pr.nota });
      continue;
    }
    pr.crias.forEach((c, k) => {
      const i = c.animalId ? ya.get(c.animalId) : undefined;
      if (i !== undefined) {
        L[i] = { ...L[i], tipo: pr.tipo, metodo: L[i].metodo || pr.metodo, nota: [L[i].nota, pr.nota].filter(Boolean).join(' · '), fin: c.viva ? L[i].fin : 'Muerto al nacer' };
        return;
      }
      L.push({ clave: `pc:${pr.id}:${k}`, madreId: pr.madreId, fecha: pr.fecha, tipo: pr.tipo, criaId: c.animalId || null, sexo: c.sexo, padre: pr.padre, trabajo: '', metodo: pr.metodo, fin: c.viva ? 'Al pie' : 'Muerto al nacer', nota: pr.nota });
    });
  }
  for (const e of datos.eventos) {
    if (!/abort/i.test(e.resultado) || !e.fecha) continue;
    L.push({ clave: 'a:' + e.id, madreId: e.animalId, fecha: e.fecha, tipo: 'Aborto', criaId: null, sexo: '', padre: e.toro, trabajo: e.programa, metodo: '', fin: 'Aborto', nota: e.detalle });
  }
  return L.sort((a, b) => b.fecha.localeCompare(a.fecha));
}

export function HistorialPartos({ datos, familia, porId }: { datos: Datos; familia: Familia; porId: Map<string, Animal> }) {
  const [desdeTxt, setDesdeTxt] = useState('');
  const [hastaTxt, setHastaTxt] = useState('');
  const todos = useMemo(() => partosDeDatos(datos, familia, porId), [datos, familia, porId]);
  const f0 = desdeTxt.trim() ? toDate(desdeTxt.trim()) : null;
  const f1 = hastaTxt.trim() ? toDate(hastaTxt.trim()) : null;
  const vis = todos.filter((p) => (!f0 || p.fecha >= f0) && (!f1 || p.fecha <= f1));
  const porFin = ordenarConteo(vis.reduce((m, p) => { m[p.fin] = (m[p.fin] ?? 0) + 1; return m; }, {} as Record<string, number>));
  const n = (k: string) => vis.filter((p) => p.fin === k).length;
  const conCria = vis.filter((p) => p.criaId).length;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div className="tarjeta filtros-trabajos">
        <div className="fila" style={{ gap: 10, alignItems: 'flex-end' }}>
          <label className="campo-selector"><span>Desde</span><input type="text" value={desdeTxt} onChange={(e) => setDesdeTxt(e.currentTarget.value)} placeholder="dd/mm/aaaa" aria-label="Desde" /></label>
          <label className="campo-selector"><span>Hasta</span><input type="text" value={hastaTxt} onChange={(e) => setHastaTxt(e.currentTarget.value)} placeholder="dd/mm/aaaa" aria-label="Hasta" /></label>
          {(desdeTxt || hastaTxt) && <button className="boton chico" onClick={() => { setDesdeTxt(''); setHastaTxt(''); }}>Quitar fechas</button>}
          <span className="suave">{num(vis.length)} de {num(todos.length)} partos{porFin.length ? ' · ' + porFin.map(([k, x]) => `${mayusculaInicial(k.toLowerCase())} ${num(x)}`).join(' · ') : ''}</span>
        </div>
      </div>
      <div className="rejilla">
        <div className="tarjeta dato"><span className="etiqueta">Partos</span><span className="valor">{num(conCria)}</span><span className="detalle">{num(vis.filter((p) => p.sexo === 'Hembra').length)} hembras · {num(vis.filter((p) => p.sexo === 'Macho').length)} machos</span></div>
        <div className="tarjeta dato"><span className="etiqueta">Mal paridas</span><span className="valor">{num(n('Muerto al nacer') + n('Aborto'))}</span><span className="detalle">{num(n('Aborto'))} abortos · {num(n('Muerto al nacer'))} muertos al nacer</span></div>
        <div className="tarjeta dato"><span className="etiqueta">Muertos antes del destete</span><span className="valor">{num(n('Muerto antes del destete'))}</span><span className="detalle">{pct(n('Muerto antes del destete'), conCria)} de los nacidos</span></div>
        <div className="tarjeta dato"><span className="etiqueta">Destetados · Al pie</span><span className="valor">{num(n('Destetado'))} · {num(n('Al pie'))}</span><span className="detalle">Terneros vivos</span></div>
      </div>
      <div className="tarjeta">
        <TablaDatos<Parto> filas={vis} clave={(p) => p.clave} vacio="Ningún parto en esas fechas." animal={(p) => porId.get(p.madreId)} columnas={[
          { titulo: 'Fecha', valor: (p) => p.fecha, celda: (p) => fmt(p.fecha) },
          { titulo: 'Madre', valor: (p) => { const a = porId.get(p.madreId); return a ? textoAnimal(a) : ''; }, celda: (p) => { const a = porId.get(p.madreId); return a ? <ChipAnimal a={a} /> : '—'; } },
          { titulo: 'Raza', valor: (p) => porId.get(p.madreId)?.raza ?? '' },
          { titulo: 'Cría', valor: (p) => { const c = p.criaId ? porId.get(p.criaId) : null; return c ? textoAnimal(c) : ''; }, celda: (p) => { const c = p.criaId ? porId.get(p.criaId) : null; return c ? <ChipAnimal a={c} /> : '—'; } },
          { titulo: 'Sexo', valor: (p) => p.sexo },
          { titulo: 'Padre', valor: (p) => p.padre },
          { titulo: 'Método', valor: (p) => p.metodo },
          { titulo: 'Trabajo', valor: (p) => p.trabajo },
          { titulo: 'Cómo terminó', valor: (p) => p.fin, clase: (p) => (p.fin.startsWith('Muerto') || p.fin === 'Aborto' ? 'resultado mal' : p.fin === 'Destetado' ? 'resultado ok' : '') },
          { titulo: 'Nota', valor: (p) => p.nota },
        ]} />
        <span className="suave">Salen de las crías con fecha de nacimiento y madre (o receptora) enlazada, y de los abortos anotados en los controles. Con el módulo NACIMIENTOS se suman los partos que registres en la app.</span>
      </div>
    </div>
  );
}
