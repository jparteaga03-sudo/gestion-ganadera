// Excel de PARA VENTA (v0.9.31): para pasarle al jefe. Hoja «Resumen» (cuántos hay en cada grupo, descartes por
// estado y por motivo, refugadas por motivo y por protocolo) y una hoja por grupo, con el escritor con estilos.
import { fmt, frases } from '../../packages/reglas/src/texto.ts';
import type { Refugada } from '../../packages/reglas/src/venta.ts';
import { TEXTO_ESTADO } from '../../packages/reglas/src/venta.ts';
import { TITULOS_ID, fecha, identificacion } from './exportar.ts';
import type { Celda } from './exportar.ts';
import type { Animal } from './tipos.ts';
import type { Venta } from './ventaLista.ts';
import { listaCompleta } from './ventaLista.ts';
import type { CeldaX, Estilo, HojaX } from './xlsxEstilo.ts';
import { libroConEstilo } from './xlsxEstilo.ts';

const CABANA = 'Cabaña El Reino';
const ent = (n: number): CeldaX => ({ t: 'n', v: n, z: '#,##0' });
const contar = (l: string[]) => [...l.reduce((m, k) => m.set(k || 'Sin dato', (m.get(k || 'Sin dato') ?? 0) + 1), new Map<string, number>())].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
/** Las automáticas se agrupan sin sus fechas («3 servicios seguidos sin ternero»). */
const motivoCorto = (m: string) => frases(m.replace(/\s*\([^)]*\)/g, '').trim() || 'Sin motivo');

type Pesos = Map<string, { ultPeso: number | null; fechaPeso: string | null }>;

/** Cada hoja: identificación (con la raza), el último peso con su fecha (pedido del 10/11/2026) y sus columnas. */
function tablaCon(pesos: Pesos) {
  return (nombre: string, titulos: string[], filas: { a: Animal | undefined; resto: Celda[] }[], anchos: number[] = []): HojaX => {
    const A: CeldaX[][] = [[...TITULOS_ID, 'Último peso (kg)', 'Fecha del peso', ...titulos]];
    for (const f of filas) {
      const p = f.a ? pesos.get(f.a.id) : undefined;
      A.push([...identificacion(f.a), p?.ultPeso ?? '', fecha(p?.fechaPeso ?? null), ...f.resto]);
    }
    return { nombre, filas: A, anchos: [18, 16, 10, 8, 14, 12, 18, 12, 12, 12, ...titulos.map((t, i) => anchos[i] ?? Math.max(14, Math.min(40, t.length + 4)))], encabezado: 0, congelarCols: 1, cebra: true, apaisada: true };
  };
}

