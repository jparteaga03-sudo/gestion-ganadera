// REPRODUCCIÓN › Toros asignados (v0.9.9): el toro o semen que se le asigna a cada vaca antes de la inseminación, vaca por
// vaca o a todas las que dejan los filtros (por cualquier dato, como al armar una jornada). En la manga, el día de la
// inseminación, aparece ese toro; si no tiene, se elige del catálogo ahí mismo.
import { useMemo, useState } from 'react';
import type { Filtros } from '../../../packages/reglas/src/filtros.ts';
import { aplicarFiltros } from '../../../packages/reglas/src/filtros.ts';
import { aplicaRepro } from '../../../packages/reglas/src/campos.ts';
import { toroAsignado } from '../../../packages/reglas/src/toroAsignado.ts';
import { fmt } from '../../../packages/reglas/src/texto.ts';
import type { Datos } from '../../App.tsx';
import * as api from '../../datos/api.ts';
import { datosToroAsignado } from '../../datos/convertir.ts';
import { GRUPOS_FILTRO, dimensionesAnimal } from '../../datos/dimensionesAnimal.ts';
import { conBaja } from '../../datos/identidad.ts';
import type { Animal } from '../../datos/tipos.ts';
import { num } from '../../util.ts';
import FiltrosDatos from '../../componentes/FiltrosDatos.tsx';
import TablaDatos from '../../componentes/TablaDatos.tsx';
import { ChipAnimal, textoAnimal } from '../Identidad.tsx';

