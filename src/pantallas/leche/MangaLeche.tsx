// Días en leche de la vaca en la manga, durante un control lechero: días desde su último parto, su lactancia y las
// alertas (pico productivo, más de 90 días abiertos). Se muestra junto a los campos de leche de la manga.
import { useMemo } from 'react';
import { LIMITE_ABIERTOS, PICO_DESDE, PICO_HASTA, diasEnLeche, vacaEnLeche } from '../../../packages/reglas/src/leche.ts';
import { fmt } from '../../../packages/reglas/src/texto.ts';
import type { Datos } from '../../App.tsx';
import type { Animal } from '../../datos/tipos.ts';
import { num } from '../../util.ts';
import { aLeche, litrosTxt } from './comun.tsx';
import { contextos, sinContexto } from './estado.ts';

export function DiasEnLeche({ animal, datos, fecha }: { animal: Animal; datos: Datos; fecha: string }) {
  const ctx = useMemo(() => contextos(datos), [datos.animales, datos.partos, datos.eventos]);
  const c = ctx.get(animal.id) ?? sinContexto;
  // los controles de antes de hoy (el de hoy se está tomando)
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
      {del !== null && del >= PICO_DESDE && del <= PICO_HASTA && <span className="pildora ambar"><span className="t">En su pico productivo</span></span>}
      {del !== null && del > LIMITE_ABIERTOS && !v.servicio && <span className="pildora rojo"><span className="t">{num(del)} días abierta (sin servicio)</span></span>}
    </div>
  );
}
