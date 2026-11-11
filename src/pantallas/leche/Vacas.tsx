// Submódulos de PRODUCCIÓN LECHERA por vaca: en producción (con sus días en leche), secas (y qué tan cerca están del
// parto) y las alertas (pico productivo y más de 90 días abiertos).
import { useState } from 'react';
import { LIMITE_ABIERTOS, PICO_DESDE, PICO_HASTA } from '../../../packages/reglas/src/leche.ts';
import type { VacaEnLeche } from '../../../packages/reglas/src/leche.ts';
import { diasEntre, fmt } from '../../../packages/reglas/src/texto.ts';
import type { Fecha } from '../../../packages/reglas/src/texto.ts';
import { num } from '../../util.ts';
import TablaDatos from '../../componentes/TablaDatos.tsx';
import type { ColumnaTabla } from '../../componentes/TablaDatos.tsx';
import { GraficoBarras } from '../../componentes/Graficos.tsx';
import { ChipAnimal, textoAnimal } from '../Identidad.tsx';
import { litrosTxt } from './comun.tsx';
import type { FilaVaca } from './estado.ts';

const promedio = (l: number[]) => (l.length ? Math.round(l.reduce((a, b) => a + b, 0) / l.length) : null);

export const textoPico = (v: VacaEnLeche) => (v.pico === 'dias' ? `En su pico (${num(v.del ?? 0)} días)` : v.pico === 'maximo' ? 'Máximo de su lactancia' : '');
export const textoAbiertos = (v: VacaEnLeche) =>
  v.diasAbiertos === null ? '' : v.servicio ? `${num(v.diasAbiertos)} (servida el ${fmt(v.servicio)})` : `${num(v.diasAbiertos)} sin servicio`;

const colVaca: ColumnaTabla<FilaVaca>[] = [
  { titulo: 'Vaca', valor: (x) => textoAnimal(x.a), celda: (x) => <ChipAnimal a={x.a} /> },
  { titulo: 'Raza', valor: (x) => x.a.raza },
  { titulo: 'Tropa', valor: (x) => x.a.lote },
];

/** Columnas de una vaca en ordeño (se usan también en las alertas). */
export function columnasOrdeno(): ColumnaTabla<FilaVaca>[] {
  return [
    ...colVaca,
    { titulo: 'Días en leche', num: true, valor: (x) => x.v.del, celda: (x) => (x.v.del === null ? <span className="suave">Sin parto</span> : <strong>{num(x.v.del)}</strong>), clase: (x) => (x.v.pico === 'dias' ? 'resultado ok' : '') },
    { titulo: 'Último parto', valor: (x) => x.v.parto ?? '', celda: (x) => fmt(x.v.parto) },
    { titulo: 'Último control', valor: (x) => x.v.ultimo?.fecha ?? '', celda: (x) => (x.v.estado === 'parida' ? <span className="suave">Parió después</span> : fmt(x.v.ultimo?.fecha)) },
    { titulo: 'Litros (último)', num: true, valor: (x) => (x.v.estado === 'produccion' ? x.v.ultimo?.valor ?? null : null), celda: (x) => (x.v.estado === 'produccion' ? litrosTxt(x.v.ultimo?.valor) : '—') },
    { titulo: 'Máximo de la lactancia', num: true, valor: (x) => x.v.maximoLactancia, celda: (x) => litrosTxt(x.v.maximoLactancia) },
    { titulo: 'Promedio de la lactancia', num: true, valor: (x) => x.v.promedioLactancia, celda: (x) => litrosTxt(x.v.promedioLactancia) },
    { titulo: 'Pico productivo', valor: (x) => textoPico(x.v), clase: (x) => (x.v.pico ? 'resultado ok' : '') },
    { titulo: 'Días abiertos', valor: (x) => textoAbiertos(x.v), clase: (x) => (x.v.abiertaMas90 ? 'resultado mal' : '') },
    { titulo: 'Parto probable', valor: (x) => x.v.partoProbable ?? '', celda: (x) => fmt(x.v.partoProbable) },
  ];
}

type Solo = 'todas' | 'pico' | 'abiertas';

