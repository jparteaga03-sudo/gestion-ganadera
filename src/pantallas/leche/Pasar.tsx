// Pasar los controles de la hoja LECHERÍA de tu Excel: se elige el archivo, se ve qué entendió la app y se guarda.
import { useMemo, useState } from 'react';
import type { FilaEnlazada, PlanillaLeche } from '../../../packages/reglas/src/leche.ts';
import { enlazarLeche, eventosDeLeche, leerPlanillaLeche, razaDudosaLeche, resumirControles } from '../../../packages/reglas/src/leche.ts';
import { fmt } from '../../../packages/reglas/src/texto.ts';
import type { Datos } from '../../App.tsx';
import * as api from '../../datos/api.ts';
import { leerLibro } from '../../importar/leerExcel.ts';
import { num } from '../../util.ts';
import TablaDatos from '../../componentes/TablaDatos.tsx';
import { ChipAnimal, textoAnimal } from '../Identidad.tsx';
import { litrosTxt } from './comun.tsx';

/** Pasar los controles de la hoja LECHERÍA: se elige el Excel, se ve qué entendió la app y se guarda. */
export function PasarLeche({ datos, volver, guardar, quitados = new Set() }: { datos: Datos; volver?: () => void; guardar: (evs: ReturnType<typeof eventosDeLeche>) => Promise<void>; /** «animalId|fecha» quitados de un control: no se guardan. */ quitados?: Set<string> }) {
  const [p, setP] = useState<PlanillaLeche | null>(null);
  const [archivo, setArchivo] = useState('');
  const [error, setError] = useState('');
  const [guardando, setGuardando] = useState(false);
  const enlazadas: FilaEnlazada[] = useMemo(() => (p ? enlazarLeche(p.filas, datos.animales) : []), [p, datos.animales]);
  const evs = useMemo(() => (p ? eventosDeLeche(p, enlazadas) : []), [p, enlazadas]);
  const porId = useMemo(() => new Map(datos.animales.map((a) => [a.id, a])), [datos.animales]);
  const elegir = async (f: File | undefined) => {
    if (!f) return;
    setError('');
    setArchivo(f.name);
    try {
      const r = leerPlanillaLeche(leerLibro(await f.arrayBuffer()));
      if (!r) { setP(null); setError('Ese archivo no tiene una hoja LECHERÍA con columnas de chip y de pesaje.'); return; }
      setP(r);
    } catch (err) {
      setError('No se pudo leer el archivo: ' + api.textoError(err));
    }
  };
  const como = (k: string) => enlazadas.filter((f) => f.como === k).length;
  const sin = enlazadas.filter((f) => !f.animalId);
  const resumen = useMemo(() => resumirControles(evs.map((e) => ({ animalId: e.animal, fecha: e.fecha, valor: e.valor, texto: e.texto, datos: e.datos }))), [evs]);
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div className="fila" style={{ justifyContent: 'space-between', alignItems: 'baseline' }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          <h1>Pasar los controles lecheros de tu Excel</h1>
          <span className="muted">Elige tu Excel (el que tiene la hoja LECHERÍA). La app lee cada control por el título de sus columnas y te muestra lo que entendió antes de guardar.</span>
        </div>
        {volver && <button className="boton chico" onClick={volver}>Volver</button>}
      </div>
      <div className="caja-formulario">
        <input type="file" accept=".xlsx,.xls" onChange={(e) => void elegir(e.currentTarget.files?.[0])} />
        {archivo && <span className="suave">{archivo}</span>}
      </div>
      {error && <div className="aviso error"><span>{error}</span></div>}
      {p && (
        <>
          <div className="rejilla">
            <div className="tarjeta dato"><span className="etiqueta">Controles</span><span className="valor">{num(p.controles.length)}</span><span className="detalle">{p.controles.map((c) => fmt(c.fecha)).join(' · ')}</span></div>
            <div className="tarjeta dato"><span className="etiqueta">Vacas en la hoja</span><span className="valor">{num(p.filas.length)}</span><span className="detalle">{num(enlazadas.length - sin.length)} encontradas: {num(como('chip'))} por chip, {num(como('chip con un número de menos'))} por el chip con un número de menos, {num(como('lomo'))} por lomo, {num(como('últimos 4 del chip'))} por los últimos 4</span></div>
            <div className="tarjeta dato"><span className="etiqueta">Sin encontrar</span><span className="valor" style={{ color: sin.length ? 'var(--rojo)' : undefined }}>{num(sin.length)}</span><span className="detalle">no se guardan (revisa el chip o el lomo)</span></div>
            <div className="tarjeta dato"><span className="etiqueta">Litros escritos como texto</span><span className="valor">{num(p.textosComoNumero)}</span><span className="detalle">se leen igual (en tu Excel, SUMA no los cuenta)</span></div>
          </div>
          <div className="tarjeta" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <h2>Así queda cada control</h2>
            <TablaDatos sinCuenta filas={resumen} clave={(c) => c.fecha} columnas={[
              { titulo: 'Fecha', valor: (c) => c.fecha, celda: (c) => fmt(c.fecha) },
              { titulo: 'En producción', num: true, valor: (c) => c.enProduccion },
              { titulo: 'Secas', num: true, valor: (c) => c.secas },
              { titulo: 'Total del día', num: true, valor: (c) => c.total, celda: (c) => litrosTxt(c.total) },
              { titulo: 'Promedio vaca/día', num: true, valor: (c) => c.promedio, celda: (c) => litrosTxt(c.promedio) },
            ]} />
          </div>
          {sin.length > 0 && (
            <div className="tarjeta" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <h2>Vacas que no se encontraron ({num(sin.length)})</h2>
              <TablaDatos sinCuenta filas={sin} clave={(f) => String(f.fila)} columnas={[
                { titulo: 'Fila', num: true, valor: (f) => f.fila },
                { titulo: 'Chip', valor: (f) => f.chip },
                { titulo: 'Lomo', valor: (f) => f.lomo },
                { titulo: 'Raza', valor: (f) => f.raza },
              ]} />
              <span className="suave">Si murieron o se vendieron, búscalas en BAJAS; si no, corrige el chip o el lomo en tu Excel y vuelve a pasarlo.</span>
            </div>
          )}
          <div className="tarjeta" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <h2>Encontradas sin el chip exacto ({num(enlazadas.filter((f) => f.como && f.como !== 'chip').length)})</h2>
            <span className="suave">En tu hoja LECHERÍA muchos chips tienen 14 números (les falta uno): la app busca el único chip del hato que queda igual al quitarle un número. El lomo y los últimos 4 nunca llevan a una raza de carne (Nelore). En ámbar, las de raza dudosa para lechería: revísalas.</span>
            <TablaDatos alto="260px" filas={enlazadas.filter((f) => f.como && f.como !== 'chip')} clave={(f) => String(f.fila)} filaClase={(f) => (razaDudosaLeche(porId.get(f.animalId!)?.raza) ? 'fila-ambar' : '')} columnas={[
              { titulo: 'Fila', num: true, valor: (f) => f.fila },
              { titulo: 'Chip en el Excel', valor: (f) => f.chip },
              { titulo: 'Lomo', valor: (f) => f.lomo },
              { titulo: 'Cómo', valor: (f) => f.como },
              { titulo: 'Raza en el Excel', valor: (f) => f.raza },
              { titulo: 'Raza en la app', valor: (f) => porId.get(f.animalId!)?.raza ?? '' },
              { titulo: 'Vaca en la app', valor: (f) => { const a = porId.get(f.animalId!); return a ? textoAnimal(a) : ''; }, celda: (f) => { const a = porId.get(f.animalId!); return a ? <ChipAnimal a={a} sinLapiz /> : '—'; } },
            ]} />
          </div>
          <div className="fila" style={{ gap: 8 }}>
            <button className="boton primario" disabled={guardando || !evs.length} onClick={async () => { setGuardando(true); await guardar(evs); setGuardando(false); }}>
              {guardando ? 'Guardando…' : `Guardar ${num(evs.length)} controles en la app`}
            </button>
            <span className="suave" style={{ alignSelf: 'center' }}>Si ya los habías pasado, se reemplazan (lo de la manga no se toca).{evs.some((e) => quitados.has(`${e.animal}|${e.fecha}`)) ? ` ${num(evs.filter((e) => quitados.has(`${e.animal}|${e.fecha}`)).length)} datos de vacas que quitaste de un control no se vuelven a guardar.` : ''}</span>
          </div>
        </>
      )}
    </div>
  );
}
