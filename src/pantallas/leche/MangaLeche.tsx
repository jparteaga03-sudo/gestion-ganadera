// La vaca en la manga durante un control lechero: días en leche desde su último parto, su lactancia y las alertas (pico
// productivo de 75 a 105 días, más de 90 días abiertos); lo que dio en el control anterior del hato (o «nuevo ingreso»)
// con la diferencia de hoy; y los avisos para secarla: por su parto (60 días antes) o por producir menos de 6 L por día.
import { useMemo } from 'react';
import type { EventoLeche } from '../../../packages/reglas/src/leche.ts';
import {
  ESTADO_PRODUCCION, LIMITE_ABIERTOS, LIMITE_SECAR_LITROS, PICO_DESDE, PICO_HASTA, diasEnLeche, fechaControlAnterior, resultadoAnterior,
  secarPorParto, totalDia, vacaEnLeche,
} from '../../../packages/reglas/src/leche.ts';
import { fmt } from '../../../packages/reglas/src/texto.ts';
import type { Datos } from '../../App.tsx';
import type { Animal } from '../../datos/tipos.ts';
import { num } from '../../util.ts';
import { aLeche, litrosTxt } from './comun.tsx';
import { contextos, sinContexto } from './estado.ts';

/** Los controles de leche de antes de `fecha` (el de hoy se está tomando). */
function anteriores(datos: Datos, fecha: string): EventoLeche[] {
  return datos.trabajos.filter((e) => e.tipo === 'leche' && e.fecha && e.fecha < fecha).map((e) => ({ ...aLeche(e), animalId: e.animalId }));
}

export function DiasEnLeche({ animal, datos, fecha }: { animal: Animal; datos: Datos; fecha: string }) {
  const ctx = useMemo(() => contextos(datos), [datos.animales, datos.partos, datos.eventos]);
  const c = ctx.get(animal.id) ?? sinContexto;
  const evs = datos.trabajos.filter((e) => e.animalId === animal.id && e.tipo === 'leche' && e.fecha && e.fecha < fecha).map(aLeche);
  const v = vacaEnLeche(evs, c, fecha);
  const del = diasEnLeche(v.parto, fecha);
  return (
    <div className="ancho dias-en-leche" data-del={del ?? ''} style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', gridColumn: '1 / -1' }}>
      <span className="pildora azul"><span className="n">{del === null ? '—' : num(del)}</span><span className="t">días en leche</span></span>
      <span className="suave">
        {v.parto ? `Parió el ${fmt(v.parto)}` : 'Sin parto registrado'}
        {v.maximoLactancia !== null ? ` · máximo de la lactancia ${litrosTxt(v.maximoLactancia)}` : ''}
      </span>
      {del !== null && del >= PICO_DESDE && del <= PICO_HASTA && <span className="pildora ambar"><span className="t">En su pico productivo ({PICO_DESDE}–{PICO_HASTA} días)</span></span>}
      {del !== null && del > LIMITE_ABIERTOS && !v.servicio && <span className="pildora rojo"><span className="t">{num(del)} días abierta (sin servicio)</span></span>}
    </div>
  );
}

/** Lo de la vaca en el control anterior del hato (para mostrarlo debajo de cada casilla de la manga). */
export function useLecheAnterior(animal: Animal | null, datos: Datos, fecha: string): { fAnt: string | null; ant: ReturnType<typeof resultadoAnterior> } {
  const todos = useMemo(() => anteriores(datos, fecha), [datos.trabajos, fecha]);
  const fAnt = fechaControlAnterior(todos, fecha);
  const ant = animal ? resultadoAnterior(todos.filter((e) => e.animalId === animal.id), fAnt) : null;
  return { fAnt, ant };
}

/** «anterior 11/09: 6,5 L», «anterior 11/09: seca», «nuevo ingreso» o «—» (sin control anterior en la app). */
export function textoAnterior(x: { fAnt: string | null; ant: ReturnType<typeof resultadoAnterior> }, cual: 'am' | 'pm' | 'total'): string {
  if (!x.fAnt) return '—';
  if (!x.ant) return 'nuevo ingreso';
  const d = fmt(x.fAnt).slice(0, 5);
  if (x.ant.texto !== ESTADO_PRODUCCION) return `anterior ${d}: ${x.ant.texto.toLowerCase()}`;
  const v = cual === 'am' ? x.ant.am : cual === 'pm' ? x.ant.pm : x.ant.total;
  return `anterior ${d}: ${v === null ? '—' : litrosTxt(v)}`;
}

