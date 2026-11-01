// Qué animales entran a una jornada o campaña (v0.9.22, pedido del 01/11/2026): todo con listas desplegables, también la
// tropa (Lote), en un panel compacto; abajo, cuántos entran y cuáles (lista con buscador y ▾ por columna). Lo mismo
// sirve para cambiar los animales de una jornada o campaña ya creada: ahí aparece el dato «En la lista actual» (Sí / No),
// que empieza marcado en «Sí», para sumar o quitar sin empezar de cero.
// Si lo único elegido son tropas (Lote), la jornada queda por tropas: quien cambia de tropa entra o sale de la lista.
import { useMemo, useState } from 'react';
import type { Dimension, Filtros } from '../../../packages/reglas/src/filtros.ts';
import { EN_BLANCO, aplicarFiltros, filtroVacio, textoFiltro } from '../../../packages/reglas/src/filtros.ts';
import { seleccionarPorTrabajos } from '../../../packages/reglas/src/campanas.ts';
import { fmt } from '../../../packages/reglas/src/texto.ts';
import type { Datos } from '../../App.tsx';
import FiltrosDatos from '../../componentes/FiltrosDatos.tsx';
import TablaDatos from '../../componentes/TablaDatos.tsx';
import { GRUPOS_FILTRO, dimensionesAnimal } from '../../datos/dimensionesAnimal.ts';
import { conBaja } from '../../datos/identidad.ts';
import type { Animal } from '../../datos/tipos.ts';
import { num } from '../../util.ts';
import { ElegirTrabajos, columnasDatos, useTrabajos } from './Campanas.tsx';

export const DIM_LISTA = 'x:lista';
const DIM_LOTE = 'c:lote';

export interface OpcionesSeleccion {
  /** Al editar: los que hoy están en la lista (aparece el dato «En la lista actual», filtrado en «Sí»). */
  enLista?: Set<string> | null;
  /** Al editar una jornada por tropas: esas tropas ya elegidas en el filtro Lote. */
  lotes?: string[];
}

/** El estado de la selección y lo que sale de ella. */
export function useSeleccion(datos: Datos, op: OpcionesSeleccion = {}) {
  const activos = useMemo(() => datos.animales.filter((a) => !conBaja(a)), [datos.animales]);
  const base = useMemo(() => dimensionesAnimal(datos), [datos.animales, datos.eventos, datos.trabajos, datos.alertas, datos.partos, datos.sanidad, datos.pasadas]);
  const enLista = op.enLista ?? null;
  // la tropa primero (es lo que más se usa) y, al editar, «En la lista actual»
  const dims = useMemo<Dimension<Animal>[]>(() => {
    const lote = base.filter((d) => d.clave === DIM_LOTE);
    const resto = base.filter((d) => d.clave !== DIM_LOTE);
    const lista: Dimension<Animal>[] = enLista ? [{ clave: DIM_LISTA, titulo: 'En la lista actual', grupo: 'Lo principal', tipo: 'lista', valores: (a) => [enLista.has(a.id) ? 'Sí' : 'No'] }] : [];
    return [...lista, ...lote.map((d) => ({ ...d, titulo: 'Tropa (lote)' })), ...resto];
  }, [base, enLista]);
  const [filtros, setFiltros] = useState<Filtros>((): Filtros =>
    enLista ? { [DIM_LISTA]: { tipo: 'lista', sel: ['Sí'] } } : op.lotes?.length ? { [DIM_LOTE]: { tipo: 'lista', sel: op.lotes } } : {});
  const [porTrabajos, setPorTrabajos] = useState(false);
  const [elegidos, setElegidos] = useState<Set<string>>(new Set());
  const [modoT, setModoT] = useState<'trabajados' | 'no'>('trabajados');
  const [visibles, setVisibles] = useState<Animal[]>([]);
  const trabajos = useTrabajos(datos);
  const elegidosT = trabajos.filter((x) => elegidos.has(x.clave));
  const porT = useMemo(() => {
    if (!porTrabajos || !elegidosT.length) return activos;
    const ids = new Set(seleccionarPorTrabajos(activos.map((a) => a.id), elegidosT, modoT));
    return activos.filter((a) => ids.has(a.id));
  }, [activos, porTrabajos, elegidosT.map((x) => x.clave).join('|'), modoT]);
  const candidatos = useMemo(() => aplicarFiltros(porT, dims, filtros), [porT, dims, filtros]);
  const activosF = Object.keys(filtros).filter((k) => !filtroVacio(filtros[k]));
  const fl = filtros[DIM_LOTE];
  const enTabla = visibles.length !== candidatos.length;
  // solo tropas (sin «(En blanco)»): la jornada queda por tropas
  const lotes = activosF.length === 1 && activosF[0] === DIM_LOTE && fl?.tipo === 'lista' && !fl.sel.includes(EN_BLANCO) && !(porTrabajos && elegidosT.length) && !enTabla ? fl.sel : [];
  const filtrado = !lotes.length && (activosF.length > 0 || (porTrabajos && elegidosT.length > 0) || enTabla);
  const texto = () => [
    lotes.length ? `Tropas: ${lotes.join(', ')}` : !filtrado ? 'Todos los activos' : '',
    porTrabajos && elegidosT.length ? `${modoT === 'trabajados' ? 'Trabajados' : 'NO trabajados'} en: ${elegidosT.map((x) => x.nombre).join('; ')}` : '',
    ...(lotes.length ? [] : activosF.map((k) => { const d = dims.find((x) => x.clave === k); return d ? textoFiltro(d, filtros[k], fmt) : ''; })),
    enTabla ? `y en la tabla: ${num(visibles.length)} de ${num(candidatos.length)}` : '',
  ].filter(Boolean).join(' · ');
  return {
    dims, filtros, setFiltros, porTrabajos, setPorTrabajos, elegidos, setElegidos, modoT, setModoT, trabajos, porT, candidatos, visibles, setVisibles,
    /** Tropas elegidas (si es lo único): la lista sigue a las tropas. */
    lotes,
    /** La lista queda con exactamente los `visibles`. */
    filtrado,
    texto,
  };
}