export function excelParaVenta(v: Venta, refugadas: Refugada[], desde: string, porId: Map<string, Animal>, pesos: Pesos, hoy: string): Uint8Array {
  const tabla = tablaCon(pesos);
  const R: CeldaX[][] = [];
  const E: (Estilo | undefined)[] = [];
  const fila = (f: CeldaX[], e?: Estilo) => { R.push(f); E.push(e); };
  const est = (k: 'venta' | 'protocolo' | 'prenada') => v.descartes.filter((c) => c.estado === k);
  fila([`${CABANA} · Animales para venta`], 'titulo');
  fila([`Generado el ${fmt(hoy)} con Gestión Ganadera`], 'subtitulo');
  fila([]);
  fila(['Lo principal'], 'seccion');
  fila(['Grupo', 'Animales', 'Nota'], 'encabezado');
  fila(['Lista para venta (sin repetir)', ent(v.lista.length), 'Torillos + positivas a brucelosis + descartes listos para venta'], 'clave');
  fila(['Torillos', ent(v.torillos.length), 'Todos los torillos activos']);
  fila(['Positivas a brucelosis', ent(v.positivas.length), `${v.positivas.filter((p) => !p.aislada).length} fuera del lote aislado · ${v.positivas.filter((p) => p.prenada).length} preñadas (igual salen)`]);
  fila(['Descartes listos para venta', ent(est('venta').length), 'Vacías o sin protocolo en curso']);
  fila(['Descartes en protocolo', ent(est('protocolo').length), 'Última oportunidad: esperan su diagnóstico (no se venden todavía)']);
  fila(['Descartes preñadas', ent(est('prenada').length), 'No se venden; si el motivo es reproductivo, salen del descarte al parir un ternero vivo']);
  fila([`Refugadas desde el ${fmt(desde)}`, ent(refugadas.length), 'Posibles descartes (sin las refugadas por preñez ni las que hoy están preñadas)']);
  fila([]);
  fila(['Descartes por motivo'], 'seccion');
  fila(['Motivo', 'Listas para venta', 'En protocolo', 'Preñadas', 'Total'], 'encabezado');
  const motivos = contar(v.descartes.map((c) => motivoCorto(c.motivo)));
  for (const [k, n] of motivos) {
    const de = (e: string) => v.descartes.filter((c) => c.estado === e && motivoCorto(c.motivo) === k).length;
    fila([k, ent(de('venta')), ent(de('protocolo')), ent(de('prenada')), ent(n)]);
  }
  fila(['Total', ent(est('venta').length), ent(est('protocolo').length), ent(est('prenada').length), ent(v.descartes.length)], 'total');
  fila([]);
  if (refugadas.length) {
    fila([`Refugadas desde el ${fmt(desde)}, por motivo`], 'seccion');
    fila(['Motivo', 'IATF', 'FIV', 'Sin especificar', 'Total'], 'encabezado');
    for (const [k, n] of contar(refugadas.map((r) => frases(r.motivo || 'Sin motivo')))) {
      const de = (t: string) => refugadas.filter((r) => r.tipo === t && frases(r.motivo || 'Sin motivo') === k).length;
      fila([k, ent(de('IATF')), ent(de('FIV')), ent(de('Otro')), ent(n)]);
    }
    fila(['Total', ent(refugadas.filter((r) => r.tipo === 'IATF').length), ent(refugadas.filter((r) => r.tipo === 'FIV').length), ent(refugadas.filter((r) => r.tipo === 'Otro').length), ent(refugadas.length)], 'total');
    fila([]);
  }
  fila(['Reglas: un descarte que entró a un protocolo no se vende hasta su diagnóstico (vacía = vuelve a la venta; preñada = no se vende). Solo sale del descarte al parir un ternero vivo y si su motivo era reproductivo.'], 'nota');
  const resumen: HojaX = { nombre: 'Resumen', filas: R, estilos: E, anchos: [44, 16, 14, 12, 12], unaPaginaDeAncho: true };

  const hojas: HojaX[] = [resumen];
  hojas.push(tabla('Lista para venta', ['Grupo', 'Motivo'], v.lista.map((f) => ({ a: f.a, resto: [f.grupos.join(' · '), frases(f.motivo)] })), [28, 50]));
  // todo junto: cada animal una vez, con todos sus grupos y motivos (también en protocolo, preñadas y refugadas)
  const todo = listaCompleta(v, refugadas, porId, { protocolo: true, prenada: true, refugadas: true });
  hojas.push(tabla('Todo junto', ['Se vende hoy', 'Grupo', 'Motivo'], todo.map((f) => ({ a: f.a, resto: [f.paraVenta ? 'Sí' : 'Todavía no', f.grupos.join(' · '), frases(f.motivo)] })), [12, 34, 60]));
  hojas.push(tabla('Descartes', ['Situación', 'Marcada el', 'Trabajo', 'Origen', 'Motivo', 'Motivo reproductivo', 'Qué pasó después', 'Protocolo', 'Parto esperado', 'Revisar'],
    v.descartes.map((c) => ({ a: porId.get(c.animalId), resto: [TEXTO_ESTADO[c.estado], fecha(c.fecha), c.automatica && c.trabajo === 'Regla automática' ? '' : c.trabajo, c.automatica ? 'Regla automática' : 'Manual', c.motivo, c.reproductivo ? 'Sí' : 'No', c.detalle, c.programa, fecha(c.partoEsperado), c.aviso ?? ''] })),
    [34, 12, 22, 16, 44, 12, 50, 18, 14, 30]));
  hojas.push(tabla('Torillos', [], v.torillos.map((a) => ({ a, resto: [] }))));
  hojas.push(tabla('Brucelosis positivas', ['Resultado del', 'Días desde el resultado', 'En el lote aislado', 'En ordeño', 'Preñada', 'Parto esperado'],
    v.positivas.map((p) => ({ a: p.a, resto: [fecha(p.fecha), p.dias ?? '', p.aislada ? 'Sí' : 'No', p.ordeno ? 'Sí' : 'No', p.prenada ? 'Sí' : 'No', fecha(p.partoEsperado)] }))));
  hojas.push(tabla(`Refugadas`, ['Fecha', 'Protocolo', 'IATF o FIV', 'Etapa', 'Motivo', 'Después', 'También en descartes'],
    refugadas.map((r) => {
      const d = v.descartes.find((c) => c.animalId === r.animalId);
      return { a: porId.get(r.animalId), resto: [fecha(r.fecha), r.programa, r.tipo === 'Otro' ? 'Sin especificar' : r.tipo, r.etapa, frases(r.motivo || 'Sin motivo'), r.despues, d ? TEXTO_ESTADO[d.estado] : ''] };
    }), [12, 20, 10, 14, 30, 34, 26]));
  if (v.liberadas.length) {
    hojas.push(tabla('Salieron del descarte', ['Marcada el', 'Motivo', 'Parió el'], v.liberadas.map((l) => ({ a: porId.get(l.animalId), resto: [fecha(l.fecha), l.motivo, fecha(l.parto.fecha)] })), [12, 44, 12]));
  }
  return libroConEstilo(hojas, 'Para venta');
}
