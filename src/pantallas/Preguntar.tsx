// INICIO › «Preguntar a la app» (como en el boceto): la pregunta con tus palabras se vuelve un filtro; la app muestra qué
// entendió, cuenta con sus propios datos, lista los primeros y abre ANIMALES con ese filtro. Nunca inventa cifras.
import { useMemo, useState } from 'react';
import { ejemplosPregunta } from '../../packages/reglas/src/preguntas.ts';
import { fmt } from '../../packages/reglas/src/texto.ts';
import type { Datos, Pantalla } from '../App.tsx';
import { excelLista, nombreArchivo } from '../datos/exportarSanidad.ts';
import type { Respuesta } from '../datos/preguntar.ts';
import { PREFIJO_PREGUNTA, PREFIJO_TROPA, extrasDeAnimales, responderPregunta } from '../datos/preguntar.ts';
import { textoAnimal } from '../datos/identidad.ts';
import { num } from '../util.ts';
import { BotonExcel } from './sanidad/comun.tsx';

export default function Preguntar({ datos, ir, compacto = false }: { datos: Datos; ir: (p: Pantalla, alerta?: string) => void; /** INICIO: una sola línea discreta; los ejemplos, a pedido. */ compacto?: boolean }) {
  const [preg, setPreg] = useState('');
  const [verEjemplos, setVerEjemplos] = useState(false);
  const [res, setRes] = useState<{ q: string; r: Respuesta } | null>(null);
  const extras = useMemo(() => extrasDeAnimales(datos), [datos.animales, datos.alertas, datos.trabajos, datos.sanidad, datos.eventos, datos.pasadas, datos.jornadas]);
  const lotes = useMemo(() => {
    const c = new Map<string, number>();
    for (const a of datos.animales) if (a.estado === 'Activo' && a.lote) c.set(a.lote, (c.get(a.lote) ?? 0) + 1);
    return [...c].sort((x, y) => y[1] - x[1]).map(([l]) => l);
  }, [datos.animales]);
  const ejemplos = useMemo(() => ejemplosPregunta(lotes), [lotes]);
  const responder = (q: string) => setRes({ q, r: responderPregunta(datos, q, extras) });

  const r = res?.r;
  const it = r?.interp;
  const n = it?.tipo === 'tropas' ? r!.tropas.length : r?.lista.length ?? 0;
  const ext = extras;
  const detalle = (a: Datos['animales'][number]) => {
    const p = [a.lote || 'sin tropa', a.categoria, a.estadoRepro || 'sin estado reproductivo'];
    const f = it?.filtro;
    if (f?.sinCorralDesde) p.push('última vez en el corral: ' + (ext.get(a.id)?.ultimaVez ? fmt(ext.get(a.id)!.ultimaVez) : 'nunca'));
    if (f?.partoDesde) p.push('parto probable ' + fmt(a.partoProbable));
    if (f?.producto) {
      const u = (ext.get(a.id)?.productos ?? []).filter((x) => x.producto.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').includes(f.producto!)).sort((x, y) => (y.fecha ?? '').localeCompare(x.fecha ?? ''))[0];
      if (u) p.push(u.producto.split(' · ')[0] + ' el ' + fmt(u.fecha));
    }
    if (a.estado !== 'Activo') p.push(a.estado);
    return p.join(' · ');
  };
  const titulo = !it?.ok ? '' : n === 0 ? 'Ninguno cumple' : it.tipo === 'tropas' ? 'Por tropa' : it.quiereLista || n <= 8 ? 'Lista' : 'Los primeros 8';

  return (
    <section className={'panel preguntar' + (compacto ? ' compacto' : '')}>
      {!compacto && (
        <div className="cabeza-preg">
          <h2>Preguntar a la app</h2>
          <span className="sub">Con tus palabras. La app la convierte en un filtro, calcula con sus datos y te muestra qué entendió.</span>
        </div>
      )}
      <form className="fila-preg" onSubmit={(e) => { e.preventDefault(); responder(preg); }}>
        {compacto && <span className="icono-preg" aria-hidden="true">?</span>}
        <input
          value={preg} onChange={(e) => setPreg(e.currentTarget.value)} aria-label="Pregunta"
          placeholder={compacto ? 'Pregúntale a la app… (ej.: ' + ejemplos[0].replace('¿C', '¿c').replace(/\?$/, '') + ')' : 'Ej.: ' + ejemplos[0].replace('¿C', '¿c')}
        />
        {compacto && <button type="button" className="boton chico" onClick={() => setVerEjemplos(!verEjemplos)} aria-expanded={verEjemplos}>Ejemplos</button>}
        <button type="submit" className={compacto ? 'boton chico primario' : 'boton primario'}>Preguntar</button>
      </form>
      {(!compacto || verEjemplos) && (
        <div className="ejemplos-preg">
          {ejemplos.map((t) => <button key={t} type="button" onClick={() => { setPreg(t); responder(t); }}>{t}</button>)}
        </div>
      )}
      {res && it && (
        it.ok ? (
          <div className="respuesta-preg">
            <div className="izq">
              <span className="etiqueta-seccion">Lo que entendí</span>
              <span className="entendi">{it.entendi}</span>
              <div className="cuenta"><span className="n">{num(n)}</span><span>{it.tipo === 'tropas' ? 'tropas con animales activos' : n === 1 ? 'animal' : 'animales'}</span></div>
              <div className="fila" style={{ gap: 6 }}>
                <button className="boton chico primario" onClick={() => ir('animales', it.tipo === 'tropas' ? '' : PREFIJO_PREGUNTA + res.q)}>Ver en Animales</button>
                {it.tipo === 'animales' && n > 0 && (
                  <BotonExcel texto="Exportar a Excel" armar={() => ({
                    nombre: nombreArchivo('Pregunta - ' + it.entendi.slice(0, 60), datos.hoy),
                    datos: excelLista([{ nombre: 'Respuesta', titulos: ['Estado reproductivo', 'Parto probable', 'Última vez en el corral'], filas: r!.lista.map((a) => ({ a, resto: [a.estadoRepro, { fecha: a.partoProbable }, { fecha: ext.get(a.id)?.ultimaVez ?? null }] })) }]),
                  })} />
                )}
              </div>
            </div>
            <div className="der">
              <span className="etiqueta-seccion">{titulo}</span>
              {it.tipo === 'tropas'
                ? r!.tropas.map(([l, k]) => (
                  <button key={l} className="linea-preg" onClick={() => ir('animales', PREFIJO_TROPA + l)}><strong>{l}</strong><span>{num(k)} {k === 1 ? 'animal' : 'animales'}</span></button>
                ))
                : r!.lista.slice(0, 8).map((a) => (
                  <div key={a.id} className="linea-preg"><strong>{textoAnimal(a)}</strong><span>{detalle(a)}</span></div>
                ))}
              {it.tipo === 'animales' && n > 8 && <span className="suave">Y {num(n - 8)} más. «Ver en Animales» abre la lista completa con este filtro; «Exportar a Excel» la descarga.</span>}
            </div>
          </div>
        ) : <div className="aviso atencion">{it.entendi}</div>
      )}
      {!compacto && <span className="suave">
        La app entiende un conjunto de preguntas sobre tus animales (sin internet): traduce la pregunta a un filtro, como el que ves en
        «Lo que entendí», y cuenta con sus propios datos. Si no entiende, lo dice.
      </span>}
    </section>
  );
}
