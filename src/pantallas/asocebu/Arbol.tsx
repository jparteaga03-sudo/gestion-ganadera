// Árbol genealógico de un animal: busca cualquier animal y mira sus ancestros (padres, abuelos, bisabuelos) y sus
// descendientes (hijos y nietos). Registrados en verde, sin registro en gris; tocar un ancestro lo pone en el centro.
import { useMemo, useState } from 'react';
import type { NodoArbol } from '../../../packages/reglas/src/arbol.ts';
import { arbolDe, completitud, descendientes } from '../../../packages/reglas/src/arbol.ts';
import { fmt } from '../../../packages/reglas/src/texto.ts';
import { conBaja } from '../../datos/identidad.ts';
import { num } from '../../util.ts';
import TablaDatos from '../../componentes/TablaDatos.tsx';
import { ChipAnimal, coincideAnimal, puntajeAnimal, textoAnimal } from '../Identidad.tsx';
import { Buscador } from '../repro/comun.tsx';
import type { Ctx } from './comun.tsx';

const GEN = ['', 'Padres', 'Abuelos', 'Bisabuelos'];

function Caja({ n, ir }: { n: NodoArbol | null; ir: (id: string) => void }) {
  if (!n) return <div className="arbol-caja vacia">Sin dato</div>;
  const rol = n.rol === 'padre' ? 'Padre' : n.rol === 'madre' ? 'Madre' : '';
  return (
    <button type="button" className={'arbol-caja' + (n.registrado ? ' registrado' : '') + (n.id ? '' : ' externo')} disabled={!n.id} onClick={() => n.id && ir(n.id)}
      title={n.id ? 'Ver su árbol' : 'No está en el hato (toro de inseminación o donante de afuera)'}>
      {rol && <span className="rol">{rol}</span>}
      <span className="t">{n.texto}</span>
      <span className="d">{[n.registro && n.registro !== n.texto ? n.registro : '', n.raza, n.sexo].filter(Boolean).join(' · ') || (n.registrado ? 'Registrado' : 'Sin registro')}</span>
      {n.receptora && <span className="d">Gestado por la receptora {n.receptora}</span>}
    </button>
  );
}

function Rama({ n, ir, nivel }: { n: NodoArbol | null; ir: (id: string) => void; nivel: number }) {
  return (
    <div className="arbol-rama">
      <Caja n={n} ir={ir} />
      {nivel < 3 && (n?.padres[0] || n?.padres[1] || nivel < 1) && (
        <div className="arbol-padres">
          <Rama n={n?.padres[0] ?? null} ir={ir} nivel={nivel + 1} />
          <Rama n={n?.padres[1] ?? null} ir={ir} nivel={nivel + 1} />
        </div>
      )}
    </div>
  );
}

