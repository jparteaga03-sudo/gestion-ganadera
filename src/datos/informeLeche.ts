// Informe del control lechero (v0.9.4), para mandar al dueño al final de la jornada: una página A4 (o más) con el resumen
// (vacas, litros de la mañana, de la tarde y del día, promedio y la comparación con el control anterior), las 10 más
// productivas con su RGD y raza, las secadas hoy, las de menos de 6 L, las que toca secar por su parto, gráficas
// (distribución de litros, mañana y tarde, litros por días en leche) y la lista completa con el control anterior o
// «nuevo ingreso». Se abre en una ventana para imprimir o guardar como PDF (como la planilla de partos).
import type { FilaInforme, InformeControl } from '../../packages/reglas/src/leche.ts';
import { DIAS_SECAR_ANTES_PARTO, ESTADO_PRODUCCION, LIMITE_SECAR_LITROS, PICO_DESDE, PICO_HASTA } from '../../packages/reglas/src/leche.ts';
import { fmt } from '../../packages/reglas/src/texto.ts';

export interface VacaInforme {
  /** Identificación corta: chip (últimos 4 destacados) o lomo. */
  ident: string;
  /** RGD, L.A. o RGN (con su sigla), o vacío. */
  registro: string;
  raza: string;
  lomo: string;
}

const C = { verde: '#1f5c36', verde2: '#2e7d4f', claro: '#6cbf82', texto: '#1c2722', suave: '#5f6b66', linea: '#e1e7e3', ambar: '#a86b00', rojo: '#b42318', azul: '#2f6fc0' };
const esc = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const n1 = (v: number | null | undefined) => (v === null || v === undefined ? '—' : (Math.round(v * 10) / 10).toLocaleString('es-BO', { minimumFractionDigits: 0, maximumFractionDigits: 1 }));
const L = (v: number | null | undefined) => (v === null || v === undefined ? '—' : `${n1(v)} L`);
const ent = (v: number) => v.toLocaleString('es-BO');
const signo = (v: number | null | undefined, u = ' L') => (v === null || v === undefined ? '' : `${v > 0 ? '+' : v < 0 ? '−' : '±'}${n1(Math.abs(v))}${u}`);

/** Barras verticales simples en SVG. */
function barras(datos: { etiqueta: string; valor: number; color?: string; texto?: string }[], ancho: number, alto: number, titulo: string): string {
  const max = Math.max(1, ...datos.map((d) => d.valor));
  const pad = 22, base = alto - 26, w = (ancho - pad * 2) / Math.max(1, datos.length);
  const bs = datos.map((d, i) => {
    const h = ((base - 18) * d.valor) / max;
    const x = pad + i * w + w * 0.18;
    return `<rect x="${x.toFixed(1)}" y="${(base - h).toFixed(1)}" width="${(w * 0.64).toFixed(1)}" height="${h.toFixed(1)}" rx="2" fill="${d.color ?? C.verde2}"/>`
      + `<text x="${(x + w * 0.32).toFixed(1)}" y="${(base - h - 4).toFixed(1)}" text-anchor="middle" font-size="10" font-weight="700" fill="${C.texto}">${esc(d.texto ?? ent(d.valor))}</text>`
      + `<text x="${(x + w * 0.32).toFixed(1)}" y="${base + 13}" text-anchor="middle" font-size="9" fill="${C.suave}">${esc(d.etiqueta)}</text>`;
  }).join('');
  return `<div class="graf"><div class="gt">${esc(titulo)}</div><svg viewBox="0 0 ${ancho} ${alto}" width="100%" height="${alto}"><line x1="${pad}" y1="${base}" x2="${ancho - pad}" y2="${base}" stroke="${C.linea}"/>${bs}</svg></div>`;
}