export function VacasProduccion({ filas, abrir }: { filas: FilaVaca[]; abrir: (id: string) => void }) {
  const [solo, setSolo] = useState<Solo>('todas');
  const ordeno = filas.filter((x) => x.v.estado === 'produccion' || x.v.estado === 'parida');
  const pico = ordeno.filter((x) => x.v.pico);
  const abiertas = ordeno.filter((x) => x.v.abiertaMas90);
  const dels = ordeno.map((x) => x.v.del).filter((d): d is number => d !== null);
  const lista = (solo === 'pico' ? pico : solo === 'abiertas' ? abiertas : ordeno).sort((a, b) => (a.v.del ?? 1e9) - (b.v.del ?? 1e9));
  const rangos = [[0, PICO_DESDE, `< ${PICO_DESDE} días`], [PICO_DESDE, PICO_HASTA + 1, `${PICO_DESDE} a ${PICO_HASTA} (pico)`], [PICO_HASTA + 1, 151, `${PICO_HASTA + 1} a 150`], [151, 306, '151 a 305'], [306, Infinity, '306 o más']] as const;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div className="rejilla">
        <div className="tarjeta dato"><span className="etiqueta">Vacas en producción</span><span className="valor">{num(ordeno.length)}</span><span className="detalle">{(() => { const k = ordeno.filter((x) => x.v.estado === 'parida').length; return `${num(k)} ${k === 1 ? 'parida' : 'paridas'} después de su último control`; })()}</span></div>
        <div className="tarjeta dato"><span className="etiqueta">Días en leche (promedio)</span><span className="valor">{promedio(dels) === null ? '—' : num(promedio(dels)!)}</span><span className="detalle">{num(ordeno.length - dels.length)} sin parto registrado</span></div>
        <button className="tarjeta dato" style={{ textAlign: 'left', cursor: 'pointer', font: 'inherit' }} onClick={() => setSolo(solo === 'pico' ? 'todas' : 'pico')}><span className="etiqueta">En su pico productivo</span><span className="valor" style={{ color: 'var(--primario)' }}>{num(pico.length)}</span><span className="detalle">{PICO_DESDE} a {PICO_HASTA} días en leche o su máximo · Toca para ver</span></button>
        <button className="tarjeta dato" style={{ textAlign: 'left', cursor: 'pointer', font: 'inherit' }} onClick={() => setSolo(solo === 'abiertas' ? 'todas' : 'abiertas')}><span className="etiqueta">Más de {LIMITE_ABIERTOS} días abiertas</span><span className="valor" style={{ color: abiertas.length ? 'var(--rojo)' : undefined }}>{num(abiertas.length)}</span><span className="detalle">Sin servicio ni preñez desde el parto · Toca para ver</span></button>
      </div>
      <div className="tarjeta" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <div className="fila" style={{ gap: 6, alignItems: 'center' }}>
          {([['todas', `Todas (${num(ordeno.length)})`], ['pico', `En su pico (${num(pico.length)})`], ['abiertas', `+${LIMITE_ABIERTOS} días abiertas (${num(abiertas.length)})`]] as [Solo, string][]).map(([k, t]) => (
            <button key={k} className={'boton chico' + (solo === k ? ' primario' : '')} onClick={() => setSolo(k)}>{t}</button>
          ))}
        </div>
        <TablaDatos filas={lista} clave={(x) => x.id} alFila={(x) => abrir(x.id)} columnas={columnasOrdeno()} vacio="Ninguna vaca en producción en el filtro." />
        <span className="suave">Días en leche: desde su último parto (sus hijos y NACIMIENTOS) hasta hoy o el fin del rango elegido. Toca una vaca para ver su hoja.</span>
      </div>
      <div className="tarjeta">
        <GraficoBarras titulo="Vacas en producción por días en leche" unidad="vacas" barras={rangos.map(([lo, hi, etiqueta]) => ({ etiqueta, valor: dels.filter((d) => d >= lo && d < hi).length }))} />
      </div>
    </div>
  );
}

