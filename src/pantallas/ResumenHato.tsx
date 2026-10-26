// Resumen del hato en una sola imagen (v0.9.3), como el informe de inventario que arma el dueño: tarjetas con los
// números grandes, inventario por lote, estado reproductivo, composición por categoría, nacimientos del mes y partos
// por fecha probable. Se dibuja como un SVG con coordenadas fijas (2000 × 1490) y se exporta a PNG (lienzo al doble de
// resolución, para que se lea bien en el celular al compartirlo por WhatsApp), se copia o se imprime / guarda en PDF.
import { useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { leerFecha } from '../../packages/reglas/src/campos.ts';
import { indiceFamilia } from '../../packages/reglas/src/familia.ts';
import type { ClaseRepro, ResumenHato as Resumen } from '../../packages/reglas/src/resumenHato.ts';
import { pct, resumirHato } from '../../packages/reglas/src/resumenHato.ts';
import { fmt, mayusculaInicial } from '../../packages/reglas/src/texto.ts';
import type { Datos } from '../App.tsx';
import * as api from '../datos/api.ts';
import { imprimirHtml } from '../datos/imprimir.ts';
import { num } from '../util.ts';

const W = 2000;
const H = 1490;
const C = {
  verde: '#1f5c36', verde2: '#2e7d4f', verdeClaro: '#6cbf82', texto: '#1c2722', suave: '#5f6b66', linea: '#e1e7e3', fondo: '#ffffff',
  iatf: '#1f5c36', fiv: '#6cbf82', otra: '#2f6fc0', pend: '#d39a14', vacia: '#e46c37', sinDx: '#a3abb1', ambar: '#a86b00', azul: '#2f6fc0',
};
const COLOR_CLASE: Record<ClaseRepro, string> = { IATF: C.iatf, FIV: C.fiv, Otra: C.otra, Pendiente: C.pend, 'Vacía': C.vacia, 'Sin diagnóstico': C.sinDx };
const NOMBRE_CLASE: Record<ClaseRepro, string> = { IATF: 'Preñadas IATF', FIV: 'Preñadas FIV', Otra: 'Preñadas (sin tipo)', Pendiente: 'Pendientes de confirmación', 'Vacía': 'Vacías', 'Sin diagnóstico': 'Sin diagnóstico' };
const SANS = "'Segoe UI', 'Inter', 'Helvetica Neue', Arial, sans-serif";
const SERIF = "Georgia, 'Times New Roman', 'DejaVu Serif', serif";
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const MES_C = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

/** Texto SVG corto. */
function T({ x, y, s = 18, w = 400, f = C.texto, a = 'start', fam = SANS, ls = 0, children }: { x: number; y: number; s?: number; w?: number; f?: string; a?: 'start' | 'middle' | 'end'; fam?: string; ls?: number; children: ReactNode }) {
  return <text x={x} y={y} fontSize={s} fontWeight={w} fill={f} textAnchor={a} fontFamily={fam} letterSpacing={ls || undefined}>{children}</text>;
}
/** Parte un texto en líneas de hasta `n` caracteres (aprox. al ancho). */
function partir(t: string, n: number, max = 3): string[] {
  const l: string[] = [];
  let cur = '';
  for (const p of t.split(' ')) {
    if ((cur + ' ' + p).trim().length > n && cur) { l.push(cur); cur = p; } else cur = (cur + ' ' + p).trim();
  }
  if (cur) l.push(cur);
  if (l.length > max) { l.length = max; l[max - 1] = l[max - 1].replace(/.{0,2}$/, '…'); }
  return l;
}
const corta = (t: string, n: number) => (t.length > n ? t.slice(0, n - 1).trimEnd() + '…' : t);
/** «COMERCIALES RECEPTORAS FIV» → «Comerciales receptoras FIV» (siglas en mayúsculas). */
function oracion(t: string): string {
  const SIGLAS = /^(FIV|IATF|IA|TE|L\.A\.?|LA|RGD|RGN|MN|\(\+\)|\(-\)|PO|ASOCEBU|ASOCEBÚ)$/i;
  return t.trim().split(/\s+/).map((p, i) => (SIGLAS.test(p) ? p.toUpperCase() : i === 0 ? p.charAt(0).toUpperCase() + p.slice(1).toLowerCase() : p.toLowerCase())).join(' ');
}
const lista = (l: [string, number][], n = 4) => {
  const v = l.slice(0, n).map(([k, c]) => `${mayusculaInicial(k)} ${num(c)}`);
  const resto = l.slice(n).reduce((s, x) => s + x[1], 0);
  return v.join(' · ') + (resto ? ` · Otros ${num(resto)}` : '');
};
const fechaTexto = (f: string) => `${Number(f.slice(8, 10))} de ${MESES[Number(f.slice(5, 7)) - 1]} de ${f.slice(0, 4)}`;
const diaMes = (f: string) => `${Number(f.slice(8, 10))} ${MES_C[Number(f.slice(5, 7)) - 1]}`;
const mesTexto = (m: string) => { const t = MESES[Number(m.slice(5, 7)) - 1]; return t.charAt(0).toUpperCase() + t.slice(1) + ' ' + m.slice(0, 4); };

/** El informe completo como SVG (coordenadas fijas). */
export function SvgResumen({ r, refSvg }: { r: Resumen; refSvg?: { current: SVGSVGElement | null } }) {
  const n = r.nacimientos;
  // ---------- tarjetas
  const cw = (1900 - 5 * 16) / 6;
  const finP = addDias(r.corte, 29);
  const tarjetas: { t: string; v: number; l1: ReactNode; l2?: ReactNode; lleno?: boolean }[] = [
    { t: 'TOTAL DE ANIMALES', v: r.total, lleno: true, l1: <tspan><tspan fontWeight={700}>{num(r.hembras)}</tspan> hembras · <tspan fontWeight={700}>{num(r.machos)}</tspan> machos</tspan>, l2: 'Animales activos' },
    { t: 'VIENTRES', v: r.vientres, l1: 'Hembras que ya no son crías', l2: '(sin lactantes ni destetes)' },
    { t: 'PREÑADAS', v: r.prenadas, l1: 'leyenda', l2: `${pct(r.vientres ? r.prenadas / r.vientres : 0)} de los vientres` },
    { t: 'VACÍAS', v: r.repro['Vacía'], l1: `${pct(r.vientres ? r.repro['Vacía'] / r.vientres : 0)} de los vientres`, l2: r.repro.Pendiente ? `+ ${num(r.repro.Pendiente)} pendientes de confirmación` : undefined },
    { t: 'NACIMIENTOS DEL MES', v: n.n, l1: `1 – ${diaMes(n.hasta)}`, l2: <tspan><tspan fontWeight={700}>{num(n.hembras)}</tspan> hembras · <tspan fontWeight={700}>{num(n.machos)}</tspan> machos{n.muertos ? ` · ${num(n.muertos)} muertos` : ''}</tspan> },
    { t: 'PARTOS PRÓX. 30 DÍAS', v: r.partos30.n, l1: `${diaMes(r.corte)} – ${diaMes(finP)}`, l2: <tspan>IATF <tspan fontWeight={700}>{num(r.partos30.iatf)}</tspan> · FIV <tspan fontWeight={700}>{num(r.partos30.fiv)}</tspan>{r.partos30.otra ? <> · Otra <tspan fontWeight={700}>{num(r.partos30.otra)}</tspan></> : null}</tspan> },
  ];
  // ---------- lotes (los que no caben, juntos)
  const MAXL = 14;
  const lotes = r.lotes.length <= MAXL ? r.lotes : [
    ...r.lotes.slice(0, MAXL - 1),
    r.lotes.slice(MAXL - 1).reduce((s, x) => ({ ...s, total: s.total + x.total, iatf: s.iatf + x.iatf, fiv: s.fiv + x.fiv, otra: s.otra + x.otra, pendiente: s.pendiente + x.pendiente, vacias: s.vacias + x.vacias, otros: s.otros + x.otros }),
      { lote: `Otras ${r.lotes.length - MAXL + 1} tropas`, total: 0, iatf: 0, fiv: 0, otra: 0, pendiente: 0, vacias: 0, otros: 0 }),
  ];
  const maxL = Math.max(1, ...lotes.map((l) => l.total));
  const COLS: { k: 'total' | 'iatf' | 'fiv' | 'otra' | 'pendiente' | 'vacias' | 'otros'; t: string; x: number }[] = [
    { k: 'total', t: 'TOTAL', x: 560 }, { k: 'iatf', t: 'PREÑ. IATF', x: 662 }, { k: 'fiv', t: 'PREÑ. FIV', x: 758 }, { k: 'otra', t: 'PREÑ. OTRA', x: 858 },
    { k: 'pendiente', t: 'PEND. CONF.', x: 962 }, { k: 'vacias', t: 'VACÍAS', x: 1052 }, { k: 'otros', t: 'OTROS¹', x: 1150 },
  ];
  const filaH = 31;
  const y0L = 476;
  const totalL = lotes.reduce((s, l) => ({ total: s.total + l.total, iatf: s.iatf + l.iatf, fiv: s.fiv + l.fiv, otra: s.otra + l.otra, pendiente: s.pendiente + l.pendiente, vacias: s.vacias + l.vacias, otros: s.otros + l.otros }), { total: 0, iatf: 0, fiv: 0, otra: 0, pendiente: 0, vacias: 0, otros: 0 });
  // ---------- estado reproductivo
  const clases: ClaseRepro[] = ['IATF', 'FIV', 'Otra', 'Pendiente', 'Vacía', 'Sin diagnóstico'];
  let xb = 1200;
  const barW = 750;
  const segs = clases.map((c) => { const w = r.vientres ? (barW * r.repro[c]) / r.vientres : 0; const s = { c, x: xb, w }; xb += w; return s; });
  // ---------- composición
  const maxC = Math.max(1, ...r.categorias.map((c) => c[1]));
  const cats = r.categorias.slice(0, 9);
  // ---------- nacimientos por día
  const maxD = Math.max(1, ...n.porDia);
  const chX = 78, chW = 560, chY = 1292, chH = 96;
  const bw = chW / n.porDia.length;
  // ---------- partos por mes
  const meses = (() => {
    const l = r.partosPorMes;
    const fechas = l.filter((m) => /^\d/.test(m.clave));
    if (fechas.length <= 6) return l;
    const resto = fechas.slice(6).reduce((s, m) => s + m.n, 0);
    return [...l.filter((m) => m.clave === 'cumplida'), ...fechas.slice(0, 6), { clave: 'después', n: resto }, ...l.filter((m) => m.clave === 'sin fecha')];
  })();
  const maxM = Math.max(1, ...meses.map((m) => m.n));
  const mesIni = `${r.mes}-01`;
  const conCarimbo = r.carimbos.filter(([k]) => k !== 'sin dato');
  const totCar = r.carimbos.reduce((s, x) => s + x[1], 0);
  const b = r.bajasAnio;

  return (
    <svg ref={refSvg} xmlns="http://www.w3.org/2000/svg" width={W} height={H} viewBox={`0 0 ${W} ${H}`} style={{ width: '100%', height: 'auto', display: 'block', background: '#fff' }}>
      <rect x={0} y={0} width={W} height={H} fill={C.fondo} />
      {/* encabezado */}
      <T x={50} y={64} s={19} w={700} f={C.verde2} ls={4}>INFORME DE INVENTARIO GANADERO</T>
      <T x={48} y={132} s={64} w={800} fam={SERIF} f="#141c18" ls={1}>CABAÑA EL REINO</T>
      <T x={1950} y={64} s={22} w={700} a="end">Al {fechaTexto(r.corte)}</T>
      <T x={1950} y={94} s={19} f={C.suave} a="end">Fuente: Gestión Ganadera (base de la app)</T>
      <T x={1950} y={122} s={19} f={C.suave} a="end">Elaborado por: MVZ. Juan Pablo Arteaga R.</T>
      <rect x={50} y={150} width={1900} height={3} fill={C.verde} />

      {/* tarjetas */}
      {tarjetas.map((t, i) => {
        const x = 50 + i * (cw + 16);
        const sub = t.lleno ? '#e6f2ea' : C.suave;
        return (
          <g key={t.t}>
            <rect x={x} y={172} width={cw} height={186} rx={12} fill={t.lleno ? C.verde : '#fff'} stroke={t.lleno ? C.verde : '#d7ded9'} strokeWidth={1.5} />
            <T x={x + 22} y={208} s={17} w={700} ls={2.5} f={t.lleno ? '#e6f2ea' : '#2b3631'}>{t.t}</T>
            <T x={x + 20} y={272} s={60} w={800} f={t.lleno ? '#fff' : '#131b17'}>{num(t.v)}</T>
            {t.l1 === 'leyenda'
              ? ([['IATF', r.repro.IATF, C.iatf], ['FIV', r.repro.FIV, C.fiv], ['Otra', r.repro.Otra, C.otra]] as [string, number, string][]).reduce<{ x: number; els: ReactNode[] }>((acc, [k, v, c]) => {
                acc.els.push(<g key={k}><rect x={acc.x} y={295} width={13} height={13} fill={c} /><T x={acc.x + 18} y={307} s={17} f={sub}>{k} <tspan fontWeight={700} fill={C.texto}>{num(v)}</tspan></T></g>);
                acc.x += 18 + (k.length + num(v).length + 1) * 9.6 + 14;
                return acc;
              }, { x: x + 22, els: [] }).els
              : <T x={x + 22} y={307} s={17} f={sub}>{t.l1}</T>}
            {t.l2 && <T x={x + 22} y={334} s={17} f={sub}>{t.l2}</T>}
          </g>
        );
      })}

      {/* inventario por lote */}
      <T x={50} y={398} s={21} w={800} f={C.verde2} ls={3}>INVENTARIO POR LOTE</T>
      <T x={404} y={398} s={18} f={C.suave}>Cabezas y estado reproductivo</T>
      <T x={50} y={448} s={15} w={600} f={C.suave} ls={1.5}>LOTE</T>
      {COLS.map((c) => { const [l1, l2] = c.t.includes(' ') ? c.t.split(' ') : ['', c.t]; return <g key={c.t}>{l1 && <T x={c.x} y={430} s={14} w={600} f={C.suave} a="end" ls={1}>{l1}</T>}<T x={c.x} y={448} s={14} w={600} f={C.suave} a="end" ls={1}>{l2}</T></g>; })}
      <rect x={50} y={457} width={1100} height={1.5} fill="#cfd8d2" />
      {lotes.map((l, i) => {
        const y = y0L + i * filaH;
        return (
          <g key={l.lote}>
            <T x={50} y={y + 19} s={18}>{corta(oracion(l.lote), 26)}</T>
            <rect x={318} y={y + 7} width={Math.max(3, (140 * l.total) / maxL)} height={14} rx={2} fill="#5d9070" />
            {COLS.map((c) => {
              const v = l[c.k];
              return <T key={c.t} x={c.x} y={y + 19} s={18} w={c.k === 'total' ? 700 : 400} a="end" f={v ? (c.k === 'vacias' ? '#b04a1b' : c.k === 'pendiente' ? C.ambar : C.texto) : '#b8c0bb'}>{v ? num(v) : '·'}</T>;
            })}
            <rect x={50} y={y + filaH - 2} width={1100} height={1} fill={C.linea} />
          </g>
        );
      })}
      {(() => {
        const y = y0L + lotes.length * filaH + 6;
        return (
          <g>
            <rect x={50} y={y - 4} width={1100} height={2.5} fill={C.verde} />
            <T x={50} y={y + 24} s={19} w={800}>Total hacienda</T>
            {COLS.map((c) => <T key={c.t} x={c.x} y={y + 24} s={19} w={800} a="end">{num(totalL[c.k])}</T>)}
          </g>
        );
      })()}

      {/* estado reproductivo */}
      <T x={1200} y={398} s={21} w={800} f={C.verde2} ls={3}>ESTADO REPRODUCTIVO</T>
      <T x={1530} y={398} s={18} f={C.suave}>{num(r.vientres)} vientres</T>
      {segs.map((s) => s.w > 0 && (
        <g key={s.c}>
          <rect x={s.x} y={418} width={s.w} height={50} fill={COLOR_CLASE[s.c]} />
          {s.w > 42 && <T x={s.x + s.w / 2} y={450} s={19} w={700} f="#fff" a="middle">{num(r.repro[s.c])}</T>}
        </g>
      ))}
      {clases.map((c, i) => {
        const col = i % 2, fil = Math.floor(i / 2);
        const x = 1200 + col * 380, y = 505 + fil * 31;
        return (
          <g key={c}>
            <rect x={x} y={y - 14} width={15} height={15} fill={COLOR_CLASE[c]} />
            <T x={x + 24} y={y} s={17}>{NOMBRE_CLASE[c]}</T>
            <T x={x + 290} y={y} s={17} w={700} a="end">{num(r.repro[c])}</T>
            <T x={x + 360} y={y} s={16} f={C.suave} a="end">{pct(r.vientres ? r.repro[c] / r.vientres : 0)}</T>
          </g>
        );
      })}

      {/* composición */}
      <T x={1200} y={636} s={21} w={800} f={C.verde2} ls={3}>COMPOSICIÓN DEL HATO</T>
      <T x={1545} y={636} s={18} f={C.suave}>Por categoría</T>
      {cats.map(([k, v], i) => {
        const y = 668 + i * 31;
        return (
          <g key={k}>
            <T x={1200} y={y + 6} s={18}>{k === 'Destete' ? 'Destetes' : k === 'Lactante' ? 'Lactantes' : k === 'Torillo' ? 'Torillos' : k === 'Toro' ? 'Toros' : k.endsWith('a') ? k + 's' : k}</T>
            <rect x={1350} y={y - 8} width={530} height={16} rx={3} fill="#edf1ee" />
            <rect x={1350} y={y - 8} width={Math.max(3, (530 * v) / maxC)} height={16} rx={3} fill={C.verde} />
            <T x={1950} y={y + 6} s={18} w={700} a="end">{num(v)}</T>
          </g>
        );
      })}

      {/* panel de abajo */}
      <rect x={50} y={985} width={1900} height={420} rx={14} fill="#fafcfb" stroke="#d7ded9" strokeWidth={1.5} />
      {/* nacimientos */}
      <T x={78} y={1030} s={21} w={800} f={C.verde2} ls={3}>NACIMIENTOS</T>
      <T x={292} y={1030} s={18} f={C.suave}>{Number(mesIni.slice(8, 10))} al {fechaTexto(n.hasta)}</T>
      <T x={76} y={1108} s={64} w={800} f="#131b17">{num(n.n)}</T>
      <T x={78 + String(n.n).length * 38 + 18} y={1100} s={19} f={C.suave}>Terneros nacidos · <tspan fontWeight={700} fill={C.texto}>{num(n.machos)}</tspan> machos · <tspan fontWeight={700} fill={C.texto}>{num(n.hembras)}</tspan> hembras</T>
      <T x={78} y={1148} s={15} w={700} f={C.suave} ls={2}>PARTOS POR DÍA</T>
      <rect x={chX} y={chY + 1} width={chW} height={1.5} fill="#cfd8d2" />
      {n.porDia.map((v, i) => {
        const h = v ? Math.max(8, (chH * v) / maxD) : 3;
        const x = chX + i * bw + 2;
        return (
          <g key={i}>
            <rect x={x} y={chY - h} width={bw - 4} height={h} fill={v ? C.azul : '#dfe5e1'} />
            {v > 0 && <T x={x + (bw - 4) / 2} y={chY - h - 6} s={15} w={700} a="middle">{v}</T>}
          </g>
        );
      })}
      {[1, 8, 15, 22, 29].filter((d) => d <= n.porDia.length).map((d) => <T key={d} x={chX + (d - 1) * bw + 2} y={chY + 24} s={15} f={C.suave}>{d} {MES_C[Number(r.mes.slice(5, 7)) - 1]}</T>)}

      {/* detalle */}
      <T x={720} y={1030} s={19} w={800} f={C.verde2} ls={3}>DETALLE DE LOS NACIMIENTOS</T>
      {([
        ['SEXO', `${num(n.hembras)} hembras · ${num(n.machos)} machos${n.muertos ? ` · ${num(n.muertos)} muertos` : ''}`, 720, 1072],
        ['RAZA', lista(n.razas), 1040, 1072],
        ['PESO AL NACER', n.peso ? `${num(n.peso.promedio, 1)} kg promedio · Rango ${num(n.peso.min, 1)} a ${num(n.peso.max, 1)} (n = ${num(n.peso.n)})` : 'sin pesos al nacer anotados', 720, 1170],
        ['MADRES', lista(n.madres), 1040, 1170],
        ['LOTE', lista(n.lotes.map(([k, v]) => [oracion(k), v] as [string, number]), 3), 720, 1268],
        ['TOROS', lista(n.toros, 4), 1040, 1268],
      ] as [string, string, number, number][]).map(([k, v, x, y]) => (
        <g key={k}>
          <T x={x} y={y} s={16} w={700} f={C.suave} ls={2}>{k}</T>
          {partir(n.n ? v : '—', 30, 3).map((l, i) => <T key={i} x={x} y={y + 27 + i * 24} s={18}>{l}</T>)}
        </g>
      ))}

      {/* partos por fecha probable */}
      <T x={1365} y={1062} s={64} w={800} f={C.verde}>{num(r.prenadas)}</T>
      <T x={1365 + String(r.prenadas).length * 38 + 20} y={1054} s={19} f={C.suave}>Vacas preñadas · <tspan fontWeight={700} fill={C.texto}>{num(r.partos30.n)}</tspan> paren en 30 días</T>
      <T x={1365} y={1100} s={15} w={700} f={C.suave} ls={2}>FECHA PROBABLE DE PARTO</T>
      {meses.slice(0, 9).map((m, i) => {
        const y = 1132 + i * 30;
        const et = m.clave === 'cumplida' ? '⚠ Fecha cumplida' : m.clave === 'sin fecha' ? 'Sin fecha registrada' : m.clave === 'después' ? 'Después' : mesTexto(m.clave);
        const col = m.clave === 'cumplida' ? C.ambar : m.clave === 'sin fecha' ? C.sinDx : C.verde;
        return (
          <g key={m.clave}>
            <T x={1365} y={y + 6} s={18} w={m.clave === 'cumplida' ? 700 : 400} f={m.clave === 'cumplida' ? C.ambar : C.texto}>{et}</T>
            <rect x={1655} y={y - 8} width={200} height={16} rx={3} fill="#edf1ee" />
            <rect x={1655} y={y - 8} width={Math.max(3, (200 * m.n) / maxM)} height={16} rx={3} fill={col} />
            <T x={1925} y={y + 6} s={18} w={700} a="end">{num(m.n)}</T>
          </g>
        );
      })}

      {/* pie */}
      <rect x={50} y={1420} width={1900} height={1} fill="#cfd8d2" />
      <T x={50} y={1445} s={15} f={C.suave}>
        ¹ Otros: crías (lactantes y destetes), machos y vientres sin diagnóstico. Vientres = hembras que ya no son crías: las lactantes y destetes nunca cuentan como vacías. Pendiente de confirmación = servida sin diagnóstico.
      </T>
      <T x={50} y={1470} s={15} f={C.suave}>
        Bajas {b.anio} al {fmt(r.corte)}: {num(b.muertes)} muertes (mortalidad {pct(b.mortalidad)}) · {num(b.ventas)} ventas · {num(b.descartes)} descartes.
        {conCarimbo.length && totCar ? ` Carimbo de los vientres: ${conCarimbo.slice(-5).map(([k, v]) => `${k} ${num(v)}`).join(' · ')}${r.carimbos.find(([k]) => k === 'sin dato') ? ` · Sin carimbo ${num(r.carimbos.find(([k]) => k === 'sin dato')![1])}` : ''}.` : ''}
        {' '}Fecha cumplida: preñadas cuya fecha probable ya pasó (revisar si parieron).
      </T>
      <T x={1950} y={1445} s={15} f={C.suave} a="end">Cabaña El Reino · Santa Cruz, Bolivia</T>
      <T x={1950} y={1470} s={15} f={C.suave} a="end">Gestión Ganadera · {fmt(r.corte)}</T>
    </svg>
  );
}
const addDias = (f: string, n: number) => { const d = new Date(f + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };

/** SVG → PNG (al doble de resolución). */
async function aPng(svg: SVGSVGElement, escala = 2): Promise<Blob> {
  const txt = new XMLSerializer().serializeToString(svg).replace(/ style="[^"]*"/, '');
  const url = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(txt);
  const img = new Image();
  await new Promise<void>((ok, mal) => { img.onload = () => ok(); img.onerror = () => mal(new Error('No se pudo dibujar la imagen')); img.src = url; });
  const c = document.createElement('canvas');
  c.width = W * escala; c.height = H * escala;
  const g = c.getContext('2d')!;
  g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
  g.drawImage(img, 0, 0, c.width, c.height);
  return await new Promise<Blob>((ok, mal) => c.toBlob((b) => (b ? ok(b) : mal(new Error('No se pudo armar el PNG'))), 'image/png'));
}

/** Diálogo: elegir fecha de corte y mes de nacimientos, ver el informe y bajarlo, copiarlo o imprimirlo. */
export default function ResumenHatoDialogo({ datos, cerrar }: { datos: Datos; cerrar: () => void }) {
  const [corteTxt, setCorteTxt] = useState(fmt(datos.hoy));
  const corte = leerFecha(corteTxt) ?? datos.hoy;
  const [mes, setMes] = useState(datos.hoy.slice(0, 7));
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const ref = useRef<SVGSVGElement>(null);
  const familia = useMemo(() => indiceFamilia(datos.animales), [datos.animales]);
  const porId = useMemo(() => new Map(datos.animales.map((a) => [a.id, a])), [datos.animales]);
  const r = useMemo(() => resumirHato(datos.animales, corte, {
    mes,
    madreDe: (id) => { const m = familia.madreId.get(id); const a = m ? porId.get(m) : undefined; return a ? { categoria: a.categoria, funciones: a.funciones } : undefined; },
  }), [datos.animales, corte, mes, familia, porId]);
  const meses = useMemo(() => {
    const l: string[] = [];
    let [y, m] = datos.hoy.slice(0, 7).split('-').map(Number);
    for (let i = 0; i < 12; i++) { l.push(`${y}-${String(m).padStart(2, '0')}`); m--; if (!m) { m = 12; y--; } }
    return l;
  }, [datos.hoy]);
  const nombre = `Resumen del hato ${fmt(corte).replaceAll('/', '-')}.png`;

  const hacer = async (que: 'bajar' | 'copiar' | 'imprimir') => {
    if (!ref.current) return;
    setOcupado(true); setMsg(null);
    try {
      const blob = await aPng(ref.current);
      if (que === 'bajar') {
        const ruta = await api.guardarArchivo(nombre, new Uint8Array(await blob.arrayBuffer()), 'image/png');
        setMsg({ ok: true, t: 'Imagen guardada: ' + ruta });
      } else if (que === 'copiar') {
        const CI = (window as unknown as { ClipboardItem?: new (x: Record<string, Blob>) => unknown }).ClipboardItem;
        if (!CI || !navigator.clipboard?.write) throw new Error('Esta ventana no deja copiar imágenes: usa «Guardar imagen».');
        await navigator.clipboard.write([new CI({ 'image/png': blob }) as ClipboardItem]);
        setMsg({ ok: true, t: 'Imagen copiada: pégala en WhatsApp con Ctrl+V.' });
      } else {
        const dataUrl = await new Promise<string>((ok) => { const fr = new FileReader(); fr.onload = () => ok(String(fr.result)); fr.readAsDataURL(blob); });
        imprimirHtml(`<!doctype html><html><head><meta charset="utf-8"><title>${nombre.replace('.png', '')}</title><style>@page { size: landscape; margin: 8mm; } body { margin: 0; } img { width: 100%; }</style></head><body><img src="${dataUrl}"></body></html>`);
      }
    } catch (err) {
      setMsg({ ok: false, t: api.textoError(err) });
    } finally {
      setOcupado(false);
    }
  };

  return (
    <div className="dialogo-fondo" onMouseDown={cerrar}>
      <div className="dialogo resumen-hato" onMouseDown={(e) => e.stopPropagation()} role="dialog" aria-label="Resumen del hato">
        <div className="fila" style={{ justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <h2 style={{ margin: 0 }}>Resumen del hato (imagen)</h2>
          <div className="fila" style={{ gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
            <label className="campo-linea">Al <input value={corteTxt} onChange={(e) => setCorteTxt(e.currentTarget.value)} aria-label="Fecha de corte" placeholder="dd/mm/aaaa" style={{ width: 110 }} /></label>
            <label className="campo-linea">Nacimientos de
              <select value={mes} onChange={(e) => setMes(e.currentTarget.value)} aria-label="Mes de nacimientos">{meses.map((m) => <option key={m} value={m}>{mesTexto(m)}</option>)}</select>
            </label>
            <button className="boton primario chico" disabled={ocupado} onClick={() => void hacer('bajar')}>{ocupado ? 'Armando…' : 'Guardar imagen (PNG)'}</button>
            <button className="boton chico" disabled={ocupado} onClick={() => void hacer('copiar')}>Copiar imagen</button>
            <button className="boton chico" disabled={ocupado} onClick={() => void hacer('imprimir')}>Imprimir o PDF</button>
            <button className="boton chico" onClick={cerrar}>Cerrar</button>
          </div>
        </div>
        {!leerFecha(corteTxt) && <span className="error-txt">Escribe la fecha como dd/mm/aaaa (se usa la de hoy).</span>}
        {msg && <span className={msg.ok ? 'ruta' : 'error-txt'}>{msg.t}</span>}
        <div className="resumen-hato-vista"><SvgResumen r={r} refSvg={ref} /></div>
      </div>
    </div>
  );
}

/** Botón que abre el resumen (para INICIO y ANIMALES). */
export function BotonResumenHato({ datos, texto = 'Resumen del hato (imagen)' }: { datos: Datos; texto?: string }) {
  const [abierto, setAbierto] = useState(false);
  return (
    <>
      <button className="boton chico" onClick={() => setAbierto(true)}>{texto}</button>
      {abierto && <ResumenHatoDialogo datos={datos} cerrar={() => setAbierto(false)} />}
    </>
  );
}
