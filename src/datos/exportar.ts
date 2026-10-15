// Excel de un trabajo (un programa de IATF, FIV, control, diagnóstico…): una hoja «Resumen» con los números del
// trabajo y otra «Animales» con cada animal y lo que pasó cada día, con las mismas palabras de tu Excel.
import * as XLSX from 'xlsx';
import type { DiaAsistencia, Refugo, ResumenPrograma } from '../../packages/reglas/src/historial.ts';
import { FALTO, PENDIENTE, REFUGADA, SE_PASO, SIN_APLICAR, TRABAJADA, ordenarEventos } from '../../packages/reglas/src/historial.ts';
import { fmt, partes } from '../../packages/reglas/src/texto.ts';
import { conBaja, partesChip, registroDe } from './identidad.ts';
import type { Animal, EventoRepro } from './tipos.ts';

/** La asistencia escrita como en tu Excel. */
export const PALABRA_EXCEL: Record<string, string> = {
  [TRABAJADA]: '✔', [SIN_APLICAR]: 'ASISTENCIA', [REFUGADA]: 'REFUGO', [FALTO]: 'FALTÓ', [PENDIENTE]: 'PENDIENTE', [SE_PASO]: 'SE PASÓ',
};

type Celda = XLSX.CellObject | string | number | null;

/** Fecha de Excel (número de serie) con formato dd/mm/aaaa: se puede ordenar y filtrar en Excel. */
function fecha(f: string | null | undefined): Celda {
  if (!f) return null;
  const [y, m, d] = partes(f);
  const serie = (Date.UTC(y, m - 1, d) - Date.UTC(1899, 11, 30)) / 86400000;
  return { t: 'n', v: serie, z: 'dd/mm/yyyy' };
}
const porcentaje = (n: number, d: number): Celda => (d ? { t: 'n', v: n / d, z: '0%' } : null);
const texto = (v: string): Celda => ({ t: 's', v });

const claveDia = (fechaDia: string | null, etiqueta: string) => `${fechaDia ?? ''}|${etiqueta}`;
const etiquetaDe = (e: EventoRepro) =>
  e.tipo === 'inseminacion' ? 'Inseminación' : e.tipo === 'transferencia' ? 'Transferencia' : e.titulo.split(' · ').pop() || e.titulo;
const tituloDia = (d: DiaAsistencia) => d.etiqueta + (d.fecha ? ' · ' + fmt(d.fecha) : '');

function identificacion(a: Animal | undefined): Celda[] {
  if (!a) return ['', '', '', '', '', '', '', ''];
  const [x, y] = partesChip(a);
  return [
    texto(a.eid || (a.eid4 ? '…' + a.eid4 : x + y)), texto(registroDe(a)), texto(a.ternero), texto(a.lomo),
    a.raza + (a.grado ? ' ' + a.grado : ''), a.categoria, a.lote, conBaja(a) ? a.estado + (a.baja ? ' · ' + a.baja : '') : 'Activo',
  ];
}
const TITULOS_ID = ['Chip (EID)', 'Registro', 'N.º de ternero', 'Lomo', 'Raza', 'Categoría', 'Lote', 'Estado actual'];

function hoja(filas: Celda[][], anchos: number[]): XLSX.WorkSheet {
  const ws = XLSX.utils.aoa_to_sheet(filas);
  ws['!cols'] = anchos.map((wch) => ({ wch }));
  return ws;
}

function filaRefugo(nombre: string, r: Refugo | null): Celda[] | null {
  if (!r) return null;
  return [nombre, `${r.refugadas} de ${r.vinieron} que vinieron${r.fecha ? ' (' + fmt(r.fecha) + ')' : ''}`, porcentaje(r.refugadas, r.vinieron)];
}

