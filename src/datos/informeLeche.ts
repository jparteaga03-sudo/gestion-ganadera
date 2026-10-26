// Informe del control lechero para mandar al dueño al final de la jornada (simplificado en v0.9.5: «a mi jefe a veces le
// cuesta entender cuando la imagen está sobrecargada»). Página 1, el resumen: tres números grandes (litros del día,
// vacas ordeñadas en la mañana y en la tarde, promedio por vaca), una frase que compara con el control anterior usando
// solo las mismas vacas, un solo gráfico (las 10 vacas que más produjeron) y «Para tener en cuenta» en frases simples.
// Página 2, «Detalle por vaca»: una tabla sencilla. A4; se abre en una ventana para imprimir o guardar como PDF.
import type { ResumenControl, FilaInforme, InformeControl } from '../../packages/reglas/src/leche.ts';
import { ESTADO_PRODUCCION, LIMITE_SECAR_LITROS } from '../../packages/reglas/src/leche.ts';
import { fmt } from '../../packages/reglas/src/texto.ts';

export interface VacaInforme {
  /** Identificación corta: chip (últimos 4 destacados) o lomo. */
  ident: string;
  /** RGD, L.A. o RGN (con su sigla), o vacío. */
  registro: string;
  raza: string;
  lomo: string;
  /** Nombre del animal (si lo tiene). */
  nombre?: string;
}

const C = { verde: '#1f5c36', verde2: '#2e7d4f', claro: '#6cbf82', texto: '#1c2722', suave: '#5f6b66', linea: '#e1e7e3', ambar: '#a86b00', rojo: '#b42318', azul: '#2f6fc0' };
const esc = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const n1 = (v: number | null | undefined) => (v === null || v === undefined ? '—' : (Math.round(v * 10) / 10).toLocaleString('es-BO', { minimumFractionDigits: 0, maximumFractionDigits: 1 }));
const L = (v: number | null | undefined) => (v === null || v === undefined ? '—' : `${n1(v)} L`);
const ent = (v: number) => v.toLocaleString('es-BO');
const signo = (v: number | null | undefined, u = ' L') => (v === null || v === undefined ? '' : `${v > 0 ? '+' : v < 0 ? '−' : '±'}${n1(Math.abs(v))}${u}`);

/** Cómo se nombra una vaca en el informe: su nombre si lo tiene; si no, su identificación corta. */
const nombreVaca = (v: VacaInforme) => (v.nombre?.trim() ? v.nombre.trim() : v.ident);
/** «…0636, …1049 y …0728» (hasta 6 nombres; después «y N más»). */
function nombres(fs: FilaInforme[], vaca: (id: string) => VacaInforme, max = 6): string {
  const l = fs.slice(0, max).map((f) => esc(nombreVaca(vaca(f.animalId))));
  const resto = fs.length - l.length;
  if (resto > 0) return `${l.join(', ')} y ${ent(resto)} más`;
  return l.length <= 1 ? l.join('') : `${l.slice(0, -1).join(', ')} y ${l[l.length - 1]}`;
}
const plural = (n: number, uno: string, varios: string) => `${ent(n)} ${n === 1 ? uno : varios}`;

/**
 * La producción con el paso del tiempo: una barra por control (el de hoy más oscuro), con el valor encima y la fecha
 * debajo. Se usa dos veces, lado a lado: litros del día y promedio diario por vaca. Simple, para leer de un vistazo.
 */
function graficoTiempo(h: ResumenControl[], hoy: string, valor: (c: ResumenControl) => number | null, sub: (c: ResumenControl) => string): string {
  if (h.length < 2) return '<p class="vacio">Todavía hay un solo control: la evolución se ve desde el segundo.</p>';
  const ancho = 360, alto = 200, arriba = 22, abajo = 40, izq = 2;
  const max = Math.max(1, ...h.map((c) => valor(c) ?? 0));
  const paso = (ancho - izq) / h.length, barra = Math.min(40, paso * 0.62);
  const cuerpo = h.map((c, i) => {
    const v = valor(c) ?? 0;
    const x = izq + i * paso + (paso - barra) / 2;
    const hb = ((alto - arriba - abajo) * v) / max;
    const y = alto - abajo - hb;
    const cx = x + barra / 2;
    const f = c.fecha;
    return `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${barra.toFixed(1)}" height="${Math.max(1, hb).toFixed(1)}" rx="3" fill="${f === hoy ? C.verde : C.claro}"/>`
      + `<text x="${cx.toFixed(1)}" y="${(y - 6).toFixed(1)}" text-anchor="middle" font-size="12" font-weight="800" fill="${C.texto}">${n1(valor(c))}</text>`
      + `<text x="${cx.toFixed(1)}" y="${alto - abajo + 15}" text-anchor="middle" font-size="10.5" font-weight="${f === hoy ? 800 : 600}" fill="${C.texto}">${fmt(f).slice(0, 5)}</text>`
      + `<text x="${cx.toFixed(1)}" y="${alto - abajo + 29}" text-anchor="middle" font-size="9.5" fill="${C.suave}">${sub(c)}</text>`;
  }).join('');
  return `<svg viewBox="0 0 ${ancho} ${alto}" width="100%" style="max-height:${alto}px"><line x1="0" y1="${alto - abajo}" x2="${ancho}" y2="${alto - abajo}" stroke="${C.linea}" stroke-width="1.5"/>${cuerpo}</svg>`;
}

