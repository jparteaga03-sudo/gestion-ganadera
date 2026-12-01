// Gráficos pequeños en SVG (sin librerías): una línea en el tiempo (pesos, leche por control) y barras simples (vacas
// por rango de producción). Una sola serie: el título la nombra; la línea mide 2 px y los puntos 8 px; al pasar el
// mouse por un punto o una barra se ve su dato. Ejes y rejilla discretos; los textos van en tinta, nunca en el color.
import { useState } from 'react';
import { fmt } from '../../packages/reglas/src/texto.ts';
import { num } from '../util.ts';

export interface PuntoFecha {
  fecha: string;
  valor: number;
  /** Texto del cuadrito al pasar el mouse (si falta: fecha y valor). */
  detalle?: string;
}

const ANCHO = 640;

function escala(min: number, max: number): { lo: number; hi: number; marcas: number[] } {
  if (min === max) { min -= 1; max += 1; }
  const paso0 = (max - min) / 3;
  const pot = Math.pow(10, Math.floor(Math.log10(paso0)));
  const paso = [1, 2, 2.5, 5, 10].map((m) => m * pot).find((p) => p >= paso0) ?? paso0;
  const lo = Math.floor(min / paso) * paso;
  const hi = Math.ceil(max / paso) * paso;
  const marcas: number[] = [];
  for (let v = lo; v <= hi + paso / 2; v += paso) marcas.push(Math.round(v * 100) / 100);
  return { lo, hi, marcas };
}