export function ArbolGenealogico({ ctx }: { ctx: Ctx }) {
  const { datos } = ctx;
  const [q, setQ] = useState('');
  const [sel, setSel] = useState<string | null>(null);
  const encontrados = useMemo(() => (q.trim() ? datos.animales.filter((a) => coincideAnimal(a, q)).sort((x, y) => puntajeAnimal(x, q) - puntajeAnimal(y, q)).slice(0, 30) : []), [q, datos.animales]);
  const id = sel ?? (encontrados.length === 1 ? encontrados[0].id : null);
  const a = id ? ctx.porId.get(id) : undefined;
  const arbol = useMemo(() => (id ? arbolDe(id, ctx.porId, ctx.familia, ctx.toros) : null), [id, ctx.porId, ctx.familia, ctx.toros]);
  const desc = useMemo(() => (id ? descendientes(id, ctx.porId, ctx.familia, ctx.toros) : []), [id, ctx.porId, ctx.familia, ctx.toros]);
  const comp = completitud(arbol);
  const hijos = desc.filter((d) => d.generacion === 1).map((d) => ctx.porId.get(d.id)!).filter(Boolean);
  const nietos = desc.filter((d) => d.generacion === 2);
  return (
    <div className="tarjeta" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <h2>Árbol genealógico</h2>
      <div className="fila" style={{ gap: 10, alignItems: 'flex-start' }}>
        <div style={{ flex: '1 1 300px', maxWidth: 420, display: 'flex', flexDirection: 'column', gap: 6 }}>
          <Buscador q={q} setQ={(x) => { setQ(x); setSel(null); }} />
          {q.trim() && !encontrados.length && <span className="muted">Ningún animal coincide con «{q.trim()}».</span>}
          {encontrados.length > 1 && (
            <div className="lista-animales" style={{ maxHeight: 220 }}>
              {encontrados.map((x) => <button key={x.id} className={id === x.id ? 'sel' : ''} onClick={() => setSel(x.id)}><ChipAnimal a={x} sinLapiz /><span className="suave">{x.raza} · {x.categoria}</span></button>)}
            </div>
          )}
          {!q.trim() && !id && <span className="suave">Escribe el chip, el registro o el lomo de cualquier animal para ver su árbol.</span>}
        </div>
        {a && (
          <div style={{ flex: '2 1 360px', display: 'flex', flexDirection: 'column', gap: 4 }}>
            <strong>{textoAnimal(a)}</strong>
            <span className="muted">{a.raza} · {a.sexo} · {a.categoria}{a.nacimiento ? ` · Nació el ${fmt(a.nacimiento)}` : ''}{conBaja(a) ? ` · ${a.estado}` : ''}</span>
            <span className="suave">{comp.some((n) => n > 0) ? `Se conocen ${comp.map((n, i) => `${num(n)} de ${num(2 ** (i + 1))} ${GEN[i + 1].toLowerCase()}`).join(', ')}` : 'No se conocen sus ancestros'} · {num(hijos.length)} hijos ({num(hijos.filter((h) => h.estado === 'Activo').length)} vivos, {num(hijos.filter((h) => h.estado === 'Muerto').length)} muertos) · {num(nietos.length)} nietos</span>
          </div>
        )}
      </div>
      {arbol && (
        <>
          <div className="arbol-gen"><span>Animal</span><span>Padres</span><span>Abuelos</span><span>Bisabuelos</span></div>
          <div className="arbol"><Rama n={arbol} ir={(x) => { setSel(x); setQ(''); }} nivel={0} /></div>
          <span className="suave">Verde: con registro (RGD, L.A., RGN, arete ASOCEBÚ o ASOCRALE). En FIV, la madre es la donante; la receptora que lo gestó se anota debajo. El padre es el toro del Excel con su RGD del catálogo (REPRODUCCIÓN › Toros); si ese toro está en el hato, también se ven sus padres. Toca un ancestro para ver su árbol.</span>
          <h3 style={{ margin: '6px 0 0' }}>Descendientes ({num(desc.length)})</h3>
          <TablaDatos alto="320px" filas={desc} clave={(d) => d.id + d.deId} vacio="Sin hijos registrados en el hato." alFila={(d) => { setSel(d.id); setQ(''); }} columnas={[
            { titulo: 'Generación', valor: (d) => (d.generacion === 1 ? 'Hijo' : 'Nieto') },
            { titulo: 'Animal', valor: (d) => { const x = ctx.porId.get(d.id); return x ? textoAnimal(x) : ''; }, celda: (d) => { const x = ctx.porId.get(d.id); return x ? <ChipAnimal a={x} /> : '—'; } },
            { titulo: 'Sexo', valor: (d) => ctx.porId.get(d.id)?.sexo ?? '' },
            { titulo: 'Raza', valor: (d) => ctx.porId.get(d.id)?.raza ?? '' },
            { titulo: 'Nacimiento', valor: (d) => ctx.porId.get(d.id)?.nacimiento ?? '', celda: (d) => fmt(ctx.porId.get(d.id)?.nacimiento) },
            { titulo: 'Padre', valor: (d) => ctx.porId.get(d.id)?.padre ?? '' },
            { titulo: 'Estado', valor: (d) => ctx.porId.get(d.id)?.estado ?? '' },
            { titulo: 'Hijo de', valor: (d) => { const x = ctx.porId.get(d.deId); return d.generacion === 2 && x ? textoAnimal(x) : ''; } },
          ]} />
        </>
      )}
    </div>
  );
}
