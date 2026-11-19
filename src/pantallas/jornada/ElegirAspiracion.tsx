// Qué donantes entran a una aspiración (OPU), por raza (pedido del 19/11/2026). Se eligen una o más razas y cada una
// tiene su bloque: cuántas se pueden aspirar, en qué tropas están (algunas en lechería), la lista con «Quitar» y, aparte,
// las que no entran con el porqué y «Agregar». Las L.A. se suman con una casilla por raza. Reglas en
// packages/reglas/src/aspiracion.ts.
import { useEffect, useMemo, useState } from 'react';
import type { InfoOpu } from '../../../packages/reglas/src/aspiracion.ts';
import { MAX_GESTACION_OPU, MIN_POSPARTO_OPU, esDonanteOpu, evaluarOpu, listaOpu, razasOpu } from '../../../packages/reglas/src/aspiracion.ts';
import type { Datos } from '../../App.tsx';
import TablaDatos from '../../componentes/TablaDatos.tsx';
import { cumplimientoDe } from '../../datos/cumplimiento.ts';
import { registroDe } from '../../datos/identidad.ts';
import { infoAnimales } from '../../datos/infoAnimal.ts';
import type { Animal } from '../../datos/tipos.ts';
import { num } from '../../util.ts';
import { ChipAnimal } from '../Identidad.tsx';

export interface EleccionOpu { ids: string[]; texto: string }