/** Libro de Excel del trabajo. `porId` da cada animal (también los que ya tienen baja). */
export function libroDelTrabajo(p: ResumenPrograma, eventos: EventoRepro[], porId: Map<string, Animal>, hoy: string): XLSX.WorkBook {
  const delTrabajo = eventos.filter((e) => e.programa === p.nombre);
  const animalesIds = [...new Set(delTrabajo.map((e) => e.animalId))];
  const nBaja = animalesIds.filter((id) => conBaja(porId.get(id))).length;
  const base = p.servidas || p.prenadas + p.vacias;

  // ---- Resumen
  const R: Celda[][] = [
    ['Trabajo', p.nombre],
    ['Tipo', p.tipo],
    ['Fechas', p.desde ? (p.hasta && p.hasta !== p.desde ? `${fmt(p.desde)} al ${fmt(p.hasta)}` : fmt(p.desde)) : 'sin fecha'],
    ['Estado', p.enCurso ? 'En curso · ' + p.enCurso : 'Terminado'],
    ['Animales del trabajo', p.animales],
  ];
  if (p.sinAplicar) R.push(['Solo vinieron sin aplicar o refugadas', p.sinAplicar]);
  if (nBaja) R.push(['De todos ellos, hoy con baja (muertos, vendidos o descarte)', nBaja, 'Se ven en la hoja Animales; no cuentan como animales actuales']);
  if (p.servidas) R.push([p.tipo === 'FIV' ? 'Transferidas' : 'Inseminadas', p.servidas]);
  if (base) {
    R.push(['Preñadas', p.prenadas, porcentaje(p.prenadas, base)]);
    R.push(['Vacías', p.vacias, porcentaje(p.vacias, base)]);
  }
  if (p.servidas) R.push(['Sin diagnóstico', p.sinDiagnostico]);
  for (const f of [filaRefugo('Refugo en el Día 0', p.refugo.dia0), filaRefugo('Refugo en la transferencia', p.refugo.transferencia)]) if (f) R.push(f);
  if (p.asistencia.length) {
    R.push([], ['Asistencia día por día'], [
      'Día', 'Fecha', 'Trabajadas ✔', 'Vinieron sin aplicar (ASISTENCIA)', 'Refugadas (REFUGO)', 'Faltaron', 'Pendientes', 'Se pasó (se escapó sin trabajarse)',
    ]);
    for (const d of p.asistencia) R.push([d.etiqueta, fecha(d.fecha), d.trabajadas, d.sinAplicar, d.refugadas, d.faltaron, d.pendientes, d.sePaso]);
  }
  const tablaPor = (titulo: string, l: ResumenPrograma['porToro']) => {
    if (!l.length) return;
    R.push([], [titulo, 'Servidas', 'Preñadas', '%']);
    for (const x of l) R.push([x.nombre, x.servidas, x.prenadas, porcentaje(x.prenadas, x.servidas)]);
  };
  tablaPor('Toro', p.porToro);
  tablaPor('Donante', p.porDonante);
  if (p.sexos.hembra + p.sexos.macho) R.push([], ['Sexo de los fetos', 'Hembras', 'Machos'], ['', p.sexos.hembra, p.sexos.macho]);
  R.push([], [`Generado por Gestión Ganadera el ${fmt(hoy)}. Leído de tu Excel; las fechas con «aprox.» en la app se calcularon.`]);

  // ---- Animales
  const A: Celda[][] = [];
  const conDias = p.asistencia.length > 0;
  if (conDias) {
    const servicios = delTrabajo.filter((e) => e.tipo === 'inseminacion' || e.tipo === 'transferencia');
    const diagDe = new Map(delTrabajo.filter((e) => e.vieneDe).map((e) => [e.vieneDe!, e]));
    A.push([...TITULOS_ID, ...p.asistencia.map(tituloDia), 'Toro', 'Donante', 'Fecha de servicio', 'Diagnóstico', 'Fecha del diagnóstico', 'Sexo del feto']);
    const filas = animalesIds.map((id) => {
      const a = porId.get(id);
      const suyos = delTrabajo.filter((e) => e.animalId === id);
      const dias = new Map<string, string>();
      for (const e of suyos) {
        const k = claveDia(e.fecha, etiquetaDe(e));
        dias.set(k, e.tipo === 'inseminacion' || e.tipo === 'transferencia' ? '✔' : PALABRA_EXCEL[e.resultado] ?? e.resultado);
      }
      const sv = ordenarEventos(servicios.filter((e) => e.animalId === id)).pop();
      const dx = sv ? diagDe.get(sv.id) : suyos.find((e) => e.tipo === 'diagnostico');
      return [
        ...identificacion(a),
        ...p.asistencia.map((d) => dias.get(claveDia(d.fecha, d.etiqueta)) ?? ''),
        sv?.toro ?? '', sv?.donante ?? '', fecha(sv?.fecha), dx?.resultado ?? (sv ? 'Sin diagnóstico' : ''), fecha(dx?.fecha), dx?.sexoFeto ?? '',
      ];
    });
    A.push(...filas.sort((x, y) => String((x[0] as XLSX.CellObject)?.v ?? '').localeCompare(String((y[0] as XLSX.CellObject)?.v ?? ''))));
  } else {
    A.push([...TITULOS_ID, 'Fecha', 'Resultado', 'Detalle']);
    for (const e of ordenarEventos(delTrabajo)) A.push([...identificacion(porId.get(e.animalId)), fecha(e.fecha), e.resultado, e.detalle]);
  }

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, hoja(R, [44, 34, 14, 22, 18, 12, 12, 10]), 'Resumen');
  XLSX.utils.book_append_sheet(
    wb,
    hoja(A, [18, 16, 10, 8, 14, 12, 16, 16, ...(conDias ? [...p.asistencia.map(() => 16), 16, 14, 13, 16, 13, 10] : [12, 18, 40])]),
    'Animales',
  );
  return wb;
}

/** Nombre del archivo: «IATF N.º 8 · VACAS Y VAQUILLAS L.A. - 15-10-2026.xlsx» (sin caracteres que Windows no acepta). */
export function nombreExcel(p: ResumenPrograma, hoy: string): string {
  return `${p.nombre} - ${fmt(hoy).replaceAll('/', '-')}`.replace(/[<>:"/\\|?*]/g, '-').trim() + '.xlsx';
}

export function excelDelTrabajo(p: ResumenPrograma, eventos: EventoRepro[], porId: Map<string, Animal>, hoy: string): Uint8Array {
  const buf = XLSX.write(libroDelTrabajo(p, eventos, porId, hoy), { type: 'array', bookType: 'xlsx', compression: true }) as ArrayBuffer;
  return new Uint8Array(buf);
}
