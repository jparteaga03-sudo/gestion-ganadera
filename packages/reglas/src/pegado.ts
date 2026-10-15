// «Pegar comparando con Excel»: un bloque copiado de Excel con su fila de títulos se une, fila por fila,
// con los animales de la app por el chip, el N.º de ternero o el lomo (no por la posición).
import type { CampoInventario } from './columnas.ts';
import { CAMPOS_INVENTARIO, normTitulo } from './columnas.ts';
import { lomoNorm, numNorm } from './texto.ts';

/** Campo del Excel → campo de la planilla. */
export const DESTINO_DE_CAMPO: Partial<Record<CampoInventario, string>> = {
  eid: 'eid', lid: 'lomo', ternero: 'ternero', rgn: 'rgn', rgd: 'rgd', la: 'la', areteA: 'areteA', raza: 'raza',
  nacimiento: 'nacimiento', categoria: 'categoria', lote: 'lote', madreEid: 'madreEid', madreLid: 'madreLid', donante: 'donante',
  padre: 'padre', estado: 'estado', sexo: 'sexo', nota: 'nota', fpp: 'partoProbable', servicio: 'fechaServicio', repro: 'estadoRepro',
};

/** Para cada columna pegada, a qué campo de la planilla va (o null si no se reconoce). Cada campo se usa una vez. */
export function reconocerColumnasPegadas(titulos: string[], destinos: { clave: string; titulo: string }[]): (string | null)[] {
  const usados = new Set<string>();
  return titulos.map((t) => {
    const n = normTitulo(t);
    if (!n) return null;
    let d: string | null = null;
    const porTitulo = destinos.find((x) => normTitulo(x.titulo) === n);
    if (porTitulo) d = porTitulo.clave;
    else {
      const c = CAMPOS_INVENTARIO.find((x) => x.reconoce(n));
      if (c) d = DESTINO_DE_CAMPO[c.campo] ?? null;
    }
    if (!d || usados.has(d) || !destinos.some((x) => x.clave === d)) return null;
    usados.add(d);
    return d;
  });
}

export interface IdentificablePegado {
  id: string;
  eid: string;
  eid4: string;
  lomo: string;
  ternero: string;
  raza: string;
}

export interface FilaUnida<T> {
  /** Índice de la fila dentro de lo pegado (sin la fila de títulos). */
  indice: number;
  animal: T | null;
  por: string;
  candidatos: number;
  /** Cómo se identificó en Excel (para mostrarlo). */
  dato: string;
}

const razaClave = (x: string) => normTitulo(x).replace(/ MOCHO$/, '').replace(/^HOLANDO$/, 'HOLSTEIN');

export function unirFilas<T extends IdentificablePegado>(filas: string[][], destinos: (string | null)[], animales: T[]): FilaUnida<T>[] {
  const col = (clave: string) => destinos.indexOf(clave);
  const iEid = col('eid'), iTer = col('ternero'), iLomo = col('lomo'), iRaza = col('raza'), iE4 = col('eid4');
  const porChip = new Map<string, T[]>();
  const porUlt4 = new Map<string, T[]>();
  const porTer = new Map<string, T[]>();
  const porLomo = new Map<string, T[]>();
  const poner = (m: Map<string, T[]>, k: string, a: T) => m.set(k, [...(m.get(k) ?? []), a]);
  for (const a of animales) {
    if (a.eid) poner(porChip, a.eid, a);
    if (a.eid4) poner(porUlt4, a.eid4, a);
    else if (a.eid.length === 15) poner(porUlt4, a.eid.slice(-4), a);
    if (a.ternero) poner(porTer, numNorm(a.ternero), a);
    if (a.lomo) poner(porLomo, a.lomo, a);
  }
  const r: FilaUnida<T>[] = [];
  filas.forEach((f, indice) => {
    if (!f.some((x) => x.trim())) return;
    const celda = (i: number) => (i >= 0 ? (f[i] ?? '').trim() : '');
    let cand: T[] = [];
    let por = '';
    let dato = '';
    const e = celda(iEid).replace(/\s+/g, '').replace(/^…/, '') || celda(iE4).replace(/\s+/g, '');
    if (/^\d{15}$/.test(e)) { cand = porChip.get(e) ?? []; por = 'chip'; dato = 'chip ' + e; }
    else if (/^\d{4}$/.test(e)) {
      const exactos = animales.filter((a) => a.eid4 === e);
      cand = exactos.length ? exactos : porUlt4.get(e) ?? [];
      por = 'últimos 4 del chip'; dato = 'chip …' + e;
    }
    if (!cand.length && celda(iTer)) {
      let c = porTer.get(numNorm(celda(iTer))) ?? [];
      if (c.length > 1 && celda(iRaza)) {
        const rz = razaClave(celda(iRaza));
        const c2 = c.filter((a) => razaClave(a.raza) === rz);
        if (c2.length) c = c2;
      }
      if (c.length || !por) { cand = c; por = 'N.º de ternero'; dato = 'ternero ' + celda(iTer); }
    }
    if (!cand.length && celda(iLomo)) {
      const c = porLomo.get(lomoNorm(celda(iLomo))) ?? [];
      if (c.length || !por) { cand = c; por = 'lomo'; dato = 'lomo ' + celda(iLomo); }
    }
    if (!dato) dato = e ? 'chip ' + e : 'sin identificación';
    r.push({ indice, animal: cand.length === 1 ? cand[0] : null, por, candidatos: cand.length, dato });
  });
  return r;
}