export function ElegirAspiracion({ datos, cambiar }: { datos: Datos; cambiar: (e: EleccionOpu) => void }) {
  const donantes = useMemo(() => datos.animales.filter(esDonanteOpu), [datos.animales]);
  const razas = useMemo(() => razasOpu(datos.animales), [datos.animales]);
  const infos = useMemo(() => infoAnimales(datos), [datos.animales, datos.eventos, datos.trabajos, datos.sanidad, datos.partos, datos.hoy]);
  // parto dudoso: su última preñez esperada ya pasó la fecha y no tiene parto anotado
  const dudoso = useMemo(() => {
    const m = new Map<string, { esperado: string; resultado: string; faltan: number }>();
    for (const p of cumplimientoDe(datos)) { const u = m.get(p.animalId); if (!u || p.esperado > u.esperado) m.set(p.animalId, p); }
    const out = new Map<string, string>();
    for (const [id, p] of m) if (p.resultado === 'atrasada' || (p.resultado === 'plazo' && p.faltan < 0)) out.set(id, p.esperado);
    return out;
  }, [datos.animales, datos.eventos, datos.trabajos, datos.partos, datos.hoy]);
  const info = (id: string): InfoOpu => {
    const x = infos.get(id);
    return { gestacion: x?.prenez?.dias ?? null, diasParto: x?.diasParto ?? null, partoDudoso: dudoso.get(id) ?? null };
  };
  const [elegidas, setElegidas] = useState<string[]>([]);
  const [conLA, setConLA] = useState<Set<string>>(new Set());
  const [agregadas, setAgregadas] = useState<Set<string>>(new Set());
  const [quitadas, setQuitadas] = useState<Set<string>>(new Set());
  const [verNo, setVerNo] = useState<Set<string>>(new Set());
  const lista = useMemo(() => listaOpu(donantes, elegidas, conLA, info, { agregadas, quitadas }), [donantes, elegidas, conLA, agregadas, quitadas, infos, dudoso]);
  const porRaza = (r: string) => lista.filter((a) => a.raza === r);
  useEffect(() => {
    const partes = elegidas.map((r) => `${r} ${num(porRaza(r).length)}${conLA.has(r) ? ' (con las L.A.)' : ''}`);
    const ag = [...agregadas].filter((id) => lista.some((a) => a.id === id)).length;
    const qu = [...quitadas].filter((id) => donantes.some((a) => a.id === id && elegidas.includes(a.raza))).length;
    cambiar({ ids: lista.map((a) => a.id), texto: [`Aspiración: ${partes.join(', ') || 'ninguna raza'}`, ag ? `${num(ag)} agregadas a mano` : '', qu ? `${num(qu)} quitadas a mano` : ''].filter(Boolean).join(' · ') });
  }, [lista]);
  const alternar = <T,>(s: Set<T>, v: T): Set<T> => { const n = new Set(s); if (n.has(v)) n.delete(v); else n.add(v); return n; };
  const quitar = (id: string) => { setAgregadas((s) => { const n = new Set(s); n.delete(id); return n; }); setQuitadas((s) => new Set(s).add(id)); };
  const agregar = (id: string) => { setQuitadas((s) => { const n = new Set(s); n.delete(id); return n; }); setAgregadas((s) => new Set(s).add(id)); };

  const cuenta = (r: string) => donantes.filter((a) => a.raza === r && evaluarOpu(a, info(a.id), false).entra).length;
  return (
    <div className="elegir-opu">
      <span className="muted">Donantes que se pueden aspirar: primíparas y multíparas con RGD, vacías o preñadas de hasta 3 meses ({MAX_GESTACION_OPU} días), con {MIN_POSPARTO_OPU} días o más desde el parto. No entran las pendientes de confirmación ni las de parto dudoso. Elige una o más razas:</span>
      <div className="fila" style={{ gap: 8, flexWrap: 'wrap' }}>
        {razas.map((r) => (
          <button key={r} type="button" className={'boton' + (elegidas.includes(r) ? ' activo-opu' : '')} aria-pressed={elegidas.includes(r)} onClick={() => setElegidas(elegidas.includes(r) ? elegidas.filter((x) => x !== r) : [...elegidas, r])}>
            {elegidas.includes(r) ? '✓ ' : ''}{r} <span className="suave">· {num(cuenta(r))}</span>
          </button>
        ))}
      </div>
      {elegidas.length > 0 && (
        <div className="entran">
          <strong>{num(lista.length)}</strong>
          <span><b>{lista.length === 1 ? 'Donante para aspirar' : 'Donantes para aspirar'}</b><span className="muted">{elegidas.map((r) => `${r}: ${num(porRaza(r).length)}`).join(' · ')}</span></span>
        </div>
      )}
      {elegidas.map((r) => {
        const suyas = porRaza(r);
        const todas = donantes.filter((a) => a.raza === r);
        const noEntran = todas.filter((a) => !suyas.some((x) => x.id === a.id));
        const nLA = todas.filter((a) => evaluarOpu(a, info(a.id), true).entra && evaluarOpu(a, info(a.id), false).la).length;
        const tropas = [...suyas.reduce((m, a) => m.set(a.lote || 'Sin tropa', (m.get(a.lote || 'Sin tropa') ?? 0) + 1), new Map<string, number>())].sort((x, y) => y[1] - x[1]);
        return (
          <div key={r} className="bloque-opu panel raya">
            <div className="fila" style={{ gap: 10, alignItems: 'baseline', flexWrap: 'wrap' }}>
              <h3 style={{ margin: 0, fontSize: 18, textTransform: 'none', letterSpacing: 0 }}>{r}: {num(suyas.length)} para aspirar</h3>
              <label className="fd-check"><input type="checkbox" checked={conLA.has(r)} onChange={() => setConLA(alternar(conLA, r))} /> Sumar las L.A. de {r} ({num(nLA)})</label>
            </div>
            {tropas.length > 0 && <div className="fila" style={{ gap: 6, flexWrap: 'wrap' }}>{tropas.map(([t, n]) => <span key={t} className="pill">{t}: <b>{num(n)}</b></span>)}</div>}
            <TablaDatos<Animal> filas={suyas} clave={(a) => a.id} alto="320px" vacio={`Ninguna ${r} se puede aspirar hoy.`} columnas={[
              { titulo: 'Donante', valor: (a) => a.eid || registroDe(a), celda: (a) => <ChipAnimal a={a} sinLapiz /> },
              { titulo: 'Registro', valor: (a) => registroDe(a) },
              { titulo: 'Tropa', valor: (a) => a.lote },
              { titulo: 'Categoría', valor: (a) => a.categoria },
              { titulo: 'Estado', valor: (a) => evaluarOpu(a, info(a.id), conLA.has(r)).detalle },
              { titulo: 'Cómo entra', valor: (a) => (agregadas.has(a.id) ? 'Agregada a mano' : evaluarOpu(a, info(a.id), false).la ? 'L.A.' : 'Cumple') },
              { titulo: '', sinFiltro: true, valor: () => '', celda: (a) => <button type="button" className="boton chico" onClick={() => quitar(a.id)}>Quitar</button> },
            ]} />
            <button type="button" className="boton chico" style={{ alignSelf: 'flex-start' }} onClick={() => setVerNo(alternar(verNo, r))}>{verNo.has(r) ? 'Ocultar' : 'Ver'} las que no entran ({num(noEntran.length)})</button>
            {verNo.has(r) && (
              <TablaDatos<Animal> filas={noEntran} clave={(a) => a.id} alto="300px" vacio="Todas entran." columnas={[
                { titulo: 'Donante', valor: (a) => a.eid || registroDe(a), celda: (a) => <ChipAnimal a={a} sinLapiz /> },
                { titulo: 'Registro', valor: (a) => registroDe(a) },
                { titulo: 'Tropa', valor: (a) => a.lote },
                { titulo: 'Por qué no entra', valor: (a) => (quitadas.has(a.id) ? 'Quitada a mano' : evaluarOpu(a, info(a.id), conLA.has(r)).motivo), ancho: 320 },
                { titulo: '', sinFiltro: true, valor: () => '', celda: (a) => <button type="button" className="boton chico" onClick={() => agregar(a.id)}>Agregar</button> },
              ]} />
            )}
          </div>
        );
      })}
    </div>
  );
}