/** Barras horizontales: las vacas que más produjeron (nombre, RGD y raza a la izquierda; litros al final de la barra). */
function barrasTop(fs: FilaInforme[], vaca: (id: string) => VacaInforme): string {
  if (!fs.length) return '<p class="vacio">Sin vacas en producción con litros anotados.</p>';
  const max = Math.max(1, ...fs.map((f) => f.total ?? 0));
  const alto = 30, ancho = 720, izq = 300, der = 70;
  const filas = fs.map((f, i) => {
    const v = vaca(f.animalId);
    const w = ((ancho - izq - der) * (f.total ?? 0)) / max;
    const y = i * alto;
    const sub = [v.registro || 'Sin registro', v.raza].filter(Boolean).join(' · ');
    return `<text x="0" y="${y + 13}" font-size="14" font-weight="700" fill="${C.texto}">${i + 1}. ${esc(nombreVaca(v))}</text>`
      + `<text x="0" y="${y + 26}" font-size="11" fill="${C.suave}">${esc(sub)}</text>`
      + `<rect x="${izq}" y="${y + 5}" width="${Math.max(2, w).toFixed(1)}" height="18" rx="3" fill="${i === 0 ? C.verde : C.verde2}"/>`
      + `<text x="${(izq + w + 8).toFixed(1)}" y="${y + 19}" font-size="14" font-weight="800" fill="${C.texto}">${L(f.total)}</text>`;
  }).join('');
  return `<svg viewBox="0 0 ${ancho} ${fs.length * alto}" width="100%" style="max-height:${fs.length * alto}px">${filas}</svg>`;
}