export function VacasSecas({ filas, hoy, abrir }: { filas: FilaVaca[]; hoy: Fecha; abrir: (id: string) => void }) {
  const secas = filas.filter((x) => x.v.estado === 'seca').sort((a, b) => (a.v.diasAlParto ?? 1e9) - (b.v.diasAlParto ?? 1e9));
  const en = (d: number) => secas.filter((x) => x.v.diasAlParto !== null && x.v.diasAlParto >= 0 && x.v.diasAlParto <= d).length;
  const atrasadas = secas.filter((x) => x.v.diasAlParto !== null && x.v.diasAlParto < 0).length;
  const sinPP = secas.filter((x) => x.v.diasAlParto === null).length;
  const r = (lo: number, hi: number) => secas.filter((x) => x.v.diasAlParto !== null && x.v.diasAlParto >= lo && x.v.diasAlParto <= hi).length;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div className="rejilla">
        <div className="tarjeta dato"><span className="etiqueta">Vacas secas</span><span className="valor">{num(secas.length)}</span><span className="detalle">Su último control fue «Seca»</span></div>
        <div className="tarjeta dato"><span className="etiqueta">Paren en 30 días</span><span className="valor" style={{ color: en(30) ? 'var(--ambar)' : undefined }}>{num(en(30))}</span><span className="detalle">{num(en(60))} en 60 días · {num(atrasadas)} con el parto pasado</span></div>
        <div className="tarjeta dato"><span className="etiqueta">Sin parto probable</span><span className="valor">{num(sinPP)}</span><span className="detalle">No figuran preñadas (revisa su diagnóstico)</span></div>
      </div>
      <div className="tarjeta" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <TablaDatos filas={secas} clave={(x) => x.id} alFila={(x) => abrir(x.id)} vacio="Ninguna vaca seca en el filtro." columnas={[
          ...colVaca,
          { titulo: 'Seca desde', valor: (x) => x.v.secaDesde ?? '', celda: (x) => fmt(x.v.secaDesde) },
          { titulo: 'Días seca', num: true, valor: (x) => (x.v.secaDesde ? diasEntre(x.v.secaDesde, hoy) : null) },
          { titulo: 'Último parto', valor: (x) => x.v.parto ?? '', celda: (x) => fmt(x.v.parto) },
          { titulo: 'Estado reproductivo', valor: (x) => x.a.estadoRepro },
          { titulo: 'Parto probable', valor: (x) => x.v.partoProbable ?? '', celda: (x) => <strong>{fmt(x.v.partoProbable)}</strong> },
          { titulo: 'Días al parto', num: true, valor: (x) => x.v.diasAlParto, celda: (x) => (x.v.diasAlParto === null ? '—' : x.v.diasAlParto < 0 ? `Pasó hace ${num(-x.v.diasAlParto)}` : num(x.v.diasAlParto)), clase: (x) => (x.v.diasAlParto === null ? '' : x.v.diasAlParto < 0 ? 'resultado mal' : x.v.diasAlParto <= 30 ? 'resultado falta' : '') },
        ]} />
        <span className="suave">Ordenadas de la más próxima al parto a la más lejana. Parto probable: el de su ficha o, si está preñada, 290 días después del servicio.</span>
      </div>
      <div className="tarjeta">
        <GraficoBarras titulo="Vacas secas por días al parto" unidad="vacas" color="var(--acento)" barras={[
          { etiqueta: 'Parto pasado', valor: atrasadas }, { etiqueta: '0 a 30', valor: r(0, 30) }, { etiqueta: '31 a 60', valor: r(31, 60) },
          { etiqueta: '61 a 120', valor: r(61, 120) }, { etiqueta: 'Más de 120', valor: r(121, 1e6) }, { etiqueta: 'Sin parto probable', valor: sinPP },
        ]} />
      </div>
    </div>
  );
}

export type TipoAlerta = 'pico' | 'abiertas';

export function AlertasLeche({ filas, abrir, tipo, setTipo }: { filas: FilaVaca[]; abrir: (id: string) => void; tipo: TipoAlerta; setTipo: (t: TipoAlerta) => void }) {
  const pico = filas.filter((x) => x.v.pico).sort((a, b) => (a.v.del ?? 1e9) - (b.v.del ?? 1e9));
  const abiertas = filas.filter((x) => x.v.abiertaMas90).sort((a, b) => (b.v.diasAbiertos ?? 0) - (a.v.diasAbiertos ?? 0));
  const lista = tipo === 'pico' ? pico : abiertas;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div className="lista-lineas tarjeta" style={{ gap: 4 }}>
        <button className="fila-alerta" style={tipo === 'pico' ? { background: 'var(--azul-suave)' } : undefined} onClick={() => setTipo('pico')}>
          <span className="punto" style={{ background: 'var(--primario)' }} />
          <span>Vacas en su pico productivo ({PICO_DESDE} a {PICO_HASTA} días en leche, o su último control es el máximo de su lactancia)</span>
          <span className="n" style={{ color: 'var(--primario)' }}>{num(pico.length)}</span>
        </button>
        <button className="fila-alerta" style={tipo === 'abiertas' ? { background: 'var(--azul-suave)' } : undefined} onClick={() => setTipo('abiertas')}>
          <span className="punto" style={{ background: '#B42318' }} />
          <span>Vacas con más de {LIMITE_ABIERTOS} días abiertas (paridas, sin servicio ni preñez desde el parto)</span>
          <span className="n" style={{ color: '#B42318' }}>{num(abiertas.length)}</span>
        </button>
      </div>
      <div className="tarjeta" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <h2>{tipo === 'pico' ? 'En su pico productivo' : `Más de ${LIMITE_ABIERTOS} días abiertas`} ({num(lista.length)})</h2>
        <TablaDatos filas={lista} clave={(x) => x.id} alFila={(x) => abrir(x.id)} columnas={columnasOrdeno()} vacio="Ninguna vaca con esta alerta." />
        <span className="suave">{tipo === 'pico' ? 'Es el momento de cuidar su alimentación: lo que produzca ahora marca toda la lactancia.' : 'Conviene revisarlas y entrarlas a un servicio (IATF o monta): cada día abierta alarga el intervalo entre partos.'}</span>
      </div>
    </div>
  );
}
