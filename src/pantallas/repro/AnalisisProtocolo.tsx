// REPRODUCCIÓN › un protocolo IATF o FIV (v0.9.15, pedido del 27/10/2026): solo las vacas que se trabajaron, con todo lo
// registrado en la manga y en el Excel (calificación y su nota, peso y condición del Día 0, toro asignado, cada día
// trabajado, observaciones, servicio y diagnóstico) y la preñez según cada condición, para ver qué pudo influir.
import { createContext, useContext, useMemo, useState } from 'react';
import type { FilaAnalisis, FilaPrenez } from '../../../packages/reglas/src/analisisProtocolo.ts';
import { RANGOS_CC, RANGOS_PESO, RANGOS_POSPARTO, diasPosparto, partosEstimados, filasAnalisis, hallazgos, prenezPor, rangoCC, rangoPeso, rangoPosparto } from '../../../packages/reglas/src/analisisProtocolo.ts';
import { nacimientosPorMadre } from '../../datos/candidatas.ts';
import { etiquetaEtapa, ordenarDias } from '../../../packages/reglas/src/protocolo.ts';
import type { DiaPlan } from '../../../packages/reglas/src/tipoTrabajo.ts';
import { indiceFamilia, terneroAlPie } from '../../../packages/reglas/src/familia.ts';
import { fmt } from '../../../packages/reglas/src/texto.ts';
import { excelLista, nombreArchivo } from '../../datos/exportarSanidad.ts';
import { conBaja } from '../../datos/identidad.ts';
import type { Animal, EventoRepro, EventoTrabajo } from '../../datos/tipos.ts';
import { num } from '../../util.ts';
import TablaDatos from '../../componentes/TablaDatos.tsx';
import { ChipAnimal, textoAnimal } from '../Identidad.tsx';
import { BotonExcel } from '../sanidad/comun.tsx';
import { aProt } from '../jornada/Protocolo.tsx';
import { BotonCorregirAcasalamientos, CorregirTransferencias, CorregirUnaTransferencia, transferenciaDe } from './CorregirAcasalamientos.tsx';

/** Lo de PESAJES y la manga (pesos, CC, calificaciones con su nota), para REPRODUCCIÓN. */
export const TrabajosRepro = createContext<EventoTrabajo[]>([]);
/** Toda la hoja de vida reproductiva (para estimar el último parto de las vacas cuyo ternero no está en el inventario). */
export const EventosReproTodos = createContext<EventoRepro[]>([]);

type Fila = FilaAnalisis & { a: Animal | undefined; alPie: string; posparto: number | null; pospartoAprox: boolean; rangoPos: string };

