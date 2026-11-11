// Excel del cumplimiento de partos (v0.9.33): hoja «Resumen» (los números del período y el desglose elegido: por
// trabajo, método, toro, tropa o raza) y hoja «Vacas» con cada una, con el escritor con estilos.
import type { ResumenCumplimiento } from '../../packages/reglas/src/cumplimiento.ts';
import { TEXTO_RESULTADO } from '../../packages/reglas/src/cumplimiento.ts';
import { fmt } from '../../packages/reglas/src/texto.ts';
import type { FilaCumplimiento } from './cumplimiento.ts';
import { TITULOS_ID, fecha, identificacion } from './exportar.ts';
import type { CeldaX, Estilo, HojaX } from './xlsxEstilo.ts';
import { libroConEstilo } from './xlsxEstilo.ts';

const ent = (n: number): CeldaX => ({ t: 'n', v: n, z: '#,##0' });
const pct = (n: number): CeldaX => ({ t: 'n', v: n / 100, z: '0.0%' });

export function excelCumplimiento(o: {
  titulo: string;
  hoy: string;
  resumen: ResumenCumplimiento;
  porTitulo: string;
  desglose: { clave: string; r: ResumenCumplimiento }[];
  vacas: FilaCumplimiento[];
  toro: (t: string) => string;
}): Uint8Array {
  const R: CeldaX[][] = [];
  const E: (Estilo | undefined)[] = [];
  const fila = (f: CeldaX[], e?: Estilo) => { R.push(f); E.push(e); };
  const r = o.resumen;
  fila(['Cabaña El Reino · Cumplimiento de partos'], 'titulo');
  fila([o.titulo], 'subtitulo');
  fila([`Al ${fmt(o.hoy)} · Gestación de 290 días (283 desde la transferencia) · Atrasada = más de 30 días de su fecha sin parto anotado`], 'subtitulo');
  fila([]);
  fila(['Lo principal'], 'seccion');
  fila(['', 'Vacas', '%'], 'encabezado');
  fila(['Debían parir', ent(r.total), pct(100)], 'clave');
  fila(['Parieron', ent(r.parieron), pct(r.pct.parieron)], 'clave');
  fila(['   Ternero vivo', ent(r.porResultado.vivo), pct(r.pct.vivo)]);
  fila(['   Cría muerta al nacer', ent(r.porResultado.muerta), pct(r.pct.muerta)]);
  fila(['Abortos (anotados o detectados)', ent(r.porResultado.aborto), pct(r.pct.aborto)]);
  fila(['Pendientes en plazo', ent(r.porResultado.plazo), pct(r.pct.plazo)]);
  fila(['Atrasadas sin parto anotado', ent(r.porResultado.atrasada), pct(r.pct.atrasada)], 'clave');
  fila(['Madre con baja (no cuentan)', ent(r.porResultado.baja), '']);
  fila([]);
  fila([`Por ${o.porTitulo.toLowerCase()}`], 'seccion');
  fila([o.porTitulo, 'Debían parir', 'Parieron', '% parieron', 'Ternero vivo', 'Cría muerta al nacer', 'Abortos', 'En plazo', 'Atrasadas', 'Con baja'], 'encabezado');
  for (const d of o.desglose) {
    const x = d.r;
    fila([d.clave, ent(x.total), ent(x.parieron), pct(x.pct.parieron), ent(x.porResultado.vivo), ent(x.porResultado.muerta), ent(x.porResultado.aborto), ent(x.porResultado.plazo), ent(x.porResultado.atrasada), ent(x.porResultado.baja)]);
  }
  fila([]);
  fila(['Las atrasadas no se cuentan como aborto hasta que se confirma: se registra el parto o se anota el aborto en la app.'], 'nota');
  const resumen: HojaX = { nombre: 'Resumen', filas: R, estilos: E, anchos: [36, 14, 12, 12, 13, 14, 10, 10, 11, 10], unaPaginaDeAncho: true };

  const titulos = ['Debía parir', 'Fecha aprox.', 'Resultado', 'Qué pasó', 'Fecha del parto o del aborto', 'Días contra lo esperado', 'Días de atraso', 'Servicio', 'Método', 'Trabajo', 'Toro', 'Raza esperada', 'Diagnóstico de preñez'];
  const A: CeldaX[][] = [[...TITULOS_ID, ...titulos]];
  for (const p of o.vacas) {
    A.push([...identificacion(p.a), fecha(p.esperado), p.aprox ? 'Sí' : '', TEXTO_RESULTADO[p.resultado], p.detalle, fecha(p.fechaResultado), p.diferencia ?? '', p.atraso ?? '', fecha(p.servicio), p.metodo, p.programa, p.toro ? o.toro(p.toro) : '', p.raza, fecha(p.diagnostico)]);
  }
  const vacas: HojaX = { nombre: 'Vacas', filas: A, anchos: [18, 16, 10, 8, 14, 12, 18, 12, 12, 10, 26, 60, 14, 12, 10, 12, 8, 22, 24, 16, 14], encabezado: 0, congelarCols: 1, cebra: true, apaisada: true };
  return libroConEstilo([resumen, vacas], 'Cumplimiento de partos');
}