/** Línea en el tiempo: el eje X respeta los días entre fechas. */
export function GraficoLinea({ puntos, unidad, alto = 150, color = 'var(--primario)', desdeCero = false, titulo }: {
  puntos: PuntoFecha[]; unidad: string; alto?: number; color?: string; desdeCero?: boolean; titulo?: string;
}) {
  const [sel, setSel] = useState<number | null>(null);
  const ps = [...puntos].filter((p) => p.fecha && Number.isFinite(p.valor)).sort((a, b) => a.fecha.localeCompare(b.fecha));
  if (!ps.length) return <p className="suave" style={{ margin: 0 }}>Sin datos para graficar.</p>;
  const izq = 44, der = 12, arr = 10, abj = 22;
  const W = ANCHO - izq - der, H = alto - arr - abj;
  const t = ps.map((p) => Date.parse(p.fecha));
  const t0 = Math.min(...t), t1 = Math.max(...t);
  const vals = ps.map((p) => p.valor);
  const e = escala(desdeCero ? 0 : Math.min(...vals), Math.max(...vals));
  const x = (i: number) => izq + (t1 === t0 ? W / 2 : ((t[i] - t0) / (t1 - t0)) * W);
  const y = (v: number) => arr + H - ((v - e.lo) / (e.hi - e.lo)) * H;
  const etiquetasX = ps.length <= 6 ? ps.map((_, i) => i) : [0, Math.floor((ps.length - 1) / 2), ps.length - 1];
  const s = sel !== null ? ps[sel] : null;
  return (
    <div className="grafico" aria-label={titulo}>
      {titulo && <span className="grafico-titulo">{titulo}</span>}
      <svg viewBox={`0 0 ${ANCHO} ${alto}`} width="100%" role="img" onMouseLeave={() => setSel(null)}>
        {e.marcas.map((m) => (
          <g key={m}>
            <line x1={izq} x2={ANCHO - der} y1={y(m)} y2={y(m)} className="g-rejilla" />
            <text x={izq - 6} y={y(m) + 4} textAnchor="end" className="g-eje">{num(m, m % 1 ? 1 : 0)}</text>
          </g>
        ))}
        {etiquetasX.map((i) => <text key={i} x={x(i)} y={alto - 6} textAnchor={i === 0 && ps.length > 1 ? 'start' : i === ps.length - 1 && ps.length > 1 ? 'end' : 'middle'} className="g-eje">{fmt(ps[i].fecha)}</text>)}
        {ps.length > 1 && <polyline fill="none" stroke={color} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" points={ps.map((p, i) => `${x(i)},${y(p.valor)}`).join(' ')} />}
        {sel !== null && <line x1={x(sel)} x2={x(sel)} y1={arr} y2={arr + H} className="g-cruz" />}
        {ps.map((p, i) => <circle key={i} cx={x(i)} cy={y(p.valor)} r={sel === i ? 5.5 : 4} fill={color} stroke="#fff" strokeWidth="2" />)}
        {ps.map((p, i) => <circle key={'h' + i} cx={x(i)} cy={y(p.valor)} r="14" fill="transparent" onMouseEnter={() => setSel(i)} />)}
      </svg>
      <span className="grafico-dato">{s ? (s.detalle ?? `${fmt(s.fecha)}: ${num(s.valor, s.valor % 1 ? 1 : 0)} ${unidad}`) : `${ps.length} ${ps.length === 1 ? 'dato' : 'datos'} · Pasa el mouse por un punto para ver el detalle`}</span>
    </div>
  );
}

/** Barras verticales de una sola serie (por ejemplo, vacas por rango de litros). */
export function GraficoBarras({ barras, unidad, alto = 150, color = 'var(--primario)', titulo }: {
  barras: { etiqueta: string; valor: number; detalle?: string }[]; unidad: string; alto?: number; color?: string; titulo?: string;
}) {
  const [sel, setSel] = useState<number | null>(null);
  if (!barras.length) return <p className="suave" style={{ margin: 0 }}>Sin datos para graficar.</p>;
  const izq = 34, der = 8, arr = 16, abj = 22;
  const W = ANCHO - izq - der, H = alto - arr - abj;
  const e = escala(0, Math.max(1, ...barras.map((b) => b.valor)));
  const paso = W / barras.length;
  const ancho = Math.min(56, paso - 8);
  const y = (v: number) => arr + H - (v / e.hi) * H;
  const b = sel !== null ? barras[sel] : null;
  return (
    <div className="grafico" aria-label={titulo}>
      {titulo && <span className="grafico-titulo">{titulo}</span>}
      <svg viewBox={`0 0 ${ANCHO} ${alto}`} width="100%" role="img" onMouseLeave={() => setSel(null)}>
        {e.marcas.map((m) => (
          <g key={m}>
            <line x1={izq} x2={ANCHO - der} y1={y(m)} y2={y(m)} className="g-rejilla" />
            <text x={izq - 6} y={y(m) + 4} textAnchor="end" className="g-eje">{num(m)}</text>
          </g>
        ))}
        {barras.map((br, i) => {
          const cx = izq + paso * i + paso / 2;
          const h = Math.max(0, arr + H - y(br.valor));
          const r = Math.min(4, h / 2);
          const x0 = cx - ancho / 2, y0 = y(br.valor), y1 = arr + H;
          return (
            <g key={i} onMouseEnter={() => setSel(i)}>
              {h > 0 && <path d={`M${x0},${y1} V${y0 + r} Q${x0},${y0} ${x0 + r},${y0} H${x0 + ancho - r} Q${x0 + ancho},${y0} ${x0 + ancho},${y0 + r} V${y1} Z`} fill={color} opacity={sel === null || sel === i ? 1 : 0.55} />}
              <text x={cx} y={y0 - 4} textAnchor="middle" className="g-valor">{num(br.valor)}</text>
              <text x={cx} y={alto - 6} textAnchor="middle" className="g-eje">{br.etiqueta}</text>
              <rect x={cx - paso / 2} y={arr} width={paso} height={H} fill="transparent" />
            </g>
          );
        })}
      </svg>
      <span className="grafico-dato">{b ? (b.detalle ?? `${b.etiqueta}: ${num(b.valor)} ${unidad}`) : 'Pasa el mouse por una barra para ver el detalle'}</span>
    </div>
  );
}

/** Colores de las series cuando hay varias (comparar animales): distintos y legibles sobre blanco. */
export const COLORES_SERIES = ['#1C5D7A', '#C2410C', '#15803D', '#7C3AED', '#B45309', '#BE185D', '#0E7490', '#4B5563'];

/** Varias líneas en el tiempo (comparar la curva de peso de varios animales). Cada serie con su color y su nombre. */
export function GraficoLineas({ series, unidad, alto = 220, titulo }: {
  series: { nombre: string; puntos: PuntoFecha[]; color?: string }[]; unidad: string; alto?: number; titulo?: string;
}) {
  const [sel, setSel] = useState<{ s: number; i: number } | null>(null);
  const ss = series.map((s, k) => ({ ...s, color: s.color ?? COLORES_SERIES[k % COLORES_SERIES.length], ps: [...s.puntos].filter((p) => p.fecha && Number.isFinite(p.valor)).sort((a, b) => a.fecha.localeCompare(b.fecha)) })).filter((s) => s.ps.length);
  if (!ss.length) return <p className="suave" style={{ margin: 0 }}>Sin datos para graficar.</p>;
  const izq = 44, der = 12, arr = 10, abj = 22;
  const W = ANCHO - izq - der, H = alto - arr - abj;
  const todas = ss.flatMap((s) => s.ps);
  const ts = todas.map((p) => Date.parse(p.fecha));
  const t0 = Math.min(...ts), t1 = Math.max(...ts);
  const e = escala(Math.min(...todas.map((p) => p.valor)), Math.max(...todas.map((p) => p.valor)));
  const x = (f: string) => izq + (t1 === t0 ? W / 2 : ((Date.parse(f) - t0) / (t1 - t0)) * W);
  const y = (v: number) => arr + H - ((v - e.lo) / (e.hi - e.lo)) * H;
  const fechas = [...new Set(todas.map((p) => p.fecha))].sort();
  const etiquetas = fechas.length <= 6 ? fechas : [fechas[0], fechas[Math.floor((fechas.length - 1) / 2)], fechas[fechas.length - 1]];
  const p = sel ? ss[sel.s].ps[sel.i] : null;
  return (
    <div className="grafico" aria-label={titulo}>
      {titulo && <span className="grafico-titulo">{titulo}</span>}
      {ss.length > 1 && (
        <span className="grafico-leyenda">
          {ss.map((s) => <span key={s.nombre}><i style={{ background: s.color }} />{s.nombre}</span>)}
        </span>
      )}
      <svg viewBox={`0 0 ${ANCHO} ${alto}`} width="100%" role="img" onMouseLeave={() => setSel(null)}>
        {e.marcas.map((m) => (
          <g key={m}>
            <line x1={izq} x2={ANCHO - der} y1={y(m)} y2={y(m)} className="g-rejilla" />
            <text x={izq - 6} y={y(m) + 4} textAnchor="end" className="g-eje">{num(m, m % 1 ? 1 : 0)}</text>
          </g>
        ))}
        {etiquetas.map((f, i) => <text key={f} x={x(f)} y={alto - 6} textAnchor={etiquetas.length > 1 && i === 0 ? 'start' : etiquetas.length > 1 && i === etiquetas.length - 1 ? 'end' : 'middle'} className="g-eje">{fmt(f)}</text>)}
        {ss.map((s, k) => (
          <g key={s.nombre}>
            {s.ps.length > 1 && <polyline fill="none" stroke={s.color} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" points={s.ps.map((q) => `${x(q.fecha)},${y(q.valor)}`).join(' ')} />}
            {s.ps.map((q, i) => <circle key={i} cx={x(q.fecha)} cy={y(q.valor)} r={sel && sel.s === k && sel.i === i ? 5.5 : 4} fill={s.color} stroke="#fff" strokeWidth="2" />)}
            {s.ps.map((q, i) => <circle key={'h' + i} cx={x(q.fecha)} cy={y(q.valor)} r="12" fill="transparent" onMouseEnter={() => setSel({ s: k, i })} />)}
          </g>
        ))}
      </svg>
      <span className="grafico-dato">{p && sel ? `${ss.length > 1 ? ss[sel.s].nombre + ' · ' : ''}${p.detalle ?? `${fmt(p.fecha)}: ${num(p.valor, p.valor % 1 ? 1 : 0)} ${unidad}`}` : `Pasa el mouse por un punto para ver el detalle`}</span>
    </div>
  );
}