export type Seleccion = ReturnType<typeof useSeleccion>;

/** El panel: filtros en listas desplegables, participación en trabajos y la lista de los que entran. */
/** `fija` (campañas): la lista queda con esos animales aunque cambien de tropa. */
export function PanelSeleccion({ s, pie, fija = false }: { s: Seleccion; pie?: string; fija?: boolean }) {
  const columnas = useMemo(columnasDatos, []);
  return (
    <div className="elegir-animales">
      <FiltrosDatos filas={s.porT} dims={s.dims} filtros={s.filtros} setFiltros={s.setFiltros} grupos={GRUPOS_FILTRO} abiertos={1} compacto />
      <label className="fd-check"><input type="checkbox" checked={s.porTrabajos} onChange={() => s.setPorTrabajos(!s.porTrabajos)} /> Elegir también por participación en trabajos (trabajados o NO trabajados en una IATF, un pesaje, una vacuna…)</label>
      {s.porTrabajos && <ElegirTrabajos trabajos={s.trabajos} elegidos={s.elegidos} setElegidos={s.setElegidos} modo={s.modoT} setModo={s.setModoT} />}
      <div className="entran">
        <strong>{num(s.visibles.length)}</strong>
        <span>
          <b>{s.visibles.length === 1 ? 'Animal entra' : 'Animales entran'}</b>
          <span className="muted">{s.lotes.length && !fija ? `Por tropa (${s.lotes.join(', ')}): si un animal cambia de tropa, entra o sale de la lista.` : s.filtrado || s.lotes.length ? s.texto() : 'Sin filtros: todos los activos.'}{s.visibles.length !== s.candidatos.length ? ` Quitaste ${num(s.candidatos.length - s.visibles.length)} con ▾ en la lista.` : ''}</span>
        </span>
      </div>
      <TablaDatos filas={s.candidatos} clave={(a) => a.id} columnas={columnas} alto="300px" alFiltrar={s.setVisibles} />
      <span className="suave">{pie ?? 'Un animal que no está en la lista se puede trabajar igual: queda marcado «fuera de lista».'}</span>
    </div>
  );
}
