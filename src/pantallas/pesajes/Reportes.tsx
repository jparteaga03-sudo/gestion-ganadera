// REPORTES Y EXPORTACIONES de PESAJES (01/12/2026) y la revisión de los registros: qué hay guardado, qué es un peso
// válido, qué es de REPRODUCCIÓN o ASISTENCIAS (sigue guardado, no se borra nada), duplicados, inválidos y lo que hay
// que revisar. Se calcula cada vez con lo guardado: no cambia ningún dato.
import type { ReactNode } from 'react';
import { useMemo, useState } from 'react';
import { compararTrabajo, compararTropa, evolucionPromedio, historialDe } from '../../../packages/reglas/src/analisisPesos.ts';
import { TIPOS_FUERA_DE_PESAJES } from '../../../packages/reglas/src/pesajes.ts';
import { fmt, toDate } from '../../../packages/reglas/src/texto.ts';
import type { Datos } from '../../App.tsx';
import TablaDatos from '../../componentes/TablaDatos.tsx';
import { libroPesos } from '../../datos/libroPesos.ts';
import { num } from '../../util.ts';
import { ChipAnimal } from '../Identidad.tsx';
import { BotonExcel } from '../sanidad/comun.tsx';
import { FiltroPeriodo } from './AnalisisGrupal.tsx';
import type { BasePesos } from './base.ts';
import { kg } from './base.ts';
import { excelGrupo } from './ResultadoGrupo.tsx';

/** A dónde pertenece cada tipo de registro que antes se veía en PESAJES (nada se movió: es para entender qué hay). */
const DESTINO: Record<string, string> = {
  cc: 'REPRODUCCIÓN (condición corporal)', calificacion: 'REPRODUCCIÓN (calificación del Día 0)', servicio: 'REPRODUCCIÓN (servicios de la manga)',
  diagnostico: 'REPRODUCCIÓN (diagnósticos de la manga)', aspiracion: 'REPRODUCCIÓN (aspiraciones)', aborto: 'REPRODUCCIÓN (abortos)',
  asistencia: 'ASISTENCIAS (quién vino)', tropa: 'ASISTENCIAS (cambios de tropa de la manga)', trabajo: 'JORNADA (trabajos de solo marcar)',
};

/** Pesos iguales en dos trabajos distintos a 7 días o menos: puede ser el mismo pesaje anotado dos veces. */
export function pesosRepetidos(base: BasePesos) {
  const grupos = new Map<string, { de: string; a: string; fechaDe: string; fechaA: string; animales: string[] }>();
  for (const [animal, l] of base.hist) {
    for (let i = 1; i < l.length; i++) {
      const x = l[i - 1], y = l[i];
      if (x.valor === null || y.valor === null || Math.abs(x.valor - y.valor) >= 0.05) continue;
      const dias = Math.round((Date.parse(y.fecha) - Date.parse(x.fecha)) / 864e5);
      const tx = x.regs[0].trabajo, ty = y.regs[0].trabajo;
      if (dias > 7 || tx === ty) continue;
      const k = tx + '|' + ty;
      const g = grupos.get(k) ?? { de: tx, a: ty, fechaDe: x.fecha, fechaA: y.fecha, animales: [] };
      g.animales.push(animal);
      grupos.set(k, g);
    }
  }
  return [...grupos.values()].filter((g) => g.animales.length >= 3).sort((p, q) => q.animales.length - p.animales.length);
}

export function revisionRegistros(datos: Datos, base: BasePesos) {
  const deTrabajo = datos.trabajos.filter((e) => !TIPOS_FUERA_DE_PESAJES.has(e.tipo));
  const porTipo = new Map<string, number>();
  for (const e of deTrabajo) porTipo.set(e.tipo, (porTipo.get(e.tipo) ?? 0) + 1);
  const pesos = porTipo.get('peso') ?? 0;
  let duplicados = 0;
  const ambiguos: { animal: string; fecha: string; valores: string; trabajos: string }[] = [];
  for (const [a, l] of base.hist) for (const d of l) {
    if (d.ambiguo) ambiguos.push({ animal: a, fecha: d.fecha, valores: d.regs.map((r) => kg(r.valor)).join(' / '), trabajos: [...new Set(d.regs.map((r) => r.trabajo))].join(' · ') });
    else duplicados += d.regs.length - 1;
  }
  const destinos = new Map<string, number>();
  const sinClasificar: [string, number][] = [];
  for (const [t, n] of porTipo) {
    if (t === 'peso') continue;
    if (DESTINO[t]) destinos.set(DESTINO[t], (destinos.get(DESTINO[t]) ?? 0) + n);
    else sinClasificar.push([t, n]);
  }
  return { total: deTrabajo.length, pesos, validos: base.validos.length, invalidos: base.invalidos, duplicados, ambiguos, destinos: [...destinos.entries()].sort((a, b) => b[1] - a[1]), sinClasificar, repetidos: pesosRepetidos(base) };
}

