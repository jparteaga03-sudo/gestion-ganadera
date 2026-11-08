// Planilla para el potrero (NACIMIENTOS, v0.9): las madres que quedaron con los filtros, en el mismo orden que en
// pantalla, con las casillas vacías que se llenan a mano al nacer (N.º de ternero, peso, raza, sexo, fecha de
// nacimiento, observación y si se separa de la madre). Sale en Excel y en una página para imprimir o guardar como PDF
// (horizontal, letra grande, encabezado con la fecha y los filtros, salto de página cada 18 filas para que quede lugar
// para escribir). FIV e IATF se marcan bien distintos: llevan identificaciones distintas.
import * as XLSX from 'xlsx';
import type { PartoPendiente } from '../../packages/reglas/src/nacimientos.ts';
import { tipoCria } from '../../packages/reglas/src/nacimientos.ts';
import { fmt } from '../../packages/reglas/src/texto.ts';
import type { Celda } from './exportar.ts';
import { fecha, hoja } from './exportar.ts';
import { registroDe } from './identidad.ts';
import type { Animal } from './tipos.ts';

export type FilaPlanilla = PartoPendiente<Animal> & { toroTexto: string; /** v0.9.28: proporción racial esperada (Girolando) o lo que falta. */ proporcion?: string };

/** Casillas que se llenan en el potrero, en el orden que pidió el dueño. */
export const CASILLAS_VACIAS = ['N.º de ternero', 'Peso al nacer (kg)', 'Raza', 'Sexo (M / H)', 'Fecha de nacimiento', 'Observación', '¿Se separa de la madre? (Sí / No)'];

const aBytes = (wb: XLSX.WorkBook) => new Uint8Array(XLSX.write(wb, { type: 'array', bookType: 'xlsx', compression: true }) as ArrayBuffer);
const tx = (v: string): Celda => (v ? { t: 's', v } : '');

export function excelPlanillaPartos(filas: FilaPlanilla[], filtros: string, hoy: string): Uint8Array {
  const titulos = ['N.º', 'Chip (EID) de la madre', 'Últimos 4', 'Registro de la madre', 'Lomo', 'Tropa', 'Parto probable', 'Método', 'Tipo de cría', 'Trabajo', 'Toro', 'Raza esperada', ...CASILLAS_VACIAS];
  const A: Celda[][] = [
    ['Planilla de partos para el potrero'],
    [`Fecha: ${fmt(hoy)} · ${filas.length} ${filas.length === 1 ? 'madre' : 'madres'}`],
    ['Filtros: ' + filtros],
    [],
    titulos,
  ];
  filas.forEach((x, i) => {
    const a = x.a;
    A.push([
      i + 1, tx(a.eid), tx(a.eid ? a.eid.slice(-4) : a.eid4), tx(registroDe(a)), tx(a.lomo), a.lote,
      x.fecha ? fecha(x.fecha) : 'sin fecha', x.metodo === 'FIV' ? 'FIV ◆' : x.metodo || '—', tipoCria(x.metodo), x.trabajo, x.toroTexto, x.razaEsperada,
      ...CASILLAS_VACIAS.map(() => ''),
    ]);
  });
  const ws = hoja(A, [5, 18, 9, 18, 8, 16, 13, 9, 22, 18, 26, 14, 14, 12, 12, 10, 14, 28, 16]);
  ws['!merges'] = [0, 1, 2].map((r) => ({ s: { r, c: 0 }, e: { r, c: 10 } }));
  ws['!autofilter'] = { ref: XLSX.utils.encode_range({ s: { r: 4, c: 0 }, e: { r: 4 + filas.length, c: titulos.length - 1 } }) };
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Planilla');
  return aBytes(wb);
}

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

function marcaMetodo(m: string): string {
  if (m === 'FIV') return '<span class="m fiv">FIV</span>';
  if (m === 'IATF') return '<span class="m iatf">IATF</span>';
  if (!m) return '<span class="m nada">—</span>';
  return `<span class="m otro">${esc(m === 'MN' ? 'Monta' : m)}</span>`;
}