/** Control anterior del hato: lo que dio esta vaca (mañana, tarde, total) y la diferencia con hoy; o «nuevo ingreso». */
export function AnteriorLeche({ animal, datos, fecha, am, pm }: { animal: Animal; datos: Datos; fecha: string; am: number | null; pm: number | null }) {
  const todos = useMemo(() => anteriores(datos, fecha), [datos.trabajos, fecha]);
  const fAnt = fechaControlAnterior(todos, fecha);
  const ant = resultadoAnterior(todos.filter((e) => e.animalId === animal.id), fAnt);
  const hoy = totalDia(am, pm);
  if (!fAnt) return <div className="ancho leche-anterior suave">Primer control en la app: no hay un control anterior para comparar.</div>;
  if (!ant) {
    const ultimo = todos.filter((e) => e.animalId === animal.id).sort((x, y) => (x.fecha ?? '').localeCompare(y.fecha ?? '')).pop();
    return (
      <div className="ancho leche-anterior nuevo">
        <strong>Nuevo ingreso:</strong> no estuvo en el control anterior ({fmt(fAnt)}).
        {ultimo ? ` Su último control fue el ${fmt(ultimo.fecha)} (${ultimo.texto === ESTADO_PRODUCCION ? litrosTxt(ultimo.valor) : ultimo.texto.toLowerCase()}).` : ' Es su primer control.'}
      </div>
    );
  }
  const prod = ant.texto === ESTADO_PRODUCCION;
  const dif = prod && hoy !== null && ant.total !== null ? Math.round((hoy - ant.total) * 10) / 10 : null;
  return (
    <div className="ancho leche-anterior">
      <span className="k">Control anterior ({fmt(fAnt)})</span>
      {prod
        ? <span>mañana <b>{litrosTxt(ant.am)}</b> · tarde <b>{litrosTxt(ant.pm)}</b> · total <b>{litrosTxt(ant.total)}</b></span>
        : <span><b>{ant.texto}</b></span>}
      {dif !== null && <span className={'dif ' + (dif >= 0 ? 'sube' : 'baja')}>hoy {litrosTxt(hoy)} ({dif > 0 ? '+' : dif < 0 ? '−' : '±'}{num(Math.abs(dif), 1).replace(',0', '')} L)</span>}
    </div>
  );
}

/** Avisos para secar: por su parto probable (60 días antes) y, con la mañana y la tarde anotadas, por menos de 6 L. */
export function AvisoSecar({ animal, datos, fecha, am, pm, seca, preguntar, secar, seguir }: {
  animal: Animal; datos: Datos; fecha: string; am: number | null; pm: number | null; seca: boolean;
  /** Mostrar la pregunta de «menos de 6 L» (la manga la abre al anotar la tarde). */
  preguntar: boolean; secar: () => void; seguir: () => void;
}) {
  const ctx = useMemo(() => contextos(datos), [datos.animales, datos.partos, datos.eventos]);
  const c = ctx.get(animal.id) ?? sinContexto;
  const evs = datos.trabajos.filter((e) => e.animalId === animal.id && e.tipo === 'leche' && e.fecha && e.fecha < fecha).map(aLeche);
  const v = vacaEnLeche(evs, c, fecha);
  const porParto = secarPorParto(v.partoProbable ?? animal.partoProbable, fecha);
  const t = totalDia(am, pm);
  if (seca) return null;
  return (
    <>
      {porParto && (
        <div className="ancho aviso-secar parto" role="status">
          <span><strong>Secar:</strong> parto probable {fmt(porParto.parto)} ({porParto.faltan >= 0 ? `faltan ${num(porParto.faltan)} días` : `pasó hace ${num(-porParto.faltan)} días`}).</span>
          <button type="button" className="boton chico primario" onClick={secar}>Secar ahora</button>
        </div>
      )}
      {preguntar && t !== null && t < LIMITE_SECAR_LITROS && (
        <div className="ancho aviso-secar bajo" role="alertdialog" aria-label="¿Secar esta vaca?">
          <span><strong>Esta vaca produce menos de {LIMITE_SECAR_LITROS} L/día</strong> ({litrosTxt(t)}). ¿Quieres secarla?</span>
          <span className="fila" style={{ gap: 6 }}>
            <button type="button" className="boton chico primario" onClick={secar}>Sí, secarla</button>
            <button type="button" className="boton chico" onClick={seguir}>No, sigue en producción</button>
          </span>
        </div>
      )}
    </>
  );
}