export function Reportes({ datos, base, irHistorial }: { datos: Datos; base: BasePesos; irHistorial: () => void }) {
  const [trabajo, setTrabajo] = useState(base.trabajos.find((t) => t.pesados > 0)?.nombre ?? '');
  const [tropa, setTropa] = useState('');
  const [desdeTxt, setDesdeTxt] = useState('');
  const [hastaTxt, setHastaTxt] = useState('');
  const desde = desdeTxt.trim() ? toDate(desdeTxt.trim()) : null;
  const hasta = hastaTxt.trim() ? toDate(hastaTxt.trim()) : null;
  const tropas = useMemo(() => [...new Set(base.validos.map((r) => base.tropaDe(r.animal, r.fecha) || 'Sin tropa'))].sort(), [base]);
  const tropaSel = tropa || tropas[0] || '';
  const rev = useMemo(() => revisionRegistros(datos, base), [datos.trabajos, base]);
  const hoy = datos.hoy;

  const historialCompleto = () => {
    const filas: { a: ReturnType<BasePesos['porId']['get']>; resto: (string | number | null | { fecha: string | null })[] }[] = [];
    for (const id of base.hist.keys()) for (const f of historialDe(base.hist, id)) filas.push({ a: base.porId.get(id), resto: [{ fecha: f.fecha }, f.trabajo, base.tropaDe(id, f.fecha), f.valor ?? f.regs.map((r) => r.valor).join(' / '), f.dif, f.dias, f.gdp, base.activo(id) ? '' : 'Con baja'] });
    filas.sort((x, y) => String((x.resto[0] as { fecha: string }).fecha).localeCompare(String((y.resto[0] as { fecha: string }).fecha)));
    return libroPesos([{ nombre: 'Pesos', titulos: ['Fecha', 'Trabajo', 'Tropa ese día', 'Peso (kg)', 'Diferencia (kg)', 'Días', 'Ganancia diaria (kg/día)', 'Baja'], filas }], hoy);
  };
  const evolucion = () => {
    const ev = evolucionPromedio(base.validos, base.hist, (r) => base.activo(r.animal));
    return libroPesos([
      { nombre: 'Hato', titulos: ['Fecha', 'Trabajo', 'Animales', 'Peso promedio (kg)'], tabla: ev.map((p) => [{ fecha: p.fecha }, p.trabajo, p.n, p.promedio]) },
      ...tropas.slice(0, 40).map((t) => ({ nombre: t.slice(0, 31), titulos: ['Fecha', 'Trabajo', 'Animales', 'Peso promedio (kg)'], tabla: evolucionPromedio(base.validos, base.hist, (r) => base.activo(r.animal) && (base.tropaDe(r.animal, r.fecha) || 'Sin tropa') === t).map((p) => [{ fecha: p.fecha }, p.trabajo, p.n, p.promedio]) })),
    ], hoy);
  };
  const revision = () => libroPesos([
    { nombre: 'Resumen', titulo: 'Revisión de los registros de PESAJES', resumen: [
      ['Registros que antes mostraba PESAJES', rev.total], ['Pesos', rev.pesos], ['Pesos válidos', rev.validos],
      ...rev.destinos.map(([d, n]): [string, number] => [`Van a ${d}`, n]),
      ['Pesos repetidos iguales el mismo día', rev.duplicados], ['Pesos inválidos', rev.invalidos.length], ['Para revisar: dos pesos distintos el mismo día', rev.ambiguos.length],
      ['Posible pesaje anotado dos veces (mismo peso, ≤ 7 días)', rev.repetidos.reduce((x, g) => x + g.animales.length, 0)],
      ['Registros que no se pudieron clasificar', rev.sinClasificar.reduce((x, [, n]) => x + n, 0)],
    ] },
    { nombre: 'Inválidos', titulos: ['Fecha', 'Trabajo', 'Peso', 'Motivo'], filas: rev.invalidos.map((x) => ({ a: base.porId.get(x.reg.animal), resto: [{ fecha: x.reg.fecha }, x.reg.trabajo, x.reg.valor, x.motivo] })) },
    { nombre: 'Para revisar', titulos: ['Fecha', 'Pesos', 'Trabajos'], filas: rev.ambiguos.map((x) => ({ a: base.porId.get(x.animal), resto: [{ fecha: x.fecha }, x.valores, x.trabajos] })) },
    { nombre: 'Posibles repetidos', titulos: ['Trabajo anterior', 'Fecha', 'Trabajo siguiente', 'Fecha', 'Peso (kg)'], filas: rev.repetidos.flatMap((g) => g.animales.map((id) => ({ a: base.porId.get(id), resto: [g.de, { fecha: g.fechaDe }, g.a, { fecha: g.fechaA }, (base.hist.get(id) ?? []).find((d) => d.fecha === g.fechaA)?.valor ?? null] }))) },
  ], hoy);

  const t = base.trabajos.find((x) => x.nombre === trabajo);
  const item = (titulo: string, ayuda: string, boton: ReactNode, extra?: ReactNode) => (
    <div className="reporte-item">
      <div><strong>{titulo}</strong><div className="suave">{ayuda}</div>{extra}</div>
      <div>{boton}</div>
    </div>
  );
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div className="tarjeta" style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
        <h3 style={{ margin: '0 0 6px' }}>Descargar en Excel</h3>
        {item('Historial completo de pesajes', `Los ${num(base.validos.length)} pesos válidos de todos los animales, en orden de fecha, con la tropa de ese día, la diferencia y la ganancia diaria.`,
          <BotonExcel armar={() => ({ nombre: `Historial de pesajes - ${fmt(hoy).replace(/\//g, '-')}.xlsx`, datos: historialCompleto() })} />)}
        {item('Un trabajo de pesaje', 'Resumen, cada animal con su peso anterior y el ranking completo de ganancia diaria.',
          t ? <BotonExcel armar={() => ({ nombre: `Pesaje - ${t.nombre.replace(/[\\/:*?"<>|]/g, '-')}.xlsx`, datos: excelGrupo(`${t.nombre} · ${fmt(t.fecha)}`, compararTrabajo(base.validos, base.hist, t.nombre), base, hoy) })} /> : null,
          <select value={trabajo} onChange={(e) => setTrabajo(e.currentTarget.value)} style={{ marginTop: 4, maxWidth: 520 }}>{base.trabajos.filter((x) => x.pesados > 0).map((x) => <option key={x.nombre} value={x.nombre}>{fmt(x.fecha)} · {x.nombre}</option>)}</select>)}
        {item('Resultados de una tropa (análisis comparativo y ranking)', 'Los animales que estaban en la tropa cuando se pesaron, en el período: promedios comparables, ganancia diaria y ranking.',
          <BotonExcel armar={() => ({ nombre: `Tropa ${tropaSel.replace(/[\\/:*?"<>|]/g, '-')} - pesos.xlsx`, datos: excelGrupo(`Tropa ${tropaSel}${desde || hasta ? ` · ${desde ? fmt(desde) : 'inicio'} al ${hasta ? fmt(hasta) : 'hoy'}` : ''}`, compararTropa(base.validos, base.hist, tropaSel, (a, f) => base.tropaDe(a, f) || 'Sin tropa', desde, hasta), base, hoy) })} />,
          <div className="fila" style={{ gap: 8, flexWrap: 'wrap', marginTop: 4, alignItems: 'flex-end' }}>
            <label className="campo-selector fila-corta"><span>Tropa</span><select value={tropaSel} onChange={(e) => setTropa(e.currentTarget.value)}>{tropas.map((x) => <option key={x}>{x}</option>)}</select></label>
            <FiltroPeriodo desdeTxt={desdeTxt} hastaTxt={hastaTxt} setDesde={setDesdeTxt} setHasta={setHastaTxt} hoy={hoy} />
          </div>)}
        {item('Evolución del peso promedio', 'Peso promedio de cada trabajo con cuántos animales: una hoja del hato y una por tropa (la de cada animal ese día).',
          <BotonExcel armar={() => ({ nombre: `Evolución del peso promedio - ${fmt(hoy).replace(/\//g, '-')}.xlsx`, datos: evolucion() })} />)}
        {item('Historial de un animal', 'Se descarga desde HISTORIAL INDIVIDUAL, con el animal elegido.', <button className="boton chico" onClick={irHistorial}>Ir al historial individual</button>)}
      </div>

      <div className="tarjeta" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <div className="fila" style={{ justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <h3 style={{ margin: 0 }}>Revisión de los registros</h3>
          <BotonExcel texto="Descargar la revisión" armar={() => ({ nombre: `Revisión de los registros de pesajes - ${fmt(hoy).replace(/\//g, '-')}.xlsx`, datos: revision() })} />
        </div>
        <p className="suave" style={{ margin: 0 }}>PESAJES ahora cuenta solo los pesos. Nada se borró ni se movió: la condición corporal y la calificación del Día 0 siguen guardadas y se ven en REPRODUCCIÓN, y las asistencias en ASISTENCIAS.</p>
        <table className="tabla-mini">
          <tbody>
            <tr><td>Registros que antes mostraba PESAJES (pesos, CC, calificaciones, asistencias y otros datos de la manga)</td><td className="num">{num(rev.total)}</td></tr>
            <tr><td>Pesos</td><td className="num">{num(rev.pesos)}</td></tr>
            <tr><td><strong>Pesos válidos (los que usa PESAJES)</strong></td><td className="num"><strong>{num(rev.validos)}</strong></td></tr>
            {rev.destinos.map(([d, n]) => <tr key={d}><td>Van a {d}</td><td className="num">{num(n)}</td></tr>)}
            <tr><td>Pesos repetidos iguales el mismo día (cuentan una vez)</td><td className="num">{num(rev.duplicados)}</td></tr>
            <tr><td>Pesos inválidos (sin fecha o fuera de 20–1.300 kg; no se usan)</td><td className="num">{num(rev.invalidos.length)}</td></tr>
            <tr><td>Para revisar: dos pesos distintos el mismo día (no se comparan)</td><td className="num">{num(rev.ambiguos.length)}</td></tr>
            <tr><td>Posible pesaje anotado dos veces (el mismo peso exacto en dos trabajos a 7 días o menos)</td><td className="num">{num(rev.repetidos.reduce((x, g) => x + g.animales.length, 0))}</td></tr>
            <tr><td>Registros que no se pudieron clasificar (quedan guardados, pendientes de revisión)</td><td className="num">{num(rev.sinClasificar.reduce((x, [, n]) => x + n, 0))}{rev.sinClasificar.length ? ` (${rev.sinClasificar.map(([t]) => t).join(', ')})` : ''}</td></tr>
          </tbody>
        </table>
        {rev.repetidos.map((g) => (
          <div key={g.de + g.a} className="aviso atencion">
            <span><strong>{num(g.animales.length)} animales tienen exactamente el mismo peso en «{g.de}» ({fmt(g.fechaDe)}) y en «{g.a}» ({fmt(g.fechaA)}).</strong> Puede ser el mismo pesaje anotado dos veces: así su ganancia sale 0 y baja el promedio. Revísalo; la app no borra nada sola.</span>
          </div>
        ))}
        {rev.ambiguos.length > 0 && (
          <TablaDatos sinCuenta alto="300px" filas={rev.ambiguos} clave={(x) => x.animal + x.fecha} columnas={[
            { titulo: 'Animal', valor: (x) => x.animal, celda: (x) => { const a = base.porId.get(x.animal); return a ? <ChipAnimal a={a} /> : x.animal; } },
            { titulo: 'Fecha', valor: (x) => x.fecha }, { titulo: 'Pesos', valor: (x) => x.valores }, { titulo: 'Trabajos', valor: (x) => x.trabajos },
          ]} />
        )}
        {rev.invalidos.length > 0 && (
          <TablaDatos sinCuenta alto="300px" filas={rev.invalidos} clave={(x) => x.reg.id} columnas={[
            { titulo: 'Animal', valor: (x) => x.reg.animal, celda: (x) => { const a = base.porId.get(x.reg.animal); return a ? <ChipAnimal a={a} /> : x.reg.animal || '—'; } },
            { titulo: 'Fecha', valor: (x) => x.reg.fecha ?? '' }, { titulo: 'Trabajo', valor: (x) => x.reg.trabajo }, { titulo: 'Peso', valor: (x) => x.reg.valor ?? '' }, { titulo: 'Motivo', valor: (x) => x.motivo },
          ]} />
        )}
      </div>
    </div>
  );
}