/** Página completa para imprimir (o «Guardar como PDF»): horizontal, letra grande, 18 filas por hoja (A4). */
export function htmlPlanillaPartos(filas: FilaPlanilla[], filtros: string, hoy: string, porHoja = 18): string {
  const paginas: FilaPlanilla[][] = [];
  for (let i = 0; i < filas.length; i += porHoja) paginas.push(filas.slice(i, i + porHoja));
  if (!paginas.length) paginas.push([]);
  const cab = (n: number) => `
    <header>
      <div><h1>Planilla de partos para el potrero</h1>
      <p>Fecha: <b>${fmt(hoy)}</b> · ${filas.length} ${filas.length === 1 ? 'madre' : 'madres'} · Hoja ${n} de ${paginas.length}</p>
      <p class="filtros">Filtros: ${esc(filtros)}</p></div>
      <div class="leyenda"><span class="m fiv">FIV</span> ternero de FIV (lleva la identificación de FIV)<br><span class="m iatf">IATF</span> ternero de IATF<br>Sexo: marca M o H · ¿Se separa?: marca Sí o No</div>
    </header>`;
  const fila = (x: FilaPlanilla, n: number) => {
    const a = x.a;
    const chip = a.eid ? `${esc(a.eid.slice(0, -4))}<b>${esc(a.eid.slice(-4))}</b>` : a.eid4 ? `…<b>${esc(a.eid4)}</b>` : esc(a.ternero || a.lomo || a.identificacion || '—');
    const reg = registroDe(a);
    return `<tr class="${x.metodo === 'FIV' ? 'es-fiv' : x.metodo === 'IATF' ? 'es-iatf' : ''}">
      <td class="n">${n}</td>
      <td class="madre"><span class="chip">${chip}</span><br><small>${esc(reg || 'Sin registro')}${a.lomo ? ` · Lomo ${esc(a.lomo)}` : ''}</small></td>
      <td class="tropa">${esc(a.lote.replace(/^LOTE\s+/i, ''))}</td>
      <td class="f">${x.fecha ? fmt(x.fecha) : '<i>Sin fecha</i>'}</td>
      <td class="toro">${esc(x.toroTexto.replaceAll(' (sin RGD)', '') || '—')}</td>
      <td class="c">${marcaMetodo(x.metodo)}</td>
      <td><small>${esc(x.razaEsperada)}</small></td>
      <td class="v"></td><td class="v"></td><td class="v"></td>
      <td class="v op">M &nbsp; H</td><td class="v"></td><td class="v obs"></td>
      <td class="v op">Sí &nbsp; No</td>
    </tr>`;
  };
  const cuerpo = paginas.map((p, k) => `
    <section class="hoja">${cab(k + 1)}
      <table>
        <thead><tr><th>N.º</th><th>Madre (chip · registro)</th><th>Tropa (lote)</th><th>Parto probable</th><th>Toro</th><th>Método</th><th>Raza esperada</th>
          <th class="v">N.º de ternero</th><th class="v">Peso (kg)</th><th class="v">Raza</th><th class="v">Sexo</th><th class="v">Fecha de nacimiento</th><th class="v">Observación</th><th class="v">¿Se separa de la madre?</th></tr></thead>
        <tbody>${p.length ? p.map((x, i) => fila(x, k * porHoja + i + 1)).join('') : '<tr><td colspan="14">Ninguna madre con estos filtros.</td></tr>'}</tbody>
      </table>
    </section>`).join('');
  return `<!doctype html><html lang="es"><head><meta charset="utf-8"><title>Planilla de partos para el potrero - ${fmt(hoy)}</title>
<style>
  @page { size: A4 landscape; margin: 9mm; }
  * { box-sizing: border-box; }
  body { font-family: Arial, Helvetica, sans-serif; color: #111; margin: 0; font-size: 13px; background: #fff; }
  .acciones { padding: 10px 14px; background: #f3f4f2; border-bottom: 1px solid #ccc; display: flex; gap: 10px; align-items: center; }
  .acciones button { font-size: 15px; padding: 8px 16px; border-radius: 6px; border: 1px solid #1d5c3f; background: #1d5c3f; color: #fff; cursor: pointer; }
  .hoja { padding: 4mm 2mm; page-break-after: always; break-after: page; }
  .hoja:last-child { page-break-after: auto; break-after: auto; }
  header { display: flex; justify-content: space-between; gap: 14px; align-items: flex-start; margin-bottom: 6px; }
  h1 { font-size: 20px; margin: 0 0 1px; }
  header p { margin: 0; font-size: 12.5px; }
  .filtros { color: #333; max-width: 165mm; }
  .leyenda { font-size: 11px; text-align: left; line-height: 1.55; white-space: nowrap; }
  table { width: 100%; border-collapse: collapse; table-layout: fixed; }
  th, td { border: 1px solid #555; padding: 1px 4px; vertical-align: middle; line-height: 1.08; overflow: hidden; }
  th { background: #e9ece8; font-size: 11px; text-align: left; padding: 2px 4px; }
  th.v { background: #fff7d6; }
  td { height: 7.4mm; }
  tr { break-inside: avoid; page-break-inside: avoid; }
  td.n { text-align: center; width: 8mm; }
  td.madre { white-space: nowrap; }
  td.madre .chip { font-family: 'Courier New', monospace; font-size: 13px; letter-spacing: -0.3px; }
  td.madre .chip b { font-size: 15px; }
  td.madre small, td small { font-size: 10.5px; }
  td.toro, td.tropa { font-size: 11px; }
  td.f { white-space: nowrap; font-size: 12.5px; }
  td.c { text-align: center; }
  td.op { text-align: center; color: #888; font-size: 12px; }
  .m { display: inline-block; padding: 1px 6px; border-radius: 4px; font-weight: 700; font-size: 13px; }
  .m.fiv { background: #111; color: #fff; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  .m.iatf { border: 2px solid #111; }
  .m.otro { border: 1px dashed #555; font-weight: 400; }
  .m.nada { color: #888; }
  tr.es-fiv td:first-child { border-left: 5px solid #111; }
  col.c-n { width: 8mm; } col.c-madre { width: 43mm; } col.c-tropa { width: 26mm; } col.c-f { width: 21mm; } col.c-toro { width: 25mm; }
  col.c-met { width: 14mm; } col.c-raza { width: 16mm; } col.c-tern { width: 20mm; } col.c-peso { width: 14mm; } col.c-rz { width: 16mm; }
  col.c-sexo { width: 13mm; } col.c-fn { width: 21mm; } col.c-sep { width: 17mm; }
  @media print { .acciones { display: none; } .hoja { padding: 0; } }
</style></head><body>
<div class="acciones"><button onclick="window.print()">Imprimir o guardar como PDF</button><span>Elige «Horizontal» si tu impresora no lo toma sola.</span></div>
${cuerpo.replaceAll('<table>', '<table><colgroup><col class="c-n"><col class="c-madre"><col class="c-tropa"><col class="c-f"><col class="c-toro"><col class="c-met"><col class="c-raza"><col class="c-tern"><col class="c-peso"><col class="c-rz"><col class="c-sexo"><col class="c-fn"><col class="c-obs"><col class="c-sep"></colgroup>')}
</body></html>`;
}
