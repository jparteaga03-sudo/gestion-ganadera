// CANDIDATAS A DESCARTE: los animales activos cuya última calificación es DESCARTE (en la manga, el Día 0 de un
// protocolo), con su motivo, la fecha y el trabajo. Se filtran como en Excel y se bajan a Excel. Las candidatas
// automáticas (infertilidad: 3 servicios seguidos sin ternero) llegan en una próxima versión.
import { useContext, useMemo } from 'react';
import { EditorAnimal } from './editorContexto.ts';
import { candidatasDe } from '../datos/candidatas.ts';
import { fmt } from '../../packages/reglas/src/texto.ts';
import type { Datos, Pantalla } from '../App.tsx';
import { excelLista, nombreArchivo } from '../datos/exportarSanidad.ts';
import { num, ordenarConteo } from '../util.ts';
import TablaDatos from '../componentes/TablaDatos.tsx';
import { ChipAnimal, conBaja, textoAnimal } from './Identidad.tsx';
import { BotonExcel } from './sanidad/comun.tsx';

interface Props {
  datos: Datos;
  ir: (p: Pantalla, alerta?: string) => void;
}

export default function Descartes({ datos, ir }: Props) {
  const editar = useContext(EditorAnimal);
  const porId = useMemo(() => new Map(datos.animales.map((a) => [a.id, a])), [datos.animales]);
  const lista = useMemo(() => candidatasDe(datos, (id) => { const a = porId.get(id); return !!a && !conBaja(a); }), [datos.trabajos, datos.eventos, datos.partos, datos.animales, porId]);
  // las automáticas se agrupan sin sus fechas («2 abortos», «3 servicios seguidos sin ternero»)
  const porMotivo = ordenarConteo(lista.reduce((m, c) => { const k = c.motivo.replace(/\s*\([^)]*\)/g, ''); m[k] = (m[k] ?? 0) + 1; return m; }, {} as Record<string, number>));
  const porTropa = ordenarConteo(lista.reduce((m, c) => { const k = porId.get(c.animalId)?.lote || 'Sin tropa'; m[k] = (m[k] ?? 0) + 1; return m; }, {} as Record<string, number>));

  return (
    <div className="pagina" style={{ gap: 12 }}>
      <div className="fila" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
          <h1 style={{ margin: 0 }}>Candidatas a descarte</h1>
          <span className="muted">Las calificadas o marcadas DESCARTE en la manga y las del Excel (resultado final DESCARTE), con su motivo. Siguen activas hasta que les des la baja.</span>
        </div>
        <div className="fila" style={{ gap: 8 }}>
          <BotonExcel texto="Descargar Excel" armar={() => ({
            nombre: nombreArchivo('Candidatas a descarte', datos.hoy),
            datos: excelLista([{ nombre: 'Candidatas', titulos: ['Desde', 'Trabajo', 'Motivo', 'Revisar'], filas: lista.map((c) => ({ a: porId.get(c.animalId), resto: [fmt(c.fecha), c.trabajo, c.motivo, c.aviso ?? ''] })) }]),
          })} />
          <button className="boton chico" onClick={() => ir('jornada')}>Ir a la jornada</button>
        </div>
      </div>
      <div className="rejilla">
        <div className="tarjeta dato"><span className="etiqueta">Candidatas</span><span className="valor" style={{ color: lista.length ? 'var(--rojo)' : undefined }}>{num(lista.length)}</span><span className="detalle">Activas, marcadas para descarte</span></div>
        {lista.some((c) => c.aviso) && <div className="tarjeta dato"><span className="etiqueta">Para revisar</span><span className="valor" style={{ color: 'var(--ambar)' }}>{num(lista.filter((c) => c.aviso).length)}</span><span className="detalle">Marcadas por no preñar, pero parieron hace poco</span></div>}
        <div className="tarjeta dato"><span className="etiqueta">Por motivo</span><span className="detalle" style={{ fontSize: 14 }}>{porMotivo.map(([k, n]) => `${k}: ${num(n)}`).join(' · ') || '—'}</span></div>
        <div className="tarjeta dato"><span className="etiqueta">Por tropa</span><span className="detalle" style={{ fontSize: 14 }}>{porTropa.map(([k, n]) => `${k}: ${num(n)}`).join(' · ') || '—'}</span></div>
      </div>
      <div className="panel">
        <TablaDatos filas={lista} clave={(c) => c.animalId} vacio="Ninguna candidata. Se agregan al calificar DESCARTE en la manga." columnas={[
          { titulo: 'Animal', valor: (c) => { const a = porId.get(c.animalId); return a ? textoAnimal(a) : ''; }, celda: (c) => { const a = porId.get(c.animalId); return a ? <ChipAnimal a={a} /> : '—'; } },
          { titulo: 'Tropa', valor: (c) => porId.get(c.animalId)?.lote ?? '' },
          { titulo: 'Categoría', valor: (c) => porId.get(c.animalId)?.categoria ?? '' },
          { titulo: 'Raza', valor: (c) => porId.get(c.animalId)?.raza ?? '' },
          { titulo: 'Desde', valor: (c) => c.fecha ?? '', celda: (c) => fmt(c.fecha) },
          { titulo: 'Trabajo', valor: (c) => c.trabajo },
          { titulo: 'Motivo', valor: (c) => c.motivo, clase: () => 'resultado mal' },
          { titulo: 'Revisar', valor: (c) => c.aviso ?? '', clase: (c) => (c.aviso ? 'resultado falta' : '') },
          { titulo: '', sinFiltro: true, valor: () => '', celda: (c) => (editar ? <button className="boton chico rojo" onClick={() => editar(c.animalId, 'baja')}>Confirmar descarte…</button> : null) },
        ]} />
        <span className="suave">Una candidata deja de serlo cuando confirmas el descarte (con su destino: matadero, consumo interno o venta en pie) o cuando una calificación posterior la vuelve a poner en servicio. También entran solas las que tienen 2 abortos o 3 servicios seguidos sin ternero. Si una marcada por no preñar parió hace poco, se avisa en «Revisar» (no se saca sola).</span>
      </div>
    </div>
  );
}