const filaHtml = (f: FilaInforme, v: VacaInforme, i: number) => {
  const prod = f.texto === ESTADO_PRODUCCION;
  const ant = f.anterior ? (f.anterior.texto === ESTADO_PRODUCCION ? L(f.anterior.total) : f.anterior.texto.toLowerCase()) : f.nuevoIngreso ? '<span class="nuevo">nuevo ingreso</span>' : '—';
  const dif = f.diferencia === null ? '' : `<span class="${f.diferencia >= 0 ? 'sube' : 'baja'}">${signo(f.diferencia)}</span>`;
  const obs = [
    f.secadaHoy ? `<b class="r">secada hoy${f.secadaCon !== null ? ` con ${n1(f.secadaCon)} L` : ''}</b>` : '',
    f.bajoLimite && !f.secadaHoy ? `menos de ${LIMITE_SECAR_LITROS} L` : '',
    f.secarPorParto ? `secar: parto ${fmt(f.secarPorParto.parto)}` : '',
    f.pico ? 'pico' : '',
  ].filter(Boolean).join(' · ');
  return `<tr class="${f.secadaHoy ? 'seca' : f.bajoLimite ? 'baja-prod' : ''}"><td class="c">${i + 1}</td><td>${esc(v.ident)}</td><td>${esc(v.registro || '—')}</td><td>${esc(v.raza)}</td>`
    + `<td class="c">${f.del ?? '—'}</td><td class="n">${prod ? n1(f.am) : '—'}</td><td class="n">${prod ? n1(f.pm) : '—'}</td><td class="n"><b>${prod ? n1(f.total) : esc(f.texto)}</b></td>`
    + `<td class="n">${ant}</td><td class="n">${dif}</td><td class="obs">${obs}</td></tr>`;
};