export function TorosAsignados({ datos, recargar }: { datos: Datos; recargar: () => Promise<void> }) {
  const [filtros, setFiltros] = useState<Filtros>({});
  const [visibles, setVisibles] = useState<Animal[]>([]);
  const [cambios, setCambios] = useState<Map<string, string>>(new Map());
  const [todos, setTodos] = useState('');
  const [aviso, setAviso] = useState<{ ok: boolean; t: string } | null>(null);
  const [guardando, setGuardando] = useState(false);
  const vacas = useMemo(() => datos.animales.filter((a) => !conBaja(a) && aplicaRepro(a)), [datos.animales]);
  const porAnimal = useMemo(() => {
    const t = new Map<string, typeof datos.trabajos>();
    for (const e of datos.trabajos) t.set(e.animalId, [...(t.get(e.animalId) ?? []), e]);
    const r = new Map<string, typeof datos.eventos>();
    for (const e of datos.eventos) r.set(e.animalId, [...(r.get(e.animalId) ?? []), e]);
    return new Map(vacas.map((a) => [a.id, toroAsignado(t.get(a.id) ?? [], r.get(a.id) ?? [], { antesDe: '9999-12-31' })]));
  }, [vacas, datos.trabajos, datos.eventos]);
  const dims = useMemo(() => [
    ...dimensionesAnimal(datos),
    { clave: 'r:toroAsignado', titulo: 'Toro asignado', grupo: 'Reproducción', tipo: 'lista' as const, valores: (a: Animal) => [porAnimal.get(a.id)?.toro ?? ''] },
  ], [datos.animales, datos.eventos, datos.trabajos, datos.alertas, datos.partos, porAnimal]);
  const filas = useMemo(() => aplicarFiltros(vacas, dims, filtros), [vacas, dims, filtros]);
  const opciones = useMemo(() => datos.toros.map((t) => `${t.nombre} (${t.rgd ? 'RGD ' + t.rgd : 'sin RGD'})`).sort((a, b) => a.localeCompare(b)), [datos.toros]);
  const poner = (ids: string[], toro: string) => { const m = new Map(cambios); for (const id of ids) m.set(id, toro); setCambios(m); };
  const guardar = async () => {
    const l = [...cambios.entries()].filter(([id, toro]) => (porAnimal.get(id)?.toro ?? '') !== toro.trim()).map(([animalId, toro]) => ({ animalId, toro: toro.trim() }));
    if (!l.length) { setAviso({ ok: true, t: 'No hay cambios.' }); return; }
    setGuardando(true);
    try {
      await api.guardarTrabajos(datosToroAsignado(l, datos.hoy, 'Reproducción › Toros asignados', datos.info?.ultimaImportacion?.id ?? datos.importaciones[0]?.id ?? null, { cabanaId: datos.info?.cabanaId ?? 'el-reino', dispositivoId: datos.info?.dispositivoId ?? '' }));
      await recargar();
      setCambios(new Map());
      setAviso({ ok: true, t: `Toro asignado guardado en ${num(l.length)} ${l.length === 1 ? 'vaca' : 'vacas'}. En la manga, el día de la inseminación, aparece este toro.` });
    } catch (err) {
      setAviso({ ok: false, t: 'No se guardó: ' + api.textoError(err) });
    } finally {
      setGuardando(false);
    }
  };
  return (
    <div className="pagina" style={{ gap: 12 }}>
      {aviso && <div className={'aviso ' + (aviso.ok ? 'ok' : 'error')} onClick={() => setAviso(null)}><span>{aviso.t}</span></div>}
      <span className="muted">El toro que se asigne aquí aparece en la manga el día de la inseminación (con un botón para cambiarlo). Vale hasta que se insemine la vaca; después se asigna otro para el próximo servicio. Si una vaca no tiene toro asignado, en la manga se elige del catálogo.</span>
      <FiltrosDatos filas={vacas} dims={dims} filtros={filtros} setFiltros={setFiltros} grupos={GRUPOS_FILTRO} />
      <div className="panel" style={{ gap: 8 }}>
        <div className="fila" style={{ gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          <input list="toros-asignar" value={todos} onChange={(e) => setTodos(e.currentTarget.value)} placeholder="Toro o semen (del catálogo o escrito)" aria-label="Toro para las que se ven" style={{ maxWidth: 360 }} />
          <datalist id="toros-asignar">{opciones.map((o) => <option key={o} value={o} />)}</datalist>
          <button type="button" className="boton chico" disabled={!todos.trim() || !visibles.length} onClick={() => poner(visibles.map((a) => a.id), todos.trim())}>Asignar a las {num(visibles.length)} que se ven</button>
          <button type="button" className="boton chico" disabled={!visibles.length} onClick={() => poner(visibles.map((a) => a.id), '')}>Quitar el toro a las {num(visibles.length)}</button>
          <span style={{ marginLeft: 'auto' }} />
          {cambios.size > 0 && <button type="button" className="boton chico" onClick={() => setCambios(new Map())}>Deshacer los cambios</button>}
          <button type="button" className="boton chico primario" disabled={!cambios.size || guardando} onClick={() => void guardar()}>{guardando ? 'Guardando…' : `Guardar (${num(cambios.size)} cambios)`}</button>
        </div>
        <TablaDatos filas={filas} clave={(a) => a.id} alto="560px" alFiltrar={setVisibles} vacio="Ninguna vaca con esos filtros." columnas={[
          { titulo: 'Animal', valor: (a) => textoAnimal(a), celda: (a) => <ChipAnimal a={a} /> },
          { titulo: 'Tropa', valor: (a) => a.lote },
          { titulo: 'Categoría', valor: (a) => a.categoria },
          { titulo: 'Raza', valor: (a) => a.raza },
          { titulo: 'Estado reproductivo', valor: (a) => a.estadoRepro },
          { titulo: 'Toro asignado ahora', valor: (a) => porAnimal.get(a.id)?.toro ?? '', celda: (a) => { const x = porAnimal.get(a.id); return x ? <span>{x.toro}<div className="suave">{x.origen}{x.fecha ? ` · ${fmt(x.fecha)}` : ''}</div></span> : <span className="suave">Ninguno</span>; } },
          {
            titulo: 'Nuevo toro', sinFiltro: true, valor: (a) => cambios.get(a.id) ?? '',
            celda: (a) => (
              <input list="toros-asignar" className={'celda-toro' + (cambios.has(a.id) ? ' cambiado' : '')} value={cambios.get(a.id) ?? ''} placeholder={porAnimal.get(a.id)?.toro ? 'Cambiar…' : 'Asignar…'} aria-label={`Toro para ${textoAnimal(a)}`}
                onChange={(e) => { const m = new Map(cambios); m.set(a.id, e.currentTarget.value); setCambios(m); }} />
            ),
          },
        ]} />
      </div>
    </div>
  );
}