export function AnalisisProtocolo({ programa, dias, eventos, porId, hoy }: { programa: string; dias: DiaPlan[]; eventos: EventoRepro[]; porId: Map<string, Animal>; hoy: string }) {
  const trabajos = useContext(TrabajosRepro);
  const familia = useMemo(() => indiceFamilia([...porId.values()]), [porId]);
  const nacidos = useMemo(() => nacimientosPorMadre([...porId.values()], []), [porId]);
  const todos = useContext(EventosReproTodos);
  const filas = useMemo((): Fila[] => {
    const ids = new Set(eventos.map((e) => e.animalId));
    const tr = trabajos.filter((t) => ids.has(t.animalId)).map((t) => ({ animal: t.animalId, tipo: t.tipo, valor: t.valor, texto: t.texto, nota: t.nota, fecha: t.fecha }));
    return filasAnalisis(programa, dias, eventos.map(aProt), tr).map((f) => {
      const a = porId.get(f.animal);
      const real = diasPosparto(f.dia0, nacidos.get(f.animal) ?? []);
      const est = diasPosparto(f.dia0, partosEstimados(todos.filter((e) => e.animalId === f.animal)));
      // el parto más reciente manda; si es el estimado (ternero que no está en el inventario), queda «aprox.»
      const pospartoAprox = est !== null && (real === null || est < real - 20);
      const posparto = pospartoAprox ? est : real;
      return { ...f, a, alPie: a && a.sexo === 'Hembra' ? (terneroAlPie(a, familia, porId) ? 'Con ternero al pie' : 'Sin ternero al pie') : '', posparto, rangoPos: rangoPosparto(posparto, a?.categoria === 'Nulípara'), pospartoAprox };
    });
  }, [programa, dias, eventos, trabajos, porId, familia, nacidos, todos]);
  const rotTec = filas.some((f) => f.servicio?.tipo === 'transferencia') ? 'Quién transfirió' : 'Inseminador';
  const hayTe = filas.some((f) => f.servicio?.tipo === 'transferencia');
  // 27/11/2026: corregir la donante y el toro de una transferencia de la manga desde la lista (✎)
  const corr = useContext(CorregirTransferencias);
  const [editando, setEditando] = useState<Fila | null>(null);
  const editable = (f: Fila) => !!corr && f.servicio?.tipo === 'transferencia' && !!transferenciaDe(corr.datos, programa, f.animal, f.servicio.fecha);
  const lapiz = (f: Fila) => (editable(f) ? <button type="button" className="lapiz-celda" title="Corregir la donante y el toro de esta transferencia" aria-label="Corregir la transferencia" onClick={() => setEditando(f)}>✎</button> : null);
  const editX = editando && corr ? transferenciaDe(corr.datos, programa, editando.animal, editando.servicio?.fecha ?? null) : undefined;
  // las que tienen baja quedan en la lista (en rojo) pero no cuentan en la preñez
  const vivas = useMemo(() => filas.filter((f) => !conBaja(f.a)), [filas]);
  const etapas = useMemo(() => [...new Set(ordenarDias(dias.filter((d) => d.prot)).map((d) => etiquetaEtapa(d.prot!)))], [dias]);
  const tablas = useMemo(() => {
    const t: { titulo: string; filas: FilaPrenez[] }[] = [];
    if (new Set(vivas.map((f) => f.grupo)).size > 1) t.push({ titulo: 'Grupo', filas: prenezPor(vivas, (f) => f.grupo) });
    t.push({ titulo: 'Calificación del Día 0', filas: prenezPor(vivas, (f) => f.calif, ['Buena', 'Regular']) });
    t.push({ titulo: 'Condición corporal (Día 0)', filas: prenezPor(vivas, (f) => rangoCC(f.cc), RANGOS_CC) });
    t.push({ titulo: 'Peso (Día 0)', filas: prenezPor(vivas, (f) => rangoPeso(f.peso), RANGOS_PESO) });
    t.push({ titulo: 'Toro del servicio', filas: prenezPor(vivas.filter((f) => f.servicio), (f) => f.servicio!.toro) });
    if (vivas.some((f) => f.servicio?.semen)) t.push({ titulo: 'Tipo de semen', filas: prenezPor(vivas.filter((f) => f.servicio && f.servicio.tipo !== 'transferencia'), (f) => f.servicio!.semen || 'Sin anotar') });
    if (vivas.some((f) => f.servicio?.tecnico)) t.push({ titulo: rotTec, filas: prenezPor(vivas.filter((f) => f.servicio), (f) => f.servicio!.tecnico || 'Sin anotar') });
    t.push({ titulo: 'Días posparto al Día 0', filas: prenezPor(vivas, (f) => f.rangoPos, RANGOS_POSPARTO) });
    t.push({ titulo: 'Categoría', filas: prenezPor(vivas, (f) => f.a?.categoria ?? '') });
    t.push({ titulo: 'Raza', filas: prenezPor(vivas, (f) => f.a?.raza ?? '') });
    if (vivas.some((f) => f.alPie)) t.push({ titulo: 'Ternero al pie', filas: prenezPor(vivas, (f) => f.alPie) });
    t.push({ titulo: 'Asistencia a los días del protocolo', filas: prenezPor(vivas, (f) => (f.faltoA.length ? `No se trabajó el ${f.faltoA.join(', ')}` : 'Se trabajó todos los días')) });
    t.push({ titulo: 'Observaciones', filas: prenezPor(vivas, (f) => (f.observaciones.length ? 'Con observación' : 'Sin observación')) });
    return t;
  }, [vivas, rotTec]);
  const notas = useMemo(() => hallazgos(tablas), [tablas]);
  if (!filas.length) return null;
  const servidas = vivas.filter((f) => f.servicio).length;
  const diag = vivas.filter((f) => f.diagnostico);
  const pren = diag.filter((f) => f.diagnostico === 'Preñada').length;
  const pctTxt = (x: FilaPrenez) => (x.pct === null ? '—' : `${num(x.pct, 1)} %`);
  return (
    <div className="analisis-protocolo">
      <div className="fila" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
        <h3 className="titulo-seccion" style={{ margin: 0 }}>Vacas trabajadas: todo lo registrado ({num(vivas.length)}{filas.length > vivas.length ? `, sin contar ${num(filas.length - vivas.length)} con baja` : ''})</h3>
        <div className="fila" style={{ gap: 8, flexWrap: 'wrap' }}>
        {corr && hayTe && <BotonCorregirAcasalamientos datos={corr.datos} programa={programa} recargar={corr.recargar} />}
        <BotonExcel texto="Descargar Excel del análisis" armar={() => ({
          nombre: nombreArchivo(`Análisis ${programa}`, hoy),
          datos: excelLista([
            {
              nombre: 'Vacas trabajadas',
              titulos: ['Grupo', 'Día 0', 'Calificación', 'Nota de la calificación', 'Peso Día 0 (kg)', 'CC Día 0', 'Días posparto al Día 0', 'Toro asignado', ...etapas.map((e) => `Trabajada: ${e}`), 'No se trabajó', 'Observaciones', 'Servicio', 'Fecha del servicio', ...(hayTe ? ['Donante'] : []), 'Toro del servicio', 'Tipo de semen', rotTec, 'Diagnóstico', 'Ternero al pie'],
              filas: filas.map((f) => ({
                a: f.a,
                resto: [f.grupo, { fecha: f.dia0 }, f.calif, f.notaCalif, f.peso ?? '', f.cc ?? '', f.posparto === null ? f.rangoPos : `${f.posparto}${f.pospartoAprox ? ' (aprox.)' : ''}`, f.toroAsignado, ...etapas.map((e) => (Object.entries(f.dias).some(([k, v]) => k.startsWith(e + '|') && v) ? 'Sí' : '')), f.faltoA.join(', '), f.observaciones.join(' · '), f.servicio ? (f.servicio.tipo === 'transferencia' ? 'Transferencia' : 'Inseminación') : '', { fecha: f.servicio?.fecha ?? null }, ...(hayTe ? [f.servicio?.donante ?? ''] : []), f.servicio?.toro ?? '', f.servicio?.semen ?? '', f.servicio?.tecnico ?? '', f.diagnostico || (f.servicio ? 'Sin diagnóstico' : ''), f.alPie],
              })),
            },
            ...tablas.map((t) => ({ nombre: `Preñez por ${t.titulo}`.slice(0, 31), titulos: [t.titulo, 'Vacas', 'Servidas', 'Preñadas', 'Vacías', 'Sin diagnóstico', '% preñez'], filas: t.filas.map((x) => ({ a: undefined, resto: [x.valor, x.vacas, x.servidas, x.prenadas, x.vacias, x.sinDiagnostico, x.pct ?? ''] })) })),
          ]),
        })} />
        </div>
      </div>
      {editX && corr && <CorregirUnaTransferencia datos={corr.datos} programa={programa} x={editX} recargar={corr.recargar} cerrar={() => setEditando(null)} />}
      <span className="muted" style={{ fontSize: 14 }}>
        Solo las que entraron al protocolo (trabajadas en su Día 0): las que solo vinieron, las refugadas y las descartadas no están.
        {' '}Servidas {num(servidas)} · Diagnosticadas {num(diag.length)} · Preñadas {num(pren)}{diag.length ? ` (${num((pren * 100) / diag.length, 1)} %)` : ''}.
      </span>
      <TablaDatos<Fila>
        filas={filas} clave={(f) => f.animal} alto="min(60vh, 560px)" animal={(f) => f.a}
        columnas={[
          { titulo: 'Animal', valor: (f) => (f.a ? textoAnimal(f.a) : f.animal), celda: (f) => (f.a ? <ChipAnimal a={f.a} /> : '—') },
          ...(new Set(filas.map((f) => f.grupo)).size > 1 ? [{ titulo: 'Grupo', valor: (f: Fila) => f.grupo }] : []),
          { titulo: 'Calificación', valor: (f) => f.calif },
          { titulo: 'Nota de la calificación', valor: (f) => f.notaCalif },
          { titulo: 'Peso Día 0', num: true, valor: (f) => f.peso, celda: (f) => (f.peso === null ? '—' : `${num(f.peso, 0)} kg`) },
          { titulo: 'CC Día 0', num: true, valor: (f) => f.cc, celda: (f) => (f.cc === null ? '—' : num(f.cc, 1)) },
          { titulo: 'Días posparto', num: true, valor: (f) => f.posparto, celda: (f) => (f.posparto === null ? <span className="suave">{f.rangoPos}</span> : <>{num(f.posparto)}{f.pospartoAprox && <span className="suave" title="El ternero no está en el inventario: el parto se estima por el servicio que la preñó (+ 290 días)."> aprox.</span>}</>) },
          { titulo: 'Toro asignado', valor: (f) => f.toroAsignado },
          ...etapas.map((e) => ({
            titulo: e,
            valor: (f: Fila) => (Object.entries(f.dias).some(([k, v]) => k.startsWith(e + '|') && v) ? '✓' : ''),
            clase: (f: Fila) => (Object.entries(f.dias).some(([k, v]) => k.startsWith(e + '|') && v) ? 'resultado ok' : ''),
          })),
          { titulo: 'Observaciones', valor: (f) => f.observaciones.join(' · ') },
          { titulo: 'Servicio', valor: (f) => f.servicio?.fecha ?? '', celda: (f) => (f.servicio ? `${fmt(f.servicio.fecha)}` : '—') },
          ...(hayTe ? [{ titulo: 'Donante', valor: (f: Fila) => f.servicio?.donante ?? '', celda: (f: Fila) => (f.servicio?.tipo === 'transferencia' ? <span className="celda-con-lapiz">{f.servicio.donante || <span className="ambar-txt">Sin donante</span>}{lapiz(f)}</span> : '—') }] : []),
          { titulo: 'Toro del servicio', valor: (f) => f.servicio?.toro ?? '', celda: (f) => (f.servicio ? <span className="celda-con-lapiz">{f.servicio.toro || <span className="ambar-txt">Sin toro</span>}{lapiz(f)}</span> : '—') },
          { titulo: 'Tipo de semen', valor: (f) => f.servicio?.semen ?? '' },
          { titulo: rotTec, valor: (f) => f.servicio?.tecnico ?? '' },
          { titulo: 'Diagnóstico', valor: (f) => f.diagnostico || (f.servicio ? 'Sin diagnóstico' : ''), clase: (f) => 'resultado ' + (f.diagnostico === 'Preñada' ? 'ok' : f.diagnostico === 'Vacía' ? 'mal' : '') },
          ...(filas.some((f) => f.alPie) ? [{ titulo: 'Ternero al pie', valor: (f: Fila) => f.alPie.replace(' ternero al pie', '') }] : []),
        ]}
      />
      <h3 className="titulo-seccion">Preñez según cada condición</h3>
      {notas.length > 0
        ? <div className="aviso info hallazgos"><strong>Lo que se destaca</strong><ul>{notas.map((n) => <li key={n}>{n}</li>)}</ul><span className="suave">Con pocas vacas por grupo una diferencia puede ser casualidad; sirve para mirar con más atención, no como conclusión.</span></div>
        : <span className="suave">{diag.length ? 'Todavía no hay diferencias grandes (15 puntos o más, con al menos 5 diagnosticadas en cada lado).' : 'Cuando estén los diagnósticos de preñez, aquí se ve qué condición preñó más y cuál menos.'}</span>}
      <div className="tablas-prenez">
        {tablas.map((t) => (
          <div key={t.titulo} className="panel">
            <span className="etiqueta-seccion">{t.titulo}</span>
            <table className="tabla comparar">
              <thead><tr><th>{t.titulo}</th><th>Vacas</th><th>Servidas</th><th>Preñadas</th><th>Vacías</th><th>% preñez</th></tr></thead>
              <tbody>
                {t.filas.map((x) => <tr key={x.valor}><td>{x.valor}</td><td className="num">{num(x.vacas)}</td><td className="num">{num(x.servidas)}</td><td className="num">{num(x.prenadas)}</td><td className="num">{num(x.vacias)}</td><td className="num"><strong>{pctTxt(x)}</strong></td></tr>)}
              </tbody>
            </table>
          </div>
        ))}
      </div>
    </div>
  );
}