/** El HTML del informe, listo para imprimir o guardar como PDF (A4 vertical). */
export function htmlInformeLeche(inf: InformeControl, vaca: (id: string) => VacaInforme, titulo: string, elaborado = 'MVZ. Juan Pablo Arteaga R.'): string {
  const r = inf.resumen;
  const t = inf.turnos;
  // ordeñadas = las que dieron leche en ese turno (las secas no se ordeñan)
  const om = t.manana - t.secas, ot = t.tarde - t.secas;
  // vacas distintas ordeñadas en el día (en uno o en los dos turnos)
  const ordenadas = ent(t.ambos - t.secas + t.faltoTarde.length + t.faltoManana.length);
  // la frase de la comparación (solo las mismas vacas, para que sea justa)
  let frase = '';
  if (inf.mismas && inf.fechaAnterior) {
    const d = Math.round((inf.mismas.hoy - inf.mismas.antes) * 10) / 10;
    const sube = d >= 0;
    frase = `<p class="frase ${sube ? 'sube' : 'baja'}"><span class="flecha">${sube ? '▲' : '▼'}</span> Las mismas ${ent(inf.mismas.vacas)} vacas dieron <b>${n1(Math.abs(d))} L ${sube ? 'más' : 'menos'}</b> que el ${fmt(inf.fechaAnterior)}${inf.mismas.pct !== null ? ` (${sube ? '+' : '−'}${n1(Math.abs(inf.mismas.pct))} %)` : ''}.</p>`;
  } else if (!inf.fechaAnterior) frase = '<p class="frase">Es el primer control en la app: todavía no hay uno anterior para comparar.</p>';
  // para tener en cuenta: solo lo que tiene algo, en frases simples
  const faltaron = inf.filas.filter((f) => f.faltoTurno);
  const notas = [
    inf.secadasHoy.length ? `Se ${inf.secadasHoy.length === 1 ? 'secó 1 vaca' : `secaron ${ent(inf.secadasHoy.length)} vacas`}: ${nombres(inf.secadasHoy, vaca)}.` : '',
    faltaron.length ? `${plural(faltaron.length, 'vaca faltó', 'vacas faltaron')} a un turno: ${faltaron.slice(0, 6).map((f) => `${esc(nombreVaca(vaca(f.animalId)))} (a la ${f.faltoTurno})`).join(', ')}${faltaron.length > 6 ? ` y ${ent(faltaron.length - 6)} más` : ''}.` : '',
    inf.bajoLimite.filter((f) => !f.secadaHoy).length ? `${plural(inf.bajoLimite.filter((f) => !f.secadaHoy).length, 'vaca da', 'vacas dan')} menos de ${LIMITE_SECAR_LITROS} L por día: ${nombres(inf.bajoLimite.filter((f) => !f.secadaHoy), vaca)}.` : '',
    inf.aSecarPorParto.length ? `Toca secar por su parto: ${inf.aSecarPorParto.slice(0, 6).map((f) => `${esc(nombreVaca(vaca(f.animalId)))} (pare el ${fmt(f.secarPorParto!.parto)})`).join(', ')}${inf.aSecarPorParto.length > 6 ? ` y ${ent(inf.aSecarPorParto.length - 6)} más` : ''}.` : '',
    inf.nuevos.length ? `${plural(inf.nuevos.length, 'vaca nueva', 'vacas nuevas')} en este control (${inf.nuevos.length === 1 ? 'no estuvo' : 'no estuvieron'} en el anterior).` : '',
  ].filter(Boolean);
  const obs = (f: FilaInforme) => [
    f.secadaHoy ? `secada hoy${f.secadaCon !== null ? ` con ${n1(f.secadaCon)} L` : ''}` : '',
    f.faltoTurno ? `faltó a la ${f.faltoTurno}` : '',
    f.nuevoIngreso ? 'nueva' : '',
    f.bajoLimite && !f.secadaHoy ? `Menos de ${LIMITE_SECAR_LITROS} L` : '',
    f.secarPorParto && !f.secadaHoy ? `secar: pare el ${fmt(f.secarPorParto.parto)}` : '',
  ].filter(Boolean).join(' · ');
  const filas = inf.filas.map((f, i) => {
    const v = vaca(f.animalId);
    const prod = f.texto === ESTADO_PRODUCCION;
    const ant = f.anterior ? (f.anterior.texto === ESTADO_PRODUCCION ? L(f.anterior.total) : f.anterior.texto.toLowerCase()) : '—';
    return `<tr class="${f.secadaHoy ? 'seca' : ''}"><td class="c">${i + 1}</td><td class="sin-corte"><b>${esc(nombreVaca(v))}</b></td><td class="sin-corte">${esc(v.registro || '—')}</td><td class="sin-corte">${esc(v.raza)}</td>`
      + `<td class="n">${prod ? n1(f.am) : '—'}</td><td class="n">${prod ? n1(f.pm) : '—'}</td><td class="n"><b>${prod ? n1(f.total) : esc(f.texto)}</b></td>`
      + `<td class="n">${ant}</td><td class="n">${f.diferencia === null ? '' : signo(f.diferencia)}</td><td>${esc(obs(f))}</td></tr>`;
  }).join('');
  return `<!doctype html><html lang="es"><head><meta charset="utf-8"><title>${esc(titulo)}</title><style>
@page { size: A4; margin: 14mm 13mm; }
* { box-sizing: border-box; }
body { font-family: Inter, "Segoe UI", Arial, sans-serif; color: ${C.texto}; margin: 0; font-size: 12px; }
.cab { border-bottom: 3px solid ${C.verde}; padding-bottom: 8px; margin-bottom: 18px; display: flex; justify-content: space-between; align-items: flex-end; }
.cab h1 { font-family: Georgia, "Times New Roman", serif; font-size: 30px; margin: 0; }
.cab .sub { font-size: 26px; font-weight: 800; color: ${C.verde}; margin-top: 4px; letter-spacing: .04em; }
.cab .sub .f { font-size: 18px; font-weight: 700; letter-spacing: 0; color: ${C.texto}; }
.cab .der { text-align: right; font-size: 12px; color: ${C.suave}; line-height: 1.5; }
.tres { display: grid; grid-template-columns: repeat(3, 1fr); gap: 12px; margin-bottom: 14px; }
.num { border: 1.5px solid ${C.linea}; border-radius: 12px; padding: 14px 16px; }
.num.fuerte { background: ${C.verde}; border-color: ${C.verde}; color: #fff; }
.num .k { font-size: 12px; letter-spacing: .14em; font-weight: 700; text-transform: uppercase; opacity: .85; }
.num .v { font-size: 44px; font-weight: 800; line-height: 1.1; margin: 4px 0 2px; }
.num .d { font-size: 14px; }
.num .alerta { display: block; margin-top: 4px; font-weight: 800; color: #8a5300; }
.num.fuerte .alerta { color: #ffe08a; }
.frase { font-size: 19px; margin: 6px 0 18px; padding: 10px 14px; border-radius: 10px; background: #f3f6f4; }
.frase.sube { color: ${C.verde}; } .frase.baja { color: ${C.rojo}; } .frase .flecha { font-size: 17px; margin-right: 4px; }
h2 { font-size: 13px; letter-spacing: .16em; color: ${C.verde}; margin: 4px 0 10px; text-transform: uppercase; }
.notas { margin-top: 16px; border: 1.5px solid #ecd08a; background: #fff8e6; border-radius: 12px; padding: 10px 16px; }
.notas ul { margin: 0; padding-left: 20px; font-size: 14px; line-height: 1.6; }
.vacio { color: ${C.suave}; }
.p2 { break-before: page; }
.dos-graf { display: grid; grid-template-columns: 1fr 1fr; gap: 18px; }
table { width: 100%; border-collapse: collapse; font-size: 12px; }
td.sin-corte { white-space: nowrap; }
th { text-align: left; font-size: 10px; letter-spacing: .08em; text-transform: uppercase; color: ${C.suave}; border-bottom: 2px solid ${C.verde}; padding: 5px 5px; }
td { padding: 4px 5px; border-bottom: 1px solid ${C.linea}; } td.n, th.n { text-align: right; } td.c, th.c { text-align: center; }
tr.seca td { background: #fdecea; } thead { display: table-header-group; } tr { break-inside: avoid; }
.pie { margin-top: 12px; font-size: 10px; color: ${C.suave}; display: flex; justify-content: space-between; }
</style></head><body>
<div class="cab"><div><h1>CABAÑA EL REINO</h1><div class="sub">CONTROL LECHERO <span class="f">· ${fmt(inf.fecha)}</span></div></div>
<div class="der">${esc(titulo)}<br>Elaborado por: ${esc(elaborado)}</div></div>
<div class="tres">
<div class="num fuerte"><div class="k">Litros del día</div><div class="v">${L(r?.total)}</div><div class="d">Mañana ${L(r?.totalAm)} · Tarde ${L(r?.totalPm)}</div></div>
<div class="num"><div class="k">Vacas ordeñadas</div><div class="v">${ordenadas}</div><div class="d">Mañana ${ent(om)} · Tarde ${ent(ot)}${t.secas ? ` · ${plural(t.secas, 'seca', 'secas')}` : ''}</div>${t.distinto || faltaron.length ? '<span class="alerta">⚠ Faltaron vacas en un turno</span>' : ''}</div>
<div class="num"><div class="k">Promedio por vaca</div><div class="v">${L(r?.promedio)}</div><div class="d">Por día</div></div>
</div>
${frase}
<div class="dos-graf">
<div><h2>Litros del día en cada control</h2>${graficoTiempo(inf.historia, inf.fecha, (c) => c.total, (c) => `${ent(c.enProduccion)} vacas`)}</div>
<div><h2>Promedio diario por vaca (litros)</h2>${graficoTiempo(inf.historia, inf.fecha, (c) => c.promedio, (c) => `${fmt(c.fecha).slice(6)}`)}</div>
</div>
<h2>Las ${inf.top.length} vacas que más produjeron</h2>
${barrasTop(inf.top, vaca)}
${notas.length ? `<div class="notas"><h2 style="color:#8a5300">Para tener en cuenta</h2><ul>${notas.map((x) => `<li>${x}</li>`).join('')}</ul></div>` : ''}
<div class="p2"><h2>Todas las vacas del control (${ent(inf.filas.length)}), de la más a la menos productiva</h2>
<table><thead><tr><th class="c">N.º</th><th>Vaca</th><th>RGD</th><th>Raza</th><th class="n">Mañana</th><th class="n">Tarde</th><th class="n">Total</th><th class="n">Control anterior${inf.fechaAnterior ? ' (' + fmt(inf.fechaAnterior).slice(0, 5) + ')' : ''}</th><th class="n">Diferencia</th><th>Observación</th></tr></thead><tbody>${filas}</tbody></table>
<div class="pie"><span>Litros por vaca y por día (mañana + tarde).</span><span>Cabaña El Reino · Gestión Ganadera</span></div></div>
</body></html>`;
}