/** El HTML del informe, listo para imprimir o guardar como PDF (A4 vertical). */
export function htmlInformeLeche(inf: InformeControl, vaca: (id: string) => VacaInforme, titulo: string, elaborado = 'MVZ. Juan Pablo Arteaga R.'): string {
  const r = inf.resumen;
  const ra = inf.resumenAnterior;
  const kpi = (k: string, v: string, d: string, fuerte = false) => `<div class="kpi${fuerte ? ' fuerte' : ''}"><div class="k">${esc(k)}</div><div class="v">${v}</div><div class="d">${d}</div></div>`;
  const comp = (a: number | null | undefined, b: number | null | undefined) => (a === null || a === undefined || b === null || b === undefined ? '' : `<span class="${a - b >= 0 ? 'sube' : 'baja'}">${signo(a - b)} vs. ${fmt(inf.fechaAnterior)}</span>`);
  const lista = (fs: FilaInforme[], cols: (f: FilaInforme, v: VacaInforme) => string, vacio: string) =>
    fs.length ? `<ol class="mini">${fs.map((f) => `<li>${cols(f, vaca(f.animalId))}</li>`).join('')}</ol>` : `<p class="vacio">${vacio}</p>`;
  const top = inf.top.map((f, i) => { const v = vaca(f.animalId); return `<tr><td class="c"><b>${i + 1}</b></td><td>${esc(v.ident)}</td><td>${esc(v.registro || '—')}</td><td>${esc(v.raza)}</td><td class="c">${f.del ?? '—'}</td><td class="n"><b>${L(f.total)}</b></td></tr>`; }).join('');
  const prod = inf.filas.filter((f) => f.texto === ESTADO_PRODUCCION && f.total !== null);
  const amVsPm = barras([
    { etiqueta: 'Mañana', valor: r?.totalAm ?? 0, texto: L(r?.totalAm), color: C.verde },
    { etiqueta: 'Tarde', valor: r?.totalPm ?? 0, texto: L(r?.totalPm), color: C.claro },
    ...(inf.mismas ? [{ etiqueta: `Mismas ${inf.mismas.vacas} el ${fmt(inf.fechaAnterior).slice(0, 5)}`, valor: inf.mismas.antes, texto: L(inf.mismas.antes), color: '#a3abb1' }, { etiqueta: `Mismas ${inf.mismas.vacas} hoy`, valor: inf.mismas.hoy, texto: L(inf.mismas.hoy), color: C.verde }] : []),
  ], 330, 150, inf.mismas ? 'Litros: mañana y tarde · las mismas vacas que el control anterior' : 'Litros: mañana y tarde');
  const dist = barras(inf.rangos.map((x) => ({ etiqueta: x.etiqueta, valor: x.valor, color: C.verde2 })), 330, 150, 'Vacas por litros al día');
  const porDel = barras(inf.porDel.map((x) => ({ etiqueta: x.etiqueta.replace(' (pico)', '★'), valor: x.promedio ?? 0, texto: x.promedio === null ? '—' : `${n1(x.promedio)} (${x.vacas})`, color: x.etiqueta.includes('pico') ? C.ambar : C.azul })), 330, 150, `Litros promedio por días en leche (vacas) · ★ pico ${PICO_DESDE}–${PICO_HASTA}`);
  const filas = inf.filas.map((f, i) => filaHtml(f, vaca(f.animalId), i)).join('');
  return `<!doctype html><html lang="es"><head><meta charset="utf-8"><title>${esc(titulo)}</title><style>
@page { size: A4; margin: 11mm 10mm; }
* { box-sizing: border-box; }
body { font-family: Inter, "Segoe UI", Arial, sans-serif; color: ${C.texto}; margin: 0; font-size: 10.5px; }
.cab { display: flex; justify-content: space-between; align-items: flex-end; border-bottom: 2.5px solid ${C.verde}; padding-bottom: 6px; margin-bottom: 9px; }
.cab .sup { color: ${C.verde2}; letter-spacing: .18em; font-size: 9.5px; font-weight: 700; }
.cab h1 { font-family: Georgia, "Times New Roman", serif; font-size: 25px; margin: 2px 0 0; letter-spacing: .01em; }
.cab .der { text-align: right; font-size: 10.5px; color: ${C.suave}; line-height: 1.45; } .cab .der b { color: ${C.texto}; font-size: 12.5px; }
.kpis { display: grid; grid-template-columns: repeat(5, 1fr); gap: 6px; margin-bottom: 9px; }
.kpi { border: 1px solid ${C.linea}; border-radius: 7px; padding: 6px 8px; } .kpi.fuerte { background: ${C.verde}; color: #fff; border-color: ${C.verde}; }
.kpi .k { font-size: 8.5px; letter-spacing: .12em; font-weight: 700; text-transform: uppercase; opacity: .85; } .kpi .v { font-size: 20px; font-weight: 800; margin: 1px 0; } .kpi .d { font-size: 9px; line-height: 1.35; }
.sube { color: ${C.verde2}; font-weight: 700; } .baja { color: ${C.rojo}; font-weight: 700; } .kpi.fuerte .sube, .kpi.fuerte .baja { color: #d9f2df; }
h2 { font-size: 10px; letter-spacing: .16em; color: ${C.verde}; margin: 8px 0 4px; text-transform: uppercase; }
.dos { display: grid; grid-template-columns: 1.15fr 1fr; gap: 12px; } .tres { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; }
table { width: 100%; border-collapse: collapse; } th { text-align: left; font-size: 8.5px; letter-spacing: .08em; text-transform: uppercase; color: ${C.suave}; border-bottom: 1.5px solid ${C.verde}; padding: 3px 4px; }
td { padding: 2.6px 4px; border-bottom: 1px solid ${C.linea}; } td.n, th.n { text-align: right; } td.c, th.c { text-align: center; } td.obs { font-size: 9px; color: ${C.suave}; }
tr.seca td { background: #fdeceb; } tr.baja-prod td { background: #fff6e5; } .nuevo { color: ${C.azul}; font-weight: 700; } b.r { color: ${C.rojo}; }
.graf { border: 1px solid ${C.linea}; border-radius: 7px; padding: 5px 6px 2px; } .gt { font-size: 9px; font-weight: 700; color: ${C.suave}; }
ol.mini { margin: 0; padding-left: 16px; } ol.mini li { margin: 1px 0; } .vacio { color: ${C.suave}; margin: 2px 0; }
.caja { border: 1px solid ${C.linea}; border-radius: 7px; padding: 5px 8px; } .lista { break-before: auto; } thead { display: table-header-group; } tr { break-inside: avoid; }
.pie { margin-top: 8px; border-top: 1px solid ${C.linea}; padding-top: 4px; font-size: 8.5px; color: ${C.suave}; display: flex; justify-content: space-between; }
</style></head><body>
<div class="cab"><div><div class="sup">INFORME DE CONTROL LECHERO</div><h1>CABAÑA EL REINO</h1></div>
<div class="der"><b>Control del ${fmt(inf.fecha)}</b><br>${esc(titulo)}<br>Elaborado por: ${esc(elaborado)}</div></div>
<div class="kpis">
${kpi('Litros del día', L(r?.total), `mañana ${L(r?.totalAm)} · tarde ${L(r?.totalPm)}${inf.mismas ? `<br>las mismas ${ent(inf.mismas.vacas)} vacas: ${comp(inf.mismas.hoy, inf.mismas.antes)}${inf.mismas.pct !== null ? ` (${signo(inf.mismas.pct, ' %')})` : ''}` : ''}${ra ? `<br>${ent(r?.enProduccion ?? 0)} en producción hoy · ${ent(ra.enProduccion)} el ${fmt(inf.fechaAnterior)}` : ''}`, true)}
${kpi('Vacas controladas', ent(inf.controladas), `${ent(r?.enProduccion ?? 0)} en producción · ${ent(r?.secas ?? 0)} secas`)}
${kpi('Promedio por vaca', L(r?.promedio), `mañana ${L(r?.promedioAm)} · tarde ${L(r?.promedioPm)}<br>${comp(r?.promedio, ra?.promedio)}`)}
${kpi('Secadas hoy', ent(inf.secadasHoy.length), `${ent(inf.bajoLimite.length)} con menos de ${LIMITE_SECAR_LITROS} L/día<br>${ent(inf.aSecarPorParto.length)} para secar por su parto`)}
${kpi('Nuevo ingreso', ent(inf.nuevos.length), `no estuvieron en el control ${inf.fechaAnterior ? 'del ' + fmt(inf.fechaAnterior) : 'anterior'}<br>${ent(inf.enPico.length)} en su pico (${PICO_DESDE}–${PICO_HASTA} días)`)}
</div>
<div class="dos">
<div><h2>Las ${inf.top.length} más productivas</h2><table><thead><tr><th class="c">N.º</th><th>Vaca</th><th>RGD</th><th>Raza</th><th class="c">DEL</th><th class="n">Litros</th></tr></thead><tbody>${top || '<tr><td colspan="6">Sin vacas en producción.</td></tr>'}</tbody></table></div>
<div style="display:flex;flex-direction:column;gap:6px">
<div class="caja"><h2 style="margin-top:2px">Secadas en este control (${inf.secadasHoy.length})</h2>${lista(inf.secadasHoy, (f, v) => `${esc(v.ident)} · ${esc(v.raza)}${f.secadaCon !== null ? ` · secada con ${L(f.secadaCon)}` : ''}${f.anterior?.total ? ` · el control anterior ${L(f.anterior.total)}` : ''}`, 'Ninguna.')}</div>
<div class="caja"><h2 style="margin-top:2px">Menos de ${LIMITE_SECAR_LITROS} L por día (${inf.bajoLimite.length})</h2>${lista(inf.bajoLimite, (f, v) => `${esc(v.ident)} · ${L(f.total)}${f.del !== null ? ` · ${f.del} DEL` : ''}`, 'Ninguna.')}</div>
<div class="caja"><h2 style="margin-top:2px">Para secar por su parto (${DIAS_SECAR_ANTES_PARTO} días antes) (${inf.aSecarPorParto.length})</h2>${lista(inf.aSecarPorParto, (f, v) => `${esc(v.ident)} · parto ${fmt(f.secarPorParto!.parto)} (${f.secarPorParto!.faltan >= 0 ? `faltan ${f.secarPorParto!.faltan} días` : `pasó hace ${-f.secarPorParto!.faltan} días`})`, 'Ninguna.')}</div>
</div></div>
<h2>Gráficas del control</h2>
<div class="tres">${amVsPm}${dist}${porDel}</div>
<div class="lista"><h2>Lista completa (${inf.filas.length} vacas, de más a menos litros)</h2>
<table><thead><tr><th class="c">N.º</th><th>Vaca</th><th>RGD</th><th>Raza</th><th class="c">DEL</th><th class="n">Mañana</th><th class="n">Tarde</th><th class="n">Total</th><th class="n">Anterior${inf.fechaAnterior ? ' ' + fmt(inf.fechaAnterior).slice(0, 5) : ''}</th><th class="n">Dif.</th><th>Observación</th></tr></thead><tbody>${filas}</tbody></table></div>
<div class="pie"><span>Litros por día (mañana + tarde). DEL = días en leche desde el último parto. Pico = ${PICO_DESDE} a ${PICO_HASTA} días en leche. ${prod.length} vacas en producción con litros anotados.</span><span>Cabaña El Reino · Gestión Ganadera</span></div>
</body></html>`;
}
